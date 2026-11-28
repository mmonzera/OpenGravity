import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { DEFAULT_OPENCODE_GO_MODELS, StorageManager } from './storage';
import { HarnessEngine, HARNESS_TOOL_DEFINITIONS, SAFE_READONLY_TOOLS } from './harness-engine';
import { McpHost } from './mcp-host';

export interface SendMessagePayload {
  conversationId: string;
  messageId: string;
  model: string;
  agentMode: 'chat' | 'harness-ask' | 'harness-auto';
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
    attachments?: Array<{ name: string; mimeType: string; dataUrl?: string; textContent?: string }>;
  }>;
  projectId?: string;
  opencodeSessionId?: string;
  workspacePath?: string;
}

const ARTIFACT_SYSTEM_INSTRUCTIONS = `
When generating substantial self-contained code, interactive UIs, HTML pages, React components, SVG graphics, Mermaid diagrams, or structured documents that benefit from live visual preview, wrap them in an <antArtifact> block so OpenGravity renders them in the split-view Artifacts Panel:
<antArtifact identifier="unique-id" type="text/html" title="Descriptive Title">
...code...
</antArtifact>
Supported artifact types:
- "text/html" (full HTML/Tailwind/JS page)
- "application/vnd.ant.react" (React component exporting default App, Tailwind classes supported)
- "image/svg+xml" (SVG markup)
- "application/vnd.ant.mermaid" (Mermaid diagram syntax)
- "text/markdown" (rich markdown document)
- "application/vnd.ant.code" (single-file script/code with language attribute)
Always keep conversational explanations clear and concise outside the artifact tag.
`.trim();

export class OpenCodeBridge {
  private activeAbortControllers = new Map<string, AbortController>();
  private activeChildProcesses = new Map<string, ChildProcess>();

  constructor(
    private storage: StorageManager,
    private harness: HarnessEngine,
    private mcpHost: McpHost
  ) {}

  getOpenCodeBinaryPath(): string {
    const settings = this.storage.getSettings();
    const configured = settings?.opencodeBinaryPath;
    if (configured && fs.existsSync(configured)) return configured;

    const candidates = [
      path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'),
      path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'opencode.cmd'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return 'opencode';
  }

  async checkOpencodeHealth(): Promise<{ available: boolean; version: string; binaryPath: string }> {
    const bin = this.getOpenCodeBinaryPath();
    return new Promise((resolve) => {
      try {
        const child = spawn(bin, ['--version'], {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
        let out = '';
        const timer = setTimeout(() => {
          try { child.kill(); } catch {}
          resolve({ available: false, version: 'timeout', binaryPath: bin });
        }, 5000);
        child.stdout.on('data', (d) => (out += d.toString()));
        child.on('close', (code) => {
          clearTimeout(timer);
          resolve({
            available: code === 0,
            version: out.trim() || 'unknown',
            binaryPath: bin,
          });
        });
        child.on('error', () => {
          clearTimeout(timer);
          resolve({ available: false, version: 'not found', binaryPath: bin });
        });
      } catch {
        resolve({ available: false, version: 'error', binaryPath: bin });
      }
    });
  }

  async listModels(): Promise<any[]> {
    const bin = this.getOpenCodeBinaryPath();
    const fallback = [...DEFAULT_OPENCODE_GO_MODELS];

    const cliModels: string[] = await new Promise((resolve) => {
      try {
        const child = spawn(bin, ['models'], {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
        let out = '';
        const timer = setTimeout(() => {
          try { child.kill(); } catch {}
          resolve([]);
        }, 6000);
        child.stdout.on('data', (d) => (out += d.toString()));
        child.on('close', () => {
          clearTimeout(timer);
          const lines = out
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l.includes('/'));
          resolve(lines);
        });
        child.on('error', () => {
          clearTimeout(timer);
          resolve([]);
        });
      } catch {
        resolve([]);
      }
    });

    const modelMap = new Map<string, any>();
    for (const m of fallback) {
      modelMap.set(m.id, m);
    }

    for (const fullId of cliModels) {
      if (!modelMap.has(fullId)) {
        const [prov, ...rest] = fullId.split('/');
        const name = rest.join('/');
        if (prov === 'opencode-go') {
          modelMap.set(fullId, {
            id: fullId,
            label: name
              .split('-')
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(' '),
            provider: 'opencode-go',
            supportsThinking: true,
            isFree: name.includes('free'),
            description: 'OpenCode Go CLI Model',
          });
        }
      }
    }

    // Add standard multi-provider models if keys are set
    const settings = this.storage.getSettings();
    const extraModels = [
      { id: 'anthropic/claude-sonnet-4-5', label: 'Claude Sonnet 4.5 (Direct API)', provider: 'anthropic', supportsThinking: true, supportsVision: true },
      { id: 'openai/gpt-4.1', label: 'GPT-4.1 (Direct API)', provider: 'openai', supportsVision: true },
      { id: 'gemini/gemini-2.5-pro', label: 'Gemini 2.5 Pro (Direct API)', provider: 'gemini', supportsThinking: true, supportsVision: true },
      { id: 'openrouter/anthropic/claude-sonnet-4.5', label: 'OpenRouter: Claude Sonnet 4.5', provider: 'openrouter', supportsThinking: true },
      { id: 'ollama/qwen2.5-coder:14b', label: 'Ollama: Qwen 2.5 Coder 14B', provider: 'ollama' },
    ];
    for (const em of extraModels) {
      const pCfg = settings?.providers?.[em.provider];
      if (pCfg?.enabled) {
        modelMap.set(em.id, em);
      }
    }

    return Array.from(modelMap.values());
  }

  cancelStream(conversationId: string) {
    const ctrl = this.activeAbortControllers.get(conversationId);
    if (ctrl) {
      ctrl.abort();
      this.activeAbortControllers.delete(conversationId);
    }
    const child = this.activeChildProcesses.get(conversationId);
    if (child) {
      try {
        child.kill('SIGTERM');
      } catch {}
      this.activeChildProcesses.delete(conversationId);
    }
  }

  private buildSystemPrompt(payload: SendMessagePayload): string {
    const parts: string[] = [
      'You are OpenGravity, an advanced Claude Desktop AI workspace powered by OpenCode Go.',
      ARTIFACT_SYSTEM_INSTRUCTIONS,
    ];

    const project = this.storage.getProjectById(payload.projectId);
    if (project) {
      parts.push(`\n## Active Project: ${project.name}`);
      if (project.workspacePath) {
        parts.push(`Workspace Directory: ${project.workspacePath}`);
      }
      if (project.customInstructions) {
        parts.push(`Project Instructions:\n${project.customInstructions}`);
      }
      if (Array.isArray(project.knowledgeDocs) && project.knowledgeDocs.length > 0) {
        parts.push('\n## Project Knowledge Base');
        for (const doc of project.knowledgeDocs) {
          parts.push(`### File: ${doc.name}\n\`\`\`\n${String(doc.content).slice(0, 12000)}\n\`\`\``);
        }
      }
    }

    if (payload.agentMode !== 'chat') {
      const mcpTools = this.mcpHost.getAllConnectedTools();
      parts.push(
        `\n## Agentic Harness Mode (${payload.agentMode})
You have access to local workspace tools and connected MCP tools.
When using a tool, invoke it via tool calling or emit a strict JSON tool call block if running without native function schemas.`
      );
      if (mcpTools.length > 0) {
        parts.push(
          `Connected MCP Tools: ${mcpTools.map((t) => `${t.serverName}__${t.name}`).join(', ')}`
        );
      }
    }

    return parts.join('\n\n');
  }

  async streamChat(
    payload: SendMessagePayload,
    emit: (event: any) => void
  ): Promise<void> {
    this.cancelStream(payload.conversationId);
    const abortCtrl = new AbortController();
    this.activeAbortControllers.set(payload.conversationId, abortCtrl);

    const settings = this.storage.getSettings();
    const isOpencodeGo = payload.model.startsWith('opencode-go/');
    const project = this.storage.getProjectById(payload.projectId);
    const workspaceDir =
      payload.workspacePath ||
      project?.workspacePath ||
      process.cwd();

    try {
      // Decide engine: OpenCode CLI (`opencode run --format json`) vs Direct Provider API + Harness
      const opencodeKey = settings?.providers?.['opencode-go']?.apiKey;
      const shouldUseOpencodeCli =
        isOpencodeGo && (settings?.useOpencodeCliPrimary !== false) && !opencodeKey;

      if (shouldUseOpencodeCli) {
        await this.runViaOpencodeCli(payload, workspaceDir, abortCtrl.signal, emit);
      } else {
        await this.runViaDirectApiWithHarness(payload, workspaceDir, abortCtrl.signal, emit);
      }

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
    }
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

    // Build prompt with project context if starting a fresh session
    let promptText = lastUser.content;
    if (!payload.opencodeSessionId) {
      const sysPrompt = this.buildSystemPrompt(payload);
      const historyContext = payload.messages
        .slice(0, -1)
        .slice(-6)
        .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
        .join('\n\n');
      promptText = [
        `<system_context>\n${sysPrompt}\n</system_context>`,
        historyContext ? `<recent_history>\n${historyContext}\n</recent_history>` : '',
        lastUser.content,
      ]
        .filter(Boolean)
        .join('\n\n');
    }

    // Include any attached text files inline
    if (lastUser.attachments?.length) {
      const textAtts = lastUser.attachments
        .filter((a) => a.textContent)
        .map((a) => `<attached_file name="${a.name}">\n${a.textContent}\n</attached_file>`);
      if (textAtts.length) {
        promptText += '\n\n' + textAtts.join('\n\n');
      }
    }

    const args = [
      'run',
      '--format',
      'json',
      '--thinking',
      '--model',
      payload.model,
    ];

    if (payload.agentMode === 'harness-auto' || settings?.autoApproveSafeTools) {
      args.push('--auto');
    }
    if (payload.opencodeSessionId) {
      args.push('--session', payload.opencodeSessionId);
    }
    args.push(promptText);

    const cwd = fs.existsSync(workspaceDir) ? workspaceDir : process.cwd();

    await new Promise<void>((resolve, reject) => {
      const child = spawn(bin, args, {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'], // IMPORTANT: close stdin so OpenCode never waits for TTY input
        windowsHide: true,
      });

      this.activeChildProcesses.set(payload.conversationId, child);

      const onAbort = () => {
        try {
          child.kill('SIGTERM');
        } catch {}
      };
      signal.addEventListener('abort', onAbort, { once: true });

      let buffer = '';
      let stderr = '';
      let emittedText = false;
      const seenTools = new Map<string, any>();

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;
        try {
          const ev = JSON.parse(line);
          if (ev.sessionID || ev.sessionId) {
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: 'opencode-session',
              sessionId: ev.sessionID || ev.sessionId,
            });
          }

          // Handle various opencode v2 NDJSON event schemas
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
            const toolName = part?.tool || part?.name || 'opencode_tool';
            const state = part?.state || {};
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
              finishedAt: state?.status === 'completed' || state?.status === 'error' ? Date.now() : undefined,
            };
            const isNew = !seenTools.has(callId);
            seenTools.set(callId, tc);
            emit({
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              type: isNew ? 'tool-call-start' : 'tool-call-update',
              toolCall: tc,
            });
          } else if (evType === 'error' || ev.error) {
            const errMsg = ev.error?.message || ev.message || JSON.stringify(ev.error);
            reject(new Error(errMsg));
          }
        } catch {
          // Non-JSON line: emit as text only if it's meaningful output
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

      child.stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf-8');
        let idx: number;
        while ((idx = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          processLine(line);
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });

      child.on('close', (code) => {
        signal.removeEventListener('abort', onAbort);
        if (buffer.trim()) processLine(buffer);
        if (signal.aborted) {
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

    if (!providerCfg) {
      throw new Error(`Provider "${providerId}" is not configured.`);
    }

    const apiKey = providerCfg.apiKey || '';
    if (!apiKey && providerId !== 'ollama') {
      throw new Error(
        `API Key untuk provider "${providerCfg.name}" belum diisi. Buka Settings > Providers atau gunakan OpenCode Go CLI.`
      );
    }

    const systemPrompt = this.buildSystemPrompt(payload);
    const mcpTools = payload.agentMode !== 'chat' ? this.mcpHost.getAllConnectedTools() : [];

    // OpenAI-compatible tool definitions
    const openAiTools =
      payload.agentMode !== 'chat'
        ? [
            ...HARNESS_TOOL_DEFINITIONS.map((t) => ({
              type: 'function',
              function: {
                name: t.name,
                description: t.description,
                parameters: t.input_schema,
              },
            })),
            ...mcpTools.map((mt) => ({
              type: 'function',
              function: {
                name: `mcp__${mt.serverName}__${mt.name}`,
                description: `[MCP:${mt.serverName}] ${mt.description || ''}`,
                parameters: mt.inputSchema || { type: 'object', properties: {} },
              },
            })),
          ]
        : undefined;

    const conversationMsgs: any[] = [
      { role: 'system', content: systemPrompt },
      ...payload.messages.map((m) => {
        if (m.attachments?.some((a) => a.dataUrl)) {
          const contentParts: any[] = [{ type: 'text', text: m.content }];
          for (const att of m.attachments) {
            if (att.dataUrl) {
              contentParts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
            } else if (att.textContent) {
              contentParts.push({ type: 'text', text: `\n[File: ${att.name}]\n${att.textContent}` });
            }
          }
          return { role: m.role, content: contentParts };
        }
        return { role: m.role, content: m.content };
      }),
    ];

    // Agentic loop (max 8 iterations)
    const project = this.storage.getProjectById(payload.projectId);
    for (let step = 0; step < 8; step++) {
      if (signal.aborted) break;

      const endpoint = `${providerCfg.baseUrl.replace(/\/$/, '')}/chat/completions`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      const body: any = {
        model: providerId === 'opencode-go' ? modelName : modelName,
        messages: conversationMsgs,
        stream: true,
      };
      if (openAiTools && openAiTools.length > 0) {
        body.tools = openAiTools;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal,
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`API Error (${res.status}): ${errText.slice(0, 400)}`);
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
          } catch {
            // ignore malformed SSE chunk
          }
        }
      }

      if (toolCallsAcc.size === 0) {
        break; // final response finished
      }

      // Append assistant message with tool_calls
      const orderedCalls = Array.from(toolCallsAcc.values());
      conversationMsgs.push({
        role: 'assistant',
        content: assistantText || null,
        tool_calls: orderedCalls.map((c) => ({
          id: c.id,
          type: 'function',
          function: { name: c.name, arguments: c.argsRaw || '{}' },
        })),
      });

      // Execute each tool call through HarnessEngine or McpHost
      for (const call of orderedCalls) {
        let parsedArgs: Record<string, any> = {};
        try {
          parsedArgs = JSON.parse(call.argsRaw || '{}');
        } catch {}

        const isMcp = call.name.startsWith('mcp__');
        const toolCallItem: any = {
          id: call.id,
          name: call.name,
          source: isMcp ? 'mcp' : 'harness',
          args: parsedArgs,
          status: 'running',
          startedAt: Date.now(),
        };

        const needsApproval =
          payload.agentMode === 'harness-ask' &&
          !(settings?.autoApproveSafeTools && SAFE_READONLY_TOOLS.has(call.name)) &&
          !(project?.alwaysAllowedTools?.includes(call.name));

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

          if (decision === 'always-allow' && project) {
            const projects = this.storage.getAllState().projects.map((p: any) =>
              p.id === project.id
                ? { ...p, alwaysAllowedTools: [...new Set([...(p.alwaysAllowedTools || []), call.name])] }
                : p
            );
            this.storage.saveProjects(projects);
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
        let ok = true;

        if (isMcp) {
          const [, serverName, ...toolNameParts] = call.name.split('__');
          const mcpToolName = toolNameParts.join('__');
          try {
            resultOutput = await this.mcpHost.callTool(serverName, mcpToolName, parsedArgs);
          } catch (e: any) {
            ok = false;
            resultOutput = e?.message || String(e);
          }
        } else {
          const res = await this.harness.executeTool(call.name, parsedArgs, workspaceDir);
          ok = res.success;
          resultOutput = res.output;
          resultDiff = res.diff;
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
      }
    }
  }
}
