import { ChildProcess, spawnSync } from 'child_process';

/**
 * Terminate a spawned child process and all of its descendants cleanly across platforms.
 * On Windows, child.kill('SIGTERM') does not terminate cmd.exe / powershell.exe child trees,
 * so `taskkill /PID <pid> /T /F` is required.
 */
export function killProcessTree(child: ChildProcess | null | undefined): void {
  if (!child || !child.pid) return;

  if (process.platform === 'win32') {
    try {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
        timeout: 3000,
      });
    } catch {
      // Fallback below
    }
    try {
      child.kill('SIGKILL');
    } catch {
      // Process already exited
    }
    return;
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    // Ignore ESRCH / EPERM when not a process group leader
  }
  try {
    child.kill('SIGTERM');
  } catch {
    // Process already exited
  }
  try {
    child.kill('SIGKILL');
  } catch {
    // Process already exited
  }
}
