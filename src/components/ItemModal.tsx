import { useState } from 'react';
import { X } from 'lucide-react';
import {
  DEFAULT_SAP_PHASES,
  type ItemStatus,
  type ProjectItem,
  type RicefwType,
} from '../../shared/types';
import { RICEFW_TYPES } from '../lib/format';

interface ItemModalProps {
  projectName: string;
  item?: ProjectItem | null;
  onClose: () => void;
  onSave: (data: {
    code: string;
    ricefw_type: RicefwType;
    title: string;
    description: string;
    status: ItemStatus;
    estimated_hours: number;
    phases?: { name: string; estimated_hours: number }[];
  }) => Promise<void>;
}

export function ItemModal({ projectName, item, onClose, onSave }: ItemModalProps) {
  const [code, setCode] = useState(item?.code ?? '');
  const [ricefwType, setRicefwType] = useState<RicefwType>(item?.ricefw_type ?? 'E');
  const [title, setTitle] = useState(item?.title ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [status, setStatus] = useState<ItemStatus>(item?.status ?? 'todo');
  const [phaseEstimates, setPhaseEstimates] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const ph of DEFAULT_SAP_PHASES) {
      initial[ph] = '0';
    }
    return initial;
  });
  const [estimatedHours, setEstimatedHours] = useState(
    item ? String(item.estimated_hours) : '0',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const sumPhaseEstimates = DEFAULT_SAP_PHASES.reduce((sum, name) => {
    const val = Number((phaseEstimates[name] ?? '0').replace(',', '.'));
    return sum + (Number.isNaN(val) || val < 0 ? 0 : val);
  }, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Informe o título da RICEFW.');
      return;
    }

    const parsedTotal = item
      ? Number(estimatedHours.replace(',', '.'))
      : sumPhaseEstimates;
    if (Number.isNaN(parsedTotal) || parsedTotal < 0) {
      setError('Horas estimadas deve ser um número válido (>= 0).');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        code: code.trim().toUpperCase(),
        ricefw_type: ricefwType,
        title: title.trim(),
        description: description.trim(),
        status,
        estimated_hours: parsedTotal,
        phases: item
          ? undefined
          : DEFAULT_SAP_PHASES.map((name) => {
              const v = Number((phaseEstimates[name] ?? '0').replace(',', '.'));
              return { name, estimated_hours: Number.isNaN(v) || v < 0 ? 0 : v };
            }),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar RICEFW.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-white">
              {item ? 'Editar RICEFW' : 'Nova RICEFW'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">Projeto: {projectName}</p>
          </div>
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

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Tipo RICEFW *
              </label>
              <select
                value={ricefwType}
                onChange={(e) => setRicefwType(e.target.value as RicefwType)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {RICEFW_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Código (opcional)
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ex.: INT-012"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white uppercase placeholder:normal-case placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Título da RICEFW *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Integração NF-e com SEFAZ, Relatório ZFI_BALANCETE..."
              autoFocus
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className={item ? 'grid grid-cols-2 gap-3' : ''}>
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

            {item && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Horas estimadas (total)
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
            )}
          </div>

          {!item && (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Horas estimadas por fase (opcional)
                </span>
                <span className="text-xs font-semibold text-indigo-300 tabular-nums">
                  Total: {sumPhaseEstimates.toFixed(1)}h
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {DEFAULT_SAP_PHASES.map((phaseName) => (
                  <div key={phaseName}>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      {phaseName}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={phaseEstimates[phaseName]}
                      onChange={(e) =>
                        setPhaseEstimates((prev) => ({
                          ...prev,
                          [phaseName]: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white tabular-nums focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Descrição / Detalhes técnicos (opcional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Módulo SAP (FI, MM, SD...), especificação funcional, observações..."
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
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
            >
              {saving ? 'Salvando...' : item ? 'Salvar alterações' : 'Criar RICEFW'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
