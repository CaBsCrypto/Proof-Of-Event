import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Maximize2,
} from 'lucide-react';
import { useToast } from '@/src/components/Toast';
import { buildEventShareUrl } from '@/src/lib/utils';

export interface QRCodeGeneratorProps {
  slug: string;
  eventTitle?: string;
  size?: number;
  onOpenProjection?: () => void;
  onPreviewAttendee?: () => void;
}

export function QRCodeGenerator({
  slug,
  eventTitle,
  size = 216,
  onOpenProjection,
  onPreviewAttendee,
}: QRCodeGeneratorProps) {
  const { showToast } = useToast();
  const [pngPreviewUrl, setPngPreviewUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState<'png' | 'svg' | null>(null);

  const targetUrl = buildEventShareUrl(slug);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(targetUrl, {
      width: Math.max(size * 2, 512),
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#090B0E',
        light: '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        if (active) setPngPreviewUrl(dataUrl);
      })
      .catch(() => {
        if (active) setPngPreviewUrl('');
      });

    return () => {
      active = false;
    };
  }, [targetUrl, size]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      showToast('Enlace directo para asistentes copiado.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('No se pudo copiar automáticamente.', 'error');
    }
  };

  const handleDownloadPng = async () => {
    setDownloading('png');
    try {
      const hiResUrl = await QRCode.toDataURL(targetUrl, {
        width: 1024,
        margin: 3,
        errorCorrectionLevel: 'H',
        color: {
          dark: '#090B0E',
          light: '#FFFFFF',
        },
      });
      const anchor = document.createElement('a');
      anchor.href = hiResUrl;
      anchor.download = `pow-qr-${slug}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      showToast('Código QR descargado en PNG (1024px).', 'success');
    } catch {
      showToast('No se pudo generar el archivo PNG del QR.', 'error');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadSvg = async () => {
    setDownloading('svg');
    try {
      const svgMarkup = await QRCode.toString(targetUrl, {
        type: 'svg',
        margin: 3,
        errorCorrectionLevel: 'H',
        color: {
          dark: '#090B0E',
          light: '#FFFFFF',
        },
      });
      const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = `pow-qr-${slug}.svg`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
      showToast('Código QR vectorial descargado en SVG.', 'success');
    } catch {
      showToast('No se pudo generar el archivo SVG del QR.', 'error');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-6 flex flex-col items-center justify-between text-center gap-5 h-full">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-bold text-[#F3F5F7]">
          Código QR del evento
        </h2>
        <p className="text-xs text-[#94A3B8]">
          Redirige directo al envío de tareas de{' '}
          <span className="font-mono text-[#D1D5DB]">{slug}</span>
        </p>
      </div>

      {/* High-contrast white-framed QR */}
      <div
        className="inline-flex items-center justify-center bg-white rounded-xl p-3"
        style={{ width: size + 24, height: size + 24 }}
      >
        {pngPreviewUrl ? (
          <img
            src={pngPreviewUrl}
            alt={`Código QR para ${eventTitle || slug}`}
            width={size}
            height={size}
            className="block rounded-md"
          />
        ) : (
          <div
            className="bg-[#E5E7EB] animate-pulse rounded-md"
            style={{ width: size, height: size }}
          />
        )}
      </div>

      {/* Compact direct URL bar */}
      <div className="w-full flex items-center gap-1.5">
        <code className="flex-1 px-3 py-2 rounded-lg bg-[#090B0E] border border-[#242B35] text-[11px] font-mono text-[#A3E635] truncate text-left">
          {targetUrl}
        </code>
        <button
          type="button"
          onClick={() => void handleCopyUrl()}
          aria-label="Copiar enlace del QR"
          className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg bg-[#161B22] border border-[#242B35] text-[#D1D5DB] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#A3E635]" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Action Controls */}
      <div className="w-full space-y-2">
        {onOpenProjection && (
          <button
            type="button"
            onClick={onOpenProjection}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Maximize2 className="w-4 h-4" />
            Abrir Modo Proyección
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownloadPng()}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading === 'png' ? 'Generando...' : 'PNG (1024px)'}
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownloadSvg()}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            {downloading === 'svg' ? 'Generando...' : 'Vector SVG'}
          </button>
        </div>

        {onPreviewAttendee && (
          <button
            type="button"
            onClick={onPreviewAttendee}
            className="w-full pt-1 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#A3E635] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Abrir vista de envío de tareas
          </button>
        )}
      </div>
    </div>
  );
}

export default QRCodeGenerator;
