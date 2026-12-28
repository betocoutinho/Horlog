import type {
  DashboardSummary,
  ItemStatus,
  Project,
  ProjectItem,
  TimeEntry,
} from '../../shared/types';

declare global {
  interface Window {
    horlogDesktop?: {
      platform: string;
      apiBaseUrl: string;
    };
  }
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
  // Dashboard
  getDashboard(filters?: { from?: string; to?: string }): Promise<DashboardSummary> {
    const params = new URLSearchParams();
    if (filters?.from) params.set('from', filters.from);
    if (filters?.to) params.set('to', filters.to);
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

  // Items
  listItems(projectId?: number): Promise<ProjectItem[]> {
    const qs = projectId ? `?projectId=${projectId}` : '';
    return request<ProjectItem[]>(`/api/items${qs}`);
  },
  createItem(data: {
    project_id: number;
    title: string;
    description?: string;
    status?: ItemStatus;
    estimated_hours?: number;
  }): Promise<ProjectItem> {
    return request<ProjectItem>('/api/items', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updateItem(
    id: number,
    data: Partial<{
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

  // Time entries
  listEntries(filters?: {
    projectId?: number;
    itemId?: number;
    from?: string;
    to?: string;
  }): Promise<TimeEntry[]> {
    const params = new URLSearchParams();
    if (filters?.projectId) params.set('projectId', String(filters.projectId));
    if (filters?.itemId) params.set('itemId', String(filters.itemId));
    if (filters?.from) params.set('from', filters.from);
    if (filters?.to) params.set('to', filters.to);
    const qs = params.toString();
    return request<TimeEntry[]>(`/api/entries${qs ? `?${qs}` : ''}`);
  },
  createEntry(data: {
    project_id: number;
    item_id: number;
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
      item_id: number;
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
    from?: string;
    to?: string;
  }): string {
    const sp = new URLSearchParams({ format: params.format });
    if (params.projectId) sp.set('projectId', String(params.projectId));
    if (params.from) sp.set('from', params.from);
    if (params.to) sp.set('to', params.to);
    return `${getApiBase()}/api/reports/export?${sp.toString()}`;
  },
};
