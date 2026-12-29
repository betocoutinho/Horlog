import { Pause, Play, Square, Trash2 } from 'lucide-react';
import type { ActiveTimerState } from '../../shared/types';
import { formatHMS, getActivityMeta } from '../lib/format';

interface TimerBarProps {
  timer: ActiveTimerState;
  elapsedSeconds: number;
  onPause: () => void;
  onResume: () => void;
  onStopAndSave: () => void;
  onDiscard: () => void;
  onChangeNotes: (notes: string) => void;
}

export function TimerBar({
  timer,
  elapsedSeconds,
  onPause,
  onResume,
  onStopAndSave,
  onDiscard,
  onChangeNotes,
}: TimerBarProps) {
  const isRunning = timer.resumedAt !== null;
  const actMeta = getActivityMeta(timer.activityType);
  const isRicefw = timer.activityType === 'ricefw';

  return (
    <div className="border-b border-indigo-500/30 bg-indigo-950/50 backdrop-blur-md px-5 py-3 flex flex-wrap items-center gap-3 justify-between">
      <div className="flex items-center gap-3 min-w-0">
        <span className="relative flex h-3 w-3 shrink-0">
          {isRunning && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          )}
          <span
            className="relative inline-flex rounded-full h-3 w-3"
            style={{ backgroundColor: isRunning ? '#34d399' : '#f59e0b' }}
          />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-300 flex-wrap">
            <span
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: timer.projectColor }}
            />
            <span className="truncate font-medium">{timer.projectName}</span>
            <span className="text-slate-500">•</span>
            <span
              className={`px-1.5 py-0.5 rounded font-semibold text-[11px] border ${
                isRicefw
                  ? 'bg-indigo-500/20 text-indigo-200 border-indigo-500/30'
                  : actMeta.badgeClass
              }`}
            >
              {isRicefw ? timer.phaseName : actMeta.label}
            </span>
            <span className="text-slate-500">•</span>
            <span className={isRunning ? 'text-emerald-300' : 'text-amber-300'}>
              {isRunning ? 'Em execução' : 'Pausado'}
            </span>
          </div>
          <p className="text-sm font-semibold text-white truncate mt-0.5">
            {isRicefw
              ? `${timer.itemCode ? `${timer.itemCode} — ` : ''}${timer.itemTitle}`
              : `Atividade do projeto: ${actMeta.label}`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap">
        <input
          type="text"
          value={timer.notes}
          onChange={(e) => onChangeNotes(e.target.value)}
          placeholder="Observação do apontamento..."
          className="w-56 sm:w-64 rounded-lg bg-slate-900/80 border border-slate-700/80 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
        />

        <div className="px-3 py-1.5 rounded-lg bg-slate-950/90 border border-slate-800 font-mono text-base font-bold text-white tabular-nums min-w-[100px] text-center">
          {formatHMS(elapsedSeconds)}
        </div>

        {isRunning ? (
          <button
            type="button"
            onClick={onPause}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-medium transition cursor-pointer"
            title="Pausar cronômetro"
          >
            <Pause className="w-3.5 h-3.5" />
            Pausar
          </button>
        ) : (
          <button
            type="button"
            onClick={onResume}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-medium transition cursor-pointer"
            title="Retomar cronômetro"
          >
            <Play className="w-3.5 h-3.5" />
            Retomar
          </button>
        )}

        <button
          type="button"
          onClick={onStopAndSave}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer shadow-sm"
          title="Parar e registrar horas na fase"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          Salvar
        </button>

        <button
          type="button"
          onClick={onDiscard}
          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
          title="Descartar cronômetro"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
