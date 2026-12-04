import { useEffect } from 'react';
import { Copy, Download, Gift, X } from 'lucide-react';
import { downloadQrPng, QrCodeDisplay } from '@/src/components/QrCodeDisplay';
import { useToast } from '@/src/components/Toast';
import { buildEventShareUrl } from '@/src/lib/utils';
import type { EventItem } from '@/src/types';

interface QrProjectionModalProps {
  event: EventItem;
  onClose: () => void;
}

export function QrProjectionModal({ event, onClose }: QrProjectionModalProps) {
  const { showToast } = useToast();
  const shareUrl = buildEventShareUrl(event.slug);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Enlace del evento copiado al portapapeles.', 'success');
    } catch {
      showToast('No se pudo copiar automáticamente. Copia la URL en pantalla.', 'error');
    }
  };

  const handleDownload = async () => {
    try {
      await downloadQrPng(shareUrl, `qr-${event.slug}`);
      showToast('Código QR descargado en alta resolución.', 'success');
    } catch {
      showToast('Error al generar la descarga del QR.', 'error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Modo proyección: ${event.title}`}
      className="fixed inset-0 z-50 bg-[#0B0E11] text-[#EAECEF] flex flex-col justify-between p-6 sm:p-10 overflow-y-auto"
    >
      {/* Top Bar */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <span className="font-display text-lg font-bold tracking-tight text-[#EAECEF]">
          PoW Pass
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-[#181A20] border border-[#2B3139] text-sm font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors whitespace-nowrap"
          >
            <Copy className="w-4 h-4" />
            Copiar enlace
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-[#181A20] border border-[#2B3139] text-sm font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Descargar PNG
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            Salir de proyección
          </button>
        </div>
      </div>

      {/* Main Auditorium Stage */}
      <div className="max-w-6xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-medium text-[#F0B90B]">
            Escanea para subir tu Proof of Work
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#EAECEF] leading-[1.08]">
            {event.title}
          </h1>
          <p className="text-base sm:text-lg text-[#B7BDC6] leading-relaxed max-w-2xl">
            {event.description}
          </p>

          <div className="pt-4 border-t border-[#2B3139] flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3">
              <Gift className="w-6 h-6 text-[#F0B90B] shrink-0" />
              <div>
                <p className="text-xs text-[#848E9C]">Recompensa al aprobar tu avance</p>
                <p className="text-lg font-display font-semibold text-[#EAECEF]">
                  {event.merchName}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <p className="text-xs text-[#848E9C] mb-1">Enlace directo</p>
            <p className="font-mono text-sm sm:text-base text-[#F0B90B] break-all">
              {shareUrl}
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          <QrCodeDisplay
            value={shareUrl}
            size={320}
            label={`QR de proyección para ${event.title}`}
            className="shadow-2xl"
          />
          <p className="text-sm text-[#848E9C] mt-5 text-center">
            1. Escanea el QR · 2. Sube GitHub, deploy y feedback · 3. Retira tu merch en el stand
          </p>
        </div>
      </div>

      {/* Quiet Footer */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between text-xs text-[#5E6673]">
        <span>{[event.eventDate, event.location].filter(Boolean).join(' · ') || 'Evento presencial'}</span>
        <span>Presiona Esc para cerrar</span>
      </div>
    </div>
  );
}
