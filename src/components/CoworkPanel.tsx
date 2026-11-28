import React, { useState } from 'react';
import {
  X,
  ListChecks,
  CheckCircle2,
  Circle,
  Loader2,
  AlertTriangle,
  Plus,
  Trash2,
  Bot,
  Send,
  ChevronDown,
} from 'lucide-react';
import { CoworkTaskItem, SubagentRunItem } from '../types';

interface CoworkPanelProps {
  tasks: CoworkTaskItem[];
  subagents: SubagentRunItem[];
  onUpdateTasks: (tasks: CoworkTaskItem[]) => void;
  onRunSubagent: (role: string, task: string) => Promise<void>;
  onInsertOutputToChat: (text: string) => void;
  onClose: () => void;
}

const NEXT_STATUS: Record<CoworkTaskItem['status'], CoworkTaskItem['status']> = {
  pending: 'in_progress',
  in_progress: 'done',
  done: 'blocked',
  blocked: 'pending',
};

export const CoworkPanel: React.FC<CoworkPanelProps> = ({
  tasks,
  subagents,
  onUpdateTasks,
  onRunSubagent,
  onInsertOutputToChat,
  onClose,
}) => {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [subRole, setSubRole] = useState('Research Analyst');
  const [subTask, setSubTask] = useState('');
  const [subBusy, setSubBusy] = useState(false);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);

  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const pct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) return;
    const item: CoworkTaskItem = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: newTaskTitle.trim(),
      status: 'pending',
      createdAt: Date.now(),
    };
    onUpdateTasks([...tasks, item]);
    setNewTaskTitle('');
  };

  const handleCycleTask = (id: string) => {
    onUpdateTasks(
      tasks.map((t) => (t.id === id ? { ...t, status: NEXT_STATUS[t.status] } : t))
    );
  };

  const handleRemoveTask = (id: string) => {
    onUpdateTasks(tasks.filter((t) => t.id !== id));
  };

  const handleDispatchSubagent = async () => {
    if (!subTask.trim() || subBusy) return;
    setSubBusy(true);
    try {
      await onRunSubagent(subRole.trim() || 'Specialist', subTask.trim());
      setSubTask('');
    } finally {
      setSubBusy(false);
    }
  };

  const renderStatusIcon = (status: CoworkTaskItem['status']) => {
    switch (status) {
      case 'done':
        return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />;
      case 'in_progress':
        return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-claude-accent" />;
      case 'blocked':
        return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />;
      default:
        return <Circle className="h-4 w-4 shrink-0 text-claude-textMuted" />;
    }
  };

  return (
    <aside className="flex h-full w-[350px] shrink-0 flex-col border-l border-claude-border bg-claude-sidebar">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-claude-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-claude-accent" />
          <span className="text-sm font-medium text-claude-text">Cowork &amp; Tasks</span>
          {tasks.length > 0 && (
            <span className="rounded-full bg-claude-accentSoft px-2 py-0.5 text-[10px] font-medium text-claude-accent">
              {doneCount}/{tasks.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Cowork task panel"
          className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Progress Bar */}
      {tasks.length > 0 && (
        <div className="border-b border-claude-border px-4 py-2">
          <div className="mb-1 flex justify-between text-[10px] text-claude-textMuted">
            <span>Workflow progress</span>
            <span>{pct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-claude-bg">
            <div
              className="h-full bg-claude-accent transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 text-xs">
        {/* Tasks Section */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
              Task Checklist
            </span>
            {doneCount > 0 && (
              <button
                type="button"
                onClick={() => onUpdateTasks(tasks.filter((t) => t.status !== 'done'))}
                className="text-[11px] text-claude-textMuted hover:text-claude-text"
              >
                Clear done
              </button>
            )}
          </div>

          <div className="flex gap-1.5">
            <input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
              placeholder="Add task step..."
              className="flex-1 rounded-lg border border-claude-border bg-claude-input px-2.5 py-1.5 text-xs text-claude-text focus:border-claude-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddTask}
              aria-label="Add cowork task"
              className="rounded-lg bg-claude-accent px-2.5 py-1.5 text-white hover:bg-claude-accentHover"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-xl border border-claude-border bg-claude-bg/40 p-3 text-[11px] leading-relaxed text-claude-textMuted">
              Multi-step tasks created by you, Deep Research Mode, or OpenCode CLI (<code>todowrite</code>) appear here live.
            </div>
          ) : (
            <div className="space-y-1.5">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="group flex items-start gap-2 rounded-xl border border-claude-border bg-claude-surface p-2.5"
                >
                  <button
                    type="button"
                    onClick={() => handleCycleTask(t.id)}
                    aria-label={`Cycle status for ${t.title}`}
                    className="mt-0.5"
                  >
                    {renderStatusIcon(t.status)}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`break-words leading-snug ${
                        t.status === 'done'
                          ? 'line-through text-claude-textMuted'
                          : 'text-claude-text'
                      }`}
                    >
                      {t.title}
                    </div>
                    {t.notes && (
                      <div className="mt-0.5 text-[10px] text-claude-textMuted">{t.notes}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveTask(t.id)}
                    aria-label={`Remove ${t.title}`}
                    className="rounded p-0.5 text-claude-textMuted opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Subagent Section */}
        <section className="space-y-2.5 border-t border-claude-border pt-4">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
            <Bot className="h-3.5 w-3.5 text-claude-accent" />
            Subagents ({subagents.length})
          </div>

          <div className="space-y-2 rounded-xl border border-claude-border bg-claude-bg/40 p-3">
            <input
              value={subRole}
              onChange={(e) => setSubRole(e.target.value)}
              placeholder="Role (e.g., Security Auditor)"
              className="w-full rounded-lg border border-claude-border bg-claude-input px-2.5 py-1.5 text-xs text-claude-text"
            />
            <textarea
              rows={2}
              value={subTask}
              onChange={(e) => setSubTask(e.target.value)}
              placeholder="Delegate a focused sub-task to run independently..."
              className="w-full rounded-lg border border-claude-border bg-claude-input p-2 text-xs text-claude-text"
            />
            <button
              type="button"
              disabled={subBusy || !subTask.trim()}
              onClick={handleDispatchSubagent}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-claude-accent px-3 py-1.5 font-medium text-white hover:bg-claude-accentHover disabled:opacity-40"
            >
              {subBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {subBusy ? 'Running Subagent...' : 'Delegate Subagent'}
            </button>
          </div>

          {subagents.length > 0 && (
            <div className="space-y-2">
              {subagents.map((sa) => {
                const open = expandedSubId === sa.id;
                return (
                  <div
                    key={sa.id}
                    className="rounded-xl border border-claude-border bg-claude-surface p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedSubId(open ? null : sa.id)}
                      className="flex w-full items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium text-claude-text">{sa.role}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] uppercase ${
                              sa.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : sa.status === 'error'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-claude-accentSoft text-claude-accent'
                            }`}
                          >
                            {sa.status}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-claude-textMuted">
                          {sa.task}
                        </div>
                      </div>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-claude-textMuted transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {open && sa.output && (
                      <div className="mt-2 space-y-2 border-t border-claude-border pt-2">
                        <div className="max-h-44 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-claude-textSecondary">
                          {sa.output}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInsertOutputToChat(
                              `Subagent findings (${sa.role}):\n${sa.output}`
                            )
                          }
                          className="rounded-md border border-claude-border px-2 py-1 text-[10px] font-medium text-claude-accent hover:bg-claude-surfaceHover"
                        >
                          Insert findings into composer
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
