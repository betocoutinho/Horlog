import { useMemo, useState } from 'react';
import { Download, FileJson, FileSpreadsheet } from 'lucide-react';
import type { Project, TimeEntry } from '../../shared/types';
import { api } from '../lib/api';
import { formatDecimalHours, formatShortDuration } from '../lib/format';

interface ReportsViewProps {
  projects: Project[];
  entries: TimeEntry[];
}

export function ReportsView({ projects, entries }: ReportsViewProps) {
  const [projectId, setProjectId] = useState<string>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (projectId && e.project_id !== Number(projectId)) return false;
      const day = e.started_at.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
  }, [entries, projectId, from, to]);

  const grouped = useMemo(() => {
    const map = new Map<
      number,
      {
        project_id: number;
        project_name: string;
        project_color: string;
        total_seconds: number;
        items: Map<number, { item_id: number; item_title: string; total_seconds: number; count: number }>;
      }
    >();

    for (const e of filtered) {
      let proj = map.get(e.project_id);
      if (!proj) {
        proj = {
          project_id: e.project_id,
          project_name: e.project_name,
          project_color: e.project_color,
          total_seconds: 0,
          items: new Map(),
        };
        map.set(e.project_id, proj);
      }
      proj.total_seconds += e.duration_seconds;

      const existingItem = proj.items.get(e.item_id) ?? {
        item_id: e.item_id,
        item_title: e.item_title,
        total_seconds: 0,
        count: 0,
      };
      existingItem.total_seconds += e.duration_seconds;
      existingItem.count += 1;
      proj.items.set(e.item_id, existingItem);
    }

    return Array.from(map.values()).sort((a, b) => b.total_seconds - a.total_seconds);
  }, [filtered]);

  const grandTotal = useMemo(
    () => filtered.reduce((sum, e) => sum + e.duration_seconds, 0),
    [filtered],
  );

  function handleExport(format: 'csv' | 'json') {
    const url = api.getExportUrl({
      format,
      projectId: projectId ? Number(projectId) : undefined,
      from: from || undefined,
      to: to || undefined,
    });
    const link = document.createElement('a');
    link.href = url;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Relatórios</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Consolidado por projeto e item com exportação em CSV e JSON
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('json')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition cursor-pointer"
          >
            <FileJson className="w-4 h-4" />
            Exportar JSON
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Projeto</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">Todos os projetos</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Data inicial</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Data final</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="text-right tabular-nums">
          <p className="text-[11px] text-slate-400">
            {filtered.length} apontamentos no filtro
          </p>
          <p className="text-lg font-bold text-white">
            {formatShortDuration(grandTotal)}{' '}
            <span className="text-xs font-normal text-slate-400">
              ({formatDecimalHours(grandTotal)})
            </span>
          </p>
        </div>
      </div>

      {/* Grouped summary */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 p-12 text-center space-y-2">
          <Download className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-400">
            Nenhum dado disponível para os filtros selecionados.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <div
              key={group.project_id}
              className="rounded-2xl bg-slate-900/80 border border-slate-800/90 overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: group.project_color }}
                  />
                  <h2 className="text-sm font-semibold text-white">{group.project_name}</h2>
                </div>
                <span className="text-sm font-bold text-indigo-300 tabular-nums">
                  {formatShortDuration(group.total_seconds)} (
                  {formatDecimalHours(group.total_seconds)})
                </span>
              </div>

              <div className="divide-y divide-slate-800/70">
                {Array.from(group.items.values())
                  .sort((a, b) => b.total_seconds - a.total_seconds)
                  .map((it) => (
                    <div
                      key={it.item_id}
                      className="px-5 py-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="text-slate-200 font-medium">{it.item_title}</span>
                        <span className="text-slate-500 ml-2">
                          ({it.count} {it.count === 1 ? 'apontamento' : 'apontamentos'})
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-slate-200 tabular-nums">
                        {formatShortDuration(it.total_seconds)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
