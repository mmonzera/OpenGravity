import { Notification, BrowserWindow } from 'electron';
import { StorageManager } from './storage';
import { OpenCodeBridge } from './opencode-bridge';

export type ScheduleFrequency = 'interval' | 'daily' | 'weekly' | 'once';

export interface ScheduledTaskRecord {
  id: string;
  name: string;
  prompt: string;
  scheduleType: ScheduleFrequency;
  intervalMinutes?: number;
  timeOfDay?: string;
  dayOfWeek?: number;
  runAt?: number;
  projectId?: string;
  model?: string;
  enabled: boolean;
  lastRunAt?: number;
  nextRunAt: number;
  lastConvId?: string;
  lastStatus?: 'ok' | 'running' | 'error';
  lastError?: string;
  createdAt: number;
}

export function computeNextRunAt(
  task: Pick<ScheduledTaskRecord, 'scheduleType' | 'intervalMinutes' | 'timeOfDay' | 'dayOfWeek' | 'runAt'>,
  fromMs = Date.now()
): number {
  const safeFrom = fromMs;
  if (task.scheduleType === 'once') {
    return task.runAt && task.runAt > safeFrom ? task.runAt : safeFrom + 60_000;
  }

  if (task.scheduleType === 'interval') {
    const mins = Math.max(1, Number(task.intervalMinutes) || 60);
    return safeFrom + mins * 60_000;
  }

  const [hhStr, mmStr] = String(task.timeOfDay || '09:00').split(':');
  const hh = Math.min(23, Math.max(0, Number(hhStr) || 9));
  const mm = Math.min(59, Math.max(0, Number(mmStr) || 0));

  const candidate = new Date(safeFrom);
  candidate.setHours(hh, mm, 0, 0);

  if (task.scheduleType === 'daily') {
    if (candidate.getTime() <= safeFrom) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate.getTime();
  }

  // weekly
  const targetDay = Math.min(6, Math.max(0, Number(task.dayOfWeek) ?? 1));
  const curDay = candidate.getDay();
  let diff = (targetDay - curDay + 7) % 7;
  if (diff === 0 && candidate.getTime() <= safeFrom) {
    diff = 7;
  }
  candidate.setDate(candidate.getDate() + diff);
  return candidate.getTime();
}

export class SchedulerService {
  private timer: NodeJS.Timeout | null = null;
  private activeRunIds = new Set<string>();

  constructor(
    private storage: StorageManager,
    private bridge: OpenCodeBridge,
    private getWindows: () => Array<BrowserWindow | null> = () => []
  ) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.tick().catch((err) => console.error('Scheduler tick failed:', err));
    }, 20_000);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private broadcast(channel: string, data: any) {
    for (const win of this.getWindows()) {
      if (win && !win.isDestroyed()) {
        win.webContents.send(channel, data);
      }
    }
  }

  private mapRow(r: any): ScheduledTaskRecord {
    return {
      id: String(r.id),
      name: String(r.name),
      prompt: String(r.prompt),
      scheduleType: r.schedule_type as ScheduleFrequency,
      intervalMinutes: r.interval_minutes ?? undefined,
      timeOfDay: r.time_of_day ?? undefined,
      dayOfWeek: r.day_of_week ?? undefined,
      runAt: r.run_at ?? undefined,
      projectId: r.project_id ?? undefined,
      model: r.model ?? undefined,
      enabled: Boolean(r.enabled),
      lastRunAt: r.last_run_at ?? undefined,
      nextRunAt: Number(r.next_run_at),
      lastConvId: r.last_conv_id ?? undefined,
      lastStatus: r.last_status ?? undefined,
      lastError: r.last_error ?? undefined,
      createdAt: Number(r.created_at),
    };
  }

  listTasks(): ScheduledTaskRecord[] {
    const db = this.storage.getDatabase();
    const stmt = db.prepare(`SELECT * FROM scheduled_tasks ORDER BY created_at DESC`);
    try {
      return stmt.all().map((r: any) => this.mapRow(r));
    } finally {
      stmt.finalize();
    }
  }

  getTaskById(id: string): ScheduledTaskRecord | null {
    const db = this.storage.getDatabase();
    const stmt = db.prepare(`SELECT * FROM scheduled_tasks WHERE id = ?`);
    try {
      const row = stmt.get([id]);
      return row ? this.mapRow(row) : null;
    } finally {
      stmt.finalize();
    }
  }

  saveTask(input: Partial<ScheduledTaskRecord> & { name: string; prompt: string; scheduleType: ScheduleFrequency }): ScheduledTaskRecord[] {
    const db = this.storage.getDatabase();
    const now = Date.now();
    const id = input.id || `sched-${now}-${Math.random().toString(36).slice(2, 6)}`;
    const existing = input.id ? this.getTaskById(input.id) : null;
    const nextRunAt =
      input.nextRunAt && input.nextRunAt > now
        ? input.nextRunAt
        : computeNextRunAt(input, now);

    const stmt = db.prepare(
      `INSERT OR REPLACE INTO scheduled_tasks
       (id, name, prompt, schedule_type, interval_minutes, time_of_day, day_of_week, run_at, project_id, model, enabled, last_run_at, next_run_at, last_conv_id, last_status, last_error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      stmt.run([
        id,
        input.name.trim() || 'Scheduled Prompt',
        input.prompt.trim(),
        input.scheduleType,
        input.intervalMinutes ?? null,
        input.timeOfDay ?? null,
        input.dayOfWeek ?? null,
        input.runAt ?? null,
        input.projectId ?? null,
        input.model ?? null,
        input.enabled === false ? 0 : 1,
        existing?.lastRunAt ?? null,
        nextRunAt,
        existing?.lastConvId ?? null,
        existing?.lastStatus ?? null,
        existing?.lastError ?? null,
        existing?.createdAt ?? now,
      ]);
    } finally {
      stmt.finalize();
    }
    return this.listTasks();
  }

  deleteTask(id: string): ScheduledTaskRecord[] {
    const db = this.storage.getDatabase();
    const stmt = db.prepare(`DELETE FROM scheduled_tasks WHERE id = ?`);
    try {
      stmt.run([id]);
    } finally {
      stmt.finalize();
    }
    return this.listTasks();
  }

  toggleTask(id: string, enabled: boolean): ScheduledTaskRecord[] {
    const task = this.getTaskById(id);
    if (!task) return this.listTasks();
    const db = this.storage.getDatabase();
    const nextRun = enabled && task.nextRunAt < Date.now() ? computeNextRunAt(task, Date.now()) : task.nextRunAt;
    const stmt = db.prepare(`UPDATE scheduled_tasks SET enabled = ?, next_run_at = ? WHERE id = ?`);
    try {
      stmt.run([enabled ? 1 : 0, nextRun, id]);
    } finally {
      stmt.finalize();
    }
    return this.listTasks();
  }

  private async tick() {
    const now = Date.now();
    const due = this.listTasks().filter((t) => t.enabled && t.nextRunAt <= now && !this.activeRunIds.has(t.id));
    for (const task of due) {
      await this.runTaskNow(task.id);
    }
  }

  async runTaskNow(id: string): Promise<{ ok: boolean; conversationId?: string; error?: string }> {
    const task = this.getTaskById(id);
    if (!task) return { ok: false, error: 'Scheduled task not found' };
    if (this.activeRunIds.has(id)) return { ok: false, error: 'Task is already running' };

    this.activeRunIds.add(id);
    const db = this.storage.getDatabase();
    const markStatus = (status: string, extra?: { lastRunAt?: number; nextRunAt?: number; enabled?: number; lastConvId?: string; lastError?: string | null }) => {
      const stmt = db.prepare(
        `UPDATE scheduled_tasks
         SET last_status = ?,
             last_run_at = COALESCE(?, last_run_at),
             next_run_at = COALESCE(?, next_run_at),
             enabled = COALESCE(?, enabled),
             last_conv_id = COALESCE(?, last_conv_id),
             last_error = ?
         WHERE id = ?`
      );
      try {
        stmt.run([
          status,
          extra?.lastRunAt ?? null,
          extra?.nextRunAt ?? null,
          extra?.enabled ?? null,
          extra?.lastConvId ?? null,
          extra?.lastError ?? null,
          id,
        ]);
      } finally {
        stmt.finalize();
      }
    };

    markStatus('running', { lastError: null });
    this.broadcast('scheduler:event', { type: 'updated', tasks: this.listTasks() });

    const now = Date.now();
    const settings = this.storage.getSettings();
    const model = task.model || settings?.defaultModel || 'opencode-go/gemini-4-argon';
    const project = task.projectId ? this.storage.getProjectById(task.projectId) : undefined;
    const contextHeader = project
      ? `[Project: ${project.name} (${project.workspacePath})]\n${project.customInstructions ? `${project.customInstructions}\n\n` : ''}`
      : '';

    try {
      const resultText = await this.bridge.runUtilityPrompt(
        `${contextHeader}${task.prompt}`,
        model
      );
      const output =
        resultText?.trim() ||
        'Scheduled task ran, but the model returned an empty response. Check your provider/OpenCode configuration.';

      const state = this.storage.getAllState();
      const existingConv = task.lastConvId
        ? state.conversations.find((c: any) => c.id === task.lastConvId)
        : undefined;

      const userMsg = {
        id: `msg-u-${now}`,
        parentId: existingConv?.activeLeafId ?? null,
        role: 'user' as const,
        content: `[Scheduled: ${task.name}]\n\n${task.prompt}`,
        createdAt: now,
      };
      const assistantMsg = {
        id: `msg-a-${now + 1}`,
        parentId: userMsg.id,
        role: 'assistant' as const,
        content: output,
        model,
        createdAt: now + 1,
        isStreaming: false,
      };

      const targetConv = existingConv
        ? {
            ...existingConv,
            activeLeafId: assistantMsg.id,
            messages: [...existingConv.messages, userMsg, assistantMsg],
            updatedAt: now + 1,
          }
        : {
            id: `conv-sched-${now}`,
            title: `⏰ ${task.name}`,
            projectId: task.projectId,
            model,
            agentMode: 'chat',
            activeLeafId: assistantMsg.id,
            styleId: settings?.defaultStyleId || 'normal',
            thinking: 'off',
            incognito: false,
            webEnabled: false,
            autoTitled: true,
            messages: [userMsg, assistantMsg],
            artifacts: [],
            createdAt: now,
            updatedAt: now + 1,
          };

      this.storage.upsertConversation(targetConv);

      const nextRunAt =
        task.scheduleType === 'once' ? task.nextRunAt : computeNextRunAt(task, Date.now());
      const nextEnabled = task.scheduleType === 'once' ? 0 : 1;

      markStatus('ok', {
        lastRunAt: Date.now(),
        nextRunAt,
        enabled: nextEnabled,
        lastConvId: targetConv.id,
        lastError: null,
      });

      const updatedTasks = this.listTasks();
      this.broadcast('scheduler:event', {
        type: 'completed',
        task: this.getTaskById(id),
        tasks: updatedTasks,
        conversation: targetConv,
        preview: output.slice(0, 140),
      });

      try {
        if (Notification.isSupported()) {
          new Notification({
            title: `Scheduled Task: ${task.name}`,
            body: output.slice(0, 140),
          }).show();
        }
      } catch {}

      return { ok: true, conversationId: targetConv.id };
    } catch (err: any) {
      const msg = err?.message || String(err);
      const nextRunAt =
        task.scheduleType === 'once' ? task.nextRunAt : computeNextRunAt(task, Date.now());
      markStatus('error', {
        lastRunAt: Date.now(),
        nextRunAt,
        lastError: msg,
      });
      this.broadcast('scheduler:event', {
        type: 'error',
        task: this.getTaskById(id),
        tasks: this.listTasks(),
        error: msg,
      });
      return { ok: false, error: msg };
    } finally {
      this.activeRunIds.delete(id);
    }
  }
}
