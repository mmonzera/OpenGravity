import React from 'react';
import {
  Sparkles,
  Telescope,
  Minimize2,
  ListChecks,
  Clock,
  Plug,
  Download,
  EyeOff,
  FileCode2,
  FolderKanban,
  FileText,
  Globe,
  TerminalSquare,
  Columns2,
  Volume2,
  LayoutGrid,
} from 'lucide-react';

export interface ComposerPopupItem {
  id: string;
  kind: 'command' | 'skill' | 'file' | 'project' | 'doc' | 'mcp';
  label: string;
  description: string;
  badge?: string;
  payload?: any;
}

interface MentionSlashPopupProps {
  mode: 'slash' | 'mention' | null;
  items: ComposerPopupItem[];
  selectedIndex: number;
  onHover: (idx: number) => void;
  onSelect: (item: ComposerPopupItem) => void;
}

export const MentionSlashPopup: React.FC<MentionSlashPopupProps> = ({
  mode,
  items,
  selectedIndex,
  onHover,
  onSelect,
}) => {
  if (!mode || items.length === 0) return null;

  const renderIcon = (item: ComposerPopupItem) => {
    if (item.kind === 'skill') return <Sparkles className="h-3.5 w-3.5 text-claude-accent" />;
    if (item.kind === 'file') return <FileCode2 className="h-3.5 w-3.5 text-claude-accent" />;
    if (item.kind === 'project') return <FolderKanban className="h-3.5 w-3.5 text-claude-accent" />;
    if (item.kind === 'doc') return <FileText className="h-3.5 w-3.5 text-claude-accent" />;
    if (item.kind === 'mcp') return <Plug className="h-3.5 w-3.5 text-claude-accent" />;

    switch (item.id) {
      case 'cmd-research':
        return <Telescope className="h-3.5 w-3.5 text-claude-accent" />;
      case 'cmd-compact':
        return <Minimize2 className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-tasks':
        return <ListChecks className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-schedule':
        return <Clock className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-skills':
        return <Sparkles className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-mcp':
        return <Plug className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-export':
        return <Download className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-incognito':
        return <EyeOff className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-browser':
        return <Globe className="h-3.5 w-3.5 text-claude-accent" />;
      case 'cmd-sandbox':
        return <TerminalSquare className="h-3.5 w-3.5 text-claude-accent" />;
      case 'cmd-split':
        return <Columns2 className="h-3.5 w-3.5 text-claude-textMuted" />;
      case 'cmd-voice':
        return <Volume2 className="h-3.5 w-3.5 text-claude-accent" />;
      case 'cmd-canvas':
        return <LayoutGrid className="h-3.5 w-3.5 text-claude-accent" />;
      default:
        return <Sparkles className="h-3.5 w-3.5 text-claude-textMuted" />;
    }
  };

  return (
    <div className="absolute bottom-full left-0 z-50 mb-2 w-full max-w-md overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl">
      <div className="flex items-center justify-between border-b border-claude-border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
        <span>{mode === 'slash' ? 'Slash Commands & Skills' : 'Mention Files, Projects & MCP'}</span>
        <span>↑↓ · Enter / Tab</span>
      </div>
      <div className="max-h-60 overflow-y-auto p-1.5">
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onMouseEnter={() => onHover(idx)}
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(item);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
              idx === selectedIndex
                ? 'bg-claude-accentSoft text-claude-text'
                : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {renderIcon(item)}
              <span className="truncate font-mono font-medium text-claude-text">{item.label}</span>
              <span className="truncate text-[11px] text-claude-textMuted">{item.description}</span>
            </span>
            {item.badge && (
              <span className="shrink-0 rounded bg-claude-bg px-1.5 py-0.5 text-[9px] uppercase text-claude-textMuted">
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
