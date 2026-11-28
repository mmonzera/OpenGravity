import { Database } from 'node-sqlite3-wasm';

export interface MemoryRecord {
  id: string;
  scope: 'global' | 'project';
  projectId?: string;
  text: string;
  source: 'auto' | 'manual';
  convId?: string;
  createdAt: number;
  disabled: boolean;
}

const SECRET_PATTERNS: RegExp[] = [
  /sk-[a-zA-Z0-9_-]{16,}/,
  /ghp_[a-zA-Z0-9]{20,}/,
  /github_pat_[a-zA-Z0-9_]{20,}/,
  /AIza[0-9A-Za-z\-_]{20,}/,
  /xox[baprs]-[0-9A-Za-z-]{16,}/,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/i,
  /(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*['"]?[A-Za-z0-9\-._~+/]{8,}/i,
  /-----BEGIN\s+(?:RSA|EC|OPENSSH|PRIVATE)\s+KEY-----/,
];

export function containsSensitiveSecret(text: string): boolean {
  return SECRET_PATTERNS.some((rx) => rx.test(text));
}

export class MemoryService {
  constructor(private db: Database) {}

  private run(sql: string, params: any[] = []) {
    const stmt = this.db.prepare(sql);
    try {
      return stmt.run(params);
    } finally {
      stmt.finalize();
    }
  }

  private get(sql: string, params: any[] = []): any {
    const stmt = this.db.prepare(sql);
    try {
      return stmt.get(params);
    } finally {
      stmt.finalize();
    }
  }

  private all(sql: string, params: any[] = []): any[] {
    const stmt = this.db.prepare(sql);
    try {
      return stmt.all(params);
    } finally {
      stmt.finalize();
    }
  }

  private mapRow(row: any): MemoryRecord {
    return {
      id: row.id,
      scope: row.scope === 'project' ? 'project' : 'global',
      projectId: row.project_id || undefined,
      text: row.text,
      source: row.source === 'auto' ? 'auto' : 'manual',
      convId: row.conv_id || undefined,
      createdAt: row.created_at,
      disabled: Boolean(row.disabled),
    };
  }

  list(projectId?: string): MemoryRecord[] {
    const rows = projectId
      ? this.all(
          `SELECT * FROM memories WHERE scope = 'global' OR project_id = ? ORDER BY created_at DESC`,
          [projectId]
        )
      : this.all(`SELECT * FROM memories ORDER BY created_at DESC`);
    return rows.map((r) => this.mapRow(r));
  }

  add(payload: {
    text: string;
    scope: 'global' | 'project';
    projectId?: string;
    source?: 'auto' | 'manual';
    convId?: string;
  }): MemoryRecord {
    const clean = (payload.text || '').trim().replace(/\s+/g, ' ');
    if (!clean) {
      throw new Error('Memory text cannot be empty');
    }
    if (containsSensitiveSecret(clean)) {
      throw new Error('Memory rejected: contains potential secret or credential');
    }

    const id = `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const scope = payload.scope === 'project' && payload.projectId ? 'project' : 'global';
    const projectId = scope === 'project' ? payload.projectId! : null;
    const source = payload.source === 'auto' ? 'auto' : 'manual';
    const createdAt = Date.now();

    this.db.exec('BEGIN');
    try {
      this.run(
        `INSERT INTO memories (id, scope, project_id, text, source, conv_id, created_at, disabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
        [id, scope, projectId, clean, source, payload.convId || null, createdAt]
      );
      this.run(`INSERT INTO memories_fts (id, text) VALUES (?, ?)`, [id, clean]);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      id,
      scope,
      projectId: projectId || undefined,
      text: clean,
      source,
      convId: payload.convId,
      createdAt,
      disabled: false,
    };
  }

  update(id: string, text: string): MemoryRecord | null {
    const clean = (text || '').trim().replace(/\s+/g, ' ');
    if (!clean) throw new Error('Memory text cannot be empty');
    if (containsSensitiveSecret(clean)) {
      throw new Error('Memory rejected: contains potential secret or credential');
    }

    const existing = this.get(`SELECT * FROM memories WHERE id = ?`, [id]);
    if (!existing) return null;

    this.db.exec('BEGIN');
    try {
      this.run(`UPDATE memories SET text = ? WHERE id = ?`, [clean, id]);
      this.run(`DELETE FROM memories_fts WHERE id = ?`, [id]);
      if (!existing.disabled) {
        this.run(`INSERT INTO memories_fts (id, text) VALUES (?, ?)`, [id, clean]);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.mapRow(this.get(`SELECT * FROM memories WHERE id = ?`, [id]));
  }

  delete(id: string): boolean {
    this.db.exec('BEGIN');
    try {
      this.run(`DELETE FROM memories_fts WHERE id = ?`, [id]);
      this.run(`DELETE FROM memories WHERE id = ?`, [id]);
      this.db.exec('COMMIT');
      return true;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  toggle(id: string, disabled: boolean): MemoryRecord | null {
    const existing = this.get(`SELECT * FROM memories WHERE id = ?`, [id]);
    if (!existing) return null;

    this.db.exec('BEGIN');
    try {
      this.run(`UPDATE memories SET disabled = ? WHERE id = ?`, [disabled ? 1 : 0, id]);
      this.run(`DELETE FROM memories_fts WHERE id = ?`, [id]);
      if (!disabled) {
        this.run(`INSERT INTO memories_fts (id, text) VALUES (?, ?)`, [id, existing.text]);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.mapRow(this.get(`SELECT * FROM memories WHERE id = ?`, [id]));
  }

  retrieve(
    query: string,
    projectId?: string,
    k = 8,
    maxTokenBudget = 600
  ): MemoryRecord[] {
    const maxChars = maxTokenBudget * 4;
    const tokens = (query || '')
      .toLowerCase()
      .match(/[a-z0-9_]{2,}/g)
      ?.slice(0, 10) || [];

    const results: MemoryRecord[] = [];
    const seen = new Set<string>();

    if (tokens.length > 0) {
      const ftsQuery = tokens.map((t) => `"${t.replace(/"/g, '')}"`).join(' OR ');
      try {
        const matched = projectId
          ? this.all(
              `SELECT m.* FROM memories_fts f
               JOIN memories m ON m.id = f.id
               WHERE memories_fts MATCH ? AND m.disabled = 0 AND (m.scope = 'global' OR m.project_id = ?)
               ORDER BY bm25(memories_fts)
               LIMIT ?`,
              [ftsQuery, projectId, k]
            )
          : this.all(
              `SELECT m.* FROM memories_fts f
               JOIN memories m ON m.id = f.id
               WHERE memories_fts MATCH ? AND m.disabled = 0 AND m.scope = 'global'
               ORDER BY bm25(memories_fts)
               LIMIT ?`,
              [ftsQuery, k]
            );
        for (const r of matched) {
          seen.add(r.id);
          results.push(this.mapRow(r));
        }
      } catch {
        // Fallback to recent enabled memories if FTS syntax cannot parse query
      }
    }

    if (results.length < k) {
      const recent = projectId
        ? this.all(
            `SELECT * FROM memories
             WHERE disabled = 0 AND (scope = 'global' OR project_id = ?)
             ORDER BY created_at DESC LIMIT ?`,
            [projectId, k]
          )
        : this.all(
            `SELECT * FROM memories
             WHERE disabled = 0 AND scope = 'global'
             ORDER BY created_at DESC LIMIT ?`,
            [k]
          );
      for (const r of recent) {
        if (results.length >= k) break;
        if (!seen.has(r.id)) {
          seen.add(r.id);
          results.push(this.mapRow(r));
        }
      }
    }

    // Enforce token budget (~4 chars/token)
    const budgeted: MemoryRecord[] = [];
    let usedChars = 0;
    for (const item of results) {
      if (usedChars + item.text.length + 4 > maxChars && budgeted.length > 0) break;
      budgeted.push(item);
      usedChars += item.text.length + 4;
    }
    return budgeted;
  }
}
