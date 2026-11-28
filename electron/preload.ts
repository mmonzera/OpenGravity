import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('openGravity', {
  // Window & Shell Controls
  windowControl: (action: 'minimize' | 'maximize' | 'close') =>
    ipcRenderer.invoke('window:control', action),
  toggleSpotlight: () => ipcRenderer.invoke('window:toggle-spotlight'),
  openMainWithPrompt: (prompt: string, attachmentDataUrl?: string) =>
    ipcRenderer.invoke('window:open-main-with-prompt', { prompt, attachmentDataUrl }),

  // Persistent State
  getInitialState: () => ipcRenderer.invoke('state:get-all'),
  saveConversations: (conversations: any[]) =>
    ipcRenderer.invoke('state:save-conversations', conversations),
  saveProjects: (projects: any[]) => ipcRenderer.invoke('state:save-projects', projects),
  updateSettings: (settings: any) => ipcRenderer.invoke('state:update-settings', settings),

  // OpenCode Go Bridge & Chat Streaming
  checkOpencodeHealth: () => ipcRenderer.invoke('opencode:health'),
  listModels: () => ipcRenderer.invoke('opencode:list-models'),
  sendMessage: (payload: any) => ipcRenderer.invoke('chat:send', payload),
  cancelChat: (conversationId: string) => ipcRenderer.invoke('chat:cancel', conversationId),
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

  // MCP Host
  mcpListServers: () => ipcRenderer.invoke('mcp:list-servers'),
  mcpReload: () => ipcRenderer.invoke('mcp:reload'),
  mcpConnect: (name: string) => ipcRenderer.invoke('mcp:connect', name),
  mcpDisconnect: (name: string) => ipcRenderer.invoke('mcp:disconnect', name),
  mcpCallTool: (serverName: string, toolName: string, args: Record<string, any>) =>
    ipcRenderer.invoke('mcp:call-tool', { serverName, toolName, args }),
  mcpAddServer: (payload: any) => ipcRenderer.invoke('mcp:add-server', payload),
  mcpToggleDisabled: (name: string, disabled: boolean) =>
    ipcRenderer.invoke('mcp:toggle-disabled', { name, disabled }),
});
