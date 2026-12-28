export type ItemStatus = 'todo' | 'in_progress' | 'done';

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

export interface ProjectItem {
  id: number;
  project_id: number;
  title: string;
  description: string;
  status: ItemStatus;
  estimated_hours: number;
  created_at: string;
  updated_at: string;
  total_seconds: number;
  project_name?: string;
  project_color?: string;
}

export interface TimeEntry {
  id: number;
  project_id: number;
  item_id: number;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  notes: string;
  source: 'timer' | 'manual';
  created_at: string;
  project_name: string;
  project_color: string;
  item_title: string;
}

export interface ProjectSummary {
  id: number;
  name: string;
  color: string;
  client: string;
  total_seconds: number;
  estimated_hours: number;
  items_count: number;
  done_items_count: number;
  items: {
    id: number;
    title: string;
    status: ItemStatus;
    estimated_hours: number;
    total_seconds: number;
  }[];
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
  by_day: DailySummary[];
  recent_entries: TimeEntry[];
}

export interface ActiveTimerState {
  projectId: number;
  projectName: string;
  projectColor: string;
  itemId: number;
  itemTitle: string;
  startedAt: string; // ISO string when first started
  accumulatedSeconds: number;
  resumedAt: number | null; // epoch ms if currently running, null if paused
  notes: string;
}
