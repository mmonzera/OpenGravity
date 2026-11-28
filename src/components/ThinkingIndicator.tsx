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

  return (
    <div
      className={`agy-step-enter flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs ${
        focus.phase === 'approval'
          ? 'border-amber-500/40 bg-amber-500/10'
          : 'agy-card-sweep border-claude-border bg-claude-surface/75'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
            focus.phase === 'approval'
              ? 'bg-amber-500/20 text-amber-400'
              : 'agy-orbit-ring bg-claude-accentSoft text-claude-accent'
          }`}
        >
          <PhaseIcon className="h-3.5 w-3.5" />
        </span>
        <span
          key={focus.text}
          className={`agy-step-enter truncate font-medium ${
            focus.phase === 'approval' ? 'text-amber-300' : 'agy-shimmer-text'
          }`}
        >
          {focus.text}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {actionCount > 0 && (
          <span
            key={actionCount}
            className="agy-pop rounded-full border border-claude-border bg-claude-bg/60 px-2 py-0.5 text-[10px] font-medium text-claude-textSecondary"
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
    <div className="agy-step-enter overflow-hidden rounded-xl border border-claude-border bg-claude-surface/65">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle execution steps"
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-claude-surfaceHover/60"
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
          <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-claude-bg sm:block">
            <div
              className={`h-full transition-all duration-300 ${allDone ? 'bg-emerald-400' : 'bg-claude-accent'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="rounded-full bg-claude-bg/70 px-2 py-0.5 font-mono text-[10px] tabular-nums text-claude-textMuted">
            {doneCount}/{tasks.length}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-claude-textMuted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      <div className={`agy-accordion-grid ${open ? 'open' : ''}`}>
        <div className="agy-accordion-inner">
          <div className="space-y-1 border-t border-claude-border px-3 py-2 text-xs">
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

  const secs = durationMs
    ? Math.max(1, Math.round(durationMs / 1000))
    : isActivelyThinking
    ? (liveMs / 1000).toFixed(1)
    : null;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(thinking);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      className={`my-1.5 overflow-hidden rounded-xl border transition-colors ${
        isActivelyThinking
          ? 'agy-card-sweep border-claude-accent/35 bg-claude-surface/75'
          : 'border-claude-border bg-claude-surface/55'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle thinking process"
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-claude-surfaceHover/70"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Brain
            className={`h-3.5 w-3.5 shrink-0 text-claude-accent ${
              isActivelyThinking ? 'animate-pulse' : ''
            }`}
          />
          <span
            className={`shrink-0 font-medium ${
              isActivelyThinking ? 'agy-shimmer-text' : 'text-claude-textSecondary'
            }`}
          >
            {isActivelyThinking
              ? `Thinking${secs ? ` (${secs}s)` : '...'}`
              : secs
              ? `Thought for ${secs}s`
              : 'Thought process'}
          </span>

          {!open && latestPreviewLine && (
            <span className="min-w-0 truncate text-[11px] italic text-claude-textMuted">
              — {latestPreviewLine}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {wordCount > 0 && (
            <span className="hidden rounded bg-claude-bg/60 px-1.5 py-0.5 font-mono text-[10px] text-claude-textMuted sm:inline">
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
            className="agy-press rounded p-1 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-claude-textMuted transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      <div className={`agy-accordion-grid ${open ? 'open' : ''}`}>
        <div className="agy-accordion-inner">
          <div
            ref={bodyRef}
            className="max-h-60 overflow-y-auto border-t border-claude-border bg-claude-code/70 px-3 py-2.5"
          >
            <div className="border-l-2 border-claude-accent/40 pl-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-claude-textSecondary">
              {thinking}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
