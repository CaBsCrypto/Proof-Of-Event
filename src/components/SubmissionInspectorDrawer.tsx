import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Gift,
  Github,
  Globe,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { useToast } from '@/src/components/Toast';
import {
  buildCertificateData,
  downloadCertificatePdf,
  downloadCertificatePng,
  isSubmissionCertificateEligible,
} from '@/src/lib/certificateGenerator';
import {
  confirmMerchDelivery,
  reviewSubmission,
  undoMerchDelivery,
} from '@/src/lib/firestoreService';
import {
  buildGithubProfileUrl,
  formatDateTime,
  formatPortfolioHost,
  formatQuotaOrPermissionError,
} from '@/src/lib/utils';
import type { AttendeeProfile, EventItem, Submission } from '@/src/types';
import { STATUS_META, VALIDATION } from '@/src/types';

interface SubmissionInspectorDrawerProps {
  submission: Submission;
  event?: EventItem | null;
  profile?: AttendeeProfile | null;
  onClose: () => void;
}

export function SubmissionInspectorDrawer({
  submission,
  event,
  profile,
  onClose,
}: SubmissionInspectorDrawerProps) {
  const { showToast } = useToast();
  const [adminNote, setAdminNote] = useState(submission.adminNote);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setAdminNote(submission.adminNote);
    setActionError(null);
  }, [submission.id, submission.adminNote]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const statusInfo = STATUS_META[submission.status];

  const handleReview = async (nextStatus: 'approved' | 'changes_requested' | 'pending') => {
    if (nextStatus === 'changes_requested' && adminNote.trim().length < 3) {
      setActionError('Agrega una breve nota explicando qué debe ajustar el asistente.');
      return;
    }
    setActionError(null);
    setBusyAction(nextStatus);
    try {
      await reviewSubmission(submission.id, nextStatus, adminNote);
      if (nextStatus === 'approved') {
        showToast(`Avance aprobado. Pase ${submission.passCode} habilitado.`, 'success');
      } else if (nextStatus === 'changes_requested') {
        showToast('Se solicitaron ajustes al asistente.', 'info');
      } else {
        showToast('Entrega devuelta a pendiente.', 'info');
      }
    } catch (error) {
      setActionError(formatQuotaOrPermissionError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleClaimMerch = async () => {
    setActionError(null);
    setBusyAction('claim');
    try {
      await confirmMerchDelivery(submission.id, adminNote);
      showToast(`Merch entregada a ${submission.userName} (${submission.passCode}).`, 'success');
    } catch (error) {
      setActionError(formatQuotaOrPermissionError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleUndoClaim = async () => {
    setActionError(null);
    setBusyAction('undo_claim');
    try {
      await undoMerchDelivery(submission.id, adminNote);
      showToast(`Entrega revertida. Pase ${submission.passCode} vuelve a aprobado.`, 'info');
    } catch (error) {
      setActionError(formatQuotaOrPermissionError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadCertificate = async (format: 'pdf' | 'png') => {
    setActionError(null);
    setBusyAction(`cert_${format}`);
    try {
      const certData = buildCertificateData(submission, event, profile);
      if (format === 'pdf') {
        await downloadCertificatePdf(certData);
        showToast(`Certificado PDF de ${submission.userName} descargado.`, 'success');
      } else {
        await downloadCertificatePng(certData);
        showToast(`Certificado PNG de ${submission.userName} descargado.`, 'success');
      }
    } catch {
      setActionError('No se pudo generar el certificado de participación.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspeccionar avance de ${submission.userName}`}
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#11151B] border-l border-[#242B35] h-full flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#242B35] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <span className="font-mono text-[#F3F5F7] tabular-nums">
                {submission.passCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatDateTime(submission.createdAt)}</span>
            </div>
            <h2 className="font-display text-lg font-bold text-[#F3F5F7] truncate mt-0.5">
              {submission.userName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar inspector"
            className="p-2 min-h-[40px] min-w-[40px] rounded-lg text-[#94A3B8] hover:text-[#F3F5F7] hover:bg-[#161B22] transition-colors flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Identity & Status Row */}
          <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#242B35]">
            <div className="flex items-center gap-3 min-w-0">
              {submission.userPhoto ? (
                <img
                  src={submission.userPhoto}
                  alt={submission.userName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-[#242B35]"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#161B22] border border-[#242B35] flex items-center justify-center font-display text-xs font-bold text-[#A3E635]">
                  {submission.userName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#F3F5F7] truncate">
                  {submission.userEmail}
                </p>
                <p className="text-xs text-[#94A3B8] truncate">
                  {profile?.headline
                    ? `${profile.headline} · ${submission.merchName}`
                    : submission.merchName}
                </p>
              </div>
            </div>

            <div className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${statusInfo.textClass}`}>
              {submission.status === 'pending' && <Clock className="w-4 h-4" />}
              {submission.status === 'changes_requested' && <AlertCircle className="w-4 h-4" />}
              {submission.status === 'approved' && <CheckCircle2 className="w-4 h-4" />}
              {submission.status === 'merch_claimed' && <Gift className="w-4 h-4" />}
              <span>{statusInfo.shortLabel}</span>
            </div>
          </div>

          {/* Linked Professional Identity */}
          {(profile?.githubUsername || profile?.portfolioUrl) && (
            <div className="space-y-2.5 pb-5 border-b border-[#242B35]">
              <h3 className="text-xs font-semibold text-[#94A3B8]">
                Identidad profesional vinculada
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {profile.githubUsername && (
                  <a
                    href={buildGithubProfileUrl(profile.githubUsername)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#090B0E] border border-[#242B35] hover:border-[#A3E635] transition-colors group"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-mono text-[#F3F5F7] truncate">
                      <Github className="w-4 h-4 text-[#A3E635] shrink-0" />
                      @{profile.githubUsername}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#A3E635] shrink-0" />
                  </a>
                )}
                {profile.portfolioUrl && (
                  <a
                    href={profile.portfolioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#090B0E] border border-[#242B35] hover:border-[#A3E635] transition-colors group"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-mono text-[#D1D5DB] truncate">
                      <Globe className="w-4 h-4 text-[#A3E635] shrink-0" />
                      {formatPortfolioHost(profile.portfolioUrl)}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#A3E635] shrink-0" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Proof of Work Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#94A3B8]">
              Evidencia Proof of Work
            </h3>
            <div className="space-y-2.5">
              <a
                href={submission.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#090B0E] border border-[#242B35] hover:border-[#A3E635] transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Github className="w-4 h-4 text-[#94A3B8] group-hover:text-[#A3E635] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-[#94A3B8]">Repositorio de GitHub</p>
                    <p className="text-xs font-mono text-[#F3F5F7] truncate mt-0.5">
                      {submission.githubUrl}
                    </p>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-[#94A3B8] group-hover:text-[#A3E635] shrink-0" />
              </a>

              <a
                href={submission.deployUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#090B0E] border border-[#242B35] hover:border-[#A3E635] transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Globe className="w-4 h-4 text-[#94A3B8] group-hover:text-[#A3E635] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-[#94A3B8]">Despliegue en vivo (Vercel / Netlify / Demo)</p>
                    <p className="text-xs font-mono text-[#F3F5F7] truncate mt-0.5">
                      {submission.deployUrl}
                    </p>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-[#94A3B8] group-hover:text-[#A3E635] shrink-0" />
              </a>
            </div>
          </div>

          {/* Feedback de la jornada */}
          <div className="space-y-2.5 pt-4 border-t border-[#242B35]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#94A3B8]">
                Feedback de la jornada
              </h3>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#F3F5F7] tabular-nums">
                <Star className="w-3.5 h-3.5 text-[#A3E635] fill-[#A3E635]" />
                {submission.feedbackRating} / 5
              </span>
            </div>
            <p className="text-sm text-[#D1D5DB] leading-relaxed whitespace-pre-line">
              {submission.feedbackText}
            </p>
          </div>

          {/* Optional Attendee Notes */}
          {submission.notes && (
            <div className="space-y-2 pt-4 border-t border-[#242B35]">
              <h3 className="text-xs font-semibold text-[#94A3B8]">
                Resumen del avance construido
              </h3>
              <p className="text-sm text-[#D1D5DB] leading-relaxed whitespace-pre-line">
                {submission.notes}
              </p>
            </div>
          )}

          {/* Review Audit Trail */}
          {(submission.reviewedBy || submission.claimedAt) && (
            <div className="pt-4 border-t border-[#242B35] text-xs text-[#94A3B8] space-y-1">
              {submission.reviewedBy && (
                <p>
                  Última revisión por <span className="text-[#F3F5F7]">{submission.reviewedBy}</span>
                  {submission.reviewedAt ? ` · ${formatDateTime(submission.reviewedAt)}` : ''}
                </p>
              )}
              {submission.claimedAt && (
                <p>
                  Merch entregada el{' '}
                  <span className="text-[#F3F5F7]">{formatDateTime(submission.claimedAt)}</span>
                </p>
              )}
            </div>
          )}

          {/* Participation Certificate (automatically available once approved) */}
          {isSubmissionCertificateEligible(submission) && (
            <div className="pt-4 border-t border-[#242B35] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-semibold text-[#F3F5F7] flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#A3E635] shrink-0" />
                  Certificado de participación generado
                </p>
                <p className="text-xs text-[#94A3B8] truncate">
                  Disponible para {submission.userName} · {submission.passCode}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleDownloadCertificate('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#A3E635] hover:border-[#A3E635] transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {busyAction === 'cert_pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  PDF
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleDownloadCertificate('png')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {busyAction === 'cert_png' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  PNG
                </button>
              </div>
            </div>
          )}

          {/* Admin Note Input */}
          <div className="space-y-2 pt-4 border-t border-[#242B35]">
            <label htmlFor="admin-note-input" className="block text-xs font-semibold text-[#94A3B8]">
              Nota para el asistente (visible en su pase digital)
            </label>
            <textarea
              id="admin-note-input"
              rows={2}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Ej. Excelente demo · o indica qué corregir si solicitas ajustes."
              maxLength={VALIDATION.ADMIN_NOTE_MAX}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none resize-y"
            />
          </div>

          {actionError && (
            <div className="p-3.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}
        </div>

        {/* Sticky Drawer Action Footer */}
        <div className="p-5 border-t border-[#242B35] bg-[#090B0E] space-y-3 shrink-0">
          {submission.status === 'merch_claimed' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-[#94A3B8]">
                <Gift className="w-4 h-4 text-[#A3E635]" />
                <span>Merch confirmada y entregada</span>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleUndoClaim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#242B35] text-xs font-medium text-[#9CA3AF] hover:text-[#F3F5F7] hover:border-[#364150] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {busyAction === 'undo_claim' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                Revertir a aprobado
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {submission.status === 'approved' && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleClaimMerch()}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {busyAction === 'claim' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Gift className="w-4 h-4" />
                  )}
                  Confirmar entrega de merch
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {submission.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleReview('approved')}
                    className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {busyAction === 'approved' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Aprobar avance
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleReview('changes_requested')}
                  className={`min-h-[46px] px-4 py-2.5 rounded-xl border border-[#242B35] bg-[#161B22] text-sm font-medium text-[#FCA5A5] hover:border-[#EF4444] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 ${
                    submission.status === 'approved' ? 'sm:col-span-2' : ''
                  }`}
                >
                  {busyAction === 'changes_requested' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                  Solicitar ajustes
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
