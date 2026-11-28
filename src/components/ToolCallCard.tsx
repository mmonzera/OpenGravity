import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Terminal,
  FileCode2,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldAlert,
  Plug,
} from 'lucide-react';
import { ToolCallItem } from '../types';

interface ToolCallCardProps {
  toolCall: ToolCallItem;
  onDecision?: (toolCallId: string, decision: 'approve' | 'always-allow' | 'deny') => void;
}

export const ToolCallCard: React.FC<ToolCallCardProps> = ({ toolCall, onDecision }) => {
  const [expanded, setExpanded] = useState(
    toolCall.status === 'pending-approval' || toolCall.status === 'error'
  );

  const statusBadge = () => {
    switch (toolCall.status) {
      case 'pending-approval':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-400">
            <ShieldAlert className="h-3 w-3" />
            Needs Approval
          </span>
        );
      case 'running':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-claude-accentSoft px-2 py-0.5 text-[11px] font-medium text-claude-accent">
            <Loader2 className="h-3 w-3 animate-spin" />
            Running
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            Done
          </span>
        );
      case 'denied':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-500/20 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
            <XCircle className="h-3 w-3" />
            Denied
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-400">
            <XCircle className="h-3 w-3" />
            Error
          </span>
        );
    }
  };

  const Icon =
    toolCall.source === 'mcp'
      ? Plug
      : toolCall.name.includes('command') || toolCall.name.includes('bash')
      ? Terminal
      : FileCode2;

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-claude-border bg-claude-surface/80 transition-colors">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-claude-surfaceHover/60"
      >
        <div className="flex min-w-0 items-center gap-2">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
          )}
          <Icon className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
          <span className="truncate font-mono font-medium text-claude-text">{toolCall.name}</span>
          <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-claude-textMuted">
            {toolCall.source}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {toolCall.finishedAt && toolCall.startedAt && (
            <span className="text-[11px] text-claude-textMuted">
              {((toolCall.finishedAt - toolCall.startedAt) / 1000).toFixed(1)}s
            </span>
          )}
          {statusBadge()}
        </div>
      </button>

      {toolCall.status === 'pending-approval' && onDecision && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/20 bg-amber-500/10 px-3 py-2">
          <span className="text-xs text-amber-200">
            Allow OpenCode Go Harness to run <code className="font-mono">{toolCall.name}</code>?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDecision(toolCall.id, 'deny')}
              className="rounded-lg border border-claude-border px-2.5 py-1 text-xs font-medium text-claude-textSecondary hover:bg-black/20"
            >
              Deny
            </button>
            <button
              type="button"
              onClick={() => onDecision(toolCall.id, 'always-allow')}
              className="rounded-lg border border-claude-border px-2.5 py-1 text-xs font-medium text-claude-text hover:bg-black/20"
            >
              Always Allow
            </button>
            <button
              type="button"
              onClick={() => onDecision(toolCall.id, 'approve')}
              className="rounded-lg bg-claude-accent px-3 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
            >
              Approve
            </button>
          </div>
        </div>
      )}

      {expanded && (
        <div className="space-y-2 border-t border-claude-border bg-black/20 p-3 text-xs">
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
              Input Arguments
            </div>
            <pre className="max-h-40 overflow-auto rounded-lg bg-claude-code p-2 font-mono text-[11px] text-claude-textSecondary">
              {JSON.stringify(toolCall.args, null, 2)}
            </pre>
          </div>

          {toolCall.diff && (
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
                File Change: {toolCall.diff.path}
              </div>
              <pre className="max-h-44 overflow-auto rounded-lg bg-claude-code p-2 font-mono text-[11px] text-emerald-300/90">
                {toolCall.diff.after?.slice(0, 2500)}
              </pre>
            </div>
          )}

          {toolCall.output && (
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
                Output
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-claude-code p-2 font-mono text-[11px] text-claude-text">
                {toolCall.output}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
