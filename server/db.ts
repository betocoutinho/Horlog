import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type {
  DashboardSummary,
  ItemStatus,
  Project,
  ProjectItem,
  ProjectSummary,
  TimeEntry,
} from '../shared/types.js';

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs();
  }
  return sqlPromise;
}

export class HorlogDatabase {
  private db: Database;
  private dbPath: string | null;

  private constructor(db: Database, dbPath: string | null) {
    this.db = db;
    this.dbPath = dbPath;
  }

  static async open(dbPath: string | null = null): Promise<HorlogDatabase> {
    const SQL = await getSqlJs();
    let db: Database;

    if (dbPath && fs.existsSync(dbPath)) {
      const buffer = fs.readFileSync(dbPath);
      db = new SQL.Database(buffer);
    } else {
      db = new SQL.Database();
    }

    const instance = new HorlogDatabase(db, dbPath);
    instance.initSchema();
    return instance;
  }

  private initSchema(): void {
    this.db.run(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        client TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#6366f1',
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS project_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
        estimated_hours REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS time_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        item_id INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
        notes TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('timer', 'manual')),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (item_id) REFERENCES project_items(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_items_project ON project_items(project_id);
      CREATE INDEX IF NOT EXISTS idx_entries_project ON time_entries(project_id);
      CREATE INDEX IF NOT EXISTS idx_entries_item ON time_entries(item_id);
      CREATE INDEX IF NOT EXISTS idx_entries_started ON time_entries(started_at);
    `);
    this.persist();
  }

  private persist(): void {
    if (!this.dbPath) return;
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  private queryAll<T>(sql: string, params: (string | number | null)[] = []): T[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  }

  private queryOne<T>(sql: string, params: (string | number | null)[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  private run(sql: string, params: (string | number | null)[] = []): number {
    this.db.run(sql, params);
    const row = this.queryOne<{ id: number }>('SELECT last_insert_rowid() AS id');
    this.persist();
    return row?.id ?? 0;
  }

  close(): void {
    this.persist();
    this.db.close();
  }

  // ==================== PROJECTS ====================

  listProjects(includeArchived = false): Project[] {
    const where = includeArchived ? '' : 'WHERE p.archived = 0';
    return this.queryAll<Project>(`
      SELECT
        p.*,
        COALESCE((SELECT SUM(te.duration_seconds) FROM time_entries te WHERE te.project_id = p.id), 0) AS total_seconds,
        COALESCE((SELECT SUM(pi.estimated_hours) FROM project_items pi WHERE pi.project_id = p.id), 0) AS estimated_hours,
        (SELECT COUNT(*) FROM project_items pi WHERE pi.project_id = p.id) AS items_count,
        (SELECT COUNT(*) FROM project_items pi WHERE pi.project_id = p.id AND pi.status = 'done') AS done_items_count
      FROM projects p
      ${where}
      ORDER BY p.archived ASC, p.created_at DESC
    `);
  }

  getProject(id: number): Project | null {
    return this.queryOne<Project>(
      `
      SELECT
        p.*,
        COALESCE((SELECT SUM(te.duration_seconds) FROM time_entries te WHERE te.project_id = p.id), 0) AS total_seconds,
        COALESCE((SELECT SUM(pi.estimated_hours) FROM project_items pi WHERE pi.project_id = p.id), 0) AS estimated_hours,
        (SELECT COUNT(*) FROM project_items pi WHERE pi.project_id = p.id) AS items_count,
        (SELECT COUNT(*) FROM project_items pi WHERE pi.project_id = p.id AND pi.status = 'done') AS done_items_count
      FROM projects p
      WHERE p.id = ?
      `,
      [id],
    );
  }

  createProject(input: {
    name: string;
    description?: string;
    client?: string;
    color?: string;
  }): Project {
    const now = new Date().toISOString();
    const id = this.run(
      `INSERT INTO projects (name, description, client, color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.name.trim(),
        (input.description ?? '').trim(),
        (input.client ?? '').trim(),
        input.color ?? '#6366f1',
        now,
        now,
      ],
    );
    return this.getProject(id)!;
  }

  updateProject(
    id: number,
    input: Partial<{
      name: string;
      description: string;
      client: string;
      color: string;
      archived: boolean | number;
    }>,
  ): Project | null {
    const existing = this.getProject(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    this.run(
      `UPDATE projects
       SET name = ?, description = ?, client = ?, color = ?, archived = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.name !== undefined ? input.name.trim() : existing.name,
        input.description !== undefined ? input.description.trim() : existing.description,
        input.client !== undefined ? input.client.trim() : existing.client,
        input.color !== undefined ? input.color : existing.color,
        input.archived !== undefined ? (input.archived ? 1 : 0) : existing.archived,
        now,
        id,
      ],
    );
    return this.getProject(id);
  }

  deleteProject(id: number): boolean {
    const existing = this.getProject(id);
    if (!existing) return false;
    this.run('DELETE FROM projects WHERE id = ?', [id]);
    return true;
  }

  // ==================== PROJECT ITEMS ====================

  listItems(projectId?: number): ProjectItem[] {
    const where = projectId ? 'WHERE pi.project_id = ?' : '';
    const params = projectId ? [projectId] : [];
    return this.queryAll<ProjectItem>(
      `
      SELECT
        pi.*,
        p.name AS project_name,
        p.color AS project_color,
        COALESCE((SELECT SUM(te.duration_seconds) FROM time_entries te WHERE te.item_id = pi.id), 0) AS total_seconds
      FROM project_items pi
      JOIN projects p ON p.id = pi.project_id
      ${where}
      ORDER BY
        CASE pi.status WHEN 'in_progress' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END,
        pi.created_at DESC
      `,
      params,
    );
  }

  getItem(id: number): ProjectItem | null {
    return this.queryOne<ProjectItem>(
      `
      SELECT
        pi.*,
        p.name AS project_name,
        p.color AS project_color,
        COALESCE((SELECT SUM(te.duration_seconds) FROM time_entries te WHERE te.item_id = pi.id), 0) AS total_seconds
      FROM project_items pi
      JOIN projects p ON p.id = pi.project_id
      WHERE pi.id = ?
      `,
      [id],
    );
  }

  createItem(input: {
    project_id: number;
    title: string;
    description?: string;
    status?: ItemStatus;
    estimated_hours?: number;
  }): ProjectItem {
    const now = new Date().toISOString();
    const id = this.run(
      `INSERT INTO project_items (project_id, title, description, status, estimated_hours, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.project_id,
        input.title.trim(),
        (input.description ?? '').trim(),
        input.status ?? 'todo',
        Number(input.estimated_hours ?? 0),
        now,
        now,
      ],
    );
    return this.getItem(id)!;
  }

  updateItem(
    id: number,
    input: Partial<{
      title: string;
      description: string;
      status: ItemStatus;
      estimated_hours: number;
    }>,
  ): ProjectItem | null {
    const existing = this.getItem(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    this.run(
      `UPDATE project_items
       SET title = ?, description = ?, status = ?, estimated_hours = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.title !== undefined ? input.title.trim() : existing.title,
        input.description !== undefined ? input.description.trim() : existing.description,
        input.status !== undefined ? input.status : existing.status,
        input.estimated_hours !== undefined ? Number(input.estimated_hours) : existing.estimated_hours,
        now,
        id,
      ],
    );
    return this.getItem(id);
  }

  deleteItem(id: number): boolean {
    const existing = this.getItem(id);
    if (!existing) return false;
    this.run('DELETE FROM project_items WHERE id = ?', [id]);
    return true;
  }

  // ==================== TIME ENTRIES ====================

  listEntries(filters?: {
    projectId?: number;
    itemId?: number;
    from?: string;
    to?: string;
  }): TimeEntry[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filters?.projectId) {
      clauses.push('te.project_id = ?');
      params.push(filters.projectId);
    }
    if (filters?.itemId) {
      clauses.push('te.item_id = ?');
      params.push(filters.itemId);
    }
    if (filters?.from) {
      clauses.push('substr(te.started_at, 1, 10) >= ?');
      params.push(filters.from);
    }
    if (filters?.to) {
      clauses.push('substr(te.started_at, 1, 10) <= ?');
      params.push(filters.to);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.queryAll<TimeEntry>(
      `
      SELECT
        te.*,
        p.name AS project_name,
        p.color AS project_color,
        pi.title AS item_title
      FROM time_entries te
      JOIN projects p ON p.id = te.project_id
      JOIN project_items pi ON pi.id = te.item_id
      ${where}
      ORDER BY te.started_at DESC, te.id DESC
      `,
      params,
    );
  }

  getEntry(id: number): TimeEntry | null {
    return this.queryOne<TimeEntry>(
      `
      SELECT
        te.*,
        p.name AS project_name,
        p.color AS project_color,
        pi.title AS item_title
      FROM time_entries te
      JOIN projects p ON p.id = te.project_id
      JOIN project_items pi ON pi.id = te.item_id
      WHERE te.id = ?
      `,
      [id],
    );
  }

  createEntry(input: {
    project_id: number;
    item_id: number;
    started_at: string;
    ended_at?: string | null;
    duration_seconds: number;
    notes?: string;
    source?: 'timer' | 'manual';
  }): TimeEntry {
    const now = new Date().toISOString();
    const id = this.run(
      `INSERT INTO time_entries (project_id, item_id, started_at, ended_at, duration_seconds, notes, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.project_id,
        input.item_id,
        input.started_at,
        input.ended_at ?? null,
        Math.max(0, Math.round(input.duration_seconds)),
        (input.notes ?? '').trim(),
        input.source ?? 'manual',
        now,
      ],
    );
    return this.getEntry(id)!;
  }

  updateEntry(
    id: number,
    input: Partial<{
      project_id: number;
      item_id: number;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
      notes: string;
    }>,
  ): TimeEntry | null {
    const existing = this.getEntry(id);
    if (!existing) return null;

    this.run(
      `UPDATE time_entries
       SET project_id = ?, item_id = ?, started_at = ?, ended_at = ?, duration_seconds = ?, notes = ?
       WHERE id = ?`,
      [
        input.project_id ?? existing.project_id,
        input.item_id ?? existing.item_id,
        input.started_at ?? existing.started_at,
        input.ended_at !== undefined ? input.ended_at : existing.ended_at,
        input.duration_seconds !== undefined
          ? Math.max(0, Math.round(input.duration_seconds))
          : existing.duration_seconds,
        input.notes !== undefined ? input.notes.trim() : existing.notes,
        id,
      ],
    );
    return this.getEntry(id);
  }

  deleteEntry(id: number): boolean {
    const existing = this.getEntry(id);
    if (!existing) return false;
    this.run('DELETE FROM time_entries WHERE id = ?', [id]);
    return true;
  }

  // ==================== DASHBOARD ====================

  getDashboard(filters?: { from?: string; to?: string }): DashboardSummary {
    const entries = this.listEntries(filters);
    const projects = this.listProjects(false);
    const items = this.listItems();

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 6);
    const weekAgoStr = weekAgo.toISOString().slice(0, 10);

    const allEntries = this.listEntries();
    let today_seconds = 0;
    let week_seconds = 0;
    for (const e of allEntries) {
      const day = e.started_at.slice(0, 10);
      if (day === todayStr) today_seconds += e.duration_seconds;
      if (day >= weekAgoStr) week_seconds += e.duration_seconds;
    }

    const total_seconds = entries.reduce((sum, e) => sum + e.duration_seconds, 0);

    // Aggregate per project and per item respecting filters
    const entrySecondsByItem = new Map<number, number>();
    const entrySecondsByProject = new Map<number, number>();
    for (const e of entries) {
      entrySecondsByItem.set(e.item_id, (entrySecondsByItem.get(e.item_id) ?? 0) + e.duration_seconds);
      entrySecondsByProject.set(
        e.project_id,
        (entrySecondsByProject.get(e.project_id) ?? 0) + e.duration_seconds,
      );
    }

    const by_project: ProjectSummary[] = projects.map((p) => {
      const pItems = items.filter((it) => it.project_id === p.id);
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        client: p.client,
        total_seconds: entrySecondsByProject.get(p.id) ?? 0,
        estimated_hours: p.estimated_hours,
        items_count: pItems.length,
        done_items_count: pItems.filter((it) => it.status === 'done').length,
        items: pItems.map((it) => ({
          id: it.id,
          title: it.title,
          status: it.status,
          estimated_hours: it.estimated_hours,
          total_seconds: entrySecondsByItem.get(it.id) ?? 0,
        })),
      };
    });

    // Last 14 days breakdown
    const dayMap = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      dayMap.set(d.toISOString().slice(0, 10), 0);
    }
    for (const e of entries) {
      const day = e.started_at.slice(0, 10);
      if (dayMap.has(day)) {
        dayMap.set(day, (dayMap.get(day) ?? 0) + e.duration_seconds);
      }
    }
    const by_day = Array.from(dayMap.entries()).map(([date, total_seconds]) => ({
      date,
      total_seconds,
    }));

    return {
      total_seconds,
      today_seconds,
      week_seconds,
      active_projects_count: projects.length,
      total_items_count: items.length,
      todo_items_count: items.filter((i) => i.status === 'todo').length,
      in_progress_items_count: items.filter((i) => i.status === 'in_progress').length,
      done_items_count: items.filter((i) => i.status === 'done').length,
      total_estimated_hours: items.reduce((sum, i) => sum + i.estimated_hours, 0),
      by_project,
      by_day,
      recent_entries: entries.slice(0, 10),
    };
  }
}
