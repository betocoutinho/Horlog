import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FolderKanban,
  Layers,
  Plus,
  Timer,
  TrendingUp,
} from 'lucide-react';
import type { DashboardSummary, Project } from '../../shared/types';
import {
  daysAgoYMD,
  formatDateBR,
  formatDecimalHours,
  formatShortDayBR,
  formatShortDuration,
  getActivityMeta,
  getRicefwMeta,
  getStatusMeta,
  todayYMD,
} from '../lib/format';

type PeriodKey = 'all' | '7d' | '30d' | 'today';

interface DashboardViewProps {
  dashboard: DashboardSummary | null;
  projects: Project[];
  selectedProjectId: number | null;
  onChangeDashboardProject: (projectId: number | null) => void;
  period: PeriodKey;
  onChangePeriod: (period: PeriodKey) => void;
  onSelectProject: (projectId: number) => void;
  onOpenNewProject: () => void;
  onOpenManualEntry: () => void;
}

export function getPeriodRange(period: PeriodKey): { from?: string; to?: string } {
  if (period === 'today') return { from: todayYMD(), to: todayYMD() };
  if (period === '7d') return { from: daysAgoYMD(6), to: todayYMD() };
  if (period === '30d') return { from: daysAgoYMD(29), to: todayYMD() };
  return {};
}

const PHASE_BAR_COLORS = ['#38bdf8', '#a78bfa', '#6366f1', '#10b981', '#f59e0b', '#ec4899'];

export function DashboardView({
  dashboard,
  projects,
  selectedProjectId,
  onChangeDashboardProject,
  period,
  onChangePeriod,
  onSelectProject,
  onOpenNewProject,
  onOpenManualEntry,
}: DashboardViewProps) {
  const [expandedProjectId, setExpandedProjectId] = useState<number | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const maxDaySeconds = useMemo(() => {
    if (!dashboard) return 1;
    return Math.max(1, ...dashboard.by_day.map((d) => d.total_seconds));
  }, [dashboard]);

  const maxPhaseSeconds = useMemo(() => {
    if (!dashboard) return 1;
    return Math.max(1, ...dashboard.by_phase.map((p) => p.total_seconds));
  }, [dashboard]);

  if (!dashboard) {
    return (
      <div className="p-8 text-slate-400 text-sm">Carregando dashboard...</div>
    );
  }

  const totalHoursLogged = dashboard.total_seconds / 3600;
  const completionPct =
    dashboard.total_items_count > 0
      ? Math.round((dashboard.done_items_count / dashboard.total_items_count) * 100)
      : 0;

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Dashboard SAP</h1>
          <p className="text-sm text-slate-400 mt-0.5 flex items-center gap-2">
            {selectedProject ? (
              <>
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: selectedProject.color }}
                />
                <span>
                  Exibindo dados do projeto{' '}
                  <strong className="text-slate-200">{selectedProject.name}</strong>
                </span>
              </>
            ) : (
              'Visão geral — todos os projetos, RICEFWs e fases'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedProjectId ?? ''}
            onChange={(e) =>
              onChangeDashboardProject(e.target.value ? Number(e.target.value) : null)
            }
            aria-label="Filtrar dashboard por projeto"
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="">Geral (Todos os projetos)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Projeto: {p.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1">
            {(
              [
                ['today', 'Hoje'],
                ['7d', '7 dias'],
                ['30d', '30 dias'],
                ['all', 'Tudo'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangePeriod(key)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  period === key
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenManualEntry}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-medium transition cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            Apontar horas
          </button>

          <button
            type="button"
            onClick={onOpenNewProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo projeto
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Horas no período</span>
            <Timer className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2 tabular-nums">
            {formatShortDuration(dashboard.total_seconds)}
          </p>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            {totalHoursLogged.toFixed(2)}h de {dashboard.total_estimated_hours.toFixed(1)}h estimadas
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Hoje</span>
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2 tabular-nums">
            {formatShortDuration(dashboard.today_seconds)}
          </p>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            Últimos 7 dias: {formatShortDuration(dashboard.week_seconds)}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Projetos ativos</span>
            <FolderKanban className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2 tabular-nums">
            {dashboard.active_projects_count}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {dashboard.in_progress_items_count} RICEFWs em andamento
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>RICEFWs concluídas</span>
            <CheckCircle2 className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2 tabular-nums">
            {dashboard.done_items_count}{' '}
            <span className="text-sm font-normal text-slate-400">
              / {dashboard.total_items_count}
            </span>
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Phase Breakdown + Daily Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">Horas por fase (RICEFW)</h2>
            </div>

            <div className="space-y-2.5">
              {dashboard.by_phase.map((ph, idx) => {
                const color = PHASE_BAR_COLORS[idx % PHASE_BAR_COLORS.length];
                const pct =
                  ph.total_seconds > 0
                    ? Math.max(4, (ph.total_seconds / maxPhaseSeconds) * 100)
                    : 0;
                return (
                  <div key={ph.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-200 font-medium truncate">{ph.name}</span>
                      <span className="tabular-nums text-slate-300 font-semibold shrink-0">
                        {formatShortDuration(ph.total_seconds)}
                        {ph.estimated_hours > 0 && (
                          <span className="text-slate-500 font-normal">
                            {' '}
                            / {ph.estimated_hours}h
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800/80 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Por tipo de atividade
            </h3>
            <div className="space-y-2">
              {dashboard.by_activity.map((act) => {
                const meta = getActivityMeta(act.activity_type);
                const pct =
                  dashboard.total_seconds > 0
                    ? Math.round((act.total_seconds / dashboard.total_seconds) * 100)
                    : 0;
                return (
                  <div key={act.activity_type} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span className="text-slate-300">{meta.label}</span>
                    </div>
                    <span className="tabular-nums text-slate-200 font-medium">
                      {formatShortDuration(act.total_seconds)}{' '}
                      <span className="text-slate-500 font-normal">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">Horas nos últimos 14 dias</h2>
            </div>
            <span className="text-xs text-slate-400">Passe o mouse nas barras</span>
          </div>

          <div className="grid grid-cols-14 gap-1.5 sm:gap-2 items-end h-36 pt-4">
            {dashboard.by_day.map((day) => {
              const pct =
                day.total_seconds > 0
                  ? Math.max(8, (day.total_seconds / maxDaySeconds) * 100)
                  : 3;
              return (
                <div
                  key={day.date}
                  className="flex flex-col items-center gap-1.5 h-full justify-end group"
                  title={`${formatDateBR(day.date)}: ${formatShortDuration(day.total_seconds)}`}
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-full max-w-[26px] rounded-t-md transition-all ${
                        day.total_seconds > 0
                          ? 'bg-indigo-500/80 group-hover:bg-indigo-400'
                          : 'bg-slate-800/70'
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 tabular-nums">
                    {formatShortDayBR(day.date)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Projects breakdown + Recent Entries */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Horas por projeto, RICEFW e fase</h2>

          {dashboard.by_project.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-400">Nenhum projeto cadastrado ainda.</p>
              <button
                type="button"
                onClick={onOpenNewProject}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Criar primeiro projeto
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard.by_project.map((proj) => {
                const loggedH = proj.total_seconds / 3600;
                const estH = proj.estimated_hours;
                const progress = estH > 0 ? Math.min(100, (loggedH / estH) * 100) : 0;
                const overBudget = estH > 0 && loggedH > estH;
                const isExpanded =
                  selectedProjectId === proj.id || expandedProjectId === proj.id;

                return (
                  <div
                    key={proj.id}
                    className="rounded-xl bg-slate-950/60 border border-slate-800/80 overflow-hidden"
                  >
                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedProjectId(isExpanded ? null : proj.id)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer flex-1"
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: proj.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white truncate">
                              {proj.name}
                            </span>
                            {proj.client && (
                              <span className="text-[11px] text-slate-500 truncate">
                                • {proj.client}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {proj.done_items_count}/{proj.items_count} RICEFWs concluídas (clique
                            para detalhar fases)
                          </p>
                        </div>
                      </button>

                      <div className="text-right shrink-0 flex items-center gap-3">
                        <div>
                          <p className="text-sm font-bold text-white tabular-nums">
                            {formatShortDuration(proj.total_seconds)}
                          </p>
                          {estH > 0 && (
                            <p
                              className={`text-[11px] tabular-nums ${
                                overBudget ? 'text-rose-400' : 'text-slate-400'
                              }`}
                            >
                              est. {estH}h
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectProject(proj.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition cursor-pointer"
                        >
                          Abrir
                        </button>
                      </div>
                    </div>

                    {estH > 0 && (
                      <div className="px-3.5 pb-2.5">
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${progress}%`,
                              backgroundColor: overBudget ? '#f43f5e' : proj.color,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {isExpanded && (proj.items.length > 0 || proj.activities.length > 0) && (
                      <div className="border-t border-slate-800/80 bg-slate-900/50 divide-y divide-slate-800/60">
                        {proj.activities.length > 0 && (
                          <div className="px-4 py-2.5 flex flex-wrap items-center gap-2 bg-slate-950/40">
                            <span className="text-[11px] text-slate-400 font-medium mr-1">
                              Outras atividades:
                            </span>
                            {proj.activities.map((act) => {
                              const actMeta = getActivityMeta(act.activity_type);
                              return (
                                <span
                                  key={act.activity_type}
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] ${actMeta.badgeClass}`}
                                >
                                  {actMeta.label}:{' '}
                                  <strong className="tabular-nums">
                                    {formatShortDuration(act.total_seconds)}
                                  </strong>
                                </span>
                              );
                            })}
                          </div>
                        )}
                        {proj.items.map((it) => {
                          const meta = getStatusMeta(it.status);
                          const ricefwMeta = getRicefwMeta(it.ricefw_type);
                          return (
                            <div key={it.id} className="px-4 py-2.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
                                  />
                                  <span
                                    className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${ricefwMeta.badgeClass}`}
                                  >
                                    {it.ricefw_type}
                                  </span>
                                  <span className="text-slate-200 font-medium truncate">
                                    {it.code ? `${it.code} — ` : ''}
                                    {it.title}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                                  <span className="text-white font-semibold">
                                    {formatShortDuration(it.total_seconds)}
                                  </span>
                                  {it.estimated_hours > 0 && (
                                    <span className="text-slate-500">
                                      / {it.estimated_hours}h
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="pl-4 grid grid-cols-2 gap-1.5">
                                {it.phases.map((ph) => (
                                  <div
                                    key={ph.id}
                                    className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-slate-950/60 text-slate-400"
                                  >
                                    <span className="truncate">{ph.name}</span>
                                    <span className="tabular-nums text-slate-200 font-medium ml-2">
                                      {formatShortDuration(ph.total_seconds)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent entries */}
        <div className="lg:col-span-2 rounded-2xl bg-slate-900/80 border border-slate-800/90 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Últimos apontamentos</h2>
          {dashboard.recent_entries.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Nenhum apontamento registrado neste período.
            </p>
          ) : (
            <div className="space-y-2.5">
              {dashboard.recent_entries.map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: entry.project_color }}
                      />
                      <span className="text-xs font-medium text-slate-300 truncate">
                        {entry.project_name}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-indigo-300 tabular-nums shrink-0">
                      {formatShortDuration(entry.duration_seconds)}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-white truncate">
                    {entry.activity_type === 'ricefw' && entry.item_title
                      ? `${entry.item_code ? `${entry.item_code} — ` : ''}${entry.item_title}`
                      : getActivityMeta(entry.activity_type).label}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="text-indigo-300/80">
                      {entry.activity_type === 'ricefw'
                        ? entry.phase_name
                        : entry.notes || 'Atividade do projeto'}
                    </span>
                    <span>
                      {formatDateBR(entry.started_at)} •{' '}
                      {formatDecimalHours(entry.duration_seconds)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
