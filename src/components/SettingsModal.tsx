import React, { useState } from 'react';
import { X, Cpu, KeyRound, Shield, Palette, CheckCircle2 } from 'lucide-react';
import { AppSettings, ModelOption, ProviderId } from '../types';

interface SettingsModalProps {
  settings: AppSettings;
  models: ModelOption[];
  opencodeHealth: { available: boolean; version: string; binaryPath: string };
  onSave: (settings: AppSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  models,
  opencodeHealth,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<AppSettings>(JSON.parse(JSON.stringify(settings)));
  const [tab, setTab] = useState<'opencode' | 'providers' | 'harness' | 'appearance'>('opencode');

  const updateProvider = (id: ProviderId, patch: Partial<AppSettings['providers'][ProviderId]>) => {
    setDraft((prev) => ({
      ...prev,
      providers: {
        ...prev.providers,
        [id]: { ...prev.providers[id], ...patch },
      },
    }));
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[80vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-claude-border px-5 py-3.5">
          <div className="font-serif text-lg font-medium text-claude-text">Settings</div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Tabs */}
          <div className="w-48 shrink-0 space-y-1 border-r border-claude-border bg-claude-bg/40 p-3 text-xs">
            <button
              type="button"
              onClick={() => setTab('opencode')}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left ${
                tab === 'opencode'
                  ? 'bg-claude-accentSoft font-medium text-claude-accent'
                  : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" /> OpenCode Go
            </button>
            <button
              type="button"
              onClick={() => setTab('providers')}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left ${
                tab === 'providers'
                  ? 'bg-claude-accentSoft font-medium text-claude-accent'
                  : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" /> API Providers
            </button>
            <button
              type="button"
              onClick={() => setTab('harness')}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left ${
                tab === 'harness'
                  ? 'bg-claude-accentSoft font-medium text-claude-accent'
                  : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
              }`}
            >
              <Shield className="h-3.5 w-3.5" /> Agent Harness
            </button>
            <button
              type="button"
              onClick={() => setTab('appearance')}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left ${
                tab === 'appearance'
                  ? 'bg-claude-accentSoft font-medium text-claude-accent'
                  : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
              }`}
            >
              <Palette className="h-3.5 w-3.5" /> Appearance & Profile
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
            {tab === 'opencode' && (
              <>
                <div className="rounded-xl border border-claude-border bg-claude-surface p-4">
                  <div className="flex items-center justify-between">
                    <div className="font-medium text-claude-text">OpenCode Go CLI Bridge</div>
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
                  <div className="mt-1 font-mono text-[11px] text-claude-textMuted">
                    {opencodeHealth.binaryPath}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-claude-textSecondary">
                    OpenCode Binary Path
                  </label>
                  <input
                    value={draft.opencodeBinaryPath}
                    onChange={(e) => setDraft({ ...draft, opencodeBinaryPath: e.target.value })}
                    className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium text-claude-textSecondary">
                    Default Model
                  </label>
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

                <label className="flex items-center gap-2.5 rounded-xl border border-claude-border bg-claude-surface p-3">
                  <input
                    type="checkbox"
                    checked={draft.useOpencodeCliPrimary}
                    onChange={(e) =>
                      setDraft({ ...draft, useOpencodeCliPrimary: e.target.checked })
                    }
                    className="accent-claude-accent"
                  />
                  <div>
                    <div className="font-medium text-claude-text">
                      Prefer OpenCode Go CLI (`opencode run --format json`)
                    </div>
                    <div className="text-[11px] text-claude-textMuted">
                      Uses your authenticated OpenCode Go session &amp; tools automatically when no override API key is entered.
                    </div>
                  </div>
                </label>
              </>
            )}

            {tab === 'providers' && (
              <div className="space-y-3">
                {Object.values(draft.providers).map((p) => (
                  <div
                    key={p.id}
                    className="space-y-2 rounded-xl border border-claude-border bg-claude-surface p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-claude-text">{p.name}</span>
                      <label className="flex items-center gap-1.5 text-[11px] text-claude-textSecondary">
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          onChange={(e) => updateProvider(p.id, { enabled: e.target.checked })}
                          className="accent-claude-accent"
                        />
                        Enabled
                      </label>
                    </div>
                    <input
                      type="password"
                      value={p.apiKey}
                      onChange={(e) => updateProvider(p.id, { apiKey: e.target.value })}
                      placeholder={
                        p.id === 'opencode-go'
                          ? 'Optional (leave empty to use `opencode auth` CLI)'
                          : 'API Key (sk-...)'
                      }
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 font-mono text-xs text-claude-text"
                    />
                    <input
                      type="text"
                      value={p.baseUrl}
                      onChange={(e) => updateProvider(p.id, { baseUrl: e.target.value })}
                      placeholder="Base URL"
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 font-mono text-[11px] text-claude-textSecondary"
                    />
                  </div>
                ))}
              </div>
            )}

            {tab === 'harness' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block font-medium text-claude-textSecondary">
                    Default Agent Mode
                  </label>
                  <select
                    value={draft.defaultAgentMode}
                    onChange={(e) =>
                      setDraft({ ...draft, defaultAgentMode: e.target.value as any })
                    }
                    className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                  >
                    <option value="chat">Chat + Artifacts</option>
                    <option value="harness-ask">Agent Harness (Ask Permission)</option>
                    <option value="harness-auto">Agent Harness (Auto-Approve)</option>
                  </select>
                </div>

                <label className="flex items-center gap-2.5 rounded-xl border border-claude-border bg-claude-surface p-3">
                  <input
                    type="checkbox"
                    checked={draft.autoApproveSafeTools}
                    onChange={(e) =>
                      setDraft({ ...draft, autoApproveSafeTools: e.target.checked })
                    }
                    className="accent-claude-accent"
                  />
                  <div>
                    <div className="font-medium text-claude-text">
                      Auto-approve read-only workspace tools
                    </div>
                    <div className="text-[11px] text-claude-textMuted">
                      Automatically allows `read_file`, `list_directory`, and `search_files` without interrupting you.
                    </div>
                  </div>
                </label>

                <div>
                  <label className="mb-1 block font-medium text-claude-textSecondary">
                    Global Quick Launcher Shortcut
                  </label>
                  <input
                    value={draft.spotlightShortcut}
                    onChange={(e) => setDraft({ ...draft, spotlightShortcut: e.target.value })}
                    className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                  />
                </div>
              </div>
            )}

            {tab === 'appearance' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block font-medium text-claude-textSecondary">
                    Display Name
                  </label>
                  <input
                    value={draft.userName}
                    onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
                    className="w-full rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-claude-textSecondary">Theme</label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['dark', 'light'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setDraft({ ...draft, theme: t })}
                        className={`rounded-xl border p-3 text-left capitalize transition ${
                          draft.theme === t
                            ? 'border-claude-accent bg-claude-accentSoft font-medium text-claude-accent'
                            : 'border-claude-border bg-claude-surface text-claude-textSecondary'
                        }`}
                      >
                        Claude {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 border-t border-claude-border px-5 py-3">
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
