import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { HorlogDatabase } from './db.js';
import type { ItemStatus } from '../shared/types.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function tryServeStatic(res: ServerResponse, pathname: string, staticDir: string): boolean {
  if (!fs.existsSync(staticDir)) return false;

  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(staticDir, safePath === '/' ? 'index.html' : safePath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(staticDir, 'index.html');
  }
  if (!fs.existsSync(filePath)) return false;

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

function sendCsv(res: ServerResponse, filename: string, csv: string): void {
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Access-Control-Allow-Origin': '*',
  });
  // UTF-8 BOM for Excel compatibility
  res.end('\uFEFF' + csv);
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        reject(new Error('JSON inválido no corpo da requisição'));
      }
    });
    req.on('error', reject);
  });
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes(';')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatHoursDecimal(seconds: number): string {
  return (seconds / 3600).toFixed(2);
}

function formatDurationHMS(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createApiServer(db: HorlogDatabase, staticDir = path.resolve(process.cwd(), 'dist')): http.Server {
  return http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        res.end();
        return;
      }

      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = url.pathname;
      const method = req.method ?? 'GET';

      // Health check
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'horlog-api' });
      }

      // Dashboard
      if (method === 'GET' && pathname === '/api/dashboard') {
        const from = url.searchParams.get('from') ?? undefined;
        const to = url.searchParams.get('to') ?? undefined;
        return sendJson(res, 200, db.getDashboard({ from, to }));
      }

      // ==================== PROJECTS ====================
      if (pathname === '/api/projects') {
        if (method === 'GET') {
          const includeArchived = url.searchParams.get('includeArchived') === 'true';
          return sendJson(res, 200, db.listProjects(includeArchived));
        }
        if (method === 'POST') {
          const body = await readBody(req);
          if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
            return sendJson(res, 400, { error: 'Nome do projeto é obrigatório' });
          }
          const created = db.createProject({
            name: body.name,
            description: typeof body.description === 'string' ? body.description : '',
            client: typeof body.client === 'string' ? body.client : '',
            color: typeof body.color === 'string' ? body.color : '#6366f1',
          });
          return sendJson(res, 201, created);
        }
      }

      const projectMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
      if (projectMatch) {
        const id = Number(projectMatch[1]);
        if (method === 'GET') {
          const project = db.getProject(id);
          if (!project) return sendJson(res, 404, { error: 'Projeto não encontrado' });
          return sendJson(res, 200, project);
        }
        if (method === 'PUT' || method === 'PATCH') {
          const body = await readBody(req);
          const updated = db.updateProject(id, {
            name: typeof body.name === 'string' ? body.name : undefined,
            description: typeof body.description === 'string' ? body.description : undefined,
            client: typeof body.client === 'string' ? body.client : undefined,
            color: typeof body.color === 'string' ? body.color : undefined,
            archived: body.archived !== undefined ? Boolean(body.archived) : undefined,
          });
          if (!updated) return sendJson(res, 404, { error: 'Projeto não encontrado' });
          return sendJson(res, 200, updated);
        }
        if (method === 'DELETE') {
          const deleted = db.deleteProject(id);
          if (!deleted) return sendJson(res, 404, { error: 'Projeto não encontrado' });
          return sendJson(res, 200, { ok: true });
        }
      }

      // ==================== ITEMS ====================
      if (pathname === '/api/items') {
        if (method === 'GET') {
          const projectIdParam = url.searchParams.get('projectId');
          const projectId = projectIdParam ? Number(projectIdParam) : undefined;
          return sendJson(res, 200, db.listItems(projectId));
        }
        if (method === 'POST') {
          const body = await readBody(req);
          if (!body.project_id || !body.title || typeof body.title !== 'string' || !body.title.trim()) {
            return sendJson(res, 400, { error: 'Projeto e título do item são obrigatórios' });
          }
          const created = db.createItem({
            project_id: Number(body.project_id),
            title: body.title,
            description: typeof body.description === 'string' ? body.description : '',
            status: (body.status as ItemStatus) ?? 'todo',
            estimated_hours: body.estimated_hours !== undefined ? Number(body.estimated_hours) : 0,
          });
          return sendJson(res, 201, created);
        }
      }

      const itemMatch = pathname.match(/^\/api\/items\/(\d+)$/);
      if (itemMatch) {
        const id = Number(itemMatch[1]);
        if (method === 'GET') {
          const item = db.getItem(id);
          if (!item) return sendJson(res, 404, { error: 'Item não encontrado' });
          return sendJson(res, 200, item);
        }
        if (method === 'PUT' || method === 'PATCH') {
          const body = await readBody(req);
          const updated = db.updateItem(id, {
            title: typeof body.title === 'string' ? body.title : undefined,
            description: typeof body.description === 'string' ? body.description : undefined,
            status: body.status as ItemStatus | undefined,
            estimated_hours:
              body.estimated_hours !== undefined ? Number(body.estimated_hours) : undefined,
          });
          if (!updated) return sendJson(res, 404, { error: 'Item não encontrado' });
          return sendJson(res, 200, updated);
        }
        if (method === 'DELETE') {
          const deleted = db.deleteItem(id);
          if (!deleted) return sendJson(res, 404, { error: 'Item não encontrado' });
          return sendJson(res, 200, { ok: true });
        }
      }

      // ==================== TIME ENTRIES ====================
      if (pathname === '/api/entries') {
        if (method === 'GET') {
          const projectIdParam = url.searchParams.get('projectId');
          const itemIdParam = url.searchParams.get('itemId');
          const from = url.searchParams.get('from') ?? undefined;
          const to = url.searchParams.get('to') ?? undefined;
          return sendJson(
            res,
            200,
            db.listEntries({
              projectId: projectIdParam ? Number(projectIdParam) : undefined,
              itemId: itemIdParam ? Number(itemIdParam) : undefined,
              from,
              to,
            }),
          );
        }
        if (method === 'POST') {
          const body = await readBody(req);
          const projectId = Number(body.project_id);
          const itemId = Number(body.item_id);
          const durationSeconds = Number(body.duration_seconds);

          if (!projectId || !itemId || Number.isNaN(durationSeconds) || durationSeconds <= 0) {
            return sendJson(res, 400, {
              error: 'Projeto, item e duração maior que zero são obrigatórios',
            });
          }

          const created = db.createEntry({
            project_id: projectId,
            item_id: itemId,
            started_at:
              typeof body.started_at === 'string' && body.started_at
                ? body.started_at
                : new Date().toISOString(),
            ended_at: typeof body.ended_at === 'string' ? body.ended_at : null,
            duration_seconds: durationSeconds,
            notes: typeof body.notes === 'string' ? body.notes : '',
            source: body.source === 'timer' ? 'timer' : 'manual',
          });
          return sendJson(res, 201, created);
        }
      }

      const entryMatch = pathname.match(/^\/api\/entries\/(\d+)$/);
      if (entryMatch) {
        const id = Number(entryMatch[1]);
        if (method === 'PUT' || method === 'PATCH') {
          const body = await readBody(req);
          const updated = db.updateEntry(id, {
            project_id: body.project_id !== undefined ? Number(body.project_id) : undefined,
            item_id: body.item_id !== undefined ? Number(body.item_id) : undefined,
            started_at: typeof body.started_at === 'string' ? body.started_at : undefined,
            ended_at:
              body.ended_at === null || typeof body.ended_at === 'string'
                ? body.ended_at
                : undefined,
            duration_seconds:
              body.duration_seconds !== undefined ? Number(body.duration_seconds) : undefined,
            notes: typeof body.notes === 'string' ? body.notes : undefined,
          });
          if (!updated) return sendJson(res, 404, { error: 'Apontamento não encontrado' });
          return sendJson(res, 200, updated);
        }
        if (method === 'DELETE') {
          const deleted = db.deleteEntry(id);
          if (!deleted) return sendJson(res, 404, { error: 'Apontamento não encontrado' });
          return sendJson(res, 200, { ok: true });
        }
      }

      // ==================== REPORTS EXPORT ====================
      if (method === 'GET' && pathname === '/api/reports/export') {
        const format = (url.searchParams.get('format') ?? 'csv').toLowerCase();
        const projectIdParam = url.searchParams.get('projectId');
        const from = url.searchParams.get('from') ?? undefined;
        const to = url.searchParams.get('to') ?? undefined;

        const entries = db.listEntries({
          projectId: projectIdParam ? Number(projectIdParam) : undefined,
          from,
          to,
        });

        const dateStamp = new Date().toISOString().slice(0, 10);

        if (format === 'json') {
          const payload = {
            exported_at: new Date().toISOString(),
            filters: { projectId: projectIdParam ? Number(projectIdParam) : null, from: from ?? null, to: to ?? null },
            total_entries: entries.length,
            total_seconds: entries.reduce((s, e) => s + e.duration_seconds, 0),
            total_hours: Number(
              (entries.reduce((s, e) => s + e.duration_seconds, 0) / 3600).toFixed(2),
            ),
            entries,
          };
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="horlog-relatorio-${dateStamp}.json"`,
            'Access-Control-Allow-Origin': '*',
          });
          res.end(JSON.stringify(payload, null, 2));
          return;
        }

        const headers = [
          'ID',
          'Data',
          'Projeto',
          'Item',
          'Duracao (HH:MM:SS)',
          'Horas (Decimal)',
          'Origem',
          'Observacoes',
        ];
        const lines = [
          headers.join(','),
          ...entries.map((e) =>
            [
              e.id,
              e.started_at.slice(0, 10),
              e.project_name,
              e.item_title,
              formatDurationHMS(e.duration_seconds),
              formatHoursDecimal(e.duration_seconds),
              e.source === 'timer' ? 'Cronometro' : 'Manual',
              e.notes,
            ]
              .map(escapeCsvCell)
              .join(','),
          ),
        ];
        return sendCsv(res, `horlog-relatorio-${dateStamp}.csv`, lines.join('\n'));
      }

      // Serve built frontend for non-API routes (e.g. opening http://127.0.0.1:3456 in a browser)
      if (method === 'GET' && !pathname.startsWith('/api/')) {
        if (tryServeStatic(res, pathname, staticDir)) {
          return;
        }
      }

      return sendJson(res, 404, { error: 'Rota não encontrada' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro interno do servidor';
      return sendJson(res, 500, { error: message });
    }
  });
}
