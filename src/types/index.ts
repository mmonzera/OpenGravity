export type ThemeMode = 'dark' | 'light';

export type AgentMode = 'chat' | 'harness-ask' | 'harness-auto';

export type ProviderId =
  | 'opencode-go'
  | 'anthropic'
  | 'openai'
  | 'gemini'
  | 'openrouter'
  | 'ollama';

export interface ProviderConfig {
  id: ProviderId;
  name: string;
  apiKey: string;
  baseUrl: string;
  enabled: boolean;
}

export interface ModelOption {
  id: string;
  label: string;
  provider: ProviderId;
  description?: string;
  supportsThinking?: boolean;
  supportsVision?: boolean;
  isFree?: boolean;
}

export interface ToolCallItem {
  id: string;
  name: string;
  source: 'harness' | 'mcp' | 'opencode';
  serverName?: string;
  args: Record<string, any>;
  status: 'pending-approval' | 'running' | 'completed' | 'denied' | 'error';
  output?: string;
  diff?: {
    path: string;
    before?: string;
    after?: string;
  };
  startedAt: number;
  finishedAt?: number;
}

export interface ArtifactItem {
  id: string;
  title: string;
  type: 'html' | 'react' | 'svg' | 'mermaid' | 'markdown' | 'code';
  language?: string;
  content: string;
  version: number;
  createdAt: number;
  messageId?: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string; // for images / screenshots
  textContent?: string; // for text/code files
  path?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  toolCalls?: ToolCallItem[];
  artifacts?: ArtifactItem[];
  attachments?: AttachmentItem[];
  model?: string;
  createdAt: number;
  isStreaming?: boolean;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  projectId?: string;
  model: string;
  agentMode: AgentMode;
  starred?: boolean;
  opencodeSessionId?: string;
  messages: ChatMessage[];
  artifacts: ArtifactItem[];
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeDoc {
  id: string;
  name: string;
  path?: string;
  content: string;
  sizeBytes: number;
  addedAt: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  workspacePath: string;
  customInstructions: string;
  knowledgeDocs: KnowledgeDoc[];
  alwaysAllowedTools: string[];
  createdAt: number;
  updatedAt: number;
}

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: Record<string, any>;
  serverName: string;
}

export interface McpServerConfig {
  name: string;
  source: 'opencode' | 'claude' | 'opengravity';
  type: 'stdio' | 'sse';
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  disabled: boolean;
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  error?: string;
  tools: McpToolDefinition[];
}

export interface AppSettings {
  theme: ThemeMode;
  userName: string;
  opencodeBinaryPath: string;
  opencodeServerUrl: string;
  useOpencodeCliPrimary: boolean;
  defaultModel: string;
  defaultAgentMode: AgentMode;
  spotlightShortcut: string;
  autoApproveSafeTools: boolean;
  providers: Record<ProviderId, ProviderConfig>;
}

export interface StreamEvent {
  conversationId: string;
  messageId: string;
  type:
    | 'text-delta'
    | 'thinking-delta'
    | 'tool-call-start'
    | 'tool-call-update'
    | 'permission-request'
    | 'opencode-session'
    | 'done'
    | 'error';
  delta?: string;
  toolCall?: ToolCallItem;
  sessionId?: string;
  error?: string;
}

export interface PermissionDecisionPayload {
  toolCallId: string;
  decision: 'approve' | 'always-allow' | 'deny';
  projectId?: string;
  toolName?: string;
}
