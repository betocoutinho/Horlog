import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type http from 'node:http';
import { HorlogDatabase } from './db.js';
import { createApiServer } from './app.js';
import { checkForGitHubUpdates, compareSemver } from './updater.js';

let db: HorlogDatabase;
let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  db = await HorlogDatabase.open(null);
  server = createApiServer(db);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(() => {
  server.close();
  db.close();
});

describe('Horlog SAP RICEFW + Phases API + SQLite', () => {
  it('creates SAP projects, RICEFW items with 4 default phases, logs hours per phase, and exports CSV/JSON', async () => {
    // 1. Create SAP project
    const p1Res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Migração S/4HANA', client: 'Acme', color: '#6366f1' }),
    });
    expect(p1Res.status).toBe(201);
    const p1 = await p1Res.json();

    // 2. Create RICEFW with phase estimates
    const r1Res = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        code: 'INT-012',
        ricefw_type: 'I',
        title: 'Integração NF-e SEFAZ',
        status: 'in_progress',
        phases: [
          { name: 'Critério de Entrada', estimated_hours: 2 },
          { name: 'Desenho Técnico', estimated_hours: 6 },
          { name: 'Desenvolvimento', estimated_hours: 16 },
          { name: 'Teste Unitário', estimated_hours: 4 },
        ],
      }),
    });
    expect(r1Res.status).toBe(201);
    const r1 = await r1Res.json();
    expect(r1.code).toBe('INT-012');
    expect(r1.ricefw_type).toBe('I');
    expect(r1.estimated_hours).toBe(28);
    expect(r1.phases).toHaveLength(4);
    expect(r1.phases.map((ph: { name: string }) => ph.name)).toEqual([
      'Critério de Entrada',
      'Desenho Técnico',
      'Desenvolvimento',
      'Teste Unitário',
    ]);

    const desenhoPhase = r1.phases.find((ph: { name: string }) => ph.name === 'Desenho Técnico');
    const devPhase = r1.phases.find((ph: { name: string }) => ph.name === 'Desenvolvimento');

    // 3. Log hours into specific phases
    const today = new Date().toISOString();
    const e1Res = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        item_id: r1.id,
        phase_id: desenhoPhase.id,
        started_at: today,
        duration_seconds: 5400, // 1h30m
        notes: 'Especificação técnica de mapeamento XML',
        source: 'timer',
      }),
    });
    expect(e1Res.status).toBe(201);
    const e1 = await e1Res.json();
    expect(e1.phase_name).toBe('Desenho Técnico');

    const e2Res = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        item_id: r1.id,
        phase_id: devPhase.id,
        started_at: today,
        duration_seconds: 7200, // 2h
        notes: 'Implementação da classe ABAP proxy',
        source: 'manual',
      }),
    });
    expect(e2Res.status).toBe(201);

    // 4. Verify item totals & per-phase totals
    const refreshedItem = await (await fetch(`${baseUrl}/api/items/${r1.id}`)).json();
    expect(refreshedItem.total_seconds).toBe(12600);
    const refreshedDesenho = refreshedItem.phases.find(
      (ph: { id: number }) => ph.id === desenhoPhase.id,
    );
    const refreshedDev = refreshedItem.phases.find(
      (ph: { id: number }) => ph.id === devPhase.id,
    );
    expect(refreshedDesenho.total_seconds).toBe(5400);
    expect(refreshedDev.total_seconds).toBe(7200);

    // 5. Verify dashboard phase aggregation (general and filtered by project)
    const p2Res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Rollout FI', client: 'Beta', color: '#10b981' }),
    });
    const p2 = await p2Res.json();

    const dash = await (await fetch(`${baseUrl}/api/dashboard`)).json();
    expect(dash.active_projects_count).toBe(2);
    expect(dash.total_seconds).toBe(12600);
    const dashDesenho = dash.by_phase.find(
      (ph: { name: string }) => ph.name === 'Desenho Técnico',
    );
    const dashDev = dash.by_phase.find(
      (ph: { name: string }) => ph.name === 'Desenvolvimento',
    );
    expect(dashDesenho.total_seconds).toBe(5400);
    expect(dashDev.total_seconds).toBe(7200);

    const dashP2 = await (await fetch(`${baseUrl}/api/dashboard?projectId=${p2.id}`)).json();
    expect(dashP2.active_projects_count).toBe(1);
    expect(dashP2.total_seconds).toBe(0);
    expect(dashP2.by_project).toHaveLength(1);
    expect(dashP2.by_project[0].id).toBe(p2.id);

    // 6. Log non-RICEFW project activities (Reunião, Pausa, Inatividade) without item_id
    const mRes = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        activity_type: 'reuniao',
        started_at: today,
        duration_seconds: 1800, // 30m
        notes: 'Daily de alinhamento SAP',
        source: 'manual',
      }),
    });
    expect(mRes.status).toBe(201);
    const mEntry = await mRes.json();
    expect(mEntry.item_id).toBeNull();
    expect(mEntry.activity_type).toBe('reuniao');

    const dashAfter = await (await fetch(`${baseUrl}/api/dashboard?projectId=${p1.id}`)).json();
    expect(dashAfter.total_seconds).toBe(14400);
    expect(dashAfter.by_project[0].non_ricefw_seconds).toBe(1800);
    const reuniaoAgg = dashAfter.by_activity.find(
      (a: { activity_type: string }) => a.activity_type === 'reuniao',
    );
    expect(reuniaoAgg.total_seconds).toBe(1800);

    // 7. Verify CSV export includes Activity, RICEFW, and Phase columns
    const csvRes = await fetch(`${baseUrl}/api/reports/export?format=csv&projectId=${p1.id}`);
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain('Atividade,Tipo RICEFW,Codigo,RICEFW,Fase');
    expect(csvText).toContain('INT-012');
    expect(csvText).toContain('Desenho Técnico');
    expect(csvText).toContain('Desenvolvimento');
    expect(csvText).toContain('Reunião');
  });

  it('compares semver versions and detects newer GitHub releases', async () => {
    expect(compareSemver('1.0.1', '1.0.0')).toBeGreaterThan(0);
    expect(compareSemver('v1.10.0', 'v1.2.0')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', 'v1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '2.0.0')).toBeLessThan(0);

    const mockFetchNewer = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.1.0',
          name: 'Horlog v1.1.0',
          body: 'Novidades da versão 1.1.0',
          html_url: 'https://github.com/betocoutinho/Horlog/releases/tag/v1.1.0',
          published_at: '2026-12-31T18:00:00Z',
          assets: [
            {
              name: 'Horlog-Setup-1.1.0-win-x64.exe',
              browser_download_url:
                'https://github.com/betocoutinho/Horlog/releases/download/v1.1.0/Horlog-Setup-1.1.0-win-x64.exe',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const newer = await checkForGitHubUpdates('1.0.0', {
      platform: 'win32',
      fetchImpl: mockFetchNewer,
    });
    expect(newer.has_update).toBe(true);
    expect(newer.latest_version).toBe('1.1.0');
    expect(newer.asset_name).toBe('Horlog-Setup-1.1.0-win-x64.exe');
    expect(newer.download_url).toContain('Horlog-Setup-1.1.0-win-x64.exe');

    const upToDate = await checkForGitHubUpdates('1.1.0', {
      platform: 'win32',
      fetchImpl: mockFetchNewer,
    });
    expect(upToDate.has_update).toBe(false);

    const offline = await checkForGitHubUpdates('1.0.0', {
      fetchImpl: (async () => {
        throw new Error('network error');
      }) as typeof fetch,
    });
    expect(offline.has_update).toBe(false);
    expect(offline.error).toBeTruthy();
  });
});
