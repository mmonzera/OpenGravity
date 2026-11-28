import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Plus,
  Search,
  Wand2,
  Trash2,
  ArrowUpRight,
  Upload,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { SkillItem } from '../types';

interface SkillTemplate {
  name: string;
  description: string;
  instructions: string;
}

interface SkillsModalProps {
  skills: SkillItem[];
  defaultModel: string;
  onRefresh: () => void;
  onUseSkillInChat: (skillName: string) => void;
  onClose: () => void;
}

export const SkillsModal: React.FC<SkillsModalProps> = ({
  skills,
  defaultModel,
  onRefresh,
  onUseSkillInChat,
  onClose,
}) => {
  const [tab, setTab] = useState<'installed' | 'templates'>('installed');
  const [query, setQuery] = useState('');
  const [templates, setTemplates] = useState<SkillTemplate[]>([]);
  const [selectedName, setSelectedName] = useState<string>(skills[0]?.name || '');
  const [isCreating, setIsCreating] = useState(skills.length === 0);

  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  const [notice, setNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.openGravity.skillsTemplates().then((list) => setTemplates(list || []));
    Promise.resolve(onRefresh()).catch(() => {});
    const onFocus = () => {
      Promise.resolve(onRefresh()).catch(() => {});
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, onRefresh]);

  useEffect(() => {
    if (!selectedName && skills.length > 0 && !draftName.trim()) {
      setIsCreating(false);
      setSelectedName(skills[0].name);
    }
  }, [skills, selectedName, draftName]);

  const handleManualRescan = async () => {
    setRescanning(true);
    setNotice('');
    try {
      await Promise.resolve(onRefresh());
      setNotice('Rescanned global & workspace skills');
    } finally {
      window.setTimeout(() => setRescanning(false), 300);
    }
  };

  const selectedSkill = useMemo(
    () => skills.find((s) => s.name === selectedName),
    [skills, selectedName]
  );

  useEffect(() => {
    if (!isCreating && selectedSkill) {
      setDraftName(selectedSkill.name);
      setDraftDesc(selectedSkill.description);
      setDraftBody(selectedSkill.content || '');
    }
  }, [selectedSkill, isCreating]);

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return skills;
    return skills.filter(
      (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
    );
  }, [skills, query]);

  const handleSelectExisting = async (sk: SkillItem) => {
    setIsCreating(false);
    setSelectedName(sk.name);
    setNotice('');
    if (!sk.content) {
      const loaded = await window.openGravity.skillsLoad(sk.name);
      if (loaded?.content) {
        setDraftBody(loaded.content);
      }
    }
  };

  const handleStartNew = () => {
    setIsCreating(true);
    setSelectedName('');
    setDraftName('');
    setDraftDesc('');
    setDraftBody('# Workflow\n\n1. Inspect inputs.\n2. Execute clear steps.\n3. Return concise output.');
    setNotice('');
  };

  const handleSave = async () => {
    if (!draftName.trim() || !draftBody.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      await window.openGravity.skillsSave({
        name: draftName.trim(),
        description: draftDesc.trim() || draftName.trim(),
        instructions: draftBody.trim(),
      });
      await onRefresh();
      const slug = draftName
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      setIsCreating(false);
      setSelectedName(slug);
      setNotice('Saved & synced to ~/.config/opencode/skills');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = async () => {
    if (!aiPrompt.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      const gen = await window.openGravity.skillsGenerate({
        description: aiPrompt.trim(),
        model: defaultModel,
      });
      setIsCreating(true);
      setDraftName(gen.name);
      setDraftDesc(gen.description);
      setDraftBody(gen.instructions);
    } finally {
      setBusy(false);
    }
  };

  const handleInstallTemplate = async (tpl: SkillTemplate) => {
    setBusy(true);
    try {
      await window.openGravity.skillsSave({
        name: tpl.name,
        description: tpl.description,
        instructions: tpl.instructions,
      });
      await onRefresh();
      setTab('installed');
      setIsCreating(false);
      setSelectedName(tpl.name);
      setNotice(`Installed "${tpl.name}" & synced with OpenCode CLI`);
    } finally {
      setBusy(false);
    }
  };

  const handleImportMarkdown = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const baseName = file.name.replace(/\.(md|txt)$/i, '').replace(/skill/i, '').trim() || `imported-${Date.now()}`;
    const nameMatch = raw.match(/name:\s*([a-z0-9-]+)/i);
    const descMatch = raw.match(/description:\s*([^\r\n]+)/i);
    setIsCreating(true);
    setDraftName(nameMatch?.[1] || baseName);
    setDraftDesc(descMatch?.[1]?.replace(/^["']|["']$/g, '').trim() || `Imported from ${file.name}`);
    setDraftBody(raw);
    e.target.value = '';
  };

  const installedNames = new Set(skills.map((s) => s.name.toLowerCase()));

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Skills Hub"
        className="flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-claude-border px-5 py-3">
          <div className="flex items-center gap-3">
            <Sparkles className="h-4 w-4 text-claude-accent" />
            <span className="font-serif text-lg font-medium text-claude-text">Skills Library</span>
            <div className="ml-2 flex items-center rounded-xl border border-claude-border bg-claude-bg/50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('installed')}
                className={`rounded-lg px-3 py-1 font-medium transition ${
                  tab === 'installed'
                    ? 'bg-claude-surface text-claude-text'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                Installed ({skills.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('templates')}
                className={`rounded-lg px-3 py-1 font-medium transition ${
                  tab === 'templates'
                    ? 'bg-claude-surface text-claude-text'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                Starter Templates ({templates.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRescan}
              disabled={rescanning}
              title="Rescan ~/.opengravity/skills, ~/.config/opencode/skills, ~/.agents/skills, and project workspace skills"
              className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-400 transition hover:bg-emerald-500/20 disabled:opacity-60 sm:inline-flex"
            >
              <RefreshCw className={`h-3 w-3 ${rescanning ? 'animate-spin' : ''}`} />
              Synced • Rescan
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.txt"
              onChange={handleImportMarkdown}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-claude-border px-2.5 py-1.5 text-xs text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Upload className="h-3.5 w-3.5" />
              Import .md
            </button>
            <button
              type="button"
              onClick={handleStartNew}
              className="inline-flex items-center gap-1.5 rounded-lg bg-claude-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-claude-accentHover"
            >
              <Plus className="h-3.5 w-3.5" />
              New Skill
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close skills modal"
              className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {tab === 'templates' ? (
          <div className="flex-1 overflow-y-auto bg-claude-bg p-5">
            <div className="mb-3 text-xs text-claude-textMuted">
              Curated SKILL.md workflows ready to install into <code>~/.opengravity/skills</code> and mirror to <code>~/.config/opencode/skills</code>.
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((tpl) => {
                const installed = installedNames.has(tpl.name.toLowerCase());
                return (
                  <div
                    key={tpl.name}
                    className="flex flex-col justify-between rounded-xl border border-claude-border bg-claude-surface p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-claude-text">
                          /{tpl.name}
                        </span>
                        {installed && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-400">
                            Installed
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-claude-textMuted">
                        {tpl.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleInstallTemplate(tpl)}
                      className={`mt-4 w-full rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        installed
                          ? 'border border-claude-border text-claude-textSecondary hover:bg-claude-surfaceHover'
                          : 'bg-claude-accent text-white hover:bg-claude-accentHover'
                      }`}
                    >
                      {installed ? 'Reinstall / Update Template' : 'Install Skill'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Left Sidebar List */}
            <div className="flex w-72 shrink-0 flex-col border-r border-claude-border bg-claude-bg/40">
              <div className="border-b border-claude-border p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-claude-textMuted" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter skills..."
                    className="w-full rounded-lg border border-claude-border bg-claude-input py-1.5 pl-8 pr-2.5 text-xs text-claude-text focus:border-claude-accent focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 space-y-1 overflow-y-auto p-2">
                {filteredSkills.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-claude-textMuted">
                    No matching skills. Click New Skill or choose a Template.
                  </div>
                ) : (
                  filteredSkills.map((sk) => (
                    <div
                      key={sk.name}
                      onClick={() => handleSelectExisting(sk)}
                      className={`cursor-pointer rounded-xl px-3 py-2.5 text-xs transition ${
                        !isCreating && sk.name === selectedName
                          ? 'bg-claude-surface font-medium text-claude-text shadow-sm'
                          : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-claude-text">/{sk.name}</span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {(sk.source === 'agents' ||
                            sk.source === 'opencode' ||
                            sk.source === 'claude' ||
                            sk.source === 'workspace') && (
                            <span className="rounded bg-claude-bg/80 px-1.5 py-0.5 font-mono text-[9px] text-claude-textMuted">
                              {sk.source === 'agents' ? '.agents' : sk.source}
                            </span>
                          )}
                          <input
                            type="checkbox"
                            aria-label={`Enable skill ${sk.name}`}
                            checked={sk.enabled}
                            onClick={(e) => e.stopPropagation()}
                            onChange={async (e) => {
                              await window.openGravity.skillsToggle(sk.name, e.target.checked);
                              onRefresh();
                            }}
                            className="accent-claude-accent"
                          />
                        </div>
                      </div>
                      <div className="mt-1 line-clamp-2 text-[11px] text-claude-textMuted">
                        {sk.description}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right Editor Pane */}
            <div className="flex-1 overflow-y-auto bg-claude-bg p-5 text-xs">
              <div className="mx-auto max-w-2xl space-y-4">
                {/* AI Skill Generator */}
                <div className="rounded-xl border border-claude-border bg-claude-surface p-3.5">
                  <div className="mb-2 text-[11px] font-medium text-claude-textSecondary">
                    Draft a new SKILL.md with AI
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
                      placeholder="e.g., Audit REST API endpoints for auth, validation, and rate limits..."
                      className="flex-1 rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 text-xs text-claude-text"
                    />
                    <button
                      type="button"
                      disabled={busy || !aiPrompt.trim()}
                      onClick={handleGenerate}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-claude-border bg-claude-bg/50 px-3 py-1.5 font-medium text-claude-text hover:bg-claude-surfaceHover disabled:opacity-40"
                    >
                      <Wand2 className="h-3.5 w-3.5 text-claude-accent" />
                      {busy ? 'Drafting...' : 'Generate'}
                    </button>
                  </div>
                </div>

                {/* Metadata + Markdown Editor */}
                <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">
                        Skill Slug (slash trigger)
                      </label>
                      <input
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        placeholder="e.g., api-security-audit"
                        className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 font-mono text-xs text-claude-text"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">
                        When to activate (indexed description)
                      </label>
                      <input
                        value={draftDesc}
                        onChange={(e) => setDraftDesc(e.target.value)}
                        placeholder="One-sentence trigger description..."
                        className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-1.5 text-xs text-claude-text"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 flex items-center justify-between gap-2 text-claude-textSecondary">
                      <span>SKILL.md Content</span>
                      {!isCreating && selectedSkill?.path && (
                        <span className="max-w-[360px] truncate font-mono text-[10px] text-claude-textMuted" title={selectedSkill.path}>
                          {selectedSkill.path}
                        </span>
                      )}
                    </label>
                    <textarea
                      rows={12}
                      value={draftBody}
                      onChange={(e) => setDraftBody(e.target.value)}
                      placeholder="---&#10;name: my-skill&#10;description: When to use this skill&#10;---&#10;&#10;# Instructions..."
                      className="w-full rounded-xl border border-claude-border bg-claude-input p-3 font-mono text-xs leading-relaxed text-claude-text focus:border-claude-accent focus:outline-none"
                    />
                  </div>

                  {notice && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {notice}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      {!isCreating && selectedSkill && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onUseSkillInChat(selectedSkill.name);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-claude-accent/40 bg-claude-accentSoft px-3 py-1.5 font-medium text-claude-accent hover:opacity-90"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            Use /{selectedSkill.name} in Chat
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await window.openGravity.skillsDelete(selectedSkill.name);
                              await onRefresh();
                              setSelectedName('');
                              setIsCreating(true);
                            }}
                            aria-label={`Delete skill ${selectedSkill.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2.5 py-1.5 text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busy || !draftName.trim() || !draftBody.trim()}
                      onClick={handleSave}
                      className="rounded-xl bg-claude-accent px-4 py-1.5 font-medium text-white hover:bg-claude-accentHover disabled:opacity-40"
                    >
                      Save &amp; Sync Skill
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
