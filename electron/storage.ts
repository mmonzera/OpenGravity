import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface StoredState {
  conversations: any[];
  projects: any[];
  settings: any;
}

const DEFAULT_OPENCODE_BIN = (() => {
  const npmBin = path.join(
    os.homedir(),
    'AppData',
    'Roaming',
    'npm',
    'node_modules',
    '@opencode',
    'cli',
    'bin',
    'opencode.exe'
  );
  if (fs.existsSync(npmBin)) return npmBin;
  return 'opencode';
})();

export const DEFAULT_OPENCODE_GO_MODELS = [
  { id: 'opencode-go/gemini-4-argon', label: 'Gemini 4 Argon', provider: 'opencode-go', supportsThinking: true, supportsVision: true, description: 'OpenCode Go • Fast frontier reasoning' },
  { id: 'opencode-go/claude-haiku-5-5', label: 'Claude Haiku 5.5', provider: 'opencode-go', supportsThinking: true, supportsVision: true, description: 'OpenCode Go • Claude Haiku 5.5' },
  { id: 'opencode-go/gpt-6-luna', label: 'GPT-6 Luna', provider: 'opencode-go', supportsThinking: true, supportsVision: true, description: 'OpenCode Go • Flagship coding & reasoning' },
  { id: 'opencode-go/gpt-5.6-luna', label: 'GPT-5.6 Luna', provider: 'opencode-go', supportsThinking: true, supportsVision: true, description: 'OpenCode Go • Balanced' },
  { id: 'opencode-go/deepseek-v4-pro', label: 'DeepSeek V4 Pro', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • Deep engineering' },
  { id: 'opencode-go/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', provider: 'opencode-go', supportsThinking: false, description: 'OpenCode Go • High-speed coding' },
  { id: 'opencode-go/kimi-k3.1-pro', label: 'Kimi K3.1 Pro', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • Long context agentic' },
  { id: 'opencode-go/kimi-k2.7-code', label: 'Kimi K2.7 Code', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • Code specialist' },
  { id: 'opencode-go/qwen4-max', label: 'Qwen 4 Max', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • Qwen flagship' },
  { id: 'opencode-go/qwen3.8-max', label: 'Qwen 3.8 Max', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • Qwen 3.8' },
  { id: 'opencode-go/grok-4.7', label: 'Grok 4.7', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • xAI Grok' },
  { id: 'opencode-go/glm-5.3', label: 'GLM 5.3', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • Zhipu GLM' },
  { id: 'opencode-go/minimax-m3', label: 'MiniMax M3', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • MiniMax' },
  { id: 'opencode-go/hy4', label: 'Hunyuan 4', provider: 'opencode-go', supportsThinking: true, description: 'OpenCode Go • Tencent HY4' },
  { id: 'opencode-go/beam-free', label: 'Beam (Free)', provider: 'opencode-go', isFree: true, description: 'OpenCode Go • Free tier' },
  { id: 'opencode-go/hy4-flash-free', label: 'HY4 Flash (Free)', provider: 'opencode-go', isFree: true, description: 'OpenCode Go • Free tier' },
];

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  userName: os.userInfo().username || 'Katsumi',
  opencodeBinaryPath: DEFAULT_OPENCODE_BIN,
  opencodeServerUrl: '',
  useOpencodeCliPrimary: true,
  defaultModel: 'opencode-go/gemini-4-argon',
  defaultAgentMode: 'harness-ask',
  spotlightShortcut: 'Alt+Space',
  autoApproveSafeTools: true,
  providers: {
    'opencode-go': {
      id: 'opencode-go',
      name: 'OpenCode Go',
      apiKey: '',
      baseUrl: 'https://opencode.ai/zen/v1',
      enabled: true,
    },
    anthropic: {
      id: 'anthropic',
      name: 'Anthropic',
      apiKey: '',
      baseUrl: 'https://api.anthropic.com/v1',
      enabled: true,
    },
    openai: {
      id: 'openai',
      name: 'OpenAI',
      apiKey: '',
      baseUrl: 'https://api.openai.com/v1',
      enabled: true,
    },
    gemini: {
      id: 'gemini',
      name: 'Google Gemini',
      apiKey: '',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      enabled: true,
    },
    openrouter: {
      id: 'openrouter',
      name: 'OpenRouter',
      apiKey: '',
      baseUrl: 'https://openrouter.ai/api/v1',
      enabled: true,
    },
    ollama: {
      id: 'ollama',
      name: 'Ollama (Local)',
      apiKey: 'ollama',
      baseUrl: 'http://127.0.0.1:11434/v1',
      enabled: true,
    },
  },
};

export class StorageManager {
  private dataDir: string;
  private stateFile: string;
  private state: StoredState;

  constructor() {
    this.dataDir = path.join(app.getPath('userData'), 'opengravity-data');
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    this.stateFile = path.join(this.dataDir, 'state.json');
    this.state = this.load();
  }

  private load(): StoredState {
    try {
      if (fs.existsSync(this.stateFile)) {
        const raw = fs.readFileSync(this.stateFile, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
          projects: Array.isArray(parsed.projects) ? parsed.projects : this.createDefaultProjects(),
          settings: this.mergeSettings(parsed.settings),
        };
      }
    } catch (err) {
      console.error('Failed to load state:', err);
    }
    return {
      conversations: [],
      projects: this.createDefaultProjects(),
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    };
  }

  private mergeSettings(saved: any) {
    const base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (!saved) return base;
    return {
      ...base,
      ...saved,
      providers: {
        ...base.providers,
        ...(saved.providers || {}),
      },
    };
  }

  private createDefaultProjects() {
    return [
      {
        id: 'proj-opengravity',
        name: 'OpenGravity Workspace',
        description: 'Workspace utama untuk pengembangan dan eksperimen dengan OpenCode Go.',
        workspacePath: 'd:\\Mark Zuckenberg\\OpenGravity',
        customInstructions:
          'You are running inside OpenGravity, a Claude Desktop clone powered by OpenCode Go. Prefer clean, production-grade code and interactive artifacts.',
        knowledgeDocs: [],
        alwaysAllowedTools: ['read_file', 'list_directory', 'search_files'],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];
  }

  private save() {
    try {
      fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save state:', err);
    }
  }

  getAllState(): StoredState {
    return this.state;
  }

  getSettings() {
    return this.state.settings;
  }

  updateSettings(partial: any) {
    this.state.settings = this.mergeSettings({
      ...this.state.settings,
      ...partial,
      providers: {
        ...this.state.settings.providers,
        ...(partial.providers || {}),
      },
    });
    this.save();
    return this.state.settings;
  }

  saveConversations(conversations: any[]) {
    this.state.conversations = conversations;
    this.save();
  }

  saveProjects(projects: any[]) {
    this.state.projects = projects;
    this.save();
  }

  getProjectById(projectId?: string) {
    if (!projectId) return undefined;
    return this.state.projects.find((p) => p.id === projectId);
  }
}
