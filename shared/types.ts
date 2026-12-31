export type ItemStatus = 'todo' | 'in_progress' | 'done';

export type RicefwType = 'R' | 'I' | 'C' | 'E' | 'F' | 'W';

export type ActivityType = 'ricefw' | 'reuniao' | 'pausa' | 'inatividade' | 'outra';

export const NON_RICEFW_ACTIVITIES: ActivityType[] = [
  'reuniao',
  'pausa',
  'inatividade',
  'outra',
];

export const DEFAULT_SAP_PHASES = [
  'Critério de Entrada',
  'Desenho Técnico',
  'Desenvolvimento',
  'Teste Unitário',
] as const;

export interface Project {
  id: number;
  name: string;
  description: string;
  client: string;
  color: string;
  archived: number;
  created_at: string;
  updated_at: string;
  total_seconds: number;
  estimated_hours: number;
  items_count: number;
  done_items_count: number;
}

export interface ItemPhase {
  id: number;
  item_id: number;
  name: string;
  sort_order: number;
  status: ItemStatus;
  estimated_hours: number;
  total_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectItem {
  id: number;
  project_id: number;
  code: string;
  ricefw_type: RicefwType;
  title: string;
  description: string;
  status: ItemStatus;
  estimated_hours: number;
  created_at: string;
  updated_at: string;
  total_seconds: number;
  project_name?: string;
  project_color?: string;
  phases: ItemPhase[];
}

export interface TimeEntry {
  id: number;
  project_id: number;
  item_id: number | null;
  phase_id: number | null;
  activity_type: ActivityType;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  notes: string;
  source: 'timer' | 'manual';
  created_at: string;
  project_name: string;
  project_color: string;
  item_title: string | null;
  item_code: string;
  item_ricefw_type: RicefwType | null;
  phase_name: string;
}

export interface ProjectSummary {
  id: number;
  name: string;
  color: string;
  client: string;
  total_seconds: number;
  non_ricefw_seconds: number;
  estimated_hours: number;
  items_count: number;
  done_items_count: number;
  items: {
    id: number;
    code: string;
    ricefw_type: RicefwType;
    title: string;
    status: ItemStatus;
    estimated_hours: number;
    total_seconds: number;
    phases: {
      id: number;
      name: string;
      status: ItemStatus;
      estimated_hours: number;
      total_seconds: number;
    }[];
  }[];
  activities: {
    activity_type: ActivityType;
    total_seconds: number;
  }[];
}

export interface PhaseAggregate {
  name: string;
  total_seconds: number;
  estimated_hours: number;
}

export interface ActivityAggregate {
  activity_type: ActivityType;
  total_seconds: number;
}

export interface DailySummary {
  date: string; // YYYY-MM-DD
  total_seconds: number;
}

export interface DashboardSummary {
  total_seconds: number;
  today_seconds: number;
  week_seconds: number;
  active_projects_count: number;
  total_items_count: number;
  todo_items_count: number;
  in_progress_items_count: number;
  done_items_count: number;
  total_estimated_hours: number;
  by_project: ProjectSummary[];
  by_phase: PhaseAggregate[];
  by_activity: ActivityAggregate[];
  by_day: DailySummary[];
  recent_entries: TimeEntry[];
}

export interface ActiveTimerState {
  projectId: number;
  projectName: string;
  projectColor: string;
  activityType: ActivityType;
  itemId: number | null;
  itemCode: string;
  itemRicefwType: RicefwType | null;
  itemTitle: string;
  phaseId: number | null;
  phaseName: string;
  startedAt: string; // ISO string when first started
  accumulatedSeconds: number;
  resumedAt: number | null; // epoch ms if currently running, null if paused
  notes: string;
}

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string | null;
  has_update: boolean;
  release_url: string;
  download_url: string | null;
  asset_name: string | null;
  release_name: string;
  release_notes: string;
  published_at: string | null;
  checked_at: string;
  error?: string;
}
