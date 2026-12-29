import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderKanban,
  Layers,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  NON_RICEFW_ACTIVITIES,
  type ActiveTimerState,
  type ActivityType,
  type ItemPhase,
  type ItemStatus,
  type Project,
  type ProjectItem,
  type TimeEntry,
} from '../../shared/types';
import {
  formatShortDuration,
  getActivityMeta,
  getRicefwMeta,
  getStatusMeta,
} from '../lib/format';

interface ProjectsViewProps {
  projects: Project[];
  items: ProjectItem[];
  entries: TimeEntry[];
  selectedProjectId: number | null;
  activeTimer: ActiveTimerState | null;
  onSelectProject: (id: number | null) => void;
  onCreateProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onCreateItem: (project: Project) => void;
  onEditItem: (project: Project, item: ProjectItem) => void;
  onDeleteItem: (item: ProjectItem) => void;
  onCycleItemStatus: (item: ProjectItem) => void;
  onCreatePhase: (item: ProjectItem) => void;
  onEditPhase: (item: ProjectItem, phase: ItemPhase) => void;
  onDeletePhase: (phase: ItemPhase) => void;
  onCyclePhaseStatus: (phase: ItemPhase) => void;
  onStartTimer: (project: Project, item: ProjectItem, phase: ItemPhase) => void;
  onStartActivityTimer: (project: Project, activityType: ActivityType) => void;
  onManualEntryForPhase: (
    project: Project,
    item: ProjectItem,
    phase: ItemPhase,
  ) => void;
  onManualEntryForActivity: (project: Project, activityType: ActivityType) => void;
}

export function ProjectsView({
  projects,
  items,
  entries,
  selectedProjectId,
  activeTimer,
  onSelectProject,
  onCreateProject,
  onEditProject,
  onDeleteProject,
  onCreateItem,
  onEditItem,
  onDeleteItem,
  onCycleItemStatus,
  onCreatePhase,
  onEditPhase,
  onDeletePhase,
  onCyclePhaseStatus,
  onStartTimer,
  onStartActivityTimer,
  onManualEntryForPhase,
  onManualEntryForActivity,
}: ProjectsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [search, setSearch] = useState('');
  const [collapsedItems, setCollapsedItems] = useState<Record<number, boolean>>({});

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const projectItems = useMemo(() => {
    if (!selectedProject) return [];
    return items.filter((it) => {
      if (it.project_id !== selectedProject.id) return false;
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          it.title.toLowerCase().includes(q) ||
          it.code.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, selectedProject, statusFilter, search]);

  const activityTotalsForProject = useMemo(() => {
    const map = new Map<ActivityType, number>();
    if (!selectedProject) return map;
    for (const e of entries) {
      if (e.project_id === selectedProject.id && e.activity_type !== 'ricefw') {
        map.set(e.activity_type, (map.get(e.activity_type) ?? 0) + e.duration_seconds);
      }
    }
    return map;
  }, [entries, selectedProject]);

  function toggleCollapse(itemId: number) {
    setCollapsedItems((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }

  // Project Detail View (RICEFWs + Phases)
  if (selectedProject) {
    const loggedHours = selectedProject.total_seconds / 3600;
    const estHours = selectedProject.estimated_hours;
    const pct = estHours > 0 ? Math.min(100, (loggedHours / estHours) * 100) : 0;
    const overBudget = estHours > 0 && loggedHours > estHours;

    return (
      <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onSelectProject(null)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Todos os projetos
            </button>
            <div className="flex items-center gap-3">
              <span
                className="w-3.5 h-3.5 rounded-full shrink-0"
                style={{ backgroundColor: selectedProject.color }}
              />
              <h1 className="text-2xl font-bold text-white tracking-tight">
                {selectedProject.name}
              </h1>
              {selectedProject.client && (
                <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-xs">
                  {selectedProject.client}
                </span>
              )}
            </div>
            {selectedProject.description && (
              <p className="text-sm text-slate-400 max-w-2xl">
                {selectedProject.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEditProject(selectedProject)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar projeto
            </button>
            <button
              type="button"
              onClick={() => onCreateItem(selectedProject)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova RICEFW
            </button>
          </div>
        </div>

        {/* Project summary bar */}
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6 flex-wrap">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                Total apontado
              </p>
              <p className="text-lg font-bold text-white tabular-nums">
                {formatShortDuration(selectedProject.total_seconds)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                Estimado
              </p>
              <p className="text-lg font-bold text-slate-200 tabular-nums">
                {estHours.toFixed(1)}h
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                Progresso das RICEFWs
              </p>
              <p className="text-lg font-bold text-emerald-400 tabular-nums">
                {selectedProject.done_items_count}/{selectedProject.items_count} concluídas
              </p>
            </div>
          </div>

          {estHours > 0 && (
            <div className="w-full sm:w-56 space-y-1">
              <div className="flex justify-between text-[11px] tabular-nums">
                <span className="text-slate-400">Consumo de horas</span>
                <span className={overBudget ? 'text-rose-400 font-semibold' : 'text-slate-300'}>
                  {Math.round((loggedHours / estHours) * 100)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: overBudget ? '#f43f5e' : selectedProject.color,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Non-RICEFW Project Activities Strip */}
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Outras atividades do projeto (fora de RICEFW)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Registre reuniões, pausas, inatividade ou outras atividades diretamente neste projeto
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {NON_RICEFW_ACTIVITIES.map((act) => {
              const meta = getActivityMeta(act);
              const seconds = activityTotalsForProject.get(act) ?? 0;
              const isTimerHere =
                activeTimer?.projectId === selectedProject.id &&
                activeTimer?.activityType === act;

              return (
                <div
                  key={act}
                  className={`rounded-xl bg-slate-950/70 border p-3 flex items-center justify-between gap-2 transition ${
                    isTimerHere ? 'border-indigo-500/60 bg-indigo-950/30' : 'border-slate-800/80'
                  }`}
                >
                  <div className="min-w-0">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-medium ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <p className="text-sm font-bold text-white mt-1.5 tabular-nums">
                      {formatShortDuration(seconds)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartActivityTimer(selectedProject, act)}
                      disabled={isTimerHere}
                      title={
                        isTimerHere
                          ? 'Cronômetro ativo nesta atividade'
                          : `Iniciar cronômetro em ${meta.label}`
                      }
                      className={`p-1.5 rounded-lg transition cursor-pointer ${
                        isTimerHere
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                          : 'bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onManualEntryForActivity(selectedProject, act)}
                      title={`Apontar horas manualmente em ${meta.label}`}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1">
            {(
              [
                ['all', 'Todas'],
                ['todo', 'A fazer'],
                ['in_progress', 'Em andamento'],
                ['done', 'Concluídas'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  statusFilter === key
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar RICEFW ou código..."
              className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* RICEFW list */}
        {projectItems.length === 0 ? (
          <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 p-12 text-center space-y-3">
            <p className="text-sm text-slate-400">
              {items.filter((i) => i.project_id === selectedProject.id).length === 0
                ? 'Este projeto ainda não possui RICEFWs cadastradas.'
                : 'Nenhuma RICEFW encontrada com os filtros aplicados.'}
            </p>
            <button
              type="button"
              onClick={() => onCreateItem(selectedProject)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar primeira RICEFW
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {projectItems.map((item) => {
              const meta = getStatusMeta(item.status);
              const ricefwMeta = getRicefwMeta(item.ricefw_type);
              const isCollapsed = Boolean(collapsedItems[item.id]);
              const isTimerInItem = activeTimer?.itemId === item.id;
              const loggedH = item.total_seconds / 3600;
              const estH = item.estimated_hours;
              const itemPct = estH > 0 ? Math.min(100, (loggedH / estH) * 100) : 0;
              const itemOver = estH > 0 && loggedH > estH;
              const donePhasesCount = item.phases.filter((p) => p.status === 'done').length;

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl bg-slate-900/80 border overflow-hidden transition ${
                    isTimerInItem
                      ? 'border-indigo-500/60'
                      : 'border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  {/* RICEFW Header */}
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(item.id)}
                        className="mt-0.5 p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
                        title={isCollapsed ? 'Expandir fases' : 'Recolher fases'}
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            title={ricefwMeta.label}
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-bold tracking-wide ${ricefwMeta.badgeClass}`}
                          >
                            {item.ricefw_type}
                          </span>

                          {item.code && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 font-mono text-[11px] font-semibold">
                              {item.code}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => onCycleItemStatus(item)}
                            title="Clique para alternar o status da RICEFW"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium transition cursor-pointer hover:brightness-110 ${meta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </button>

                          <h3
                            className={`text-sm font-semibold ${
                              item.status === 'done'
                                ? 'text-slate-400 line-through'
                                : 'text-white'
                            }`}
                          >
                            {item.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Layers className="w-3 h-3 text-slate-500" />
                            {donePhasesCount}/{item.phases.length} fases concluídas
                          </span>
                          {item.description && (
                            <span className="truncate max-w-xl text-slate-500">
                              • {item.description}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right tabular-nums">
                        <p className="text-sm font-bold text-white">
                          {formatShortDuration(item.total_seconds)}
                        </p>
                        {estH > 0 && (
                          <p
                            className={`text-[11px] ${
                              itemOver ? 'text-rose-400' : 'text-slate-400'
                            }`}
                          >
                            est. {estH}h
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onCreatePhase(item)}
                          title="Adicionar fase customizada"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Fase
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditItem(selectedProject, item)}
                          title="Editar RICEFW"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item)}
                          title="Excluir RICEFW"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {estH > 0 && (
                    <div className="px-4 pb-3">
                      <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${itemPct}%`,
                            backgroundColor: itemOver ? '#f43f5e' : selectedProject.color,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Phases List */}
                  {!isCollapsed && (
                    <div className="border-t border-slate-800/80 bg-slate-950/50 divide-y divide-slate-800/60">
                      {item.phases.map((phase) => {
                        const phMeta = getStatusMeta(phase.status);
                        const isTimerHere = activeTimer?.phaseId === phase.id;
                        const phLoggedH = phase.total_seconds / 3600;
                        const phEstH = phase.estimated_hours;
                        const phOver = phEstH > 0 && phLoggedH > phEstH;

                        return (
                          <div
                            key={phase.id}
                            className={`px-5 py-2.5 pl-11 flex flex-wrap items-center justify-between gap-3 transition ${
                              isTimerHere ? 'bg-indigo-950/40' : 'hover:bg-slate-900/50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => onCyclePhaseStatus(phase)}
                                title="Clique para alternar o status da fase"
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-medium transition cursor-pointer hover:brightness-110 shrink-0 ${phMeta.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${phMeta.dotClass}`}
                                />
                                {phMeta.label}
                              </button>
                              <span
                                className={`text-xs font-medium truncate ${
                                  phase.status === 'done'
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-200'
                                }`}
                              >
                                {phase.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-right tabular-nums text-xs">
                                <span className="font-semibold text-white">
                                  {formatShortDuration(phase.total_seconds)}
                                </span>
                                {phEstH > 0 && (
                                  <span
                                    className={`ml-1 text-[11px] ${
                                      phOver ? 'text-rose-400' : 'text-slate-500'
                                    }`}
                                  >
                                    / {phEstH}h
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onStartTimer(selectedProject, item, phase)}
                                  disabled={isTimerHere}
                                  title={
                                    isTimerHere
                                      ? 'Cronômetro ativo nesta fase'
                                      : `Iniciar cronômetro em ${phase.name}`
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                                    isTimerHere
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                                      : 'bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30'
                                  }`}
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  {isTimerHere ? 'Rodando' : 'Iniciar'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    onManualEntryForPhase(selectedProject, item, phase)
                                  }
                                  title={`Apontar horas manualmente em ${phase.name}`}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
                                >
                                  <Clock className="w-3 h-3" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onEditPhase(item, phase)}
                                  title="Editar fase"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>

                                {item.phases.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => onDeletePhase(phase)}
                                    title="Remover fase"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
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
    );
  }

  // Projects List View
  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Projetos SAP</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Gerencie seus projetos, RICEFWs e as horas gastas em cada fase
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateProject}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo projeto
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 p-14 text-center space-y-3">
          <FolderKanban className="w-10 h-10 text-slate-600 mx-auto" />
          <h2 className="text-base font-semibold text-white">Nenhum projeto cadastrado</h2>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Crie seu primeiro projeto SAP e cadastre as RICEFWs com suas fases (Critério de
            Entrada, Desenho Técnico, Desenvolvimento e Teste Unitário).
          </p>
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Criar projeto
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((proj) => {
            const loggedH = proj.total_seconds / 3600;
            const estH = proj.estimated_hours;
            const pct = estH > 0 ? Math.min(100, (loggedH / estH) * 100) : 0;
            const over = estH > 0 && loggedH > estH;

            return (
              <div
                key={proj.id}
                className="group rounded-2xl bg-slate-900/80 border border-slate-800/90 hover:border-slate-700 p-5 flex flex-col justify-between gap-4 transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: proj.color }}
                      />
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-white group-hover:text-indigo-300 transition truncate">
                          {proj.name}
                        </h3>
                        {proj.client && (
                          <p className="text-xs text-slate-500 truncate">{proj.client}</p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition">
                      <button
                        type="button"
                        onClick={() => onEditProject(proj)}
                        title="Editar projeto"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj)}
                        title="Excluir projeto"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {proj.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">{proj.description}</p>
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      {proj.done_items_count}/{proj.items_count} RICEFWs concluídas
                    </span>
                    <span className="font-bold text-white tabular-nums">
                      {formatShortDuration(proj.total_seconds)}
                      {estH > 0 && (
                        <span className="font-normal text-slate-500"> / {estH}h</span>
                      )}
                    </span>
                  </div>

                  {estH > 0 && (
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: over ? '#f43f5e' : proj.color,
                        }}
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectProject(proj.id)}
                    className="w-full py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-medium transition cursor-pointer"
                  >
                    Abrir RICEFWs e fases
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
