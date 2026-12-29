import { useState } from 'react';
import { X } from 'lucide-react';
import type { ItemPhase, ItemStatus } from '../../shared/types';

interface PhaseModalProps {
  itemTitle: string;
  phase?: ItemPhase | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    status: ItemStatus;
    estimated_hours: number;
  }) => Promise<void>;
}

export function PhaseModal({ itemTitle, phase, onClose, onSave }: PhaseModalProps) {
  const [name, setName] = useState(phase?.name ?? '');
  const [status, setStatus] = useState<ItemStatus>(phase?.status ?? 'todo');
  const [estimatedHours, setEstimatedHours] = useState(
    phase ? String(phase.estimated_hours) : '0',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome da fase.');
      return;
    }
    const parsed = Number(estimatedHours.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < 0) {
      setError('Horas estimadas deve ser um número válido (>= 0).');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        status,
        estimated_hours: parsed,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar fase.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              {phase ? 'Editar Fase' : 'Nova Fase'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-xs">
              RICEFW: {itemTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Nome da fase *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Teste Integrado, Code Review, Go-Live..."
              autoFocus
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ItemStatus)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="todo">A fazer</option>
                <option value="in_progress">Em andamento</option>
                <option value="done">Concluído</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Horas estimadas
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </div>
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
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
            >
              {saving ? 'Salvando...' : phase ? 'Salvar fase' : 'Adicionar fase'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
