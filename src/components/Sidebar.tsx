import React, { useState } from 'react';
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
} from 'lucide-react';
import { Conversation, McpServerConfig, Project } from '../types';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onToggleStar: (id: string) => void;
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onOpenProjectsModal: () => void;
  onOpenMcpModal: () => void;
  onOpenSettingsModal: () => void;
  onOpenSpotlight: () => void;
  mcpServers: McpServerConfig[];
  opencodeHealth: { available: boolean; version: string };
  userName: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onToggleStar,
  projects,
  activeProjectId,
  onSelectProject,
  onOpenProjectsModal,
  onOpenMcpModal,
  onOpenSettingsModal,
  onOpenSpotlight,
  mcpServers,
  opencodeHealth,
  userName,
}) => {
  const [search, setSearch] = useState('');

  if (collapsed) return null;

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(search.toLowerCase())
  );
  const starred = filtered.filter((c) => c.starred);
  const recent = filtered.filter((c) => !c.starred);
  const connectedMcpCount = mcpServers.filter((s) => s.status === 'connected').length;

  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-claude-border bg-claude-sidebar select-none">
      {/* Top Brand Header aligned to h-12 titlebar */}
      <div className="drag-region flex h-12 shrink-0 items-center justify-between border-b border-claude-border px-3.5">
        <div className="no-drag flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-claude-accent text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate font-serif text-[15px] font-medium leading-none tracking-tight text-claude-text">
              OpenGravity
            </div>
            <div className="mt-1 flex items-center gap-1.5 truncate text-[10px] leading-none text-claude-textMuted">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  opencodeHealth.available ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span className="truncate">
                OpenCode Go {opencodeHealth.available ? opencodeHealth.version : 'CLI'}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          className="no-drag shrink-0 rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Actions */}
      <div className="shrink-0 space-y-1.5 px-3 pb-2 pt-3">
        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center gap-2 rounded-xl border border-claude-borderStrong bg-claude-surface px-3 py-2 text-sm font-medium text-claude-text shadow-sm transition hover:bg-claude-surfaceHover"
        >
          <Plus className="h-4 w-4 shrink-0 text-claude-accent" />
          <span>New chat</span>
          <span className="ml-auto text-[11px] text-claude-textMuted">Ctrl+N</span>
        </button>

        <button
          type="button"
          onClick={onOpenSpotlight}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <Zap className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
          <span className="truncate">Quick Launcher</span>
          <span className="ml-auto shrink-0 text-[10px] text-claude-textMuted">Alt+Space</span>
        </button>

        <div className="relative pt-0.5">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-claude-textMuted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats..."
            className="w-full rounded-lg border border-claude-border bg-claude-bg/60 py-1.5 pl-8 pr-2.5 text-xs text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
        {/* Projects */}
        <div>
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
              Projects
            </span>
            <button
              type="button"
              onClick={onOpenProjectsModal}
              className="text-[11px] font-medium text-claude-accent hover:underline"
            >
              Manage
            </button>
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onSelectProject(null)}
              className={`flex w-full min-w-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                activeProjectId === null
                  ? 'bg-claude-surface font-medium text-claude-text'
                  : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
              <span className="min-w-0 flex-1 truncate">All Chats (No Project)</span>
            </button>
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectProject(p.id)}
                className={`flex w-full min-w-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                  activeProjectId === p.id
                    ? 'bg-claude-accentSoft font-medium text-claude-accent'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                }`}
              >
                <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Starred */}
        {starred.length > 0 && (
          <div>
            <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
              Starred
            </div>
            <div className="space-y-0.5">
              {starred.map((conv) => (
                <ConversationRow
                  key={conv.id}
                  conv={conv}
                  active={conv.id === activeConversationId}
                  onSelect={() => onSelectConversation(conv.id)}
                  onDelete={() => onDeleteConversation(conv.id)}
                  onToggleStar={() => onToggleStar(conv.id)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Recents */}
        <div>
          <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
            Recents
          </div>
          {recent.length === 0 ? (
            <div className="px-2 py-2 text-xs text-claude-textMuted">No conversations yet.</div>
          ) : (
            <div className="space-y-0.5">
              {recent.map((conv) => (
                <ConversationRow
                  key={conv.id}
                  conv={conv}
                  active={conv.id === activeConversationId}
                  onSelect={() => onSelectConversation(conv.id)}
                  onDelete={() => onDeleteConversation(conv.id)}
                  onToggleStar={() => onToggleStar(conv.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer: MCP Host & Settings */}
      <div className="shrink-0 space-y-1 border-t border-claude-border p-2.5">
        <button
          type="button"
          onClick={onOpenMcpModal}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <span className="flex items-center gap-2">
            <Plug className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
            <span>MCP Servers</span>
          </span>
          <span className="rounded-full bg-claude-surface px-2 py-0.5 text-[10px] text-claude-textMuted">
            {connectedMcpCount}/{mcpServers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettingsModal}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <span className="flex min-w-0 items-center gap-2">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-claude-accent/20 text-[10px] font-bold text-claude-accent">
              {userName.slice(0, 1).toUpperCase()}
            </div>
            <span className="truncate">{userName}</span>
          </span>
          <Settings className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
        </button>
      </div>
    </aside>
  );
};

const ConversationRow: React.FC<{
  conv: Conversation;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onToggleStar: () => void;
}> = ({ conv, active, onSelect, onDelete, onToggleStar }) => (
  <div
    onClick={onSelect}
    className={`group flex w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition ${
      active
        ? 'bg-claude-surface font-medium text-claude-text shadow-sm'
        : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
    }`}
  >
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
      <span className="min-w-0 flex-1 truncate">{conv.title || 'Untitled Chat'}</span>
    </div>
    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleStar();
        }}
        className="rounded p-1 hover:bg-black/20"
        title="Star"
      >
        <Star
          className={`h-3 w-3 ${
            conv.starred ? 'fill-amber-400 text-amber-400' : 'text-claude-textMuted'
          }`}
        />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className="rounded p-1 text-claude-textMuted hover:bg-black/20 hover:text-red-400"
        title="Delete"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  </div>
);
