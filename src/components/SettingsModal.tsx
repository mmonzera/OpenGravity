import React, { useEffect, useMemo, useState } from 'react';
import { marked } from 'marked';
import {
  X,
  Cpu,
  KeyRound,
  Shield,
  Palette,
  CheckCircle2,
  Brain,
  Sparkles,
  Paintbrush,
  Plug,
  Trash2,
  Plus,
  RotateCcw,
  Wand2,
  ArrowDownCircle,
  RefreshCw,
  BarChart3,
  Download,
} from 'lucide-react';
import {
  AppInfo,
  AppSettings,
  MemoryItem,
  ModelOption,
  ProviderConfig,
  SkillItem,
  StyleItem,
  UpdateState,
  UsageSummary,
} from '../types';
import { ProvidersHubTab } from './ProvidersHubTab';

export type SettingsTab =
  | 'general'
  | 'capabilities'
  | 'styles'
  | 'skills'
  | 'usage'
  | 'providers'
  | 'connectors'
  | 'developer';

interface SettingsModalProps {
  settings: AppSettings;
  initialTab?: SettingsTab;
  appInfo: AppInfo | null;
  updateState: UpdateState | null;
  models: ModelOption[];
  opencodeHealth: { available: boolean; version: string; binaryPath: string };
  memories: MemoryItem[];
  skills: SkillItem[];
  styles: StyleItem[];
  onRefreshMemories: () => void;
  onRefreshSkills: () => void;
  onRefreshStyles: () => void;
  onOpenMcpModal: () => void;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onApplySettings?: (settings: AppSettings) => Promise<void> | void;
  onSave: (settings: AppSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  initialTab = 'general',
  appInfo,
  updateState,
  models,
  opencodeHealth,
  memories,
  skills,
  styles,
  onRefreshMemories,
  onRefreshSkills,
  onRefreshStyles,
  onOpenMcpModal,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onApplySettings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<AppSettings>(JSON.parse(JSON.stringify(settings)));
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  // Memory local UI
  const [newMemText, setNewMemText] = useState('');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editingMemText, setEditingMemText] = useState('');
  const [memError, setMemError] = useState('');

  // Styles local UI
  const [newStyleName, setNewStyleName] = useState('');
  const [newStyleInstructions, setNewStyleInstructions] = useState('');
  const [sampleText, setSampleText] = useState('');
  const [styleBusy, setStyleBusy] = useState(false);

  // Skills local UI
  const [newSkillPrompt, setNewSkillPrompt] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillBody, setSkillBody] = useState('');
  const [skillBusy, setSkillBusy] = useState(false);

  // Developer migration info
  const [migrationInfo, setMigrationInfo] = useState<{
    dbPath: string;
    hasBackup: boolean;
    migratedV1: boolean;
  } | null>(null);
  const [usageSummary, setUsageSummary] = useState<UsageSummary | null>(null);

  // Software update UI states
  const [releaseNotesTab, setReleaseNotesTab] = useState<'rendered' | 'raw'>('rendered');
  const [showFullNotes, setShowFullNotes] = useState(false);

  const renderedReleaseNotesHtml = useMemo(() => {
    const raw = String(updateState?.releaseNotes || '').trim();
    if (!raw) return '';
    try {
      return marked.parse(raw, { async: false, breaks: false, gfm: true }) as string;
    } catch {
      return raw;
    }
  }, [updateState?.releaseNotes]);

  const formatReleaseSubtitle = (st: UpdateState, info: AppInfo | null) => {
    const parts: string[] = [];
    const dateVal = st.releaseDate || (st.checkedAt ? new Date(st.checkedAt).toISOString() : '');
    if (dateVal) {
      const dt = new Date(dateVal);
      if (!Number.isNaN(dt.getTime())) {
        parts.push(
          `Released ${dt.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}`
        );
      }
    }
    if (typeof st.totalBytes === 'number' && st.totalBytes > 0) {
      parts.push(`${(st.totalBytes / (1024 * 1024)).toFixed(1)} MB`);
    }
    if (info?.platform) {
      const platLabel =
        info.platform === 'win32'
          ? 'Windows'
          : info.platform === 'darwin'
          ? 'macOS'
          : info.platform;
      parts.push(`${platLabel} ${info.arch || 'x64'}`);
    }
    return parts.join(' • ');
  };

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    window.openGravity.stateMigrationInfo().then(setMigrationInfo);
    window.openGravity.usageSummary().then(setUsageSummary).catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const commitProvidersDraft = (
    nextProviders: Record<string, ProviderConfig>,
    preferredDefaultModel?: string
  ) => {
    setDraft((prev) => {
      let nextDefault = prev.defaultModel;
      const curProv = nextDefault ? nextDefault.split('/')[0] : '';
      const stillHasDefault =
        curProv &&
        nextProviders[curProv]?.enabled &&
        (nextProviders[curProv]?.models || []).some(
          (m) => `${curProv}/${m.id}` === nextDefault && m.enabled !== false
        );
      if (!stillHasDefault) {
        nextDefault = preferredDefaultModel || '';
        if (!nextDefault) {
          for (const p of Object.values(nextProviders)) {
            if (!p?.enabled) continue;
            const fm = (p.models || []).find((m) => m.enabled !== false);
            if (fm) {
              nextDefault = `${p.id}/${fm.id}`;
              break;
            }
          }
        }
      }
      const nextDraft: AppSettings = {
        ...prev,
        defaultModel: nextDefault,
        providersV2Migrated: true,
        providers: nextProviders,
      };
      onApplySettings?.(nextDraft);
      return nextDraft;
    });
  };

  const handleAddMemory = async () => {
    if (!newMemText.trim()) return;
    setMemError('');
    try {
      await window.openGravity.memoryAdd({
        text: newMemText.trim(),
        scope: 'global',
        source: 'manual',
      });
      setNewMemText('');
      onRefreshMemories();
    } catch (e: any) {
      setMemError(e?.message || String(e));
    }
  };

  const handleSaveStyleFromSample = async () => {
    if (!sampleText.trim()) return;
    setStyleBusy(true);
    try {
      const instructions = await window.openGravity.stylesGenerateFromSample({
        sample: sampleText.trim(),
        model: draft.defaultModel,
      });
      if (instructions) setNewStyleInstructions(instructions);
    } finally {
      setStyleBusy(false);
    }
  };

  const handleSaveCustomStyle = async () => {
    if (!newStyleName.trim() || !newStyleInstructions.trim()) return;
    await window.openGravity.stylesSave({
      name: newStyleName.trim(),
      instructions: newStyleInstructions.trim(),
    });
    setNewStyleName('');
    setNewStyleInstructions('');
    setSampleText('');
    onRefreshStyles();
  };

  const handleGenerateSkill = async () => {
    if (!newSkillPrompt.trim()) return;
    setSkillBusy(true);
    try {
      const gen = await window.openGravity.skillsGenerate({
        description: newSkillPrompt.trim(),
        model: draft.defaultModel,
      });
      setSkillName(gen.name);
      setSkillDesc(gen.description);
      setSkillBody(gen.instructions);
    } finally {
      setSkillBusy(false);
    }
  };

  const handleSaveSkill = async () => {
    if (!skillName.trim() || !skillBody.trim()) return;
    await window.openGravity.skillsSave({
      name: skillName.trim(),
      description: skillDesc.trim() || skillName.trim(),
      instructions: skillBody.trim(),
    });
    setSkillName('');
    setSkillDesc('');
    setSkillBody('');
    setNewSkillPrompt('');
    onRefreshSkills();
  };

  const navTabs: Array<{ id: SettingsTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'general', label: 'General', icon: Palette },
    { id: 'capabilities', label: 'Capabilities', icon: Brain },
    { id: 'styles', label: 'Styles', icon: Paintbrush },
    { id: 'skills', label: 'Skills', icon: Sparkles },
    { id: 'usage', label: 'Usage & Tokens', icon: BarChart3 },
    { id: 'providers', label: 'Providers & Models', icon: KeyRound },
    { id: 'connectors', label: 'Connectors (MCP)', icon: Plug },
    { id: 'developer', label: 'Developer', icon: Cpu },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Settings"
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-claude-border px-6 py-4">
          <div className="font-serif text-xl font-medium text-claude-text">Settings</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Left Navigation */}
          <nav className="w-56 shrink-0 space-y-1 border-r border-claude-border bg-claude-bg/30 p-3 text-xs">
            {navTabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                    tab === item.id
                      ? 'bg-claude-surface font-medium text-claude-text'
                      : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${tab === item.id ? 'text-claude-accent' : 'text-claude-textMuted'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Content */}
          <div className="flex-1 overflow-y-auto bg-claude-bg p-6 text-xs">
            <div className="mx-auto max-w-2xl space-y-5">
              {tab === 'general' && (
                <>
                  <div className="space-y-4 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Profile &amp; Appearance</div>
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">Display Name</label>
                      <input
                        value={draft.userName}
                        onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-claude-textSecondary">Theme</label>
                      <div className="grid grid-cols-2 gap-3">
                        {(['dark', 'light'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setDraft({ ...draft, theme: t })}
                            className={`rounded-xl border p-3 text-left capitalize transition ${
                              draft.theme === t
                                ? 'border-claude-accent bg-claude-accentSoft font-medium text-claude-accent'
                                : 'border-claude-border bg-claude-bg/40 text-claude-textSecondary'
                            }`}
                          >
                            {t} Mode
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Defaults &amp; Shortcuts</div>
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">Default Model</label>
                      <select
                        value={draft.defaultModel}
                        onChange={(e) => setDraft({ ...draft, defaultModel: e.target.value })}
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      >
                        {models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label} ({m.id})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">
                        Global Quick Launcher Shortcut
                      </label>
                      <input
                        value={draft.spotlightShortcut}
                        onChange={(e) => setDraft({ ...draft, spotlightShortcut: e.target.value })}
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                      />
                    </div>
                  </div>

                  {/* Software Updates */}
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-claude-text">Software Updates</div>
                        <div className="mt-0.5 text-[11px] text-claude-textMuted">
                          OpenGravity v{appInfo?.version || updateState?.currentVersion || '1.1.0'}
                          {appInfo ? ` • ${appInfo.platform}/${appInfo.arch}` : ''}
                          {updateState?.mode ? ` • ${updateState.mode}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={updateState?.status === 'checking' || updateState?.status === 'downloading'}
                        onClick={onCheckUpdates}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-claude-borderStrong bg-claude-bg/40 px-3 py-1.5 text-xs font-medium text-claude-text hover:bg-claude-surfaceHover disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            updateState?.status === 'checking' ? 'animate-spin text-claude-accent' : ''
                          }`}
                        />
                        {updateState?.status === 'checking' ? 'Checking...' : 'Check for Updates'}
                      </button>
                    </div>

                    {updateState?.status === 'not-available' && (
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        You are on the latest version (v{updateState.currentVersion}).
                      </div>
                    )}

                    {updateState?.status === 'available' && (
                      <div className="space-y-3 rounded-2xl border border-claude-accent/35 bg-claude-accentSoft/45 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-claude-accent/20">
                              <span className="h-2 w-2 rounded-full bg-claude-accent" />
                            </span>
                            <div>
                              <div className="text-[13px] font-semibold text-claude-text">
                                New version v{updateState.latestVersion} is available
                              </div>
                              {formatReleaseSubtitle(updateState, appInfo) && (
                                <div className="mt-0.5 text-[11px] text-claude-textMuted">
                                  {formatReleaseSubtitle(updateState, appInfo)}
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={onDownloadUpdate}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-claude-accent px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-claude-accentHover"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download Update
                          </button>
                        </div>

                        {updateState.releaseNotes && (
                          <>
                            <div className="border-t border-claude-border" />
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-claude-textMuted">
                                WHAT&apos;S NEW
                              </span>
                              <div className="inline-flex items-center rounded-lg border border-claude-border bg-claude-bg/60 p-0.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => setReleaseNotesTab('rendered')}
                                  className={`rounded-md px-2.5 py-0.5 transition ${
                                    releaseNotesTab === 'rendered'
                                      ? 'bg-claude-surface font-medium text-claude-text shadow-sm'
                                      : 'text-claude-textMuted hover:text-claude-text'
                                  }`}
                                >
                                  Rendered
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReleaseNotesTab('raw')}
                                  className={`rounded-md px-2.5 py-0.5 transition ${
                                    releaseNotesTab === 'raw'
                                      ? 'bg-claude-surface font-medium text-claude-text shadow-sm'
                                      : 'text-claude-textMuted hover:text-claude-text'
                                  }`}
                                >
                                  Raw source
                                </button>
                              </div>
                            </div>

                            <div
                              className={`overflow-y-auto rounded-xl border border-claude-border bg-claude-surface p-3.5 ${
                                showFullNotes ? 'max-h-[420px]' : 'max-h-48'
                              }`}
                            >
                              {releaseNotesTab === 'rendered' ? (
                                <div
                                  className="og-release-notes"
                                  dangerouslySetInnerHTML={{ __html: renderedReleaseNotesHtml }}
                                />
                              ) : (
                                <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-claude-textSecondary">
                                  {updateState.releaseNotes}
                                </pre>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setShowFullNotes((v) => !v)}
                              className="text-xs font-medium text-claude-accent hover:underline"
                            >
                              {showFullNotes ? 'Show less' : 'Show full release notes'}
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {updateState?.status === 'downloading' && (
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-[11px] text-claude-textSecondary">
                          <span>Downloading v{updateState.latestVersion}...</span>
                          <span>{updateState.percent ?? 0}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-claude-bg">
                          <div
                            className="h-full bg-claude-accent transition-all duration-150"
                            style={{ width: `${updateState.percent ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {updateState?.status === 'downloaded' && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3">
                        <span className="text-xs font-medium text-emerald-400">
                          v{updateState.latestVersion} downloaded and ready to install.
                        </span>
                        <button
                          type="button"
                          onClick={onInstallUpdate}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-claude-accent px-3 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Restart &amp; Update
                        </button>
                      </div>
                    )}

                    {updateState?.status === 'error' && updateState.error && (
                      <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-400">
                        Update check failed: {updateState.error}
                      </div>
                    )}

                    <label className="flex items-center gap-2.5 pt-1">
                      <input
                        type="checkbox"
                        checked={draft.autoCheckUpdates !== false}
                        onChange={(e) =>
                          setDraft({ ...draft, autoCheckUpdates: e.target.checked })
                        }
                        className="accent-claude-accent"
                      />
                      <span className="text-claude-textSecondary">
                        Automatically check for updates on startup
                      </span>
                    </label>
                  </div>

                  {/* Tray & Desktop Notifications */}
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Window &amp; Notifications</div>
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.minimizeToTray)}
                        onChange={(e) =>
                          setDraft({ ...draft, minimizeToTray: e.target.checked })
                        }
                        className="accent-claude-accent"
                      />
                      <span className="text-claude-textSecondary">
                        Minimize to System Tray when closing window instead of quitting
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={draft.desktopNotifications !== false}
                        onChange={(e) =>
                          setDraft({ ...draft, desktopNotifications: e.target.checked })
                        }
                        className="accent-claude-accent"
                      />
                      <span className="text-claude-textSecondary">
                        Send native desktop notification when replies complete in the background
                      </span>
                    </label>
                  </div>
                </>
              )}

              {tab === 'capabilities' && (
                <>
                  {/* Thinking & Agent Defaults */}
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Reasoning &amp; Harness</div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-claude-textSecondary">Default Thinking Level</label>
                        <select
                          value={draft.defaultThinking}
                          onChange={(e) =>
                            setDraft({ ...draft, defaultThinking: e.target.value as any })
                          }
                          className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                        >
                          <option value="off">Off</option>
                          <option value="low">Low</option>
                          <option value="med">Medium</option>
                          <option value="high">High</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-claude-textSecondary">Default Agent Mode</label>
                        <select
                          value={draft.defaultAgentMode}
                          onChange={(e) =>
                            setDraft({ ...draft, defaultAgentMode: e.target.value as any })
                          }
                          className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                        >
                          <option value="chat">Chat + Artifacts</option>
                          <option value="harness-ask">Agent Harness (Ask)</option>
                          <option value="harness-auto">Agent Harness (Auto)</option>
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center gap-2.5 pt-1">
                      <input
                        type="checkbox"
                        checked={draft.autoApproveSafeTools}
                        onChange={(e) =>
                          setDraft({ ...draft, autoApproveSafeTools: e.target.checked })
                        }
                        className="accent-claude-accent"
                      />
                      <span className="text-claude-textSecondary">
                        Auto-approve read-only tools inside active workspace
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={draft.autoCompactContext !== false}
                        onChange={(e) =>
                          setDraft({ ...draft, autoCompactContext: e.target.checked })
                        }
                        className="accent-claude-accent"
                      />
                      <span className="text-claude-textSecondary">
                        Auto-compact older conversation messages when context exceeds 85%
                      </span>
                    </label>
                  </div>

                  {/* Web Search Settings */}
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Web Search &amp; Fetch</div>
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">Search Provider</label>
                      <select
                        value={draft.webSearchProvider}
                        onChange={(e) =>
                          setDraft({ ...draft, webSearchProvider: e.target.value as any })
                        }
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      >
                        <option value="duckduckgo">DuckDuckGo HTML (No API Key)</option>
                        <option value="searxng">SearXNG (Self-hosted)</option>
                        <option value="brave">Brave Search API</option>
                        <option value="tavily">Tavily Search API</option>
                      </select>
                    </div>
                    {draft.webSearchProvider === 'searxng' && (
                      <input
                        value={draft.searxngUrl}
                        onChange={(e) => setDraft({ ...draft, searxngUrl: e.target.value })}
                        placeholder="http://localhost:8080"
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                      />
                    )}
                    {draft.webSearchProvider === 'brave' && (
                      <input
                        type="password"
                        value={draft.braveApiKey}
                        onChange={(e) => setDraft({ ...draft, braveApiKey: e.target.value })}
                        placeholder="Brave Search API Key"
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                      />
                    )}
                    {draft.webSearchProvider === 'tavily' && (
                      <input
                        type="password"
                        value={draft.tavilyApiKey}
                        onChange={(e) => setDraft({ ...draft, tavilyApiKey: e.target.value })}
                        placeholder="Tavily API Key (tvly-...)"
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                      />
                    )}
                  </div>

                  {/* Voice Dictation & Speech */}
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Voice Dictation &amp; Speech (Wave 3)</div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-claude-textSecondary">Speech Language</label>
                        <select
                          value={draft.voiceLanguage || 'id-ID'}
                          onChange={(e) => setDraft({ ...draft, voiceLanguage: e.target.value })}
                          className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                        >
                          <option value="id-ID">Indonesian (id-ID)</option>
                          <option value="en-US">English US (en-US)</option>
                          <option value="en-GB">English UK (en-GB)</option>
                          <option value="ja-JP">Japanese (ja-JP)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-claude-textSecondary">Whisper STT Model (optional)</label>
                        <input
                          value={draft.voiceSttModel || 'whisper-1'}
                          onChange={(e) => setDraft({ ...draft, voiceSttModel: e.target.value })}
                          placeholder="whisper-1 or whisper-large-v3"
                          className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                        />
                      </div>
                    </div>
                    <input
                      value={draft.voiceSttUrl || ''}
                      onChange={(e) => setDraft({ ...draft, voiceSttUrl: e.target.value })}
                      placeholder="Optional Whisper STT URL (e.g., https://api.groq.com/openai/v1/audio/transcriptions)"
                      className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                    />
                    <input
                      type="password"
                      value={draft.voiceSttApiKey || ''}
                      onChange={(e) => setDraft({ ...draft, voiceSttApiKey: e.target.value })}
                      placeholder="Optional STT API Key (defaults to OpenAI key if URL omitted)"
                      className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                    />
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.voiceAutoSpeak)}
                        onChange={(e) => setDraft({ ...draft, voiceAutoSpeak: e.target.checked })}
                        className="accent-claude-accent"
                      />
                      <span className="text-claude-textSecondary">
                        Enable Voice Mode (auto-read completed assistant replies aloud) by default
                      </span>
                    </label>
                  </div>

                  {/* Artifact Sharing (GitHub Gist) */}
                  <div className="space-y-2 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Artifact Publishing</div>
                    <input
                      type="password"
                      value={draft.githubGistToken || ''}
                      onChange={(e) => setDraft({ ...draft, githubGistToken: e.target.value })}
                      placeholder="GitHub Personal Access Token (gist scope) for Publish to Gist"
                      className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                    />
                  </div>

                  {/* Memory Management */}
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-claude-text">Long-Term Memory</div>
                        <div className="text-[11px] text-claude-textMuted">
                          Injects relevant saved facts across chats using SQLite FTS5 BM25.
                        </div>
                      </div>
                      <label className="flex items-center gap-1.5 text-claude-textSecondary">
                        <input
                          type="checkbox"
                          checked={draft.memoryEnabled}
                          onChange={(e) =>
                            setDraft({ ...draft, memoryEnabled: e.target.checked })
                          }
                          className="accent-claude-accent"
                        />
                        Enabled
                      </label>
                    </div>

                    <div className="flex gap-2">
                      <input
                        value={newMemText}
                        onChange={(e) => setNewMemText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddMemory()}
                        placeholder="Add a durable preference or fact (e.g. Prefers TypeScript)..."
                        className="flex-1 rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      />
                      <button
                        type="button"
                        onClick={handleAddMemory}
                        className="rounded-xl bg-claude-accent px-3 py-2 text-xs font-medium text-white hover:bg-claude-accentHover"
                      >
                        <Plus className="inline h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                    {memError && <div className="text-[11px] text-red-400">{memError}</div>}

                    <div className="max-h-56 space-y-1.5 overflow-y-auto">
                      {memories.length === 0 ? (
                        <div className="py-3 text-center text-claude-textMuted">
                          No memories stored yet.
                        </div>
                      ) : (
                        memories.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-start justify-between gap-2 rounded-lg border border-claude-border bg-claude-bg/40 p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              {editingMemId === m.id ? (
                                <div className="flex gap-1.5">
                                  <input
                                    autoFocus
                                    value={editingMemText}
                                    onChange={(e) => setEditingMemText(e.target.value)}
                                    className="flex-1 rounded border border-claude-accent bg-claude-input px-2 py-1 text-xs text-claude-text"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await window.openGravity.memoryUpdate(m.id, editingMemText);
                                      setEditingMemId(null);
                                      onRefreshMemories();
                                    }}
                                    className="rounded bg-claude-accent px-2 py-1 text-[11px] text-white"
                                  >
                                    Save
                                  </button>
                                </div>
                              ) : (
                                <div
                                  onClick={() => {
                                    setEditingMemId(m.id);
                                    setEditingMemText(m.text);
                                  }}
                                  className={`cursor-pointer text-xs ${
                                    m.disabled
                                      ? 'line-through text-claude-textMuted'
                                      : 'text-claude-text'
                                  }`}
                                >
                                  {m.text}
                                </div>
                              )}
                              <div className="mt-1 flex items-center gap-2 text-[10px] text-claude-textMuted">
                                <span className="uppercase">{m.scope}</span>
                                <span>•</span>
                                <span>{m.source}</span>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <input
                                type="checkbox"
                                aria-label={`Toggle memory ${m.text}`}
                                checked={!m.disabled}
                                onChange={async (e) => {
                                  await window.openGravity.memoryToggle(m.id, !e.target.checked);
                                  onRefreshMemories();
                                }}
                                className="accent-claude-accent"
                              />
                              <button
                                type="button"
                                aria-label="Delete memory"
                                onClick={async () => {
                                  await window.openGravity.memoryDelete(m.id);
                                  onRefreshMemories();
                                }}
                                className="rounded p-1 text-claude-textMuted hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}

              {tab === 'styles' && (
                <>
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Response Styles</div>
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">Default Style</label>
                      <select
                        value={draft.defaultStyleId}
                        onChange={(e) => setDraft({ ...draft, defaultStyleId: e.target.value })}
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      >
                        {styles.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2 pt-2">
                      {styles.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-claude-border bg-claude-bg/40 p-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 font-medium text-claude-text">
                              <span>{st.name}</span>
                              {st.builtin && (
                                <span className="rounded bg-claude-surface px-1.5 py-0.5 text-[10px] text-claude-textMuted">
                                  Preset
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-claude-textMuted">
                              {st.instructions}
                            </p>
                          </div>
                          {!st.builtin && (
                            <button
                              type="button"
                              aria-label={`Delete style ${st.name}`}
                              onClick={async () => {
                                await window.openGravity.stylesDelete(st.id);
                                onRefreshStyles();
                              }}
                              className="rounded p-1 text-claude-textMuted hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Create Custom Style</div>
                    <input
                      value={newStyleName}
                      onChange={(e) => setNewStyleName(e.target.value)}
                      placeholder="Style name (e.g., Executive Brief)"
                      className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    />
                    <div className="space-y-2 rounded-lg border border-claude-border bg-claude-bg/40 p-3">
                      <div className="text-[11px] font-medium text-claude-textSecondary">
                        Optional: Generate instructions from a sample writing snippet
                      </div>
                      <textarea
                        rows={2}
                        value={sampleText}
                        onChange={(e) => setSampleText(e.target.value)}
                        placeholder="Paste a paragraph whose tone & formatting you want to mimic..."
                        className="w-full rounded-lg border border-claude-border bg-claude-input p-2 text-xs text-claude-text"
                      />
                      <button
                        type="button"
                        disabled={styleBusy || !sampleText.trim()}
                        onClick={handleSaveStyleFromSample}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-claude-border px-3 py-1 text-[11px] font-medium text-claude-text hover:bg-claude-surfaceHover disabled:opacity-40"
                      >
                        <Wand2 className="h-3 w-3 text-claude-accent" />
                        {styleBusy ? 'Analyzing...' : 'Create from sample text'}
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={newStyleInstructions}
                      onChange={(e) => setNewStyleInstructions(e.target.value)}
                      placeholder="Directives for the assistant..."
                      className="w-full rounded-xl border border-claude-border bg-claude-input p-3 text-xs text-claude-text"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveCustomStyle}
                        className="rounded-xl bg-claude-accent px-4 py-1.5 text-xs font-medium text-white hover:bg-claude-accentHover"
                      >
                        Save Custom Style
                      </button>
                    </div>
                  </div>
                </>
              )}

              {tab === 'skills' && (
                <>
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">
                      Installed Skills (~/.opengravity/skills)
                    </div>
                    <div className="text-[11px] text-claude-textMuted">
                      Only skill names and short descriptions are indexed in the system prompt; full instructions load on demand via <code>load_skill</code>.
                    </div>
                    <div className="space-y-2">
                      {skills.map((sk) => (
                        <div
                          key={sk.name}
                          className="flex items-start justify-between gap-3 rounded-lg border border-claude-border bg-claude-bg/40 p-3"
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-semibold text-claude-text">{sk.name}</div>
                            <div className="mt-0.5 text-[11px] text-claude-textMuted">
                              {sk.description}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <input
                              type="checkbox"
                              aria-label={`Enable skill ${sk.name}`}
                              checked={sk.enabled}
                              onChange={async (e) => {
                                await window.openGravity.skillsToggle(sk.name, e.target.checked);
                                onRefreshSkills();
                              }}
                              className="accent-claude-accent"
                            />
                            <button
                              type="button"
                              aria-label={`Delete skill ${sk.name}`}
                              onClick={async () => {
                                await window.openGravity.skillsDelete(sk.name);
                                onRefreshSkills();
                              }}
                              className="rounded p-1 text-claude-textMuted hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-sm font-medium text-claude-text">Create Skill</div>
                    <div className="flex gap-2">
                      <input
                        value={newSkillPrompt}
                        onChange={(e) => setNewSkillPrompt(e.target.value)}
                        placeholder="Describe a workflow to turn into a SKILL.md..."
                        className="flex-1 rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      />
                      <button
                        type="button"
                        disabled={skillBusy || !newSkillPrompt.trim()}
                        onClick={handleGenerateSkill}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-claude-border px-3 py-2 text-xs font-medium text-claude-text hover:bg-claude-surfaceHover disabled:opacity-40"
                      >
                        <Wand2 className="h-3.5 w-3.5 text-claude-accent" />
                        {skillBusy ? 'Drafting...' : 'Draft with AI'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={skillName}
                        onChange={(e) => setSkillName(e.target.value)}
                        placeholder="kebab-case-name"
                        className="rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                      />
                      <input
                        value={skillDesc}
                        onChange={(e) => setSkillDesc(e.target.value)}
                        placeholder="One-sentence trigger description"
                        className="rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      />
                    </div>
                    <textarea
                      rows={5}
                      value={skillBody}
                      onChange={(e) => setSkillBody(e.target.value)}
                      placeholder="SKILL.md markdown instructions..."
                      className="w-full rounded-xl border border-claude-border bg-claude-input p-3 font-mono text-xs text-claude-text"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveSkill}
                        className="rounded-xl bg-claude-accent px-4 py-1.5 text-xs font-medium text-white hover:bg-claude-accentHover"
                      >
                        Save Skill
                      </button>
                    </div>
                  </div>
                </>
              )}

              {tab === 'usage' && (
                <div className="space-y-4">
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-claude-text">
                          Estimated Token Usage &amp; Telemetry
                        </div>
                        <div className="mt-0.5 text-[11px] text-claude-textMuted">
                          Local token estimates across OpenCode Go CLI &amp; Direct API turns.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const cleared = await window.openGravity.usageClear();
                          setUsageSummary(cleared);
                        }}
                        className="rounded-lg border border-claude-border px-2.5 py-1 text-[11px] text-claude-textSecondary hover:bg-claude-surfaceHover"
                      >
                        Clear Logs
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-lg border border-claude-border bg-claude-bg/50 p-3">
                        <div className="text-[10px] text-claude-textMuted">Total Turns</div>
                        <div className="mt-1 text-base font-semibold text-claude-text">
                          {usageSummary?.totalTurns ?? 0}
                        </div>
                      </div>
                      <div className="rounded-lg border border-claude-border bg-claude-bg/50 p-3">
                        <div className="text-[10px] text-claude-textMuted">Input Tokens</div>
                        <div className="mt-1 text-base font-semibold text-claude-text">
                          {(usageSummary?.totalPromptTokens ?? 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="rounded-lg border border-claude-border bg-claude-bg/50 p-3">
                        <div className="text-[10px] text-claude-textMuted">Output Tokens</div>
                        <div className="mt-1 text-base font-semibold text-claude-text">
                          {(usageSummary?.totalCompletionTokens ?? 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="rounded-lg border border-claude-border bg-claude-bg/50 p-3">
                        <div className="text-[10px] text-claude-textMuted">Total Tokens</div>
                        <div className="mt-1 text-base font-semibold text-claude-accent">
                          {(usageSummary?.totalTokens ?? 0).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="text-xs font-medium text-claude-text">Breakdown by Model</div>
                    {!usageSummary?.byModel?.length ? (
                      <div className="py-4 text-center text-claude-textMuted">
                        No usage recorded yet.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {usageSummary.byModel.map((row) => (
                          <div
                            key={row.model}
                            className="flex items-center justify-between rounded-lg border border-claude-border bg-claude-bg/40 px-3 py-2"
                          >
                            <div>
                              <div className="font-mono text-xs text-claude-text">{row.model}</div>
                              <div className="text-[10px] text-claude-textMuted">
                                {row.turns} turns
                              </div>
                            </div>
                            <div className="text-right font-mono text-[11px] text-claude-textSecondary">
                              {row.totalTokens.toLocaleString()} tok
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'providers' && (
                <ProvidersHubTab
                  providers={draft.providers || {}}
                  opencodeBinaryPath={draft.opencodeBinaryPath}
                  useOpencodeCliPrimary={draft.useOpencodeCliPrimary !== false}
                  onChangeOpencodeConfig={(patch) =>
                    setDraft((prev) => {
                      const nextDraft = { ...prev, ...patch };
                      onApplySettings?.(nextDraft);
                      return nextDraft;
                    })
                  }
                  onCommitProviders={commitProvidersDraft}
                />
              )}

              {tab === 'connectors' && (
                <div className="space-y-4 rounded-xl border border-claude-border bg-claude-surface p-5">
                  <div className="text-sm font-medium text-claude-text">
                    MCP Connectors &amp; 1MCP Unified Hub
                  </div>
                  <p className="text-xs leading-relaxed text-claude-textMuted">
                    Manage active STDIO gateways (`local-mcp`, `1mcp`) synced with <code>opencode.json</code>, or toggle bundled MCP sub-servers inside your 1MCP Hub.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMcpModal();
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-claude-accent px-4 py-2 text-xs font-medium text-white hover:bg-claude-accentHover"
                  >
                    <Plug className="h-3.5 w-3.5" />
                    Open MCP Host &amp; 1MCP Hub Manager
                  </button>
                </div>
              )}

              {tab === 'developer' && (
                <>
                  <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-claude-text">OpenCode CLI Bridge</div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                          opencodeHealth.available
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {opencodeHealth.available ? opencodeHealth.version : 'Not detected'}
                      </span>
                    </div>
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">OpenCode Binary Path</label>
                      <input
                        value={draft.opencodeBinaryPath}
                        onChange={(e) => setDraft({ ...draft, opencodeBinaryPath: e.target.value })}
                        className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                      />
                    </div>
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={draft.useOpencodeCliPrimary}
                        onChange={(e) =>
                          setDraft({ ...draft, useOpencodeCliPrimary: e.target.checked })
                        }
                        className="accent-claude-accent"
                      />
                      <span className="text-claude-textSecondary">
                        Prefer OpenCode CLI (`opencode run --format json`) when no API key overrides
                      </span>
                    </label>
                  </div>

                  {migrationInfo && (
                    <div className="space-y-2 rounded-xl border border-claude-border bg-claude-surface p-4">
                      <div className="flex items-center gap-2 font-medium text-claude-text">
                        <Shield className="h-4 w-4 text-claude-accent" />
                        SQLite Storage &amp; Migration
                      </div>
                      <div className="break-all font-mono text-[11px] text-claude-textMuted">
                        DB: {migrationInfo.dbPath}
                      </div>
                      {migrationInfo.hasBackup && (
                        <button
                          type="button"
                          onClick={async () => {
                            await window.openGravity.stateRollbackMigration();
                            window.location.reload();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-claude-border px-3 py-1.5 text-xs text-claude-textSecondary hover:bg-claude-surfaceHover"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore from state.json.bak
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 border-t border-claude-border px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-claude-border px-4 py-1.5 text-xs text-claude-textSecondary hover:bg-claude-surfaceHover"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-xl bg-claude-accent px-4 py-1.5 text-xs font-medium text-white hover:bg-claude-accentHover"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};
