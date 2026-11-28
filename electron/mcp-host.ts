import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { getClaudeConfigPath } from './platform-env';
import { killProcessTree } from './process-utils';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const JSZip = require('jszip');

export interface McpToolDef {
  name: string;
  description?: string;
  inputSchema?: Record<string, any>;
  serverName: string;
}

export interface McpServerState {
  name: string;
  source: 'opencode' | 'claude' | 'opengravity';
  type: 'stdio' | 'sse';
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  disabled: boolean;
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  error?: string;
  tools: McpToolDef[];
}

interface PendingRpc {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

export interface OneMcpHubServer {
  name: string;
  type: 'stdio' | 'http' | 'sse';
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  tags?: string[];
  disabled: boolean;
}

export interface OneMcpPreset {
  id: string;
  name: string;
  description: string;
  command: string;
  args: string[];
  tags: string[];
  envKeys?: Array<{ key: string; label: string; placeholder?: string }>;
}

export interface OneMcpHubState {
  hubConfigPath: string;
  exists: boolean;
  servers: OneMcpHubServer[];
  presets: OneMcpPreset[];
}

export interface McpRegistryEntry {
  id: string;
  name: string;
  title: string;
  description: string;
  version: string;
  websiteUrl?: string;
  installType: 'npm' | 'pypi' | 'remote' | 'preset';
  command?: string;
  args?: string[];
  url?: string;
  envKeys?: Array<{ key: string; label: string; required?: boolean }>;
}

const BUILTIN_1MCP_PRESETS: OneMcpPreset[] = [
  {
    id: 'memory',
    name: 'memory',
    description: 'Persistent knowledge graph memory across chats.',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-memory'],
    tags: ['core', 'memory'],
  },
  {
    id: 'sequential-thinking',
    name: 'sequential-thinking',
    description: 'Structured multi-step reasoning and problem decomposition.',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-sequential-thinking'],
    tags: ['core', 'reasoning'],
  },
  {
    id: 'filesystem',
    name: 'filesystem',
    description: 'Read/write/search files in allowed local workspace folders.',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', os.homedir()],
    tags: ['core', 'files'],
  },
  {
    id: 'context7',
    name: 'context7',
    description: 'Up-to-date library & framework documentation lookup.',
    command: 'npx',
    args: ['-y', '@upstash/context7-mcp'],
    tags: ['coding', 'docs'],
  },
  {
    id: 'playwright',
    name: 'playwright',
    description: 'Headless browser automation & web inspection.',
    command: 'npx',
    args: ['-y', '@playwright/mcp', '--headless'],
    tags: ['browser', 'automation'],
  },
  {
    id: 'fetch',
    name: 'fetch',
    description: 'Fetch web pages and convert HTML to clean Markdown.',
    command: 'uvx',
    args: ['mcp-server-fetch'],
    tags: ['web', 'fetch'],
  },
  {
    id: 'git',
    name: 'git',
    description: 'Inspect git status, diffs, commits, and branches.',
    command: 'uvx',
    args: ['mcp-server-git'],
    tags: ['coding', 'git'],
  },
  {
    id: 'sqlite',
    name: 'sqlite',
    description: 'Query and inspect local SQLite databases.',
    command: 'uvx',
    args: ['mcp-server-sqlite', '--db-path', path.join(os.homedir(), '.config', '1mcp', 'data.db')],
    tags: ['database', 'sql'],
  },
  {
    id: 'github',
    name: 'github',
    description: 'GitHub repos, issues, PRs, and code search.',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-github'],
    tags: ['coding', 'github'],
    envKeys: [{ key: 'GITHUB_PERSONAL_ACCESS_TOKEN', label: 'GitHub Personal Access Token', placeholder: 'ghp_...' }],
  },
  {
    id: 'brave-search',
    name: 'brave-search',
    description: 'Web and local search powered by Brave Search API.',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-brave-search'],
    tags: ['web', 'search'],
    envKeys: [{ key: 'BRAVE_API_KEY', label: 'Brave Search API Key', placeholder: 'BSA...' }],
  },
  {
    id: 'postgres',
    name: 'postgres',
    description: 'Read-only PostgreSQL schema inspection and querying.',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-postgres', 'postgresql://localhost/mydb'],
    tags: ['database', 'sql'],
  },
];

function stripJsonComments(input: string): string {
  let out = '';
  let inString = false;
  let stringChar = '';
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === stringChar) {
        inString = false;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      stringChar = ch;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < input.length && input[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += ch;
  }
  return out;
}

function resolveWindowsSpawn(command: string, args: string[]): { cmd: string; args: string[] } {
  if (process.platform !== 'win32') {
    return { cmd: command, args };
  }
  const lower = command.toLowerCase();
  const base = path.basename(lower);
  const needsCmdWrapper =
    lower.endsWith('.cmd') ||
    lower.endsWith('.bat') ||
    (!lower.endsWith('.exe') && base !== 'node' && base !== 'cmd' && base !== 'cmd.exe');

  if (needsCmdWrapper) {
    return {
      cmd: 'cmd.exe',
      args: ['/d', '/s', '/c', command, ...args],
    };
  }
  return { cmd: command, args };
}

class StdioMcpClient {
  private proc: ChildProcess | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRpc>();
  private buffer = '';

  constructor(private config: McpServerState) {}

  async connect(): Promise<McpToolDef[]> {
    if (!this.config.command) {
      throw new Error('Missing command for stdio MCP server');
    }
    this.disconnect();

    const resolved = resolveWindowsSpawn(this.config.command, this.config.args || []);
    this.proc = spawn(resolved.cmd, resolved.args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...(this.config.env || {}) },
      windowsHide: true,
    });

    this.proc.stdout?.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf-8');
      this.drainLines();
    });

    this.proc.stderr?.on('data', (chunk: Buffer) => {
      // keep stderr non-fatal
      const msg = chunk.toString('utf-8').trim();
      if (msg) console.log(`[MCP:${this.config.name}] ${msg}`);
    });

    this.proc.on('exit', () => {
      for (const [, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(new Error('MCP process exited'));
      }
      this.pending.clear();
    });

    await this.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: { roots: { listChanged: false } },
      clientInfo: { name: 'OpenGravity', version: '1.0.0' },
    });

    this.notify('notifications/initialized', {});
    const toolsRes = await this.request('tools/list', {});
    const tools: McpToolDef[] = (toolsRes?.tools || []).map((t: any) => ({
      name: t.name,
      description: t.description || '',
      inputSchema: t.inputSchema || {},
      serverName: this.config.name,
    }));
    return tools;
  }

  async callTool(name: string, args: Record<string, any>) {
    const res = await this.request('tools/call', { name, arguments: args });
    return res;
  }

  disconnect() {
    if (this.proc) {
      killProcessTree(this.proc);
      this.proc = null;
    }
  }

  private drainLines() {
    let idx: number;
    while ((idx = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.error) {
            p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          } else {
            p.resolve(msg.result);
          }
        }
      } catch {
        // ignore non-json log lines
      }
    }
  }

  private notify(method: string, params: any) {
    if (!this.proc?.stdin?.writable) return;
    const payload = JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n';
    this.proc.stdin.write(payload);
  }

  private request(method: string, params: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.proc?.stdin?.writable) {
        reject(new Error('MCP server stdin is not writable'));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP request "${method}" timed out`));
      }, 45000);
      this.pending.set(id, { resolve, reject, timer });
      const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
      this.proc.stdin.write(payload);
    });
  }
}

export class McpHost {
  private servers = new Map<string, McpServerState>();
  private clients = new Map<string, StdioMcpClient>();

  private getOpenCodeConfigPath(): string {
    return path.join(os.homedir(), '.config', 'opencode', 'opencode.json');
  }

  private getOpenCodeJsoncConfigPath(): string {
    return path.join(os.homedir(), '.config', 'opencode', 'opencode.jsonc');
  }

  getOneMcpConfigPath(): string {
    return path.join(os.homedir(), '.config', '1mcp', 'mcp.json');
  }

  private getClaudeDesktopConfigPath(): string {
    return getClaudeConfigPath();
  }

  private extractOpenCodeServers(ocJson: any): Record<string, any> {
    const mcp = ocJson?.mcp;
    if (!mcp || typeof mcp !== 'object') return {};
    if (mcp.servers && typeof mcp.servers === 'object') {
      return mcp.servers;
    }
    const reserved = new Set(['servers', 'timeout']);
    const legacy: Record<string, any> = {};
    for (const [k, v] of Object.entries<any>(mcp)) {
      if (!reserved.has(k) && v && typeof v === 'object') {
        legacy[k] = v;
      }
    }
    return legacy;
  }

  loadConfigs(): McpServerState[] {
    const existingStatus = new Map<string, McpServerState>();
    for (const [k, v] of this.servers) existingStatus.set(k, v);

    this.servers.clear();

    // 1. Load from ~/.config/opencode/opencode.json (and opencode.jsonc if present)
    for (const candidate of [this.getOpenCodeConfigPath(), this.getOpenCodeJsoncConfigPath()]) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const raw = fs.readFileSync(candidate, 'utf-8').replace(/^\uFEFF/, '');
        const parsed = JSON.parse(candidate.endsWith('.jsonc') ? stripJsonComments(raw) : raw);
        const ocServers = this.extractOpenCodeServers(parsed);
        for (const [name, cfg] of Object.entries<any>(ocServers)) {
          if (this.servers.has(name)) continue;
          const prev = existingStatus.get(name);
          const cmdArr: string[] = Array.isArray(cfg.command)
            ? cfg.command
            : typeof cfg.command === 'string'
            ? [cfg.command, ...(cfg.args || [])]
            : [];
          const isDisabled =
            typeof cfg.disabled === 'boolean'
              ? cfg.disabled
              : typeof cfg.enabled === 'boolean'
              ? !cfg.enabled
              : false;
          this.servers.set(name, {
            name,
            source: 'opencode',
            type: cfg.url ? 'sse' : 'stdio',
            command: cmdArr[0],
            args: cmdArr.slice(1),
            env: cfg.environment || cfg.env || {},
            url: cfg.url,
            disabled: isDisabled,
            status: prev?.status || 'disconnected',
            error: prev?.error,
            tools: prev?.tools || [],
          });
        }
      } catch (err) {
        console.error(`Failed reading ${candidate}:`, err);
      }
    }

    // 2. Load from %APPDATA%/Claude/claude_desktop_config.json
    const claudePath = this.getClaudeDesktopConfigPath();
    if (fs.existsSync(claudePath)) {
      try {
        const cJson = JSON.parse(fs.readFileSync(claudePath, 'utf-8'));
        const cServers = cJson?.mcpServers || {};
        for (const [name, cfg] of Object.entries<any>(cServers)) {
          if (this.servers.has(name)) continue;
          const prev = existingStatus.get(name);
          this.servers.set(name, {
            name,
            source: 'claude',
            type: cfg.url ? 'sse' : 'stdio',
            command: cfg.command,
            args: Array.isArray(cfg.args) ? cfg.args : [],
            env: cfg.env || {},
            url: cfg.url,
            disabled: Boolean(cfg.disabled),
            status: prev?.status || 'disconnected',
            error: prev?.error,
            tools: prev?.tools || [],
          });
        }
      } catch (err) {
        console.error('Failed reading claude_desktop_config.json:', err);
      }
    }

    return this.listServers();
  }

  listServers(): McpServerState[] {
    if (this.servers.size === 0) {
      this.loadConfigs();
    }
    return Array.from(this.servers.values());
  }

  getAllConnectedTools(): McpToolDef[] {
    const tools: McpToolDef[] = [];
    for (const s of this.servers.values()) {
      if (s.status === 'connected' && !s.disabled) {
        tools.push(...s.tools);
      }
    }
    return tools;
  }

  async connectServer(name: string): Promise<McpServerState> {
    const srv = this.servers.get(name);
    if (!srv) throw new Error(`MCP server "${name}" not found`);
    if (srv.type === 'sse') {
      srv.status = 'error';
      srv.error = 'SSE transport preview only — stdio transport active';
      return srv;
    }
    srv.status = 'connecting';
    srv.error = undefined;

    try {
      const client = new StdioMcpClient(srv);
      const tools = await client.connect();
      this.clients.set(name, client);
      srv.status = 'connected';
      srv.tools = tools;
      srv.error = undefined;
    } catch (err: any) {
      srv.status = 'error';
      srv.error = err?.message || String(err);
    }
    return srv;
  }

  disconnectServer(name: string): McpServerState | undefined {
    const client = this.clients.get(name);
    if (client) {
      client.disconnect();
      this.clients.delete(name);
    }
    const srv = this.servers.get(name);
    if (srv) {
      srv.status = 'disconnected';
      srv.tools = [];
    }
    return srv;
  }

  async callTool(serverName: string, toolName: string, args: Record<string, any>): Promise<string> {
    let client = this.clients.get(serverName);
    if (!client) {
      await this.connectServer(serverName);
      client = this.clients.get(serverName);
    }
    if (!client) {
      throw new Error(`Unable to connect to MCP server "${serverName}"`);
    }
    const res = await client.callTool(toolName, args);
    if (Array.isArray(res?.content)) {
      return res.content
        .map((c: any) => (c.type === 'text' ? c.text : JSON.stringify(c)))
        .join('\n');
    }
    return typeof res === 'string' ? res : JSON.stringify(res, null, 2);
  }

  addServerToOpenCode(payload: {
    name: string;
    command: string;
    args: string[];
    env?: Record<string, string>;
  }): McpServerState[] {
    const ocPath = this.getOpenCodeConfigPath();
    let json: any = { $schema: 'https://opencode.ai/config.json', mcp: { servers: {} } };
    if (fs.existsSync(ocPath)) {
      try {
        json = JSON.parse(fs.readFileSync(ocPath, 'utf-8'));
      } catch {}
    }
    if (!json.mcp) json.mcp = {};
    if (!json.mcp.servers) json.mcp.servers = {};

    json.mcp.servers[payload.name] = {
      type: 'local',
      command: [payload.command, ...(payload.args || [])],
      ...(payload.env && Object.keys(payload.env).length ? { environment: payload.env } : {}),
      disabled: false,
    };

    fs.mkdirSync(path.dirname(ocPath), { recursive: true });
    fs.writeFileSync(ocPath, JSON.stringify(json, null, 2), 'utf-8');
    return this.loadConfigs();
  }

  toggleServerDisabled(name: string, disabled: boolean): McpServerState[] {
    const srv = this.servers.get(name);
    if (!srv) return this.listServers();
    srv.disabled = disabled;
    if (disabled) {
      this.disconnectServer(name);
    }

    const ocPath = this.getOpenCodeConfigPath();
    if (fs.existsSync(ocPath)) {
      try {
        const json = JSON.parse(fs.readFileSync(ocPath, 'utf-8'));
        if (json?.mcp?.servers?.[name]) {
          json.mcp.servers[name].disabled = disabled;
          fs.writeFileSync(ocPath, JSON.stringify(json, null, 2), 'utf-8');
        }
      } catch {}
    }
    return this.listServers();
  }

  disconnectAll() {
    for (const name of this.clients.keys()) {
      this.disconnectServer(name);
    }
  }

  private readOneMcpRaw(): { path: string; exists: boolean; json: any } {
    const hubPath = this.getOneMcpConfigPath();
    if (!fs.existsSync(hubPath)) {
      return { path: hubPath, exists: false, json: { mcpServers: {}, serverDefaults: {}, mcpTemplates: {} } };
    }
    try {
      const raw = fs.readFileSync(hubPath, 'utf-8').replace(/^\uFEFF/, '');
      const parsed = JSON.parse(raw);
      return {
        path: hubPath,
        exists: true,
        json: {
          mcpServers: {},
          serverDefaults: {},
          mcpTemplates: {},
          ...parsed,
        },
      };
    } catch {
      return { path: hubPath, exists: true, json: { mcpServers: {}, serverDefaults: {}, mcpTemplates: {} } };
    }
  }

  listHubServers(): OneMcpHubState {
    const { path: hubConfigPath, exists, json } = this.readOneMcpRaw();
    const mcpServers = json?.mcpServers || {};
    const servers: OneMcpHubServer[] = Object.entries<any>(mcpServers).map(([name, cfg]) => ({
      name,
      type: cfg.type || (cfg.url ? 'http' : 'stdio'),
      command: cfg.command,
      args: Array.isArray(cfg.args) ? cfg.args : [],
      url: cfg.url,
      env: cfg.env || {},
      tags: Array.isArray(cfg.tags) ? cfg.tags : [],
      disabled: Boolean(cfg.disabled),
    }));
    return {
      hubConfigPath,
      exists,
      servers,
      presets: BUILTIN_1MCP_PRESETS,
    };
  }

  addHubServer(payload: {
    name: string;
    type?: 'stdio' | 'http' | 'sse';
    command?: string;
    args?: string[];
    url?: string;
    env?: Record<string, string>;
    tags?: string[];
  }): OneMcpHubState {
    const { path: hubPath, json } = this.readOneMcpRaw();
    if (!json.mcpServers) json.mcpServers = {};
    if (payload.url) {
      json.mcpServers[payload.name] = {
        type: payload.type === 'sse' ? 'sse' : 'http',
        disabled: false,
        url: payload.url,
        ...(payload.tags && payload.tags.length ? { tags: payload.tags } : {}),
      };
    } else {
      const resolved = resolveWindowsSpawn(payload.command || 'npx', payload.args || []);
      json.mcpServers[payload.name] = {
        type: 'stdio',
        disabled: false,
        command: resolved.cmd,
        args: resolved.args,
        ...(payload.env && Object.keys(payload.env).length ? { env: payload.env } : {}),
        ...(payload.tags && payload.tags.length ? { tags: payload.tags } : {}),
      };
    }
    fs.mkdirSync(path.dirname(hubPath), { recursive: true });
    fs.writeFileSync(hubPath, JSON.stringify(json, null, 2), 'utf-8');
    return this.listHubServers();
  }

  toggleHubServer(name: string, disabled: boolean): OneMcpHubState {
    const { path: hubPath, json } = this.readOneMcpRaw();
    if (json?.mcpServers?.[name]) {
      json.mcpServers[name].disabled = disabled;
      fs.writeFileSync(hubPath, JSON.stringify(json, null, 2), 'utf-8');
    }
    return this.listHubServers();
  }

  async searchRegistry(query = ''): Promise<McpRegistryEntry[]> {
    const q = query.trim();
    const url = `https://registry.modelcontextprotocol.io/v0/servers?limit=24${
      q ? `&search=${encodeURIComponent(q)}` : ''
    }`;
    const results: McpRegistryEntry[] = [];
    const seenIds = new Set<string>();

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const json: any = await res.json();
        const items: any[] = Array.isArray(json?.servers) ? json.servers : [];
        for (const item of items) {
          const srv = item?.server;
          if (!srv?.name) continue;
          const shortSlug = String(srv.name).split('/').pop() || String(srv.name);
          const id = String(srv.name);
          if (seenIds.has(id)) continue;

          const pkgNpm = (srv.packages || []).find((p: any) => p.registryType === 'npm' && p.identifier);
          const pkgPypi = (srv.packages || []).find((p: any) => p.registryType === 'pypi' && p.identifier);
          const remote = (srv.remotes || []).find((r: any) => r.url);

          const mapEnv = (envs: any[]) =>
            Array.isArray(envs)
              ? envs
                  .filter((e) => e?.name)
                  .map((e) => ({
                    key: String(e.name),
                    label: String(e.description || e.name),
                    required: Boolean(e.isRequired),
                  }))
              : undefined;

          if (pkgNpm) {
            seenIds.add(id);
            results.push({
              id,
              name: shortSlug,
              title: String(srv.title || shortSlug),
              description: String(srv.description || ''),
              version: String(srv.version || '1.0.0'),
              websiteUrl: srv.websiteUrl,
              installType: 'npm',
              command: 'npx',
              args: ['-y', String(pkgNpm.identifier)],
              envKeys: mapEnv(pkgNpm.environmentVariables),
            });
          } else if (pkgPypi) {
            seenIds.add(id);
            results.push({
              id,
              name: shortSlug,
              title: String(srv.title || shortSlug),
              description: String(srv.description || ''),
              version: String(srv.version || '1.0.0'),
              websiteUrl: srv.websiteUrl,
              installType: 'pypi',
              command: 'uvx',
              args: [String(pkgPypi.identifier)],
              envKeys: mapEnv(pkgPypi.environmentVariables),
            });
          } else if (remote) {
            seenIds.add(id);
            results.push({
              id,
              name: shortSlug,
              title: String(srv.title || shortSlug),
              description: String(srv.description || ''),
              version: String(srv.version || '1.0.0'),
              websiteUrl: srv.websiteUrl,
              installType: 'remote',
              url: String(remote.url),
            });
          }
        }
      }
    } catch {
      // Fall back cleanly to built-in curated presets below
    }

    // Append matching built-in curated presets if not already represented
    const lowerQ = q.toLowerCase();
    for (const preset of BUILTIN_1MCP_PRESETS) {
      if (
        lowerQ &&
        !preset.name.toLowerCase().includes(lowerQ) &&
        !preset.description.toLowerCase().includes(lowerQ) &&
        !preset.tags.some((t) => t.toLowerCase().includes(lowerQ))
      ) {
        continue;
      }
      if (!results.some((r) => r.name.toLowerCase() === preset.name.toLowerCase())) {
        results.push({
          id: `preset:${preset.id}`,
          name: preset.name,
          title: preset.name,
          description: preset.description,
          version: 'preset',
          installType: 'preset',
          command: preset.command,
          args: preset.args,
          envKeys: preset.envKeys,
        });
      }
    }

    return results;
  }

  async installMcpbBundle(
    bundlePath: string,
    customExtensionsDir?: string
  ): Promise<{ installedName: string; hubState: OneMcpHubState }> {
    if (!fs.existsSync(bundlePath)) {
      throw new Error(`Bundle not found: ${bundlePath}`);
    }

    const extRoot = customExtensionsDir || path.join(os.homedir(), '.opengravity', 'extensions');
    fs.mkdirSync(extRoot, { recursive: true });

    let manifest: any = null;
    let extractedDir = '';
    const lower = bundlePath.toLowerCase();

    if (lower.endsWith('.json')) {
      manifest = JSON.parse(fs.readFileSync(bundlePath, 'utf-8').replace(/^\uFEFF/, ''));
      extractedDir = path.dirname(bundlePath);
    } else {
      const data = fs.readFileSync(bundlePath);
      const zip = await JSZip.loadAsync(data);
      const manifestEntry =
        zip.file('manifest.json') ||
        zip.file(/manifest\.json$/i)?.[0];
      if (!manifestEntry) {
        throw new Error('Invalid .mcpb/.dxt archive: missing manifest.json');
      }
      const manifestRaw = await manifestEntry.async('string');
      manifest = JSON.parse(manifestRaw.replace(/^\uFEFF/, ''));

      const rawName = String(manifest.name || path.basename(bundlePath, path.extname(bundlePath)));
      const slug = rawName
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '') || `ext-${Date.now()}`;
      extractedDir = path.resolve(extRoot, slug);
      fs.mkdirSync(extractedDir, { recursive: true });

      const entries = Object.values<any>(zip.files);
      for (const entry of entries) {
        if (entry.dir) continue;
        const rel = String(entry.name || '').replace(/^\/+/, '');
        const dest = path.resolve(extractedDir, rel);
        if (!dest.startsWith(extractedDir)) {
          throw new Error(`Unsafe zip path blocked: ${rel}`);
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const contentBuf = await entry.async('nodebuffer');
        fs.writeFileSync(dest, contentBuf);
      }
    }

    const srvDef = manifest?.server || manifest;
    const mcpCfg = srvDef?.mcp_config || {};
    const slugName = String(manifest?.name || path.basename(bundlePath, path.extname(bundlePath)))
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-');

    const expandVars = (s: string) =>
      String(s).replace(/\$\{__dirname\}/g, extractedDir);

    let command = mcpCfg.command ? expandVars(mcpCfg.command) : '';
    let args: string[] = Array.isArray(mcpCfg.args) ? mcpCfg.args.map(expandVars) : [];

    if (!command && srvDef?.entry_point) {
      const entryAbs = path.resolve(extractedDir, String(srvDef.entry_point));
      if (srvDef.type === 'python') {
        command = process.platform === 'win32' ? 'python' : 'python3';
        args = [entryAbs];
      } else {
        command = 'node';
        args = [entryAbs];
      }
    }

    if (!command && !mcpCfg.url) {
      throw new Error('Could not determine command or URL from manifest.json');
    }

    const envObj: Record<string, string> = {};
    if (mcpCfg.env && typeof mcpCfg.env === 'object') {
      for (const [k, v] of Object.entries(mcpCfg.env)) {
        envObj[k] = expandVars(String(v));
      }
    }

    const hubState = this.addHubServer({
      name: slugName,
      url: mcpCfg.url,
      command: command || undefined,
      args,
      env: Object.keys(envObj).length ? envObj : undefined,
      tags: ['mcpb', 'extension'],
    });

    return { installedName: slugName, hubState };
  }
}
