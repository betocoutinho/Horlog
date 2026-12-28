import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  FolderKanban,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  ActiveTimerState,
  ItemStatus,
  Project,
  ProjectItem,
} from '../../shared/types';
import { formatShortDuration, getStatusMeta } from '../lib/format';

interface ProjectsViewProps {
  projects: Project[];
  items: ProjectItem[];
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
  onStartTimer: (project: Project, item: ProjectItem) => void;
  onManualEntryForItem: (project: Project, item: ProjectItem) => void;
}

export function ProjectsView({
  projects,
  items,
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
  onStartTimer,
  onManualEntryForItem,
}: ProjectsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [search, setSearch] = useState('');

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
          it.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, selectedProject, statusFilter, search]);

  // Project Detail View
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
              Novo item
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
                Progresso dos itens
              </p>
              <p className="text-lg font-bold text-emerald-400 tabular-nums">
                {selectedProject.done_items_count}/{selectedProject.items_count} concluídos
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

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1">
            {(
              [
                ['all', 'Todos'],
                ['todo', 'A fazer'],
                ['in_progress', 'Em andamento'],
                ['done', 'Concluídos'],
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
              placeholder="Buscar itens..."
              className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Items list */}
        {projectItems.length === 0 ? (
          <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 p-12 text-center space-y-3">
            <p className="text-sm text-slate-400">
              {items.filter((i) => i.project_id === selectedProject.id).length === 0
                ? 'Este projeto ainda não possui itens cadastrados.'
                : 'Nenhum item encontrado com os filtros aplicados.'}
            </p>
            <button
              type="button"
              onClick={() => onCreateItem(selectedProject)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar primeiro item
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {projectItems.map((item) => {
              const meta = getStatusMeta(item.status);
              const isTimerHere = activeTimer?.itemId === item.id;
              const loggedH = item.total_seconds / 3600;
              const estH = item.estimated_hours;
              const itemPct = estH > 0 ? Math.min(100, (loggedH / estH) * 100) : 0;
              const itemOver = estH > 0 && loggedH > estH;

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl bg-slate-900/80 border p-4 transition ${
                    isTimerHere
                      ? 'border-indigo-500/60 bg-indigo-950/20'
                      : 'border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onCycleItemStatus(item)}
                          title="Clique para alternar o status"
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
                      {item.description && (
                        <p className="text-xs text-slate-400 line-clamp-2">
                          {item.description}
                        </p>
                      )}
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

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onStartTimer(selectedProject, item)}
                          disabled={isTimerHere}
                          title={
                            isTimerHere
                              ? 'Cronômetro já está rodando neste item'
                              : 'Iniciar cronômetro'
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                            isTimerHere
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                              : 'bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30'
                          }`}
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {isTimerHere ? 'Rodando' : 'Iniciar'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onManualEntryForItem(selectedProject, item)}
                          title="Apontar horas manualmente"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditItem(selectedProject, item)}
                          title="Editar item"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteItem(item)}
                          title="Excluir item"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {estH > 0 && (
                    <div className="mt-3 h-1 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${itemPct}%`,
                          backgroundColor: itemOver ? '#f43f5e' : selectedProject.color,
                        }}
                      />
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
          <h1 className="text-2xl font-bold text-white tracking-tight">Projetos</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Gerencie seus projetos e os itens que precisam ser desenvolvidos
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
            Crie seu primeiro projeto e cadastre os itens de desenvolvimento para começar a
            apontar horas com o cronômetro ou manualmente.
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
                      {proj.done_items_count}/{proj.items_count} itens concluídos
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
                    Ver itens e apontar horas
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
