import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  FileBarChart,
  FolderKanban,
  LayoutDashboard,
  Plus,
} from 'lucide-react';
import type {
  ActiveTimerState,
  DashboardSummary,
  ItemStatus,
  Project,
  ProjectItem,
  TimeEntry,
} from '../shared/types';
import { api } from './lib/api';
import { getStatusMeta } from './lib/format';
import { TimerBar } from './components/TimerBar';
import { ProjectModal } from './components/ProjectModal';
import { ItemModal } from './components/ItemModal';
import { ManualEntryModal } from './components/ManualEntryModal';
import { DashboardView, getPeriodRange } from './views/DashboardView';
import { ProjectsView } from './views/ProjectsView';
import { EntriesView } from './views/EntriesView';
import { ReportsView } from './views/ReportsView';

type Tab = 'dashboard' | 'projects' | 'entries' | 'reports';
type PeriodKey = 'all' | '7d' | '30d' | 'today';

const TIMER_STORAGE_KEY = 'horlog_active_timer_v1';

function loadSavedTimer(): ActiveTimerState | null {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveTimerState;
  } catch {
    return null;
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [items, setItems] = useState<ProjectItem[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'ok' | 'err' } | null>(null);

  // Modals
  const [projectModal, setProjectModal] = useState<{ open: boolean; project?: Project | null }>({
    open: false,
  });
  const [itemModal, setItemModal] = useState<{
    open: boolean;
    project?: Project;
    item?: ProjectItem | null;
  }>({ open: false });
  const [entryModal, setEntryModal] = useState<{
    open: boolean;
    defaultProjectId?: number;
    defaultItemId?: number;
    entry?: TimeEntry | null;
  }>({ open: false });

  // Active timer
  const [activeTimer, setActiveTimer] = useState<ActiveTimerState | null>(() => loadSavedTimer());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const showToast = useCallback((message: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist timer in localStorage
  useEffect(() => {
    if (activeTimer) {
      localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(activeTimer));
    } else {
      localStorage.removeItem(TIMER_STORAGE_KEY);
    }
  }, [activeTimer]);

  // Tick every second when timer is running
  useEffect(() => {
    if (!activeTimer || activeTimer.resumedAt === null) return;
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeTimer]);

  const elapsedSeconds = activeTimer
    ? activeTimer.accumulatedSeconds +
      (activeTimer.resumedAt !== null
        ? Math.max(0, Math.floor((nowMs - activeTimer.resumedAt) / 1000))
        : 0)
    : 0;

  const refreshAll = useCallback(
    async (currentPeriod: PeriodKey = period) => {
      try {
        const range = getPeriodRange(currentPeriod);
        const [projList, itemList, entryList, dash] = await Promise.all([
          api.listProjects(),
          api.listItems(),
          api.listEntries(),
          api.getDashboard(range),
        ]);
        setProjects(projList);
        setItems(itemList);
        setEntries(entryList);
        setDashboard(dash);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Erro ao conectar com a API local',
          'err',
        );
      } finally {
        setLoading(false);
      }
    },
    [period, showToast],
  );

  useEffect(() => {
    refreshAll(period);
  }, [period, refreshAll]);

  // Timer handlers
  async function handleStartTimer(project: Project, item: ProjectItem) {
    if (activeTimer) {
      const confirmSwitch = window.confirm(
        `Já existe um cronômetro ativo em "${activeTimer.itemTitle}". Deseja salvar o tempo atual e iniciar em "${item.title}"?`,
      );
      if (!confirmSwitch) return;
      await handleStopAndSaveTimer();
    }

    // Automatically move item from "todo" to "in_progress" when starting timer
    if (item.status === 'todo') {
      await api.updateItem(item.id, { status: 'in_progress' });
      await refreshAll();
    }

    const now = Date.now();
    setNowMs(now);
    setActiveTimer({
      projectId: project.id,
      projectName: project.name,
      projectColor: project.color,
      itemId: item.id,
      itemTitle: item.title,
      startedAt: new Date(now).toISOString(),
      accumulatedSeconds: 0,
      resumedAt: now,
      notes: '',
    });
    showToast(`Cronômetro iniciado em "${item.title}"`);
  }

  function handlePauseTimer() {
    if (!activeTimer || activeTimer.resumedAt === null) return;
    const extra = Math.max(0, Math.floor((Date.now() - activeTimer.resumedAt) / 1000));
    setActiveTimer({
      ...activeTimer,
      accumulatedSeconds: activeTimer.accumulatedSeconds + extra,
      resumedAt: null,
    });
  }

  function handleResumeTimer() {
    if (!activeTimer || activeTimer.resumedAt !== null) return;
    const now = Date.now();
    setNowMs(now);
    setActiveTimer({
      ...activeTimer,
      resumedAt: now,
    });
  }

  async function handleStopAndSaveTimer() {
    if (!activeTimer) return;
    const extra =
      activeTimer.resumedAt !== null
        ? Math.max(0, Math.floor((Date.now() - activeTimer.resumedAt) / 1000))
        : 0;
    const total = Math.max(1, activeTimer.accumulatedSeconds + extra);

    try {
      await api.createEntry({
        project_id: activeTimer.projectId,
        item_id: activeTimer.itemId,
        started_at: activeTimer.startedAt,
        ended_at: new Date().toISOString(),
        duration_seconds: total,
        notes: activeTimer.notes,
        source: 'timer',
      });
      setActiveTimer(null);
      await refreshAll();
      showToast('Apontamento salvo com sucesso!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar apontamento', 'err');
    }
  }

  function handleDiscardTimer() {
    if (!activeTimer) return;
    if (!window.confirm('Descartar o tempo atual do cronômetro sem salvar?')) return;
    setActiveTimer(null);
    showToast('Cronômetro descartado');
  }

  // CRUD handlers
  async function handleSaveProject(data: {
    name: string;
    client: string;
    description: string;
    color: string;
  }) {
    if (projectModal.project) {
      await api.updateProject(projectModal.project.id, data);
      showToast('Projeto atualizado!');
    } else {
      const created = await api.createProject(data);
      setSelectedProjectId(created.id);
      setTab('projects');
      showToast('Projeto criado!');
    }
    await refreshAll();
  }

  async function handleDeleteProject(project: Project) {
    if (
      !window.confirm(
        `Excluir o projeto "${project.name}"? Todos os itens e apontamentos deste projeto também serão removidos.`,
      )
    ) {
      return;
    }
    await api.deleteProject(project.id);
    if (selectedProjectId === project.id) setSelectedProjectId(null);
    await refreshAll();
    showToast('Projeto excluído');
  }

  async function handleSaveItem(data: {
    title: string;
    description: string;
    status: ItemStatus;
    estimated_hours: number;
  }) {
    if (itemModal.item) {
      await api.updateItem(itemModal.item.id, data);
      showToast('Item atualizado!');
    } else if (itemModal.project) {
      await api.createItem({ project_id: itemModal.project.id, ...data });
      showToast('Item adicionado!');
    }
    await refreshAll();
  }

  async function handleDeleteItem(item: ProjectItem) {
    if (
      !window.confirm(
        `Excluir o item "${item.title}" e todos os seus apontamentos de horas?`,
      )
    ) {
      return;
    }
    await api.deleteItem(item.id);
    await refreshAll();
    showToast('Item excluído');
  }

  async function handleCycleItemStatus(item: ProjectItem) {
    const next = getStatusMeta(item.status).next;
    await api.updateItem(item.id, { status: next });
    await refreshAll();
  }

  async function handleSaveManualEntry(data: {
    project_id: number;
    item_id: number;
    started_at: string;
    duration_seconds: number;
    notes: string;
  }) {
    if (entryModal.entry) {
      await api.updateEntry(entryModal.entry.id, data);
      showToast('Apontamento atualizado!');
    } else {
      await api.createEntry({ ...data, source: 'manual' });
      showToast('Horas registradas com sucesso!');
    }
    await refreshAll();
  }

  async function handleDeleteEntry(entry: TimeEntry) {
    if (!window.confirm('Excluir este apontamento de horas?')) return;
    await api.deleteEntry(entry.id);
    await refreshAll();
    showToast('Apontamento excluído');
  }

  const isMacDesktop =
    typeof window !== 'undefined' && window.horlogDesktop?.platform === 'darwin';

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-slate-800/90 bg-slate-950 flex flex-col">
        {/* Top macOS traffic-light spacer + brand */}
        <div
          className={`drag-region px-5 pb-4 flex items-center gap-2.5 border-b border-slate-800/70 ${
            isMacDesktop ? 'pt-10' : 'pt-5'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/20">
            <Clock className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="text-base font-bold text-white tracking-tight block leading-none">
              Horlog
            </span>
            <span className="text-[11px] text-slate-500">Apontamento de Horas</span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          {(
            [
              ['dashboard', 'Dashboard', LayoutDashboard],
              ['projects', 'Projetos', FolderKanban],
              ['entries', 'Apontamentos', BarChart3],
              ['reports', 'Relatórios', FileBarChart],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  if (key === 'projects') setSelectedProjectId(null);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/25'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Quick Projects List */}
        <div className="mt-2 px-3 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
              Meus Projetos
            </span>
            <button
              type="button"
              onClick={() => setProjectModal({ open: true, project: null })}
              title="Novo projeto"
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {projects.length === 0 ? (
            <p className="px-2 text-xs text-slate-600">Nenhum projeto ainda</p>
          ) : (
            <div className="space-y-0.5">
              {projects.map((p) => {
                const isSelected = tab === 'projects' && selectedProjectId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedProjectId(p.id);
                      setTab('projects');
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800 text-white font-medium'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate">{p.name}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {p.items_count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer quick action */}
        <div className="p-3 border-t border-slate-800/70">
          <button
            type="button"
            onClick={() => setEntryModal({ open: true })}
            disabled={projects.length === 0}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-xs font-medium text-slate-200 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Apontamento manual
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {activeTimer && (
          <TimerBar
            timer={activeTimer}
            elapsedSeconds={elapsedSeconds}
            onPause={handlePauseTimer}
            onResume={handleResumeTimer}
            onStopAndSave={handleStopAndSaveTimer}
            onDiscard={handleDiscardTimer}
            onChangeNotes={(notes) =>
              setActiveTimer((prev) => (prev ? { ...prev, notes } : null))
            }
          />
        )}

        <main className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              Carregando Horlog...
            </div>
          ) : (
            <>
              {tab === 'dashboard' && (
                <DashboardView
                  dashboard={dashboard}
                  period={period}
                  onChangePeriod={setPeriod}
                  onSelectProject={(id) => {
                    setSelectedProjectId(id);
                    setTab('projects');
                  }}
                  onOpenNewProject={() => setProjectModal({ open: true, project: null })}
                  onOpenManualEntry={() => setEntryModal({ open: true })}
                />
              )}

              {tab === 'projects' && (
                <ProjectsView
                  projects={projects}
                  items={items}
                  selectedProjectId={selectedProjectId}
                  activeTimer={activeTimer}
                  onSelectProject={setSelectedProjectId}
                  onCreateProject={() => setProjectModal({ open: true, project: null })}
                  onEditProject={(project) => setProjectModal({ open: true, project })}
                  onDeleteProject={handleDeleteProject}
                  onCreateItem={(project) => setItemModal({ open: true, project, item: null })}
                  onEditItem={(project, item) => setItemModal({ open: true, project, item })}
                  onDeleteItem={handleDeleteItem}
                  onCycleItemStatus={handleCycleItemStatus}
                  onStartTimer={handleStartTimer}
                  onManualEntryForItem={(project, item) =>
                    setEntryModal({
                      open: true,
                      defaultProjectId: project.id,
                      defaultItemId: item.id,
                    })
                  }
                />
              )}

              {tab === 'entries' && (
                <EntriesView
                  projects={projects}
                  entries={entries}
                  onOpenNewEntry={() => setEntryModal({ open: true })}
                  onEditEntry={(entry) => setEntryModal({ open: true, entry })}
                  onDeleteEntry={handleDeleteEntry}
                />
              )}

              {tab === 'reports' && <ReportsView projects={projects} entries={entries} />}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {projectModal.open && (
        <ProjectModal
          project={projectModal.project}
          onClose={() => setProjectModal({ open: false })}
          onSave={handleSaveProject}
        />
      )}

      {itemModal.open && itemModal.project && (
        <ItemModal
          projectName={itemModal.project.name}
          item={itemModal.item}
          onClose={() => setItemModal({ open: false })}
          onSave={handleSaveItem}
        />
      )}

      {entryModal.open && (
        <ManualEntryModal
          projects={projects}
          allItems={items}
          defaultProjectId={entryModal.defaultProjectId}
          defaultItemId={entryModal.defaultItemId}
          entry={entryModal.entry}
          onClose={() => setEntryModal({ open: false })}
          onSave={handleSaveManualEntry}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-xl border ${
            toast.type === 'err'
              ? 'bg-rose-950/95 border-rose-500/40 text-rose-200'
              : 'bg-slate-900/95 border-indigo-500/40 text-slate-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
