import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Terminal,
  FileCode2,
  FileText,
  Search,
  Globe,
  Check,
  XCircle,
  Loader2,
  ShieldAlert,
  Plug,
  TerminalSquare,
  Sparkles,
  Bot,
  ListChecks,
  Copy,
  Activity,
} from 'lucide-react';
import { ToolCallItem } from '../types';
import { describeToolCall, summarizeToolGroup } from '../utils/toolSummary';

interface ToolCallCardProps {
  toolCall: ToolCallItem;
  onDecision?: (toolCallId: string, decision: 'approve' | 'always-allow' | 'deny') => void;
  compact?: boolean;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.max(10, Math.round(ms))}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function getCategoryIcon(category: ReturnType<typeof describeToolCall>['category']) {
  switch (category) {
    case 'read':
      return FileText;
    case 'edit':
      return FileCode2;
    case 'command':
      return Terminal;
    case 'search':
      return Search;
    case 'web':
    case 'browser':
      return Globe;
    case 'mcp':
      return Plug;
    case 'sandbox':
      return TerminalSquare;
    case 'skill':
      return Sparkles;
    case 'subagent':
      return Bot;
    case 'task':
      return ListChecks;
    default:
      return Activity;
  }
}

export const ToolCallCard: React.FC<ToolCallCardProps> = ({ toolCall, onDecision, compact }) => {
  const [expanded, setExpanded] = useState(
    toolCall.status === 'pending-approval' || toolCall.status === 'error'
  );
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [liveElapsedMs, setLiveElapsedMs] = useState(() =>
    Math.max(0, Date.now() - toolCall.startedAt)
  );

  useEffect(() => {
    if (toolCall.status === 'pending-approval' || toolCall.status === 'error') {
      setExpanded(true);
    }
  }, [toolCall.status]);

  useEffect(() => {
    if (toolCall.status !== 'running') return;
    const timer = window.setInterval(() => {
      setLiveElapsedMs(Math.max(0, Date.now() - toolCall.startedAt));
    }, 100);
    return () => window.clearInterval(timer);
  }, [toolCall.status, toolCall.startedAt]);

  const desc = useMemo(() => describeToolCall(toolCall), [toolCall]);
  const Icon = getCategoryIcon(desc.category);

  const durationText =
    toolCall.finishedAt && toolCall.startedAt
      ? formatDuration(toolCall.finishedAt - toolCall.startedAt)
      : toolCall.status === 'running'
      ? formatDuration(liveElapsedMs)
      : null;

  const diffPreviewLines = useMemo(() => {
    if (!toolCall.diff) return [];
    const beforeLines = (toolCall.diff.before || '').split(/\r?\n/);
    const afterLines = (toolCall.diff.after || '').split(/\r?\n/);
    const afterSet = new Set(afterLines);
    const beforeSet = new Set(beforeLines);
    const lines: Array<{ type: 'del' | 'add'; text: string }> = [];
    for (const b of beforeLines) {
      if (b && !afterSet.has(b) && lines.length < 35) {
        lines.push({ type: 'del', text: b });
      }
    }
    for (const a of afterLines) {
      if ((a || !toolCall.diff.before) && !beforeSet.has(a) && lines.length < 70) {
        lines.push({ type: 'add', text: a });
      }
    }
    return lines;
  }, [toolCall.diff]);

  const statusIndicator = () => {
    switch (toolCall.status) {
      case 'pending-approval':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-400">
            <ShieldAlert className="h-3 w-3" />
            Approve
          </span>
        );
      case 'running':
        return <Loader2 className="h-3.5 w-3.5 animate-spin text-claude-accent" aria-label="Running" />;
      case 'completed':
        return (
          <Check className="agy-pop h-3.5 w-3.5 text-emerald-400/80" aria-label="Completed" />
        );
      case 'denied':
        return (
          <span className="text-[10px] font-medium text-zinc-400">Denied</span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-red-400">
            <XCircle className="h-3.5 w-3.5" />
            Error
          </span>
        );
    }
  };

  const handleCopyOut = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!toolCall.output) return;
    await navigator.clipboard.writeText(toolCall.output);
    setCopiedOutput(true);
    setTimeout(() => setCopiedOutput(false), 1400);
  };

  const needsHighlightBox =
    toolCall.status === 'pending-approval' || toolCall.status === 'error';

  return (
    <div
      className={`agy-step-enter ${
        toolCall.status === 'pending-approval'
          ? 'my-1.5 overflow-hidden rounded-xl border border-amber-500/35 bg-amber-500/5 px-2.5 py-1.5'
          : toolCall.status === 'error'
          ? 'my-1 overflow-hidden rounded-xl border border-red-500/30 bg-red-500/5 px-2.5 py-1'
          : compact
          ? ''
          : 'my-0.5'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-label={`Inspect ${desc.verb} ${desc.target || toolCall.name}`}
        className={`group/tool flex w-full items-center justify-between gap-2 rounded-lg text-left text-xs transition ${
          needsHighlightBox
            ? 'py-1'
            : 'px-1.5 py-1 hover:bg-claude-surfaceHover/45'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-claude-textMuted transition-transform group-hover/tool:translate-x-0.5" />
          )}
          <Icon
            className={`h-3.5 w-3.5 shrink-0 ${
              toolCall.status === 'running'
                ? 'text-claude-accent'
                : toolCall.status === 'error'
                ? 'text-red-400'
                : 'text-claude-accent/80'
            }`}
          />
          <span
            className={`shrink-0 font-medium ${
              toolCall.status === 'running' ? 'agy-shimmer-text' : 'text-claude-textSecondary'
            }`}
          >
            {desc.verb}
          </span>
          {desc.target && (
            <span className="truncate font-mono text-[11.5px] text-claude-text/90">
              {desc.target}
            </span>
          )}
          {desc.detail && (
            <span className="shrink-0 font-mono text-[10.5px] text-claude-textMuted">
              {desc.detail}
            </span>
          )}
          {desc.diffStats && (desc.diffStats.added > 0 || desc.diffStats.removed > 0) && (
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px]">
              {desc.diffStats.added > 0 && (
                <span className="text-emerald-400">+{desc.diffStats.added}</span>
              )}
              {desc.diffStats.removed > 0 && (
                <span className="text-red-400">-{desc.diffStats.removed}</span>
              )}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {durationText && (
            <span className="font-mono text-[10.5px] tabular-nums text-claude-textMuted/80">
              {durationText}
            </span>
          )}
          {statusIndicator()}
        </div>
      </button>

      {toolCall.status === 'pending-approval' && onDecision && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/20 pt-2">
          <span className="text-xs text-amber-200">
            Allow action <code className="font-mono font-semibold">{toolCall.name}</code>?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDecision(toolCall.id, 'deny')}
              className="agy-press rounded-lg border border-claude-border px-2.5 py-1 text-xs font-medium text-claude-textSecondary hover:bg-black/20"
            >
              Deny
            </button>
            <button
              type="button"
              onClick={() => onDecision(toolCall.id, 'always-allow')}
              className="agy-press rounded-lg border border-claude-border px-2.5 py-1 text-xs font-medium text-claude-text hover:bg-black/20"
            >
              Always Allow
            </button>
            <button
              type="button"
              onClick={() => onDecision(toolCall.id, 'approve')}
              className="agy-press rounded-lg bg-claude-accent px-3 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
            >
              Approve
            </button>
          </div>
        </div>
      )}

      <div className={`agy-accordion-grid ${expanded ? 'open' : ''}`}>
        <div className="agy-accordion-inner">
          <div className="ml-2.5 mt-1 mb-2 space-y-2 border-l border-claude-borderStrong pl-3.5 text-xs">
            {diffPreviewLines.length > 0 && (
              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
                  Diff: {toolCall.diff?.path}
                </div>
                <div className="max-h-48 overflow-auto rounded-lg bg-claude-code py-1 font-mono text-[11px]">
                  {diffPreviewLines.map((line, i) => (
                    <div
                      key={i}
                      className={`px-2.5 py-0.5 whitespace-pre-wrap break-all ${
                        line.type === 'add'
                          ? 'bg-emerald-500/10 text-emerald-300'
                          : 'bg-red-500/10 text-red-300'
                      }`}
                    >
                      {line.type === 'add' ? '+ ' : '- '}
                      {line.text}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {toolCall.output && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
                    Output
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyOut}
                    aria-label="Copy tool output"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
                  >
                    {copiedOutput ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedOutput ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-claude-code p-2.5 font-mono text-[11px] leading-relaxed text-claude-text">
                  {toolCall.output}
                </pre>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
                <span>Arguments</span>
                {toolCall.source !== 'harness' && (
                  <span className="font-mono text-[9px] text-claude-textMuted/75">
                    • {toolCall.source}
                  </span>
                )}
              </div>
              <pre className="max-h-36 overflow-auto rounded-lg bg-claude-code p-2 font-mono text-[11px] text-claude-textSecondary">
                {JSON.stringify(toolCall.args, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AgentActivityGroupProps {
  toolCalls: ToolCallItem[];
  isStreaming: boolean;
  onDecision?: (toolCallId: string, decision: 'approve' | 'always-allow' | 'deny') => void;
}

export const AgentActivityGroup: React.FC<AgentActivityGroupProps> = ({
  toolCalls,
  isStreaming,
  onDecision,
}) => {
  const [groupOpen, setGroupOpen] = useState(false);
  const summary = useMemo(() => summarizeToolGroup(toolCalls || []), [toolCalls]);

  if (!toolCalls || toolCalls.length === 0) return null;
  if (toolCalls.length === 1) {
    return <ToolCallCard toolCall={toolCalls[0]} onDecision={onDecision} />;
  }

  const hasRunning = summary.runningCount > 0;
  const hasApproval = summary.pendingApprovalCount > 0;
  const activeOrUrgentCalls = toolCalls.filter(
    (tc) =>
      tc.status === 'running' ||
      tc.status === 'pending-approval' ||
      (isStreaming && tc.status === 'error')
  );

  return (
    <div className="my-0.5 space-y-1">
      <div
        className={
          hasApproval
            ? 'overflow-hidden rounded-xl border border-amber-500/40 bg-amber-500/10'
            : ''
        }
      >
        <button
          type="button"
          onClick={() => setGroupOpen((v) => !v)}
          aria-label="Toggle grouped agent actions"
          className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-claude-surfaceHover/45"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-claude-textMuted transition-transform duration-200 ${
                groupOpen ? 'rotate-0' : '-rotate-90'
              }`}
            />
            {hasApproval ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            ) : hasRunning ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-claude-accent" />
            ) : (
              <Check className="agy-pop h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
            )}

            <span className={`truncate font-medium ${hasRunning ? 'agy-shimmer-text' : 'text-claude-textSecondary'}`}>
              {summary.summaryText}
            </span>

            {(summary.totalAdded > 0 || summary.totalRemoved > 0) && (
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px]">
                {summary.totalAdded > 0 && (
                  <span className="text-emerald-400">+{summary.totalAdded}</span>
                )}
                {summary.totalRemoved > 0 && (
                  <span className="text-red-400">-{summary.totalRemoved}</span>
                )}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {summary.totalDurationMs > 0 && (
              <span className="hidden font-mono text-[10.5px] tabular-nums text-claude-textMuted/80 sm:inline">
                {formatDuration(summary.totalDurationMs)}
              </span>
            )}
            <span className="text-[11px] text-claude-textMuted">
              {toolCalls.length} steps
            </span>
          </div>
        </button>

        {/* Expandable Timeline Rail */}
        <div className={`agy-accordion-grid ${groupOpen ? 'open' : ''}`}>
          <div className="agy-accordion-inner">
            <div className="ml-2 mt-1 mb-1 space-y-0.5 border-l border-claude-borderStrong pl-3">
              {toolCalls.map((tc) => (
                <ToolCallCard key={tc.id} toolCall={tc} onDecision={onDecision} compact />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live surfaced cards when timeline is collapsed so active work & approvals are always visible */}
      {!groupOpen && activeOrUrgentCalls.length > 0 && (
        <div className="ml-2 space-y-0.5 border-l-2 border-claude-accent/40 pl-3">
          {activeOrUrgentCalls.map((tc) => (
            <ToolCallCard key={`live-${tc.id}`} toolCall={tc} onDecision={onDecision} compact />
          ))}
        </div>
      )}
    </div>
  );
};
