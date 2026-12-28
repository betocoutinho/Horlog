import { useMemo, useState } from 'react';
import { Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Project, TimeEntry } from '../../shared/types';
import {
  formatDateBR,
  formatDecimalHours,
  formatHMS,
  formatShortDuration,
} from '../lib/format';

interface EntriesViewProps {
  projects: Project[];
  entries: TimeEntry[];
  onOpenNewEntry: () => void;
  onEditEntry: (entry: TimeEntry) => void;
  onDeleteEntry: (entry: TimeEntry) => void;
}

export function EntriesView({
  projects,
  entries,
  onOpenNewEntry,
  onEditEntry,
  onDeleteEntry,
}: EntriesViewProps) {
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

  const totalSeconds = useMemo(
    () => filtered.reduce((sum, e) => sum + e.duration_seconds, 0),
    [filtered],
  );

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Apontamentos</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Histórico completo de horas registradas via cronômetro ou lançamento manual
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewEntry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo apontamento manual
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-4 flex flex-wrap items-end gap-3 justify-between">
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
            <label className="block text-[11px] text-slate-400 mb-1">De</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Até</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          {(projectId || from || to) && (
            <button
              type="button"
              onClick={() => {
                setProjectId('');
                setFrom('');
                setTo('');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition cursor-pointer"
            >
              Limpar filtros
            </button>
          )}
        </div>

        <div className="text-right tabular-nums">
          <p className="text-[11px] text-slate-400">{filtered.length} registros</p>
          <p className="text-base font-bold text-indigo-300">
            Total: {formatShortDuration(totalSeconds)} ({formatDecimalHours(totalSeconds)})
          </p>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 p-12 text-center space-y-3">
          <Clock className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-400">Nenhum apontamento encontrado.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4 font-medium">Data</th>
                  <th className="py-3 px-4 font-medium">Projeto / Item</th>
                  <th className="py-3 px-4 font-medium">Observações</th>
                  <th className="py-3 px-4 font-medium">Origem</th>
                  <th className="py-3 px-4 font-medium text-right">Duração</th>
                  <th className="py-3 px-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-800/30 transition">
                    <td className="py-3 px-4 text-slate-300 tabular-nums whitespace-nowrap">
                      {formatDateBR(entry.started_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: entry.project_color }}
                        />
                        <span className="text-slate-400">{entry.project_name}</span>
                      </div>
                      <p className="text-slate-100 font-medium mt-0.5">{entry.item_title}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-400 max-w-xs truncate">
                      {entry.notes || <span className="text-slate-600">—</span>}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] border ${
                          entry.source === 'timer'
                            ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {entry.source === 'timer' ? 'Cronômetro' : 'Manual'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap">
                      {formatHMS(entry.duration_seconds)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditEntry(entry)}
                          title="Editar apontamento"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry)}
                          title="Excluir apontamento"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
