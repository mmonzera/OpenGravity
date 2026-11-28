import React, { useEffect, useState } from 'react';
import {
  X,
  Plug,
  RefreshCw,
  Play,
  Square,
  Plus,
  Wrench,
  CheckCircle2,
  AlertCircle,
  Layers,
  Power,
  Sparkles,
  Store,
  Search,
  PackagePlus,
} from 'lucide-react';
import { McpRegistryEntry, McpServerConfig, OneMcpHubState, OneMcpPreset } from '../types';

interface McpManagerModalProps {
  servers: McpServerConfig[];
  onRefresh: () => void;
  onServersUpdated: (servers: McpServerConfig[]) => void;
  onClose: () => void;
}

export const McpManagerModal: React.FC<McpManagerModalProps> = ({
  servers,
  onRefresh,
  onServersUpdated,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'gateways' | 'hub' | 'marketplace'>('gateways');
  const [selectedName, setSelectedName] = useState<string>(servers[0]?.name || '');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCmd, setNewCmd] = useState('');
  const [newArgs, setNewArgs] = useState('');
  const [testToolName, setTestToolName] = useState('');
  const [testArgsJson, setTestArgsJson] = useState('{}');
  const [testResult, setTestResult] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  // 1MCP Hub State
  const [hubState, setHubState] = useState<OneMcpHubState | null>(null);
  const [showHubAddForm, setShowHubAddForm] = useState(false);
  const [hubName, setHubName] = useState('');
  const [hubCmd, setHubCmd] = useState('');
  const [hubArgs, setHubArgs] = useState('');
  const [hubTags, setHubTags] = useState('');
  const [pendingPreset, setPendingPreset] = useState<OneMcpPreset | null>(null);
  const [presetEnvValues, setPresetEnvValues] = useState<Record<string, string>>({});

  // Marketplace & .mcpb State
  const [registryQuery, setRegistryQuery] = useState('');
  const [registryResults, setRegistryResults] = useState<McpRegistryEntry[]>([]);
  const [registryLoading, setRegistryLoading] = useState(false);
  const [pendingRegistryItem, setPendingRegistryItem] = useState<McpRegistryEntry | null>(null);
  const [registryEnvValues, setRegistryEnvValues] = useState<Record<string, string>>({});
  const [bundleNotice, setBundleNotice] = useState('');

  const selected = servers.find((s) => s.name === selectedName);

  const loadHub = async () => {
    const state = await window.openGravity.mcpListHub();
    setHubState(state);
  };

  const searchMarketplace = async (q = registryQuery) => {
    setRegistryLoading(true);
    try {
      const list = await window.openGravity.mcpSearchRegistry(q);
      setRegistryResults(list || []);
    } finally {
      setRegistryLoading(false);
    }
  };

  const handleInstallBundle = async () => {
    setBundleNotice('');
    setBusy('bundle');
    try {
      const res = await window.openGravity.mcpInstallBundle();
      if (!res?.canceled) {
        if (res?.hubState) setHubState(res.hubState);
        setBundleNotice(`Installed "${res.installedName}" into 1MCP Hub!`);
      }
    } catch (e: any) {
      setBundleNotice(`Bundle error: ${e?.message || String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const handleInstallRegistryEntry = async (entry: McpRegistryEntry, envOverrides?: Record<string, string>) => {
    if (entry.envKeys && entry.envKeys.length > 0 && !envOverrides) {
      setPendingRegistryItem(entry);
      const init: Record<string, string> = {};
      entry.envKeys.forEach((k) => {
        init[k.key] = '';
      });
      setRegistryEnvValues(init);
      return;
    }
    setBusy(`reg:${entry.id}`);
    try {
      const next = await window.openGravity.mcpAddHubServer({
        name: entry.name,
        type: entry.url ? 'http' : 'stdio',
        url: entry.url,
        command: entry.command,
        args: entry.args,
        env: envOverrides,
        tags: ['registry', entry.installType],
      });
      setHubState(next);
      setPendingRegistryItem(null);
      setRegistryEnvValues({});
      setBundleNotice(`Added "${entry.name}" to 1MCP Hub!`);
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    loadHub();
  }, []);

  useEffect(() => {
    if (!selectedName && servers.length > 0) {
      setSelectedName(servers[0].name);
    }
  }, [servers, selectedName]);

  const handleConnect = async (name: string) => {
    setBusy(name);
    try {
      await window.openGravity.mcpConnect(name);
      const updated = await window.openGravity.mcpListServers();
      onServersUpdated(updated);
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async (name: string) => {
    setBusy(name);
    try {
      await window.openGravity.mcpDisconnect(name);
      const updated = await window.openGravity.mcpListServers();
      onServersUpdated(updated);
    } finally {
      setBusy(null);
    }
  };

  const handleAddServer = async () => {
    if (!newName.trim() || !newCmd.trim()) return;
    const updated = await window.openGravity.mcpAddServer({
      name: newName.trim(),
      command: newCmd.trim(),
      args: newArgs.trim() ? newArgs.trim().split(/\s+/) : [],
    });
    onServersUpdated(updated);
    setSelectedName(newName.trim());
    setNewName('');
    setNewCmd('');
    setNewArgs('');
    setShowAddForm(false);
  };

  const handleTestTool = async () => {
    if (!selected || !testToolName) return;
    setTestResult('Running...');
    try {
      const parsed = JSON.parse(testArgsJson || '{}');
      const out = await window.openGravity.mcpCallTool(selected.name, testToolName, parsed);
      setTestResult(out);
    } catch (err: any) {
      setTestResult(`Error: ${err?.message || String(err)}`);
    }
  };

  const handleToggleHubServer = async (name: string, currentlyDisabled: boolean) => {
    setBusy(`hub:${name}`);
    try {
      const next = await window.openGravity.mcpToggleHubServer(name, !currentlyDisabled);
      setHubState(next);
    } finally {
      setBusy(null);
    }
  };

  const handleAddHubServer = async () => {
    if (!hubName.trim() || !hubCmd.trim()) return;
    setBusy('hub:add');
    try {
      const next = await window.openGravity.mcpAddHubServer({
        name: hubName.trim(),
        command: hubCmd.trim(),
        args: hubArgs.trim() ? hubArgs.trim().split(/\s+/) : [],
        tags: hubTags.trim()
          ? hubTags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
      });
      setHubState(next);
      setHubName('');
      setHubCmd('');
      setHubArgs('');
      setHubTags('');
      setShowHubAddForm(false);
    } finally {
      setBusy(null);
    }
  };

  const handleInstallPreset = async (preset: OneMcpPreset, envOverrides?: Record<string, string>) => {
    if (preset.envKeys && preset.envKeys.length > 0 && !envOverrides) {
      setPendingPreset(preset);
      const init: Record<string, string> = {};
      preset.envKeys.forEach((k) => {
        init[k.key] = '';
      });
      setPresetEnvValues(init);
      return;
    }
    setBusy(`preset:${preset.id}`);
    try {
      const next = await window.openGravity.mcpAddHubServer({
        name: preset.name,
        command: preset.command,
        args: preset.args,
        tags: preset.tags,
        env: envOverrides,
      });
      setHubState(next);
      setPendingPreset(null);
      setPresetEnvValues({});
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const installedHubNames = new Set((hubState?.servers || []).map((s) => s.name));

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        {/* Top Header & Tab Switcher */}
        <div className="flex items-center justify-between border-b border-claude-border px-5 py-3">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-claude-accent" />
              <span className="font-serif text-base font-medium text-claude-text">MCP Host &amp; Hub</span>
            </div>
            <div className="flex items-center rounded-xl border border-claude-border bg-claude-bg/50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('gateways')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
                  activeTab === 'gateways'
                    ? 'bg-claude-surface text-claude-text shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Plug className="h-3.5 w-3.5" />
                Active Gateways ({servers.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('hub');
                  loadHub();
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
                  activeTab === 'hub'
                    ? 'bg-claude-surface text-claude-text shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Layers className="h-3.5 w-3.5 text-claude-accent" />
                1MCP Bundled Hub ({hubState?.servers.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('marketplace');
                  loadHub();
                  if (registryResults.length === 0) searchMarketplace('');
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
                  activeTab === 'marketplace'
                    ? 'bg-claude-surface text-claude-text shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Store className="h-3.5 w-3.5 text-claude-accent" />
                Marketplace &amp; .mcpb
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onRefresh();
                loadHub();
              }}
              title="Reload opencode.json & 1MCP config"
              className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'gateways' ? (
          <div className="flex flex-1 overflow-hidden">
            {/* Left List */}
            <div className="flex w-72 shrink-0 flex-col border-r border-claude-border bg-claude-bg/40">
              <div className="flex items-center justify-between border-b border-claude-border px-4 py-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
                  opencode.json
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="rounded-lg bg-claude-accent px-2 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
                >
                  <Plus className="inline h-3.5 w-3.5" /> Add
                </button>
              </div>

              <div className="flex-1 space-y-1 overflow-y-auto p-2">
                {servers.map((srv) => (
                  <div
                    key={srv.name}
                    onClick={() => {
                      setSelectedName(srv.name);
                      setShowAddForm(false);
                    }}
                    className={`cursor-pointer rounded-xl px-3 py-2.5 text-xs transition ${
                      srv.name === selectedName && !showAddForm
                        ? 'bg-claude-surface font-medium text-claude-text shadow-sm'
                        : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-claude-text">{srv.name}</span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          srv.status === 'connected'
                            ? 'bg-emerald-400'
                            : srv.status === 'error'
                            ? 'bg-red-400'
                            : 'bg-zinc-500'
                        }`}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-claude-textMuted">
                      <span className="uppercase">{srv.source}</span>
                      <span>{srv.tools.length} tools</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Details */}
            <div className="flex-1 overflow-y-auto p-5">
              {showAddForm ? (
                <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                  <div className="text-sm font-medium text-claude-text">Add Gateway / Stdio MCP Server</div>
                  <div>
                    <label className="mb-1 block text-xs text-claude-textSecondary">Server Name</label>
                    <input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g., filesystem"
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-claude-textSecondary">Command</label>
                    <input
                      value={newCmd}
                      onChange={(e) => setNewCmd(e.target.value)}
                      placeholder="e.g., npx"
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-claude-textSecondary">Arguments</label>
                    <input
                      value={newArgs}
                      onChange={(e) => setNewArgs(e.target.value)}
                      placeholder="-y @modelcontextprotocol/server-filesystem C:\path"
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="rounded-lg border border-claude-border px-3 py-1.5 text-xs text-claude-textSecondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddServer}
                      className="rounded-lg bg-claude-accent px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Save to opencode.json
                    </button>
                  </div>
                </div>
              ) : selected ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4 rounded-xl border border-claude-border bg-claude-surface p-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-claude-text">{selected.name}</h3>
                        {selected.status === 'connected' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Connected
                          </span>
                        ) : selected.status === 'error' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] text-red-400">
                            <AlertCircle className="h-3 w-3" /> Error
                          </span>
                        ) : (
                          <span className="rounded-full bg-zinc-500/20 px-2 py-0.5 text-[11px] text-zinc-400">
                            Disconnected
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 break-all font-mono text-[11px] text-claude-textMuted">
                        {selected.command} {(selected.args || []).join(' ')}
                      </div>
                      {selected.error && (
                        <div className="mt-2 text-xs text-red-400">{selected.error}</div>
                      )}
                    </div>

                    {selected.status === 'connected' ? (
                      <button
                        type="button"
                        disabled={busy === selected.name}
                        onClick={() => handleDisconnect(selected.name)}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl border border-claude-border px-3 py-1.5 text-xs font-medium text-claude-text hover:bg-claude-surfaceHover"
                      >
                        <Square className="h-3.5 w-3.5" /> Disconnect
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy === selected.name}
                        onClick={() => handleConnect(selected.name)}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-claude-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-claude-accentHover"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {busy === selected.name ? 'Connecting...' : 'Connect'}
                      </button>
                    )}
                  </div>

                  {/* Discovered Tools */}
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-claude-textMuted">
                      <Wrench className="h-3.5 w-3.5" /> Discovered Tools ({selected.tools.length})
                    </div>
                    {selected.tools.length === 0 ? (
                      <div className="rounded-xl border border-claude-border bg-claude-bg/40 p-4 text-xs text-claude-textMuted">
                        Connect this MCP gateway to inspect and test its tools in Direct API Harness mode. OpenCode Go CLI connects automatically via <code>opencode.json</code>.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                          {selected.tools.map((t) => (
                            <button
                              key={t.name}
                              type="button"
                              onClick={() => setTestToolName(t.name)}
                              className={`rounded-lg border p-2.5 text-left text-xs transition ${
                                testToolName === t.name
                                  ? 'border-claude-accent bg-claude-accentSoft'
                                  : 'border-claude-border bg-claude-surface hover:bg-claude-surfaceHover'
                              }`}
                            >
                              <div className="truncate font-mono font-medium text-claude-text">{t.name}</div>
                              <div className="mt-0.5 line-clamp-2 text-[11px] text-claude-textMuted">
                                {t.description || 'No description'}
                              </div>
                            </button>
                          ))}
                        </div>

                        {testToolName && (
                          <div className="space-y-2 rounded-xl border border-claude-border bg-claude-surface p-3">
                            <div className="text-xs font-medium text-claude-text">
                              Test Tool: <code className="font-mono text-claude-accent">{testToolName}</code>
                            </div>
                            <textarea
                              rows={2}
                              value={testArgsJson}
                              onChange={(e) => setTestArgsJson(e.target.value)}
                              className="w-full rounded-lg border border-claude-border bg-claude-bg p-2 font-mono text-xs text-claude-text"
                            />
                            <button
                              type="button"
                              onClick={handleTestTool}
                              className="rounded-lg bg-claude-accent px-3 py-1 text-xs font-medium text-white"
                            >
                              Execute Tool
                            </button>
                            {testResult && (
                              <pre className="max-h-36 overflow-auto rounded-lg bg-black/30 p-2 font-mono text-[11px] text-claude-textSecondary">
                                {testResult}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-claude-textMuted">No MCP servers found.</div>
              )}
            </div>
          </div>
        ) : activeTab === 'hub' ? (
          /* 1MCP Bundled Hub Tab */
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-claude-border bg-claude-surface p-4">
              <div>
                <div className="text-sm font-semibold text-claude-text">
                  1MCP Unified Hub
                </div>
                <div className="mt-0.5 text-xs text-claude-textMuted">
                  Semua MCP di bawah ini digabung jadi satu endpoint ke OpenCode Go &amp; OpenGravity. Perubahan otomatis hot-reload tanpa ubah <code>opencode.json</code>.
                </div>
                {hubState?.hubConfigPath && (
                  <div className="mt-1 font-mono text-[10px] text-claude-textMuted">
                    Config: {hubState.hubConfigPath}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowHubAddForm((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl bg-claude-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-claude-accentHover"
              >
                <Plus className="h-3.5 w-3.5" /> Add Custom MCP to Hub
              </button>
            </div>

            {showHubAddForm && (
              <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                <div className="text-sm font-medium text-claude-text">Add Custom Stdio MCP to 1MCP Hub</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-claude-textSecondary">Name</label>
                    <input
                      value={hubName}
                      onChange={(e) => setHubName(e.target.value)}
                      placeholder="e.g., my-mcp"
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-claude-textSecondary">Tags (comma separated)</label>
                    <input
                      value={hubTags}
                      onChange={(e) => setHubTags(e.target.value)}
                      placeholder="e.g., coding, utils"
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-claude-textSecondary">Command</label>
                  <input
                    value={hubCmd}
                    onChange={(e) => setHubCmd(e.target.value)}
                    placeholder="e.g., npx or uvx or node"
                    className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-claude-textSecondary">Arguments</label>
                  <input
                    value={hubArgs}
                    onChange={(e) => setHubArgs(e.target.value)}
                    placeholder="-y @modelcontextprotocol/server-everything"
                    className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 font-mono text-xs text-claude-text"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHubAddForm(false)}
                    className="rounded-lg border border-claude-border px-3 py-1.5 text-xs text-claude-textSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy === 'hub:add'}
                    onClick={handleAddHubServer}
                    className="rounded-lg bg-claude-accent px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Save to 1MCP Hub
                  </button>
                </div>
              </div>
            )}

            {/* Bundled Servers List */}
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-claude-textMuted">
                Bundled Servers ({hubState?.servers.length ?? 0})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(hubState?.servers || []).map((srv) => (
                  <div
                    key={srv.name}
                    className="flex items-start justify-between gap-3 rounded-xl border border-claude-border bg-claude-surface p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            srv.disabled ? 'bg-zinc-500' : 'bg-emerald-400'
                          }`}
                        />
                        <span className="text-xs font-semibold text-claude-text">{srv.name}</span>
                        {srv.tags?.map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-claude-bg px-1.5 py-0.5 text-[10px] text-claude-textMuted"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <div className="mt-1 truncate font-mono text-[10px] text-claude-textMuted">
                        {srv.command} {(srv.args || []).join(' ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy === `hub:${srv.name}`}
                      onClick={() => handleToggleHubServer(srv.name, srv.disabled)}
                      className={`flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                        srv.disabled
                          ? 'border-claude-border text-claude-textMuted hover:bg-claude-surfaceHover'
                          : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      {srv.disabled ? 'Disabled' : 'Enabled'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* 1-Click Preset Catalog */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-claude-textMuted">
                <Sparkles className="h-3.5 w-3.5 text-claude-accent" /> 1-Click Preset Catalog
              </div>

              {pendingPreset && (
                <div className="mb-3 space-y-2.5 rounded-xl border border-claude-accent/50 bg-claude-surface p-4">
                  <div className="text-xs font-semibold text-claude-text">
                    Configure {pendingPreset.name}
                  </div>
                  {pendingPreset.envKeys?.map((ek) => (
                    <div key={ek.key}>
                      <label className="mb-1 block text-[11px] text-claude-textSecondary">{ek.label}</label>
                      <input
                        type="password"
                        value={presetEnvValues[ek.key] || ''}
                        onChange={(e) =>
                          setPresetEnvValues((prev) => ({ ...prev, [ek.key]: e.target.value }))
                        }
                        placeholder={ek.placeholder || ek.key}
                        className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 font-mono text-xs text-claude-text"
                      />
                    </div>
                  ))}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingPreset(null)}
                      className="rounded-lg border border-claude-border px-3 py-1 text-xs text-claude-textSecondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInstallPreset(pendingPreset, presetEnvValues)}
                      className="rounded-lg bg-claude-accent px-3 py-1 text-xs font-medium text-white"
                    >
                      Add to 1MCP Hub
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(hubState?.presets || []).map((preset) => {
                  const isAdded = installedHubNames.has(preset.name);
                  return (
                    <div
                      key={preset.id}
                      className="flex flex-col justify-between rounded-xl border border-claude-border bg-claude-surface p-3"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-claude-text">{preset.name}</span>
                          {isAdded && (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-400">
                              In Hub
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-claude-textMuted">{preset.description}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isAdded || busy === `preset:${preset.id}`}
                        onClick={() => handleInstallPreset(preset)}
                        className={`mt-3 w-full rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                          isAdded
                            ? 'cursor-default border border-claude-border text-claude-textMuted'
                            : 'bg-claude-accent text-white hover:bg-claude-accentHover'
                        }`}
                      >
                        {isAdded ? 'Installed in 1MCP' : busy === `preset:${preset.id}` ? 'Adding...' : '+ Add to 1MCP'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Marketplace & .mcpb Extensions Tab */
          <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-claude-border bg-claude-surface p-4">
              <div>
                <div className="text-sm font-semibold text-claude-text">
                  Official MCP Registry &amp; .mcpb Extensions
                </div>
                <div className="mt-0.5 text-claude-textMuted">
                  Search public MCP servers or import a local <code>.mcpb</code> / <code>.dxt</code> desktop extension bundle directly into your 1MCP Hub.
                </div>
              </div>
              <button
                type="button"
                disabled={busy === 'bundle'}
                onClick={handleInstallBundle}
                className="inline-flex items-center gap-1.5 rounded-xl bg-claude-accent px-3.5 py-2 font-medium text-white hover:bg-claude-accentHover disabled:opacity-50"
              >
                <PackagePlus className="h-4 w-4" />
                {busy === 'bundle' ? 'Installing...' : 'Install .mcpb / .dxt'}
              </button>
            </div>

            {bundleNotice && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-emerald-400">
                {bundleNotice}
              </div>
            )}

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-claude-textMuted" />
                <input
                  value={registryQuery}
                  onChange={(e) => setRegistryQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchMarketplace(registryQuery)}
                  placeholder="Search Official MCP Registry (e.g., github, postgres, slack, notion)..."
                  className="w-full rounded-xl border border-claude-border bg-claude-input py-2 pl-9 pr-3 text-xs text-claude-text focus:border-claude-accent focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={registryLoading}
                onClick={() => searchMarketplace(registryQuery)}
                className="rounded-xl border border-claude-borderStrong bg-claude-surface px-4 py-2 font-medium text-claude-text hover:bg-claude-surfaceHover"
              >
                {registryLoading ? 'Searching...' : 'Search'}
              </button>
            </div>

            {pendingRegistryItem && (
              <div className="space-y-2.5 rounded-xl border border-claude-accent/50 bg-claude-surface p-4">
                <div className="font-semibold text-claude-text">
                  Configure Environment for {pendingRegistryItem.title}
                </div>
                {pendingRegistryItem.envKeys?.map((ek) => (
                  <div key={ek.key}>
                    <label className="mb-1 block text-[11px] text-claude-textSecondary">
                      {ek.key} — {ek.label}
                    </label>
                    <input
                      type="password"
                      value={registryEnvValues[ek.key] || ''}
                      onChange={(e) =>
                        setRegistryEnvValues((prev) => ({ ...prev, [ek.key]: e.target.value }))
                      }
                      placeholder={ek.key}
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 font-mono text-xs text-claude-text"
                    />
                  </div>
                ))}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingRegistryItem(null)}
                    className="rounded-lg border border-claude-border px-3 py-1 text-claude-textSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInstallRegistryEntry(pendingRegistryItem, registryEnvValues)}
                    className="rounded-lg bg-claude-accent px-3 py-1 font-medium text-white"
                  >
                    1-Click Install to Hub
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {registryResults.map((entry) => {
                const isAdded = installedHubNames.has(entry.name);
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col justify-between rounded-xl border border-claude-border bg-claude-surface p-3.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate font-semibold text-claude-text">{entry.title}</span>
                        <span className="shrink-0 rounded bg-claude-bg px-1.5 py-0.5 font-mono text-[10px] uppercase text-claude-accent">
                          {entry.installType}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-claude-textMuted">
                        {entry.name} · v{entry.version}
                      </div>
                      <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-claude-textMuted">
                        {entry.description || 'MCP connector from Official Registry.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isAdded || busy === `reg:${entry.id}`}
                      onClick={() => handleInstallRegistryEntry(entry)}
                      className={`mt-3 w-full rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                        isAdded
                          ? 'cursor-default border border-claude-border text-claude-textMuted'
                          : 'bg-claude-accent text-white hover:bg-claude-accentHover'
                      }`}
                    >
                      {isAdded
                        ? 'Installed in 1MCP'
                        : busy === `reg:${entry.id}`
                        ? 'Installing...'
                        : '+ 1-Click Install to 1MCP'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
