import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Check,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderKanban,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  AgentMode,
  AttachmentItem,
  Conversation,
  KnowledgeDoc,
  McpServerConfig,
  ModelOption,
  Project,
  SkillItem,
  StyleItem,
  ThinkingLevel,
} from '../types';
import { ComposerBox, SlashActionName } from './ChatArea';

interface ProjectsViewProps {
  mode: 'list' | 'detail';
  projects: Project[];
  selectedProjectId: string | null;
  conversations: Conversation[];
  createDialogOpen?: boolean;
  onConsumeCreateDialog?: () => void;
  models: ModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  agentMode: AgentMode;
  onSelectAgentMode: (mode: AgentMode) => void;
  styles: StyleItem[];
  activeStyleId: string;
  onSelectStyle: (styleId: string) => void;
  onManageStyles: () => void;
  thinking: ThinkingLevel;
  onChangeThinking: (level: ThinkingLevel) => void;
  webEnabled: boolean;
  onToggleWeb: () => void;
  researchMode: boolean;
  onToggleResearchMode: () => void;
  incognito: boolean;
  onToggleIncognito: () => void;
  skills: SkillItem[];
  mcpServers: McpServerConfig[];
  onToggleMcpServer: (name: string, disabled: boolean) => void;
  voiceMode?: boolean;
  onToggleVoiceMode?: () => void;
  voiceLanguage?: string;
  hasWhisperStt?: boolean;
  onVoiceError?: (msg: string) => void;
  onRunSlashAction: (action: SlashActionName) => void;
  onOpenMcpModal: () => void;
  onOpenProvidersModal?: () => void;
  onOpenProject: (projectId: string) => void;
  onBackToProjectsList: () => void;
  onSaveProjects: (projects: Project[]) => void;
  onDeleteProject: (projectId: string) => void;
  onStartProjectChat: (projectId: string, text: string, attachments: AttachmentItem[]) => void;
  onOpenConversation: (convId: string) => void;
  onRenameConversation: (convId: string, title: string) => void;
  onDeleteConversation: (convId: string) => void;
  onToggleStarConversation: (convId: string) => void;
  onMoveConversationToProject: (convId: string, projectId: string | undefined) => void;
}

function formatRelativeTime(ts?: number): string {
  if (!ts) return 'Just now';
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function getFolderName(fullPath?: string): string {
  const clean = String(fullPath || '').trim().replace(/[\\/]+$/, '');
  if (!clean) return '';
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || clean;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  mode,
  projects,
  selectedProjectId,
  conversations,
  createDialogOpen = false,
  onConsumeCreateDialog,
  models,
  selectedModel,
  onSelectModel,
  agentMode,
  onSelectAgentMode,
  styles,
  activeStyleId,
  onSelectStyle,
  onManageStyles,
  thinking,
  onChangeThinking,
  webEnabled,
  onToggleWeb,
  researchMode,
  onToggleResearchMode,
  incognito,
  onToggleIncognito,
  skills,
  mcpServers,
  onToggleMcpServer,
  voiceMode,
  onToggleVoiceMode,
  voiceLanguage,
  hasWhisperStt,
  onVoiceError,
  onRunSlashAction,
  onOpenMcpModal,
  onOpenProvidersModal,
  onOpenProject,
  onBackToProjectsList,
  onSaveProjects,
  onDeleteProject,
  onStartProjectChat,
  onOpenConversation,
  onRenameConversation,
  onDeleteConversation,
  onToggleStarConversation,
  onMoveConversationToProject,
}) => {
  // List view states
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'starred'>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newWorkspacePath, setNewWorkspacePath] = useState('');

  // Detail view states
  const [composerInput, setComposerInput] = useState('');
  const [composerAttachments, setComposerAttachments] = useState<AttachmentItem[]>([]);
  const [chatSearch, setChatSearch] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [editingInstructions, setEditingInstructions] = useState(false);
  const [instructionsDraft, setInstructionsDraft] = useState('');
  const [confirmDeleteProj, setConfirmDeleteProj] = useState(false);
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingConvTitle, setEditingConvTitle] = useState('');
  const [openConvMenuId, setOpenConvMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (createDialogOpen) {
      setNewName('');
      setNewDesc('');
      setNewWorkspacePath('');
      setShowCreateModal(true);
      onConsumeCreateDialog?.();
    }
  }, [createDialogOpen]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    setComposerInput('');
    setComposerAttachments([]);
    setChatSearch('');
    setEditingTitle(false);
    setEditingDesc(false);
    setEditingInstructions(false);
    setConfirmDeleteProj(false);
    setOpenConvMenuId(null);
  }, [selectedProjectId]);

  const chatCountByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of conversations) {
      if (c.projectId) {
        map.set(c.projectId, (map.get(c.projectId) || 0) + 1);
      }
    }
    return map;
  }, [conversations]);

  const handleCreateProjectSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const now = Date.now();
    const created: Project = {
      id: `proj-${now}`,
      name: cleanName,
      description: newDesc.trim(),
      workspacePath: newWorkspacePath.trim(),
      customInstructions: '',
      knowledgeDocs: [],
      alwaysAllowedTools: ['read_file', 'list_directory', 'search_files'],
      starred: false,
      createdAt: now,
      updatedAt: now,
    };
    onSaveProjects([created, ...projects]);
    setShowCreateModal(false);
    setNewName('');
    setNewDesc('');
    setNewWorkspacePath('');
    onOpenProject(created.id);
  };

  const updateProject = (projectId: string, patch: Partial<Project>) => {
    const next = projects.map((p) =>
      p.id === projectId ? { ...p, ...patch, updatedAt: Date.now() } : p
    );
    onSaveProjects(next);
  };

  // ==================== CREATE PROJECT MODAL ====================
  const createModalNode = showCreateModal && (
    <div
      onClick={() => setShowCreateModal(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <form
        onSubmit={handleCreateProjectSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-claude-border px-5 py-4">
          <div className="flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-claude-accent" />
            <h2 className="font-serif text-base font-medium text-claude-text">
              Create a new project
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(false)}
            aria-label="Close modal"
            className="rounded-lg p-1 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-claude-textSecondary">
              Project name
            </label>
            <input
              autoFocus
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Attio Landing Page, Backend API, Thesis..."
              className="h-10 w-full rounded-xl border border-claude-border bg-claude-input px-3 text-sm text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-claude-textSecondary">
              What are you working on?{' '}
              <span className="font-normal text-claude-textMuted">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description of the project goal or context..."
              className="w-full resize-none rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs leading-relaxed text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-claude-textSecondary">
              Local workspace folder{' '}
              <span className="font-normal text-claude-textMuted">(optional)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newWorkspacePath}
                onChange={(e) => setNewWorkspacePath(e.target.value)}
                placeholder="No local folder linked yet..."
                className="h-9 min-w-0 flex-1 rounded-xl border border-claude-border bg-claude-input px-3 font-mono text-xs text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  const dir = await window.openGravity.pickDirectory();
                  if (dir) setNewWorkspacePath(dir);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-claude-border bg-claude-surface px-3 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Browse
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-claude-border px-5 py-3.5">
          <button
            type="button"
            onClick={() => setShowCreateModal(false)}
            className="rounded-xl border border-claude-border px-3.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!newName.trim()}
            className="rounded-xl bg-claude-accent px-4 py-1.5 text-xs font-medium text-white transition hover:bg-claude-accentHover disabled:cursor-not-allowed disabled:opacity-45"
          >
            Create project
          </button>
        </div>
      </form>
    </div>
  );

  // ==================== LIST MODE (CLAUDE DESKTOP PROJECTS DIRECTORY) ====================
  if (mode === 'list' || !activeProject) {
    const filtered = projects.filter((p) => {
      if (filterTab === 'starred' && !p.starred) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.workspacePath || '').toLowerCase().includes(q)
      );
    });

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-claude-bg px-6 py-8">
        <div className="mx-auto w-full max-w-[960px] space-y-6">
          {/* Header Row */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-serif text-2xl font-normal tracking-tight text-claude-text">
                Projects
              </h1>
              <p className="mt-1 text-xs text-claude-textMuted">
                Organize isolated chats, custom instructions, local codebase folders, and project knowledge.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewName('');
                setNewDesc('');
                setNewWorkspacePath('');
                setShowCreateModal(true);
              }}
              className="agy-press inline-flex items-center gap-1.5 rounded-xl bg-claude-accent px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-claude-accentHover"
            >
              <Plus className="h-3.5 w-3.5" />
              New project
            </button>
          </div>

          {/* Search + Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-claude-textMuted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects..."
                className="h-9 w-full rounded-xl border border-claude-border bg-claude-input pl-9 pr-3 text-xs text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-claude-border bg-claude-surface/60 p-1 text-xs">
              <button
                type="button"
                onClick={() => setFilterTab('all')}
                className={`rounded-lg px-3 py-1 transition ${
                  filterTab === 'all'
                    ? 'bg-claude-bg font-medium text-claude-text shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                All projects ({projects.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('starred')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 transition ${
                  filterTab === 'starred'
                    ? 'bg-claude-bg font-medium text-claude-text shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Star className="h-3 w-3" />
                Starred
              </button>
            </div>
          </div>

          {/* Grid */}
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-claude-border bg-claude-surface/25 px-6 py-14 text-center">
              <FolderKanban className="h-7 w-7 text-claude-textMuted" />
              <div className="mt-3 text-sm font-medium text-claude-text">
                {projects.length === 0
                  ? 'No projects yet'
                  : filterTab === 'starred'
                  ? 'No starred projects'
                  : 'No projects match your search'}
              </div>
              <p className="mt-1 max-w-sm text-xs text-claude-textMuted">
                {projects.length === 0
                  ? 'Create a project to keep dedicated chats, instructions, knowledge files, and a local workspace folder separate from regular chats.'
                  : 'Try another search query or create a new project.'}
              </p>
              {projects.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setNewName('');
                    setNewDesc('');
                    setNewWorkspacePath('');
                    setShowCreateModal(true);
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-claude-accent px-4 py-2 text-xs font-medium text-white hover:bg-claude-accentHover"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create your first project
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {filtered.map((p) => {
                const count = chatCountByProject.get(p.id) || 0;
                const folder = getFolderName(p.workspacePath);
                return (
                  <div
                    key={p.id}
                    onClick={() => onOpenProject(p.id)}
                    className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-claude-border bg-claude-surface/55 p-4 transition hover:border-claude-accent/50 hover:bg-claude-surface"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-claude-accentSoft text-claude-accent">
                            <FolderKanban className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-claude-text">
                              {p.name}
                            </div>
                            <div className="text-[11px] text-claude-textMuted">
                              Updated {formatRelativeTime(p.updatedAt)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={p.starred ? 'Unstar project' : 'Star project'}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateProject(p.id, { starred: !p.starred });
                          }}
                          className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              p.starred ? 'fill-amber-400 text-amber-400' : ''
                            }`}
                          />
                        </button>
                      </div>

                      {p.description ? (
                        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-claude-textSecondary">
                          {p.description}
                        </p>
                      ) : (
                        <p className="mt-2.5 text-xs italic text-claude-textMuted/70">
                          No description added
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-claude-border/60 pt-3 text-[11px] text-claude-textMuted">
                      <span className="inline-flex items-center gap-1 rounded-md bg-claude-bg/70 px-2 py-0.5">
                        <MessageSquare className="h-3 w-3 text-claude-accent" />
                        {count} {count === 1 ? 'chat' : 'chats'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-claude-bg/70 px-2 py-0.5">
                        <FileText className="h-3 w-3" />
                        {p.knowledgeDocs?.length || 0} files
                      </span>
                      {folder ? (
                        <span
                          className="ml-auto inline-flex max-w-[180px] items-center gap-1 truncate rounded-md bg-claude-bg/70 px-2 py-0.5 font-mono text-[10px]"
                          title={p.workspacePath}
                        >
                          <FolderOpen className="h-3 w-3 shrink-0" />
                          <span className="truncate">{folder}</span>
                        </span>
                      ) : (
                        <span className="ml-auto text-[10px] opacity-70">No local folder</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {createModalNode}
      </div>
    );
  }

  // ==================== DETAIL MODE (CLAUDE DESKTOP 2-COLUMN WORKSPACE) ====================
  const projectChats = conversations
    .filter((c) => c.projectId === activeProject.id)
    .filter((c) => {
      const q = chatSearch.trim().toLowerCase();
      if (!q) return true;
      return (c.title || '').toLowerCase().includes(q);
    })
    .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));

  const totalKnowledgeBytes = (activeProject.knowledgeDocs || []).reduce(
    (sum, d) => sum + (d.sizeBytes || 0),
    0
  );
  const knowledgeCapBytes = 200 * 1024;
  const knowledgePct = Math.min(100, Math.round((totalKnowledgeBytes / knowledgeCapBytes) * 100));

  const handleProjectSend = () => {
    const trimmed = composerInput.trim();
    if (!trimmed && composerAttachments.length === 0) return;
    if (models.length === 0) {
      onOpenProvidersModal?.();
      return;
    }
    const textToSend = trimmed;
    const attsToSend = composerAttachments;
    setComposerInput('');
    setComposerAttachments([]);
    onStartProjectChat(activeProject.id, textToSend, attsToSend);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-claude-bg px-6 py-6">
      <div className="mx-auto w-full max-w-[1140px] space-y-6">
        {/* Top Bar: Breadcrumb + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToProjectsList}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All projects
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateProject(activeProject.id, { starred: !activeProject.starred })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-claude-border bg-claude-surface/60 px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  activeProject.starred ? 'fill-amber-400 text-amber-400' : ''
                }`}
              />
              {activeProject.starred ? 'Starred' : 'Star'}
            </button>

            {confirmDeleteProj ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs">
                <span className="text-red-300">Delete project?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteProj(false);
                    onDeleteProject(activeProject.id);
                  }}
                  className="rounded bg-red-500 px-2 py-0.5 font-medium text-white hover:bg-red-600"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteProj(false)}
                  className="rounded px-1.5 py-0.5 text-claude-textSecondary hover:text-claude-text"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteProj(true)}
                aria-label="Delete project"
                className="inline-flex items-center gap-1 rounded-lg border border-claude-border bg-claude-surface/60 px-2.5 py-1.5 text-xs text-claude-textMuted transition hover:border-red-500/40 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>

        {/* Project Title & Description */}
        <div className="space-y-1.5">
          {editingTitle ? (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => {
                  if (titleDraft.trim()) updateProject(activeProject.id, { name: titleDraft.trim() });
                  setEditingTitle(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && titleDraft.trim()) {
                    updateProject(activeProject.id, { name: titleDraft.trim() });
                    setEditingTitle(false);
                  } else if (e.key === 'Escape') {
                    setEditingTitle(false);
                  }
                }}
                className="rounded-xl border border-claude-accent bg-claude-input px-3 py-1 font-serif text-2xl text-claude-text focus:outline-none"
              />
            </div>
          ) : (
            <div className="group flex items-center gap-2">
              <h1 className="font-serif text-2xl font-normal tracking-tight text-claude-text">
                {activeProject.name}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(activeProject.name);
                  setEditingTitle(true);
                }}
                aria-label="Rename project"
                className="rounded-lg p-1 text-claude-textMuted opacity-0 transition hover:bg-claude-surfaceHover hover:text-claude-text group-hover:opacity-100"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {editingDesc ? (
            <input
              autoFocus
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              onBlur={() => {
                updateProject(activeProject.id, { description: descDraft.trim() });
                setEditingDesc(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  updateProject(activeProject.id, { description: descDraft.trim() });
                  setEditingDesc(false);
                } else if (e.key === 'Escape') {
                  setEditingDesc(false);
                }
              }}
              placeholder="Describe what this project is for..."
              className="w-full max-w-2xl rounded-lg border border-claude-accent bg-claude-input px-2.5 py-1 text-xs text-claude-text focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDescDraft(activeProject.description || '');
                setEditingDesc(true);
              }}
              className="text-left text-xs text-claude-textMuted transition hover:text-claude-textSecondary"
            >
              {activeProject.description || 'Add a short project description...'}
            </button>
          )}
        </div>

        {/* Two-Column Claude Desktop Project Workspace */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Column (Composer + Project Chats) */}
          <div className="space-y-5 lg:col-span-7">
            <ComposerBox
              input={composerInput}
              setInput={setComposerInput}
              attachments={composerAttachments}
              setAttachments={setComposerAttachments}
              models={models}
              selectedModel={selectedModel}
              onSelectModel={onSelectModel}
              agentMode={agentMode}
              onSelectAgentMode={onSelectAgentMode}
              styles={styles}
              activeStyleId={activeStyleId}
              onSelectStyle={onSelectStyle}
              onManageStyles={onManageStyles}
              thinking={thinking}
              onChangeThinking={onChangeThinking}
              webEnabled={webEnabled}
              onToggleWeb={onToggleWeb}
              researchMode={researchMode}
              onToggleResearchMode={onToggleResearchMode}
              incognito={incognito}
              onToggleIncognito={onToggleIncognito}
              skills={skills}
              mcpServers={mcpServers}
              onToggleMcpServer={onToggleMcpServer}
              projects={projects}
              activeProject={activeProject}
              estimatedTokens={0}
              canCompact={false}
              onCompactChat={() => {}}
              onRunSlashAction={onRunSlashAction}
              voiceMode={voiceMode}
              onToggleVoiceMode={onToggleVoiceMode}
              voiceLanguage={voiceLanguage}
              hasWhisperStt={hasWhisperStt}
              onVoiceError={onVoiceError}
              isStreaming={false}
              onSend={handleProjectSend}
              onStop={() => {}}
              onAttachFiles={async () => {
                const files = await window.openGravity.pickFiles();
                if (files?.length) setComposerAttachments((prev) => [...prev, ...files]);
              }}
              onCaptureScreen={async () => {
                const dataUrl = await window.openGravity.captureScreenshot();
                if (dataUrl) {
                  setComposerAttachments((prev) => [
                    ...prev,
                    {
                      id: `scr-${Date.now()}`,
                      name: `screenshot-${new Date().toLocaleTimeString().replace(/:/g, '-')}.png`,
                      mimeType: 'image/png',
                      size: dataUrl.length,
                      dataUrl,
                    },
                  ]);
                }
              }}
              onOpenMcpModal={onOpenMcpModal}
              onOpenProjectsModal={onBackToProjectsList}
              onOpenProvidersModal={onOpenProvidersModal}
              placeholder={
                models.length === 0
                  ? 'Hubungkan AI Provider terlebih dahulu...'
                  : `Start a new chat in ${activeProject.name}`
              }
              compact
            />

            {/* Project Chats List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-claude-textSecondary">
                  Chats in this project ({projectChats.length})
                </div>
                {conversations.some((c) => c.projectId === activeProject.id) && (
                  <div className="relative w-48">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3 w-3 text-claude-textMuted" />
                    <input
                      type="text"
                      value={chatSearch}
                      onChange={(e) => setChatSearch(e.target.value)}
                      placeholder="Filter project chats..."
                      className="h-7 w-full rounded-lg border border-claude-border bg-claude-input pl-7 pr-2.5 text-[11px] text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {projectChats.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-claude-border bg-claude-surface/20 px-4 py-8 text-center text-xs text-claude-textMuted">
                  No chats in this project yet. Type a prompt above to start a thread inside{' '}
                  <span className="font-medium text-claude-textSecondary">{activeProject.name}</span>.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {projectChats.map((conv) => (
                    <div
                      key={conv.id}
                      onClick={() => onOpenConversation(conv.id)}
                      className="group relative flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-claude-border bg-claude-surface/45 px-3.5 py-2.5 transition hover:border-claude-borderStrong hover:bg-claude-surface"
                    >
                      <div className="min-w-0 flex-1">
                        {editingConvId === conv.id ? (
                          <input
                            autoFocus
                            value={editingConvTitle}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setEditingConvTitle(e.target.value)}
                            onBlur={() => {
                              if (editingConvTitle.trim()) {
                                onRenameConversation(conv.id, editingConvTitle.trim());
                              }
                              setEditingConvId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && editingConvTitle.trim()) {
                                onRenameConversation(conv.id, editingConvTitle.trim());
                                setEditingConvId(null);
                              } else if (e.key === 'Escape') {
                                setEditingConvId(null);
                              }
                            }}
                            className="w-full rounded-lg border border-claude-accent bg-claude-input px-2 py-0.5 text-xs text-claude-text focus:outline-none"
                          />
                        ) : (
                          <>
                            <div className="flex items-center gap-2">
                              <MessageSquare className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
                              <span className="truncate text-xs font-medium text-claude-text">
                                {conv.title || 'Untitled Chat'}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2 pl-5 text-[11px] text-claude-textMuted">
                              <span>{conv.messages?.length || 0} messages</span>
                              <span>•</span>
                              <span>{formatRelativeTime(conv.updatedAt || conv.createdAt)}</span>
                              {conv.model && (
                                <>
                                  <span>•</span>
                                  <span className="truncate font-mono text-[10px]">
                                    {conv.model}
                                  </span>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStarConversation(conv.id);
                          }}
                          aria-label={conv.starred ? 'Unstar chat' : 'Star chat'}
                          className="rounded-lg p-1 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              conv.starred ? 'fill-amber-400 text-amber-400' : ''
                            }`}
                          />
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenConvMenuId(openConvMenuId === conv.id ? null : conv.id);
                            }}
                            aria-label="Project chat options"
                            className="rounded-lg p-1 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </button>

                          {openConvMenuId === conv.id && (
                            <>
                              <div
                                className="fixed inset-0 z-40"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenConvMenuId(null);
                                }}
                              />
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-full z-50 mt-1 w-48 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1 text-xs shadow-xl"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenConvMenuId(null);
                                    setEditingConvTitle(conv.title);
                                    setEditingConvId(conv.id);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>Rename</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenConvMenuId(null);
                                    onMoveConversationToProject(conv.id, undefined);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                                >
                                  <ArrowRightLeft className="h-3.5 w-3.5" />
                                  <span>Move to Regular Chats</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenConvMenuId(null);
                                    onDeleteConversation(conv.id);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-red-400 hover:bg-red-500/10"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column (Local Workspace + Instructions + Project Knowledge) */}
          <div className="space-y-4 lg:col-span-5">
            {/* Local Workspace Folder */}
            <div className="rounded-2xl border border-claude-border bg-claude-surface/45 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-claude-text">Local Workspace</div>
                  <div className="text-[11px] text-claude-textMuted">
                    Codebase folder used by harness &amp; OpenCode tools in this project.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const dir = await window.openGravity.pickDirectory();
                    if (dir) updateProject(activeProject.id, { workspacePath: dir });
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-claude-borderStrong bg-claude-surface px-2.5 py-1 text-[11px] font-medium text-claude-text transition hover:bg-claude-surfaceHover"
                >
                  <FolderOpen className="h-3 w-3 text-claude-accent" />
                  {activeProject.workspacePath ? 'Change' : 'Choose'}
                </button>
              </div>

              {activeProject.workspacePath ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-claude-border bg-claude-bg/70 px-3 py-2 font-mono text-[11px] text-claude-textSecondary">
                  <span className="min-w-0 flex-1 truncate" title={activeProject.workspacePath}>
                    {activeProject.workspacePath}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateProject(activeProject.id, { workspacePath: '' })}
                    aria-label="Clear local workspace folder"
                    className="shrink-0 rounded p-0.5 text-claude-textMuted hover:text-claude-text"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-claude-border bg-claude-bg/40 px-3 py-2 text-[11px] text-claude-textMuted">
                  No local folder linked — uses neutral scratchpad when needed.
                </div>
              )}
            </div>

            {/* Instructions */}
            <div className="rounded-2xl border border-claude-border bg-claude-surface/45 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-claude-text">Instructions</div>
                  <div className="text-[11px] text-claude-textMuted">
                    Applied automatically to every chat in this project.
                  </div>
                </div>
                {!editingInstructions && (
                  <button
                    type="button"
                    onClick={() => {
                      setInstructionsDraft(activeProject.customInstructions || '');
                      setEditingInstructions(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-claude-borderStrong bg-claude-surface px-2.5 py-1 text-[11px] font-medium text-claude-text transition hover:bg-claude-surfaceHover"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                )}
              </div>

              {editingInstructions ? (
                <div className="space-y-2">
                  <textarea
                    autoFocus
                    rows={5}
                    value={instructionsDraft}
                    onChange={(e) => setInstructionsDraft(e.target.value)}
                    placeholder="Set coding conventions, persona, tone, architecture rules..."
                    className="w-full rounded-xl border border-claude-accent bg-claude-input p-2.5 text-xs leading-relaxed text-claude-text focus:outline-none"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingInstructions(false)}
                      className="rounded-lg border border-claude-border px-2.5 py-1 text-[11px] text-claude-textSecondary hover:bg-claude-surfaceHover"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateProject(activeProject.id, {
                          customInstructions: instructionsDraft.trim(),
                        });
                        setEditingInstructions(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-claude-accent px-3 py-1 text-[11px] font-medium text-white hover:bg-claude-accentHover"
                    >
                      <Check className="h-3 w-3" />
                      Save
                    </button>
                  </div>
                </div>
              ) : activeProject.customInstructions ? (
                <p className="line-clamp-4 whitespace-pre-wrap rounded-xl bg-claude-bg/60 p-2.5 text-xs leading-relaxed text-claude-textSecondary">
                  {activeProject.customInstructions}
                </p>
              ) : (
                <div className="rounded-xl border border-dashed border-claude-border bg-claude-bg/40 px-3 py-2 text-[11px] text-claude-textMuted">
                  Add custom instructions to guide AI responses inside {activeProject.name}.
                </div>
              )}
            </div>

            {/* Project Knowledge Files */}
            <div className="rounded-2xl border border-claude-border bg-claude-surface/45 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-claude-text">
                    Files ({activeProject.knowledgeDocs?.length || 0})
                  </div>
                  <div className="text-[11px] text-claude-textMuted">
                    Injected as project context for all chats here.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const files = await window.openGravity.pickFiles();
                    if (!files?.length) return;
                    const docs: KnowledgeDoc[] = files
                      .filter((f) => f.textContent)
                      .map((f) => ({
                        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        name: f.name,
                        path: f.path,
                        content: f.textContent || '',
                        sizeBytes: f.size,
                        addedAt: Date.now(),
                      }));
                    if (docs.length > 0) {
                      updateProject(activeProject.id, {
                        knowledgeDocs: [...(activeProject.knowledgeDocs || []), ...docs],
                      });
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-claude-borderStrong bg-claude-surface px-2.5 py-1 text-[11px] font-medium text-claude-text transition hover:bg-claude-surfaceHover"
                >
                  <FilePlus2 className="h-3 w-3 text-claude-accent" />
                  Add files
                </button>
              </div>

              {totalKnowledgeBytes > 0 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-claude-textMuted">
                    <span>Project knowledge capacity</span>
                    <span>{knowledgePct}%</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-claude-bg/80">
                    <div
                      className="h-full bg-claude-accent transition-all"
                      style={{ width: `${knowledgePct}%` }}
                    />
                  </div>
                </div>
              )}

              {(activeProject.knowledgeDocs?.length || 0) === 0 ? (
                <div className="rounded-xl border border-dashed border-claude-border bg-claude-bg/40 px-3 py-4 text-center text-[11px] text-claude-textMuted">
                  No knowledge files attached yet. Add PRDs, specs, or reference docs.
                </div>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto">
                  {activeProject.knowledgeDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-claude-border bg-claude-bg/60 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-claude-text">{doc.name}</div>
                          <div className="text-[10px] text-claude-textMuted">
                            {(doc.sizeBytes / 1024).toFixed(1)} KB
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${doc.name}`}
                        onClick={() =>
                          updateProject(activeProject.id, {
                            knowledgeDocs: activeProject.knowledgeDocs.filter((d) => d.id !== doc.id),
                          })
                        }
                        className="rounded p-1 text-claude-textMuted hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {createModalNode}
    </div>
  );
};
