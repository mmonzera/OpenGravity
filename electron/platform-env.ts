import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

/**
 * Enrich process.env.PATH when launched from a macOS/Linux GUI (Finder/Dock)
 * so tools like opencode, node, npx, uvx, and git are discoverable.
 */
export function fixPlatformPath(): void {
  if (process.platform === 'win32') return;

  const home = os.homedir();
  const candidates = [
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
    path.join(home, '.opencode', 'bin'),
    path.join(home, '.local', 'bin'),
    path.join(home, '.bun', 'bin'),
    path.join(home, '.cargo', 'bin'),
    path.join(home, '.npm-global', 'bin'),
  ];

  // Include newest nvm node bin if present
  const nvmDir = path.join(home, '.nvm', 'versions', 'node');
  if (fs.existsSync(nvmDir)) {
    try {
      const versions = fs.readdirSync(nvmDir).sort().reverse();
      if (versions.length > 0) {
        candidates.unshift(path.join(nvmDir, versions[0], 'bin'));
      }
    } catch {}
  }

  const currentParts = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const p of [...candidates, ...currentParts]) {
    if (!p || seen.has(p)) continue;
    seen.add(p);
    merged.push(p);
  }

  process.env.PATH = merged.join(path.delimiter);
}

export function getDefaultOpenCodeBinary(): string {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const npmBin = path.join(
      home,
      'AppData',
      'Roaming',
      'npm',
      'node_modules',
      '@opencode',
      'cli',
      'bin',
      'opencode.exe'
    );
    if (fs.existsSync(npmBin)) return npmBin;
    const npmCmd = path.join(home, 'AppData', 'Roaming', 'npm', 'opencode.cmd');
    if (fs.existsSync(npmCmd)) return npmCmd;
    return 'opencode';
  }

  const unixCandidates = [
    '/opt/homebrew/bin/opencode',
    '/usr/local/bin/opencode',
    path.join(home, '.opencode', 'bin', 'opencode'),
    path.join(home, '.local', 'bin', 'opencode'),
    path.join(home, '.bun', 'bin', 'opencode'),
  ];
  for (const c of unixCandidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'opencode';
}

export function getClaudeConfigPath(): string {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return path.join(appData, 'Claude', 'claude_desktop_config.json');
  }
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  }
  return path.join(home, '.config', 'Claude', 'claude_desktop_config.json');
}

export function getDefaultWorkspaceDir(): string {
  const dir = path.join(os.homedir(), '.opengravity', 'workspace');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {}
  return dir;
}
