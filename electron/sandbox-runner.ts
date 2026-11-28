import { spawn, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface SandboxRunInput {
  language: 'javascript' | 'python';
  code: string;
  timeoutMs?: number;
}

export interface SandboxRunResult {
  success: boolean;
  language: 'javascript' | 'python';
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  timedOut?: boolean;
  images?: Array<{ name: string; dataUrl: string }>;
}

const MAX_OUTPUT_CHARS = 32768;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const SAFE_ENV_KEYS = [
  'PATH',
  'Path',
  'HOME',
  'USERPROFILE',
  'LOCALAPPDATA',
  'LocalAppData',
  'APPDATA',
  'AppData',
  'ProgramData',
  'ProgramFiles',
  'ProgramFiles(x86)',
  'SYSTEMROOT',
  'SystemRoot',
  'TEMP',
  'TMP',
  'COMSPEC',
  'ComSpec',
  'LANG',
  'LC_ALL',
];

let cachedPythonCmd: { bin: string; prefixArgs: string[] } | null | undefined = undefined;

function buildSanitizedEnv(workDir: string, extra: Record<string, string> = {}): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const key of SAFE_ENV_KEYS) {
    if (process.env[key]) clean[key] = String(process.env[key]);
  }
  clean.HOME = workDir;
  clean.USERPROFILE = workDir;
  clean.TMP = workDir;
  clean.TEMP = workDir;
  clean.PYTHONIOENCODING = 'utf-8';
  clean.MPLBACKEND = 'Agg';
  return { ...clean, ...extra };
}

export function detectPythonBinary(): { bin: string; prefixArgs: string[] } | null {
  if (cachedPythonCmd !== undefined) return cachedPythonCmd;

  const candidates: Array<{ bin: string; prefixArgs: string[] }> = [
    { bin: 'python3', prefixArgs: [] },
    { bin: 'python', prefixArgs: [] },
    { bin: 'py', prefixArgs: ['-3'] },
  ];

  for (const cand of candidates) {
    try {
      const res = spawnSync(cand.bin, [...cand.prefixArgs, '--version'], {
        encoding: 'utf-8',
        timeout: 4000,
        windowsHide: true,
      });
      const combined = `${res.stdout || ''} ${res.stderr || ''}`;
      if (res.status === 0 && /Python\s+\d/i.test(combined)) {
        cachedPythonCmd = cand;
        return cand;
      }
    } catch {
      // Try next candidate
    }
  }

  cachedPythonCmd = null;
  return null;
}

function collectGeneratedImages(workDir: string): Array<{ name: string; dataUrl: string }> {
  const images: Array<{ name: string; dataUrl: string }> = [];
  const mimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
  };

  try {
    const entries = fs.readdirSync(workDir, { withFileTypes: true });
    for (const entry of entries) {
      if (images.length >= 4) break;
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      const mime = mimeMap[ext];
      if (!mime) continue;
      const fullPath = path.join(workDir, entry.name);
      const stat = fs.statSync(fullPath);
      if (stat.size <= 0 || stat.size > MAX_IMAGE_BYTES) continue;
      const b64 = fs.readFileSync(fullPath).toString('base64');
      images.push({ name: entry.name, dataUrl: `data:${mime};base64,${b64}` });
    }
  } catch {
    // Ignore image scan errors
  }
  return images;
}

export async function runSandboxCode(input: SandboxRunInput): Promise<SandboxRunResult> {
  const language: 'javascript' | 'python' = input.language === 'python' ? 'python' : 'javascript';
  const timeoutMs = Math.min(30000, Math.max(1000, Number(input.timeoutMs) || 15000));
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-sandbox-'));
  const start = Date.now();

  try {
    let bin = '';
    let args: string[] = [];
    let envExtra: Record<string, string> = {};

    if (language === 'javascript') {
      const scriptPath = path.join(workDir, 'script.cjs');
      fs.writeFileSync(scriptPath, String(input.code || ''), 'utf-8');
      bin = process.execPath;
      args = [scriptPath];
      envExtra = { ELECTRON_RUN_AS_NODE: '1' };
    } else {
      const py = detectPythonBinary();
      if (!py) {
        return {
          success: false,
          language,
          stdout: '',
          stderr: 'No Python 3 interpreter found on PATH. Install Python 3 or run JavaScript instead.',
          exitCode: 127,
          durationMs: Date.now() - start,
        };
      }
      const scriptPath = path.join(workDir, 'script.py');
      fs.writeFileSync(scriptPath, String(input.code || ''), 'utf-8');
      bin = py.bin;
      args = [...py.prefixArgs, scriptPath];
    }

    const res = await new Promise<{ stdout: string; stderr: string; exitCode: number | null; timedOut: boolean }>(
      (resolve) => {
        const child = spawn(bin, args, {
          cwd: workDir,
          env: buildSanitizedEnv(workDir, envExtra),
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });

        let stdout = '';
        let stderr = '';
        let timedOut = false;

        const timer = setTimeout(() => {
          timedOut = true;
          try {
            child.kill('SIGKILL');
          } catch {
            try {
              child.kill();
            } catch {}
          }
        }, timeoutMs);

        child.stdout?.on('data', (chunk: Buffer) => {
          if (stdout.length < MAX_OUTPUT_CHARS) {
            stdout += chunk.toString('utf-8');
          }
        });

        child.stderr?.on('data', (chunk: Buffer) => {
          if (stderr.length < MAX_OUTPUT_CHARS) {
            stderr += chunk.toString('utf-8');
          }
        });

        child.on('close', (code) => {
          clearTimeout(timer);
          resolve({
            stdout:
              stdout.length > MAX_OUTPUT_CHARS
                ? stdout.slice(0, MAX_OUTPUT_CHARS) + '\n...[stdout truncated]'
                : stdout,
            stderr:
              stderr.length > MAX_OUTPUT_CHARS
                ? stderr.slice(0, MAX_OUTPUT_CHARS) + '\n...[stderr truncated]'
                : stderr,
            exitCode: code,
            timedOut,
          });
        });

        child.on('error', (err) => {
          clearTimeout(timer);
          resolve({
            stdout,
            stderr: (stderr ? stderr + '\n' : '') + err.message,
            exitCode: 1,
            timedOut,
          });
        });
      }
    );

    const images = collectGeneratedImages(workDir);
    return {
      success: !res.timedOut && res.exitCode === 0,
      language,
      stdout: res.stdout,
      stderr: res.timedOut ? (res.stderr ? res.stderr + '\n' : '') + `[Timed out after ${timeoutMs}ms]` : res.stderr,
      exitCode: res.exitCode,
      durationMs: Date.now() - start,
      timedOut: res.timedOut || undefined,
      images: images.length > 0 ? images : undefined,
    };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {}
  }
}
