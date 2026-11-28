export type ThemeMode = 'dark' | 'light';

export type AgentMode = 'chat' | 'harness-ask' | 'harness-auto';

export type ThinkingLevel = 'off' | 'low' | 'med' | 'high';

export type WebSearchProvider = 'duckduckgo' | 'searxng' | 'brave' | 'tavily';

export type ProviderId = string;

export type ProviderAuthType = 'cli-oauth' | 'api-key' | 'local' | 'custom-openai';
export type ProviderProtocol = 'opencode-cli' | 'anthropic' | 'gemini-openai' | 'openai-compat';

export interface ProviderModelEntry {
  id: string;
  label: string;
  enabled: boolean;
  supportsThinking?: boolean;
  supportsVision?: boolean;
  supportsImageGen?: boolean;
  isFree?: boolean;
  contextWindow?: number;
}

export interface ProviderConfig {
  id: string;
  templateId?: string;
  name: string;
  authType?: ProviderAuthType;
  protocol?: ProviderProtocol;
  apiKey: string;
  baseUrl: string;
  enabled: boolean;
  connectedAt?: number;
  models?: ProviderModelEntry[];
}

export interface OpencodeCliStatus {
  installed: boolean;
  version: string;
  binaryPath: string;
  authenticated: boolean;
  accounts: string[];
  models?: ProviderModelEntry[];
}

export interface ModelOption {
  id: string;
  label: string;
  provider: ProviderId;
  providerName?: string;
  description?: string;
  supportsThinking?: boolean;
  supportsVision?: boolean;
  supportsImageGen?: boolean;
  isFree?: boolean;
  contextWindow?: number;
}

export interface WebCitation {
  index: number;
  title: string;
  url: string;
  domain: string;
  snippet?: string;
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
  identifier?: string;
  title: string;
  type: 'html' | 'react' | 'svg' | 'mermaid' | 'markdown' | 'code';
  viewport?: 'desktop' | 'tablet' | 'mobile' | 'square' | 'auto';
  sourceFile?: string;
  language?: string;
  content: string;
  version: number;
  createdAt: number;
  messageId?: string;
  isStreaming?: boolean;
  lineCount?: number;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string; // for images / screenshots
  textContent?: string; // for text/code/parsed doc files
  path?: string;
  docMeta?: {
    format: string;
    pages?: number;
    sheets?: number;
    truncated?: boolean;
  };
}

export interface CoworkTaskItem {
  id: string;
  title: string;
  status: 'pending' | 'in_progress' | 'done' | 'blocked';
  notes?: string;
  createdAt: number;
}

export interface SubagentRunItem {
  id: string;
  role: string;
  task: string;
  status: 'running' | 'completed' | 'error';
  output?: string;
  startedAt: number;
  finishedAt?: number;
}

export interface ChatMessage {
  id: string;
  parentId?: string | null;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  thinkingDurationMs?: number;
  toolCalls?: ToolCallItem[];
  artifacts?: ArtifactItem[];
  attachments?: AttachmentItem[];
  citations?: WebCitation[];
  feedback?: 'up' | 'down' | null;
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
  activeLeafId?: string | null;
  styleId?: string;
  thinking?: ThinkingLevel;
  incognito?: boolean;
  webEnabled?: boolean;
  researchMode?: boolean;
  autoTitled?: boolean;
  compactedFromCount?: number;
  tasks?: CoworkTaskItem[];
  subagents?: SubagentRunItem[];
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
  starred?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryItem {
  id: string;
  scope: 'global' | 'project';
  projectId?: string;
  text: string;
  source: 'auto' | 'manual';
  convId?: string;
  createdAt: number;
  disabled: boolean;
}

export interface MemoryCandidateBatch {
  add: Array<{ text: string; scope: 'global' | 'project' }>;
  update: Array<{ id: string; text: string }>;
  delete: string[];
}

export interface SkillItem {
  name: string;
  description: string;
  path: string;
  enabled: boolean;
  source?: 'opengravity' | 'opencode' | 'agents' | 'claude' | 'workspace' | 'synced';
  content?: string;
  files?: string[];
}

export interface StyleItem {
  id: string;
  name: string;
  instructions: string;
  builtin: boolean;
  createdAt?: number;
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

export interface OneMcpHubServer {
  name: string;
  type: 'stdio' | 'http' | 'sse';
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  tags?: string[];
  disabled: boolean;
}

export interface OneMcpPreset {
  id: string;
  name: string;
  description: string;
  command: string;
  args: string[];
  tags: string[];
  envKeys?: Array<{ key: string; label: string; placeholder?: string }>;
}

export interface OneMcpHubState {
  hubConfigPath: string;
  exists: boolean;
  servers: OneMcpHubServer[];
  presets: OneMcpPreset[];
}

export interface AppInfo {
  version: string;
  platform: 'win32' | 'darwin' | 'linux' | string;
  arch: string;
  isPackaged: boolean;
}

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  mode: 'auto-updater' | 'direct-installer' | 'git-source';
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

export type ScheduleFrequency = 'interval' | 'daily' | 'weekly' | 'once';

export interface ScheduledTaskItem {
  id: string;
  name: string;
  prompt: string;
  scheduleType: ScheduleFrequency;
  intervalMinutes?: number;
  timeOfDay?: string; // HH:MM
  dayOfWeek?: number; // 0-6 (Sun=0)
  runAt?: number;
  projectId?: string;
  model?: string;
  enabled: boolean;
  lastRunAt?: number;
  nextRunAt: number;
  lastConvId?: string;
  lastStatus?: 'ok' | 'running' | 'error';
  lastError?: string;
  createdAt: number;
}

export interface McpRegistryEntry {
  id: string;
  name: string;
  title: string;
  description: string;
  version: string;
  websiteUrl?: string;
  installType: 'npm' | 'pypi' | 'remote' | 'preset';
  command?: string;
  args?: string[];
  url?: string;
  envKeys?: Array<{ key: string; label: string; required?: boolean }>;
}

export interface UsageSummary {
  totalTurns: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  byModel: Array<{
    model: string;
    turns: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  }>;
  recentLogs: Array<{
    id: string;
    conversationId: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    durationMs: number;
    createdAt: number;
  }>;
}

export interface AppSettings {
  theme: ThemeMode;
  userName: string;
  opencodeBinaryPath: string;
  opencodeServerUrl: string;
  useOpencodeCliPrimary: boolean;
  defaultModel: string;
  defaultAgentMode: AgentMode;
  defaultStyleId: string;
  defaultThinking: ThinkingLevel;
  spotlightShortcut: string;
  autoApproveSafeTools: boolean;
  autoCheckUpdates: boolean;
  autoCompactContext?: boolean;
  minimizeToTray?: boolean;
  desktopNotifications?: boolean;
  voiceLanguage?: string;
  voiceAutoSpeak?: boolean;
  voiceSttUrl?: string;
  voiceSttApiKey?: string;
  voiceSttModel?: string;
  githubGistToken?: string;
  memoryEnabled: boolean;
  autoExtractMemory: boolean;
  disabledSkills: string[];
  webSearchProvider: WebSearchProvider;
  searxngUrl: string;
  braveApiKey: string;
  tavilyApiKey: string;
  approvedWebDomains: string[];
  providersV2Migrated?: boolean;
  providers: Record<string, ProviderConfig>;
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
    | 'citations'
    | 'tasks-update'
    | 'subagent-update'
    | 'usage-logged'
    | 'done'
    | 'error';
  delta?: string;
  toolCall?: ToolCallItem;
  citations?: WebCitation[];
  tasks?: CoworkTaskItem[];
  subagent?: SubagentRunItem;
  sessionId?: string;
  error?: string;
}

export interface PermissionDecisionPayload {
  toolCallId: string;
  decision: 'approve' | 'always-allow' | 'deny';
  projectId?: string;
  toolName?: string;
}

export interface SandboxResult {
  success: boolean;
  language: 'javascript' | 'python';
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  timedOut?: boolean;
  images?: Array<{ name: string; dataUrl: string }>;
}

export interface BrowserAgentCommand {
  requestId: string;
  action: 'navigate' | 'read_page' | 'click' | 'type';
  url?: string;
  selector?: string;
  text?: string;
}
