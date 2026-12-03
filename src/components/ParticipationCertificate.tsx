import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  X,
} from 'lucide-react';
import { useToast } from '@/src/components/Toast';
import {
  buildCertificateData,
  downloadCertificatePdf,
  downloadCertificatePng,
  renderCertificateToDataUrl,
} from '@/src/lib/certificateGenerator';
import type { AttendeeProfile, EventItem, Submission } from '@/src/types';

interface ParticipationCertificateProps {
  submission: Submission;
  event?: EventItem | null;
  profile?: AttendeeProfile | null;
}

export function ParticipationCertificate({
  submission,
  event,
  profile,
}: ParticipationCertificateProps) {
  const { showToast } = useToast();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<'pdf' | 'png' | null>(null);
  const [expanded, setExpanded] = useState(false);

  const certificateData = useMemo(
    () => buildCertificateData(submission, event, profile),
    [
      submission,
      event?.title,
      event?.eventDate,
      event?.location,
      event?.merchName,
      profile?.githubUsername,
    ]
  );

  useEffect(() => {
    let active = true;
    setRendering(true);
    setRenderError(null);

    void renderCertificateToDataUrl(certificateData)
      .then((url) => {
        if (!active) return;
        setPreviewUrl(url);
        setRendering(false);
      })
      .catch(() => {
        if (!active) return;
        setRenderError('No se pudo generar la vista previa del certificado.');
        setRendering(false);
      });

    return () => {
      active = false;
    };
  }, [certificateData]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const handleDownloadPdf = async () => {
    setDownloadingFormat('pdf');
    try {
      await downloadCertificatePdf(certificateData);
      showToast('Certificado descargado en formato PDF.', 'success');
    } catch {
      showToast('No se pudo generar el PDF del certificado.', 'error');
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleDownloadPng = async () => {
    setDownloadingFormat('png');
    try {
      await downloadCertificatePng(certificateData);
      showToast('Certificado descargado como imagen PNG.', 'success');
    } catch {
      showToast('No se pudo descargar la imagen del certificado.', 'error');
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <>
      <section className="bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[#242B35] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <span className="text-[#A3E635] font-medium">Emitido automáticamente</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{certificateData.passCode}</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F3F5F7] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#A3E635] shrink-0" />
              Certificado de participación
            </h2>
            <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
              Todas tus tareas fueron aprobadas. Tu certificado oficial ya está listo para descargar
              en PDF o imagen de alta resolución.
            </p>
          </div>

          <button
            type="button"
            disabled={!previewUrl}
            onClick={() => setExpanded(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#242B35] text-xs font-medium text-[#D1D5DB] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center disabled:opacity-50"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Ampliar
          </button>
        </div>

        {/* Live Rendered Certificate Preview */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="relative rounded-xl overflow-hidden border border-[#242B35] bg-[#090B0E] aspect-[1754/1240] w-full">
            {rendering ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-xs text-[#94A3B8]">
                <Loader2 className="w-6 h-6 text-[#A3E635] animate-spin" />
                <span>Generando certificado personalizado...</span>
              </div>
            ) : renderError || !previewUrl ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#FCA5A5]">
                <p>{renderError || 'No se pudo cargar la vista previa.'}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label="Ampliar certificado de participación"
                className="block w-full h-full text-left group focus-visible:outline-none"
              >
                <img
                  src={previewUrl}
                  alt={`Certificado de participación de ${certificateData.participantName} en ${certificateData.eventTitle}`}
                  className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.01]"
                />
              </button>
            )}
          </div>

          {/* Download Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#94A3B8] truncate">
              A nombre de <span className="text-[#F3F5F7] font-medium">{certificateData.participantName}</span>{' '}
              · {certificateData.eventTitle}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={downloadingFormat !== null || rendering}
                onClick={() => void handleDownloadPdf()}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {downloadingFormat === 'pdf' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                Descargar PDF
              </button>

              <button
                type="button"
                disabled={downloadingFormat !== null || rendering}
                onClick={() => void handleDownloadPng()}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {downloadingFormat === 'png' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
                Descargar imagen PNG
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Fullscreen Certificate Preview Modal */}
      {expanded && previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Certificado de ${certificateData.participantName}`}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div className="w-full max-w-5xl bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-3.5 border-b border-[#242B35] flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-[#F3F5F7] truncate">
                  Certificado de participación · {certificateData.participantName}
                </p>
                <p className="text-xs text-[#94A3B8] truncate">
                  {certificateData.eventTitle} · {certificateData.passCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Cerrar vista previa"
                className="p-2 min-h-[40px] min-w-[40px] rounded-lg text-[#94A3B8] hover:text-[#F3F5F7] hover:bg-[#161B22] transition-colors flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-auto bg-[#090B0E] flex items-center justify-center">
              <img
                src={previewUrl}
                alt={`Certificado de participación de ${certificateData.participantName}`}
                className="w-full h-auto max-h-[68vh] object-contain rounded-lg border border-[#242B35]"
              />
            </div>

            <div className="px-5 py-3.5 border-t border-[#242B35] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => void handleDownloadPng()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-lg border border-[#242B35] bg-[#161B22] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {downloadingFormat === 'png' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Descargar PNG
              </button>
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {downloadingFormat === 'pdf' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                Descargar PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
