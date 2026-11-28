import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('openGravity', {
  // Window & Shell Controls
  windowControl: (action: 'minimize' | 'maximize' | 'close') =>
    ipcRenderer.invoke('window:control', action),
  toggleSpotlight: () => ipcRenderer.invoke('window:toggle-spotlight'),
  openMainWithPrompt: (prompt: string, attachmentDataUrl?: string) =>
    ipcRenderer.invoke('window:open-main-with-prompt', { prompt, attachmentDataUrl }),

  // Persistent State & SQLite Migration
  getInitialState: () => ipcRenderer.invoke('state:get-all'),
  saveConversations: (conversations: any[]) =>
    ipcRenderer.invoke('state:save-conversations', conversations),
  saveProjects: (projects: any[]) => ipcRenderer.invoke('state:save-projects', projects),
  updateSettings: (settings: any) => ipcRenderer.invoke('state:update-settings', settings),
  stateMigrationInfo: () => ipcRenderer.invoke('state:migration-info'),
  stateRollbackMigration: () => ipcRenderer.invoke('state:rollback-migration'),

  // OpenCode Go Bridge & Chat Streaming
  checkOpencodeHealth: () => ipcRenderer.invoke('opencode:health'),
  listModels: () => ipcRenderer.invoke('opencode:list-models'),
  sendMessage: (payload: any) => ipcRenderer.invoke('chat:send', payload),
  cancelChat: (conversationId: string) => ipcRenderer.invoke('chat:cancel', conversationId),
  chatGenerateTitle: (payload: {
    firstUserMsg: string;
    firstAssistantMsg: string;
    model?: string;
  }) => ipcRenderer.invoke('chat:generate-title', payload),
  onStreamEvent: (callback: (event: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on('chat:stream-event', listener);
    return () => ipcRenderer.removeListener('chat:stream-event', listener);
  },

  // Main Window Receiving Prompt from Spotlight
  onSpotlightTransfer: (callback: (data: { prompt: string; attachmentDataUrl?: string }) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on('spotlight:transfer-prompt', listener);
    return () => ipcRenderer.removeListener('spotlight:transfer-prompt', listener);
  },

  // Agentic Harness & Permissions
  resolvePermission: (payload: { toolCallId: string; decision: 'approve' | 'always-allow' | 'deny' }) =>
    ipcRenderer.invoke('harness:resolve-permission', payload),
  runHarnessTool: (toolName: string, args: Record<string, any>, workspaceRoot: string) =>
    ipcRenderer.invoke('harness:run-tool', { toolName, args, workspaceRoot }),
  captureScreenshot: () => ipcRenderer.invoke('harness:capture-screen'),

  // Dialogs & File System
  pickDirectory: () => ipcRenderer.invoke('fs:pick-directory'),
  pickFiles: () => ipcRenderer.invoke('fs:pick-files'),
  saveArtifactToFile: (defaultName: string, content: string) =>
    ipcRenderer.invoke('fs:save-artifact', { defaultName, content }),

  // MCP Host & 1MCP Hub
  mcpListServers: () => ipcRenderer.invoke('mcp:list-servers'),
  mcpReload: () => ipcRenderer.invoke('mcp:reload'),
  mcpConnect: (name: string) => ipcRenderer.invoke('mcp:connect', name),
  mcpDisconnect: (name: string) => ipcRenderer.invoke('mcp:disconnect', name),
  mcpCallTool: (serverName: string, toolName: string, args: Record<string, any>) =>
    ipcRenderer.invoke('mcp:call-tool', { serverName, toolName, args }),
  mcpAddServer: (payload: any) => ipcRenderer.invoke('mcp:add-server', payload),
  mcpToggleDisabled: (name: string, disabled: boolean) =>
    ipcRenderer.invoke('mcp:toggle-disabled', { name, disabled }),
  mcpListHub: () => ipcRenderer.invoke('mcp:list-hub'),
  mcpAddHubServer: (payload: any) => ipcRenderer.invoke('mcp:add-hub-server', payload),
  mcpToggleHubServer: (name: string, disabled: boolean) =>
    ipcRenderer.invoke('mcp:toggle-hub-server', { name, disabled }),

  // Memory
  memoryList: (projectId?: string) => ipcRenderer.invoke('memory:list', projectId),
  memoryAdd: (payload: any) => ipcRenderer.invoke('memory:add', payload),
  memoryUpdate: (id: string, text: string) => ipcRenderer.invoke('memory:update', { id, text }),
  memoryDelete: (id: string) => ipcRenderer.invoke('memory:delete', id),
  memoryToggle: (id: string, disabled: boolean) =>
    ipcRenderer.invoke('memory:toggle', { id, disabled }),
  memoryExtract: (payload: any) => ipcRenderer.invoke('memory:extract', payload),

  // Skills
  skillsList: () => ipcRenderer.invoke('skills:list'),
  skillsToggle: (name: string, enabled: boolean) =>
    ipcRenderer.invoke('skills:toggle', { name, enabled }),
  skillsSave: (payload: any) => ipcRenderer.invoke('skills:save', payload),
  skillsDelete: (name: string) => ipcRenderer.invoke('skills:delete', name),
  skillsLoad: (name: string) => ipcRenderer.invoke('skills:load', name),
  skillsGenerate: (payload: any) => ipcRenderer.invoke('skills:generate', payload),

  // Styles
  stylesList: () => ipcRenderer.invoke('styles:list'),
  stylesSave: (payload: any) => ipcRenderer.invoke('styles:save', payload),
  stylesDelete: (id: string) => ipcRenderer.invoke('styles:delete', id),
  stylesGenerateFromSample: (payload: any) =>
    ipcRenderer.invoke('styles:generate-from-sample', payload),

  // App Info & In-App Updater
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  updaterGetStatus: () => ipcRenderer.invoke('updater:get-status'),
  updaterCheck: () => ipcRenderer.invoke('updater:check'),
  updaterDownload: () => ipcRenderer.invoke('updater:download'),
  updaterInstall: () => ipcRenderer.invoke('updater:install'),
  onUpdaterStatus: (callback: (state: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});
