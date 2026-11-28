import React, { useMemo, useState } from 'react';
import {
  Plus,
  MessageSquare,
  FolderKanban,
  Star,
  Trash2,
  Settings,
  Plug,
  PanelLeftClose,
  Search,
  Sparkles,
  Zap,
  Layers,
  MoreHorizontal,
  Pencil,
  Brain,
  SunMoon,
  ChevronDown,
  ArrowDownCircle,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { Conversation, Project, ThemeMode, UpdateState } from '../types';
import { OpenGravityLogo } from './OpenGravityLogo';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onToggleStar: (id: string) => void;
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onOpenProjectsModal: () => void;
  onOpenSkillsModal: () => void;
  onOpenScheduledModal: () => void;
  onOpenMcpModal: () => void;
  onOpenSettingsModal: (tab?: string) => void;
  onOpenCommandPalette: () => void;
  onOpenSpotlight: () => void;
  onOpenArtifacts?: () => void;
  hasArtifacts: boolean;
  skillsCount?: number;
  scheduledCount?: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  userName: string;
  platform: string;
  updateState: UpdateState | null;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
}

function getDateBucket(ts: number): 'Today' | 'Yesterday' | 'Previous 7 days' | 'Older' {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86400000;
  if (ts >= startOfToday) return 'Today';
  if (ts >= startOfToday - oneDay) return 'Yesterday';
  if (ts >= startOfToday - 7 * oneDay) return 'Previous 7 days';
  return 'Older';
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onToggleStar,
  projects,
  activeProjectId,
  onSelectProject,
  onOpenProjectsModal,
  onOpenSkillsModal,
  onOpenScheduledModal,
  onOpenMcpModal,
  onOpenSettingsModal,
  onOpenCommandPalette,
  onOpenSpotlight,
  onOpenArtifacts,
  hasArtifacts,
  skillsCount = 0,
  scheduledCount = 0,
  theme,
  onToggleTheme,
  userName,
  platform,
  updateState,
  onDownloadUpdate,
  onInstallUpdate,
}) => {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const isMac = platform === 'darwin';

  const groupedRecent = useMemo(() => {
    const recent = conversations.filter((c) => !c.starred);
    const buckets: Record<'Today' | 'Yesterday' | 'Previous 7 days' | 'Older', Conversation[]> = {
      Today: [],
      Yesterday: [],
      'Previous 7 days': [],
      Older: [],
    };
    for (const c of recent) {
      buckets[getDateBucket(c.updatedAt || c.createdAt)].push(c);
    }
    return buckets;
  }, [conversations]);

  if (collapsed) return null;

  const starred = conversations.filter((c) => c.starred);

  return (
    <aside className="flex h-full w-[288px] shrink-0 flex-col border-r border-claude-border bg-claude-sidebar select-none">
      {/* Top Header */}
      <div
        className={`drag-region flex h-12 shrink-0 items-center justify-between pr-3.5 ${
          isMac ? 'pl-20' : 'pl-3.5'
        }`}
      >
        <div className="no-drag flex min-w-0 items-center gap-2.5">
          <OpenGravityLogo variant="tile" className="h-6 w-6 shrink-0" />
          <span className="truncate font-serif text-[16px] font-medium tracking-tight text-claude-text">
            OpenGravity
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          className="no-drag shrink-0 rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Nav */}
      <div className="shrink-0 space-y-0.5 px-2.5 pb-2 pt-1">
        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-claude-text transition hover:bg-claude-surfaceHover"
        >
          <Plus className="og-brand-gradient h-4 w-4 shrink-0 rounded-full p-0.5 text-white shadow-sm" />
          <span>New chat</span>
          <span className="ml-auto text-[11px] text-claude-textMuted">Ctrl+N</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
          <span>Search</span>
          <span className="ml-auto text-[11px] text-claude-textMuted">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectProject(null)}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs transition ${
            activeProjectId === null
              ? 'bg-claude-surface font-medium text-claude-text'
              : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
          <span>Chats</span>
        </button>

        <button
          type="button"
          onClick={onOpenProjectsModal}
          className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <span className="flex items-center gap-2.5">
            <FolderKanban className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
            <span>Projects</span>
          </span>
          {activeProjectId && (
            <span className="truncate rounded bg-claude-accentSoft px-1.5 py-0.5 text-[10px] text-claude-accent">
              {projects.find((p) => p.id === activeProjectId)?.name}
            </span>
          )}
        </button>

        {hasArtifacts && onOpenArtifacts && (
          <button
            type="button"
            onClick={onOpenArtifacts}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <Layers className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
            <span>Artifacts</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSkillsModal}
          className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <span className="flex items-center gap-2.5">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
            <span>Skills</span>
          </span>
          {skillsCount > 0 && (
            <span className="font-mono text-[10px] text-claude-textMuted">
              {skillsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenScheduledModal}
          className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <span className="flex items-center gap-2.5">
            <Clock className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
            <span>Scheduled</span>
          </span>
          {scheduledCount > 0 && (
            <span className="rounded bg-claude-accentSoft px-1.5 py-0.5 text-[10px] text-claude-accent">
              {scheduledCount}
            </span>
          )}
        </button>
      </div>

      {/* Scrollable Conversations */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
        {starred.length > 0 && (
          <div>
            <div className="mb-1 px-2 text-[11px] font-medium text-claude-textMuted">Starred</div>
            <div className="space-y-0.5">
              {starred.map((conv) => (
                <ConversationRow
                  key={conv.id}
                  conv={conv}
                  active={conv.id === activeConversationId}
                  onSelect={() => onSelectConversation(conv.id)}
                  onRename={(t) => onRenameConversation(conv.id, t)}
                  onDelete={() => onDeleteConversation(conv.id)}
                  onToggleStar={() => onToggleStar(conv.id)}
                />
              ))}
            </div>
          </div>
        )}

        {conversations.length === 0 ? (
          <div className="px-2 py-3 text-xs text-claude-textMuted">No conversations yet.</div>
        ) : (
          (['Today', 'Yesterday', 'Previous 7 days', 'Older'] as const).map((bucket) => {
            const list = groupedRecent[bucket];
            if (list.length === 0) return null;
            return (
              <div key={bucket}>
                <div className="mb-1 px-2 text-[11px] font-medium text-claude-textMuted">
                  {bucket}
                </div>
                <div className="space-y-0.5">
                  {list.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conv={conv}
                      active={conv.id === activeConversationId}
                      onSelect={() => onSelectConversation(conv.id)}
                      onRename={(t) => onRenameConversation(conv.id, t)}
                      onDelete={() => onDeleteConversation(conv.id)}
                      onToggleStar={() => onToggleStar(conv.id)}
                    />
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* In-App Update Banner */}
      {updateState &&
        (updateState.status === 'available' ||
          updateState.status === 'downloading' ||
          updateState.status === 'downloaded') && (
          <div className="mx-2.5 mb-2 rounded-xl border border-claude-accent/35 bg-claude-accentSoft p-2.5 text-xs">
            {updateState.status === 'available' && (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium text-claude-text">
                    Update v{updateState.latestVersion}
                  </div>
                  <div className="text-[10px] text-claude-textSecondary">Ready to download</div>
                </div>
                <button
                  type="button"
                  onClick={onDownloadUpdate}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-claude-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-claude-accentHover"
                >
                  <ArrowDownCircle className="h-3 w-3" />
                  Update
                </button>
              </div>
            )}
            {updateState.status === 'downloading' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-claude-text">
                  <span>Downloading v{updateState.latestVersion}...</span>
                  <span>{updateState.percent ?? 0}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-claude-bg/60">
                  <div
                    className="h-full bg-claude-accent transition-all duration-150"
                    style={{ width: `${updateState.percent ?? 0}%` }}
                  />
                </div>
              </div>
            )}
            {updateState.status === 'downloaded' && (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium text-claude-text">
                    v{updateState.latestVersion} ready
                  </div>
                  <div className="text-[10px] text-claude-textSecondary">Restart to apply</div>
                </div>
                <button
                  type="button"
                  onClick={onInstallUpdate}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-claude-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-claude-accentHover"
                >
                  <RefreshCw className="h-3 w-3" />
                  Install
                </button>
              </div>
            )}
          </div>
        )}

      {/* Footer User Menu */}
      <div className="relative shrink-0 border-t border-claude-border p-2.5">
        {showUserMenu && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
            <div className="absolute bottom-full left-2.5 right-2.5 z-50 mb-2 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1.5 text-xs shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  onOpenSettingsModal('general');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
                <span className="ml-auto text-[10px] text-claude-textMuted">Ctrl+,</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  onOpenSettingsModal('capabilities');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <Brain className="h-3.5 w-3.5" />
                <span>Memory &amp; Web</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  onOpenSkillsModal();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <Sparkles className="h-3.5 w-3.5 text-claude-accent" />
                <span>Skills Library</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  onOpenScheduledModal();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Scheduled Tasks</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  onOpenMcpModal();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <Plug className="h-3.5 w-3.5 text-claude-accent" />
                <span>MCP / Connectors</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  onOpenSpotlight();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <Zap className="h-3.5 w-3.5 text-claude-accent" />
                <span>Quick Launcher</span>
                <span className="ml-auto text-[10px] text-claude-textMuted">Alt+Space</span>
              </button>
              <div className="my-1 border-t border-claude-border" />
              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                  setShowUserMenu(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <span className="flex items-center gap-2.5">
                  <SunMoon className="h-3.5 w-3.5" />
                  <span>Theme</span>
                </span>
                <span className="capitalize text-[11px] text-claude-textMuted">{theme}</span>
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => setShowUserMenu((v) => !v)}
          aria-label="User menu and settings"
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-claude-accent/20 text-[11px] font-semibold text-claude-accent">
              {userName.slice(0, 1).toUpperCase()}
            </div>
            <span className="truncate font-medium text-claude-text">{userName}</span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
        </button>
      </div>
    </aside>
  );
};

const ConversationRow: React.FC<{
  conv: Conversation;
  active: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onToggleStar: () => void;
}> = ({ conv, active, onSelect, onRename, onDelete, onToggleStar }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(conv.title);
  const [menuOpen, setMenuOpen] = useState(false);

  const commitRename = () => {
    const clean = draft.trim();
    if (clean && clean !== conv.title) {
      onRename(clean);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="px-1.5 py-1">
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename();
            if (e.key === 'Escape') {
              setDraft(conv.title);
              setEditing(false);
            }
          }}
          className="w-full rounded-lg border border-claude-accent bg-claude-input px-2.5 py-1 text-xs text-claude-text focus:outline-none"
        />
      </div>
    );
  }

  const convStreaming = Boolean(conv.messages?.some((m) => m.isStreaming));

  return (
    <div
      onClick={onSelect}
      className={`group relative flex w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition ${
        active
          ? 'bg-claude-surface font-medium text-claude-text'
          : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
      }`}
    >
      {convStreaming && (
        <span
          className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-claude-accent shadow-[0_0_8px_rgba(124,92,255,0.85)]"
          title="Generating in background..."
        />
      )}
      <span className="min-w-0 flex-1 truncate">{conv.title || 'Untitled Chat'}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((v) => !v);
        }}
        aria-label={`Options for ${conv.title}`}
        className="rounded p-0.5 text-claude-textMuted opacity-0 transition hover:bg-black/20 hover:text-claude-text group-hover:opacity-100"
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
      </button>

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(false);
            }}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full z-50 mt-1 w-36 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1 text-xs shadow-xl"
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToggleStar();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Star className={`h-3.5 w-3.5 ${conv.starred ? 'fill-amber-400 text-amber-400' : ''}`} />
              <span>{conv.starred ? 'Unstar' : 'Star'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setDraft(conv.title);
                setEditing(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete();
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
  );
};
