import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type http from 'node:http';
import { HorlogDatabase } from './db.js';
import { createApiServer } from './app.js';

let db: HorlogDatabase;
let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  db = await HorlogDatabase.open(null); // in-memory SQLite for fast tests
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

describe('Horlog API + SQLite', () => {
  it('creates multiple projects, items, time entries, dashboard summary, and exports CSV/JSON', async () => {
    // 1. Create two projects
    const p1Res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Portal Web', client: 'Acme', color: '#6366f1' }),
    });
    expect(p1Res.status).toBe(201);
    const p1 = await p1Res.json();

    const p2Res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'App Mobile', client: 'Interno', color: '#10b981' }),
    });
    expect(p2Res.status).toBe(201);
    const p2 = await p2Res.json();

    // 2. Create multiple items under project 1
    const i1Res = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        title: 'Autenticação OAuth',
        status: 'in_progress',
        estimated_hours: 8,
      }),
    });
    expect(i1Res.status).toBe(201);
    const i1 = await i1Res.json();

    const i2Res = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        title: 'Tela de Checkout',
        status: 'done',
        estimated_hours: 12,
      }),
    });
    expect(i2Res.status).toBe(201);
    const i2 = await i2Res.json();

    // 3. Log manual and timer entries
    const today = new Date().toISOString();
    const e1Res = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        item_id: i1.id,
        started_at: today,
        duration_seconds: 5400, // 1h30m
        notes: 'Integração com provider OAuth',
        source: 'timer',
      }),
    });
    expect(e1Res.status).toBe(201);

    const e2Res = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: p1.id,
        item_id: i2.id,
        started_at: today,
        duration_seconds: 3600, // 1h
        notes: 'Finalização de layout',
        source: 'manual',
      }),
    });
    expect(e2Res.status).toBe(201);

    // 4. Verify dashboard totals
    const dashRes = await fetch(`${baseUrl}/api/dashboard`);
    expect(dashRes.status).toBe(200);
    const dash = await dashRes.json();
    expect(dash.active_projects_count).toBe(2);
    expect(dash.total_items_count).toBe(2);
    expect(dash.done_items_count).toBe(1);
    expect(dash.total_seconds).toBe(9000);
    expect(dash.total_estimated_hours).toBe(20);

    // 5. Verify CSV & JSON export
    const csvRes = await fetch(`${baseUrl}/api/reports/export?format=csv&projectId=${p1.id}`);
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain('Portal Web');
    expect(csvText).toContain('Autenticação OAuth');
    expect(csvText).toContain('01:30:00');

    const jsonRes = await fetch(`${baseUrl}/api/reports/export?format=json`);
    expect(jsonRes.status).toBe(200);
    const jsonPayload = await jsonRes.json();
    expect(jsonPayload.total_entries).toBe(2);
    expect(jsonPayload.total_hours).toBe(2.5);

    // Verify p2 is clean
    const p2ListRes = await fetch(`${baseUrl}/api/items?projectId=${p2.id}`);
    expect((await p2ListRes.json()).length).toBe(0);
  });
});
