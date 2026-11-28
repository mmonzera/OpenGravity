import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  OpencodeCliStatus,
  ProviderAuthType,
  ProviderConfig,
  ProviderModelEntry,
  ProviderProtocol,
} from '../types';

interface ProviderTemplate {
  templateId: string;
  name: string;
  tagline: string;
  authType: ProviderAuthType;
  protocol: ProviderProtocol;
  defaultBaseUrl: string;
  apiKeyPlaceholder: string;
  allowMultiple?: boolean;
  defaultModels: ProviderModelEntry[];
}

const PROVIDER_TEMPLATES: ProviderTemplate[] = [
  {
    templateId: 'opencode-go',
    name: 'OpenCode Go (CLI / OAuth)',
    tagline: 'Install OpenCode CLI & Sign In OAuth (DeepSeek, GLM, Kimi, Claude, Gemini, GPT)',
    authType: 'cli-oauth',
    protocol: 'opencode-cli',
    defaultBaseUrl: 'https://opencode.ai/zen/v1',
    apiKeyPlaceholder: 'Optional Zen API Key (leave empty to use CLI + OAuth)',
    defaultModels: [],
  },
  {
    templateId: 'gemini',
    name: 'Google Gemini',
    tagline: 'Gemini 2.5 Pro, Flash & Native Image Generation (Nano Banana) → Canvas',
    authType: 'api-key',
    protocol: 'gemini-openai',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKeyPlaceholder: 'AIza... (Google AI Studio API Key)',
    defaultModels: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', enabled: true, supportsThinking: false, supportsVision: true, contextWindow: 200000 },
      { id: 'gemini-2.5-flash-image', label: 'Gemini 2.5 Flash Image · Nano Banana', enabled: true, supportsThinking: false, supportsVision: true, supportsImageGen: true, contextWindow: 128000 },
      { id: 'gemini-3.1-flash-image', label: 'Gemini 3.1 Flash Image · Nano Banana 2', enabled: true, supportsThinking: false, supportsVision: true, supportsImageGen: true, contextWindow: 128000 },
    ],
  },
  {
    templateId: 'openai',
    name: 'OpenAI',
    tagline: 'GPT-4.1, GPT-4o, o3 / o4-mini Official API',
    authType: 'api-key',
    protocol: 'openai-compat',
    defaultBaseUrl: 'https://api.openai.com/v1',
    apiKeyPlaceholder: 'sk-proj-... or sk-...',
    defaultModels: [
      { id: 'gpt-4.1', label: 'GPT-4.1', enabled: true, supportsVision: true, contextWindow: 128000 },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', enabled: true, supportsVision: true, contextWindow: 128000 },
      { id: 'o4-mini', label: 'o4-mini', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
    ],
  },
  {
    templateId: 'anthropic',
    name: 'Anthropic',
    tagline: 'Claude Sonnet 4.5, Haiku 4.5, Opus Official Messages API',
    authType: 'api-key',
    protocol: 'anthropic',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    apiKeyPlaceholder: 'sk-ant-...',
    defaultModels: [
      { id: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
      { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
    ],
  },
  {
    templateId: 'deepseek',
    name: 'DeepSeek',
    tagline: 'DeepSeek V3 / R1 Official API',
    authType: 'api-key',
    protocol: 'openai-compat',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    apiKeyPlaceholder: 'sk-...',
    defaultModels: [
      { id: 'deepseek-chat', label: 'DeepSeek Chat (V3)', enabled: true, contextWindow: 128000 },
      { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner (R1)', enabled: true, supportsThinking: true, contextWindow: 128000 },
    ],
  },
  {
    templateId: 'openrouter',
    name: 'OpenRouter',
    tagline: 'Unified Gateway for 300+ Cloud & Free Models',
    authType: 'api-key',
    protocol: 'openai-compat',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    apiKeyPlaceholder: 'sk-or-v1-...',
    defaultModels: [
      { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 200000 },
    ],
  },
  {
    templateId: 'groq',
    name: 'Groq',
    tagline: 'Ultra-fast LPU Inference (Llama 3.3, Qwen, DeepSeek)',
    authType: 'api-key',
    protocol: 'openai-compat',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    apiKeyPlaceholder: 'gsk_...',
    defaultModels: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile', enabled: true, contextWindow: 128000 },
    ],
  },
  {
    templateId: 'xai',
    name: 'xAI Grok',
    tagline: 'Grok 3 & Multimodal API',
    authType: 'api-key',
    protocol: 'openai-compat',
    defaultBaseUrl: 'https://api.x.ai/v1',
    apiKeyPlaceholder: 'xai-...',
    defaultModels: [
      { id: 'grok-3', label: 'Grok 3', enabled: true, supportsThinking: true, supportsVision: true, contextWindow: 131072 },
    ],
  },
  {
    templateId: 'ollama',
    name: 'Ollama (Local)',
    tagline: 'Run local open-weight models at 127.0.0.1:11434 (No API Key)',
    authType: 'local',
    protocol: 'openai-compat',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    apiKeyPlaceholder: 'Optional (leave empty for local Ollama)',
    defaultModels: [],
  },
  {
    templateId: 'lmstudio',
    name: 'LM Studio (Local)',
    tagline: 'Local OpenAI-compatible server at 127.0.0.1:1234',
    authType: 'local',
    protocol: 'openai-compat',
    defaultBaseUrl: 'http://127.0.0.1:1234/v1',
    apiKeyPlaceholder: 'Optional (leave empty for LM Studio)',
    defaultModels: [],
  },
  {
    templateId: 'custom',
    name: 'Custom Provider (OpenAI-Compatible)',
    tagline: 'Any OpenAI-compatible endpoint (LiteLLM, vLLM, Azure, Proxy)',
    authType: 'custom-openai',
    protocol: 'openai-compat',
    defaultBaseUrl: 'https://api.example.com/v1',
    apiKeyPlaceholder: 'Bearer API Key',
    allowMultiple: true,
    defaultModels: [],
  },
];

interface ProvidersHubTabProps {
  providers: Record<string, ProviderConfig>;
  opencodeBinaryPath: string;
  useOpencodeCliPrimary: boolean;
  onChangeOpencodeConfig: (patch: { opencodeBinaryPath?: string; useOpencodeCliPrimary?: boolean }) => void;
  onCommitProviders: (nextProviders: Record<string, ProviderConfig>, firstAddedModelId?: string) => void;
}

export const ProvidersHubTab: React.FC<ProvidersHubTabProps> = ({
  providers,
  opencodeBinaryPath,
  useOpencodeCliPrimary,
  onChangeOpencodeConfig,
  onCommitProviders,
}) => {
  const providerList = Object.values(providers || {});
  const [showCatalog, setShowCatalog] = useState(providerList.length === 0);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const [showAdvancedCli, setShowAdvancedCli] = useState<Record<string, boolean>>({});
  const [modelSearch, setModelSearch] = useState<Record<string, string>>({});
  const [fetchStatus, setFetchStatus] = useState<
    Record<string, { busy?: boolean; ok?: boolean; msg?: string }>
  >({});

  // Custom model inline add form per provider
  const [newModelForm, setNewModelForm] = useState<
    Record<string, { id: string; label: string; vision: boolean; thinking: boolean; imageGen: boolean }>
  >({});

  // OpenCode CLI / OAuth state
  const [cliStatus, setCliStatus] = useState<OpencodeCliStatus | null>(null);
  const [cliBusy, setCliBusy] = useState<'status' | 'install' | 'login' | 'logout' | null>(null);
  const [cliMessage, setCliMessage] = useState<string>('');

  const refreshCliStatus = async (includeModels = false) => {
    setCliBusy('status');
    try {
      const st = await window.openGravity.providerOpencodeStatus(includeModels);
      setCliStatus(st);
      return st as OpencodeCliStatus;
    } finally {
      setCliBusy(null);
    }
  };

  useEffect(() => {
    const hasCliProv = providerList.some(
      (p) => p.protocol === 'opencode-cli' || p.id === 'opencode-go'
    );
    if (hasCliProv || showCatalog) {
      refreshCliStatus(false).catch(() => {});
    }
  }, [providerList.length, showCatalog]);

  const activeModelsCount = providerList.reduce((sum, p) => {
    if (!p.enabled) return sum;
    return sum + (p.models || []).filter((m) => m.enabled !== false).length;
  }, 0);

  const handleAddTemplate = async (tpl: ProviderTemplate) => {
    const id = tpl.allowMultiple
      ? `custom-${Date.now().toString(36)}`
      : tpl.templateId;
    if (!tpl.allowMultiple && providers[id]) {
      setExpandedMap((prev) => ({ ...prev, [id]: true }));
      setShowCatalog(false);
      return;
    }

    let initialModels = tpl.defaultModels;
    if (tpl.protocol === 'opencode-cli') {
      const st = await refreshCliStatus(true);
      if (st?.installed && st?.authenticated && st.models?.length) {
        initialModels = st.models;
      }
    }

    const nextProv: ProviderConfig = {
      id,
      templateId: tpl.templateId,
      name: tpl.allowMultiple ? 'Custom OpenAI Endpoint' : tpl.name,
      authType: tpl.authType,
      protocol: tpl.protocol,
      apiKey: '',
      baseUrl: tpl.defaultBaseUrl,
      enabled: true,
      connectedAt: Date.now(),
      models: initialModels,
    };

    const nextProviders = { ...providers, [id]: nextProv };
    const firstEnabled = initialModels.find((m) => m.enabled !== false);
    const firstFullId = firstEnabled ? `${id}/${firstEnabled.id}` : undefined;
    onCommitProviders(nextProviders, firstFullId);
    setExpandedMap((prev) => ({ ...prev, [id]: true }));
    setShowCatalog(false);
  };

  const handleUpdateProvider = (id: string, patch: Partial<ProviderConfig>) => {
    const cur = providers[id];
    if (!cur) return;
    const nextProviders = {
      ...providers,
      [id]: { ...cur, ...patch },
    };
    onCommitProviders(nextProviders);
  };

  const handleRemoveProvider = (id: string) => {
    const nextProviders = { ...providers };
    delete nextProviders[id];
    onCommitProviders(nextProviders);
    if (Object.keys(nextProviders).length === 0) {
      setShowCatalog(true);
    }
  };

  const handleFetchModels = async (prov: ProviderConfig) => {
    setFetchStatus((prev) => ({ ...prev, [prov.id]: { busy: true } }));
    try {
      const res = await window.openGravity.providerFetchModels(prov);
      if (res.ok && Array.isArray(res.models)) {
        const nextModels = res.models;
        const firstEnabled = nextModels.find((m) => m.enabled !== false);
        const nextProviders = {
          ...providers,
          [prov.id]: {
            ...prov,
            enabled: true,
            models: nextModels,
          },
        };
        onCommitProviders(
          nextProviders,
          firstEnabled ? `${prov.id}/${firstEnabled.id}` : undefined
        );
      }
      setFetchStatus((prev) => ({
        ...prev,
        [prov.id]: { busy: false, ok: res.ok, msg: res.message },
      }));
    } catch (e: any) {
      setFetchStatus((prev) => ({
        ...prev,
        [prov.id]: { busy: false, ok: false, msg: e?.message || String(e) },
      }));
    }
  };

  const handleInstallCli = async (provId: string) => {
    setCliBusy('install');
    setCliMessage('Installing @opencode/cli@latest globally... (ini mungkin butuh 15-45 detik)');
    try {
      const res = await window.openGravity.providerOpencodeInstall();
      setCliStatus(res.status);
      if (res.ok) {
        setCliMessage(`OpenCode CLI terinstall (${res.status?.version || 'ready'}). Lanjutkan dengan Sign In OAuth.`);
        if (res.status?.authenticated && res.status?.models?.length && providers[provId]) {
          handleUpdateProvider(provId, { models: res.status.models });
        }
      } else {
        setCliMessage(`Install gagal: ${(res.output || '').slice(-220)}`);
      }
    } finally {
      setCliBusy(null);
    }
  };

  const handleOAuth = async (mode: 'login' | 'logout') => {
    setCliBusy(mode);
    try {
      const res =
        mode === 'login'
          ? await window.openGravity.providerOpencodeLogin()
          : await window.openGravity.providerOpencodeLogout();
      setCliMessage(res.message || '');
    } finally {
      setCliBusy(null);
    }
  };

  const handleAddCustomModel = (prov: ProviderConfig) => {
    const form = newModelForm[prov.id] || {
      id: '',
      label: '',
      vision: true,
      thinking: false,
      imageGen: false,
    };
    const modelId = form.id.trim();
    if (!modelId) return;
    const existing = prov.models || [];
    if (existing.some((m) => m.id === modelId)) {
      setFetchStatus((prev) => ({
        ...prev,
        [prov.id]: { ok: false, msg: `Model "${modelId}" sudah ada.` },
      }));
      return;
    }
    const entry: ProviderModelEntry = {
      id: modelId,
      label: form.label.trim() || modelId,
      enabled: true,
      supportsVision: form.vision,
      supportsThinking: form.thinking,
      supportsImageGen: form.imageGen || /image|imagen/i.test(modelId),
      contextWindow: 128000,
    };
    const nextModels = [entry, ...existing];
    handleUpdateProvider(prov.id, { models: nextModels });
    setNewModelForm((prev) => ({
      ...prev,
      [prov.id]: { id: '', label: '', vision: true, thinking: false, imageGen: false },
    }));
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-claude-text">AI Providers &amp; Models</div>
          <div className="mt-0.5 text-[11px] text-claude-textMuted">
            {providerList.length === 0
              ? 'Belum ada provider terhubung — tambahkan CLI OAuth, API Key, atau Server Lokal.'
              : `${providerList.filter((p) => p.enabled).length} provider aktif • ${activeModelsCount} model siap dipakai di chat.`}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowCatalog((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-claude-accent px-3 py-1.5 text-xs font-medium text-white transition hover:bg-claude-accentHover"
        >
          <Plus className="h-3.5 w-3.5" />
          {showCatalog && providerList.length > 0 ? 'Tutup Katalog' : 'Add Provider'}
        </button>
      </div>

      {/* Add Provider Catalog Grid */}
      {showCatalog && (
        <div className="space-y-2.5 rounded-xl border border-claude-accent/35 bg-claude-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-claude-text">
              Pilih Provider untuk Dihubungkan
            </span>
            <span className="text-[11px] text-claude-textMuted">
              CLI OAuth • Cloud API • Local Server • Custom OpenAI
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PROVIDER_TEMPLATES.map((tpl) => {
              const alreadyAdded = !tpl.allowMultiple && Boolean(providers[tpl.templateId]);
              return (
                <button
                  key={tpl.templateId}
                  type="button"
                  onClick={() => handleAddTemplate(tpl)}
                  className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                    alreadyAdded
                      ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50'
                      : 'border-claude-border bg-claude-bg/50 hover:border-claude-accent/55 hover:bg-claude-surfaceHover'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-claude-text">{tpl.name}</span>
                      <span className="shrink-0 rounded bg-claude-surface px-1.5 py-0.5 text-[9px] font-medium uppercase text-claude-textMuted">
                        {tpl.authType === 'cli-oauth'
                          ? 'CLI / OAuth'
                          : tpl.authType === 'local'
                          ? 'Local'
                          : tpl.authType === 'custom-openai'
                          ? 'Custom'
                          : 'API Key'}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-claude-textMuted">
                      {tpl.tagline}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-medium ${
                      alreadyAdded
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-claude-accentSoft text-claude-accent'
                    }`}
                  >
                    {alreadyAdded ? 'Added ✓' : '+ Add'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Configured Provider Cards */}
      {providerList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-claude-borderStrong bg-claude-surface/40 p-5 text-center text-[11px] text-claude-textMuted">
          Pilih salah satu provider di atas (misal <strong>OpenCode Go (CLI / OAuth)</strong> untuk sign-in via CLI, atau <strong>Google Gemini / OpenAI / Anthropic / DeepSeek / Ollama</strong>).
        </div>
      ) : (
        <div className="space-y-3">
          {providerList.map((prov) => {
            const isCli = prov.protocol === 'opencode-cli' || prov.id === 'opencode-go';
            const isLocal = prov.authType === 'local';
            const isCustom = prov.authType === 'custom-openai' || prov.id.startsWith('custom-');
            const expanded = expandedMap[prov.id] ?? true;
            const pModels = prov.models || [];
            const enabledCount = pModels.filter((m) => m.enabled !== false).length;
            const query = (modelSearch[prov.id] || '').trim().toLowerCase();
            const filteredModels = query
              ? pModels.filter(
                  (m) =>
                    m.id.toLowerCase().includes(query) ||
                    (m.label || '').toLowerCase().includes(query)
                )
              : pModels;
            const st = fetchStatus[prov.id];
            const form = newModelForm[prov.id] || {
              id: '',
              label: '',
              vision: true,
              thinking: false,
              imageGen: false,
            };

            const isReady = isCli
              ? Boolean(
                  prov.apiKey?.trim() ||
                    (cliStatus?.installed && cliStatus?.authenticated)
                )
              : isLocal || Boolean(prov.apiKey?.trim());

            return (
              <div
                key={prov.id}
                className="overflow-hidden rounded-xl border border-claude-border bg-claude-surface"
              >
                {/* Card Header */}
                <div className="flex items-center justify-between gap-2 border-b border-claude-border/60 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMap((prev) => ({ ...prev, [prov.id]: !expanded }))
                      }
                      aria-label={`Toggle ${prov.name}`}
                      className="rounded p-0.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>

                    {isCli ? (
                      <Terminal className="h-4 w-4 shrink-0 text-claude-accent" />
                    ) : isLocal ? (
                      <Server className="h-4 w-4 shrink-0 text-claude-accent" />
                    ) : (
                      <KeyRound className="h-4 w-4 shrink-0 text-claude-accent" />
                    )}

                    {isCustom ? (
                      <input
                        value={prov.name}
                        onChange={(e) => handleUpdateProvider(prov.id, { name: e.target.value })}
                        className="min-w-0 max-w-[200px] rounded border border-transparent bg-transparent px-1 py-0.5 font-medium text-claude-text hover:border-claude-border focus:border-claude-accent focus:bg-claude-input focus:outline-none"
                      />
                    ) : (
                      <span className="truncate font-medium text-claude-text">{prov.name}</span>
                    )}

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        !prov.enabled
                          ? 'bg-claude-bg text-claude-textMuted'
                          : isReady
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-amber-500/15 text-amber-400'
                      }`}
                    >
                      {!prov.enabled
                        ? 'Disabled'
                        : isReady
                        ? `Ready · ${enabledCount} model`
                        : isCli
                        ? 'Setup CLI / OAuth'
                        : 'Key Required'}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-claude-textSecondary">
                      <input
                        type="checkbox"
                        checked={prov.enabled}
                        onChange={(e) =>
                          handleUpdateProvider(prov.id, { enabled: e.target.checked })
                        }
                        className="accent-claude-accent"
                      />
                      Enabled
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveProvider(prov.id)}
                      aria-label={`Remove provider ${prov.name}`}
                      title="Remove provider"
                      className="rounded-lg p-1 text-claude-textMuted hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="space-y-3 p-4">
                    {/* OpenCode CLI + OAuth Wizard */}
                    {isCli ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {/* Step 1: CLI Installation */}
                          <div className="rounded-xl border border-claude-border bg-claude-bg/50 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-claude-text">1. OpenCode CLI</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  cliStatus?.installed
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-amber-500/15 text-amber-400'
                                }`}
                              >
                                {cliStatus?.installed
                                  ? `Installed (${cliStatus.version})`
                                  : 'Not Installed'}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-claude-textMuted">
                              {cliStatus?.installed
                                ? 'Binary @opencode/cli terdeteksi di sistem.'
                                : 'Install @opencode/cli secara global via npm untuk menjalankan agent & OAuth.'}
                            </p>
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={cliBusy !== null}
                                onClick={() => handleInstallCli(prov.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-claude-accent px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-claude-accentHover disabled:opacity-50"
                              >
                                <Download className="h-3.5 w-3.5" />
                                {cliBusy === 'install'
                                  ? 'Installing CLI...'
                                  : cliStatus?.installed
                                  ? 'Reinstall / Update CLI'
                                  : 'Install CLI (@opencode/cli)'}
                              </button>
                            </div>
                          </div>

                          {/* Step 2: OAuth Sign In */}
                          <div className="rounded-xl border border-claude-border bg-claude-bg/50 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-claude-text">2. Akun &amp; OAuth Sign-In</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  cliStatus?.authenticated
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-amber-500/15 text-amber-400'
                                }`}
                              >
                                {cliStatus?.authenticated ? 'Signed In ✓' : 'Not Signed In'}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-[11px] text-claude-textMuted">
                              {cliStatus?.authenticated
                                ? `Akun: ${cliStatus.accounts.join(', ')}`
                                : 'Login via browser OAuth / wizard dengan `opencode auth login`.'}
                            </p>
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={cliBusy !== null || !cliStatus?.installed}
                                onClick={() => handleOAuth('login')}
                                className="inline-flex items-center gap-1 rounded-lg bg-claude-accent px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-claude-accentHover disabled:opacity-45"
                              >
                                <LogIn className="h-3 w-3" />
                                Sign In OAuth
                                <ExternalLink className="h-2.5 w-2.5 opacity-80" />
                              </button>
                              <button
                                type="button"
                                disabled={cliBusy !== null}
                                onClick={async () => {
                                  const st = await refreshCliStatus(true);
                                  if (st?.authenticated && st.models?.length) {
                                    handleUpdateProvider(prov.id, { models: st.models });
                                    setCliMessage(
                                      `Status diperbarui: ${st.accounts.length} akun aktif, ${st.models.length} model siap.`
                                    );
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2.5 py-1.5 text-[11px] text-claude-textSecondary hover:bg-claude-surfaceHover"
                              >
                                <RefreshCw
                                  className={`h-3 w-3 ${cliBusy === 'status' ? 'animate-spin' : ''}`}
                                />
                                Refresh Status
                              </button>
                              {cliStatus?.authenticated && (
                                <button
                                  type="button"
                                  disabled={cliBusy !== null}
                                  onClick={() => handleOAuth('logout')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2 py-1.5 text-[11px] text-red-400 hover:bg-red-500/10"
                                >
                                  <LogOut className="h-3 w-3" />
                                  Logout
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {cliMessage && (
                          <div className="rounded-lg border border-claude-border bg-claude-bg/60 px-3 py-2 text-[11px] text-claude-textSecondary">
                            {cliMessage}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleFetchModels(prov)}
                            disabled={st?.busy}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-claude-accent/40 bg-claude-accentSoft px-3 py-1.5 text-[11px] font-medium text-claude-accent hover:opacity-90 disabled:opacity-50"
                          >
                            <RefreshCw className={`h-3 w-3 ${st?.busy ? 'animate-spin' : ''}`} />
                            {st?.busy ? 'Syncing Models...' : '3. Sync Models from CLI'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setShowAdvancedCli((prev) => ({
                                ...prev,
                                [prov.id]: !prev[prov.id],
                              }))
                            }
                            className="text-[11px] text-claude-textMuted underline-offset-2 hover:text-claude-text hover:underline"
                          >
                            {showAdvancedCli[prov.id]
                              ? 'Hide Advanced CLI / Zen Key'
                              : 'Advanced: Binary Path / Direct API Key'}
                          </button>
                        </div>

                        {showAdvancedCli[prov.id] && (
                          <div className="space-y-2 rounded-xl border border-claude-border bg-claude-bg/40 p-3">
                            <div>
                              <label className="mb-1 block text-[11px] text-claude-textMuted">
                                OpenCode Binary Path
                              </label>
                              <input
                                value={opencodeBinaryPath}
                                onChange={(e) =>
                                  onChangeOpencodeConfig({ opencodeBinaryPath: e.target.value })
                                }
                                className="w-full rounded-lg border border-claude-border bg-claude-input px-2.5 py-1.5 font-mono text-[11px] text-claude-text"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-claude-textMuted">
                                Optional Zen API Key (jika diisi, bypass CLI &amp; pakai Direct API)
                              </label>
                              <input
                                type="password"
                                value={prov.apiKey}
                                onChange={(e) =>
                                  handleUpdateProvider(prov.id, { apiKey: e.target.value })
                                }
                                placeholder="Optional Zen API Key"
                                className="w-full rounded-lg border border-claude-border bg-claude-input px-2.5 py-1.5 font-mono text-xs text-claude-text"
                              />
                            </div>
                            <label className="flex items-center gap-2 text-[11px] text-claude-textSecondary">
                              <input
                                type="checkbox"
                                checked={useOpencodeCliPrimary}
                                onChange={(e) =>
                                  onChangeOpencodeConfig({ useOpencodeCliPrimary: e.target.checked })
                                }
                                className="accent-claude-accent"
                              />
                              Gunakan `opencode run` CLI sebagai jalur utama saat Zen API Key kosong
                            </label>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* API Key / Local / Custom Provider Form */
                      <div className="space-y-2">
                        {!isLocal && (
                          <div className="relative flex items-center">
                            <input
                              type={showSecrets[prov.id] ? 'text' : 'password'}
                              value={prov.apiKey}
                              onChange={(e) =>
                                handleUpdateProvider(prov.id, { apiKey: e.target.value })
                              }
                              placeholder={
                                PROVIDER_TEMPLATES.find((t) => t.templateId === prov.templateId)
                                  ?.apiKeyPlaceholder || 'API Key (sk-...)'
                              }
                              className="w-full rounded-lg border border-claude-border bg-claude-input py-1.5 pl-3 pr-9 font-mono text-xs text-claude-text focus:border-claude-accent focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowSecrets((prev) => ({
                                  ...prev,
                                  [prov.id]: !prev[prov.id],
                                }))
                              }
                              aria-label="Toggle API key visibility"
                              className="absolute right-2 rounded p-1 text-claude-textMuted hover:text-claude-text"
                            >
                              {showSecrets[prov.id] ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        )}

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={prov.baseUrl}
                            onChange={(e) =>
                              handleUpdateProvider(prov.id, { baseUrl: e.target.value })
                            }
                            placeholder="Base URL (e.g. https://api.openai.com/v1)"
                            className="min-w-0 flex-1 rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 font-mono text-[11px] text-claude-textSecondary focus:border-claude-accent focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={st?.busy}
                            onClick={() => handleFetchModels(prov)}
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-claude-accent/40 bg-claude-accentSoft px-3 py-1.5 text-[11px] font-medium text-claude-accent transition hover:opacity-90 disabled:opacity-50"
                          >
                            <RefreshCw className={`h-3 w-3 ${st?.busy ? 'animate-spin' : ''}`} />
                            {st?.busy ? 'Testing...' : 'Test & Fetch Models'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Fetch / Connection Status Banner */}
                    {st?.msg && (
                      <div
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] ${
                          st.ok
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-red-500/10 text-red-400'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{st.msg}</span>
                      </div>
                    )}

                    {/* Models List + Search + Add Custom Model */}
                    <div className="space-y-2 rounded-xl border border-claude-border bg-claude-bg/45 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-claude-textSecondary">
                          Models ({enabledCount}/{pModels.length} aktif)
                        </span>
                        <div className="flex items-center gap-2 text-[11px]">
                          {pModels.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateProvider(prov.id, {
                                    models: pModels.map((m) => ({ ...m, enabled: true })),
                                  })
                                }
                                className="text-claude-accent hover:underline"
                              >
                                Enable All
                              </button>
                              <span className="text-claude-textMuted">•</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateProvider(prov.id, {
                                    models: pModels.map((m) => ({ ...m, enabled: false })),
                                  })
                                }
                                className="text-claude-textMuted hover:text-claude-text hover:underline"
                              >
                                Disable All
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {pModels.length > 5 && (
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-2 h-3 w-3 text-claude-textMuted" />
                          <input
                            value={modelSearch[prov.id] || ''}
                            onChange={(e) =>
                              setModelSearch((prev) => ({ ...prev, [prov.id]: e.target.value }))
                            }
                            placeholder="Filter models..."
                            className="w-full rounded-lg border border-claude-border bg-claude-input py-1 pl-7 pr-2.5 text-[11px] text-claude-text"
                          />
                        </div>
                      )}

                      {filteredModels.length === 0 ? (
                        <div className="py-2 text-center text-[11px] text-claude-textMuted">
                          Belum ada model. Klik{' '}
                          <strong>{isCli ? 'Sync Models from CLI' : 'Test & Fetch Models'}</strong>{' '}
                          atau tambah manual di bawah.
                        </div>
                      ) : (
                        <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                          {filteredModels.map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-claude-border/60 bg-claude-surface/60 px-2.5 py-1.5"
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={m.enabled !== false}
                                  onChange={(e) => {
                                    const nextModels = pModels.map((item) =>
                                      item.id === m.id
                                        ? { ...item, enabled: e.target.checked }
                                        : item
                                    );
                                    handleUpdateProvider(prov.id, { models: nextModels });
                                  }}
                                  className="accent-claude-accent"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[11.5px] font-medium text-claude-text">
                                    {m.label}
                                  </div>
                                  <div className="truncate font-mono text-[10px] text-claude-textMuted">
                                    {prov.id}/{m.id}
                                  </div>
                                </div>
                              </label>
                              <div className="flex shrink-0 items-center gap-1">
                                {m.supportsImageGen && (
                                  <span className="rounded bg-claude-accentSoft px-1.5 py-0.5 text-[9px] font-medium text-claude-accent">
                                    IMG
                                  </span>
                                )}
                                {m.supportsThinking && (
                                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-claude-textMuted">
                                    Think
                                  </span>
                                )}
                                {m.isFree && (
                                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] text-emerald-400">
                                    FREE
                                  </span>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove model ${m.id}`}
                                  onClick={() =>
                                    handleUpdateProvider(prov.id, {
                                      models: pModels.filter((item) => item.id !== m.id),
                                    })
                                  }
                                  className="rounded p-1 text-claude-textMuted hover:text-red-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Inline Add Model Row */}
                      <div className="space-y-1.5 border-t border-claude-border/60 pt-2">
                        <div className="flex flex-col gap-1.5 sm:flex-row">
                          <input
                            value={form.id}
                            onChange={(e) =>
                              setNewModelForm((prev) => ({
                                ...prev,
                                [prov.id]: { ...form, id: e.target.value },
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleAddCustomModel(prov);
                            }}
                            placeholder="Add Model ID (e.g. gpt-4o, gemini-2.5-pro)"
                            className="min-w-0 flex-1 rounded-lg border border-claude-border bg-claude-input px-2.5 py-1 font-mono text-[11px] text-claude-text"
                          />
                          <input
                            value={form.label}
                            onChange={(e) =>
                              setNewModelForm((prev) => ({
                                ...prev,
                                [prov.id]: { ...form, label: e.target.value },
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleAddCustomModel(prov);
                            }}
                            placeholder="Display Name (optional)"
                            className="min-w-0 flex-1 rounded-lg border border-claude-border bg-claude-input px-2.5 py-1 text-[11px] text-claude-text"
                          />
                          <button
                            type="button"
                            disabled={!form.id.trim()}
                            onClick={() => handleAddCustomModel(prov)}
                            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-claude-border bg-claude-surface px-2.5 py-1 text-[11px] font-medium text-claude-text hover:bg-claude-surfaceHover disabled:opacity-40"
                          >
                            <Sparkles className="h-3 w-3 text-claude-accent" />
                            + Model
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-claude-textMuted">
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={form.vision}
                              onChange={(e) =>
                                setNewModelForm((prev) => ({
                                  ...prev,
                                  [prov.id]: { ...form, vision: e.target.checked },
                                }))
                              }
                              className="accent-claude-accent"
                            />
                            Vision
                          </label>
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={form.thinking}
                              onChange={(e) =>
                                setNewModelForm((prev) => ({
                                  ...prev,
                                  [prov.id]: { ...form, thinking: e.target.checked },
                                }))
                              }
                              className="accent-claude-accent"
                            />
                            Thinking
                          </label>
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={form.imageGen}
                              onChange={(e) =>
                                setNewModelForm((prev) => ({
                                  ...prev,
                                  [prov.id]: { ...form, imageGen: e.target.checked },
                                }))
                              }
                              className="accent-claude-accent"
                            />
                            Image Gen
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
