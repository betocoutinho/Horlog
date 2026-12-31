import type {
  ActivityType,
  DashboardSummary,
  ItemPhase,
  ItemStatus,
  Project,
  ProjectItem,
  RicefwType,
  TimeEntry,
  UpdateCheckResult,
} from '../../shared/types';

declare global {
  interface Window {
    horlogDesktop?: {
      platform: string;
      apiBaseUrl: string;
      openExternal?: (url: string) => Promise<void>;
    };
  }
}

export function openExternalUrl(url: string): void {
  if (typeof window !== 'undefined' && window.horlogDesktop?.openExternal) {
    void window.horlogDesktop.openExternal(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function getApiBase(): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return window.horlogDesktop?.apiBaseUrl ?? 'http://127.0.0.1:3456';
  }
  return '';
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `Erro HTTP ${res.status}` }));
    throw new Error(err.error ?? `Erro HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Updates
  checkUpdates(): Promise<UpdateCheckResult> {
    return request<UpdateCheckResult>('/api/updates/check');
  },

  // Dashboard
  getDashboard(filters?: {
    from?: string;
    to?: string;
    projectId?: number;
  }): Promise<DashboardSummary> {
    const params = new URLSearchParams();
    if (filters?.from) params.set('from', filters.from);
    if (filters?.to) params.set('to', filters.to);
    if (filters?.projectId) params.set('projectId', String(filters.projectId));
    const qs = params.toString();
    return request<DashboardSummary>(`/api/dashboard${qs ? `?${qs}` : ''}`);
  },

  // Projects
  listProjects(includeArchived = false): Promise<Project[]> {
    return request<Project[]>(`/api/projects?includeArchived=${includeArchived}`);
  },
  createProject(data: {
    name: string;
    description?: string;
    client?: string;
    color?: string;
  }): Promise<Project> {
    return request<Project>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updateProject(
    id: number,
    data: Partial<{
      name: string;
      description: string;
      client: string;
      color: string;
      archived: boolean;
    }>,
  ): Promise<Project> {
    return request<Project>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  deleteProject(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' });
  },

  // Items (RICEFW)
  listItems(projectId?: number): Promise<ProjectItem[]> {
    const qs = projectId ? `?projectId=${projectId}` : '';
    return request<ProjectItem[]>(`/api/items${qs}`);
  },
  createItem(data: {
    project_id: number;
    code?: string;
    ricefw_type?: RicefwType;
    title: string;
    description?: string;
    status?: ItemStatus;
    estimated_hours?: number;
    phases?: { name: string; estimated_hours?: number }[];
  }): Promise<ProjectItem> {
    return request<ProjectItem>('/api/items', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updateItem(
    id: number,
    data: Partial<{
      code: string;
      ricefw_type: RicefwType;
      title: string;
      description: string;
      status: ItemStatus;
      estimated_hours: number;
    }>,
  ): Promise<ProjectItem> {
    return request<ProjectItem>(`/api/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  deleteItem(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/items/${id}`, { method: 'DELETE' });
  },

  // Phases
  createPhase(data: {
    item_id: number;
    name: string;
    status?: ItemStatus;
    estimated_hours?: number;
  }): Promise<ItemPhase> {
    return request<ItemPhase>('/api/phases', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updatePhase(
    id: number,
    data: Partial<{
      name: string;
      status: ItemStatus;
      estimated_hours: number;
      sort_order: number;
    }>,
  ): Promise<ItemPhase> {
    return request<ItemPhase>(`/api/phases/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  deletePhase(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/phases/${id}`, { method: 'DELETE' });
  },

  // Time entries
  listEntries(filters?: {
    projectId?: number;
    itemId?: number;
    phaseId?: number;
    phaseName?: string;
    activityType?: ActivityType;
    from?: string;
    to?: string;
  }): Promise<TimeEntry[]> {
    const params = new URLSearchParams();
    if (filters?.projectId) params.set('projectId', String(filters.projectId));
    if (filters?.itemId) params.set('itemId', String(filters.itemId));
    if (filters?.phaseId) params.set('phaseId', String(filters.phaseId));
    if (filters?.phaseName) params.set('phaseName', filters.phaseName);
    if (filters?.activityType) params.set('activityType', filters.activityType);
    if (filters?.from) params.set('from', filters.from);
    if (filters?.to) params.set('to', filters.to);
    const qs = params.toString();
    return request<TimeEntry[]>(`/api/entries${qs ? `?${qs}` : ''}`);
  },
  createEntry(data: {
    project_id: number;
    item_id?: number | null;
    phase_id?: number | null;
    activity_type?: ActivityType;
    started_at: string;
    ended_at?: string | null;
    duration_seconds: number;
    notes?: string;
    source?: 'timer' | 'manual';
  }): Promise<TimeEntry> {
    return request<TimeEntry>('/api/entries', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updateEntry(
    id: number,
    data: Partial<{
      project_id: number;
      item_id: number | null;
      phase_id: number | null;
      activity_type: ActivityType;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
      notes: string;
    }>,
  ): Promise<TimeEntry> {
    return request<TimeEntry>(`/api/entries/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  deleteEntry(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/entries/${id}`, { method: 'DELETE' });
  },

  getExportUrl(params: {
    format: 'csv' | 'json';
    projectId?: number;
    phaseName?: string;
    activityType?: ActivityType;
    from?: string;
    to?: string;
  }): string {
    const sp = new URLSearchParams({ format: params.format });
    if (params.projectId) sp.set('projectId', String(params.projectId));
    if (params.phaseName) sp.set('phaseName', params.phaseName);
    if (params.activityType) sp.set('activityType', params.activityType);
    if (params.from) sp.set('from', params.from);
    if (params.to) sp.set('to', params.to);
    return `${getApiBase()}/api/reports/export?${sp.toString()}`;
  },
};
