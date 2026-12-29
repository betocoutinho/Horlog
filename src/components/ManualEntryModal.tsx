import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  ActivityType,
  Project,
  ProjectItem,
  TimeEntry,
} from '../../shared/types';
import { ACTIVITY_META, todayYMD } from '../lib/format';

interface ManualEntryModalProps {
  projects: Project[];
  allItems: ProjectItem[];
  defaultProjectId?: number;
  defaultItemId?: number;
  defaultPhaseId?: number;
  defaultActivityType?: ActivityType;
  entry?: TimeEntry | null;
  onClose: () => void;
  onSave: (data: {
    project_id: number;
    item_id: number | null;
    phase_id: number | null;
    activity_type: ActivityType;
    started_at: string;
    duration_seconds: number;
    notes: string;
  }) => Promise<void>;
}

const ACTIVITY_OPTIONS: ActivityType[] = [
  'ricefw',
  'reuniao',
  'pausa',
  'inatividade',
  'outra',
];

export function ManualEntryModal({
  projects,
  allItems,
  defaultProjectId,
  defaultItemId,
  defaultPhaseId,
  defaultActivityType,
  entry,
  onClose,
  onSave,
}: ManualEntryModalProps) {
  const initialProjectId =
    entry?.project_id ?? defaultProjectId ?? projects[0]?.id ?? 0;

  const [projectId, setProjectId] = useState<number>(initialProjectId);
  const [activityType, setActivityType] = useState<ActivityType>(
    entry?.activity_type ?? defaultActivityType ?? 'ricefw',
  );

  const projectItems = allItems.filter((i) => i.project_id === projectId);

  const [itemId, setItemId] = useState<number>(
    entry?.item_id ?? defaultItemId ?? projectItems[0]?.id ?? 0,
  );

  const selectedItem = projectItems.find((i) => i.id === itemId) ?? null;
  const itemPhases = selectedItem?.phases ?? [];

  const [phaseId, setPhaseId] = useState<number>(
    entry?.phase_id ?? defaultPhaseId ?? itemPhases[0]?.id ?? 0,
  );

  const [date, setDate] = useState(
    entry ? entry.started_at.slice(0, 10) : todayYMD(),
  );
  const [hours, setHours] = useState(
    entry ? String(Math.floor(entry.duration_seconds / 3600)) : '1',
  );
  const [minutes, setMinutes] = useState(
    entry ? String(Math.floor((entry.duration_seconds % 3600) / 60)) : '0',
  );
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const valid = projectItems.some((i) => i.id === itemId);
    if (!valid) {
      setItemId(projectItems[0]?.id ?? 0);
    }
  }, [projectId, allItems]);

  useEffect(() => {
    const validPhase = itemPhases.some((ph) => ph.id === phaseId);
    if (!validPhase) {
      setPhaseId(itemPhases[0]?.id ?? 0);
    }
  }, [itemId, allItems]);

  const isRicefw = activityType === 'ricefw';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId) {
      setError('Selecione um projeto.');
      return;
    }
    if (isRicefw && !itemId) {
      setError(
        'Este projeto ainda não possui RICEFWs. Cadastre uma RICEFW ou selecione outra atividade (Reunião, Pausa, Inatividade).',
      );
      return;
    }
    if (isRicefw && !phaseId && itemPhases.length > 0) {
      setError('Selecione a fase da RICEFW.');
      return;
    }
    const h = Math.max(0, Number(hours) || 0);
    const m = Math.max(0, Number(minutes) || 0);
    const totalSeconds = Math.round(h * 3600 + m * 60);
    if (totalSeconds <= 0) {
      setError('Informe uma duração maior que zero.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        project_id: projectId,
        item_id: isRicefw ? itemId : null,
        phase_id: isRicefw ? phaseId || null : null,
        activity_type: activityType,
        started_at: `${date}T12:00:00.000Z`,
        duration_seconds: totalSeconds,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar apontamento.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <h2 className="text-base font-semibold text-white">
            {entry ? 'Editar Apontamento' : 'Apontamento Manual de Horas'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Projeto *</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(Number(e.target.value))}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Tipo de atividade *
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITY_OPTIONS.map((opt) => {
                const meta = ACTIVITY_META[opt];
                const active = activityType === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setActivityType(opt)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isRicefw && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  RICEFW *
                </label>
                {projectItems.length === 0 ? (
                  <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                    Nenhuma RICEFW cadastrada neste projeto. Cadastre uma RICEFW ou escolha
                    outra atividade acima (Reunião, Pausa, Inatividade).
                  </p>
                ) : (
                  <select
                    value={itemId}
                    onChange={(e) => setItemId(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  >
                    {projectItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        [{it.ricefw_type}] {it.code ? `${it.code} — ` : ''}
                        {it.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {itemPhases.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Fase *
                  </label>
                  <select
                    value={phaseId}
                    onChange={(e) => setPhaseId(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  >
                    {itemPhases.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Data *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Horas</label>
              <input
                type="number"
                min="0"
                max="240"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Minutos</label>
              <input
                type="number"
                min="0"
                max="59"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Observações (opcional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isRicefw
                  ? 'Atividade executada nesta fase...'
                  : 'Ex.: Daily com funcional, alinhamento de escopo, aguardando acesso SAP...'
              }
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || (isRicefw && projectItems.length === 0)}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
            >
              {saving ? 'Salvando...' : entry ? 'Salvar alterações' : 'Registrar horas'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
