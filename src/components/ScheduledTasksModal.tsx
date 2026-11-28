import React, { useEffect, useState } from 'react';
import {
  X,
  Clock,
  Play,
  Trash2,
  Plus,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { ModelOption, Project, ScheduleFrequency, ScheduledTaskItem } from '../types';

interface ScheduledTasksModalProps {
  tasks: ScheduledTaskItem[];
  projects: Project[];
  models: ModelOption[];
  defaultModel: string;
  onRefresh: () => void;
  onOpenConversation: (convId: string) => void;
  onClose: () => void;
}

const PRESET_TEMPLATES = [
  {
    name: 'Morning Tech Brief',
    scheduleType: 'daily' as ScheduleFrequency,
    timeOfDay: '08:30',
    prompt: 'Summarize the top developer and AI ecosystem releases from the past 24 hours with concise bullet points and practical takeaways.',
  },
  {
    name: 'Workspace Status Digest',
    scheduleType: 'interval' as ScheduleFrequency,
    intervalMinutes: 120,
    prompt: 'Review the active workspace and summarize recent changes, open TODOs, or next recommended engineering steps.',
  },
  {
    name: 'Weekly Sprint Reflection',
    scheduleType: 'weekly' as ScheduleFrequency,
    dayOfWeek: 5,
    timeOfDay: '17:00',
    prompt: 'Draft a crisp weekly engineering progress summary covering completed work, blockers, and priorities for next week.',
  },
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const ScheduledTasksModal: React.FC<ScheduledTasksModalProps> = ({
  tasks,
  projects,
  models,
  defaultModel,
  onRefresh,
  onOpenConversation,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [scheduleType, setScheduleType] = useState<ScheduleFrequency>('daily');
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [timeOfDay, setTimeOfDay] = useState('09:00');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [onceDateTime, setOnceDateTime] = useState('');
  const [projectId, setProjectId] = useState('');
  const [model, setModel] = useState(defaultModel);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPrompt('');
    setScheduleType('daily');
    setIntervalMinutes(60);
    setTimeOfDay('09:00');
    setDayOfWeek(1);
    setOnceDateTime('');
    setProjectId('');
    setModel(defaultModel);
  };

  const handleSave = async () => {
    if (!name.trim() || !prompt.trim()) return;
    setBusyId('save');
    try {
      const runAt =
        scheduleType === 'once' && onceDateTime
          ? new Date(onceDateTime).getTime()
          : undefined;
      await window.openGravity.schedulerSave({
        id: editingId || undefined,
        name: name.trim(),
        prompt: prompt.trim(),
        scheduleType,
        intervalMinutes: scheduleType === 'interval' ? Number(intervalMinutes) || 60 : undefined,
        timeOfDay: scheduleType === 'daily' || scheduleType === 'weekly' ? timeOfDay : undefined,
        dayOfWeek: scheduleType === 'weekly' ? dayOfWeek : undefined,
        runAt,
        projectId: projectId || undefined,
        model: model || defaultModel,
        enabled: true,
      });
      await onRefresh();
      resetForm();
    } finally {
      setBusyId(null);
    }
  };

  const handleRunNow = async (id: string) => {
    setBusyId(id);
    try {
      await window.openGravity.schedulerRunNow(id);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const formatSchedule = (t: ScheduledTaskItem) => {
    if (t.scheduleType === 'interval') return `Every ${t.intervalMinutes || 60} min`;
    if (t.scheduleType === 'daily') return `Daily at ${t.timeOfDay || '09:00'}`;
    if (t.scheduleType === 'weekly') return `Every ${WEEKDAYS[t.dayOfWeek ?? 1]} at ${t.timeOfDay || '09:00'}`;
    return `Once (${new Date(t.runAt || t.nextRunAt).toLocaleString()})`;
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Scheduled Tasks"
        className="flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-claude-border px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 text-claude-accent" />
            <span className="font-serif text-lg font-medium text-claude-text">
              Scheduled Tasks &amp; Automations
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scheduled tasks modal"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Tasks List */}
          <div className="flex w-80 shrink-0 flex-col border-r border-claude-border bg-claude-bg/40">
            <div className="flex items-center justify-between border-b border-claude-border px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
                Schedules ({tasks.length})
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 rounded-lg bg-claude-accent px-2.5 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
              {tasks.length === 0 ? (
                <div className="p-4 text-center text-xs text-claude-textMuted">
                  No scheduled tasks yet. Create one on the right or pick a preset.
                </div>
              ) : (
                tasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => {
                      setEditingId(task.id);
                      setName(task.name);
                      setPrompt(task.prompt);
                      setScheduleType(task.scheduleType);
                      setIntervalMinutes(task.intervalMinutes || 60);
                      setTimeOfDay(task.timeOfDay || '09:00');
                      setDayOfWeek(task.dayOfWeek ?? 1);
                      setProjectId(task.projectId || '');
                      setModel(task.model || defaultModel);
                    }}
                    className={`cursor-pointer space-y-2 rounded-xl border p-3 text-xs transition ${
                      editingId === task.id
                        ? 'border-claude-accent bg-claude-surface'
                        : 'border-claude-border bg-claude-surface/70 hover:bg-claude-surfaceHover'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-claude-text">{task.name}</div>
                        <div className="mt-0.5 text-[11px] text-claude-textMuted">
                          {formatSchedule(task)}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        aria-label={`Enable schedule ${task.name}`}
                        checked={task.enabled}
                        onClick={(e) => e.stopPropagation()}
                        onChange={async (e) => {
                          await window.openGravity.schedulerToggle(task.id, e.target.checked);
                          onRefresh();
                        }}
                        className="accent-claude-accent"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px] text-claude-textMuted">
                      <span className="flex items-center gap-1">
                        {task.lastStatus === 'ok' ? (
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                        ) : task.lastStatus === 'error' ? (
                          <AlertCircle className="h-3 w-3 text-red-400" />
                        ) : task.lastStatus === 'running' ? (
                          <Loader2 className="h-3 w-3 animate-spin text-claude-accent" />
                        ) : null}
                        {task.lastRunAt
                          ? `Last: ${new Date(task.lastRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                          : `Next: ${new Date(task.nextRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                      </span>

                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={busyId === task.id}
                          onClick={() => handleRunNow(task.id)}
                          aria-label={`Run ${task.name} now`}
                          className="inline-flex items-center gap-1 rounded bg-claude-bg px-1.5 py-0.5 text-claude-text hover:bg-claude-accentSoft hover:text-claude-accent"
                        >
                          <Play className="h-2.5 w-2.5" />
                          Run
                        </button>
                        {task.lastConvId && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenConversation(task.lastConvId!);
                              onClose();
                            }}
                            aria-label={`Open output conversation for ${task.name}`}
                            className="rounded p-0.5 text-claude-accent hover:bg-claude-accentSoft"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await window.openGravity.schedulerDelete(task.id);
                            if (editingId === task.id) resetForm();
                            onRefresh();
                          }}
                          aria-label={`Delete schedule ${task.name}`}
                          className="rounded p-0.5 text-claude-textMuted hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Form */}
          <div className="flex-1 overflow-y-auto bg-claude-bg p-5 text-xs">
            <div className="mx-auto max-w-xl space-y-4">
              {!editingId && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-claude-textMuted">Quick Presets</div>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_TEMPLATES.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => {
                          setName(p.name);
                          setScheduleType(p.scheduleType);
                          if (p.intervalMinutes) setIntervalMinutes(p.intervalMinutes);
                          if (p.timeOfDay) setTimeOfDay(p.timeOfDay);
                          if (p.dayOfWeek !== undefined) setDayOfWeek(p.dayOfWeek);
                          setPrompt(p.prompt);
                        }}
                        className="rounded-lg border border-claude-border bg-claude-surface px-2.5 py-1 text-[11px] text-claude-textSecondary hover:border-claude-accent/40 hover:text-claude-text"
                      >
                        + {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3 rounded-xl border border-claude-border bg-claude-surface p-4">
                <div className="text-sm font-medium text-claude-text">
                  {editingId ? 'Edit Scheduled Task' : 'Create Scheduled Task'}
                </div>

                <div>
                  <label className="mb-1 block text-claude-textSecondary">Task Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Daily Repo Brief"
                    className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-claude-textSecondary">Frequency</label>
                    <select
                      value={scheduleType}
                      onChange={(e) => setScheduleType(e.target.value as ScheduleFrequency)}
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    >
                      <option value="interval">Repeating Interval</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="once">One-time</option>
                    </select>
                  </div>

                  {scheduleType === 'interval' && (
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">Every N Minutes</label>
                      <input
                        type="number"
                        min={1}
                        value={intervalMinutes}
                        onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                        className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      />
                    </div>
                  )}

                  {(scheduleType === 'daily' || scheduleType === 'weekly') && (
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">Time (24h)</label>
                      <input
                        type="time"
                        value={timeOfDay}
                        onChange={(e) => setTimeOfDay(e.target.value)}
                        className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      />
                    </div>
                  )}

                  {scheduleType === 'once' && (
                    <div>
                      <label className="mb-1 block text-claude-textSecondary">Run At</label>
                      <input
                        type="datetime-local"
                        value={onceDateTime}
                        onChange={(e) => setOnceDateTime(e.target.value)}
                        className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                      />
                    </div>
                  )}
                </div>

                {scheduleType === 'weekly' && (
                  <div>
                    <label className="mb-1 block text-claude-textSecondary">Day of Week</label>
                    <select
                      value={dayOfWeek}
                      onChange={(e) => setDayOfWeek(Number(e.target.value))}
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    >
                      {WEEKDAYS.map((d, idx) => (
                        <option key={d} value={idx}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-claude-textSecondary">Project Context</label>
                    <select
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    >
                      <option value="">No project (global)</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-claude-textSecondary">Model</label>
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="w-full rounded-lg border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text"
                    >
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-claude-textSecondary">Prompt to Execute</label>
                  <textarea
                    rows={5}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="What should OpenGravity run on schedule?"
                    className="w-full rounded-xl border border-claude-border bg-claude-input p-3 text-xs text-claude-text"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="rounded-xl border border-claude-border px-3.5 py-1.5 text-claude-textSecondary hover:bg-claude-surfaceHover"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === 'save' || !name.trim() || !prompt.trim()}
                    onClick={handleSave}
                    className="rounded-xl bg-claude-accent px-4 py-1.5 font-medium text-white hover:bg-claude-accentHover disabled:opacity-40"
                  >
                    {editingId ? 'Update Schedule' : 'Save Schedule'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
