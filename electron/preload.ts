import { contextBridge, ipcRenderer, webUtils } from 'electron';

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

  // OpenCode Go Bridge & Providers Hub
  checkOpencodeHealth: () => ipcRenderer.invoke('opencode:health'),
  listModels: () => ipcRenderer.invoke('opencode:list-models'),
  providerOpencodeStatus: (includeModels?: boolean) =>
    ipcRenderer.invoke('provider:opencode-status', Boolean(includeModels)),
  providerOpencodeInstall: () => ipcRenderer.invoke('provider:opencode-install'),
  providerOpencodeLogin: () => ipcRenderer.invoke('provider:opencode-login'),
  providerOpencodeLogout: () => ipcRenderer.invoke('provider:opencode-logout'),
  providerFetchModels: (provider: any) => ipcRenderer.invoke('provider:fetch-models', provider),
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
  getFilePath: (file: File) => {
    try {
      return webUtils.getPathForFile(file) || '';
    } catch {
      return '';
    }
  },
  parseDroppedFiles: (
    files: Array<{ name: string; path?: string; mimeType?: string; base64?: string }>
  ) => ipcRenderer.invoke('fs:parse-dropped-files', files),
  listWorkspaceFiles: (workspacePath?: string) =>
    ipcRenderer.invoke('fs:list-workspace-files', workspacePath),
  readFileAttachment: (filePath: string) =>
    ipcRenderer.invoke('fs:read-file-attachment', filePath),
  saveArtifactToFile: (defaultName: string, content: string) =>
    ipcRenderer.invoke('fs:save-artifact', { defaultName, content }),

  // Context Compaction, PDF Export & Cowork Subagent
  chatCompact: (payload: { transcript: string; model?: string }) =>
    ipcRenderer.invoke('chat:compact', payload),
  chatExportPdf: (payload: { title: string; htmlBody: string; defaultName: string }) =>
    ipcRenderer.invoke('chat:export-pdf', payload),
  runSubagent: (payload: { role: string; task: string; workspacePath?: string; model?: string }) =>
    ipcRenderer.invoke('cowork:run-subagent', payload),

  // MCP Host & 1MCP Hub + Marketplace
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
  mcpSearchRegistry: (query: string) => ipcRenderer.invoke('mcp:search-registry', query),
  mcpInstallBundle: (bundlePath?: string) => ipcRenderer.invoke('mcp:install-bundle', bundlePath),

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
  skillsTemplates: () => ipcRenderer.invoke('skills:templates'),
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

  // Scheduled Tasks
  schedulerList: () => ipcRenderer.invoke('scheduler:list'),
  schedulerSave: (payload: any) => ipcRenderer.invoke('scheduler:save', payload),
  schedulerDelete: (id: string) => ipcRenderer.invoke('scheduler:delete', id),
  schedulerToggle: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('scheduler:toggle', { id, enabled }),
  schedulerRunNow: (id: string) => ipcRenderer.invoke('scheduler:run-now', id),
  onSchedulerEvent: (callback: (event: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on('scheduler:event', listener);
    return () => ipcRenderer.removeListener('scheduler:event', listener);
  },

  // Usage Telemetry
  usageSummary: () => ipcRenderer.invoke('usage:summary'),
  usageClear: () => ipcRenderer.invoke('usage:clear'),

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

  // Wave 3: Voice, Code Sandbox, Advanced Artifacts, Browser Bridge, Tray & Notifications
  voiceTranscribe: (payload: { audioBase64: string; mimeType?: string; language?: string }) =>
    ipcRenderer.invoke('voice:transcribe', payload),
  sandboxRun: (payload: { language: 'javascript' | 'python'; code: string; timeoutMs?: number }) =>
    ipcRenderer.invoke('sandbox:run', payload),
  artifactStorageGet: (artifactId: string, key: string) =>
    ipcRenderer.invoke('artifact:storage-get', { artifactId, key }),
  artifactStorageSet: (artifactId: string, key: string, value: string) =>
    ipcRenderer.invoke('artifact:storage-set', { artifactId, key, value }),
  artifactStorageDelete: (artifactId: string, key: string) =>
    ipcRenderer.invoke('artifact:storage-delete', { artifactId, key }),
  artifactStorageList: (artifactId: string, prefix?: string) =>
    ipcRenderer.invoke('artifact:storage-list', { artifactId, prefix }),
  artifactAiComplete: (payload: { prompt: string; model?: string }) =>
    ipcRenderer.invoke('artifact:ai-complete', payload),
  artifactPublishGist: (payload: {
    filename: string;
    content: string;
    description?: string;
    isPublic?: boolean;
  }) => ipcRenderer.invoke('artifact:publish-gist', payload),
  artifactExportStandalone: (payload: { defaultName: string; html: string }) =>
    ipcRenderer.invoke('artifact:export-standalone', payload),
  notifyDesktop: (payload: { title: string; body: string }) =>
    ipcRenderer.invoke('notify:desktop', payload),
  openExternalUrl: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  onBrowserAgentCommand: (callback: (cmd: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on('browser:agent-command', listener);
    return () => ipcRenderer.removeListener('browser:agent-command', listener);
  },
  sendBrowserAgentResult: (result: {
    requestId: string;
    ok: boolean;
    output: string;
    imageDataUrl?: string;
  }) => ipcRenderer.invoke('browser:agent-result', result),
  onTrayAction: (callback: (action: string) => void) => {
    const listener = (_: any, action: string) => callback(action);
    ipcRenderer.on('tray:action', listener);
    return () => ipcRenderer.removeListener('tray:action', listener);
  },
});
