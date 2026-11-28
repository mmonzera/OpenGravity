import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Brain,
  ChevronDown,
  ShieldAlert,
  Wrench,
  Layers,
  ListChecks,
  CheckCircle2,
  Loader2,
  Circle,
  AlertTriangle,
  Copy,
  Check,
} from 'lucide-react';
import { ChatMessage, CoworkTaskItem } from '../types';
import { deriveLiveFocus } from '../utils/toolSummary';

function formatSecondsHuman(totalSec: number): string {
  const rounded = Math.max(1, Math.round(totalSec));
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export const ThinkingIndicator: React.FC<{ label?: string }> = ({ label = 'Thinking' }) => (
  <div className="inline-flex items-center gap-2 py-1 text-xs text-claude-textMuted">
    <span className="agy-orbit-ring flex h-5 w-5 items-center justify-center rounded-full bg-claude-accentSoft">
      <Sparkles className="h-3 w-3 text-claude-accent" />
    </span>
    <span className="agy-shimmer-text font-medium">{label}...</span>
  </div>
);

interface AgentWorkingHeaderProps {
  message: ChatMessage;
  streamingArtifactTitle?: string | null;
}

export const AgentWorkingHeader: React.FC<AgentWorkingHeaderProps> = ({
  message,
  streamingArtifactTitle,
}) => {
  const [elapsedMs, setElapsedMs] = useState(() => Math.max(0, Date.now() - message.createdAt));

  useEffect(() => {
    if (!message.isStreaming) return;
    setElapsedMs(Math.max(0, Date.now() - message.createdAt));
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - message.createdAt));
    }, 100);
    return () => window.clearInterval(timer);
  }, [message.isStreaming, message.createdAt]);

  if (!message.isStreaming) return null;

  const focus = deriveLiveFocus(message, streamingArtifactTitle);
  const actionCount = message.toolCalls?.length || 0;
  const elapsedStr = `${(elapsedMs / 1000).toFixed(1)}s`;

  const PhaseIcon =
    focus.phase === 'approval'
      ? ShieldAlert
      : focus.phase === 'tool'
      ? Wrench
      : focus.phase === 'artifact'
      ? Layers
      : focus.phase === 'thinking'
      ? Brain
      : Sparkles;

  const isApproval = focus.phase === 'approval';

  return (
    <div
      className={`agy-step-enter flex items-center justify-between gap-3 text-xs ${
        isApproval
          ? 'rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2'
          : 'px-1.5 py-1'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            isApproval
              ? 'bg-amber-500/20 text-amber-400'
              : 'agy-orbit-ring bg-claude-accentSoft text-claude-accent'
          }`}
        >
          <PhaseIcon className="h-3 w-3" />
        </span>
        <span
          key={focus.text}
          className={`agy-step-enter truncate font-medium ${
            isApproval ? 'text-amber-300' : 'agy-shimmer-text'
          }`}
        >
          {focus.text}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {actionCount > 0 && (
          <span
            key={actionCount}
            className="agy-pop text-[11px] font-medium text-claude-textMuted"
          >
            {actionCount} {actionCount === 1 ? 'action' : 'actions'}
          </span>
        )}
        <span className="font-mono text-[11px] tabular-nums text-claude-textMuted">
          {elapsedStr}
        </span>
      </div>
    </div>
  );
};

interface InlineStepsCardProps {
  tasks: CoworkTaskItem[];
  isStreaming: boolean;
}

export const InlineStepsCard: React.FC<InlineStepsCardProps> = ({ tasks, isStreaming }) => {
  const [open, setOpen] = useState(true);
  if (!tasks || tasks.length === 0) return null;

  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const activeStep = tasks.find((t) => t.status === 'in_progress') || tasks.find((t) => t.status === 'pending');
  const pct = Math.round((doneCount / tasks.length) * 100);
  const allDone = doneCount === tasks.length;

  return (
    <div className="agy-step-enter my-1 border-l-2 border-claude-accent/40 pl-3 py-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle execution steps"
        className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-claude-surfaceHover/45"
      >
        <div className="flex min-w-0 items-center gap-2">
          <ListChecks className={`h-3.5 w-3.5 shrink-0 ${allDone ? 'text-emerald-400' : 'text-claude-accent'}`} />
          <span className={`truncate font-medium ${isStreaming && !allDone ? 'agy-shimmer-text' : 'text-claude-text'}`}>
            {allDone
              ? `Completed ${tasks.length} steps`
              : activeStep
              ? activeStep.title
              : `Plan (${doneCount}/${tasks.length})`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden h-1 w-14 overflow-hidden rounded-full bg-claude-surface sm:block">
            <div
              className={`h-full transition-all duration-300 ${allDone ? 'bg-emerald-400' : 'bg-claude-accent'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="font-mono text-[10px] tabular-nums text-claude-textMuted">
            {doneCount}/{tasks.length}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-claude-textMuted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      <div className={`agy-accordion-grid ${open ? 'open' : ''}`}>
        <div className="agy-accordion-inner">
          <div className="mt-1 space-y-1 pl-2 pr-1 py-1 text-xs">
            {tasks.map((t) => {
              const Icon =
                t.status === 'done'
                  ? CheckCircle2
                  : t.status === 'in_progress'
                  ? Loader2
                  : t.status === 'blocked'
                  ? AlertTriangle
                  : Circle;
              return (
                <div key={t.id} className="flex items-start gap-2 py-0.5">
                  <Icon
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      t.status === 'done'
                        ? 'agy-pop text-emerald-400'
                        : t.status === 'in_progress'
                        ? 'animate-spin text-claude-accent'
                        : t.status === 'blocked'
                        ? 'text-amber-400'
                        : 'text-claude-textMuted'
                    }`}
                  />
                  <span
                    className={`leading-snug ${
                      t.status === 'done'
                        ? 'text-claude-textMuted line-through'
                        : t.status === 'in_progress'
                        ? 'font-medium text-claude-text'
                        : 'text-claude-textSecondary'
                    }`}
                  >
                    {t.title}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface ThinkingBlockProps {
  thinking: string;
  isStreaming: boolean;
  hasContentYet: boolean;
  durationMs?: number;
}

export const ThinkingBlock: React.FC<ThinkingBlockProps> = ({
  thinking,
  isStreaming,
  hasContentYet,
  durationMs,
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [liveMs, setLiveMs] = useState(0);
  const startRef = useRef<number>(Date.now());
  const bodyRef = useRef<HTMLDivElement>(null);

  const isActivelyThinking = isStreaming && !hasContentYet;

  useEffect(() => {
    if (!isActivelyThinking) return;
    startRef.current = Date.now();
    const timer = window.setInterval(() => {
      setLiveMs(Date.now() - startRef.current);
    }, 100);
    return () => window.clearInterval(timer);
  }, [isActivelyThinking]);

  useEffect(() => {
    if (open && isActivelyThinking && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [thinking, open, isActivelyThinking]);

  const latestPreviewLine = useMemo(() => {
    const lines = thinking
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return lines[lines.length - 1] || '';
  }, [thinking]);

  const wordCount = useMemo(() => {
    const trimmed = thinking.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [thinking]);

  const durationText = durationMs
    ? formatSecondsHuman(durationMs / 1000)
    : isActivelyThinking
    ? `${(liveMs / 1000).toFixed(1)}s`
    : null;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(thinking);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="my-0.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle thinking process"
        className="group/think flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-claude-surfaceHover/45"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-claude-textMuted transition-transform duration-200 ${
              open ? 'rotate-0' : '-rotate-90'
            }`}
          />
          <Brain
            className={`h-3.5 w-3.5 shrink-0 text-claude-accent/85 ${
              isActivelyThinking ? 'animate-pulse' : ''
            }`}
          />
          <span
            className={`shrink-0 font-medium ${
              isActivelyThinking ? 'agy-shimmer-text' : 'text-claude-textSecondary'
            }`}
          >
            {isActivelyThinking
              ? `Thinking${durationText ? ` (${durationText})` : '...'}`
              : durationText
              ? `Thought for ${durationText}`
              : 'Thought process'}
          </span>

          {!open && latestPreviewLine && (
            <span className="min-w-0 truncate text-[11px] text-claude-textMuted/80">
              — {latestPreviewLine}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {wordCount > 0 && (
            <span className="hidden font-mono text-[10px] text-claude-textMuted opacity-0 transition-opacity group-hover/think:opacity-100 sm:inline">
              {wordCount}w
            </span>
          )}
          <span
            role="button"
            tabIndex={0}
            aria-label="Copy reasoning trace"
            onClick={handleCopy}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') handleCopy(e as any);
            }}
            className="agy-press rounded p-1 text-claude-textMuted opacity-0 transition-opacity hover:bg-claude-surfaceHover hover:text-claude-text group-hover/think:opacity-100"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          </span>
        </div>
      </button>

      <div className={`agy-accordion-grid ${open ? 'open' : ''}`}>
        <div className="agy-accordion-inner">
          <div
            ref={bodyRef}
            className="ml-2 mt-1 mb-2 max-h-60 overflow-y-auto border-l-2 border-claude-accent/30 pl-3.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-claude-textSecondary"
          >
            {thinking}
          </div>
        </div>
      </div>
    </div>
  );
};
