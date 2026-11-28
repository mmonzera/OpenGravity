/// <reference types="vite/client" />

export interface OpenGravityAPI {
  windowControl: (action: 'minimize' | 'maximize' | 'close') => Promise<void>;
  toggleSpotlight: () => Promise<void>;
  openMainWithPrompt: (prompt: string, attachmentDataUrl?: string) => Promise<void>;
  getInitialState: () => Promise<any>;
  saveConversations: (conversations: any[]) => Promise<boolean>;
  saveProjects: (projects: any[]) => Promise<boolean>;
  updateSettings: (settings: any) => Promise<any>;
  stateMigrationInfo: () => Promise<{ dbPath: string; hasBackup: boolean; migratedV1: boolean }>;
  stateRollbackMigration: () => Promise<any>;
  checkOpencodeHealth: () => Promise<{ available: boolean; version: string; binaryPath: string }>;
  listModels: () => Promise<any[]>;
  providerOpencodeStatus: (includeModels?: boolean) => Promise<any>;
  providerOpencodeInstall: () => Promise<{ ok: boolean; output: string; status: any }>;
  providerOpencodeLogin: () => Promise<{ ok: boolean; message?: string }>;
  providerOpencodeLogout: () => Promise<{ ok: boolean; message?: string }>;
  providerFetchModels: (provider: any) => Promise<{ ok: boolean; message: string; models: any[] }>;
  sendMessage: (payload: any) => Promise<{ started: boolean }>;
  cancelChat: (conversationId: string) => Promise<boolean>;
  chatGenerateTitle: (payload: {
    firstUserMsg: string;
    firstAssistantMsg: string;
    model?: string;
  }) => Promise<string>;
  onStreamEvent: (callback: (event: any) => void) => () => void;
  onSpotlightTransfer: (
    callback: (data: { prompt: string; attachmentDataUrl?: string }) => void
  ) => () => void;
  resolvePermission: (payload: {
    toolCallId: string;
    decision: 'approve' | 'always-allow' | 'deny';
  }) => Promise<boolean>;
  runHarnessTool: (toolName: string, args: Record<string, any>, workspaceRoot: string) => Promise<any>;
  captureScreenshot: () => Promise<string | null>;
  pickDirectory: () => Promise<string | null>;
  pickFiles: () => Promise<any[]>;
  getFilePath: (file: File) => string;
  parseDroppedFiles: (
    files: Array<{ name: string; path?: string; mimeType?: string; base64?: string }>
  ) => Promise<any[]>;
  listWorkspaceFiles: (workspacePath?: string) => Promise<Array<{ relativePath: string; fullPath: string; size: number }>>;
  readFileAttachment: (filePath: string) => Promise<any | null>;
  saveArtifactToFile: (defaultName: string, content: string) => Promise<string | null>;
  chatCompact: (payload: { transcript: string; model?: string }) => Promise<string>;
  chatExportPdf: (payload: { title: string; htmlBody: string; defaultName: string }) => Promise<string | null>;
  runSubagent: (payload: { role: string; task: string; workspacePath?: string; model?: string }) => Promise<string>;
  mcpListServers: () => Promise<any[]>;
  mcpReload: () => Promise<any[]>;
  mcpConnect: (name: string) => Promise<any>;
  mcpDisconnect: (name: string) => Promise<any>;
  mcpCallTool: (serverName: string, toolName: string, args: Record<string, any>) => Promise<string>;
  mcpAddServer: (payload: any) => Promise<any[]>;
  mcpToggleDisabled: (name: string, disabled: boolean) => Promise<any[]>;
  mcpListHub: () => Promise<any>;
  mcpAddHubServer: (payload: any) => Promise<any>;
  mcpToggleHubServer: (name: string, disabled: boolean) => Promise<any>;
  mcpSearchRegistry: (query: string) => Promise<any[]>;
  mcpInstallBundle: (bundlePath?: string) => Promise<{ installedName?: string; hubState: any; canceled?: boolean }>;
  memoryList: (projectId?: string) => Promise<any[]>;
  memoryAdd: (payload: {
    text: string;
    scope: 'global' | 'project';
    projectId?: string;
    source?: 'auto' | 'manual';
    convId?: string;
  }) => Promise<any>;
  memoryUpdate: (id: string, text: string) => Promise<any>;
  memoryDelete: (id: string) => Promise<boolean>;
  memoryToggle: (id: string, disabled: boolean) => Promise<any>;
  memoryExtract: (payload: {
    transcript: string;
    projectId?: string;
    convId?: string;
    model?: string;
  }) => Promise<{ add: Array<{ text: string; scope: 'global' | 'project' }>; update: Array<{ id: string; text: string }>; delete: string[] }>;
  skillsList: () => Promise<any[]>;
  skillsTemplates: () => Promise<Array<{ name: string; description: string; instructions: string }>>;
  skillsToggle: (name: string, enabled: boolean) => Promise<any[]>;
  skillsSave: (payload: { name: string; description: string; instructions: string }) => Promise<any[]>;
  skillsDelete: (name: string) => Promise<any[]>;
  skillsLoad: (name: string) => Promise<any>;
  skillsGenerate: (payload: { description: string; model?: string }) => Promise<{
    name: string;
    description: string;
    instructions: string;
  }>;
  stylesList: () => Promise<any[]>;
  stylesSave: (payload: { id?: string; name: string; instructions: string }) => Promise<any[]>;
  stylesDelete: (id: string) => Promise<any[]>;
  stylesGenerateFromSample: (payload: { sample: string; model?: string }) => Promise<string>;
  schedulerList: () => Promise<any[]>;
  schedulerSave: (payload: any) => Promise<any[]>;
  schedulerDelete: (id: string) => Promise<any[]>;
  schedulerToggle: (id: string, enabled: boolean) => Promise<any[]>;
  schedulerRunNow: (id: string) => Promise<{ ok: boolean; conversationId?: string; error?: string }>;
  onSchedulerEvent: (callback: (event: any) => void) => () => void;
  usageSummary: () => Promise<any>;
  usageClear: () => Promise<any>;
  getAppInfo: () => Promise<{ version: string; platform: string; arch: string; isPackaged: boolean }>;
  updaterGetStatus: () => Promise<any>;
  updaterCheck: () => Promise<any>;
  updaterDownload: () => Promise<any>;
  updaterInstall: () => Promise<boolean>;
  onUpdaterStatus: (callback: (state: any) => void) => () => void;
  voiceTranscribe: (payload: { audioBase64: string; mimeType?: string; language?: string }) => Promise<{ text: string; error?: string }>;
  sandboxRun: (payload: { language: 'javascript' | 'python'; code: string; timeoutMs?: number }) => Promise<any>;
  artifactStorageGet: (artifactId: string, key: string) => Promise<string | null>;
  artifactStorageSet: (artifactId: string, key: string, value: string) => Promise<boolean>;
  artifactStorageDelete: (artifactId: string, key: string) => Promise<boolean>;
  artifactStorageList: (artifactId: string, prefix?: string) => Promise<Array<{ key: string; value: string; updatedAt: number }>>;
  artifactAiComplete: (payload: { prompt: string; model?: string }) => Promise<string>;
  artifactPublishGist: (payload: { filename: string; content: string; description?: string; isPublic?: boolean }) => Promise<{ url?: string; id?: string; error?: string }>;
  artifactExportStandalone: (payload: { defaultName: string; html: string }) => Promise<string | null>;
  notifyDesktop: (payload: { title: string; body: string }) => Promise<boolean>;
  openExternalUrl: (url: string) => Promise<boolean>;
  onBrowserAgentCommand: (callback: (cmd: any) => void) => () => void;
  sendBrowserAgentResult: (result: { requestId: string; ok: boolean; output: string; imageDataUrl?: string }) => Promise<boolean>;
  onTrayAction: (callback: (action: string) => void) => () => void;
}

declare global {
  interface Window {
    openGravity: OpenGravityAPI;
  }
  namespace JSX {
    interface IntrinsicElements {
      webview: any;
    }
  }
}
