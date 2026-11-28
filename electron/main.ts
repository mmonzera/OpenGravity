import { app, BrowserWindow, globalShortcut, ipcMain, dialog, screen, Menu } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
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

let mainWindow: BrowserWindow | null = null;
let spotlightWindow: BrowserWindow | null = null;

let storage: StorageManager;
let harness: HarnessEngine;
let mcpHost: McpHost;
let memoryService: MemoryService;
let skillRegistry: SkillRegistry;
let webTools: WebTools;
let promptComposer: PromptComposer;
let bridge: OpenCodeBridge;
let updater: UpdaterService;

const isDev = process.env.NODE_ENV === 'development';
const isSmokeTest = process.argv.includes('--smoke-test');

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
    backgroundColor: '#262624',
    icon: getAppIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadAppWindow(mainWindow);

  mainWindow.on('closed', () => {
    mainWindow = null;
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

  // OpenCode Go Bridge
  ipcMain.handle('opencode:health', () => bridge.checkOpencodeHealth());
  ipcMain.handle('opencode:list-models', () => bridge.listModels());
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
    return res.filePaths.map((fp) => {
      const ext = path.extname(fp).toLowerCase();
      const isImg = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext);
      const stat = fs.statSync(fp);
      if (isImg) {
        const b64 = fs.readFileSync(fp).toString('base64');
        const mime = ext === '.jpg' ? 'image/jpeg' : `image/${ext.slice(1)}`;
        return {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: path.basename(fp),
          path: fp,
          size: stat.size,
          mimeType: mime,
          dataUrl: `data:${mime};base64,${b64}`,
        };
      }
      let textContent = '';
      try {
        textContent = fs.readFileSync(fp, 'utf-8').slice(0, 100000);
      } catch {}
      return {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: path.basename(fp),
        path: fp,
        size: stat.size,
        mimeType: 'text/plain',
        textContent,
      };
    });
  });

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

  // Memory Service
  ipcMain.handle('memory:list', (_, projectId?: string) => memoryService.list(projectId));
  ipcMain.handle('memory:add', (_, payload) => memoryService.add(payload));
  ipcMain.handle('memory:update', (_, { id, text }) => memoryService.update(id, text));
  ipcMain.handle('memory:delete', (_, id: string) => memoryService.delete(id));
  ipcMain.handle('memory:toggle', (_, { id, disabled }) => memoryService.toggle(id, disabled));
  ipcMain.handle('memory:extract', (_, { transcript, model }) =>
    bridge.extractMemories(transcript, model)
  );

  // Skills Registry
  ipcMain.handle('skills:list', () =>
    skillRegistry.listSkills(storage.getSettings()?.disabledSkills || [])
  );
  ipcMain.handle('skills:toggle', (_, { name, enabled }) => {
    const current: string[] = storage.getSettings()?.disabledSkills || [];
    const next = enabled
      ? current.filter((n) => n !== name)
      : Array.from(new Set([...current, name]));
    storage.updateSettings({ disabledSkills: next });
    return skillRegistry.listSkills(next);
  });
  ipcMain.handle('skills:save', (_, payload) => {
    skillRegistry.saveSkill(payload);
    return skillRegistry.listSkills(storage.getSettings()?.disabledSkills || []);
  });
  ipcMain.handle('skills:delete', (_, name: string) => {
    skillRegistry.deleteSkill(name);
    return skillRegistry.listSkills(storage.getSettings()?.disabledSkills || []);
  });
  ipcMain.handle('skills:load', (_, name: string) =>
    skillRegistry.loadSkill(name, storage.getSettings()?.disabledSkills || [])
  );
  ipcMain.handle('skills:generate', (_, { description, model }) =>
    bridge.generateSkillFromDescription(description, model)
  );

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
  harness = new HarnessEngine();
  mcpHost = new McpHost();
  mcpHost.loadConfigs();
  memoryService = new MemoryService(storage.getDatabase());
  skillRegistry = new SkillRegistry();
  webTools = new WebTools();
  promptComposer = new PromptComposer();
  bridge = new OpenCodeBridge(
    storage,
    harness,
    mcpHost,
    memoryService,
    skillRegistry,
    webTools,
    promptComposer
  );
  updater = new UpdaterService(() => [mainWindow, spotlightWindow]);

  setupMacMenu();
  registerIpcHandlers();

  if (isSmokeTest) {
    const health = await bridge.checkOpencodeHealth();
    const models = await bridge.listModels();
    const servers = mcpHost.listServers();
    const styles = storage.listStyles();
    const skills = skillRegistry.listSkills(storage.getSettings()?.disabledSkills || []);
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

  const settings = storage.getSettings();
  registerGlobalShortcut(settings.spotlightShortcut || 'Alt+Space');

  if (settings.autoCheckUpdates !== false) {
    setTimeout(() => {
      updater.checkForUpdates().catch(() => {});
    }, 6000);
    setInterval(() => {
      if (storage.getSettings()?.autoCheckUpdates !== false) {
        updater.checkForUpdates().catch(() => {});
      }
    }, 4 * 60 * 60 * 1000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  mcpHost?.disconnectAll();
  storage?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
