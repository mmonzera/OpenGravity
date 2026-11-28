import { desktopCapturer } from 'electron';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export interface HarnessToolResult {
  success: boolean;
  output: string;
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
]);

export const HARNESS_TOOL_DEFINITIONS = [
  {
    name: 'execute_command',
    description:
      'Execute a shell command (PowerShell on Windows) in the active workspace directory. Use for running builds, tests, git, scripts, or inspecting system state.',
    input_schema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The PowerShell command to execute' },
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
];

export class HarnessEngine {
  private pendingApprovals = new Map<
    string,
    { resolve: (decision: 'approve' | 'always-allow' | 'deny') => void }
  >();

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

  private resolvePath(inputPath: string | undefined, workspaceRoot: string): string {
    if (!inputPath || inputPath === '.') return workspaceRoot;
    if (path.isAbsolute(inputPath)) return inputPath;
    return path.resolve(workspaceRoot, inputPath);
  }

  async executeTool(
    toolName: string,
    args: Record<string, any>,
    workspaceRoot: string
  ): Promise<HarnessToolResult> {
    const root = workspaceRoot && fs.existsSync(workspaceRoot) ? workspaceRoot : process.cwd();

    try {
      switch (toolName) {
        case 'execute_command': {
          const cwd = this.resolvePath(args.cwd, root);
          return await this.runPowerShell(String(args.command || ''), cwd);
        }

        case 'read_file': {
          const target = this.resolvePath(args.path, root);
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
          const target = this.resolvePath(args.path, root);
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
          const target = this.resolvePath(args.path, root);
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
          const target = this.resolvePath(args.path, root);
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
          const target = this.resolvePath(args.path, root);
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
            output: dataUrl ? 'Captured active screen snapshot.' : 'No screen source available.',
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

  private runPowerShell(command: string, cwd: string): Promise<HarnessToolResult> {
    return new Promise((resolve) => {
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {}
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
        const combined = [stdout.trim(), stderr.trim()].filter(Boolean).join('\n--- stderr ---\n');
        resolve({
          success: code === 0,
          output: combined || `(exited with code ${code})`,
        });
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({ success: false, output: err.message });
      });
    });
  }

  async captureScreenDataUrl(): Promise<string | null> {
    try {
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
