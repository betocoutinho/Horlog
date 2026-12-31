import { useState } from 'react';
import { Download, ExternalLink, Sparkles, X } from 'lucide-react';
import type { UpdateCheckResult } from '../../shared/types';
import { openExternalUrl } from '../lib/api';
import { formatDateBR } from '../lib/format';

interface UpdateBannerProps {
  update: UpdateCheckResult;
  onDismiss: () => void;
}

export function UpdateBanner({ update, onDismiss }: UpdateBannerProps) {
  const [showNotes, setShowNotes] = useState(false);

  if (!update.has_update || !update.latest_version) return null;

  const downloadTarget = update.download_url ?? update.release_url;

  return (
    <>
      <div className="border-b border-emerald-500/30 bg-emerald-950/40 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <p className="text-xs text-emerald-100">
            Nova versão disponível:{' '}
            <strong className="text-white font-semibold">v{update.latest_version}</strong>{' '}
            <span className="text-emerald-300/70">
              (você está na v{update.current_version})
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {update.release_notes && (
            <button
              type="button"
              onClick={() => setShowNotes(true)}
              className="px-2.5 py-1 rounded-lg bg-slate-900/70 hover:bg-slate-800 border border-emerald-500/30 text-emerald-200 text-xs font-medium transition cursor-pointer"
            >
              Ver novidades
            </button>
          )}

          <button
            type="button"
            onClick={() => openExternalUrl(downloadTarget)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar atualização
          </button>

          <button
            type="button"
            onClick={onDismiss}
            title="Dispensar aviso"
            className="p-1 rounded-lg text-emerald-300/70 hover:text-white hover:bg-emerald-500/15 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showNotes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
              <div>
                <h2 className="text-base font-semibold text-white">
                  {update.release_name || `Horlog v${update.latest_version}`}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Versão atual: v{update.current_version}
                  {update.published_at ? ` • Publicada em ${formatDateBR(update.published_at)}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNotes(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-300 leading-relaxed">
                {update.release_notes || 'Sem notas adicionais para esta versão.'}
              </pre>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openExternalUrl(update.release_url)}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir no GitHub
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNotes(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => openExternalUrl(downloadTarget)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {update.asset_name ? `Baixar ${update.asset_name}` : 'Baixar atualização'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
