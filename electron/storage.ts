import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { Database } from 'node-sqlite3-wasm';
import { getDefaultOpenCodeBinary } from './platform-env';

export interface StoredState {
  conversations: any[];
  projects: any[];
  settings: any;
}

export interface StyleRecord {
  id: string;
  name: string;
  instructions: string;
  builtin: boolean;
  createdAt: number;
}

const DEFAULT_OPENCODE_BIN = getDefaultOpenCodeBinary();

export const BUILTIN_STYLES: StyleRecord[] = [
  {
    id: 'normal',
    name: 'Normal',
    instructions:
      'Respond naturally with clear structure, balanced depth, and helpful formatting tailored to the user request.',
    builtin: true,
    createdAt: 1,
  },
  {
    id: 'concise',
    name: 'Concise',
    instructions:
      'Be crisp and direct. Lead with the answer, use short sentences and tight bullet points, omit filler or repetition, and keep explanations strictly minimal unless asked to expand.',
    builtin: true,
    createdAt: 2,
  },
  {
    id: 'explanatory',
    name: 'Explanatory',
    instructions:
      'Teach clearly step by step. Explain underlying concepts, trade-offs, and concrete examples so the user builds lasting intuition while solving the task.',
    builtin: true,
    createdAt: 3,
  },
  {
    id: 'formal',
    name: 'Formal',
    instructions:
      'Use a polished, objective, professional tone with precise terminology, complete sentences, and well-organized headings. Avoid slang or casual contractions.',
    builtin: true,
    createdAt: 4,
  },
];

export const DEFAULT_OPENCODE_GO_MODELS = [
  { id: 'opencode-go/gemini-4-argon', label: 'Gemini 4 Argon', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 200000, description: 'OpenCode Go • Fast frontier reasoning' },
  { id: 'opencode-go/claude-haiku-5-5', label: 'Claude Haiku 5.5', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 200000, description: 'OpenCode Go • Claude Haiku 5.5' },
  { id: 'opencode-go/gpt-6-luna', label: 'GPT-6 Luna', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • Flagship coding & reasoning' },
  { id: 'opencode-go/gpt-5.6-luna', label: 'GPT-5.6 Luna', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • Balanced' },
  { id: 'opencode-go/deepseek-v4-pro', label: 'DeepSeek V4 Pro', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • Deep engineering' },
  { id: 'opencode-go/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', provider: 'opencode-go', supportsThinking: false, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • High-speed coding' },
  { id: 'opencode-go/kimi-k3.1-pro', label: 'Kimi K3.1 Pro', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 200000, description: 'OpenCode Go • Long context agentic' },
  { id: 'opencode-go/kimi-k2.7-code', label: 'Kimi K2.7 Code', provider: 'opencode-go', supportsThinking: true, contextWindow: 128000, description: 'OpenCode Go • Code specialist' },
  { id: 'opencode-go/qwen4-max', label: 'Qwen 4 Max', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • Qwen flagship' },
  { id: 'opencode-go/qwen3.8-max', label: 'Qwen 3.8 Max', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • Qwen 3.8' },
  { id: 'opencode-go/grok-4.7', label: 'Grok 4.7', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • xAI Grok' },
  { id: 'opencode-go/glm-5.3', label: 'GLM 5.3', provider: 'opencode-go', supportsThinking: true, supportsVision: true, contextWindow: 128000, description: 'OpenCode Go • Zhipu GLM' },
  { id: 'opencode-go/minimax-m3', label: 'MiniMax M3', provider: 'opencode-go', supportsThinking: true, contextWindow: 128000, description: 'OpenCode Go • MiniMax' },
  { id: 'opencode-go/hy4', label: 'Hunyuan 4', provider: 'opencode-go', supportsThinking: true, contextWindow: 128000, description: 'OpenCode Go • Tencent HY4' },
  { id: 'opencode-go/beam-free', label: 'Beam (Free)', provider: 'opencode-go', isFree: true, contextWindow: 128000, description: 'OpenCode Go • Free tier' },
  { id: 'opencode-go/hy4-flash-free', label: 'HY4 Flash (Free)', provider: 'opencode-go', isFree: true, contextWindow: 128000, description: 'OpenCode Go • Free tier' },
];

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  userName: os.userInfo().username || 'Katsumi',
  opencodeBinaryPath: DEFAULT_OPENCODE_BIN,
  opencodeServerUrl: '',
  useOpencodeCliPrimary: true,
  defaultModel: '',
  defaultAgentMode: 'harness-ask',
  defaultStyleId: 'normal',
  defaultThinking: 'med',
  spotlightShortcut: 'Alt+Space',
  autoApproveSafeTools: true,
  autoCheckUpdates: true,
  autoCompactContext: true,
  minimizeToTray: false,
  desktopNotifications: true,
  voiceLanguage: 'id-ID',
  voiceAutoSpeak: false,
  voiceSttUrl: '',
  voiceSttApiKey: '',
  voiceSttModel: 'whisper-1',
  githubGistToken: '',
  memoryEnabled: true,
  autoExtractMemory: true,
  disabledSkills: [] as string[],
  webSearchProvider: 'duckduckgo',
  searxngUrl: '',
  braveApiKey: '',
  tavilyApiKey: '',
  approvedWebDomains: [] as string[],
  providersV2Migrated: true,
  providers: {} as Record<string, any>,
};

function resolveElectronUserDataDir(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron');
    if (electron?.app) {
      return path.join(electron.app.getPath('userData'), 'opengravity-data');
    }
  } catch {
    // Standalone Node test fallback
  }
  return path.join(os.homedir(), '.opengravity', 'data');
}

export class StorageManager {
  private dataDir: string;
  private legacyStateFile: string;
  private backupStateFile: string;
  private dbPath: string;
  private db: Database;
  private state: StoredState;

  constructor(customDataDir?: string) {
    this.dataDir = customDataDir || resolveElectronUserDataDir();
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    this.legacyStateFile = path.join(this.dataDir, 'state.json');
    this.backupStateFile = path.join(this.dataDir, 'state.json.bak');
    this.dbPath = path.join(this.dataDir, 'opengravity.db');
    this.db = new Database(this.dbPath);

    this.initSchema();
    this.seedBuiltinStyles();
    this.migrateLegacyJsonIfNeeded();
    this.state = this.loadFromDb();
  }

  getDatabase(): Database {
    return this.db;
  }

  close() {
    try {
      this.db.close();
    } catch {}
  }

  private run(sql: string, params: any[] = []) {
    const stmt = this.db.prepare(sql);
    try {
      return stmt.run(params);
    } finally {
      stmt.finalize();
    }
  }

  private get(sql: string, params: any[] = []): any {
    const stmt = this.db.prepare(sql);
    try {
      return stmt.get(params);
    } finally {
      stmt.finalize();
    }
  }

  private all(sql: string, params: any[] = []): any[] {
    const stmt = this.db.prepare(sql);
    try {
      return stmt.all(params);
    } finally {
      stmt.finalize();
    }
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = DELETE;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS schema_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        workspace_path TEXT NOT NULL,
        custom_instructions TEXT DEFAULT '',
        knowledge_docs_json TEXT DEFAULT '[]',
        always_allowed_tools_json TEXT DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        project_id TEXT,
        model TEXT NOT NULL,
        agent_mode TEXT NOT NULL,
        starred INTEGER DEFAULT 0,
        opencode_session_id TEXT,
        active_leaf_id TEXT,
        style_id TEXT,
        thinking TEXT DEFAULT 'med',
        incognito INTEGER DEFAULT 0,
        web_enabled INTEGER DEFAULT 0,
        auto_titled INTEGER DEFAULT 0,
        artifacts_json TEXT DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        parent_id TEXT,
        seq INTEGER NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        thinking TEXT,
        thinking_duration_ms INTEGER,
        tool_calls_json TEXT,
        artifacts_json TEXT,
        attachments_json TEXT,
        citations_json TEXT,
        feedback TEXT,
        model TEXT,
        error TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, seq);

      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL,
        project_id TEXT,
        text TEXT NOT NULL,
        source TEXT NOT NULL,
        conv_id TEXT,
        created_at INTEGER NOT NULL,
        disabled INTEGER DEFAULT 0
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
        id UNINDEXED,
        text
      );

      CREATE TABLE IF NOT EXISTS styles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        instructions TEXT NOT NULL,
        builtin INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scheduled_tasks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        prompt TEXT NOT NULL,
        schedule_type TEXT NOT NULL,
        interval_minutes INTEGER,
        time_of_day TEXT,
        day_of_week INTEGER,
        run_at INTEGER,
        project_id TEXT,
        model TEXT,
        enabled INTEGER DEFAULT 1,
        last_run_at INTEGER,
        next_run_at INTEGER NOT NULL,
        last_conv_id TEXT,
        last_status TEXT,
        last_error TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS usage_logs (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        model TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL,
        completion_tokens INTEGER NOT NULL,
        total_tokens INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS artifact_kv_storage (
        artifact_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (artifact_id, key)
      );
    `);

    this.ensureColumn('conversations', 'research_mode', 'INTEGER DEFAULT 0');
    this.ensureColumn('conversations', 'tasks_json', "TEXT DEFAULT '[]'");
    this.ensureColumn('conversations', 'subagents_json', "TEXT DEFAULT '[]'");
    this.ensureColumn('conversations', 'compacted_from_count', 'INTEGER DEFAULT 0');
    this.ensureColumn('projects', 'starred', 'INTEGER DEFAULT 0');
  }

  private ensureColumn(table: string, column: string, definition: string) {
    const cols = this.all(`PRAGMA table_info(${table})`);
    if (!cols.some((c: any) => c.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  private seedBuiltinStyles() {
    for (const s of BUILTIN_STYLES) {
      this.run(
        `INSERT OR IGNORE INTO styles (id, name, instructions, builtin, created_at) VALUES (?, ?, ?, 1, ?)`,
        [s.id, s.name, s.instructions, s.createdAt]
      );
    }
  }

  private getMeta(key: string): string | null {
    const row = this.get(`SELECT value FROM schema_meta WHERE key = ?`, [key]);
    return row ? String(row.value) : null;
  }

  private setMeta(key: string, value: string) {
    this.run(`INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)`, [key, value]);
  }

  private migrateLegacyJsonIfNeeded() {
    if (this.getMeta('migrated_v1') === '1') return;

    if (fs.existsSync(this.legacyStateFile)) {
      try {
        if (!fs.existsSync(this.backupStateFile)) {
          fs.copyFileSync(this.legacyStateFile, this.backupStateFile);
        }
        const raw = fs.readFileSync(this.legacyStateFile, 'utf-8').replace(/^\uFEFF/, '');
        const parsed = JSON.parse(raw);

        const mergedSettings = this.mergeSettings(parsed.settings);
        const projects = Array.isArray(parsed.projects) && parsed.projects.length
          ? parsed.projects
          : this.createDefaultProjects();
        const conversations = Array.isArray(parsed.conversations)
          ? parsed.conversations.map((c: any) => this.normalizeLegacyConversation(c))
          : [];

        this.db.exec('BEGIN');
        try {
          this.persistSettingsInTx(mergedSettings);
          this.persistProjectsInTx(projects);
          this.persistConversationsInTx(conversations);
          this.setMeta('migrated_v1', '1');
          this.db.exec('COMMIT');
        } catch (err) {
          this.db.exec('ROLLBACK');
          throw err;
        }
        return;
      } catch (err) {
        console.error('Migration from state.json failed:', err);
      }
    }

    // Fresh DB bootstrap
    const existingSettings = this.get(`SELECT data_json FROM settings WHERE id = 1`);
    if (!existingSettings) {
      this.persistSettingsInTx(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
    }
    const existingProjects = this.get(`SELECT COUNT(*) AS cnt FROM projects`);
    if (!existingProjects || existingProjects.cnt === 0) {
      this.persistProjectsInTx(this.createDefaultProjects());
    }
    this.setMeta('migrated_v1', '1');
  }

  private normalizeLegacyConversation(conv: any) {
    const msgs: any[] = Array.isArray(conv.messages) ? conv.messages : [];
    const normalizedMsgs = msgs.map((m, idx) => ({
      ...m,
      parentId: m.parentId !== undefined ? m.parentId : idx === 0 ? null : msgs[idx - 1].id,
      isStreaming: false,
    }));
    const lastId = normalizedMsgs.length ? normalizedMsgs[normalizedMsgs.length - 1].id : null;
    return {
      ...conv,
      activeLeafId: conv.activeLeafId ?? lastId,
      thinking: conv.thinking || 'med',
      styleId: conv.styleId || 'normal',
      incognito: Boolean(conv.incognito),
      webEnabled: Boolean(conv.webEnabled),
      autoTitled: Boolean(conv.autoTitled ?? (conv.title && conv.title !== 'New Chat')),
      messages: normalizedMsgs,
    };
  }

  getMigrationInfo() {
    return {
      dbPath: this.dbPath,
      hasBackup: fs.existsSync(this.backupStateFile),
      migratedV1: this.getMeta('migrated_v1') === '1',
    };
  }

  rollbackToLegacyJson(): StoredState {
    if (!fs.existsSync(this.backupStateFile)) {
      throw new Error('No state.json.bak backup file found to roll back to.');
    }
    const raw = fs.readFileSync(this.backupStateFile, 'utf-8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    fs.copyFileSync(this.backupStateFile, this.legacyStateFile);

    const mergedSettings = this.mergeSettings(parsed.settings);
    const projects = Array.isArray(parsed.projects) ? parsed.projects : this.createDefaultProjects();
    const conversations = Array.isArray(parsed.conversations)
      ? parsed.conversations.map((c: any) => this.normalizeLegacyConversation(c))
      : [];

    this.db.exec('BEGIN');
    try {
      this.persistSettingsInTx(mergedSettings);
      this.persistProjectsInTx(projects);
      this.persistConversationsInTx(conversations);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.state = this.loadFromDb();
    return this.state;
  }

  private legacyDefaultModelsFor(id: string) {
    if (id === 'gemini') {
      return [
        { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
        { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
        { id: 'gemini-2.5-flash-image', label: 'Gemini 2.5 Flash Image · Nano Banana', enabled: true, supportsThinking: false, supportsVision: true, supportsImageGen: true, contextWindow: 128000 },
      ];
    }
    if (id === 'openai') {
      return [
        { id: 'gpt-4.1', label: 'GPT-4.1', enabled: true, supportsVision: true, contextWindow: 128000 },
        { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', enabled: true, supportsVision: true, contextWindow: 128000 },
      ];
    }
    if (id === 'anthropic') {
      return [
        { id: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
      ];
    }
    if (id === 'openrouter') {
      return [
        { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
      ];
    }
    if (id === 'opencode-go') {
      return DEFAULT_OPENCODE_GO_MODELS.map((m) => ({
        id: m.id.replace(/^opencode-go\//, ''),
        label: m.label,
        enabled: true,
        supportsThinking: Boolean((m as any).supportsThinking),
        supportsVision: Boolean((m as any).supportsVision),
        isFree: Boolean((m as any).isFree),
        contextWindow: m.contextWindow || 128000,
      }));
    }
    return [];
  }

  private mergeSettings(saved: any) {
    const base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (!saved) return base;

    if (!saved.providersV2Migrated) {
      const migratedProviders: Record<string, any> = {};
      const oldProviders = saved.providers || {};
      for (const [id, raw] of Object.entries(oldProviders)) {
        const p = raw as any;
        const key = typeof p?.apiKey === 'string' ? p.apiKey.trim() : '';
        // Drop unconfigured legacy providers & dummy ollama key on v2 migration; retain real configured API keys
        if (!key || (id === 'ollama' && key === 'ollama')) continue;
        const protocol =
          id === 'anthropic'
            ? 'anthropic'
            : id === 'gemini'
            ? 'gemini-openai'
            : id === 'opencode-go'
            ? 'opencode-cli'
            : 'openai-compat';
        let baseUrl = String(p?.baseUrl || '').trim();
        if (id === 'gemini' && baseUrl === 'https://generativelanguage.googleapis.com/v1beta') {
          baseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai';
        }
        migratedProviders[id] = {
          id,
          templateId: id,
          name: p?.name || id,
          authType: 'api-key',
          protocol,
          apiKey: key,
          baseUrl,
          enabled: p?.enabled !== false,
          connectedAt: Date.now(),
          models:
            Array.isArray(p?.models) && p.models.length > 0
              ? p.models
              : this.legacyDefaultModelsFor(id),
        };
      }

      let nextDefaultModel = String(saved.defaultModel || '');
      const defaultProv = nextDefaultModel.split('/')[0];
      if (!defaultProv || !migratedProviders[defaultProv]) {
        const firstId = Object.keys(migratedProviders)[0];
        const firstModel = firstId ? migratedProviders[firstId]?.models?.find((m: any) => m.enabled !== false) : null;
        nextDefaultModel = firstId && firstModel ? `${firstId}/${firstModel.id}` : '';
      }

      return {
        ...base,
        ...saved,
        defaultModel: nextDefaultModel,
        providersV2Migrated: true,
        providers: migratedProviders,
      };
    }

    const mergedProviders =
      saved.providers && typeof saved.providers === 'object'
        ? JSON.parse(JSON.stringify(saved.providers))
        : {};
    if (mergedProviders.gemini?.baseUrl === 'https://generativelanguage.googleapis.com/v1beta') {
      mergedProviders.gemini.baseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai';
    }
    if (Array.isArray(mergedProviders.gemini?.models)) {
      const has35Lite = mergedProviders.gemini.models.some((m: any) => m?.id === 'gemini-3.5-flash-lite');
      const nextGeminiModels: any[] = [];
      for (const m of mergedProviders.gemini.models) {
        if (m?.id === 'gemini-2.5-flash-lite') {
          if (!has35Lite) {
            nextGeminiModels.push({
              id: 'gemini-3.5-flash-lite',
              label: 'Gemini 3.5 Flash Lite',
              enabled: m.enabled !== false,
              supportsThinking: false,
              supportsVision: true,
              contextWindow: 200000,
            });
          }
          continue;
        }
        nextGeminiModels.push(m);
      }
      mergedProviders.gemini.models = nextGeminiModels;
    }

    const migratedDefaultModel =
      saved.defaultModel === 'gemini/gemini-2.5-flash-lite'
        ? 'gemini/gemini-3.5-flash-lite'
        : saved.defaultModel;

    return {
      ...base,
      ...saved,
      defaultModel: migratedDefaultModel,
      providersV2Migrated: true,
      providers: mergedProviders,
    };
  }

  private createDefaultProjects() {
    return [];
  }

  private loadFromDb(): StoredState {
    const settingsRow = this.get(`SELECT data_json FROM settings WHERE id = 1`);
    const parsedSettings = settingsRow ? JSON.parse(settingsRow.data_json) : null;
    const settings = parsedSettings
      ? this.mergeSettings(parsedSettings)
      : JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (
      parsedSettings &&
      (!parsedSettings.providersV2Migrated ||
        JSON.stringify(parsedSettings.providers?.gemini?.models) !==
          JSON.stringify(settings.providers?.gemini?.models) ||
        parsedSettings.defaultModel !== settings.defaultModel)
    ) {
      this.persistSettingsInTx(settings);
    }

    const projectRows = this.all(`SELECT * FROM projects ORDER BY updated_at DESC`);
    const projects = projectRows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description || '',
      workspacePath: r.workspace_path || '',
      customInstructions: r.custom_instructions || '',
      knowledgeDocs: safeJsonParse(r.knowledge_docs_json, []),
      alwaysAllowedTools: safeJsonParse(r.always_allowed_tools_json, []),
      starred: Boolean(r.starred),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const convRows = this.all(`SELECT * FROM conversations ORDER BY updated_at DESC`);
    const msgRows = this.all(`SELECT * FROM messages ORDER BY conversation_id, seq ASC`);

    const msgsByConv = new Map<string, any[]>();
    for (const m of msgRows) {
      const list = msgsByConv.get(m.conversation_id) || [];
      list.push({
        id: m.id,
        parentId: m.parent_id ?? null,
        role: m.role,
        content: m.content,
        thinking: m.thinking || undefined,
        thinkingDurationMs: m.thinking_duration_ms || undefined,
        toolCalls: safeJsonParse(m.tool_calls_json, undefined),
        artifacts: safeJsonParse(m.artifacts_json, undefined),
        attachments: safeJsonParse(m.attachments_json, undefined),
        citations: safeJsonParse(m.citations_json, undefined),
        feedback: m.feedback || null,
        model: m.model || undefined,
        error: m.error || undefined,
        createdAt: m.created_at,
        isStreaming: false,
      });
      msgsByConv.set(m.conversation_id, list);
    }

    const conversations = convRows.map((c) => {
      const msgs = msgsByConv.get(c.id) || [];
      return {
        id: c.id,
        title: c.title,
        projectId: c.project_id || undefined,
        model: c.model,
        agentMode: c.agent_mode,
        starred: Boolean(c.starred),
        opencodeSessionId: c.opencode_session_id || undefined,
        activeLeafId: c.active_leaf_id ?? (msgs.length ? msgs[msgs.length - 1].id : null),
        styleId: c.style_id || 'normal',
        thinking: c.thinking || 'med',
        incognito: Boolean(c.incognito),
        webEnabled: Boolean(c.web_enabled),
        researchMode: Boolean(c.research_mode),
        autoTitled: Boolean(c.auto_titled),
        compactedFromCount: Number(c.compacted_from_count || 0),
        tasks: safeJsonParse(c.tasks_json, []),
        subagents: safeJsonParse(c.subagents_json, []),
        artifacts: safeJsonParse(c.artifacts_json, []),
        messages: msgs,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      };
    });

    return { conversations, projects, settings };
  }

  private persistSettingsInTx(settings: any) {
    this.run(`INSERT OR REPLACE INTO settings (id, data_json) VALUES (1, ?)`, [
      JSON.stringify(settings),
    ]);
  }

  private persistProjectsInTx(projects: any[]) {
    this.run(`DELETE FROM projects`);
    for (const p of projects) {
      this.run(
        `INSERT INTO projects (id, name, description, workspace_path, custom_instructions, knowledge_docs_json, always_allowed_tools_json, starred, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id,
          p.name || 'Untitled Project',
          p.description || '',
          p.workspacePath ?? '',
          p.customInstructions || '',
          JSON.stringify(p.knowledgeDocs || []),
          JSON.stringify(p.alwaysAllowedTools || []),
          p.starred ? 1 : 0,
          p.createdAt || Date.now(),
          p.updatedAt || Date.now(),
        ]
      );
    }
  }

  private persistConversationsInTx(conversations: any[]) {
    this.run(`DELETE FROM messages`);
    this.run(`DELETE FROM conversations`);
    for (const c of conversations) {
      const msgs: any[] = Array.isArray(c.messages) ? c.messages : [];
      const fallbackLeaf = msgs.length ? msgs[msgs.length - 1].id : null;
      this.run(
        `INSERT INTO conversations (id, title, project_id, model, agent_mode, starred, opencode_session_id, active_leaf_id, style_id, thinking, incognito, web_enabled, research_mode, auto_titled, compacted_from_count, tasks_json, subagents_json, artifacts_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          c.title || 'New Chat',
          c.projectId || null,
          c.model || DEFAULT_SETTINGS.defaultModel,
          c.agentMode || DEFAULT_SETTINGS.defaultAgentMode,
          c.starred ? 1 : 0,
          c.opencodeSessionId || null,
          c.activeLeafId ?? fallbackLeaf,
          c.styleId || 'normal',
          c.thinking || 'med',
          c.incognito ? 1 : 0,
          c.webEnabled ? 1 : 0,
          c.researchMode ? 1 : 0,
          c.autoTitled ? 1 : 0,
          Number(c.compactedFromCount || 0),
          JSON.stringify(c.tasks || []),
          JSON.stringify(c.subagents || []),
          JSON.stringify(c.artifacts || []),
          c.createdAt || Date.now(),
          c.updatedAt || Date.now(),
        ]
      );

      msgs.forEach((m, idx) => {
        const parentId = m.parentId !== undefined ? m.parentId : idx === 0 ? null : msgs[idx - 1].id;
        this.run(
          `INSERT INTO messages (id, conversation_id, parent_id, seq, role, content, thinking, thinking_duration_ms, tool_calls_json, artifacts_json, attachments_json, citations_json, feedback, model, error, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            m.id,
            c.id,
            parentId,
            idx,
            m.role,
            m.content || '',
            m.thinking || null,
            m.thinkingDurationMs || null,
            m.toolCalls ? JSON.stringify(m.toolCalls) : null,
            m.artifacts ? JSON.stringify(m.artifacts) : null,
            m.attachments ? JSON.stringify(m.attachments) : null,
            m.citations ? JSON.stringify(m.citations) : null,
            m.feedback || null,
            m.model || null,
            m.error || null,
            m.createdAt || Date.now(),
          ]
        );
      });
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
      providersV2Migrated: true,
      providers:
        partial.providers !== undefined
          ? partial.providers
          : this.state.settings.providers,
    });
    this.persistSettingsInTx(this.state.settings);
    return this.state.settings;
  }

  saveConversations(conversations: any[]) {
    this.state.conversations = conversations;
    this.db.exec('BEGIN');
    try {
      this.persistConversationsInTx(conversations);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      console.error('Failed saving conversations:', err);
    }
  }

  saveProjects(projects: any[]) {
    this.state.projects = projects;
    this.db.exec('BEGIN');
    try {
      this.persistProjectsInTx(projects);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      console.error('Failed saving projects:', err);
    }
  }

  getProjectById(projectId?: string) {
    if (!projectId) return undefined;
    return this.state.projects.find((p) => p.id === projectId);
  }

  // Styles CRUD
  listStyles(): StyleRecord[] {
    const rows = this.all(`SELECT * FROM styles ORDER BY builtin DESC, created_at ASC`);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      instructions: r.instructions,
      builtin: Boolean(r.builtin),
      createdAt: r.created_at,
    }));
  }

  getStyleById(id?: string): StyleRecord {
    const targetId = id || this.state.settings.defaultStyleId || 'normal';
    const row = this.get(`SELECT * FROM styles WHERE id = ?`, [targetId]);
    if (row) {
      return {
        id: row.id,
        name: row.name,
        instructions: row.instructions,
        builtin: Boolean(row.builtin),
        createdAt: row.created_at,
      };
    }
    return BUILTIN_STYLES[0];
  }

  saveStyle(payload: { id?: string; name: string; instructions: string }): StyleRecord[] {
    const id = payload.id && !BUILTIN_STYLES.some((b) => b.id === payload.id)
      ? payload.id
      : `style-${Date.now()}`;
    this.run(
      `INSERT OR REPLACE INTO styles (id, name, instructions, builtin, created_at) VALUES (?, ?, ?, 0, ?)`,
      [id, payload.name.trim() || 'Custom Style', payload.instructions.trim(), Date.now()]
    );
    return this.listStyles();
  }

  deleteStyle(id: string): StyleRecord[] {
    this.run(`DELETE FROM styles WHERE id = ? AND builtin = 0`, [id]);
    return this.listStyles();
  }

  upsertConversation(conv: any) {
    const existing = this.state.conversations || [];
    const without = existing.filter((c) => c.id !== conv.id);
    this.saveConversations([conv, ...without]);
  }

  recordUsage(entry: {
    conversationId: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    durationMs: number;
  }) {
    const p = Math.max(0, Math.round(entry.promptTokens || 0));
    const c = Math.max(0, Math.round(entry.completionTokens || 0));
    const total = p + c;
    const id = `usg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.run(
      `INSERT INTO usage_logs (id, conversation_id, model, prompt_tokens, completion_tokens, total_tokens, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, entry.conversationId, entry.model, p, c, total, Math.max(0, Math.round(entry.durationMs || 0)), Date.now()]
    );
  }

  getUsageSummary() {
    const totals = this.get(
      `SELECT COUNT(*) AS turns,
              COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
              COALESCE(SUM(completion_tokens), 0) AS completionTokens,
              COALESCE(SUM(total_tokens), 0) AS totalTokens
       FROM usage_logs`
    );
    const byModelRows = this.all(
      `SELECT model,
              COUNT(*) AS turns,
              COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
              COALESCE(SUM(completion_tokens), 0) AS completionTokens,
              COALESCE(SUM(total_tokens), 0) AS totalTokens
       FROM usage_logs
       GROUP BY model
       ORDER BY totalTokens DESC`
    );
    const recentRows = this.all(
      `SELECT id, conversation_id AS conversationId, model,
              prompt_tokens AS promptTokens, completion_tokens AS completionTokens,
              total_tokens AS totalTokens, duration_ms AS durationMs, created_at AS createdAt
       FROM usage_logs
       ORDER BY created_at DESC
       LIMIT 30`
    );
    return {
      totalTurns: Number(totals?.turns || 0),
      totalPromptTokens: Number(totals?.promptTokens || 0),
      totalCompletionTokens: Number(totals?.completionTokens || 0),
      totalTokens: Number(totals?.totalTokens || 0),
      byModel: byModelRows.map((r) => ({
        model: String(r.model),
        turns: Number(r.turns || 0),
        promptTokens: Number(r.promptTokens || 0),
        completionTokens: Number(r.completionTokens || 0),
        totalTokens: Number(r.totalTokens || 0),
      })),
      recentLogs: recentRows.map((r) => ({
        id: String(r.id),
        conversationId: String(r.conversationId),
        model: String(r.model),
        promptTokens: Number(r.promptTokens || 0),
        completionTokens: Number(r.completionTokens || 0),
        totalTokens: Number(r.totalTokens || 0),
        durationMs: Number(r.durationMs || 0),
        createdAt: Number(r.createdAt || 0),
      })),
    };
  }

  clearUsageLogs() {
    this.run(`DELETE FROM usage_logs`);
    return this.getUsageSummary();
  }

  // Persistent KV Storage for Artifacts (Wave 3)
  artifactStorageGet(artifactId: string, key: string): string | null {
    const row = this.get(
      `SELECT value FROM artifact_kv_storage WHERE artifact_id = ? AND key = ?`,
      [artifactId, key]
    );
    return row ? String(row.value) : null;
  }

  artifactStorageSet(artifactId: string, key: string, value: string): boolean {
    this.run(
      `INSERT OR REPLACE INTO artifact_kv_storage (artifact_id, key, value, updated_at) VALUES (?, ?, ?, ?)`,
      [artifactId, key, String(value ?? ''), Date.now()]
    );
    return true;
  }

  artifactStorageDelete(artifactId: string, key: string): boolean {
    this.run(`DELETE FROM artifact_kv_storage WHERE artifact_id = ? AND key = ?`, [
      artifactId,
      key,
    ]);
    return true;
  }

  artifactStorageList(
    artifactId: string,
    prefix = ''
  ): Array<{ key: string; value: string; updatedAt: number }> {
    const rows = prefix
      ? this.all(
          `SELECT key, value, updated_at AS updatedAt FROM artifact_kv_storage WHERE artifact_id = ? AND key LIKE ? ORDER BY key ASC`,
          [artifactId, `${prefix}%`]
        )
      : this.all(
          `SELECT key, value, updated_at AS updatedAt FROM artifact_kv_storage WHERE artifact_id = ? ORDER BY key ASC`,
          [artifactId]
        );
    return rows.map((r) => ({
      key: String(r.key),
      value: String(r.value),
      updatedAt: Number(r.updatedAt),
    }));
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
