/// <reference types="vite/client" />

export interface OpenGravityAPI {
  windowControl: (action: 'minimize' | 'maximize' | 'close') => Promise<void>;
  toggleSpotlight: () => Promise<void>;
  openMainWithPrompt: (prompt: string, attachmentDataUrl?: string) => Promise<void>;
  getInitialState: () => Promise<any>;
  saveConversations: (conversations: any[]) => Promise<boolean>;
  saveProjects: (projects: any[]) => Promise<boolean>;
  updateSettings: (settings: any) => Promise<any>;
  checkOpencodeHealth: () => Promise<{ available: boolean; version: string; binaryPath: string }>;
  listModels: () => Promise<any[]>;
  sendMessage: (payload: any) => Promise<{ started: boolean }>;
  cancelChat: (conversationId: string) => Promise<boolean>;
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
  saveArtifactToFile: (defaultName: string, content: string) => Promise<string | null>;
  mcpListServers: () => Promise<any[]>;
  mcpReload: () => Promise<any[]>;
  mcpConnect: (name: string) => Promise<any>;
  mcpDisconnect: (name: string) => Promise<any>;
  mcpCallTool: (serverName: string, toolName: string, args: Record<string, any>) => Promise<string>;
  mcpAddServer: (payload: any) => Promise<any[]>;
  mcpToggleDisabled: (name: string, disabled: boolean) => Promise<any[]>;
}

declare global {
  interface Window {
    openGravity: OpenGravityAPI;
  }
}
