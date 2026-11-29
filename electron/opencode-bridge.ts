import { spawn, spawnSync, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { DEFAULT_OPENCODE_GO_MODELS, StorageManager } from './storage';
import { HarnessEngine, HARNESS_TOOL_DEFINITIONS, SAFE_READONLY_TOOLS } from './harness-engine';
import { McpHost } from './mcp-host';
import { MemoryService } from './memory-service';
import { SkillRegistry } from './skill-registry';
import { WebTools } from './web-tools';
import { PromptComposer } from './prompt-composer';
import { getDefaultOpenCodeBinary, getDefaultWorkspaceDir } from './platform-env';
import { killProcessTree } from './process-utils';
import { runSandboxCode } from './sandbox-runner';

export interface BrowserAgentBridgeCmd {
  action: 'navigate' | 'read_page' | 'click' | 'type';
  url?: string;
  selector?: string;
  text?: string;
}

export type ThinkingLevel = 'off' | 'low' | 'med' | 'high';

export interface SendMessagePayload {
  conversationId: string;
  messageId: string;
  model: string;
  agentMode: 'chat' | 'harness-ask' | 'harness-auto';
  thinking?: ThinkingLevel;
  styleId?: string;
  incognito?: boolean;
  webEnabled?: boolean;
  researchMode?: boolean;
  activeTasks?: Array<{ title: string; status: string }>;
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
    attachments?: Array<{
      id?: string;
      name: string;
      mimeType: string;
      dataUrl?: string;
      textContent?: string;
      path?: string;
    }>;
  }>;
  projectId?: string;
  opencodeSessionId?: string;
  workspacePath?: string;
}

function parseFallbackToolCalls(text: string): Array<{ id: string; name: string; argsRaw: string }> {
  const calls: Array<{ id: string; name: string; argsRaw: string }> = [];
  const regex = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (parsed?.name) {
        calls.push({
          id: `fallback-tc-${Date.now()}-${idx++}`,
          name: String(parsed.name),
          argsRaw: JSON.stringify(parsed.arguments || parsed.args || {}),
        });
      }
    } catch {
      // ignore malformed fallback block
    }
  }
  return calls;
}

export class OpenCodeBridge {
  private activeAbortControllers = new Map<string, AbortController>();
  private activeChildProcesses = new Map<string, ChildProcess>();
  private activeOpencodeSessions = new Map<string, string>();
  private utilityProcesses = new Set<ChildProcess>();
  private utilitySessionIds = new Set<string>();

  constructor(
    private storage: StorageManager,
    private harness: HarnessEngine,
    private mcpHost: McpHost,
    private memoryService: MemoryService,
    private skillRegistry: SkillRegistry,
    private webTools: WebTools,
    private promptComposer: PromptComposer,
    private browserDispatcher?: (
      cmd: BrowserAgentBridgeCmd
    ) => Promise<{ ok: boolean; output: string; imageDataUrl?: string }>
  ) {}

  getOpenCodeBinaryPath(): string {
    const settings = this.storage.getSettings();
    const configured = settings?.opencodeBinaryPath;
    if (configured && fs.existsSync(configured)) {
      if (
        process.platform === 'win32' &&
        (configured.toLowerCase().endsWith('.cmd') || configured.toLowerCase().endsWith('.bat'))
      ) {
        const directExe = path.join(
          path.dirname(configured),
          'node_modules',
          '@opencode',
          'cli',
          'bin',
          'opencode.exe'
        );
        if (fs.existsSync(directExe)) return directExe;
      }
      return configured;
    }
    return getDefaultOpenCodeBinary();
  }

  private materializeAttachmentFiles(
    attachments:
      | Array<{
          id?: string;
          name: string;
          mimeType: string;
          dataUrl?: string;
          textContent?: string;
          path?: string;
        }>
      | undefined
  ): { filePaths: string[]; inlineSvgTexts: Array<{ name: string; content: string }> } {
    const filePaths: string[] = [];
    const inlineSvgTexts: Array<{ name: string; content: string }> = [];
    if (!attachments || attachments.length === 0) {
      return { filePaths, inlineSvgTexts };
    }

    const attachDir = path.join(os.homedir(), '.opengravity', 'attachments');
    try {
      fs.mkdirSync(attachDir, { recursive: true });
      const cutoff = Date.now() - 48 * 3600 * 1000;
      for (const entry of fs.readdirSync(attachDir)) {
        try {
          const fp = path.join(attachDir, entry);
          if (fs.statSync(fp).mtimeMs < cutoff) fs.unlinkSync(fp);
        } catch {}
      }
    } catch {}

    const mimeToExt = (mime: string, name: string): string => {
      const m = (mime || '').toLowerCase();
      if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
      if (m.includes('webp')) return 'webp';
      if (m.includes('gif')) return 'gif';
      if (m.includes('svg')) return 'svg';
      if (m.includes('png')) return 'png';
      const rawExt = path.extname(name || '').replace(/^\./, '').toLowerCase();
      return /^[a-z0-9]{1,6}$/.test(rawExt) ? rawExt : 'png';
    };

    attachments.forEach((att, idx) => {
      if (!att) return;
      const mime = (att.mimeType || '').toLowerCase();
      if ((mime === 'image/svg+xml' || att.name?.toLowerCase().endsWith('.svg')) && att.dataUrl) {
        const match = String(att.dataUrl).match(/^data:[^;]+;base64,(.+)$/);
        if (match) {
          try {
            const svgXml = Buffer.from(match[1], 'base64').toString('utf-8');
            inlineSvgTexts.push({ name: att.name || `vector-${idx}.svg`, content: svgXml });
            return;
          } catch {}
        }
      }
      if (att.path && fs.existsSync(att.path) && !att.textContent) {
        filePaths.push(att.path);
        return;
      }
      if (att.dataUrl) {
        const match = String(att.dataUrl).match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          try {
            const ext = mimeToExt(match[1] || att.mimeType, att.name);
            const safeBase =
              (att.name || 'image')
                .replace(/\.[^.]+$/, '')
                .replace(/[^a-zA-Z0-9_-]+/g, '-')
                .slice(0, 40) || 'image';
            const outPath = path.join(attachDir, `${Date.now()}-${idx}-${safeBase}.${ext}`);
            fs.writeFileSync(outPath, Buffer.from(match[2], 'base64'));
            filePaths.push(outPath);
          } catch {}
        }
      }
    });

    return { filePaths, inlineSvgTexts };
  }

  private spawnBinary(bin: string, args: string[], opts: any): ChildProcess {
    if (
      process.platform === 'win32' &&
      (bin.toLowerCase().endsWith('.cmd') ||
        bin.toLowerCase().endsWith('.bat') ||
        !bin.toLowerCase().endsWith('.exe'))
    ) {
      return spawn('cmd.exe', ['/d', '/s', '/c', bin, ...args], opts);
    }
    return spawn(bin, args, opts);
  }

  private spawnBinarySync(bin: string, args: string[], timeoutMs = 2000): void {
    try {
      if (
        process.platform === 'win32' &&
        (bin.toLowerCase().endsWith('.cmd') ||
          bin.toLowerCase().endsWith('.bat') ||
          !bin.toLowerCase().endsWith('.exe'))
      ) {
        spawnSync('cmd.exe', ['/d', '/s', '/c', bin, ...args], {
          stdio: 'ignore',
          windowsHide: true,
          timeout: timeoutMs,
        });
      } else {
        spawnSync(bin, args, {
          stdio: 'ignore',
          windowsHide: true,
          timeout: timeoutMs,
        });
      }
    } catch {
      // ignore best-effort cleanup failure
    }
  }

  private readOpenCodeServiceAuth(): { url: string; authHeader?: string } | null {
    try {
      const svcPath = path.join(os.homedir(), '.local', 'state', 'opencode', 'service.json');
      if (!fs.existsSync(svcPath)) return null;
      const parsed = JSON.parse(fs.readFileSync(svcPath, 'utf-8'));
      if (!parsed?.url) return null;
      const authHeader = parsed.password
        ? `Basic ${Buffer.from(`opencode:${parsed.password}`).toString('base64')}`
        : undefined;
      return { url: String(parsed.url).replace(/\/$/, ''), authHeader };
    } catch {
      return null;
    }
  }

  private interruptOpencodeSession(sessionId: string): void {
    if (!sessionId) return;
    const svc = this.readOpenCodeServiceAuth();
    if (svc) {
      fetch(`${svc.url}/api/session/${encodeURIComponent(sessionId)}/interrupt`, {
        method: 'POST',
        headers: {
          ...(svc.authHeader ? { Authorization: svc.authHeader } : {}),
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(2500),
      }).catch(() => {});
    }
    try {
      const bin = this.getOpenCodeBinaryPath();
      const proc = this.spawnBinary(
        bin,
        ['api', 'POST', `/api/session/${encodeURIComponent(sessionId)}/interrupt`],
        {
          stdio: 'ignore',
          windowsHide: true,
        }
      );
      this.utilityProcesses.add(proc);
      const timer = setTimeout(() => {
        this.utilityProcesses.delete(proc);
        killProcessTree(proc);
      }, 3000);
      proc.on('close', () => {
        clearTimeout(timer);
        this.utilityProcesses.delete(proc);
      });
      proc.on('error', () => {
        clearTimeout(timer);
        this.utilityProcesses.delete(proc);
      });
    } catch {
      // ignore interrupt dispatch failure
    }
  }

  private interruptOpencodeSessionSync(sessionId: string): void {
    if (!sessionId) return;
    const bin = this.getOpenCodeBinaryPath();
    this.spawnBinarySync(
      bin,
      ['api', 'POST', `/api/session/${encodeURIComponent(sessionId)}/interrupt`],
      2000
    );
  }

  async checkOpencodeHealth(): Promise<{ available: boolean; version: string; binaryPath: string }> {
    const bin = this.getOpenCodeBinaryPath();
    return new Promise((resolve) => {
      try {
        const child = this.spawnBinary(bin, ['--version'], {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
        this.utilityProcesses.add(child);
        let out = '';
        const timer = setTimeout(() => {
          this.utilityProcesses.delete(child);
          killProcessTree(child);
          resolve({ available: false, version: 'timeout', binaryPath: bin });
        }, 5000);
        child.stdout?.on('data', (d) => (out += d.toString()));
        child.on('close', (code) => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          resolve({
            available: code === 0,
            version: out.trim() || 'unknown',
            binaryPath: bin,
          });
        });
        child.on('error', () => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          resolve({ available: false, version: 'not found', binaryPath: bin });
        });
      } catch {
        resolve({ available: false, version: 'error', binaryPath: bin });
      }
    });
  }

  async getOpencodeDetailedStatus(includeModels = false): Promise<{
    installed: boolean;
    version: string;
    binaryPath: string;
    authenticated: boolean;
    accounts: string[];
    models: Array<{
      id: string;
      label: string;
      enabled: boolean;
      supportsThinking?: boolean;
      supportsVision?: boolean;
      isFree?: boolean;
      contextWindow?: number;
    }>;
  }> {
    const health = await this.checkOpencodeHealth();
    if (!health.available) {
      return {
        installed: false,
        version: '',
        binaryPath: health.binaryPath,
        authenticated: false,
        accounts: [],
        models: [],
      };
    }

    const bin = this.getOpenCodeBinaryPath();
    const accounts: string[] = await new Promise((resolve) => {
      try {
        const child = this.spawnBinary(bin, ['auth', 'list'], {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
        this.utilityProcesses.add(child);
        let out = '';
        const timer = setTimeout(() => {
          this.utilityProcesses.delete(child);
          killProcessTree(child);
          resolve([]);
        }, 5000);
        child.stdout?.on('data', (d) => (out += d.toString()));
        child.stderr?.on('data', (d) => (out += d.toString()));
        child.on('close', () => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          const clean = out.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');
          const rows = clean
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(
              (l) =>
                Boolean(l) &&
                !/^[-─]+$/.test(l) &&
                !/no (credentials|accounts|integrations)/i.test(l) &&
                !/^none$/i.test(l)
            );
          resolve(rows);
        });
        child.on('error', () => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          resolve([]);
        });
      } catch {
        resolve([]);
      }
    });

    let models: Array<{
      id: string;
      label: string;
      enabled: boolean;
      supportsThinking?: boolean;
      supportsVision?: boolean;
      isFree?: boolean;
      contextWindow?: number;
    }> = [];

    if (includeModels) {
      const cliLines: string[] = await new Promise((resolve) => {
        try {
          const child = this.spawnBinary(bin, ['models'], {
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
          });
          this.utilityProcesses.add(child);
          let out = '';
          const timer = setTimeout(() => {
            this.utilityProcesses.delete(child);
            killProcessTree(child);
            resolve([]);
          }, 6000);
          child.stdout?.on('data', (d) => (out += d.toString()));
          child.on('close', () => {
            clearTimeout(timer);
            this.utilityProcesses.delete(child);
            resolve(
              out
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter((l) => l.includes('/'))
            );
          });
          child.on('error', () => {
            clearTimeout(timer);
            this.utilityProcesses.delete(child);
            resolve([]);
          });
        } catch {
          resolve([]);
        }
      });

      const byId = new Map<string, any>();
      for (const m of DEFAULT_OPENCODE_GO_MODELS) {
        const shortId = m.id.replace(/^opencode-go\//, '');
        byId.set(shortId, {
          id: shortId,
          label: m.label,
          enabled: true,
          supportsThinking: Boolean((m as any).supportsThinking),
          supportsVision: Boolean((m as any).supportsVision),
          isFree: Boolean((m as any).isFree),
          contextWindow: m.contextWindow || 128000,
        });
      }
      for (const fullId of cliLines) {
        const [prov, ...rest] = fullId.split('/');
        const shortId = rest.join('/');
        if (prov === 'opencode-go' && shortId && !byId.has(shortId)) {
          byId.set(shortId, {
            id: shortId,
            label: shortId
              .split('-')
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(' '),
            enabled: true,
            supportsThinking: true,
            supportsVision: true,
            isFree: shortId.includes('free'),
            contextWindow: 128000,
          });
        }
      }
      models = Array.from(byId.values());
    }

    return {
      installed: true,
      version: health.version,
      binaryPath: health.binaryPath,
      authenticated: accounts.length > 0,
      accounts,
      models,
    };
  }

  async installOpencodeCli(): Promise<{ ok: boolean; output: string; status: any }> {
    const out = await new Promise<{ code: number | null; output: string }>((resolve) => {
      try {
        const cmd = process.platform === 'win32' ? 'cmd.exe' : 'npm';
        const args =
          process.platform === 'win32'
            ? ['/d', '/s', '/c', 'npm.cmd install -g @opencode/cli@latest 2>&1']
            : ['install', '-g', '@opencode/cli@latest'];
        const child = spawn(cmd, args, {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
        this.utilityProcesses.add(child);
        let log = '';
        const timer = setTimeout(() => {
          this.utilityProcesses.delete(child);
          killProcessTree(child);
          resolve({ code: -1, output: log + '\nTimed out after 180s.' });
        }, 180000);
        child.stdout?.on('data', (d) => (log += d.toString()));
        child.stderr?.on('data', (d) => (log += d.toString()));
        child.on('close', (code) => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          resolve({ code, output: log.trim() });
        });
        child.on('error', (err) => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          resolve({ code: -1, output: err?.message || String(err) });
        });
      } catch (e: any) {
        resolve({ code: -1, output: e?.message || String(e) });
      }
    });

    const status = await this.getOpencodeDetailedStatus(true);
    return {
      ok: status.installed && out.code === 0,
      output: out.output,
      status,
    };
  }

  async launchOpencodeOAuth(mode: 'login' | 'logout'): Promise<{ ok: boolean; message: string }> {
    const bin = this.getOpenCodeBinaryPath() || 'opencode';
    try {
      if (process.platform === 'win32') {
        const scriptPath = path.join(os.tmpdir(), `opengravity-opencode-${mode}.cmd`);
        const content = [
          '@echo off',
          `title OpenGravity - OpenCode CLI ${mode === 'login' ? 'OAuth Sign In' : 'Logout'}`,
          `echo Running: opencode auth ${mode}`,
          'echo.',
          `"${bin}" auth ${mode}`,
          'echo.',
          'echo Selesai! Tutup terminal ini lalu klik "Refresh Status" di OpenGravity Settings.',
          'pause',
        ].join('\r\n');
        fs.writeFileSync(scriptPath, content, 'utf-8');
        spawn('cmd.exe', ['/c', 'start', '""', scriptPath], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        }).unref();
      } else if (process.platform === 'darwin') {
        const osa = `tell application "Terminal" to do script "${bin.replace(/"/g, '\\"')} auth ${mode}"\ntell application "Terminal" to activate`;
        spawn('osascript', ['-e', osa], { detached: true, stdio: 'ignore' }).unref();
      } else {
        spawn('x-terminal-emulator', ['-e', `${bin} auth ${mode}`], {
          detached: true,
          stdio: 'ignore',
        }).unref();
      }
      return {
        ok: true,
        message:
          mode === 'login'
            ? 'Terminal OAuth dibuka. Selesaikan Sign In di browser/terminal lalu klik Refresh Status.'
            : 'Terminal logout dibuka. Setelah selesai klik Refresh Status.',
      };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.message || `Gagal membuka terminal untuk opencode auth ${mode}.`,
      };
    }
  }

  async testAndFetchProviderModels(provider: any): Promise<{
    ok: boolean;
    message: string;
    models: Array<{
      id: string;
      label: string;
      enabled: boolean;
      supportsThinking?: boolean;
      supportsVision?: boolean;
      supportsImageGen?: boolean;
      isFree?: boolean;
      contextWindow?: number;
    }>;
  }> {
    const id = String(provider?.id || '').trim();
    const protocol =
      provider?.protocol ||
      (id === 'anthropic'
        ? 'anthropic'
        : id === 'gemini' || provider?.templateId === 'gemini'
        ? 'gemini-openai'
        : id === 'opencode-go'
        ? 'opencode-cli'
        : 'openai-compat');
    const apiKey = String(provider?.apiKey || '').trim();
    const cleanBase = String(provider?.baseUrl || '').trim().replace(/\/$/, '');
    const prevEnabled = new Map<string, boolean>(
      (Array.isArray(provider?.models) ? provider.models : []).map((m: any) => [
        String(m.id),
        m.enabled !== false,
      ])
    );

    try {
      if (protocol === 'opencode-cli') {
        if (!apiKey) {
          const st = await this.getOpencodeDetailedStatus(true);
          if (!st.installed) {
            return {
              ok: false,
              message: 'OpenCode CLI belum terinstall. Klik "Install CLI" terlebih dahulu.',
              models: [],
            };
          }
          if (!st.authenticated) {
            return {
              ok: false,
              message: 'OpenCode CLI belum Sign In OAuth. Klik "Sign In OAuth" terlebih dahulu.',
              models: [],
            };
          }
          const merged = st.models.map((m) => ({
            ...m,
            enabled: prevEnabled.has(m.id) ? Boolean(prevEnabled.get(m.id)) : true,
          }));
          return {
            ok: true,
            message: `Terhubung ke ${st.version} (${st.accounts.length} akun aktif) • ${merged.length} model siap.`,
            models: merged,
          };
        }
        const zenUrl = cleanBase ? `${cleanBase}/models` : 'https://opencode.ai/zen/v1/models';
        const res = await fetch(zenUrl, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok) {
          const json: any = await res.json();
          const data: any[] = Array.isArray(json?.data) ? json.data : [];
          if (data.length > 0) {
            const models = data.map((m) => {
              const mid = String(m.id || '').replace(/^opencode-go\//, '');
              return {
                id: mid,
                label: String(m.name || mid),
                enabled: prevEnabled.has(mid) ? Boolean(prevEnabled.get(mid)) : true,
                supportsThinking: /pro|max|glm|kimi|gemini|claude|gpt|grok/i.test(mid),
                supportsVision: true,
                isFree: mid.includes('free'),
                contextWindow: Number(m.context_length || 128000),
              };
            });
            return { ok: true, message: `Zen API Key valid! ${models.length} model ditemukan.`, models };
          }
        }
        const defaults = DEFAULT_OPENCODE_GO_MODELS.map((m) => {
          const sid = m.id.replace(/^opencode-go\//, '');
          return {
            id: sid,
            label: m.label,
            enabled: prevEnabled.has(sid) ? Boolean(prevEnabled.get(sid)) : true,
            supportsThinking: Boolean((m as any).supportsThinking),
            supportsVision: Boolean((m as any).supportsVision),
            isFree: Boolean((m as any).isFree),
            contextWindow: m.contextWindow || 128000,
          };
        });
        return { ok: true, message: `API Key disimpan (${defaults.length} model OpenCode Go).`, models: defaults };
      }

      if (protocol === 'gemini-openai') {
        if (!apiKey) {
          return { ok: false, message: 'Masukkan Google Gemini API Key terlebih dahulu.', models: [] };
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(12000) }
        );
        if (!res.ok) {
          const errTxt = await res.text();
          return { ok: false, message: `Gemini API Error (${res.status}): ${errTxt.slice(0, 240)}`, models: [] };
        }
        const json: any = await res.json();
        const rawList: any[] = Array.isArray(json?.models) ? json.models : [];
        const filtered = rawList
          .filter((m) => {
            const n = String(m?.name || '');
            const methods: string[] = Array.isArray(m?.supportedGenerationMethods)
              ? m.supportedGenerationMethods
              : [];
            return (
              n &&
              !/embedding|aqa|tts|veo|attribution|lyria|transcribe|robotics|computer-use|customtools|^models\/gemini-2\.5-flash-lite$/i.test(
                n
              ) &&
              (methods.includes('generateContent') || methods.includes('predict'))
            );
          })
          .map((m) => {
            const rawId = String(m.name).replace(/^models\//, '');
            const disp = String(m.displayName || rawId);
            const supportsImageGen =
              /image|imagen|banana/i.test(rawId) || /nano banana/i.test(disp);
            const hasPrev = prevEnabled.has(rawId);
            const defaultOn =
              /^(gemini-2\.5-(pro|flash|flash-image)|gemini-3\.5-(flash|flash-lite)|gemini-3\.1-flash-image|gemini-3-pro-image)$/i.test(
                rawId
              );
            return {
              id: rawId,
              label: disp,
              enabled: hasPrev ? Boolean(prevEnabled.get(rawId)) : defaultOn,
              supportsThinking: /2\.5|3\.5|4-|thinking|pro/i.test(rawId) && !supportsImageGen,
              supportsVision: true,
              supportsImageGen,
              contextWindow: Number(m.inputTokenLimit || 200000),
            };
          });
        if (!filtered.some((m) => m.id === 'gemini-2.5-flash-image')) {
          filtered.unshift({
            id: 'gemini-2.5-flash-image',
            label: 'Gemini 2.5 Flash Image · Nano Banana',
            enabled: prevEnabled.has('gemini-2.5-flash-image')
              ? Boolean(prevEnabled.get('gemini-2.5-flash-image'))
              : true,
            supportsThinking: false,
            supportsVision: true,
            supportsImageGen: true,
            contextWindow: 128000,
          });
        }
        if (!filtered.some((m) => m.enabled)) {
          filtered.slice(0, 4).forEach((m) => (m.enabled = true));
        }
        return {
          ok: true,
          message: `Google Gemini terhubung! Ditemukan ${filtered.length} model.`,
          models: filtered,
        };
      }

      if (protocol === 'anthropic') {
        if (!apiKey) {
          return { ok: false, message: 'Masukkan Anthropic API Key terlebih dahulu.', models: [] };
        }
        const base = cleanBase || 'https://api.anthropic.com/v1';
        const res = await fetch(`${base}/models`, {
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) {
          const errTxt = await res.text();
          return { ok: false, message: `Anthropic API Error (${res.status}): ${errTxt.slice(0, 240)}`, models: [] };
        }
        const json: any = await res.json();
        const data: any[] = Array.isArray(json?.data) ? json.data : [];
        const models = data.map((m, idx) => {
          const mid = String(m.id || '');
          return {
            id: mid,
            label: String(m.display_name || mid),
            enabled: prevEnabled.has(mid) ? Boolean(prevEnabled.get(mid)) : idx < 8,
            supportsThinking: /sonnet-4|opus-4|3-7|haiku-4/i.test(mid),
            supportsVision: true,
            contextWindow: 200000,
          };
        });
        return {
          ok: true,
          message: `Anthropic terhubung! Ditemukan ${models.length} model.`,
          models,
        };
      }

      if (provider?.authType !== 'local' && !apiKey) {
        return { ok: false, message: 'Masukkan API Key terlebih dahulu.', models: [] };
      }
      if (!cleanBase) {
        return { ok: false, message: 'Masukkan Base URL endpoint terlebih dahulu.', models: [] };
      }

      const headers: Record<string, string> = {};
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      let rawModels: any[] = [];
      let fetchErr = '';
      try {
        const res = await fetch(`${cleanBase}/models`, {
          headers,
          signal: AbortSignal.timeout(12000),
        });
        if (res.ok) {
          const json: any = await res.json();
          rawModels = Array.isArray(json?.data)
            ? json.data
            : Array.isArray(json?.models)
            ? json.models
            : [];
        } else {
          fetchErr = `HTTP ${res.status}: ${(await res.text()).slice(0, 240)}`;
        }
      } catch (e: any) {
        fetchErr = e?.message || String(e);
      }

      if (rawModels.length === 0 && cleanBase.includes('11434')) {
        try {
          const ollamaRoot = cleanBase.replace(/\/v1$/, '');
          const res = await fetch(`${ollamaRoot}/api/tags`, { signal: AbortSignal.timeout(6000) });
          if (res.ok) {
            const json: any = await res.json();
            rawModels = Array.isArray(json?.models)
              ? json.models.map((m: any) => ({ id: m.name, name: m.name }))
              : [];
            fetchErr = '';
          }
        } catch {}
      }

      if (fetchErr && rawModels.length === 0) {
        return { ok: false, message: `Gagal terhubung ke ${cleanBase}/models (${fetchErr})`, models: [] };
      }

      const cleaned = rawModels
        .map((m) => String(m?.id || m?.name || '').trim())
        .filter(
          (mid) =>
            Boolean(mid) &&
            !/^(text-embedding|embedding|whisper|tts-|omni-moderation|babbage|davinci)/i.test(mid)
        );

      const models = cleaned.map((mid, idx) => {
        const obj = rawModels.find((x) => (x?.id || x?.name) === mid);
        const outMods: string[] = Array.isArray(obj?.architecture?.output_modalities)
          ? obj.architecture.output_modalities
          : [];
        const supportsImageGen =
          outMods.includes('image') ||
          /image|imagen|banana|flux|seedream|recraft|ideogram|dall-e/i.test(mid);
        return {
          id: mid,
          label: String(obj?.name && obj.name !== mid ? obj.name : mid),
          enabled: prevEnabled.has(mid) ? Boolean(prevEnabled.get(mid)) : cleaned.length <= 14 || idx < 10,
          supportsThinking:
            /r1|reasoner|o1|o3|o4|thinking|sonnet-4|opus|qwen3/i.test(mid) && !supportsImageGen,
          supportsVision: /vision|gpt-4o|gpt-4\.1|gpt-5|claude|gemini|vl/i.test(mid),
          supportsImageGen,
          isFree: /:free$|\bfree\b/i.test(mid),
          contextWindow: Number(obj?.context_length || 128000),
        };
      });

      return {
        ok: true,
        message: `Terhubung! Ditemukan ${models.length} model dari ${cleanBase}.`,
        models,
      };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.message || String(err),
        models: [],
      };
    }
  }

  async listModels(): Promise<any[]> {
    const settings = this.storage.getSettings();
    const providers = settings?.providers || {};
    const result: any[] = [];
    const seenIds = new Set<string>();

    for (const rawProv of Object.values(providers)) {
      const p = rawProv as any;
      if (!p || !p.id || p.enabled === false) continue;

      const protocol =
        p.protocol ||
        (p.id === 'anthropic'
          ? 'anthropic'
          : p.id === 'gemini' || p.templateId === 'gemini'
          ? 'gemini-openai'
          : p.id === 'opencode-go'
          ? 'opencode-cli'
          : 'openai-compat');

      if (protocol === 'opencode-cli' || p.id === 'opencode-go') {
        const hasKey = Boolean(String(p.apiKey || '').trim());
        let pModels = Array.isArray(p.models) ? p.models : [];
        if (pModels.length === 0) {
          const st = await this.getOpencodeDetailedStatus(true);
          if (!hasKey && (!st.installed || !st.authenticated)) {
            continue;
          }
          pModels = st.models;
        }
        for (const m of pModels) {
          if (m.enabled === false) continue;
          const cleanModelId = String(m.id || '').replace(/^opencode-go\//, '');
          if (!cleanModelId) continue;
          const fullId = `${p.id}/${cleanModelId}`;
          if (seenIds.has(fullId)) continue;
          seenIds.add(fullId);
          result.push({
            id: fullId,
            label: m.label || cleanModelId,
            provider: p.id,
            providerName: p.name || 'OpenCode Go',
            supportsThinking: Boolean(m.supportsThinking),
            supportsVision: m.supportsVision !== false,
            supportsImageGen: Boolean(m.supportsImageGen),
            isFree: Boolean(m.isFree),
            contextWindow: m.contextWindow || 128000,
            description: `${p.name || 'OpenCode Go'} • ${cleanModelId}`,
          });
        }
        continue;
      }

      const hasKey = Boolean(String(p.apiKey || '').trim());
      if (p.authType !== 'local' && !hasKey) {
        continue;
      }

      const pModels = Array.isArray(p.models) ? p.models : [];
      for (const m of pModels) {
        if (m.enabled === false) continue;
        const rawMid = String(m.id || '').trim();
        if (!rawMid) continue;
        if (protocol === 'gemini-openai' && rawMid === 'gemini-2.5-flash-lite') continue;
        const fullId = `${p.id}/${rawMid}`;
        if (seenIds.has(fullId)) continue;
        seenIds.add(fullId);
        result.push({
          id: fullId,
          label: m.label || rawMid,
          provider: p.id,
          providerName: p.name || p.id,
          supportsThinking: Boolean(m.supportsThinking),
          supportsVision: m.supportsVision !== false,
          supportsImageGen: Boolean(
            m.supportsImageGen ||
              /image|imagen|banana|flux|seedream|recraft|ideogram|dall-e/i.test(rawMid)
          ),
          isFree: Boolean(m.isFree),
          contextWindow: m.contextWindow || 128000,
          description: `${p.name || p.id} • ${rawMid}`,
        });
      }
    }

    return result;
  }

  cancelStream(conversationId: string) {
    const ctrl = this.activeAbortControllers.get(conversationId);
    if (ctrl) {
      ctrl.abort();
      this.activeAbortControllers.delete(conversationId);
    }
    const child = this.activeChildProcesses.get(conversationId);
    if (child) {
      killProcessTree(child);
      this.activeChildProcesses.delete(conversationId);
    }
    const sid = this.activeOpencodeSessions.get(conversationId);
    if (sid) {
      this.activeOpencodeSessions.delete(conversationId);
      this.interruptOpencodeSession(sid);
    }
    if (this.activeAbortControllers.size === 0) {
      this.harness.killAllActiveCommands();
    }
  }

  shutdownAll(): void {
    const sessionsToInterrupt = new Set<string>();
    for (const [, sid] of this.activeOpencodeSessions) {
      if (sid) sessionsToInterrupt.add(sid);
    }
    for (const sid of this.utilitySessionIds) {
      if (sid) sessionsToInterrupt.add(sid);
    }

    for (const sid of sessionsToInterrupt) {
      this.interruptOpencodeSessionSync(sid);
    }

    for (const [, ctrl] of this.activeAbortControllers) {
      try {
        ctrl.abort();
      } catch {}
    }
    this.activeAbortControllers.clear();

    for (const [, child] of this.activeChildProcesses) {
      killProcessTree(child);
    }
    this.activeChildProcesses.clear();

    for (const proc of this.utilityProcesses) {
      killProcessTree(proc);
    }
    this.utilityProcesses.clear();

    this.activeOpencodeSessions.clear();
    this.utilitySessionIds.clear();

    this.harness.killAllActiveCommands();
  }

  private buildSystemPrompt(payload: SendMessagePayload): string {
    const settings = this.storage.getSettings();
    const project = this.storage.getProjectById(payload.projectId);
    const style = this.storage.getStyleById(payload.styleId || settings?.defaultStyleId);

    const lastUserMsg = [...payload.messages].reverse().find((m) => m.role === 'user');
    const memories =
      !payload.incognito && settings?.memoryEnabled !== false
        ? this.memoryService.retrieve(lastUserMsg?.content || '', payload.projectId, 8, 600)
        : [];

    const workspacePaths = project?.workspacePath ? [project.workspacePath] : [];
    const skills = this.skillRegistry.listSkills(settings?.disabledSkills || [], workspacePaths);
    const mcpTools = payload.agentMode !== 'chat' ? this.mcpHost.getAllConnectedTools() : [];

    return this.promptComposer.composeSystemPrompt({
      userName: settings?.userName || 'User',
      style,
      project,
      memories,
      skills,
      webEnabled: Boolean(payload.webEnabled || payload.researchMode),
      researchMode: Boolean(payload.researchMode),
      activeTasks: payload.activeTasks,
      agentMode: payload.agentMode,
      mcpTools,
    });
  }

  async streamChat(payload: SendMessagePayload, emit: (event: any) => void): Promise<void> {
    this.cancelStream(payload.conversationId);
    const abortCtrl = new AbortController();
    this.activeAbortControllers.set(payload.conversationId, abortCtrl);

    const settings = this.storage.getSettings();
    const [modelProviderId] = String(payload.model || '').split('/');
    const providerCfg = settings?.providers?.[modelProviderId];
    const isOpencodeGo =
      providerCfg?.protocol === 'opencode-cli' ||
      modelProviderId === 'opencode-go';
    const project = payload.projectId ? this.storage.getProjectById(payload.projectId) : undefined;
    const workspaceDir =
      String(payload.workspacePath || project?.workspacePath || '').trim() || getDefaultWorkspaceDir();
    const turnStartMs = Date.now();
    let outputChars = 0;
    const promptChars =
      payload.messages.reduce(
        (acc, m) =>
          acc +
          (m.content?.length || 0) +
          (m.attachments?.reduce((a, x) => a + (x.textContent?.length || 0), 0) || 0),
        0
      ) + 1200;

    const trackedEmit = (ev: any) => {
      if ((ev?.type === 'text-delta' || ev?.type === 'thinking-delta') && ev?.delta) {
        outputChars += String(ev.delta).length;
      }
      emit(ev);
    };

    try {
      if (!providerCfg || providerCfg.enabled === false) {
        throw new Error(
          `Provider "${modelProviderId || 'unknown'}" belum dihubungkan atau sedang dinonaktifkan. Buka Settings > Providers & Models.`
        );
      }
      const opencodeKey = providerCfg.apiKey;
      const shouldUseOpencodeCli =
        isOpencodeGo && settings?.useOpencodeCliPrimary !== false && !opencodeKey;

      if (shouldUseOpencodeCli) {
        await this.runViaOpencodeCli(payload, workspaceDir, abortCtrl.signal, trackedEmit);
      } else {
        await this.runViaDirectApiWithHarness(payload, workspaceDir, abortCtrl.signal, trackedEmit);
      }

      this.storage.recordUsage({
        conversationId: payload.conversationId,
        model: payload.model,
        promptTokens: Math.max(1, Math.ceil(promptChars / 4)),
        completionTokens: Math.max(1, Math.ceil(outputChars / 4)),
        durationMs: Date.now() - turnStartMs,
      });

      emit({
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        type: 'usage-logged',
      });

      emit({
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        type: 'done',
      });
    } catch (err: any) {
      if (abortCtrl.signal.aborted) {
        emit({
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          type: 'done',
        });
        return;
      }
      emit({
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        type: 'error',
        error: err?.message || String(err),
      });
    } finally {
      this.activeAbortControllers.delete(payload.conversationId);
      this.activeChildProcesses.delete(payload.conversationId);
      this.activeOpencodeSessions.delete(payload.conversationId);
    }
  }

  private expandSkillTagsInText(rawText: string, workspaceDir?: string): string {
    let rest = String(rawText || '');
    const skillsFound: string[] = [];

    while (true) {
      const tagMatch = rest.match(/^\[skill:([a-zA-Z0-9_-]+)\](?:\r?\n)?/i);
      if (tagMatch) {
        skillsFound.push(tagMatch[1]);
        rest = rest.slice(tagMatch[0].length);
        continue;
      }
      const legacyMatch = rest.match(/^Use skill\s+([a-zA-Z0-9_-]+)\s*(?:to\b|:)\s*/i);
      if (legacyMatch) {
        skillsFound.push(legacyMatch[1]);
        rest = rest.slice(legacyMatch[0].length);
        continue;
      }
      break;
    }

    if (skillsFound.length === 0) return rawText;

    const settings = this.storage.getSettings();
    const unique = Array.from(new Set(skillsFound));
    const workspacePaths = workspaceDir ? [workspaceDir] : [];
    const loadedBlocks: string[] = [];

    for (const sk of unique) {
      try {
        const loaded = this.skillRegistry.loadSkill(
          sk,
          settings?.disabledSkills || [],
          workspacePaths
        );
        if (loaded.found && loaded.enabled && loaded.content) {
          loadedBlocks.push(`<loaded_skill name="${sk}">\n${loaded.content}\n</loaded_skill>`);
        }
      } catch {}
    }

    const cleanBody = rest.trim();
    const header = cleanBody
      ? `[Active Skill(s): ${unique.join(', ')} — follow the skill instructions carefully]\n\n${cleanBody}`
      : `Apply active skill(s): ${unique.join(', ')} carefully.`;

    return loadedBlocks.length > 0 ? `${header}\n\n${loadedBlocks.join('\n\n')}` : header;
  }

  private async runViaOpencodeCli(
    payload: SendMessagePayload,
    workspaceDir: string,
    signal: AbortSignal,
    emit: (event: any) => void
  ): Promise<void> {
    const bin = this.getOpenCodeBinaryPath();
    const settings = this.storage.getSettings();
    const lastUser = [...payload.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) throw new Error('No user message found');

    const rawUserText = this.expandSkillTagsInText(
      lastUser.content?.trim() || 'Please inspect and respond to the attached image/file(s).',
      workspaceDir
    );

    let promptText = rawUserText;
    const attachmentsToMaterialize: NonNullable<typeof lastUser.attachments> = [];

    if (!payload.opencodeSessionId) {
      const sysPrompt = this.buildSystemPrompt(payload);
      // Include up to 24 messages (capped at ~65k chars so full <antArtifact> designs survive model switches)
      // Walk newest->oldest so earlier superseded artifact versions are omitted and failed empty turns skipped
      const historySlice = payload.messages.slice(0, -1).slice(-24);
      const seenArtifactIds = new Set<string>();
      let histText = '';
      for (let i = historySlice.length - 1; i >= 0; i--) {
        let msgBody = String(historySlice[i].content || '').trim();
        if (!msgBody) continue;
        msgBody = msgBody.replace(
          /<antArtifact\b([^>]*)>([\s\S]*?)<\/antArtifact>/gi,
          (fullMatch, attrs: string) => {
            const idMatch = attrs.match(/\bidentifier=["']([^"']+)["']/i);
            const artId = idMatch?.[1];
            if (!artId) return fullMatch;
            if (seenArtifactIds.has(artId)) {
              return `<antArtifact${attrs}>\n/* [Superseded earlier version of "${artId}" omitted — see latest version below] */\n</antArtifact>`;
            }
            seenArtifactIds.add(artId);
            return fullMatch;
          }
        );
        const entry = `${historySlice[i].role.toUpperCase()}: ${msgBody}`;
        if (histText.length + entry.length > 65000) break;
        histText = entry + (histText ? '\n\n' + histText : '');
      }
      const earlierUsersWithImgs = historySlice
        .filter((m) => m.role === 'user' && m.attachments?.length)
        .slice(-3);
      for (const hm of earlierUsersWithImgs) {
        attachmentsToMaterialize.push(...(hm.attachments || []));
      }
      promptText = [
        `<system_context>\n${sysPrompt}\n</system_context>`,
        histText ? `<recent_history>\n${histText}\n</recent_history>` : '',
        rawUserText,
      ]
        .filter(Boolean)
        .join('\n\n');
    }

    if (lastUser.attachments?.length) {
      attachmentsToMaterialize.push(...lastUser.attachments);
      const textAtts = lastUser.attachments
        .filter((a) => a.textContent)
        .map((a) => `<attached_file name="${a.name}">\n${a.textContent}\n</attached_file>`);
      if (textAtts.length) {
        promptText += '\n\n' + textAtts.join('\n\n');
      }
    }

    const { filePaths: attachedFiles, inlineSvgTexts } =
      this.materializeAttachmentFiles(attachmentsToMaterialize);
    if (inlineSvgTexts.length > 0) {
      promptText +=
        '\n\n' +
        inlineSvgTexts
          .map((s) => `<attached_file name="${s.name}">\n${s.content}\n</attached_file>`)
          .join('\n\n');
    }

    if (payload.researchMode) {
      promptText = `[DEEP RESEARCH MODE ACTIVE: Investigate thoroughly across multiple angles, verify dates and primary sources, track steps with todowrite/todos when helpful, and include numbered [n] citations + Sources list.]\n\n${promptText}`;
    }

    const args = ['run', '--format', 'json', '--model', payload.model];
    const thinkingLevel = payload.thinking ?? settings?.defaultThinking ?? 'med';
    if (thinkingLevel !== 'off') {
      args.push('--thinking');
    }

    if (payload.agentMode === 'harness-auto' || settings?.autoApproveSafeTools) {
      args.push('--auto');
    }
    if (payload.opencodeSessionId) {
      args.push('--session', payload.opencodeSessionId);
      this.activeOpencodeSessions.set(payload.conversationId, payload.opencodeSessionId);
    }
    for (const fp of attachedFiles) {
      args.push('--file', fp);
    }

    const cwd = fs.existsSync(workspaceDir) ? workspaceDir : getDefaultWorkspaceDir();

    await new Promise<void>((resolve, reject) => {
      const child = this.spawnBinary(bin, args, {
        cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      child.stdin?.on('error', () => {});
      child.stdin?.end(promptText, 'utf-8');

      this.activeChildProcesses.set(payload.conversationId, child);

      const onAbort = () => {
        killProcessTree(child);
      };
      signal.addEventListener('abort', onAbort, { once: true });

      let buffer = '';
      let stderr = '';
      let emittedText = false;
      let shortCircuitedForQuestion = false;
      const seenTools = new Map<string, any>();
      const rescuedArtifactCalls = new Set<string>();
      const rescuedQuestionCalls = new Set<string>();

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line || shortCircuitedForQuestion) return;
        try {
          const ev = JSON.parse(line);
          if ((ev.sessionID || ev.sessionId) && !shortCircuitedForQuestion) {
            const resolvedSessionId = String(ev.sessionID || ev.sessionId);
            this.activeOpencodeSessions.set(payload.conversationId, resolvedSessionId);
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'opencode-session',
              sessionId: resolvedSessionId,
            });
          }

          const evType = ev.type || ev.event || '';
          const part = ev.part || ev.data || ev;

          if (evType === 'text' || part?.type === 'text') {
            const text = part?.text ?? part?.delta ?? ev.text ?? '';
            if (text) {
              emittedText = true;
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'text-delta',
                delta: text,
              });
            }
          } else if (evType === 'reasoning' || evType === 'thinking' || part?.type === 'reasoning') {
            const thinking = part?.text ?? part?.thinking ?? ev.text ?? '';
            if (thinking) {
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'thinking-delta',
                delta: thinking,
              });
            }
          } else if (evType === 'tool_use' || part?.type === 'tool' || part?.tool) {
            const callId = part?.callID || part?.id || `oc-tool-${Date.now()}`;
            const toolName = String(part?.tool || part?.name || 'opencode_tool');
            const state = part?.state || {};

            // Rescue malformed XML <antArtifact ...> accidentally routed as a tool call (e.g., GLM native XML parser)
            const trimmedToolName = toolName.trim();
            if (/^<?antartifact\b/i.test(trimmedToolName)) {
              if (
                (state?.status === 'completed' || state?.status === 'error') &&
                !rescuedArtifactCalls.has(callId)
              ) {
                rescuedArtifactCalls.add(callId);
                let tagBlock = trimmedToolName.startsWith('<')
                  ? trimmedToolName
                  : `<${trimmedToolName}`;
                if (!/<\/antArtifact>\s*$/i.test(tagBlock)) {
                  tagBlock += '\n</antArtifact>';
                }
                emittedText = true;
                emit({
                  conversationId: payload.conversationId,
                  messageId: payload.messageId,
                  type: 'text-delta',
                  delta: `\n\n${tagBlock}\n\n`,
                });
              }
              return;
            }

            // Rescue malformed <antQuestions>, ask_question, or OpenCode built-in `question` tool calls
            if (/^<?antquestions\b|^ask_question$|^question$/i.test(trimmedToolName)) {
              if (
                (state?.status === 'completed' || state?.status === 'error') &&
                !rescuedQuestionCalls.has(callId)
              ) {
                rescuedQuestionCalls.add(callId);
                let tagBlock = '';
                const inputPayload = state?.input || part?.input;
                if (/<antQuestions\b/i.test(trimmedToolName) || trimmedToolName.startsWith('<')) {
                  tagBlock = trimmedToolName.startsWith('<')
                    ? trimmedToolName
                    : `<${trimmedToolName}`;
                  if (!/<\/antQuestions>\s*$/i.test(tagBlock)) {
                    tagBlock += '\n</antQuestions>';
                  }
                } else if (
                  inputPayload &&
                  typeof inputPayload === 'object' &&
                  (Array.isArray(inputPayload.questions) ||
                    typeof inputPayload.questions === 'string' ||
                    typeof inputPayload.question === 'string' ||
                    typeof inputPayload.content === 'string' ||
                    typeof inputPayload.json === 'string')
                ) {
                  if (typeof inputPayload.content === 'string' && inputPayload.content.trim()) {
                    tagBlock = `<antQuestions>\n${inputPayload.content.trim()}\n</antQuestions>`;
                  } else if (typeof inputPayload.json === 'string' && inputPayload.json.trim()) {
                    tagBlock = `<antQuestions>\n${inputPayload.json.trim()}\n</antQuestions>`;
                  } else {
                    tagBlock = `<antQuestions>\n${JSON.stringify(inputPayload, null, 2)}\n</antQuestions>`;
                  }
                } else if (typeof state?.input === 'string' && state.input.trim()) {
                  tagBlock = `<antQuestions>\n${state.input.trim()}\n</antQuestions>`;
                }

                if (tagBlock) {
                  emittedText = true;
                  emit({
                    conversationId: payload.conversationId,
                    messageId: payload.messageId,
                    type: 'text-delta',
                    delta: `\n\n${tagBlock}\n\n`,
                  });

                  // Stop OpenCode CLI cleanly after rescuing interactive `question`/`ask_question`
                  // so the model pauses for the user's answer instead of looping or guessing.
                  if (/^(?:question|ask_question)$/i.test(trimmedToolName)) {
                    shortCircuitedForQuestion = true;
                    this.activeOpencodeSessions.delete(payload.conversationId);
                    emit({
                      conversationId: payload.conversationId,
                      messageId: payload.messageId,
                      type: 'opencode-session',
                      sessionId: '',
                    });
                    killProcessTree(child);
                  }
                }
              }
              return;
            }

            const statusMap: Record<string, string> = {
              pending: 'running',
              running: 'running',
              completed: 'completed',
              error: 'error',
            };
            const tc = {
              id: callId,
              name: toolName,
              source: 'opencode' as const,
              args: state?.input || part?.input || {},
              status: (statusMap[state?.status] || 'completed') as any,
              output:
                typeof state?.output === 'string'
                  ? state.output
                  : state?.output
                  ? JSON.stringify(state.output, null, 2)
                  : state?.error || undefined,
              startedAt: seenTools.get(callId)?.startedAt || Date.now(),
              finishedAt:
                state?.status === 'completed' || state?.status === 'error' ? Date.now() : undefined,
            };
            const isNew = !seenTools.has(callId);
            seenTools.set(callId, tc);
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: isNew ? 'tool-call-start' : 'tool-call-update',
              toolCall: tc,
            });

            // Mirror OpenCode CLI todowrite & task subagent events into Cowork Panel
            if (toolName.toLowerCase().includes('todo') && Array.isArray(tc.args?.todos)) {
              const mappedTasks = tc.args.todos.map((td: any, idx: number) => ({
                id: String(td.id || `oc-td-${idx}`),
                title: String(td.content || td.title || `Task ${idx + 1}`),
                status:
                  td.status === 'completed' || td.status === 'done'
                    ? 'done'
                    : td.status === 'in_progress'
                    ? 'in_progress'
                    : td.status === 'blocked' || td.status === 'cancelled'
                    ? 'blocked'
                    : 'pending',
                createdAt: Date.now(),
              }));
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'tasks-update',
                tasks: mappedTasks,
              });
            } else if (toolName.toLowerCase() === 'task' && (tc.args?.description || tc.args?.prompt)) {
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'subagent-update',
                subagent: {
                  id: callId,
                  role: String(tc.args?.subagent_type || tc.args?.description || 'OpenCode Subagent'),
                  task: String(tc.args?.prompt || tc.args?.description || ''),
                  status:
                    tc.status === 'completed'
                      ? 'completed'
                      : tc.status === 'error'
                      ? 'error'
                      : 'running',
                  output: tc.output,
                  startedAt: tc.startedAt,
                  finishedAt: tc.finishedAt,
                },
              });
            }
          } else if (evType === 'error' || ev.error) {
            const errMsg = ev.error?.message || ev.message || JSON.stringify(ev.error);
            reject(new Error(errMsg));
          }
        } catch {
          if (!line.startsWith('DEBUG') && !line.startsWith('INFO')) {
            emittedText = true;
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'text-delta',
              delta: line + '\n',
            });
          }
        }
      };

      child.stdout?.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf-8');
        let idx: number;
        while ((idx = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          processLine(line);
        }
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });

      child.on('close', (code) => {
        signal.removeEventListener('abort', onAbort);
        if (buffer.trim()) processLine(buffer);
        if (signal.aborted || shortCircuitedForQuestion) {
          resolve();
          return;
        }
        if (code !== 0 && !emittedText) {
          reject(new Error(stderr.trim() || `OpenCode CLI exited with code ${code}`));
        } else {
          resolve();
        }
      });

      child.on('error', (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      });
    });
  }

  private async generateImageWithGoogleGemini(opts: {
    prompt: string;
    filename?: string;
    aspectRatio?: string;
    preferredModel?: string;
    workspaceDir?: string;
    signal?: AbortSignal;
  }): Promise<{
    assetUrl: string;
    assetPath: string;
    workspaceCopyPath?: string;
    mimeType: string;
    modelUsed: string;
    noteText?: string;
  }> {
    const settings = this.storage.getSettings();
    const providers = settings?.providers || {};
    const geminiEntry = (Object.values(providers) as any[]).find(
      (p) =>
        p &&
        p.enabled !== false &&
        (p.id === 'gemini' || p.templateId === 'gemini' || p.protocol === 'gemini-openai') &&
        String(p.apiKey || '').trim()
    );
    const apiKey =
      geminiEntry?.apiKey?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.GOOGLE_API_KEY?.trim() ||
      '';
    if (!apiKey) {
      throw new Error(
        'Google Gemini API Key belum diisi. Buka Settings > Providers & Models lalu tambahkan Google Gemini beserta API Key-nya.'
      );
    }

    const cleanPrompt = String(opts.prompt || '').trim();
    if (!cleanPrompt) {
      throw new Error('Image generation prompt cannot be empty.');
    }

    const aspectHint = opts.aspectRatio ? ` (${opts.aspectRatio} aspect ratio)` : '';
    const cleanedPreferred = opts.preferredModel?.replace(/^gemini\//i, '').trim();
    const candidates = Array.from(
      new Set(
        [
          cleanedPreferred,
          'gemini-2.5-flash-image',
          'gemini-3.1-flash-image',
          'gemini-3-pro-image',
        ].filter((x): x is string => Boolean(x && x.trim()))
      )
    );

    let quotaErr = '';
    let lastErr = '';
    let imgBase64 = '';
    let mimeType = 'image/png';
    let modelUsed = candidates[0] || 'gemini-2.5-flash-image';
    let noteText = '';

    for (const cand of candidates) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cand)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Generate a clean, high-resolution visual image${aspectHint}: ${cleanPrompt}`,
                    },
                  ],
                },
              ],
              generationConfig: {
                responseModalities: ['TEXT', 'IMAGE'],
              },
            }),
            signal: opts.signal,
          }
        );

        if (!res.ok) {
          const errTxt = await res.text();
          if (res.status === 429) {
            if (/limit:\s*0|free_tier/i.test(errTxt)) {
              quotaErr =
                'Google Gemini Image API menolak request (HTTP 429 • Free Tier limit: 0). Fitur generate gambar Gemini membutuhkan Billing (Paid Tier 1) aktif pada project API Key kamu di Google AI Studio (https://aistudio.google.com/apikey).';
              break;
            }
            quotaErr = `Google Gemini Image API terkena batas rate-limit/kuota (${cand} • HTTP 429): ${errTxt.slice(0, 260)}`;
            continue;
          }
          lastErr = `Gemini Image API (${cand} • HTTP ${res.status}): ${errTxt.slice(0, 320)}`;
          continue;
        }

        const json: any = await res.json();
        const parts: any[] = json?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p?.inlineData?.data || p?.inline_data?.data);
        const textParts = parts
          .filter((p) => typeof p?.text === 'string' && p.text.trim())
          .map((p) => p.text.trim());
        if (textParts.length > 0) noteText = textParts.join('\n');

        const inline = imgPart?.inlineData || imgPart?.inline_data;
        if (inline?.data) {
          imgBase64 = String(inline.data);
          mimeType = String(inline.mimeType || inline.mime_type || 'image/png');
          modelUsed = cand;
          break;
        }
        lastErr = `Gemini Image API (${cand}) returned no image data.`;
      } catch (e: any) {
        if (opts.signal?.aborted) throw e;
        lastErr = e?.message || String(e);
      }
    }

    if (!imgBase64) {
      throw new Error(quotaErr || lastErr || 'Failed to generate image via Google Gemini API.');
    }

    return this.saveGeneratedImageBuffer(Buffer.from(imgBase64, 'base64'), mimeType, {
      prompt: cleanPrompt,
      filename: opts.filename,
      workspaceDir: opts.workspaceDir,
      modelUsed,
      noteText,
    });
  }

  private saveGeneratedImageBuffer(
    imgBuf: Buffer,
    mimeType: string,
    opts: {
      prompt: string;
      filename?: string;
      workspaceDir?: string;
      modelUsed: string;
      noteText?: string;
    }
  ): {
    assetUrl: string;
    assetPath: string;
    workspaceCopyPath?: string;
    mimeType: string;
    modelUsed: string;
    noteText?: string;
  } {
    const ext = mimeType.includes('jpeg') || mimeType.includes('jpg')
      ? 'jpg'
      : mimeType.includes('webp')
      ? 'webp'
      : 'png';
    const rawSlug = (opts.filename || opts.prompt.slice(0, 36) || 'generated-image')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const savedName = `${Date.now()}-${rawSlug || 'image'}.${ext}`;

    const assetsDir = path.join(os.homedir(), '.opengravity', 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const assetPath = path.join(assetsDir, savedName);
    fs.writeFileSync(assetPath, imgBuf);

    let workspaceCopyPath: string | undefined;
    if (opts.workspaceDir && fs.existsSync(opts.workspaceDir)) {
      try {
        const wsAssetsDir = path.join(opts.workspaceDir, 'assets');
        fs.mkdirSync(wsAssetsDir, { recursive: true });
        workspaceCopyPath = path.join(wsAssetsDir, savedName);
        fs.writeFileSync(workspaceCopyPath, imgBuf);
      } catch {}
    }

    return {
      assetUrl: `opengravity-asset://generated/${savedName}`,
      assetPath,
      workspaceCopyPath,
      mimeType,
      modelUsed: opts.modelUsed,
      noteText: opts.noteText,
    };
  }

  private async extractDataUrlOrFetchBuffer(
    rawUrl: string,
    signal?: AbortSignal
  ): Promise<{ buf: Buffer; mimeType: string } | null> {
    const clean = String(rawUrl || '').trim();
    if (!clean) return null;
    const dataMatch = clean.match(/^data:([^;]+);base64,(.+)$/s);
    if (dataMatch) {
      return {
        mimeType: dataMatch[1] || 'image/png',
        buf: Buffer.from(dataMatch[2], 'base64'),
      };
    }
    if (/^https?:\/\//i.test(clean)) {
      const r = await fetch(clean, { signal });
      if (!r.ok) return null;
      const ab = await r.arrayBuffer();
      const ct = r.headers.get('content-type') || 'image/png';
      return {
        mimeType: ct.split(';')[0].trim() || 'image/png',
        buf: Buffer.from(ab),
      };
    }
    return null;
  }

  private async generateImageWithOpenAiCompat(opts: {
    baseUrl: string;
    apiKey: string;
    modelName: string;
    prompt: string;
    filename?: string;
    aspectRatio?: string;
    workspaceDir?: string;
    signal?: AbortSignal;
  }): Promise<{
    assetUrl: string;
    assetPath: string;
    workspaceCopyPath?: string;
    mimeType: string;
    modelUsed: string;
    noteText?: string;
  }> {
    const cleanPrompt = String(opts.prompt || '').trim();
    if (!cleanPrompt) {
      throw new Error('Image generation prompt cannot be empty.');
    }
    const cleanBase = String(opts.baseUrl || '').replace(/\/$/, '');
    const isOpenRouter = cleanBase.includes('openrouter.ai');
    const isPureOpenAiImage =
      cleanBase.includes('api.openai.com') && /^(dall-e-|gpt-image)/i.test(opts.modelName);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (opts.apiKey) headers['Authorization'] = `Bearer ${opts.apiKey}`;

    const aspectHint = opts.aspectRatio ? ` (${opts.aspectRatio} aspect ratio)` : '';
    let lastErr = '';
    let resolvedBuf: { buf: Buffer; mimeType: string } | null = null;
    let noteText = '';

    // Attempt 1: Multimodal Chat Completions (OpenRouter Gemini Nano Banana / GPT Image / Seedream etc.) without tools
    if (!isPureOpenAiImage) {
      try {
        const res = await fetch(`${cleanBase}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: opts.modelName,
            messages: [
              {
                role: 'user',
                content: `Generate a clean, high-resolution visual image${aspectHint}: ${cleanPrompt}`,
              },
            ],
            modalities: ['image', 'text'],
            stream: false,
          }),
          signal: opts.signal,
        });

        if (res.ok) {
          const json: any = await res.json();
          const msg = json?.choices?.[0]?.message || {};
          if (typeof msg.content === 'string' && msg.content.trim()) {
            noteText = msg.content.trim();
          }

          const imgList: any[] = Array.isArray(msg.images) ? msg.images : [];
          for (const item of imgList) {
            const url =
              item?.image_url?.url || item?.url || (typeof item === 'string' ? item : '');
            const parsed = await this.extractDataUrlOrFetchBuffer(url, opts.signal);
            if (parsed) {
              resolvedBuf = parsed;
              break;
            }
          }

          if (!resolvedBuf && Array.isArray(msg.content)) {
            for (const part of msg.content) {
              const url = part?.image_url?.url || part?.url;
              if (url) {
                const parsed = await this.extractDataUrlOrFetchBuffer(url, opts.signal);
                if (parsed) {
                  resolvedBuf = parsed;
                  break;
                }
              }
              const inline = part?.inline_data || part?.inlineData;
              if (inline?.data) {
                resolvedBuf = {
                  buf: Buffer.from(String(inline.data), 'base64'),
                  mimeType: String(inline.mime_type || inline.mimeType || 'image/png'),
                };
                break;
              }
            }
          }

          if (!resolvedBuf && typeof msg.content === 'string') {
            const inlineDataMatch = msg.content.match(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/);
            if (inlineDataMatch) {
              resolvedBuf = await this.extractDataUrlOrFetchBuffer(inlineDataMatch[0], opts.signal);
            }
          }

          if (!resolvedBuf) {
            lastErr = `Model ${opts.modelName} mengembalikan respons tanpa data gambar.`;
          }
        } else {
          const errTxt = await res.text();
          lastErr = `Image Chat API (${opts.modelName} • HTTP ${res.status}): ${errTxt.slice(0, 320)}`;
        }
      } catch (e: any) {
        if (opts.signal?.aborted) throw e;
        lastErr = e?.message || String(e);
      }
    }

    // Attempt 2: Dedicated Images API (/images for OpenRouter diffusion models, /images/generations for OpenAI-compat)
    if (!resolvedBuf) {
      const endpointsToTry = isOpenRouter
        ? [
            {
              url: `${cleanBase}/images`,
              payload: {
                model: opts.modelName,
                prompt: cleanPrompt,
                aspect_ratio: opts.aspectRatio || '16:9',
              },
            },
            {
              url: `${cleanBase}/images/generations`,
              payload: {
                model: opts.modelName,
                prompt: cleanPrompt,
              },
            },
          ]
        : [
            {
              url: `${cleanBase}/images/generations`,
              payload: {
                model: opts.modelName,
                prompt: cleanPrompt,
                n: 1,
              },
            },
          ];

      for (const ep of endpointsToTry) {
        try {
          const res = await fetch(ep.url, {
            method: 'POST',
            headers,
            body: JSON.stringify(ep.payload),
            signal: opts.signal,
          });
          if (!res.ok) {
            const errTxt = await res.text();
            lastErr = lastErr || `Images API (${opts.modelName} • HTTP ${res.status}): ${errTxt.slice(0, 320)}`;
            continue;
          }
          const json: any = await res.json();
          const b64 = json?.data?.[0]?.b64_json;
          if (b64) {
            resolvedBuf = {
              buf: Buffer.from(String(b64), 'base64'),
              mimeType: 'image/png',
            };
            break;
          }
          const rawUrl =
            json?.data?.[0]?.url ||
            json?.images?.[0]?.url ||
            json?.images?.[0]?.image_url?.url ||
            '';
          if (rawUrl) {
            const parsed = await this.extractDataUrlOrFetchBuffer(rawUrl, opts.signal);
            if (parsed) {
              resolvedBuf = parsed;
              break;
            }
          }
        } catch (e: any) {
          if (opts.signal?.aborted) throw e;
          lastErr = lastErr || e?.message || String(e);
        }
      }
    }

    if (!resolvedBuf) {
      throw new Error(lastErr || `Gagal generate gambar via ${opts.modelName}.`);
    }

    return this.saveGeneratedImageBuffer(resolvedBuf.buf, resolvedBuf.mimeType, {
      prompt: cleanPrompt,
      filename: opts.filename,
      workspaceDir: opts.workspaceDir,
      modelUsed: opts.modelName,
      noteText,
    });
  }

  private async generateImageAuto(opts: {
    prompt: string;
    filename?: string;
    aspectRatio?: string;
    preferredModel?: string;
    workspaceDir?: string;
    signal?: AbortSignal;
  }): Promise<{
    assetUrl: string;
    assetPath: string;
    workspaceCopyPath?: string;
    mimeType: string;
    modelUsed: string;
    noteText?: string;
  }> {
    const settings = this.storage.getSettings();
    const providers = (settings?.providers || {}) as Record<string, any>;
    const hasGemini = Boolean(
      (Object.values(providers).find(
        (p) =>
          p &&
          p.enabled !== false &&
          (p.id === 'gemini' || p.templateId === 'gemini' || p.protocol === 'gemini-openai') &&
          String(p.apiKey || '').trim()
      ) as any)?.apiKey ||
        process.env.GEMINI_API_KEY?.trim() ||
        process.env.GOOGLE_API_KEY?.trim()
    );

    let geminiErr: any = null;
    if (hasGemini) {
      try {
        return await this.generateImageWithGoogleGemini(opts);
      } catch (e: any) {
        if (opts.signal?.aborted) throw e;
        geminiErr = e;
      }
    }

    const fallbackProviders = Object.values(providers).filter(
      (p: any) =>
        p &&
        p.enabled !== false &&
        p.protocol !== 'opencode-cli' &&
        p.protocol !== 'anthropic' &&
        p.id !== 'gemini' &&
        String(p.apiKey || '').trim() &&
        (p.id === 'openrouter' ||
          String(p.baseUrl || '').includes('openrouter.ai') ||
          p.id === 'openai' ||
          String(p.baseUrl || '').includes('api.openai.com'))
    );

    for (const fp of fallbackProviders as any[]) {
      const enabledModels: any[] = Array.isArray(fp.models)
        ? fp.models.filter((m: any) => m?.enabled !== false)
        : [];
      const pickedImageModel = enabledModels.find(
        (m: any) =>
          m.supportsImageGen ||
          /image|imagen|banana|flux|seedream|recraft|ideogram|dall-e/i.test(String(m.id || ''))
      );
      const modelName =
        pickedImageModel?.id ||
        (fp.id === 'openrouter' || String(fp.baseUrl || '').includes('openrouter.ai')
          ? 'google/gemini-2.5-flash-image'
          : 'gpt-image-1');

      try {
        return await this.generateImageWithOpenAiCompat({
          baseUrl: fp.baseUrl,
          apiKey: fp.apiKey,
          modelName,
          prompt: opts.prompt,
          filename: opts.filename,
          aspectRatio: opts.aspectRatio,
          workspaceDir: opts.workspaceDir,
          signal: opts.signal,
        });
      } catch (e: any) {
        if (opts.signal?.aborted) throw e;
        if (!geminiErr) geminiErr = e;
      }
    }

    if (geminiErr) throw geminiErr;
    return await this.generateImageWithGoogleGemini(opts);
  }

  private async runViaDirectApiWithHarness(
    payload: SendMessagePayload,
    workspaceDir: string,
    signal: AbortSignal,
    emit: (event: any) => void
  ): Promise<void> {
    const settings = this.storage.getSettings();
    const [providerId, ...modelParts] = payload.model.split('/');
    const modelName = modelParts.join('/') || payload.model;
    const providerCfg = settings?.providers?.[providerId];

    if (!providerCfg || providerCfg.enabled === false) {
      throw new Error(
        `Provider "${providerId}" belum dihubungkan atau dinonaktifkan. Buka Settings > Providers & Models.`
      );
    }

    const isGeminiProvider =
      providerCfg.protocol === 'gemini-openai' ||
      providerCfg.templateId === 'gemini' ||
      providerId === 'gemini';
    const isAnthropicProvider =
      providerCfg.protocol === 'anthropic' ||
      providerCfg.templateId === 'anthropic' ||
      providerId === 'anthropic';
    const isLocalProvider = providerCfg.authType === 'local' || providerId === 'ollama';

    const apiKey =
      providerCfg.apiKey ||
      (isGeminiProvider
        ? process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || ''
        : '');
    if (!apiKey && !isLocalProvider) {
      throw new Error(
        `API Key untuk provider "${providerCfg.name}" belum diisi. Buka Settings > Providers & Models.`
      );
    }

    const systemPrompt = this.buildSystemPrompt(payload);
    const effectiveWebEnabled = Boolean(payload.webEnabled || payload.researchMode);
    const mcpTools = payload.agentMode !== 'chat' ? this.mcpHost.getAllConnectedTools() : [];
    const useLazyMcpRouter = mcpTools.length > 40;
    const thinkingLevel: ThinkingLevel = payload.thinking ?? settings?.defaultThinking ?? 'med';

    // Seamless mode when user selects a dedicated Image Generation model (Google Gemini, OpenRouter, OpenAI, etc.):
    // generate the image via its native image endpoint (without unsupported tool_calls), then either integrate it
    // into the existing <antArtifact> UI page using a companion text/code model or present it in Stitch Canvas.
    const provModelEntry = Array.isArray(providerCfg.models)
      ? providerCfg.models.find((m: any) => m?.id === modelName)
      : undefined;
    const isDedicatedImageModel =
      !isAnthropicProvider &&
      (Boolean(provModelEntry?.supportsImageGen) ||
        /image|imagen|banana|flux|seedream|recraft|ideogram|dall-e/i.test(modelName));

    if (isDedicatedImageModel) {
      const lastUser = [...payload.messages].reverse().find((m) => m.role === 'user');
      const userReq = String(lastUser?.content || 'Modern editorial hero visual').trim();
      const prevArtifactMsg = [...payload.messages]
        .slice(0, -1)
        .reverse()
        .find((m) => /<antArtifact\b/i.test(m.content || ''));
      const artifactTitleMatch = prevArtifactMsg?.content?.match(/title=["']([^"']+)["']/i);
      const imagePrompt = artifactTitleMatch
        ? `${userReq}. Style cohesive with web UI design titled "${artifactTitleMatch[1]}".`
        : userReq;

      const genCallId = `gen-img-${Date.now()}`;
      const genStartedAt = Date.now();
      emit({
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        type: 'tool-call-start',
        toolCall: {
          id: genCallId,
          name: 'generate_image',
          source: 'harness',
          args: { prompt: imagePrompt, model: modelName, aspectRatio: '16:9' },
          status: 'running',
          startedAt: genStartedAt,
        },
      });

      let gen: Awaited<ReturnType<OpenCodeBridge['generateImageWithGoogleGemini']>>;
      try {
        gen = isGeminiProvider
          ? await this.generateImageWithGoogleGemini({
              prompt: imagePrompt,
              aspectRatio: '16:9',
              preferredModel: modelName,
              workspaceDir,
              signal,
            })
          : await this.generateImageWithOpenAiCompat({
              baseUrl: providerCfg.baseUrl,
              apiKey,
              modelName,
              prompt: imagePrompt,
              aspectRatio: '16:9',
              workspaceDir,
              signal,
            });
      } catch (imgErr: any) {
        emit({
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          type: 'tool-call-update',
          toolCall: {
            id: genCallId,
            name: 'generate_image',
            source: 'harness',
            args: { prompt: imagePrompt, model: modelName, aspectRatio: '16:9' },
            status: 'error',
            output: imgErr?.message || String(imgErr),
            startedAt: genStartedAt,
            finishedAt: Date.now(),
          },
        });
        throw imgErr;
      }

      emit({
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        type: 'tool-call-update',
        toolCall: {
          id: genCallId,
          name: 'generate_image',
          source: 'harness',
          args: { prompt: imagePrompt, model: modelName, aspectRatio: '16:9' },
          status: 'completed',
          output: `Generated via ${gen.modelUsed}\nAsset URL: ${gen.assetUrl}\nSaved: ${gen.assetPath}`,
          startedAt: genStartedAt,
          finishedAt: Date.now(),
        },
      });

      const wantsEmbedInExistingUi = Boolean(
        prevArtifactMsg ||
          /\b(landing\s*page|halaman|design|ui|tempel|pasang|embed|page|website|hero|background|section|ganti)\b/i.test(
            userReq
          )
      );

      let embedded = false;
      if (wantsEmbedInExistingUi && prevArtifactMsg) {
        const enabledNonImage = (Array.isArray(providerCfg.models) ? providerCfg.models : []).find(
          (m: any) =>
            m?.enabled !== false &&
            m?.id &&
            !m?.supportsImageGen &&
            !/image|imagen|banana|flux|seedream|recraft|ideogram|dall-e/i.test(String(m.id))
        );
        const companionTextModel = isGeminiProvider
          ? 'gemini-2.5-flash'
          : providerId === 'openrouter' || String(providerCfg.baseUrl || '').includes('openrouter.ai')
          ? enabledNonImage?.id || 'google/gemini-2.5-flash'
          : providerId === 'openai' || String(providerCfg.baseUrl || '').includes('api.openai.com')
          ? enabledNonImage?.id || 'gpt-4.1-mini'
          : enabledNonImage?.id || '';

        if (companionTextModel) {
          try {
            const embedMsgs: any[] = [
              { role: 'system', content: systemPrompt },
              ...payload.messages.slice(-8).map((m) => ({
                role: m.role,
                content: m.content,
              })),
              {
                role: 'user',
                content: `An image has just been generated via ${gen.modelUsed} at URL: ${gen.assetUrl}\nNow update the previous <antArtifact> (reusing its exact \`identifier\` attribute so Stitch Canvas versions it cleanly in place) to integrate \`<img src="${gen.assetUrl}" ... />\` or CSS \`background-image: url('${gen.assetUrl}')\` seamlessly into the design per my request: "${userReq}". Emit the complete updated <antArtifact> block.`,
              },
            ];
            await this.callOpenAiCompatStream(
              isGeminiProvider ? 'gemini' : providerId,
              providerCfg.baseUrl,
              apiKey,
              companionTextModel,
              embedMsgs,
              undefined,
              thinkingLevel,
              signal,
              payload,
              emit
            );
            embedded = true;
          } catch {
            embedded = false;
          }
        }
      }

      if (!embedded) {
        const escPrompt = userReq.replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, 140);
        const markdownAndArtifact = [
          `Gambar berhasil digenerate dengan \`${gen.modelUsed}\`:`,
          ``,
          `![Generated Image](${gen.assetUrl})`,
          ``,
          `- **Asset URL (siap tempel ke HTML/React):** \`${gen.assetUrl}\``,
          `- **File:** \`${gen.assetPath}\``,
          ``,
          `<antArtifact identifier="generated-visual-asset" type="text/html" title="Generated Visual Asset" viewport="desktop">`,
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `<meta charset="utf-8" />`,
          `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`,
          `<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0D0F17;color:#E8ECF5;font-family:Inter,system-ui,sans-serif;padding:24px;box-sizing:border-box}.card{max-width:1040px;width:100%;border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,0.12);background:#151824;box-shadow:0 24px 64px rgba(0,0,0,0.5)}img{display:block;width:100%;max-height:660px;object-fit:cover}.cap{padding:14px 18px;font-size:13px;color:#9CA3AF;display:flex;justify-content:space-between;gap:12px}</style>`,
          `</head>`,
          `<body>`,
          `  <div class="card">`,
          `    <img src="${gen.assetUrl}" alt="${escPrompt}" />`,
          `    <div class="cap"><span>${escPrompt}</span><span>${gen.modelUsed}</span></div>`,
          `  </div>`,
          `</body>`,
          `</html>`,
          `</antArtifact>`,
        ].join('\n');
        emit({
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          type: 'text-delta',
          delta: markdownAndArtifact,
        });
      }
      return;
    }

    // Filter harness tools (include web_search/web_fetch if webEnabled or researchMode or harness active)
    const activeHarnessTools = HARNESS_TOOL_DEFINITIONS.filter((t) => {
      if ((t.name === 'web_search' || t.name === 'web_fetch') && !effectiveWebEnabled && payload.agentMode === 'chat') {
        return false;
      }
      return true;
    });

    const mcpOpenAiTools =
      payload.agentMode !== 'chat'
        ? useLazyMcpRouter
          ? [
              {
                type: 'function',
                function: {
                  name: 'mcp_search_tools',
                  description:
                    'Search connected MCP servers (like local-mcp and 1mcp) for tools matching a keyword or server name, returning tool names, descriptions, and JSON input schemas.',
                  parameters: {
                    type: 'object',
                    properties: {
                      query: { type: 'string', description: 'Keyword to match tool names/descriptions' },
                      server: { type: 'string', description: 'Optional MCP server name filter' },
                    },
                    required: ['query'],
                  },
                },
              },
              {
                type: 'function',
                function: {
                  name: 'mcp_call_tool',
                  description: 'Execute any tool from a connected MCP server discovered via mcp_search_tools.',
                  parameters: {
                    type: 'object',
                    properties: {
                      server: { type: 'string', description: 'Exact serverName' },
                      tool: { type: 'string', description: 'Exact MCP tool name' },
                      arguments: { type: 'object', description: 'Arguments matching tool inputSchema' },
                    },
                    required: ['server', 'tool'],
                  },
                },
              },
            ]
          : mcpTools.map((mt) => ({
              type: 'function',
              function: {
                name: `mcp__${mt.serverName}__${mt.name}`,
                description: `[MCP:${mt.serverName}] ${mt.description || ''}`,
                parameters: mt.inputSchema || { type: 'object', properties: {} },
              },
            }))
        : [];

    const includeTools =
      payload.agentMode !== 'chat' ||
      effectiveWebEnabled ||
      !isLocalProvider;
    const harnessDefsToSend =
      payload.agentMode === 'chat'
        ? activeHarnessTools.filter(
            (t) =>
              t.name === 'generate_image' ||
              t.name === 'render_canvas' ||
              (effectiveWebEnabled &&
                (t.name === 'web_search' ||
                  t.name === 'web_fetch' ||
                  t.name === 'load_skill' ||
                  t.name === 'manage_tasks' ||
                  t.name === 'delegate_subagent'))
          )
        : activeHarnessTools;

    const openAiTools = includeTools
      ? [
          ...harnessDefsToSend.map((t) => ({
            type: 'function',
            function: {
              name: t.name,
              description: t.description,
              parameters: t.input_schema,
            },
          })),
          ...mcpOpenAiTools,
        ]
      : undefined;

    const conversationMsgs: any[] = [
      { role: 'system', content: systemPrompt },
      ...payload.messages.map((m, idx) => {
        const isLastUser = idx === payload.messages.length - 1 && m.role === 'user';
        const effectiveContent = isLastUser
          ? this.expandSkillTagsInText(m.content || '', workspaceDir)
          : m.content;
        if (m.attachments?.some((a) => a.dataUrl || a.textContent)) {
          const contentParts: any[] = [
            {
              type: 'text',
              text:
                effectiveContent?.trim() ||
                'Please inspect and respond to the attached image/file(s).',
            },
          ];
          for (const att of m.attachments) {
            const mime = (att.mimeType || '').toLowerCase();
            if (att.textContent) {
              contentParts.push({ type: 'text', text: `\n[File: ${att.name}]\n${att.textContent}` });
            } else if ((mime === 'image/svg+xml' || att.name?.toLowerCase().endsWith('.svg')) && att.dataUrl) {
              const match = String(att.dataUrl).match(/^data:[^;]+;base64,(.+)$/);
              const svgXml = match ? Buffer.from(match[1], 'base64').toString('utf-8') : att.dataUrl;
              contentParts.push({ type: 'text', text: `\n[Attached SVG: ${att.name}]\n${svgXml}` });
            } else if (att.dataUrl) {
              contentParts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
            }
          }
          return { role: m.role, content: contentParts };
        }
        return { role: m.role, content: effectiveContent };
      }),
    ];

    const collectedCitations: Array<{ index: number; title: string; url: string; domain: string; snippet?: string }> = [];
    const project = this.storage.getProjectById(payload.projectId);
    const maxSteps = payload.researchMode ? 14 : 8;

    for (let step = 0; step < maxSteps; step++) {
      if (signal.aborted) break;

      let assistantText = '';
      let orderedCalls: Array<{ id: string; name: string; argsRaw: string }> = [];

      if (isAnthropicProvider) {
        const res = await this.callAnthropicMessagesStream(
          providerCfg.baseUrl,
          apiKey,
          modelName,
          systemPrompt,
          conversationMsgs.slice(1),
          openAiTools,
          thinkingLevel,
          signal,
          payload,
          emit
        );
        assistantText = res.assistantText;
        orderedCalls = res.toolCalls;
      } else {
        const compatId = isGeminiProvider ? 'gemini' : providerId;
        const res = await this.callOpenAiCompatStream(
          compatId,
          providerCfg.baseUrl,
          apiKey,
          modelName,
          conversationMsgs,
          openAiTools,
          thinkingLevel,
          signal,
          payload,
          emit
        );
        assistantText = res.assistantText;
        orderedCalls = res.toolCalls;
      }

      if (orderedCalls.length === 0 && assistantText) {
        orderedCalls = parseFallbackToolCalls(assistantText);
      }

      if (orderedCalls.length === 0) {
        break;
      }

      conversationMsgs.push({
        role: 'assistant',
        content: assistantText || null,
        tool_calls: orderedCalls.map((c) => ({
          id: c.id,
          type: 'function',
          function: { name: c.name, arguments: c.argsRaw || '{}' },
        })),
      });

      for (const call of orderedCalls) {
        let parsedArgs: Record<string, any> = {};
        try {
          parsedArgs = JSON.parse(call.argsRaw || '{}');
        } catch {}

        const isDirectMcp = call.name.startsWith('mcp__');
        const isLazyMcp = call.name === 'mcp_search_tools' || call.name === 'mcp_call_tool';
        const toolCallItem: any = {
          id: call.id,
          name: call.name,
          source: isDirectMcp || isLazyMcp ? 'mcp' : 'harness',
          args: parsedArgs,
          status: 'running',
          startedAt: Date.now(),
        };

        const outsideWorkspace = this.harness.isOutsideWorkspaceCall(call.name, parsedArgs, workspaceDir);
        let newWebDomain: string | null = null;
        if (call.name === 'web_fetch' && parsedArgs.url) {
          try {
            const d = new URL(String(parsedArgs.url)).hostname.replace(/^www\./, '');
            const approved: string[] = settings?.approvedWebDomains || [];
            if (!approved.includes(d)) newWebDomain = d;
          } catch {}
        }

        const needsApproval =
          outsideWorkspace ||
          (payload.agentMode === 'harness-ask' &&
            (Boolean(newWebDomain) ||
              (!(settings?.autoApproveSafeTools && SAFE_READONLY_TOOLS.has(call.name)) &&
                !(project?.alwaysAllowedTools?.includes(call.name)))));

        let allowOutside = false;
        if (needsApproval) {
          toolCallItem.status = 'pending-approval';
          emit({
            conversationId: payload.conversationId,
            messageId: payload.messageId,
            type: 'permission-request',
            toolCall: toolCallItem,
          });

          const decision = await this.harness.waitForPermission(call.id);
          if (decision === 'deny') {
            toolCallItem.status = 'denied';
            toolCallItem.output = 'User denied permission to run this tool.';
            toolCallItem.finishedAt = Date.now();
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'tool-call-update',
              toolCall: toolCallItem,
            });
            conversationMsgs.push({
              role: 'tool',
              tool_call_id: call.id,
              content: toolCallItem.output,
            });
            continue;
          }

          allowOutside = outsideWorkspace;
          if (decision === 'always-allow') {
            if (newWebDomain) {
              const curApproved: string[] = this.storage.getSettings()?.approvedWebDomains || [];
              if (!curApproved.includes(newWebDomain)) {
                this.storage.updateSettings({ approvedWebDomains: [...curApproved, newWebDomain] });
              }
            } else if (project) {
              const projects = this.storage.getAllState().projects.map((p: any) =>
                p.id === project.id
                  ? { ...p, alwaysAllowedTools: [...new Set([...(p.alwaysAllowedTools || []), call.name])] }
                  : p
              );
              this.storage.saveProjects(projects);
            }
          }
          toolCallItem.status = 'running';
        }

        emit({
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          type: 'tool-call-start',
          toolCall: toolCallItem,
        });

        let resultOutput = '';
        let resultDiff: any = undefined;
        let resultImage: string | undefined = undefined;
        let ok = true;

        if (call.name === 'mcp_search_tools') {
          const query = String(parsedArgs.query || '').toLowerCase();
          const serverFilter = parsedArgs.server ? String(parsedArgs.server).toLowerCase() : '';
          const matches = mcpTools
            .filter((mt) => {
              if (serverFilter && mt.serverName.toLowerCase() !== serverFilter) return false;
              if (!query) return true;
              return (
                mt.name.toLowerCase().includes(query) ||
                (mt.description || '').toLowerCase().includes(query) ||
                mt.serverName.toLowerCase().includes(query)
              );
            })
            .slice(0, 20)
            .map((mt) => ({
              server: mt.serverName,
              tool: mt.name,
              description: mt.description || '',
              inputSchema: mt.inputSchema || { type: 'object', properties: {} },
            }));
          resultOutput = JSON.stringify(
            { totalConnectedMcpTools: mcpTools.length, matchCount: matches.length, matches },
            null,
            2
          );
        } else if (call.name === 'mcp_call_tool') {
          const serverName = String(parsedArgs.server || '');
          const mcpToolName = String(parsedArgs.tool || '');
          const toolArgs =
            parsedArgs.arguments && typeof parsedArgs.arguments === 'object' ? parsedArgs.arguments : {};
          try {
            resultOutput = await this.mcpHost.callTool(serverName, mcpToolName, toolArgs);
          } catch (e: any) {
            ok = false;
            resultOutput = e?.message || String(e);
          }
        } else if (isDirectMcp) {
          const [, serverName, ...toolNameParts] = call.name.split('__');
          const mcpToolName = toolNameParts.join('__');
          try {
            resultOutput = await this.mcpHost.callTool(serverName, mcpToolName, parsedArgs);
          } catch (e: any) {
            ok = false;
            resultOutput = e?.message || String(e);
          }
        } else if (call.name === 'load_skill') {
          const workspacePaths = workspaceDir ? [workspaceDir] : project?.workspacePath ? [project.workspacePath] : [];
          const loaded = this.skillRegistry.loadSkill(
            String(parsedArgs.name || ''),
            settings?.disabledSkills || [],
            workspacePaths
          );
          ok = loaded.found && loaded.enabled;
          resultOutput = loaded.content;
        } else if (call.name === 'manage_tasks') {
          const rawTasks = Array.isArray(parsedArgs.tasks) ? parsedArgs.tasks : [];
          const normalized = rawTasks.map((t: any, idx: number) => ({
            id: String(t.id || `task-${Date.now()}-${idx}`),
            title: String(t.title || `Task ${idx + 1}`),
            status: ['pending', 'in_progress', 'done', 'blocked'].includes(t.status)
              ? t.status
              : 'pending',
            notes: t.notes ? String(t.notes) : undefined,
            createdAt: Number(t.createdAt) || Date.now(),
          }));
          emit({
            conversationId: payload.conversationId,
            messageId: payload.messageId,
            type: 'tasks-update',
            tasks: normalized,
          });
          resultOutput = JSON.stringify({ updatedCount: normalized.length, tasks: normalized });
        } else if (call.name === 'delegate_subagent') {
          const role = String(parsedArgs.role || 'Specialist');
          const task = String(parsedArgs.task || '');
          const subId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const startedAt = Date.now();
          emit({
            conversationId: payload.conversationId,
            messageId: payload.messageId,
            type: 'subagent-update',
            subagent: { id: subId, role, task, status: 'running', startedAt },
          });
          try {
            const subOut = await this.runSubagentTask(role, task, workspaceDir, payload.model);
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'subagent-update',
              subagent: {
                id: subId,
                role,
                task,
                status: 'completed',
                output: subOut,
                startedAt,
                finishedAt: Date.now(),
              },
            });
            resultOutput = subOut || 'Subagent returned empty output.';
          } catch (e: any) {
            ok = false;
            const errMsg = e?.message || String(e);
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'subagent-update',
              subagent: {
                id: subId,
                role,
                task,
                status: 'error',
                output: errMsg,
                startedAt,
                finishedAt: Date.now(),
              },
            });
            resultOutput = errMsg;
          }
        } else if (call.name === 'run_code') {
          const lang = parsedArgs.language === 'python' ? 'python' : 'javascript';
          const sbRes = await runSandboxCode({
            language: lang,
            code: String(parsedArgs.code || ''),
          });
          ok = sbRes.success;
          resultOutput = [
            `[Sandbox: ${sbRes.language} • exit=${sbRes.exitCode} • ${sbRes.durationMs}ms]`,
            sbRes.stdout ? `STDOUT:\n${sbRes.stdout}` : '',
            sbRes.stderr ? `STDERR:\n${sbRes.stderr}` : '',
            sbRes.images?.length
              ? `Generated ${sbRes.images.length} visual output(s): ${sbRes.images.map((i) => i.name).join(', ')}`
              : '',
          ]
            .filter(Boolean)
            .join('\n\n');
          if (sbRes.images?.[0]?.dataUrl) {
            resultImage = sbRes.images[0].dataUrl;
          }
        } else if (
          call.name === 'browser_navigate' ||
          call.name === 'browser_read_page' ||
          call.name === 'browser_click' ||
          call.name === 'browser_type'
        ) {
          if (!this.browserDispatcher) {
            ok = false;
            resultOutput = 'Embedded browser bridge is not available.';
          } else {
            const actionMap: Record<string, BrowserAgentBridgeCmd['action']> = {
              browser_navigate: 'navigate',
              browser_read_page: 'read_page',
              browser_click: 'click',
              browser_type: 'type',
            };
            const bRes = await this.browserDispatcher({
              action: actionMap[call.name],
              url: parsedArgs.url ? String(parsedArgs.url) : undefined,
              selector: parsedArgs.selector ? String(parsedArgs.selector) : undefined,
              text: parsedArgs.text !== undefined ? String(parsedArgs.text) : undefined,
            });
            ok = bRes.ok;
            resultOutput = bRes.output;
            if (bRes.imageDataUrl) {
              resultImage = bRes.imageDataUrl;
            }
          }
        } else if (call.name === 'generate_image') {
          try {
            const gen = await this.generateImageAuto({
              prompt: String(parsedArgs.prompt || ''),
              filename: parsedArgs.filename ? String(parsedArgs.filename) : undefined,
              aspectRatio: parsedArgs.aspectRatio ? String(parsedArgs.aspectRatio) : undefined,
              workspaceDir,
              signal,
            });
            resultOutput = [
              `Image generated successfully (${gen.modelUsed}).`,
              `Canvas Asset URL: ${gen.assetUrl}`,
              `Saved Asset Path: ${gen.assetPath}`,
              gen.workspaceCopyPath ? `Workspace Asset Copy: ${gen.workspaceCopyPath}` : '',
              `Embed directly inside <antArtifact> HTML/React using <img src="${gen.assetUrl}" ... /> (do NOT paste base64 data).`,
            ]
              .filter(Boolean)
              .join('\n');
          } catch (e: any) {
            ok = false;
            resultOutput = e?.message || String(e);
          }
        } else if (call.name === 'web_search') {
          try {
            const sr = await this.webTools.webSearch(
              String(parsedArgs.query || ''),
              Number(parsedArgs.max_results) || 5,
              settings
            );
            resultOutput = sr.formattedText;
            for (const r of sr.results) {
              if (!collectedCitations.some((c) => c.url === r.url)) {
                collectedCitations.push({
                  index: collectedCitations.length + 1,
                  title: r.title,
                  url: r.url,
                  domain: r.domain,
                  snippet: r.snippet,
                });
              }
            }
            if (collectedCitations.length > 0) {
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'citations',
                citations: [...collectedCitations],
              });
            }
          } catch (e: any) {
            ok = false;
            resultOutput = e?.message || String(e);
          }
        } else if (call.name === 'web_fetch') {
          try {
            const fetched = await this.webTools.webFetch(
              String(parsedArgs.url || ''),
              parsedArgs.extract === 'text' ? 'text' : 'markdown'
            );
            resultOutput = fetched.wrappedOutput;
            if (!collectedCitations.some((c) => c.url === fetched.url)) {
              collectedCitations.push({
                index: collectedCitations.length + 1,
                title: fetched.title,
                url: fetched.url,
                domain: fetched.domain,
              });
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'citations',
                citations: [...collectedCitations],
              });
            }
          } catch (e: any) {
            ok = false;
            resultOutput = e?.message || String(e);
          }
        } else {
          const res = await this.harness.executeTool(call.name, parsedArgs, workspaceDir, allowOutside);
          ok = res.success;
          resultOutput = res.output;
          resultDiff = res.diff;
          resultImage = res.imageDataUrl;
        }

        toolCallItem.status = ok ? 'completed' : 'error';
        toolCallItem.output = resultOutput;
        toolCallItem.diff = resultDiff;
        toolCallItem.finishedAt = Date.now();

        emit({
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          type: 'tool-call-update',
          toolCall: toolCallItem,
        });

        conversationMsgs.push({
          role: 'tool',
          tool_call_id: call.id,
          content: resultOutput,
        });

        if (resultImage) {
          conversationMsgs.push({
            role: 'user',
            content: [
              { type: 'text', text: '[Captured screen snapshot from capture_screen tool]' },
              { type: 'image_url', image_url: { url: resultImage } },
            ],
          });
        }
      }
    }
  }

  private async callOpenAiCompatStream(
    providerId: string,
    baseUrlRaw: string,
    apiKey: string,
    modelName: string,
    conversationMsgs: any[],
    openAiTools: any[] | undefined,
    thinkingLevel: ThinkingLevel,
    signal: AbortSignal,
    payload: SendMessagePayload,
    emit: (event: any) => void
  ): Promise<{ assistantText: string; toolCalls: Array<{ id: string; name: string; argsRaw: string }> }> {
    let cleanBase = baseUrlRaw.replace(/\/$/, '');
    if (providerId === 'gemini' && cleanBase === 'https://generativelanguage.googleapis.com/v1beta') {
      cleanBase = 'https://generativelanguage.googleapis.com/v1beta/openai';
    }
    const endpoint = `${cleanBase}/chat/completions`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

    const effectiveModel =
      providerId === 'gemini' && modelName === 'gemini-2.5-flash-lite'
        ? 'gemini-3.5-flash-lite'
        : modelName;
    const body: any = {
      model: effectiveModel,
      messages: conversationMsgs,
      stream: true,
    };
    if (openAiTools && openAiTools.length > 0) {
      body.tools = openAiTools;
    }
    if (thinkingLevel !== 'off' && (providerId === 'openai' || providerId === 'gemini' || providerId === 'openrouter')) {
      body.reasoning_effort = thinkingLevel === 'med' ? 'medium' : thinkingLevel;
    }

    let res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      if (
        body.tools &&
        /support tool|tool use|tool_choice|function calling|tool compatibility/i.test(errText)
      ) {
        delete body.tools;
        res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal,
        });
        if (!res.ok) {
          const retryErrText = await res.text();
          throw new Error(`API Error (${res.status}): ${retryErrText.slice(0, 400)}`);
        }
      } else {
        throw new Error(`API Error (${res.status}): ${errText.slice(0, 400)}`);
      }
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('ReadableStream not supported');

    const decoder = new TextDecoder();
    let sseBuffer = '';
    let assistantText = '';
    const toolCallsAcc = new Map<number, { id: string; name: string; argsRaw: string }>();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = sseBuffer.indexOf('\n')) !== -1) {
        const line = sseBuffer.slice(0, idx).trim();
        sseBuffer = sseBuffer.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') continue;

        try {
          const json = JSON.parse(dataStr);
          const delta = json.choices?.[0]?.delta;
          if (!delta) continue;

          if (delta.reasoning_content) {
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'thinking-delta',
              delta: delta.reasoning_content,
            });
          }

          if (delta.content) {
            assistantText += delta.content;
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'text-delta',
              delta: delta.content,
            });
          }

          if (Array.isArray(delta.tool_calls)) {
            for (const tc of delta.tool_calls) {
              const tcIdx = tc.index ?? 0;
              const existing = toolCallsAcc.get(tcIdx) || {
                id: tc.id || `tc-${Date.now()}-${tcIdx}`,
                name: '',
                argsRaw: '',
              };
              if (tc.id) existing.id = tc.id;
              if (tc.function?.name) existing.name += tc.function.name;
              if (tc.function?.arguments) existing.argsRaw += tc.function.arguments;
              toolCallsAcc.set(tcIdx, existing);
            }
          }
        } catch {}
      }
    }

    return { assistantText, toolCalls: Array.from(toolCallsAcc.values()) };
  }

  private async callAnthropicMessagesStream(
    baseUrlRaw: string,
    apiKey: string,
    modelName: string,
    systemPrompt: string,
    msgs: any[],
    openAiTools: any[] | undefined,
    thinkingLevel: ThinkingLevel,
    signal: AbortSignal,
    payload: SendMessagePayload,
    emit: (event: any) => void
  ): Promise<{ assistantText: string; toolCalls: Array<{ id: string; name: string; argsRaw: string }> }> {
    const endpoint = `${baseUrlRaw.replace(/\/$/, '')}/messages`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    };

    const anthropicMsgs: any[] = [];
    for (const m of msgs) {
      if (m.role === 'tool') {
        anthropicMsgs.push({
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: m.tool_call_id, content: String(m.content || '') }],
        });
      } else if (m.role === 'assistant' && Array.isArray(m.tool_calls)) {
        const blocks: any[] = [];
        if (m.content) blocks.push({ type: 'text', text: m.content });
        for (const tc of m.tool_calls) {
          let input = {};
          try { input = JSON.parse(tc.function.arguments || '{}'); } catch {}
          blocks.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input });
        }
        anthropicMsgs.push({ role: 'assistant', content: blocks });
      } else if (Array.isArray(m.content)) {
        const blocks = m.content.map((part: any) => {
          if (part.type === 'image_url' && part.image_url?.url) {
            const match = String(part.image_url.url).match(/^data:([^;]+);base64,(.+)$/);
            if (match) {
              return {
                type: 'image',
                source: { type: 'base64', media_type: match[1], data: match[2] },
              };
            }
          }
          return { type: 'text', text: part.text || '' };
        });
        anthropicMsgs.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: blocks });
      } else {
        anthropicMsgs.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') });
      }
    }

    const body: any = {
      model: modelName,
      max_tokens: 8192,
      system: systemPrompt,
      messages: anthropicMsgs,
      stream: true,
    };

    if (openAiTools && openAiTools.length > 0) {
      body.tools = openAiTools.map((t) => ({
        name: t.function.name,
        description: t.function.description,
        input_schema: t.function.parameters || { type: 'object', properties: {} },
      }));
    }

    if (thinkingLevel !== 'off') {
      const budgetMap = { low: 1024, med: 4096, high: 10240 };
      body.thinking = { type: 'enabled', budget_tokens: budgetMap[thinkingLevel] };
      body.max_tokens = Math.max(8192, budgetMap[thinkingLevel] + 4096);
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Anthropic API Error (${res.status}): ${errText.slice(0, 400)}`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('ReadableStream not supported');

    const decoder = new TextDecoder();
    let sseBuffer = '';
    let assistantText = '';
    const blockTools = new Map<number, { id: string; name: string; argsRaw: string }>();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = sseBuffer.indexOf('\n')) !== -1) {
        const line = sseBuffer.slice(0, idx).trim();
        sseBuffer = sseBuffer.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        try {
          const ev = JSON.parse(dataStr);
          if (ev.type === 'content_block_start' && ev.content_block?.type === 'tool_use') {
            blockTools.set(ev.index, {
              id: ev.content_block.id || `ant-tc-${Date.now()}`,
              name: ev.content_block.name || '',
              argsRaw: '',
            });
          } else if (ev.type === 'content_block_delta') {
            if (ev.delta?.type === 'text_delta' && ev.delta.text) {
              assistantText += ev.delta.text;
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'text-delta',
                delta: ev.delta.text,
              });
            } else if (ev.delta?.type === 'thinking_delta' && ev.delta.thinking) {
              emit({
                conversationId: payload.conversationId,
                messageId: payload.messageId,
                type: 'thinking-delta',
                delta: ev.delta.thinking,
              });
            } else if (ev.delta?.type === 'input_json_delta' && ev.delta.partial_json) {
              const cur = blockTools.get(ev.index);
              if (cur) cur.argsRaw += ev.delta.partial_json;
            }
          }
        } catch {}
      }
    }

    return { assistantText, toolCalls: Array.from(blockTools.values()) };
  }

  async runUtilityPrompt(prompt: string, preferredModel?: string): Promise<string> {
    const settings = this.storage.getSettings();
    const model = preferredModel || settings?.defaultModel || 'opencode-go/beam-free';
    const [providerId, ...rest] = model.split('/');
    const modelName = rest.join('/') || model;
    const providerCfg = settings?.providers?.[providerId];

    // Prefer direct API if key is set, else OpenCode CLI
    if (providerCfg && (providerCfg.apiKey || providerId === 'ollama') && providerId !== 'anthropic') {
      try {
        let base = providerCfg.baseUrl.replace(/\/$/, '');
        if (providerId === 'gemini' && base === 'https://generativelanguage.googleapis.com/v1beta') {
          base = 'https://generativelanguage.googleapis.com/v1beta/openai';
        }
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (providerCfg.apiKey) headers['Authorization'] = `Bearer ${providerCfg.apiKey}`;
        const effectiveUtilModel =
          providerId === 'gemini' && modelName === 'gemini-2.5-flash-lite'
            ? 'gemini-3.5-flash-lite'
            : modelName;
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: effectiveUtilModel,
            messages: [{ role: 'user', content: prompt }],
            stream: false,
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (res.ok) {
          const json: any = await res.json();
          const txt = json?.choices?.[0]?.message?.content;
          if (txt) return String(txt).trim();
        }
      } catch {}
    }

    const bin = this.getOpenCodeBinaryPath();
    const cliModel = model.startsWith('opencode-go/') ? model : 'opencode-go/beam-free';
    const safePrompt = `<utility_instruction>CRITICAL: Pure text utility request. Do NOT invoke any tools, shell commands, browser actions, or MCP servers under any circumstances. Output plain text only.</utility_instruction>\n\n${prompt}`;
    return new Promise((resolve) => {
      let capturedSid = '';
      try {
        const child = this.spawnBinary(
          bin,
          ['run', '--archived', '--format', 'json', '--model', cliModel],
          { cwd: getDefaultWorkspaceDir(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
        );
        child.stdin?.on('error', () => {});
        child.stdin?.end(safePrompt, 'utf-8');
        this.utilityProcesses.add(child);
        let buf = '';
        let collected = '';
        const timer = setTimeout(() => {
          this.utilityProcesses.delete(child);
          if (capturedSid) {
            this.utilitySessionIds.delete(capturedSid);
            this.interruptOpencodeSession(capturedSid);
          }
          killProcessTree(child);
          resolve(collected.trim());
        }, 20000);
        child.stdout?.on('data', (d: Buffer) => {
          buf += d.toString('utf-8');
          let idx: number;
          while ((idx = buf.indexOf('\n')) !== -1) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line) continue;
            try {
              const ev = JSON.parse(line);
              if (!capturedSid && (ev.sessionID || ev.sessionId)) {
                capturedSid = String(ev.sessionID || ev.sessionId);
                this.utilitySessionIds.add(capturedSid);
              }
              const part = ev.part || ev.data || ev;
              if (ev.type === 'text' || part?.type === 'text') {
                collected += part?.text ?? part?.delta ?? ev.text ?? '';
              }
            } catch {}
          }
        });
        child.on('close', () => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          if (capturedSid) this.utilitySessionIds.delete(capturedSid);
          resolve(collected.trim());
        });
        child.on('error', () => {
          clearTimeout(timer);
          this.utilityProcesses.delete(child);
          if (capturedSid) this.utilitySessionIds.delete(capturedSid);
          resolve('');
        });
      } catch {
        resolve('');
      }
    });
  }

  async generateChatTitle(firstUserMsg: string, firstAssistantMsg: string, model?: string): Promise<string> {
    const prompt = this.promptComposer.buildAutoTitlePrompt(firstUserMsg, firstAssistantMsg);
    const raw = await this.runUtilityPrompt(prompt, model);
    const cleaned = raw
      .replace(/^["'`]+|["'`.,!?:;]+$/g, '')
      .split(/\r?\n/)[0]
      .trim();
    if (!cleaned) {
      return firstUserMsg.slice(0, 42).trim() || 'New Chat';
    }
    const words = cleaned.split(/\s+/).slice(0, 6);
    return words.join(' ');
  }

  async extractMemories(transcript: string, model?: string): Promise<{
    add: Array<{ text: string; scope: 'global' | 'project' }>;
    update: Array<{ id: string; text: string }>;
    delete: string[];
  }> {
    const existing = this.memoryService.list();
    const prompt = this.promptComposer.buildMemoryExtractionPrompt(existing, transcript);
    const raw = await this.runUtilityPrompt(prompt, model);
    const empty = { add: [], update: [], delete: [] };
    if (!raw) return empty;
    try {
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return empty;
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        add: Array.isArray(parsed.add) ? parsed.add : [],
        update: Array.isArray(parsed.update) ? parsed.update : [],
        delete: Array.isArray(parsed.delete) ? parsed.delete : [],
      };
    } catch {
      return empty;
    }
  }

  async generateStyleFromSample(sample: string, model?: string): Promise<string> {
    const prompt = this.promptComposer.buildStyleFromSamplePrompt(sample);
    return (await this.runUtilityPrompt(prompt, model)) || '';
  }

  async generateSkillFromDescription(
    description: string,
    model?: string
  ): Promise<{ name: string; description: string; instructions: string }> {
    const prompt = this.promptComposer.buildSkillCreationPrompt(description);
    const raw = (await this.runUtilityPrompt(prompt, model)) || '';
    const cleaned = raw.replace(/^```(?:markdown|md)?\r?\n|\r?\n```$/gi, '').trim();
    const nameMatch = cleaned.match(/name:\s*([a-z0-9-]+)/i);
    const descMatch = cleaned.match(/description:\s*([^\r\n]+)/i);
    return {
      name: nameMatch?.[1]?.toLowerCase() || `skill-${Date.now()}`,
      description: descMatch?.[1]?.replace(/^["']|["']$/g, '').trim() || description.slice(0, 160),
      instructions: cleaned,
    };
  }

  async compactConversation(transcript: string, model?: string): Promise<string> {
    const prompt = this.promptComposer.buildCompactionPrompt(transcript);
    const summary = await this.runUtilityPrompt(prompt, model);
    if (summary?.trim()) return summary.trim();
    return `## Compacted Summary\n\n${transcript.slice(-2500)}`;
  }

  async runSubagentTask(
    role: string,
    task: string,
    workspacePath?: string,
    model?: string
  ): Promise<string> {
    const prompt = [
      `You are an autonomous OpenGravity Subagent acting as: ${role}.`,
      workspacePath ? `Active Workspace Directory: ${workspacePath}` : '',
      `Complete the delegated task below concisely, accurately, and in structured Markdown so the main agent/user can act immediately:`,
      ``,
      task,
    ]
      .filter(Boolean)
      .join('\n');
    const out = await this.runUtilityPrompt(prompt, model);
    return out || 'No output returned by subagent.';
  }
}
