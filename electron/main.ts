import { app, BrowserWindow, globalShortcut, ipcMain, dialog, screen, Menu, Tray, nativeImage, Notification, shell, protocol } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { StorageManager } from './storage';
import { HarnessEngine } from './harness-engine';
import { McpHost } from './mcp-host';
import { OpenCodeBridge } from './opencode-bridge';
import { MemoryService } from './memory-service';
import { SkillRegistry } from './skill-registry';
import { WebTools } from './web-tools';
import { PromptComposer } from './prompt-composer';
import { fixPlatformPath } from './platform-env';
import { UpdaterService } from './updater';
import { SchedulerService } from './scheduler-service';
import { listWorkspaceFiles, parseFileFromBuffer, parseFileFromPath } from './doc-parser';
import { runSandboxCode } from './sandbox-runner';

let mainWindow: BrowserWindow | null = null;
let spotlightWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let shutdownCleaned = false;
let updateCheckInterval: NodeJS.Timeout | null = null;
const pendingBrowserCmds = new Map<
  string,
  { resolve: (res: { ok: boolean; output: string; imageDataUrl?: string }) => void; timer: NodeJS.Timeout }
>();

let storage: StorageManager;
let harness: HarnessEngine;
let mcpHost: McpHost;
let memoryService: MemoryService;
let skillRegistry: SkillRegistry;
let webTools: WebTools;
let promptComposer: PromptComposer;
let bridge: OpenCodeBridge;
let updater: UpdaterService;
let scheduler: SchedulerService;

const isDev = process.env.NODE_ENV === 'development';
const isSmokeTest = process.argv.includes('--smoke-test');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.mmonzera.opengravity');
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'opengravity-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      bypassCSP: true,
    },
  },
]);

function getAssetMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.ico') return 'image/x-icon';
  return 'image/png';
}

function isInsideRoot(target: string, root: string): boolean {
  const resolvedTarget = path.resolve(target);
  const resolvedRoot = path.resolve(root);
  if (process.platform === 'win32') {
    return resolvedTarget.toLowerCase().startsWith(resolvedRoot.toLowerCase() + path.sep);
  }
  return resolvedTarget.startsWith(resolvedRoot + path.sep);
}

function resolveOpenGravityAssetPath(rawUrl: string): { filePath: string; mimeType: string } | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'opengravity-asset:') return null;
    const rel = decodeURIComponent(parsed.pathname || '').replace(/^\/+/, '');
    if (!rel || rel.includes('..')) return null;

    if (parsed.hostname === 'generated') {
      const baseDir = path.resolve(os.homedir(), '.opengravity', 'assets');
      const target = path.resolve(baseDir, rel);
      if (!isInsideRoot(target, baseDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        return null;
      }
      return { filePath: target, mimeType: getAssetMimeType(target) };
    }

    if (parsed.hostname === 'workspace') {
      const roots: string[] = [];
      try {
        const projects = storage?.getAllState()?.projects || [];
        for (const p of projects) {
          if (p?.workspacePath) roots.push(String(p.workspacePath));
        }
      } catch {}
      roots.push(path.join(os.homedir(), '.opengravity', 'workspace'));
      for (const r of roots) {
        const baseDir = path.resolve(r);
        const target = path.resolve(baseDir, rel);
        if (isInsideRoot(target, baseDir) && fs.existsSync(target) && !fs.statSync(target).isDirectory()) {
          return { filePath: target, mimeType: getAssetMimeType(target) };
        }
      }
    }
  } catch {}
  return null;
}

function loadAppWindow(win: BrowserWindow, hash = '') {
  if (isDev) {
    win.loadURL(`http://localhost:5173/${hash ? `#${hash}` : ''}`);
    return;
  }
  const indexHtml = path.join(__dirname, '..', 'dist', 'index.html');
  win.loadFile(indexHtml, hash ? { hash } : undefined);
}

function getAppIconPath(): string | undefined {
  const candidates = [
    path.join(__dirname, '..', 'dist', 'icon.png'),
    path.join(__dirname, '..', 'build', 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createMainWindow() {
  const isMac = process.platform === 'darwin';
  const iconPath = getAppIconPath();
  const appIcon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 920,
    minHeight: 620,
    frame: isMac ? true : false,
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 14, y: 14 },
        }
      : {}),
    backgroundColor: '#0D0F17',
    icon: appIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  });

  loadAppWindow(mainWindow);

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow?.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
    mainWindow?.webContents.setZoomFactor(1);
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && storage?.getSettings()?.minimizeToTray) {
      e.preventDefault();
      mainWindow?.hide();
      return;
    }
    isQuitting = true;
    cleanupBeforeExit();
    if (process.platform !== 'darwin') {
      setImmediate(() => app.quit());
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupSystemTray() {
  if (tray) return;
  try {
    const iconPath = getAppIconPath();
    const img = iconPath
      ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
      : nativeImage.createEmpty();
    tray = new Tray(img);
    tray.setToolTip('OpenGravity');

    const restoreWindow = () => {
      if (!mainWindow) createMainWindow();
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    };

    const menu = Menu.buildFromTemplate([
      { label: 'Show OpenGravity', click: restoreWindow },
      {
        label: 'New Chat',
        click: () => {
          restoreWindow();
          mainWindow?.webContents.send('tray:action', 'new-chat');
        },
      },
      { label: 'Quick Launcher', click: () => toggleSpotlight() },
      {
        label: 'Check for Updates...',
        click: () => {
          updater?.checkForUpdates();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit OpenGravity',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(menu);
    tray.on('click', restoreWindow);
  } catch (err) {
    console.warn('Could not initialize system tray:', err);
  }
}

async function dispatchBrowserCommand(cmd: {
  action: 'navigate' | 'read_page' | 'click' | 'type';
  url?: string;
  selector?: string;
  text?: string;
}): Promise<{ ok: boolean; output: string; imageDataUrl?: string }> {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { ok: false, output: 'Main window is closed.' };
  }
  const requestId = `bcmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingBrowserCmds.delete(requestId);
      resolve({ ok: false, output: 'Browser Pane command timed out after 15s.' });
    }, 15000);
    pendingBrowserCmds.set(requestId, { resolve, timer });
    mainWindow!.webContents.send('browser:agent-command', { requestId, ...cmd });
  });
}

function setupMacMenu() {
  if (process.platform !== 'darwin') return;
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        {
          label: 'Check for Updates...',
          click: () => {
            updater?.checkForUpdates();
          },
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createSpotlightWindow() {
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.workAreaSize;
  const winW = 700;
  const winH = 440;

  spotlightWindow = new BrowserWindow({
    width: winW,
    height: winH,
    x: Math.round((width - winW) / 2),
    y: Math.round(height * 0.18),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    show: false,
    icon: getAppIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadAppWindow(spotlightWindow, 'spotlight');

  spotlightWindow.on('blur', () => {
    if (spotlightWindow?.isVisible()) {
      spotlightWindow.hide();
    }
  });

  spotlightWindow.on('closed', () => {
    spotlightWindow = null;
  });
}

function toggleSpotlight() {
  if (!spotlightWindow) {
    createSpotlightWindow();
  }
  if (!spotlightWindow) return;
  if (spotlightWindow.isVisible()) {
    spotlightWindow.hide();
  } else {
    spotlightWindow.show();
    spotlightWindow.focus();
  }
}

function registerIpcHandlers() {
  // Window Controls
  ipcMain.handle('window:control', (_, action: 'minimize' | 'maximize' | 'close') => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else if (action === 'close') mainWindow.close();
  });

  ipcMain.handle('window:toggle-spotlight', () => {
    toggleSpotlight();
  });

  ipcMain.handle('window:open-main-with-prompt', (_, data) => {
    if (spotlightWindow?.isVisible()) spotlightWindow.hide();
    if (!mainWindow) createMainWindow();
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('spotlight:transfer-prompt', data);
    }
  });

  // State Management
  ipcMain.handle('state:get-all', () => storage.getAllState());
  ipcMain.handle('state:save-conversations', (_, conversations) => {
    storage.saveConversations(conversations);
    return true;
  });
  ipcMain.handle('state:save-projects', (_, projects) => {
    storage.saveProjects(projects);
    return true;
  });
  ipcMain.handle('state:update-settings', (_, settings) => {
    const updated = storage.updateSettings(settings);
    registerGlobalShortcut(updated.spotlightShortcut || 'Alt+Space');
    return updated;
  });
  ipcMain.handle('state:migration-info', () => storage.getMigrationInfo());
  ipcMain.handle('state:rollback-migration', () => storage.rollbackToLegacyJson());

  // OpenCode Go Bridge & Providers Hub
  ipcMain.handle('opencode:health', () => bridge.checkOpencodeHealth());
  ipcMain.handle('opencode:list-models', () => bridge.listModels());
  ipcMain.handle('provider:opencode-status', (_, includeModels = false) =>
    bridge.getOpencodeDetailedStatus(Boolean(includeModels))
  );
  ipcMain.handle('provider:opencode-install', () => bridge.installOpencodeCli());
  ipcMain.handle('provider:opencode-login', () => bridge.launchOpencodeOAuth('login'));
  ipcMain.handle('provider:opencode-logout', () => bridge.launchOpencodeOAuth('logout'));
  ipcMain.handle('provider:fetch-models', (_, provider) =>
    bridge.testAndFetchProviderModels(provider)
  );
  ipcMain.handle('chat:send', (_, payload) => {
    bridge.streamChat(payload, (event) => {
      mainWindow?.webContents.send('chat:stream-event', event);
      spotlightWindow?.webContents.send('chat:stream-event', event);
    });
    return { started: true };
  });
  ipcMain.handle('chat:cancel', (_, conversationId: string) => {
    bridge.cancelStream(conversationId);
    return true;
  });
  ipcMain.handle('chat:generate-title', (_, { firstUserMsg, firstAssistantMsg, model }) =>
    bridge.generateChatTitle(firstUserMsg, firstAssistantMsg, model)
  );

  // Harness
  ipcMain.handle('harness:resolve-permission', (_, { toolCallId, decision }) => {
    harness.resolvePermission(toolCallId, decision);
    return true;
  });
  ipcMain.handle('harness:run-tool', (_, { toolName, args, workspaceRoot }) =>
    harness.executeTool(toolName, args, workspaceRoot)
  );
  ipcMain.handle('harness:capture-screen', () => harness.captureScreenDataUrl());

  // File Dialogs
  ipcMain.handle('fs:pick-directory', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return res.canceled ? null : res.filePaths[0];
  });

  ipcMain.handle('fs:pick-files', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
    });
    if (res.canceled) return [];
    const parsed: any[] = [];
    for (const fp of res.filePaths) {
      const att = await parseFileFromPath(fp);
      if (att) parsed.push(att);
    }
    return parsed;
  });

  ipcMain.handle(
    'fs:parse-dropped-files',
    async (
      _,
      files: Array<{ name: string; path?: string; mimeType?: string; base64?: string }>
    ) => {
      const results: any[] = [];
      for (const f of files || []) {
        if (f.path && fs.existsSync(f.path)) {
          const att = await parseFileFromPath(f.path);
          if (att) results.push(att);
        } else if (f.base64) {
          const buf = Buffer.from(f.base64, 'base64');
          results.push(await parseFileFromBuffer(f.name || 'file', buf, f.mimeType));
        }
      }
      return results;
    }
  );

  ipcMain.handle('fs:list-workspace-files', (_, workspacePath?: string) =>
    listWorkspaceFiles(workspacePath || process.cwd())
  );

  ipcMain.handle('fs:read-file-attachment', async (_, filePath: string) => {
    const cleanPath = String(filePath || '');
    if (!cleanPath || !fs.existsSync(cleanPath)) return null;
    return parseFileFromPath(cleanPath);
  });

  ipcMain.handle('chat:compact', (_, { transcript, model }) =>
    bridge.compactConversation(transcript, model)
  );

  ipcMain.handle(
    'chat:export-pdf',
    async (_, { title, htmlBody, defaultName }: { title: string; htmlBody: string; defaultName: string }) => {
      const res = await dialog.showSaveDialog({
        defaultPath: defaultName || 'opengravity-chat.pdf',
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
      });
      if (res.canceled || !res.filePath) return null;

      const win = new BrowserWindow({
        show: false,
        webPreferences: {
          sandbox: true,
        },
      });

      try {
        const docHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${String(title || 'OpenGravity Conversation').replace(/</g, '&lt;')}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; color: #18181b; padding: 28px 34px; line-height: 1.6; font-size: 13px; }
  h1 { font-size: 22px; margin-bottom: 4px; color: #111827; }
  .meta { color: #6b7280; font-size: 11px; margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px solid #e5e7eb; }
  .msg { margin-bottom: 18px; page-break-inside: avoid; }
  .role { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #b45309; margin-bottom: 4px; }
  .role.user { color: #374151; }
  .bubble { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 14px; }
  pre { background: #18181b; color: #f4f4f5; padding: 10px 12px; border-radius: 8px; overflow-x: auto; font-size: 11px; white-space: pre-wrap; word-break: break-word; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; }
  table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 11.5px; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
  th { background: #f3f4f6; }
  blockquote { border-left: 3px solid #7C5CFF; margin: 8px 0; padding-left: 10px; color: #4b5563; }
</style>
</head>
<body>${htmlBody}</body>
</html>`;
        await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(docHtml)}`);
        const pdfBuf = await win.webContents.printToPDF({
          printBackground: true,
          pageSize: 'A4',
          margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
        });
        fs.writeFileSync(res.filePath, pdfBuf);
        return res.filePath;
      } finally {
        win.destroy();
      }
    }
  );

  ipcMain.handle('cowork:run-subagent', (_, { role, task, workspacePath, model }) =>
    bridge.runSubagentTask(role, task, workspacePath, model)
  );

  ipcMain.handle('fs:save-artifact', async (_, { defaultName, content }) => {
    const res = await dialog.showSaveDialog({ defaultPath: defaultName });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, content, 'utf-8');
    return res.filePath;
  });

  // MCP Host & 1MCP Hub
  ipcMain.handle('mcp:list-servers', () => mcpHost.listServers());
  ipcMain.handle('mcp:reload', () => mcpHost.loadConfigs());
  ipcMain.handle('mcp:connect', (_, name: string) => mcpHost.connectServer(name));
  ipcMain.handle('mcp:disconnect', (_, name: string) => mcpHost.disconnectServer(name));
  ipcMain.handle('mcp:call-tool', (_, { serverName, toolName, args }) =>
    mcpHost.callTool(serverName, toolName, args)
  );
  ipcMain.handle('mcp:add-server', (_, payload) => mcpHost.addServerToOpenCode(payload));
  ipcMain.handle('mcp:toggle-disabled', (_, { name, disabled }) =>
    mcpHost.toggleServerDisabled(name, disabled)
  );
  ipcMain.handle('mcp:list-hub', () => mcpHost.listHubServers());
  ipcMain.handle('mcp:add-hub-server', (_, payload) => mcpHost.addHubServer(payload));
  ipcMain.handle('mcp:toggle-hub-server', (_, { name, disabled }) =>
    mcpHost.toggleHubServer(name, disabled)
  );
  ipcMain.handle('mcp:search-registry', (_, query: string) => mcpHost.searchRegistry(query));
  ipcMain.handle('mcp:install-bundle', async (_, providedPath?: string) => {
    let targetPath = providedPath;
    if (!targetPath) {
      const res = await dialog.showOpenDialog({
        title: 'Install .mcpb / .dxt MCP Extension Bundle',
        properties: ['openFile'],
        filters: [{ name: 'MCP Extensions', extensions: ['mcpb', 'dxt', 'zip', 'json'] }],
      });
      if (res.canceled || !res.filePaths[0]) {
        return { canceled: true, hubState: mcpHost.listHubServers() };
      }
      targetPath = res.filePaths[0];
    }
    return mcpHost.installMcpbBundle(targetPath);
  });

  // Memory Service
  ipcMain.handle('memory:list', (_, projectId?: string) => memoryService.list(projectId));
  ipcMain.handle('memory:add', (_, payload) => memoryService.add(payload));
  ipcMain.handle('memory:update', (_, { id, text }) => memoryService.update(id, text));
  ipcMain.handle('memory:delete', (_, id: string) => memoryService.delete(id));
  ipcMain.handle('memory:toggle', (_, { id, disabled }) => memoryService.toggle(id, disabled));
  ipcMain.handle('memory:extract', (_, { transcript, model }) =>
    bridge.extractMemories(transcript, model)
  );

  // Skills Registry (synced with ~/.config/opencode/skills & global agent skill roots)
  const getKnownWorkspacePaths = (): string[] => {
    try {
      const projects = storage?.getAllState()?.projects || [];
      return Array.from(
        new Set(
          projects
            .map((p: any) => String(p?.workspacePath || '').trim())
            .filter(Boolean)
        )
      );
    } catch {
      return [];
    }
  };

  ipcMain.handle('skills:list', () =>
    skillRegistry.listSkills(storage.getSettings()?.disabledSkills || [], getKnownWorkspacePaths())
  );
  ipcMain.handle('skills:templates', () => skillRegistry.getStarterTemplates());
  ipcMain.handle('skills:toggle', (_, { name, enabled }) => {
    const current: string[] = storage.getSettings()?.disabledSkills || [];
    const next = enabled
      ? current.filter((n) => n !== name)
      : Array.from(new Set([...current, name]));
    storage.updateSettings({ disabledSkills: next });
    skillRegistry.syncWithOpencodeCli(next);
    return skillRegistry.listSkills(next, getKnownWorkspacePaths());
  });
  ipcMain.handle('skills:save', (_, payload) => {
    const disabled = storage.getSettings()?.disabledSkills || [];
    skillRegistry.saveSkill(payload, disabled);
    return skillRegistry.listSkills(disabled, getKnownWorkspacePaths());
  });
  ipcMain.handle('skills:delete', (_, name: string) => {
    skillRegistry.deleteSkill(name, getKnownWorkspacePaths());
    return skillRegistry.listSkills(storage.getSettings()?.disabledSkills || [], getKnownWorkspacePaths());
  });
  ipcMain.handle('skills:load', (_, name: string) =>
    skillRegistry.loadSkill(name, storage.getSettings()?.disabledSkills || [], getKnownWorkspacePaths())
  );
  ipcMain.handle('skills:generate', (_, { description, model }) =>
    bridge.generateSkillFromDescription(description, model)
  );

  // Scheduled Tasks
  ipcMain.handle('scheduler:list', () => scheduler.listTasks());
  ipcMain.handle('scheduler:save', (_, payload) => scheduler.saveTask(payload));
  ipcMain.handle('scheduler:delete', (_, id: string) => scheduler.deleteTask(id));
  ipcMain.handle('scheduler:toggle', (_, { id, enabled }) => scheduler.toggleTask(id, enabled));
  ipcMain.handle('scheduler:run-now', (_, id: string) => scheduler.runTaskNow(id));

  // Usage & Token Telemetry
  ipcMain.handle('usage:summary', () => storage.getUsageSummary());
  ipcMain.handle('usage:clear', () => storage.clearUsageLogs());

  // Styles CRUD
  ipcMain.handle('styles:list', () => storage.listStyles());
  ipcMain.handle('styles:save', (_, payload) => storage.saveStyle(payload));
  ipcMain.handle('styles:delete', (_, id: string) => storage.deleteStyle(id));
  ipcMain.handle('styles:generate-from-sample', (_, { sample, model }) =>
    bridge.generateStyleFromSample(sample, model)
  );

  // App Info & In-App Updater
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    isPackaged: app.isPackaged,
  }));
  ipcMain.handle('updater:get-status', () => updater.getStatus());
  ipcMain.handle('updater:check', () => updater.checkForUpdates());
  ipcMain.handle('updater:download', () => updater.downloadUpdate());
  ipcMain.handle('updater:install', () => updater.installAndRestart());

  // Wave 3: Code Execution Sandbox
  ipcMain.handle('sandbox:run', (_, payload) => runSandboxCode(payload));

  // Wave 3: Whisper-compatible HTTP STT
  ipcMain.handle(
    'voice:transcribe',
    async (
      _,
      { audioBase64, mimeType, language }: { audioBase64: string; mimeType?: string; language?: string }
    ) => {
      try {
        const settings = storage.getSettings();
        const sttUrl =
          settings?.voiceSttUrl?.trim() || 'https://api.openai.com/v1/audio/transcriptions';
        const apiKey =
          settings?.voiceSttApiKey?.trim() || settings?.providers?.openai?.apiKey?.trim() || '';
        const model = settings?.voiceSttModel?.trim() || 'whisper-1';

        if (!apiKey && sttUrl.includes('openai.com')) {
          return {
            text: '',
            error: 'Set OpenAI API key or custom Whisper STT URL/key in Settings > Capabilities.',
          };
        }

        const buf = Buffer.from(audioBase64 || '', 'base64');
        const ext = (mimeType || '').includes('mp4') ? 'm4a' : 'webm';
        const form = new FormData();
        form.append('file', new Blob([buf], { type: mimeType || 'audio/webm' }), `speech.${ext}`);
        form.append('model', model);
        if (language) {
          form.append('language', language.split('-')[0]);
        }

        const headers: Record<string, string> = {};
        if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

        const res = await fetch(sttUrl, {
          method: 'POST',
          headers,
          body: form,
          signal: AbortSignal.timeout(30000),
        });
        if (!res.ok) {
          const errTxt = await res.text();
          return { text: '', error: `STT Error (${res.status}): ${errTxt.slice(0, 200)}` };
        }
        const json: any = await res.json();
        return { text: String(json?.text || '').trim() };
      } catch (err: any) {
        return { text: '', error: err?.message || String(err) };
      }
    }
  );

  // Wave 3: Artifact KV Storage, In-Artifact AI, Standalone Export & Gist Publish
  ipcMain.handle('artifact:storage-get', (_, { artifactId, key }) =>
    storage.artifactStorageGet(artifactId, key)
  );
  ipcMain.handle('artifact:storage-set', (_, { artifactId, key, value }) =>
    storage.artifactStorageSet(artifactId, key, value)
  );
  ipcMain.handle('artifact:storage-delete', (_, { artifactId, key }) =>
    storage.artifactStorageDelete(artifactId, key)
  );
  ipcMain.handle('artifact:storage-list', (_, { artifactId, prefix }) =>
    storage.artifactStorageList(artifactId, prefix)
  );
  ipcMain.handle('artifact:ai-complete', (_, { prompt, model }) =>
    bridge.runUtilityPrompt(prompt, model)
  );
  ipcMain.handle('artifact:export-standalone', async (_, { defaultName, html }) => {
    const res = await dialog.showSaveDialog({
      defaultPath: defaultName || 'artifact-app.html',
      filters: [{ name: 'HTML App', extensions: ['html'] }],
    });
    if (res.canceled || !res.filePath) return null;
    const inlinedHtml = String(html || '').replace(/opengravity-asset:\/\/[^\s"'<>)]+/gi, (match) => {
      const resolved = resolveOpenGravityAssetPath(match);
      if (!resolved) return match;
      try {
        const b64 = fs.readFileSync(resolved.filePath).toString('base64');
        return `data:${resolved.mimeType};base64,${b64}`;
      } catch {
        return match;
      }
    });
    fs.writeFileSync(res.filePath, inlinedHtml, 'utf-8');
    return res.filePath;
  });
  ipcMain.handle(
    'artifact:publish-gist',
    async (
      _,
      { filename, content, description, isPublic }: { filename: string; content: string; description?: string; isPublic?: boolean }
    ) => {
      const token = storage.getSettings()?.githubGistToken?.trim();
      if (!token) {
        return { error: 'GitHub Personal Access Token (gist scope) not set in Settings > Capabilities.' };
      }
      try {
        const res = await fetch('https://api.github.com/gists', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'OpenGravity',
          },
          body: JSON.stringify({
            description: description || 'Published from OpenGravity',
            public: Boolean(isPublic),
            files: {
              [filename || 'artifact.html']: { content: String(content || '') },
            },
          }),
          signal: AbortSignal.timeout(15000),
        });
        const json: any = await res.json();
        if (!res.ok) {
          return { error: json?.message || `GitHub API returned ${res.status}` };
        }
        return { url: json.html_url, id: json.id };
      } catch (err: any) {
        return { error: err?.message || String(err) };
      }
    }
  );

  // Wave 3: Notifications, External Links, & Embedded Browser Agent Result
  ipcMain.handle('notify:desktop', (_, { title, body }) => {
    try {
      if (Notification.isSupported()) {
        const n = new Notification({ title: String(title || 'OpenGravity'), body: String(body || '') });
        n.on('click', () => {
          if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
          }
        });
        n.show();
        return true;
      }
    } catch {}
    return false;
  });
  ipcMain.handle('shell:open-external', async (_, url: string) => {
    try {
      const parsed = new URL(String(url || ''));
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        await shell.openExternal(parsed.toString());
        return true;
      }
    } catch {}
    return false;
  });
  ipcMain.handle('browser:agent-result', (_, result: { requestId: string; ok: boolean; output: string; imageDataUrl?: string }) => {
    const entry = pendingBrowserCmds.get(result.requestId);
    if (entry) {
      pendingBrowserCmds.delete(result.requestId);
      clearTimeout(entry.timer);
      entry.resolve({ ok: result.ok, output: result.output, imageDataUrl: result.imageDataUrl });
    }
    return true;
  });
}

function registerGlobalShortcut(shortcut: string) {
  globalShortcut.unregisterAll();
  try {
    globalShortcut.register(shortcut, () => toggleSpotlight());
  } catch (err) {
    console.warn(`Could not register shortcut ${shortcut}:`, err);
  }
  try {
    globalShortcut.register('CommandOrControl+Shift+Space', () => toggleSpotlight());
  } catch {}
}

app.whenReady().then(async () => {
  fixPlatformPath();
  storage = new StorageManager();
  protocol.handle('opengravity-asset', async (request) => {
    const resolved = resolveOpenGravityAssetPath(request.url);
    if (!resolved) {
      return new Response('Asset not found', { status: 404 });
    }
    const buf = fs.readFileSync(resolved.filePath);
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': resolved.mimeType,
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'public, max-age=31536000',
      },
    });
  });
  harness = new HarnessEngine();
  mcpHost = new McpHost();
  mcpHost.loadConfigs();
  memoryService = new MemoryService(storage.getDatabase());
  skillRegistry = new SkillRegistry();
  skillRegistry.syncWithOpencodeCli(storage.getSettings()?.disabledSkills || []);
  webTools = new WebTools();
  promptComposer = new PromptComposer();
  bridge = new OpenCodeBridge(
    storage,
    harness,
    mcpHost,
    memoryService,
    skillRegistry,
    webTools,
    promptComposer,
    dispatchBrowserCommand
  );
  updater = new UpdaterService(
    () => [mainWindow, spotlightWindow],
    () => {
      isQuitting = true;
    }
  );
  scheduler = new SchedulerService(storage, bridge, () => [mainWindow, spotlightWindow]);

  setupMacMenu();
  registerIpcHandlers();

  if (isSmokeTest) {
    const health = await bridge.checkOpencodeHealth();
    const models = await bridge.listModels();
    const servers = mcpHost.listServers();
    const styles = storage.listStyles();
    const projectWorkspaces = Array.from(
      new Set(
        (storage.getAllState().projects || [])
          .map((p: any) => String(p?.workspacePath || '').trim())
          .filter(Boolean)
      )
    );
    const skills = skillRegistry.listSkills(storage.getSettings()?.disabledSkills || [], projectWorkspaces);
    const scheduledTasks = scheduler.listTasks();
    const usageSummary = storage.getUsageSummary();
    console.log(
      JSON.stringify(
        {
          smokeTest: 'OK',
          opencodeHealth: health,
          modelCount: models.length,
          sampleModels: models.slice(0, 5).map((m: any) => m.id),
          mcpServers: servers.map((s) => ({ name: s.name, source: s.source })),
          stylesCount: styles.length,
          skillsCount: skills.length,
          scheduledTasksCount: scheduledTasks.length,
          usageTotalTurns: usageSummary.totalTurns,
          sandboxReady: true,
          migrationInfo: storage.getMigrationInfo(),
        },
        null,
        2
      )
    );
    storage.close();
    app.exit(0);
    return;
  }

  createMainWindow();
  createSpotlightWindow();
  setupSystemTray();
  scheduler.start();

  const settings = storage.getSettings();
  registerGlobalShortcut(settings.spotlightShortcut || 'Alt+Space');

  if (settings.autoCheckUpdates !== false) {
    setTimeout(() => {
      updater.checkForUpdates().catch(() => {});
    }, 6000);
    updateCheckInterval = setInterval(() => {
      if (storage.getSettings()?.autoCheckUpdates !== false) {
        updater.checkForUpdates().catch(() => {});
      }
    }, 4 * 60 * 60 * 1000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

function cleanupBeforeExit() {
  if (shutdownCleaned) return;
  shutdownCleaned = true;
  isQuitting = true;

  if (updateCheckInterval) {
    clearInterval(updateCheckInterval);
    updateCheckInterval = null;
  }

  for (const [, pending] of pendingBrowserCmds) {
    clearTimeout(pending.timer);
  }
  pendingBrowserCmds.clear();

  try {
    globalShortcut.unregisterAll();
  } catch {}
  try {
    scheduler?.stop();
  } catch {}
  try {
    bridge?.shutdownAll();
  } catch {}
  try {
    harness?.killAllActiveCommands();
  } catch {}
  try {
    mcpHost?.disconnectAll();
  } catch {}

  if (spotlightWindow && !spotlightWindow.isDestroyed()) {
    try {
      spotlightWindow.destroy();
    } catch {}
    spotlightWindow = null;
  }
  if (tray) {
    try {
      tray.destroy();
    } catch {}
    tray = null;
  }
}

app.on('before-quit', () => {
  isQuitting = true;
  cleanupBeforeExit();
});

app.on('will-quit', () => {
  cleanupBeforeExit();
  try {
    storage?.close();
  } catch {}
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
