import type { ActivityType, ItemStatus, RicefwType } from '../../shared/types';

export const ACTIVITY_META: Record<
  ActivityType,
  { label: string; color: string; badgeClass: string }
> = {
  ricefw: {
    label: 'RICEFW',
    color: '#6366f1',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
  reuniao: {
    label: 'Reunião',
    color: '#0ea5e9',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  pausa: {
    label: 'Pausa',
    color: '#f59e0b',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  inatividade: {
    label: 'Inatividade',
    color: '#f43f5e',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  outra: {
    label: 'Outra atividade',
    color: '#94a3b8',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
  },
};

export function getActivityMeta(type: ActivityType) {
  return ACTIVITY_META[type] ?? ACTIVITY_META.outra;
}

export const PROJECT_COLORS = [
  '#6366f1', // Indigo
  '#0ea5e9', // Sky
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ef4444', // Red
  '#ec4899', // Pink
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#f97316', // Orange
  '#64748b', // Slate
];

export const RICEFW_TYPES: {
  value: RicefwType;
  label: string;
  shortLabel: string;
  badgeClass: string;
}[] = [
  {
    value: 'R',
    label: 'R — Report',
    shortLabel: 'Report',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  {
    value: 'I',
    label: 'I — Interface',
    shortLabel: 'Interface',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
  {
    value: 'C',
    label: 'C — Conversion',
    shortLabel: 'Conversion',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  {
    value: 'E',
    label: 'E — Enhancement',
    shortLabel: 'Enhancement',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
  {
    value: 'F',
    label: 'F — Form',
    shortLabel: 'Form',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  {
    value: 'W',
    label: 'W — Workflow',
    shortLabel: 'Workflow',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
  },
];

export function getRicefwMeta(type: RicefwType) {
  return RICEFW_TYPES.find((r) => r.value === type) ?? RICEFW_TYPES[3];
}

export function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatShortDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h === 0 && m === 0 && safe > 0) return `${safe}s`;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatDecimalHours(totalSeconds: number): string {
  return `${(totalSeconds / 3600).toFixed(1)}h`;
}

export function formatDateBR(isoOrYmd: string): string {
  if (!isoOrYmd) return '-';
  const ymd = isoOrYmd.slice(0, 10);
  const [y, m, d] = ymd.split('-');
  if (!y || !m || !d) return isoOrYmd;
  return `${d}/${m}/${y}`;
}

export function formatShortDayBR(ymd: string): string {
  const [, m, d] = ymd.split('-');
  if (!m || !d) return ymd;
  return `${d}/${m}`;
}

export function getStatusMeta(status: ItemStatus): {
  label: string;
  badgeClass: string;
  dotClass: string;
  next: ItemStatus;
} {
  switch (status) {
    case 'todo':
      return {
        label: 'A fazer',
        badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
        dotClass: 'bg-slate-400',
        next: 'in_progress',
      };
    case 'in_progress':
      return {
        label: 'Em andamento',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        dotClass: 'bg-amber-400',
        next: 'done',
      };
    case 'done':
      return {
        label: 'Concluído',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        dotClass: 'bg-emerald-400',
        next: 'todo',
      };
  }
}

export function todayYMD(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysAgoYMD(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
