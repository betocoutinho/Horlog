import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import {
  DEFAULT_SAP_PHASES,
  NON_RICEFW_ACTIVITIES,
  type ActivityAggregate,
  type ActivityType,
  type DashboardSummary,
  type ItemPhase,
  type ItemStatus,
  type PhaseAggregate,
  type Project,
  type ProjectItem,
  type ProjectSummary,
  type RicefwType,
  type TimeEntry,
} from '../shared/types.js';

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs();
  }
  return sqlPromise;
}

type RawProjectItem = Omit<ProjectItem, 'phases'>;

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

  private hasColumn(table: string, column: string): boolean {
    const cols = this.queryAll<{ name: string }>(`PRAGMA table_info(${table})`);
    return cols.some((c) => c.name === column);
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
        code TEXT NOT NULL DEFAULT '',
        ricefw_type TEXT NOT NULL DEFAULT 'E' CHECK (ricefw_type IN ('R', 'I', 'C', 'E', 'F', 'W')),
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
        estimated_hours REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS item_phases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
        estimated_hours REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (item_id) REFERENCES project_items(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS time_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        item_id INTEGER,
        phase_id INTEGER,
        activity_type TEXT NOT NULL DEFAULT 'ricefw' CHECK (activity_type IN ('ricefw', 'reuniao', 'pausa', 'inatividade', 'outra')),
        started_at TEXT NOT NULL,
        ended_at TEXT,
        duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
        notes TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('timer', 'manual')),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (item_id) REFERENCES project_items(id) ON DELETE CASCADE,
        FOREIGN KEY (phase_id) REFERENCES item_phases(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_items_project ON project_items(project_id);
      CREATE INDEX IF NOT EXISTS idx_phases_item ON item_phases(item_id);
      CREATE INDEX IF NOT EXISTS idx_entries_project ON time_entries(project_id);
      CREATE INDEX IF NOT EXISTS idx_entries_item ON time_entries(item_id);
      CREATE INDEX IF NOT EXISTS idx_entries_started ON time_entries(started_at);
    `);

    // Safe migrations for existing databases created before SAP RICEFW phases / project activities support
    if (!this.hasColumn('project_items', 'code')) {
      this.db.run(`ALTER TABLE project_items ADD COLUMN code TEXT NOT NULL DEFAULT ''`);
    }
    if (!this.hasColumn('project_items', 'ricefw_type')) {
      this.db.run(`ALTER TABLE project_items ADD COLUMN ricefw_type TEXT NOT NULL DEFAULT 'E'`);
    }
    if (!this.hasColumn('time_entries', 'phase_id')) {
      this.db.run(`ALTER TABLE time_entries ADD COLUMN phase_id INTEGER`);
    }

    // Check if time_entries needs rebuild to make item_id nullable and add activity_type
    const teCols = this.queryAll<{ name: string; notnull: number }>(
      `PRAGMA table_info(time_entries)`,
    );
    const itemIdCol = teCols.find((c) => c.name === 'item_id');
    const hasActivityType = teCols.some((c) => c.name === 'activity_type');
    if ((itemIdCol && itemIdCol.notnull === 1) || !hasActivityType) {
      const activitySelect = hasActivityType ? `COALESCE(activity_type, 'ricefw')` : `'ricefw'`;
      this.db.run(`
        PRAGMA foreign_keys = OFF;
        BEGIN TRANSACTION;
        CREATE TABLE time_entries_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER NOT NULL,
          item_id INTEGER,
          phase_id INTEGER,
          activity_type TEXT NOT NULL DEFAULT 'ricefw' CHECK (activity_type IN ('ricefw', 'reuniao', 'pausa', 'inatividade', 'outra')),
          started_at TEXT NOT NULL,
          ended_at TEXT,
          duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
          notes TEXT NOT NULL DEFAULT '',
          source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('timer', 'manual')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (item_id) REFERENCES project_items(id) ON DELETE CASCADE,
          FOREIGN KEY (phase_id) REFERENCES item_phases(id) ON DELETE SET NULL
        );
        INSERT INTO time_entries_new (id, project_id, item_id, phase_id, activity_type, started_at, ended_at, duration_seconds, notes, source, created_at)
        SELECT id, project_id, item_id, phase_id, ${activitySelect}, started_at, ended_at, duration_seconds, notes, source, created_at
        FROM time_entries;
        DROP TABLE time_entries;
        ALTER TABLE time_entries_new RENAME TO time_entries;
        CREATE INDEX IF NOT EXISTS idx_entries_project ON time_entries(project_id);
        CREATE INDEX IF NOT EXISTS idx_entries_item ON time_entries(item_id);
        CREATE INDEX IF NOT EXISTS idx_entries_phase ON time_entries(phase_id);
        CREATE INDEX IF NOT EXISTS idx_entries_started ON time_entries(started_at);
        COMMIT;
        PRAGMA foreign_keys = ON;
      `);
    } else {
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_entries_phase ON time_entries(phase_id)`);
    }

    // Backfill default SAP phases for any existing RICEFW items that don't have phases yet
    const itemsWithoutPhases = this.queryAll<{ id: number }>(`
      SELECT pi.id
      FROM project_items pi
      WHERE NOT EXISTS (SELECT 1 FROM item_phases ip WHERE ip.item_id = pi.id)
    `);
    const now = new Date().toISOString();
    for (const row of itemsWithoutPhases) {
      let devPhaseId = 0;
      DEFAULT_SAP_PHASES.forEach((phaseName, idx) => {
        const insertedId = this.runNoPersist(
          `INSERT INTO item_phases (item_id, name, sort_order, status, estimated_hours, created_at, updated_at)
           VALUES (?, ?, ?, 'todo', 0, ?, ?)`,
          [row.id, phaseName, idx + 1, now, now],
        );
        if (phaseName === 'Desenvolvimento') {
          devPhaseId = insertedId;
        }
      });
      if (devPhaseId > 0) {
        this.db.run(
          `UPDATE time_entries SET phase_id = ? WHERE item_id = ? AND phase_id IS NULL`,
          [devPhaseId, row.id],
        );
      }
    }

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

  private runNoPersist(sql: string, params: (string | number | null)[] = []): number {
    this.db.run(sql, params);
    const row = this.queryOne<{ id: number }>('SELECT last_insert_rowid() AS id');
    return row?.id ?? 0;
  }

  private run(sql: string, params: (string | number | null)[] = []): number {
    const id = this.runNoPersist(sql, params);
    this.persist();
    return id;
  }

  private syncItemEstimatedHours(itemId: number): void {
    const row = this.queryOne<{ sum_hours: number }>(
      `SELECT COALESCE(SUM(estimated_hours), 0) AS sum_hours FROM item_phases WHERE item_id = ?`,
      [itemId],
    );
    if (row && row.sum_hours > 0) {
      this.db.run(`UPDATE project_items SET estimated_hours = ? WHERE id = ?`, [
        row.sum_hours,
        itemId,
      ]);
    }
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

  // ==================== PHASES ====================

  listPhases(itemId?: number): ItemPhase[] {
    const where = itemId ? 'WHERE ip.item_id = ?' : '';
    const params = itemId ? [itemId] : [];
    return this.queryAll<ItemPhase>(
      `
      SELECT
        ip.*,
        COALESCE((SELECT SUM(te.duration_seconds) FROM time_entries te WHERE te.phase_id = ip.id), 0) AS total_seconds
      FROM item_phases ip
      ${where}
      ORDER BY ip.sort_order ASC, ip.id ASC
      `,
      params,
    );
  }

  getPhase(id: number): ItemPhase | null {
    return this.queryOne<ItemPhase>(
      `
      SELECT
        ip.*,
        COALESCE((SELECT SUM(te.duration_seconds) FROM time_entries te WHERE te.phase_id = ip.id), 0) AS total_seconds
      FROM item_phases ip
      WHERE ip.id = ?
      `,
      [id],
    );
  }

  createPhase(input: {
    item_id: number;
    name: string;
    status?: ItemStatus;
    estimated_hours?: number;
    sort_order?: number;
  }): ItemPhase {
    const now = new Date().toISOString();
    const maxRow = this.queryOne<{ max_order: number }>(
      `SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM item_phases WHERE item_id = ?`,
      [input.item_id],
    );
    const sortOrder = input.sort_order ?? (maxRow?.max_order ?? 0) + 1;

    const id = this.runNoPersist(
      `INSERT INTO item_phases (item_id, name, sort_order, status, estimated_hours, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.item_id,
        input.name.trim(),
        sortOrder,
        input.status ?? 'todo',
        Number(input.estimated_hours ?? 0),
        now,
        now,
      ],
    );
    this.syncItemEstimatedHours(input.item_id);
    this.persist();
    return this.getPhase(id)!;
  }

  updatePhase(
    id: number,
    input: Partial<{
      name: string;
      status: ItemStatus;
      estimated_hours: number;
      sort_order: number;
    }>,
  ): ItemPhase | null {
    const existing = this.getPhase(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    this.runNoPersist(
      `UPDATE item_phases
       SET name = ?, status = ?, estimated_hours = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.name !== undefined ? input.name.trim() : existing.name,
        input.status !== undefined ? input.status : existing.status,
        input.estimated_hours !== undefined ? Number(input.estimated_hours) : existing.estimated_hours,
        input.sort_order !== undefined ? Number(input.sort_order) : existing.sort_order,
        now,
        id,
      ],
    );
    if (input.estimated_hours !== undefined) {
      this.syncItemEstimatedHours(existing.item_id);
    }
    this.persist();
    return this.getPhase(id);
  }

  deletePhase(id: number): boolean {
    const existing = this.getPhase(id);
    if (!existing) return false;
    this.runNoPersist('DELETE FROM item_phases WHERE id = ?', [id]);
    this.syncItemEstimatedHours(existing.item_id);
    this.persist();
    return true;
  }

  // ==================== PROJECT ITEMS (RICEFW) ====================

  private attachPhases(rawItems: RawProjectItem[]): ProjectItem[] {
    if (rawItems.length === 0) return [];
    const allPhases = this.listPhases();
    const byItem = new Map<number, ItemPhase[]>();
    for (const ph of allPhases) {
      const list = byItem.get(ph.item_id) ?? [];
      list.push(ph);
      byItem.set(ph.item_id, list);
    }
    return rawItems.map((it) => ({
      ...it,
      phases: byItem.get(it.id) ?? [],
    }));
  }

  listItems(projectId?: number): ProjectItem[] {
    const where = projectId ? 'WHERE pi.project_id = ?' : '';
    const params = projectId ? [projectId] : [];
    const raw = this.queryAll<RawProjectItem>(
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
    return this.attachPhases(raw);
  }

  getItem(id: number): ProjectItem | null {
    const raw = this.queryOne<RawProjectItem>(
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
    if (!raw) return null;
    return {
      ...raw,
      phases: this.listPhases(raw.id),
    };
  }

  createItem(input: {
    project_id: number;
    code?: string;
    ricefw_type?: RicefwType;
    title: string;
    description?: string;
    status?: ItemStatus;
    estimated_hours?: number;
    phases?: { name: string; estimated_hours?: number }[];
  }): ProjectItem {
    const now = new Date().toISOString();
    const phasesToCreate =
      input.phases && input.phases.length > 0
        ? input.phases
        : DEFAULT_SAP_PHASES.map((name) => ({ name, estimated_hours: 0 }));

    const phasesSum = phasesToCreate.reduce(
      (sum, p) => sum + Number(p.estimated_hours ?? 0),
      0,
    );
    const itemEstimated =
      phasesSum > 0 ? phasesSum : Number(input.estimated_hours ?? 0);

    const id = this.runNoPersist(
      `INSERT INTO project_items (project_id, code, ricefw_type, title, description, status, estimated_hours, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.project_id,
        (input.code ?? '').trim().toUpperCase(),
        input.ricefw_type ?? 'E',
        input.title.trim(),
        (input.description ?? '').trim(),
        input.status ?? 'todo',
        itemEstimated,
        now,
        now,
      ],
    );

    phasesToCreate.forEach((ph, idx) => {
      this.runNoPersist(
        `INSERT INTO item_phases (item_id, name, sort_order, status, estimated_hours, created_at, updated_at)
         VALUES (?, ?, ?, 'todo', ?, ?, ?)`,
        [id, ph.name.trim(), idx + 1, Number(ph.estimated_hours ?? 0), now, now],
      );
    });

    this.persist();
    return this.getItem(id)!;
  }

  updateItem(
    id: number,
    input: Partial<{
      code: string;
      ricefw_type: RicefwType;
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
       SET code = ?, ricefw_type = ?, title = ?, description = ?, status = ?, estimated_hours = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.code !== undefined ? input.code.trim().toUpperCase() : existing.code,
        input.ricefw_type !== undefined ? input.ricefw_type : existing.ricefw_type,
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
    phaseId?: number;
    phaseName?: string;
    activityType?: ActivityType;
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
    if (filters?.phaseId) {
      clauses.push('te.phase_id = ?');
      params.push(filters.phaseId);
    }
    if (filters?.phaseName) {
      clauses.push('ip.name = ?');
      params.push(filters.phaseName);
    }
    if (filters?.activityType) {
      clauses.push('te.activity_type = ?');
      params.push(filters.activityType);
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
        pi.title AS item_title,
        COALESCE(pi.code, '') AS item_code,
        pi.ricefw_type AS item_ricefw_type,
        COALESCE(ip.name, '') AS phase_name
      FROM time_entries te
      JOIN projects p ON p.id = te.project_id
      LEFT JOIN project_items pi ON pi.id = te.item_id
      LEFT JOIN item_phases ip ON ip.id = te.phase_id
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
        pi.title AS item_title,
        COALESCE(pi.code, '') AS item_code,
        pi.ricefw_type AS item_ricefw_type,
        COALESCE(ip.name, '') AS phase_name
      FROM time_entries te
      JOIN projects p ON p.id = te.project_id
      LEFT JOIN project_items pi ON pi.id = te.item_id
      LEFT JOIN item_phases ip ON ip.id = te.phase_id
      WHERE te.id = ?
      `,
      [id],
    );
  }

  createEntry(input: {
    project_id: number;
    item_id?: number | null;
    phase_id?: number | null;
    activity_type?: ActivityType;
    started_at: string;
    ended_at?: string | null;
    duration_seconds: number;
    notes?: string;
    source?: 'timer' | 'manual';
  }): TimeEntry {
    const activityType: ActivityType =
      input.activity_type ?? (input.item_id ? 'ricefw' : 'outra');
    const itemId = activityType === 'ricefw' ? (input.item_id ?? null) : null;
    let phaseId = activityType === 'ricefw' ? (input.phase_id ?? null) : null;

    if (activityType === 'ricefw' && itemId && !phaseId) {
      const firstPhase = this.queryOne<{ id: number }>(
        `SELECT id FROM item_phases WHERE item_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1`,
        [itemId],
      );
      phaseId = firstPhase?.id ?? null;
    }

    const now = new Date().toISOString();
    const id = this.run(
      `INSERT INTO time_entries (project_id, item_id, phase_id, activity_type, started_at, ended_at, duration_seconds, notes, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.project_id,
        itemId,
        phaseId,
        activityType,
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
      item_id: number | null;
      phase_id: number | null;
      activity_type: ActivityType;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
      notes: string;
    }>,
  ): TimeEntry | null {
    const existing = this.getEntry(id);
    if (!existing) return null;

    const activityType = input.activity_type ?? existing.activity_type;
    const itemId =
      activityType === 'ricefw'
        ? input.item_id !== undefined
          ? input.item_id
          : existing.item_id
        : null;
    const phaseId =
      activityType === 'ricefw'
        ? input.phase_id !== undefined
          ? input.phase_id
          : existing.phase_id
        : null;

    this.run(
      `UPDATE time_entries
       SET project_id = ?, item_id = ?, phase_id = ?, activity_type = ?, started_at = ?, ended_at = ?, duration_seconds = ?, notes = ?
       WHERE id = ?`,
      [
        input.project_id ?? existing.project_id,
        itemId,
        phaseId,
        activityType,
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

  getDashboard(filters?: { from?: string; to?: string; projectId?: number }): DashboardSummary {
    const projectId = filters?.projectId;
    const entries = this.listEntries({
      projectId,
      from: filters?.from,
      to: filters?.to,
    });
    const projects = this.listProjects(false).filter((p) =>
      projectId ? p.id === projectId : true,
    );
    const items = this.listItems(projectId);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 6);
    const weekAgoStr = weekAgo.toISOString().slice(0, 10);

    const allEntries = this.listEntries({ projectId });
    let today_seconds = 0;
    let week_seconds = 0;
    for (const e of allEntries) {
      const day = e.started_at.slice(0, 10);
      if (day === todayStr) today_seconds += e.duration_seconds;
      if (day >= weekAgoStr) week_seconds += e.duration_seconds;
    }

    const total_seconds = entries.reduce((sum, e) => sum + e.duration_seconds, 0);

    // Aggregate per project, item, phase, and activity respecting filters
    const entrySecondsByPhase = new Map<number, number>();
    const entrySecondsByItem = new Map<number, number>();
    const entrySecondsByProject = new Map<number, number>();
    const nonRicefwSecondsByProject = new Map<number, number>();
    const activitySecondsByProject = new Map<number, Map<ActivityType, number>>();
    const activityTotals = new Map<ActivityType, number>([
      ['ricefw', 0],
      ['reuniao', 0],
      ['pausa', 0],
      ['inatividade', 0],
      ['outra', 0],
    ]);

    for (const e of entries) {
      const actType: ActivityType = e.activity_type ?? 'ricefw';
      activityTotals.set(actType, (activityTotals.get(actType) ?? 0) + e.duration_seconds);

      if (e.phase_id) {
        entrySecondsByPhase.set(
          e.phase_id,
          (entrySecondsByPhase.get(e.phase_id) ?? 0) + e.duration_seconds,
        );
      }
      if (e.item_id) {
        entrySecondsByItem.set(
          e.item_id,
          (entrySecondsByItem.get(e.item_id) ?? 0) + e.duration_seconds,
        );
      }
      if (actType !== 'ricefw') {
        nonRicefwSecondsByProject.set(
          e.project_id,
          (nonRicefwSecondsByProject.get(e.project_id) ?? 0) + e.duration_seconds,
        );
        const projActMap = activitySecondsByProject.get(e.project_id) ?? new Map<ActivityType, number>();
        projActMap.set(actType, (projActMap.get(actType) ?? 0) + e.duration_seconds);
        activitySecondsByProject.set(e.project_id, projActMap);
      }
      entrySecondsByProject.set(
        e.project_id,
        (entrySecondsByProject.get(e.project_id) ?? 0) + e.duration_seconds,
      );
    }

    const by_project: ProjectSummary[] = projects.map((p) => {
      const pItems = items.filter((it) => it.project_id === p.id);
      const projActMap = activitySecondsByProject.get(p.id);
      const activities = NON_RICEFW_ACTIVITIES.map((act) => ({
        activity_type: act,
        total_seconds: projActMap?.get(act) ?? 0,
      })).filter((a) => a.total_seconds > 0);

      return {
        id: p.id,
        name: p.name,
        color: p.color,
        client: p.client,
        total_seconds: entrySecondsByProject.get(p.id) ?? 0,
        non_ricefw_seconds: nonRicefwSecondsByProject.get(p.id) ?? 0,
        estimated_hours: p.estimated_hours,
        items_count: pItems.length,
        done_items_count: pItems.filter((it) => it.status === 'done').length,
        items: pItems.map((it) => ({
          id: it.id,
          code: it.code,
          ricefw_type: it.ricefw_type,
          title: it.title,
          status: it.status,
          estimated_hours: it.estimated_hours,
          total_seconds: entrySecondsByItem.get(it.id) ?? 0,
          phases: it.phases.map((ph) => ({
            id: ph.id,
            name: ph.name,
            status: ph.status,
            estimated_hours: ph.estimated_hours,
            total_seconds: entrySecondsByPhase.get(ph.id) ?? 0,
          })),
        })),
        activities,
      };
    });

    const by_activity: ActivityAggregate[] = Array.from(activityTotals.entries()).map(
      ([activity_type, total_seconds]) => ({
        activity_type,
        total_seconds,
      }),
    );

    // Aggregate by phase name across all RICEFWs
    const phaseAggMap = new Map<string, { total_seconds: number; estimated_hours: number }>();
    for (const defaultName of DEFAULT_SAP_PHASES) {
      phaseAggMap.set(defaultName, { total_seconds: 0, estimated_hours: 0 });
    }
    for (const it of items) {
      for (const ph of it.phases) {
        const current = phaseAggMap.get(ph.name) ?? { total_seconds: 0, estimated_hours: 0 };
        current.estimated_hours += ph.estimated_hours;
        current.total_seconds += entrySecondsByPhase.get(ph.id) ?? 0;
        phaseAggMap.set(ph.name, current);
      }
    }
    const by_phase: PhaseAggregate[] = Array.from(phaseAggMap.entries()).map(([name, agg]) => ({
      name,
      total_seconds: agg.total_seconds,
      estimated_hours: agg.estimated_hours,
    }));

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
      by_phase,
      by_activity,
      by_day,
      recent_entries: entries.slice(0, 10),
    };
  }
}
