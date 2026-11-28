import { app, BrowserWindow, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export type UpdateStatusKind =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export type UpdateMode = 'auto-updater' | 'direct-installer' | 'git-source';

export interface UpdateState {
  status: UpdateStatusKind;
  mode: UpdateMode;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseDate?: string;
  releaseUrl?: string;
  assetName?: string;
  downloadUrl?: string;
  apiAssetUrl?: string;
  downloadedFilePath?: string;
  percent?: number;
  transferredBytes?: number;
  totalBytes?: number;
  bytesPerSecond?: number;
  checkedAt?: number;
  error?: string;
}

export interface GitHubReleaseAsset {
  name: string;
  url?: string;
  browser_download_url: string;
  size?: number;
}

const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/mmonzera/OpenGravity/releases/latest';

export function compareSemver(a: string, b: string): number {
  const cleanA = String(a || '0.0.0').replace(/^v/i, '').split('-')[0];
  const cleanB = String(b || '0.0.0').replace(/^v/i, '').split('-')[0];
  const partsA = cleanA.split('.').map((n) => parseInt(n, 10) || 0);
  const partsB = cleanB.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(partsA.length, partsB.length, 3);
  for (let i = 0; i < len; i++) {
    const va = partsA[i] || 0;
    const vb = partsB[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function selectReleaseAsset(
  assets: GitHubReleaseAsset[],
  platform: string,
  arch: string,
  isPortable = false
): GitHubReleaseAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  if (platform === 'darwin') {
    const preferArch = arch === 'arm64' ? 'arm64' : 'x64';
    return (
      assets.find((a) => a.name.endsWith('.dmg') && a.name.toLowerCase().includes(preferArch)) ||
      assets.find((a) => a.name.endsWith('.dmg')) ||
      assets.find(
        (a) =>
          a.name.endsWith('.zip') &&
          a.name.toLowerCase().includes('mac') &&
          a.name.toLowerCase().includes(preferArch)
      ) ||
      assets.find((a) => a.name.endsWith('.zip') && a.name.toLowerCase().includes('mac')) ||
      null
    );
  }

  if (platform === 'win32') {
    if (isPortable) {
      return (
        assets.find((a) => a.name.endsWith('.exe') && a.name.toLowerCase().includes('portable')) ||
        assets.find((a) => a.name.endsWith('.exe')) ||
        null
      );
    }
    return (
      assets.find((a) => a.name.endsWith('.exe') && a.name.toLowerCase().includes('setup')) ||
      assets.find((a) => a.name.endsWith('.exe') && !a.name.toLowerCase().includes('portable')) ||
      assets.find((a) => a.name.endsWith('.exe')) ||
      null
    );
  }

  return (
    assets.find((a) => a.name.endsWith('.AppImage')) ||
    assets.find((a) => a.name.endsWith('.deb')) ||
    null
  );
}

export class UpdaterService {
  private state: UpdateState;
  private autoUpdaterWired = false;
  private isPortable: boolean;
  private isGitSource: boolean;

  constructor(
    private getWindows: () => Array<BrowserWindow | null>,
    private onPrepareQuit?: () => void
  ) {
    this.isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
    this.isGitSource = !app.isPackaged && fs.existsSync(path.join(process.cwd(), '.git'));
    const initialMode: UpdateMode = this.isGitSource
      ? 'git-source'
      : app.isPackaged && !this.isPortable && process.platform === 'win32'
      ? 'auto-updater'
      : 'direct-installer';

    this.state = {
      status: 'idle',
      mode: initialMode,
      currentVersion: app.getVersion(),
    };

    if (app.isPackaged) {
      this.wireAutoUpdaterEvents();
    }
  }

  getStatus(): UpdateState {
    return { ...this.state };
  }

  private setState(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch };
    const wins = this.getWindows();
    for (const w of wins) {
      if (w && !w.isDestroyed()) {
        w.webContents.send('updater:status', this.getStatus());
      }
    }
  }

  private wireAutoUpdaterEvents() {
    if (this.autoUpdaterWired) return;
    this.autoUpdaterWired = true;
    autoUpdater.autoDownload = false;
    autoUpdater.allowPrerelease = false;

    autoUpdater.on('checking-for-update', () => {
      if (this.state.mode !== 'auto-updater') return;
      this.setState({ status: 'checking', error: undefined });
    });

    autoUpdater.on('update-available', (info: any) => {
      if (this.state.mode !== 'auto-updater') return;
      const notes =
        typeof info.releaseNotes === 'string'
          ? info.releaseNotes
          : Array.isArray(info.releaseNotes)
          ? info.releaseNotes
              .map((n: any) => n?.note || '')
              .filter(Boolean)
              .join('\n\n')
          : undefined;
      const firstFileSize =
        Array.isArray(info.files) && typeof info.files[0]?.size === 'number'
          ? info.files[0].size
          : undefined;
      this.setState({
        status: 'available',
        latestVersion: info.version,
        releaseNotes: notes || undefined,
        releaseDate: typeof info.releaseDate === 'string' ? info.releaseDate : undefined,
        totalBytes: firstFileSize ?? this.state.totalBytes,
        releaseUrl: `https://github.com/mmonzera/OpenGravity/releases/tag/v${info.version}`,
        checkedAt: Date.now(),
        error: undefined,
      });
    });

    autoUpdater.on('update-not-available', () => {
      if (this.state.mode !== 'auto-updater') return;
      this.setState({
        status: 'not-available',
        latestVersion: this.state.currentVersion,
        checkedAt: Date.now(),
        error: undefined,
      });
    });

    autoUpdater.on('download-progress', (prog) => {
      if (this.state.mode !== 'auto-updater') return;
      this.setState({
        status: 'downloading',
        percent: Math.round(prog.percent || 0),
        transferredBytes: prog.transferred,
        totalBytes: prog.total,
        bytesPerSecond: prog.bytesPerSecond,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      if (this.state.mode !== 'auto-updater') return;
      this.setState({
        status: 'downloaded',
        latestVersion: info.version,
        percent: 100,
      });
    });

    autoUpdater.on('error', (err) => {
      if (this.state.mode !== 'auto-updater') return;
      this.setState({
        status: 'error',
        error: err?.message || String(err),
      });
    });
  }

  async checkForUpdates(): Promise<UpdateState> {
    if (this.state.status === 'downloading') {
      return this.getStatus();
    }

    // Try native electron-updater first on packaged NSIS / signed macOS builds
    if (app.isPackaged && !this.isPortable && (process.platform === 'win32' || process.platform === 'darwin')) {
      try {
        this.setState({ status: 'checking', mode: 'auto-updater', error: undefined });
        const result = await autoUpdater.checkForUpdates();
        if (result?.updateInfo?.version) {
          const newer = compareSemver(result.updateInfo.version, this.state.currentVersion) > 0;
          if (!newer && this.state.status === 'checking') {
            this.setState({
              status: 'not-available',
              latestVersion: this.state.currentVersion,
              checkedAt: Date.now(),
            });
          }
          return this.getStatus();
        }
      } catch {
        // Fallback smoothly to GitHub API release checker (e.g. unsigned macOS or missing app-update.yml)
      }
    }

    const fallbackMode: UpdateMode = this.isGitSource ? 'git-source' : 'direct-installer';
    this.setState({ status: 'checking', mode: fallbackMode, error: undefined });

    try {
      const res = await fetch(GITHUB_LATEST_RELEASE_API, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `OpenGravity/${this.state.currentVersion}`,
        },
        signal: AbortSignal.timeout(12000),
      });

      if (res.status === 404) {
        this.setState({
          status: 'not-available',
          latestVersion: this.state.currentVersion,
          checkedAt: Date.now(),
          error: undefined,
        });
        return this.getStatus();
      }
      if (!res.ok) {
        throw new Error(`GitHub API returned HTTP ${res.status}`);
      }

      const rel: any = await res.json();
      const tag = String(rel.tag_name || '').replace(/^v/i, '').trim();
      const assets: GitHubReleaseAsset[] = Array.isArray(rel.assets) ? rel.assets : [];
      const matched = selectReleaseAsset(assets, process.platform, process.arch, this.isPortable);

      if (tag && compareSemver(tag, this.state.currentVersion) > 0 && matched?.browser_download_url) {
        this.setState({
          status: 'available',
          mode: fallbackMode,
          latestVersion: tag,
          releaseNotes: typeof rel.body === 'string' ? rel.body.slice(0, 6000) : undefined,
          releaseDate: rel.published_at || rel.created_at || undefined,
          releaseUrl: rel.html_url,
          assetName: matched.name,
          downloadUrl: matched.browser_download_url,
          apiAssetUrl: matched.url,
          totalBytes: matched.size,
          checkedAt: Date.now(),
          error: undefined,
        });
      } else {
        this.setState({
          status: 'not-available',
          mode: fallbackMode,
          latestVersion: this.state.currentVersion,
          releaseUrl: rel.html_url,
          checkedAt: Date.now(),
          error: undefined,
        });
      }
    } catch (err: any) {
      this.setState({
        status: 'error',
        error: err?.message || String(err),
        checkedAt: Date.now(),
      });
    }

    return this.getStatus();
  }

  async downloadUpdate(): Promise<UpdateState> {
    if (this.state.mode === 'auto-updater') {
      try {
        this.setState({ status: 'downloading', percent: 0, error: undefined });
        await autoUpdater.downloadUpdate();
        return this.getStatus();
      } catch (err: any) {
        // Fallback to direct installer if downloadUrl or GitHub release exists
        const msg = err?.message || String(err);
        if (!this.state.downloadUrl) {
          this.setState({ status: 'error', error: msg });
          return this.getStatus();
        }
        this.setState({ mode: 'direct-installer' });
      }
    }

    if (this.state.mode === 'git-source') {
      this.setState({ status: 'downloading', percent: 15, error: undefined });
      try {
        await this.runCmd('git', ['pull', '--ff-only', 'origin', 'main']);
        this.setState({ percent: 55 });
        await this.runCmd(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install']);
        this.setState({ percent: 85 });
        await this.runCmd(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build']);
        this.setState({ status: 'downloaded', percent: 100 });
      } catch (err: any) {
        this.setState({ status: 'error', error: err?.message || String(err) });
      }
      return this.getStatus();
    }

    // direct-installer mode
    if (!this.state.downloadUrl) {
      this.setState({
        status: 'error',
        error: 'Installer asset is still building on GitHub Releases. Please try again in a few minutes.',
      });
      return this.getStatus();
    }

    const fileName = this.state.assetName || path.basename(new URL(this.state.downloadUrl).pathname);
    const destPath = path.join(app.getPath('downloads'), fileName);
    this.setState({
      status: 'downloading',
      percent: 0,
      transferredBytes: 0,
      error: undefined,
    });

    try {
      let res = await fetch(this.state.downloadUrl, {
        headers: { 'User-Agent': `OpenGravity/${this.state.currentVersion}` },
      });
      if (!res.ok && this.state.apiAssetUrl) {
        res = await fetch(this.state.apiAssetUrl, {
          headers: {
            Accept: 'application/octet-stream',
            'User-Agent': `OpenGravity/${this.state.currentVersion}`,
          },
        });
      }
      if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
      const total = Number(res.headers.get('content-length')) || this.state.totalBytes || 0;
      const reader = res.body?.getReader();
      if (!reader) throw new Error('Stream reader unavailable');

      const writeStream = fs.createWriteStream(destPath);
      let transferred = 0;
      let lastTick = Date.now();
      let bytesSinceTick = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          await new Promise<void>((resolve, reject) => {
            writeStream.write(Buffer.from(value), (err) => (err ? reject(err) : resolve()));
          });
          transferred += value.byteLength;
          bytesSinceTick += value.byteLength;
          const now = Date.now();
          if (now - lastTick >= 250) {
            const elapsedSec = (now - lastTick) / 1000;
            this.setState({
              status: 'downloading',
              transferredBytes: transferred,
              totalBytes: total,
              percent: total > 0 ? Math.min(99, Math.round((transferred / total) * 100)) : 50,
              bytesPerSecond: Math.round(bytesSinceTick / Math.max(elapsedSec, 0.05)),
            });
            lastTick = now;
            bytesSinceTick = 0;
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        writeStream.end(() => resolve());
        writeStream.on('error', reject);
      });

      this.setState({
        status: 'downloaded',
        downloadedFilePath: destPath,
        percent: 100,
        transferredBytes: transferred,
        totalBytes: total || transferred,
      });
    } catch (err: any) {
      this.setState({
        status: 'error',
        error: err?.message || String(err),
      });
    }

    return this.getStatus();
  }

  async installAndRestart(): Promise<boolean> {
    if (this.state.mode === 'auto-updater' && this.state.status === 'downloaded') {
      this.onPrepareQuit?.();
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
      return true;
    }

    if (this.state.mode === 'git-source' && this.state.status === 'downloaded') {
      this.onPrepareQuit?.();
      app.relaunch();
      app.exit(0);
      return true;
    }

    if (this.state.downloadedFilePath && fs.existsSync(this.state.downloadedFilePath)) {
      const openErr = await shell.openPath(this.state.downloadedFilePath);
      if (openErr) {
        this.setState({ status: 'error', error: openErr });
        return false;
      }
      if (process.platform === 'win32') {
        setTimeout(() => {
          this.onPrepareQuit?.();
          app.quit();
        }, 400);
      }
      return true;
    }

    if (this.state.releaseUrl) {
      await shell.openExternal(this.state.releaseUrl);
      return true;
    }

    return false;
  }

  private runCmd(cmd: string, args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const useShell = process.platform === 'win32' && cmd.endsWith('.cmd');
      const finalCmd = useShell ? 'cmd.exe' : cmd;
      const finalArgs = useShell ? ['/d', '/s', '/c', cmd, ...args] : args;
      const child = spawn(finalCmd, finalArgs, {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let errOut = '';
      child.stderr?.on('data', (d) => (errOut += d.toString()));
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(errOut.trim() || `${cmd} ${args.join(' ')} exited with code ${code}`));
      });
      child.on('error', reject);
    });
  }
}
