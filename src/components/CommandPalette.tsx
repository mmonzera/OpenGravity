import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MessageSquare,
  FolderKanban,
  Plus,
  SunMoon,
  Settings,
  Plug,
  Sparkles,
  Download,
  Clock,
  ListChecks,
  Telescope,
  Minimize2,
  Globe,
  TerminalSquare,
  Columns2,
  Volume2,
} from 'lucide-react';
import { Conversation, Project } from '../types';

export interface PaletteAction {
  id: string;
  group: 'Actions' | 'Conversations' | 'Projects';
  label: string;
  hint?: string;
  icon: 'plus' | 'theme' | 'settings' | 'mcp' | 'skills' | 'export' | 'chat' | 'project' | 'schedule' | 'tasks' | 'research' | 'compact' | 'browser' | 'sandbox' | 'split' | 'voice';
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  conversations: Conversation[];
  projects: Project[];
  hasActiveChat: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onSelectProject: (id: string) => void;
  onToggleTheme: () => void;
  onOpenSettings: (tab?: string) => void;
  onOpenSkills: () => void;
  onOpenScheduled: () => void;
  onToggleCowork: () => void;
  onToggleResearch: () => void;
  onToggleBrowser: () => void;
  onOpenSandbox: () => void;
  onToggleSplit: () => void;
  onToggleVoice: () => void;
  onCompactActive: () => void;
  onOpenMcp: () => void;
  onExportActive: (format?: 'md' | 'pdf') => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  conversations,
  projects,
  hasActiveChat,
  onClose,
  onNewChat,
  onSelectConversation,
  onSelectProject,
  onToggleTheme,
  onOpenSettings,
  onOpenSkills,
  onOpenScheduled,
  onToggleCowork,
  onToggleResearch,
  onToggleBrowser,
  onOpenSandbox,
  onToggleSplit,
  onToggleVoice,
  onCompactActive,
  onOpenMcp,
  onExportActive,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const items = useMemo<PaletteAction[]>(() => {
    const actions: PaletteAction[] = [
      {
        id: 'act-new',
        group: 'Actions',
        label: 'New chat',
        hint: 'Ctrl+N',
        icon: 'plus',
        onRun: () => onNewChat(),
      },
      {
        id: 'act-browser',
        group: 'Actions',
        label: 'Toggle Embedded Browser Pane',
        hint: '/browser',
        icon: 'browser',
        onRun: () => onToggleBrowser(),
      },
      {
        id: 'act-sandbox',
        group: 'Actions',
        label: 'Open Code Execution Sandbox',
        hint: '/sandbox',
        icon: 'sandbox',
        onRun: () => onOpenSandbox(),
      },
      {
        id: 'act-split',
        group: 'Actions',
        label: 'Toggle Split Session (dual chat)',
        hint: '/split',
        icon: 'split',
        onRun: () => onToggleSplit(),
      },
      {
        id: 'act-voice',
        group: 'Actions',
        label: 'Toggle Voice Mode auto-read',
        hint: '/voice',
        icon: 'voice',
        onRun: () => onToggleVoice(),
      },
      {
        id: 'act-research',
        group: 'Actions',
        label: 'Toggle Deep Research Mode',
        hint: '/research',
        icon: 'research',
        onRun: () => onToggleResearch(),
      },
      {
        id: 'act-tasks',
        group: 'Actions',
        label: 'Toggle Cowork & Task Panel',
        hint: '/tasks',
        icon: 'tasks',
        onRun: () => onToggleCowork(),
      },
      {
        id: 'act-skills',
        group: 'Actions',
        label: 'Open Skills Library (synced w/ OpenCode)',
        hint: '/skills',
        icon: 'skills',
        onRun: () => onOpenSkills(),
      },
      {
        id: 'act-scheduled',
        group: 'Actions',
        label: 'Open Scheduled Tasks & Automations',
        hint: '/schedule',
        icon: 'schedule',
        onRun: () => onOpenScheduled(),
      },
      {
        id: 'act-mcp',
        group: 'Actions',
        label: 'Open MCP Connectors & Marketplace',
        hint: '/mcp',
        icon: 'mcp',
        onRun: () => onOpenMcp(),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: 'Toggle dark / light theme',
        icon: 'theme',
        onRun: () => onToggleTheme(),
      },
      {
        id: 'act-settings',
        group: 'Actions',
        label: 'Open Settings',
        hint: 'Ctrl+,',
        icon: 'settings',
        onRun: () => onOpenSettings('general'),
      },
      {
        id: 'act-usage',
        group: 'Actions',
        label: 'View Token Usage & Telemetry',
        icon: 'settings',
        onRun: () => onOpenSettings('usage'),
      },
      {
        id: 'act-memory',
        group: 'Actions',
        label: 'Manage Long-Term Memory',
        icon: 'settings',
        onRun: () => onOpenSettings('capabilities'),
      },
    ];

    if (hasActiveChat) {
      actions.push(
        {
          id: 'act-compact',
          group: 'Actions',
          label: 'Compact current chat context',
          hint: '/compact',
          icon: 'compact',
          onRun: () => onCompactActive(),
        },
        {
          id: 'act-export-md',
          group: 'Actions',
          label: 'Export current chat (Markdown)',
          icon: 'export',
          onRun: () => onExportActive('md'),
        },
        {
          id: 'act-export-pdf',
          group: 'Actions',
          label: 'Export current chat (PDF)',
          icon: 'export',
          onRun: () => onExportActive('pdf'),
        }
      );
    }

    const convItems: PaletteAction[] = conversations.slice(0, 20).map((c) => ({
      id: `conv-${c.id}`,
      group: 'Conversations',
      label: c.title || 'Untitled Chat',
      hint: c.model.replace('opencode-go/', ''),
      icon: 'chat',
      onRun: () => onSelectConversation(c.id),
    }));

    const projItems: PaletteAction[] = projects.map((p) => ({
      id: `proj-${p.id}`,
      group: 'Projects',
      label: p.name,
      hint: p.workspacePath,
      icon: 'project',
      onRun: () => onSelectProject(p.id),
    }));

    const all = [...actions, ...convItems, ...projItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        (i.hint && i.hint.toLowerCase().includes(q)) ||
        i.group.toLowerCase().includes(q)
    );
  }, [
    query,
    conversations,
    projects,
    hasActiveChat,
    onNewChat,
    onSelectConversation,
    onSelectProject,
    onToggleTheme,
    onOpenSettings,
    onOpenSkills,
    onOpenScheduled,
    onToggleCowork,
    onToggleResearch,
    onToggleBrowser,
    onOpenSandbox,
    onToggleSplit,
    onToggleVoice,
    onCompactActive,
    onOpenMcp,
    onExportActive,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[selectedIdx]) {
        e.preventDefault();
        items[selectedIdx].onRun();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, selectedIdx, onClose]);

  if (!open) return null;

  const renderIcon = (type: PaletteAction['icon']) => {
    switch (type) {
      case 'plus':
        return <Plus className="h-4 w-4 text-claude-accent" />;
      case 'theme':
        return <SunMoon className="h-4 w-4 text-claude-textMuted" />;
      case 'settings':
        return <Settings className="h-4 w-4 text-claude-textMuted" />;
      case 'mcp':
        return <Plug className="h-4 w-4 text-claude-accent" />;
      case 'skills':
        return <Sparkles className="h-4 w-4 text-claude-accent" />;
      case 'schedule':
        return <Clock className="h-4 w-4 text-claude-accent" />;
      case 'tasks':
        return <ListChecks className="h-4 w-4 text-claude-accent" />;
      case 'research':
        return <Telescope className="h-4 w-4 text-claude-accent" />;
      case 'compact':
        return <Minimize2 className="h-4 w-4 text-claude-textMuted" />;
      case 'browser':
        return <Globe className="h-4 w-4 text-claude-accent" />;
      case 'sandbox':
        return <TerminalSquare className="h-4 w-4 text-claude-accent" />;
      case 'split':
        return <Columns2 className="h-4 w-4 text-claude-textMuted" />;
      case 'voice':
        return <Volume2 className="h-4 w-4 text-claude-accent" />;
      case 'export':
        return <Download className="h-4 w-4 text-claude-textMuted" />;
      case 'project':
        return <FolderKanban className="h-4 w-4 text-claude-textMuted" />;
      default:
        return <MessageSquare className="h-4 w-4 text-claude-textMuted" />;
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 pt-[14vh] p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Command palette"
        className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-claude-border px-4 py-3">
          <Search className="h-4 w-4 text-claude-textMuted" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats, projects, or run a command..."
            className="flex-1 bg-transparent text-sm text-claude-text placeholder:text-claude-textMuted focus:outline-none"
          />
          <span className="rounded border border-claude-border px-1.5 py-0.5 font-mono text-[10px] text-claude-textMuted">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-claude-textMuted">
              No matching chats or commands
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.onRun();
                  onClose();
                }}
                onMouseEnter={() => setSelectedIdx(idx)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition ${
                  idx === selectedIdx
                    ? 'bg-claude-surface text-claude-text'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {renderIcon(item.icon)}
                  <span className="truncate font-medium">{item.label}</span>
                </span>
                <span className="shrink-0 text-[11px] text-claude-textMuted">
                  {item.hint || item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
