import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { killProcessTree } from './process-utils';
import { getDefaultWorkspaceDir } from './platform-env';

export interface HarnessToolResult {
  success: boolean;
  output: string;
  imageDataUrl?: string;
  diff?: {
    path: string;
    before?: string;
    after?: string;
  };
}

export const SAFE_READONLY_TOOLS = new Set([
  'read_file',
  'list_directory',
  'search_files',
  'capture_screen',
  'mcp_search_tools',
  'load_skill',
  'web_search',
  'manage_tasks',
  'delegate_subagent',
  'browser_read_page',
  'render_canvas',
  'generate_image',
]);

export const HARNESS_TOOL_DEFINITIONS = [
  {
    name: 'execute_command',
    description:
      'Execute a shell command (PowerShell on Windows, zsh/bash on macOS/Linux) in the active workspace directory. Use for running builds, tests, git, scripts, or inspecting system state.',
    input_schema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The shell command to execute' },
        cwd: { type: 'string', description: 'Optional working directory override' },
      },
      required: ['command'],
    },
  },
  {
    name: 'read_file',
    description: 'Read the contents of a file on disk.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative or absolute file path' },
        startLine: { type: 'number', description: 'Optional 1-indexed start line' },
        endLine: { type: 'number', description: 'Optional 1-indexed end line' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a file on disk.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative or absolute file path' },
        content: { type: 'string', description: 'Full file contents' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description: 'Replace an exact target string in a file with replacement text.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path to edit' },
        target: { type: 'string', description: 'Exact string to replace' },
        replacement: { type: 'string', description: 'Replacement string' },
      },
      required: ['path', 'target', 'replacement'],
    },
  },
  {
    name: 'list_directory',
    description: 'List files and folders inside a directory.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory path (defaults to workspace root)' },
      },
    },
  },
  {
    name: 'search_files',
    description: 'Search for a text pattern recursively inside workspace files.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Text or regex pattern to search' },
        path: { type: 'string', description: 'Directory to search in' },
      },
      required: ['query'],
    },
  },
  {
    name: 'capture_screen',
    description: 'Capture a screenshot of the active desktop display and inspect it visually.',
    input_schema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'load_skill',
    description:
      'Load full instructions for a specialized skill from ~/.opengravity/skills before starting a matching task.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Exact skill name from <skills>' },
      },
      required: ['name'],
    },
  },
  {
    name: 'web_search',
    description:
      'Search the web for recent facts, documentation, or news. Returns numbered results for [n] citations.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        max_results: { type: 'number', description: 'Maximum results (1-10, default 5)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'web_fetch',
    description:
      'Fetch and extract readable Markdown/text from a public HTTP(S) URL. Refuses local/private IPs.',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public http:// or https:// URL' },
        extract: {
          type: 'string',
          enum: ['markdown', 'text'],
          description: 'Extraction format (default markdown)',
        },
      },
      required: ['url'],
    },
  },
  {
    name: 'manage_tasks',
    description:
      'Update the live Cowork task checklist displayed alongside the chat so the user can track multi-step progress.',
    input_schema: {
      type: 'object',
      properties: {
        tasks: {
          type: 'array',
          description: 'Full updated task list for the current workflow',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              status: { type: 'string', enum: ['pending', 'in_progress', 'done', 'blocked'] },
              notes: { type: 'string' },
            },
            required: ['title', 'status'],
          },
        },
      },
      required: ['tasks'],
    },
  },
  {
    name: 'delegate_subagent',
    description:
      'Spawn an isolated subagent worker to investigate a sub-question, summarize documents, or analyze code and return structured findings.',
    input_schema: {
      type: 'object',
      properties: {
        role: { type: 'string', description: 'Specialist role, e.g. Research Analyst, Code Reviewer' },
        task: { type: 'string', description: 'Clear self-contained prompt/task for the subagent' },
      },
      required: ['role', 'task'],
    },
  },
  {
    name: 'run_code',
    description:
      'Execute JavaScript (Node) or Python 3 code inside an isolated temporary sandbox directory without access to secrets. Captures stdout, stderr, and generated PNG/SVG charts.',
    input_schema: {
      type: 'object',
      properties: {
        language: { type: 'string', enum: ['javascript', 'python'], description: 'Runtime language' },
        code: { type: 'string', description: 'Self-contained script source code to run' },
      },
      required: ['language', 'code'],
    },
  },
  {
    name: 'browser_navigate',
    description: 'Open or navigate the embedded OpenGravity Browser Pane to a public http(s) URL.',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Target HTTP(S) URL' },
      },
      required: ['url'],
    },
  },
  {
    name: 'browser_read_page',
    description: 'Read the current URL, page title, and visible text content of the active Browser Pane tab.',
    input_schema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'browser_click',
    description: 'Click an element in the active Browser Pane by CSS selector.',
    input_schema: {
      type: 'object',
      properties: {
        selector: { type: 'string', description: 'CSS selector of element to click' },
      },
      required: ['selector'],
    },
  },
  {
    name: 'browser_type',
    description: 'Focus an input/textarea in the active Browser Pane and set/type text into it.',
    input_schema: {
      type: 'object',
      properties: {
        selector: { type: 'string', description: 'CSS selector of input/textarea' },
        text: { type: 'string', description: 'Text to type into the field' },
      },
      required: ['selector', 'text'],
    },
  },
  {
    name: 'render_canvas',
    description:
      'Render one or more interactive HTML, React (TSX/JSX), SVG, or Mermaid UI artboards side-by-side on the OpenGravity Stitch Design Canvas.',
    input_schema: {
      type: 'object',
      properties: {
        frames: {
          type: 'array',
          description: 'List of self-contained UI frames/screens to display side-by-side',
          items: {
            type: 'object',
            properties: {
              identifier: { type: 'string', description: 'Unique screen identifier, e.g. login-screen' },
              title: { type: 'string', description: 'Human-readable artboard title' },
              type: {
                type: 'string',
                enum: ['html', 'react', 'svg', 'mermaid'],
                description: 'Artboard markup type',
              },
              viewport: {
                type: 'string',
                enum: ['desktop', 'tablet', 'mobile', 'square'],
                description: 'Target viewport size preset',
              },
              content: { type: 'string', description: 'Complete self-contained HTML/React/SVG/Mermaid source' },
            },
            required: ['identifier', 'title', 'type', 'content'],
          },
        },
      },
      required: ['frames'],
    },
  },
  {
    name: 'generate_image',
    description:
      'Generate a custom high-resolution image, illustration, 3D artwork, or photo using the Google Gemini Image API and save it locally as an opengravity-asset://generated/<file> URL ready to embed via <img src="..."> or CSS background-image in <antArtifact> UI designs or workspace HTML files.',
    input_schema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description:
            'Detailed visual prompt describing subject, composition, lighting, color palette, and art style.',
        },
        filename: {
          type: 'string',
          description: 'Optional short filename slug such as "hero-canyon-3d.png"',
        },
        aspectRatio: {
          type: 'string',
          enum: ['16:9', '1:1', '4:3', '3:4', '9:16'],
          description: 'Target aspect ratio hint (default "16:9" for banners, "1:1" for icons/avatars)',
        },
      },
      required: ['prompt'],
    },
  },
];

function normalizeForComparison(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function isPathInsideWorkspace(targetPath: string, workspaceRoot: string): boolean {
  const normTarget = normalizeForComparison(targetPath);
  const normRoot = normalizeForComparison(workspaceRoot);
  if (normTarget === normRoot) return true;
  const rel = path.relative(normRoot, normTarget);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export class HarnessEngine {
  private pendingApprovals = new Map<
    string,
    { resolve: (decision: 'approve' | 'always-allow' | 'deny') => void }
  >();
  private activeCommands = new Set<ChildProcess>();

  killAllActiveCommands(): void {
    for (const proc of this.activeCommands) {
      killProcessTree(proc);
    }
    this.activeCommands.clear();
    for (const [, entry] of this.pendingApprovals) {
      try {
        entry.resolve('deny');
      } catch {}
    }
    this.pendingApprovals.clear();
  }

  resolvePermission(toolCallId: string, decision: 'approve' | 'always-allow' | 'deny') {
    const entry = this.pendingApprovals.get(toolCallId);
    if (entry) {
      this.pendingApprovals.delete(toolCallId);
      entry.resolve(decision);
    }
  }

  waitForPermission(toolCallId: string): Promise<'approve' | 'always-allow' | 'deny'> {
    return new Promise((resolve) => {
      this.pendingApprovals.set(toolCallId, { resolve });
    });
  }

  resolvePath(
    inputPath: string | undefined,
    workspaceRoot: string
  ): { resolved: string; insideWorkspace: boolean } {
    const root =
      workspaceRoot && fs.existsSync(workspaceRoot)
        ? path.resolve(workspaceRoot)
        : getDefaultWorkspaceDir();
    const resolved = !inputPath || inputPath === '.'
      ? root
      : path.isAbsolute(inputPath)
      ? path.resolve(inputPath)
      : path.resolve(root, inputPath);
    return {
      resolved,
      insideWorkspace: isPathInsideWorkspace(resolved, root),
    };
  }

  isOutsideWorkspaceCall(
    toolName: string,
    args: Record<string, any>,
    workspaceRoot: string
  ): boolean {
    if (toolName === 'execute_command') {
      if (!args?.cwd) return false;
      return !this.resolvePath(String(args.cwd), workspaceRoot).insideWorkspace;
    }
    if (['read_file', 'write_file', 'edit_file', 'list_directory', 'search_files'].includes(toolName)) {
      if (!args?.path) return false;
      return !this.resolvePath(String(args.path), workspaceRoot).insideWorkspace;
    }
    return false;
  }

  async executeTool(
    toolName: string,
    args: Record<string, any>,
    workspaceRoot: string,
    allowOutsideWorkspace = false
  ): Promise<HarnessToolResult> {
    const root =
      workspaceRoot && fs.existsSync(workspaceRoot)
        ? path.resolve(workspaceRoot)
        : getDefaultWorkspaceDir();

    const checkPath = (rawPath: string | undefined): string => {
      const { resolved, insideWorkspace } = this.resolvePath(rawPath, root);
      if (!insideWorkspace && !allowOutsideWorkspace) {
        throw new Error(
          `Workspace jail: "${resolved}" is outside active workspace "${root}" and was not approved.`
        );
      }
      return resolved;
    };

    try {
      switch (toolName) {
        case 'execute_command': {
          const cwd = checkPath(args.cwd);
          return await this.runShellCommand(String(args.command || ''), cwd);
        }

        case 'read_file': {
          const target = checkPath(args.path);
          if (!fs.existsSync(target)) {
            return { success: false, output: `File not found: ${target}` };
          }
          const stat = fs.statSync(target);
          if (stat.isDirectory()) {
            return { success: false, output: `Path is a directory, not a file: ${target}` };
          }
          const raw = fs.readFileSync(target, 'utf-8');
          const lines = raw.split(/\r?\n/);
          const start = Math.max(1, Number(args.startLine) || 1);
          const end = Math.min(lines.length, Number(args.endLine) || lines.length);
          const slice = lines.slice(start - 1, end).join('\n');
          return {
            success: true,
            output: slice.length > 32000 ? slice.slice(0, 32000) + '\n...[truncated]' : slice,
          };
        }

        case 'write_file': {
          const target = checkPath(args.path);
          const before = fs.existsSync(target) ? fs.readFileSync(target, 'utf-8') : '';
          fs.mkdirSync(path.dirname(target), { recursive: true });
          const content = String(args.content ?? '');
          fs.writeFileSync(target, content, 'utf-8');
          return {
            success: true,
            output: `Wrote ${content.length} bytes to ${target}`,
            diff: { path: target, before, after: content },
          };
        }

        case 'edit_file': {
          const target = checkPath(args.path);
          if (!fs.existsSync(target)) {
            return { success: false, output: `File not found: ${target}` };
          }
          const before = fs.readFileSync(target, 'utf-8');
          const needle = String(args.target ?? '');
          if (!before.includes(needle)) {
            return { success: false, output: `Target snippet not found in ${target}` };
          }
          const after = before.replace(needle, String(args.replacement ?? ''));
          fs.writeFileSync(target, after, 'utf-8');
          return {
            success: true,
            output: `Successfully updated ${target}`,
            diff: { path: target, before, after },
          };
        }

        case 'list_directory': {
          const target = checkPath(args.path);
          if (!fs.existsSync(target)) {
            return { success: false, output: `Directory not found: ${target}` };
          }
          const entries = fs.readdirSync(target, { withFileTypes: true });
          const formatted = entries
            .slice(0, 200)
            .map((e) => `${e.isDirectory() ? '[DIR] ' : '[FILE]'} ${e.name}`)
            .join('\n');
          return { success: true, output: formatted || '(empty directory)' };
        }

        case 'search_files': {
          const target = checkPath(args.path);
          const query = String(args.query || '');
          if (!query) return { success: false, output: 'Query cannot be empty' };
          const matches: string[] = [];
          this.walkAndSearch(target, query, matches, 0);
          return {
            success: true,
            output: matches.length ? matches.join('\n') : `No matches for "${query}"`,
          };
        }

        case 'capture_screen': {
          const dataUrl = await this.captureScreenDataUrl();
          return {
            success: Boolean(dataUrl),
            output: dataUrl
              ? 'Captured active screen snapshot and attached image to context.'
              : 'No screen source available.',
            imageDataUrl: dataUrl || undefined,
          };
        }

        case 'render_canvas': {
          const count = Array.isArray(args.frames) ? args.frames.length : 0;
          return {
            success: count > 0,
            output: count > 0
              ? `Rendered ${count} frame(s) on the OpenGravity Stitch Design Canvas.`
              : 'No frames provided to render_canvas.',
          };
        }

        default:
          return { success: false, output: `Unknown harness tool: ${toolName}` };
      }
    } catch (err: any) {
      return { success: false, output: err?.message || String(err) };
    }
  }

  private walkAndSearch(dir: string, query: string, matches: string[], depth: number) {
    if (depth > 6 || matches.length >= 80 || !fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (matches.length >= 80) break;
      if (['node_modules', '.git', 'dist', 'dist-electron'].includes(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        this.walkAndSearch(full, query, matches, depth + 1);
      } else {
        try {
          const stat = fs.statSync(full);
          if (stat.size > 512 * 1024) continue;
          const content = fs.readFileSync(full, 'utf-8');
          const lines = content.split(/\r?\n/);
          lines.forEach((line, idx) => {
            if (matches.length < 80 && line.toLowerCase().includes(query.toLowerCase())) {
              matches.push(`${full}:${idx + 1}: ${line.trim().slice(0, 160)}`);
            }
          });
        } catch {
          // ignore binary/unreadable
        }
      }
    }
  }

  private runShellCommand(command: string, cwd: string): Promise<HarnessToolResult> {
    return new Promise((resolve) => {
      let shellBin: string;
      let shellArgs: string[];
      if (process.platform === 'win32') {
        shellBin = 'powershell.exe';
        shellArgs = ['-NoProfile', '-NonInteractive', '-Command', command];
      } else if (process.platform === 'darwin') {
        shellBin = process.env.SHELL || '/bin/zsh';
        shellArgs = ['-lc', command];
      } else {
        shellBin = process.env.SHELL || '/bin/bash';
        shellArgs = ['-lc', command];
      }

      const child = spawn(shellBin, shellArgs, {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      this.activeCommands.add(child);

      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => {
        this.activeCommands.delete(child);
        killProcessTree(child);
        resolve({
          success: false,
          output: (stdout + '\n' + stderr + '\n[Command timed out after 30s]').trim(),
        });
      }, 30000);

      child.stdout.on('data', (d) => {
        stdout += d.toString();
      });
      child.stderr.on('data', (d) => {
        stderr += d.toString();
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        this.activeCommands.delete(child);
        const combined = [stdout.trim(), stderr.trim()].filter(Boolean).join('\n--- stderr ---\n');
        resolve({
          success: code === 0,
          output: combined || `(exited with code ${code})`,
        });
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        this.activeCommands.delete(child);
        resolve({ success: false, output: err.message });
      });
    });
  }

  async captureScreenDataUrl(): Promise<string | null> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const electron = require('electron');
      const desktopCapturer = electron?.desktopCapturer;
      if (!desktopCapturer) return null;
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 1280, height: 720 },
      });
      if (!sources.length) return null;
      return sources[0].thumbnail.toDataURL();
    } catch {
      return null;
    }
  }
}
