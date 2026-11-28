import React, { useState } from 'react';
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
} from 'lucide-react';
import { McpServerConfig } from '../types';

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
  const [selectedName, setSelectedName] = useState<string>(servers[0]?.name || '');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCmd, setNewCmd] = useState('');
  const [newArgs, setNewArgs] = useState('');
  const [testToolName, setTestToolName] = useState('');
  const [testArgsJson, setTestArgsJson] = useState('{}');
  const [testResult, setTestResult] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const selected = servers.find((s) => s.name === selectedName);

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
        className="flex h-[82vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        {/* Left List */}
        <div className="flex w-72 shrink-0 flex-col border-r border-claude-border bg-claude-bg/40">
          <div className="flex items-center justify-between border-b border-claude-border px-4 py-3">
            <div className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-claude-accent" />
              <span className="font-serif text-base font-medium text-claude-text">MCP Host</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onRefresh}
                title="Reload opencode.json & claude_desktop_config.json"
                className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="rounded-lg bg-claude-accent px-2 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
              >
                <Plus className="inline h-3.5 w-3.5" /> Add
              </button>
            </div>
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
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-claude-border px-5 py-3">
            <div className="text-sm font-medium text-claude-text">
              Synced with <code>opencode.json</code> &amp; <code>claude_desktop_config.json</code>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {showAddForm ? (
              <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                <div className="text-sm font-medium text-claude-text">Add Local Stdio MCP Server</div>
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
                      Connect this MCP server to inspect and call its tools.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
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
                            <div className="font-mono font-medium text-claude-text">{t.name}</div>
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
      </div>
    </div>
  );
};
