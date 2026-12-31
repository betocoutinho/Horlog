import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  FileBarChart,
  FolderKanban,
  LayoutDashboard,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type {
  ActiveTimerState,
  ActivityType,
  DashboardSummary,
  ItemPhase,
  ItemStatus,
  Project,
  ProjectItem,
  RicefwType,
  TimeEntry,
  UpdateCheckResult,
} from '../shared/types';
import { api } from './lib/api';
import { getActivityMeta, getStatusMeta } from './lib/format';
import { TimerBar } from './components/TimerBar';
import { UpdateBanner } from './components/UpdateBanner';
import { ProjectModal } from './components/ProjectModal';
import { ItemModal } from './components/ItemModal';
import { PhaseModal } from './components/PhaseModal';
import { ManualEntryModal } from './components/ManualEntryModal';
import { DashboardView, getPeriodRange } from './views/DashboardView';
import { ProjectsView } from './views/ProjectsView';
import { EntriesView } from './views/EntriesView';
import { ReportsView } from './views/ReportsView';

type Tab = 'dashboard' | 'projects' | 'entries' | 'reports';
type PeriodKey = 'all' | '7d' | '30d' | 'today';

const TIMER_STORAGE_KEY = 'horlog_active_timer_v3';

function loadSavedTimer(): ActiveTimerState | null {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveTimerState;
    if (!parsed.activityType) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [dashboardProjectId, setDashboardProjectId] = useState<number | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [items, setItems] = useState<ProjectItem[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'ok' | 'err' } | null>(null);

  // GitHub updates
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  // Modals
  const [projectModal, setProjectModal] = useState<{ open: boolean; project?: Project | null }>({
    open: false,
  });
  const [itemModal, setItemModal] = useState<{
    open: boolean;
    project?: Project;
    item?: ProjectItem | null;
  }>({ open: false });
  const [phaseModal, setPhaseModal] = useState<{
    open: boolean;
    item?: ProjectItem;
    phase?: ItemPhase | null;
  }>({ open: false });
  const [entryModal, setEntryModal] = useState<{
    open: boolean;
    defaultProjectId?: number;
    defaultItemId?: number;
    defaultPhaseId?: number;
    defaultActivityType?: ActivityType;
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
    async (
      currentPeriod: PeriodKey = period,
      currentDashProjectId: number | null = dashboardProjectId,
    ) => {
      try {
        const range = getPeriodRange(currentPeriod);
        const [projList, itemList, entryList, dash] = await Promise.all([
          api.listProjects(),
          api.listItems(),
          api.listEntries(),
          api.getDashboard({
            ...range,
            projectId: currentDashProjectId ?? undefined,
          }),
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
    [period, dashboardProjectId, showToast],
  );

  useEffect(() => {
    refreshAll(period, dashboardProjectId);
  }, [period, dashboardProjectId, refreshAll]);

  const handleCheckUpdates = useCallback(
    async (silent = false) => {
      setCheckingUpdates(true);
      try {
        const result = await api.checkUpdates();
        setUpdateInfo(result);
        if (result.has_update) {
          setUpdateDismissed(false);
          if (!silent) {
            showToast(`Nova versão disponível: v${result.latest_version}!`);
          }
        } else if (!silent) {
          if (result.error) {
            showToast(result.error, 'err');
          } else {
            showToast(`Você já está na versão mais recente (v${result.current_version}).`);
          }
        }
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : 'Erro ao verificar atualizações',
            'err',
          );
        }
      } finally {
        setCheckingUpdates(false);
      }
    },
    [showToast],
  );

  // Silent update check on startup
  useEffect(() => {
    void handleCheckUpdates(true);
  }, [handleCheckUpdates]);

  // Timer handlers
  async function handleStartTimer(project: Project, item: ProjectItem, phase: ItemPhase) {
    if (activeTimer) {
      const currentLabel =
        activeTimer.activityType === 'ricefw'
          ? `${activeTimer.itemTitle} (${activeTimer.phaseName})`
          : `${activeTimer.projectName} — ${getActivityMeta(activeTimer.activityType).label}`;
      const confirmSwitch = window.confirm(
        `Já existe um cronômetro ativo em "${currentLabel}". Deseja salvar o tempo atual e iniciar em "${item.title} (${phase.name})"?`,
      );
      if (!confirmSwitch) return;
      await handleStopAndSaveTimer();
    }

    // Automatically move phase and RICEFW from "todo" to "in_progress"
    let changed = false;
    if (phase.status === 'todo') {
      await api.updatePhase(phase.id, { status: 'in_progress' });
      changed = true;
    }
    if (item.status === 'todo') {
      await api.updateItem(item.id, { status: 'in_progress' });
      changed = true;
    }
    if (changed) await refreshAll();

    const now = Date.now();
    setNowMs(now);
    setActiveTimer({
      projectId: project.id,
      projectName: project.name,
      projectColor: project.color,
      activityType: 'ricefw',
      itemId: item.id,
      itemCode: item.code,
      itemRicefwType: item.ricefw_type,
      itemTitle: item.title,
      phaseId: phase.id,
      phaseName: phase.name,
      startedAt: new Date(now).toISOString(),
      accumulatedSeconds: 0,
      resumedAt: now,
      notes: '',
    });
    showToast(`Cronômetro iniciado em ${phase.name} (${item.title})`);
  }

  async function handleStartActivityTimer(project: Project, activityType: ActivityType) {
    const label = getActivityMeta(activityType).label;
    if (activeTimer) {
      const currentLabel =
        activeTimer.activityType === 'ricefw'
          ? `${activeTimer.itemTitle} (${activeTimer.phaseName})`
          : `${activeTimer.projectName} — ${getActivityMeta(activeTimer.activityType).label}`;
      const confirmSwitch = window.confirm(
        `Já existe um cronômetro ativo em "${currentLabel}". Deseja salvar o tempo atual e iniciar "${label}"?`,
      );
      if (!confirmSwitch) return;
      await handleStopAndSaveTimer();
    }

    const now = Date.now();
    setNowMs(now);
    setActiveTimer({
      projectId: project.id,
      projectName: project.name,
      projectColor: project.color,
      activityType,
      itemId: null,
      itemCode: '',
      itemRicefwType: null,
      itemTitle: '',
      phaseId: null,
      phaseName: '',
      startedAt: new Date(now).toISOString(),
      accumulatedSeconds: 0,
      resumedAt: now,
      notes: '',
    });
    showToast(`Cronômetro iniciado: ${label} (${project.name})`);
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
        phase_id: activeTimer.phaseId,
        activity_type: activeTimer.activityType,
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
        `Excluir o projeto "${project.name}"? Todas as RICEFWs, fases e apontamentos deste projeto também serão removidos.`,
      )
    ) {
      return;
    }
    await api.deleteProject(project.id);
    if (selectedProjectId === project.id) setSelectedProjectId(null);
    if (dashboardProjectId === project.id) setDashboardProjectId(null);
    await refreshAll();
    showToast('Projeto excluído');
  }

  async function handleSaveItem(data: {
    code: string;
    ricefw_type: RicefwType;
    title: string;
    description: string;
    status: ItemStatus;
    estimated_hours: number;
    phases?: { name: string; estimated_hours: number }[];
  }) {
    if (itemModal.item) {
      await api.updateItem(itemModal.item.id, data);
      showToast('RICEFW atualizada!');
    } else if (itemModal.project) {
      await api.createItem({ project_id: itemModal.project.id, ...data });
      showToast('RICEFW criada com as fases SAP!');
    }
    await refreshAll();
  }

  async function handleDeleteItem(item: ProjectItem) {
    if (
      !window.confirm(
        `Excluir a RICEFW "${item.title}" e todos os seus apontamentos de horas?`,
      )
    ) {
      return;
    }
    await api.deleteItem(item.id);
    await refreshAll();
    showToast('RICEFW excluída');
  }

  async function handleCycleItemStatus(item: ProjectItem) {
    const next = getStatusMeta(item.status).next;
    await api.updateItem(item.id, { status: next });
    await refreshAll();
  }

  async function handleSavePhase(data: {
    name: string;
    status: ItemStatus;
    estimated_hours: number;
  }) {
    if (phaseModal.phase) {
      await api.updatePhase(phaseModal.phase.id, data);
      showToast('Fase atualizada!');
    } else if (phaseModal.item) {
      await api.createPhase({ item_id: phaseModal.item.id, ...data });
      showToast('Fase adicionada!');
    }
    await refreshAll();
  }

  async function handleDeletePhase(phase: ItemPhase) {
    if (!window.confirm(`Remover a fase "${phase.name}"?`)) return;
    await api.deletePhase(phase.id);
    await refreshAll();
    showToast('Fase removida');
  }

  async function handleCyclePhaseStatus(phase: ItemPhase) {
    const next = getStatusMeta(phase.status).next;
    await api.updatePhase(phase.id, { status: next });
    await refreshAll();
  }

  async function handleSaveManualEntry(data: {
    project_id: number;
    item_id: number | null;
    phase_id: number | null;
    activity_type: ActivityType;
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
            <span className="text-[11px] text-slate-500">SAP RICEFW Tracker</span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          {(
            [
              ['dashboard', 'Dashboard', LayoutDashboard],
              ['projects', 'Projetos SAP', FolderKanban],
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

        {/* Footer quick actions */}
        <div className="p-3 border-t border-slate-800/70 space-y-2">
          <button
            type="button"
            onClick={() => setEntryModal({ open: true })}
            disabled={projects.length === 0}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-xs font-medium text-slate-200 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Apontamento manual
          </button>

          <div className="flex items-center justify-between px-1 pt-0.5 text-[11px] text-slate-500">
            <span className="tabular-nums">
              v{updateInfo?.current_version ?? '1.0.0'}
            </span>
            <button
              type="button"
              onClick={() => void handleCheckUpdates(false)}
              disabled={checkingUpdates}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-indigo-300 disabled:opacity-50 transition cursor-pointer"
              title="Verificar novas versões no GitHub"
            >
              <RefreshCw
                className={`w-3 h-3 ${checkingUpdates ? 'animate-spin' : ''}`}
              />
              {checkingUpdates ? 'Verificando...' : 'Atualizações'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {updateInfo && !updateDismissed && (
          <UpdateBanner
            update={updateInfo}
            onDismiss={() => setUpdateDismissed(true)}
          />
        )}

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
                  projects={projects}
                  selectedProjectId={dashboardProjectId}
                  onChangeDashboardProject={setDashboardProjectId}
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
                  entries={entries}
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
                  onCreatePhase={(item) => setPhaseModal({ open: true, item, phase: null })}
                  onEditPhase={(item, phase) => setPhaseModal({ open: true, item, phase })}
                  onDeletePhase={handleDeletePhase}
                  onCyclePhaseStatus={handleCyclePhaseStatus}
                  onStartTimer={handleStartTimer}
                  onStartActivityTimer={handleStartActivityTimer}
                  onManualEntryForPhase={(project, item, phase) =>
                    setEntryModal({
                      open: true,
                      defaultProjectId: project.id,
                      defaultItemId: item.id,
                      defaultPhaseId: phase.id,
                      defaultActivityType: 'ricefw',
                    })
                  }
                  onManualEntryForActivity={(project, activityType) =>
                    setEntryModal({
                      open: true,
                      defaultProjectId: project.id,
                      defaultActivityType: activityType,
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

      {phaseModal.open && phaseModal.item && (
        <PhaseModal
          itemTitle={phaseModal.item.title}
          phase={phaseModal.phase}
          onClose={() => setPhaseModal({ open: false })}
          onSave={handleSavePhase}
        />
      )}

      {entryModal.open && (
        <ManualEntryModal
          projects={projects}
          allItems={items}
          defaultProjectId={entryModal.defaultProjectId}
          defaultItemId={entryModal.defaultItemId}
          defaultPhaseId={entryModal.defaultPhaseId}
          defaultActivityType={entryModal.defaultActivityType}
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
