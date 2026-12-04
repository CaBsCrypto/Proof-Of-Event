import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  Dices,
  ExternalLink,
  FileText,
  Gift,
  Github,
  Globe,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Star,
  Trophy,
  X,
  Zap,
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
  updateSubmissionAward,
} from '@/src/lib/firestoreService';
import {
  buildGithubProfileUrl,
  formatDateTime,
  formatPortfolioHost,
  formatQuotaOrPermissionError,
} from '@/src/lib/utils';
import type { AttendeeProfile, EventItem, MerchItemType, Submission } from '@/src/types';
import {
  AWARD_TIER_META,
  formatAssignedReward,
  isSubmissionStandClaimable,
  MERCH_ITEM_LABEL,
  STATUS_META,
  VALIDATION,
} from '@/src/types';

interface SubmissionInspectorDrawerProps {
  submission: Submission;
  event?: EventItem | null;
  eventSubmissions?: Submission[];
  profile?: AttendeeProfile | null;
  onClose: () => void;
}

export function SubmissionInspectorDrawer({
  submission,
  event,
  eventSubmissions,
  profile,
  onClose,
}: SubmissionInspectorDrawerProps) {
  const { showToast } = useToast();
  const [adminNote, setAdminNote] = useState(submission.adminNote);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [zoomScreenshot, setZoomScreenshot] = useState(false);

  useEffect(() => {
    setAdminNote(submission.adminNote);
    setActionError(null);
  }, [submission.id, submission.adminNote]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomScreenshot) setZoomScreenshot(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, zoomScreenshot]);

  const statusInfo = STATUS_META[submission.status];
  const standClaimable = isSubmissionStandClaimable(submission);

  const handleReview = async (nextStatus: 'approved' | 'changes_requested' | 'pending') => {
    if (nextStatus === 'changes_requested' && adminNote.trim().length < 3) {
      setActionError('Agrega una breve nota explicando qué debe ajustar el asistente.');
      return;
    }
    setActionError(null);
    setBusyAction(nextStatus);
    try {
      const result = await reviewSubmission(submission.id, nextStatus, adminNote, {
        event,
        eventSubmissions,
      });
      if (nextStatus === 'approved') {
        if (result.awardTier === 'speed_champion') {
          showToast(
            `¡Ganador por velocidad #${result.awardRank}! Pase ${submission.passCode} habilitado con ${formatAssignedReward(result.awardedItem, submission.shirtSize, submission.merchName)}.`,
            'success'
          );
        } else if (result.awardTier === 'raffle_pool') {
          showToast(
            `Avance aprobado. ${submission.userName} entró automáticamente a la Lotería Interna (${submission.passCode}).`,
            'success'
          );
        } else {
          showToast(`Avance aprobado. Pase ${submission.passCode} habilitado.`, 'success');
        }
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

  const handleSwitchAwardedItem = async (nextItem: MerchItemType) => {
    if (submission.status === 'merch_claimed') return;
    setActionError(null);
    setBusyAction(`switch_${nextItem}`);
    try {
      await updateSubmissionAward(submission.id, {
        awardTier:
          submission.awardTier === 'raffle_pool' ? 'raffle_winner' : submission.awardTier,
        awardedItem: nextItem,
        adminNote,
        event,
      });
      showToast(
        `Premio asignado actualizado: ${nextItem === 'polera' ? 'Polera' : 'Bolsa'}.`,
        'success'
      );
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
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Inspeccionar avance de ${submission.userName}`}
        className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-xl bg-[#181A20] border-l border-[#2B3139] h-full flex flex-col overflow-hidden">
          {/* Drawer Header */}
          <div className="px-6 py-4 border-b border-[#2B3139] flex items-center justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#848E9C]">
                <span className="font-mono text-[#EAECEF] tabular-nums">
                  {submission.passCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatDateTime(submission.createdAt)}</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#EAECEF] truncate mt-0.5">
                {submission.userName}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar inspector"
              className="p-2 min-h-[40px] min-w-[40px] rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] transition-colors flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Identity & Status Row */}
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#2B3139]">
              <div className="flex items-center gap-3 min-w-0">
                {submission.userPhoto ? (
                  <img
                    src={submission.userPhoto}
                    alt={submission.userName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-[#2B3139]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#1E2329] border border-[#2B3139] flex items-center justify-center font-display text-xs font-bold text-[#F0B90B]">
                    {submission.userName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#EAECEF] truncate">
                    {submission.userEmail}
                  </p>
                  <p className="text-xs text-[#848E9C] truncate">
                    {profile?.headline
                      ? `${profile.headline} · ${submission.merchName}`
                      : submission.merchName}
                  </p>
                </div>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${statusInfo.textClass}`}
              >
                {submission.status === 'pending' && <Clock className="w-4 h-4" />}
                {submission.status === 'changes_requested' && <AlertCircle className="w-4 h-4" />}
                {submission.status === 'approved' && <CheckCircle2 className="w-4 h-4" />}
                {submission.status === 'merch_claimed' && <Gift className="w-4 h-4" />}
                <span>{statusInfo.shortLabel}</span>
              </div>
            </div>

            {/* Merch Preference & Award Status */}
            {(submission.merchPreference ||
              submission.awardTier !== 'none' ||
              submission.awardedItem) && (
              <div className="p-4 rounded-xl bg-[#0B0E11] border border-[#2B3139] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#848E9C] font-medium">Merch y modalidad</span>
                  {submission.awardTier !== 'none' && (
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${AWARD_TIER_META[submission.awardTier].textClass}`}
                    >
                      {submission.awardTier === 'speed_champion' && <Zap className="w-3.5 h-3.5" />}
                      {submission.awardTier === 'raffle_pool' && <Dices className="w-3.5 h-3.5" />}
                      {submission.awardTier === 'raffle_winner' && (
                        <Trophy className="w-3.5 h-3.5" />
                      )}
                      {AWARD_TIER_META[submission.awardTier].label}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[#5E6673]">Preferencia del asistente</p>
                    <p className="text-[#EAECEF] font-medium mt-0.5">
                      {submission.merchPreference
                        ? `${MERCH_ITEM_LABEL[submission.merchPreference]}${
                            submission.merchPreference === 'polera' && submission.shirtSize
                              ? ` · Talla ${submission.shirtSize}`
                              : ''
                          }`
                        : 'Sin especificar'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5E6673]">Premio asignado</p>
                    <p className="text-[#F0B90B] font-medium mt-0.5">
                      {submission.awardedItem
                        ? formatAssignedReward(
                            submission.awardedItem,
                            submission.shirtSize,
                            submission.merchName
                          )
                        : submission.awardTier === 'raffle_pool'
                          ? 'Pendiente de sorteo'
                          : 'Por definir'}
                    </p>
                  </div>
                </div>

                {submission.status === 'approved' && (event?.shirtStock || event?.bagStock) ? (
                  <div className="pt-2.5 border-t border-[#2B3139] flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#848E9C]">Asignar manualmente:</span>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleSwitchAwardedItem('polera')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                        submission.awardedItem === 'polera'
                          ? 'bg-[#F0B90B]/15 border-[#F0B90B] text-[#F0B90B]'
                          : 'bg-[#181A20] border-[#2B3139] text-[#B7BDC6] hover:border-[#F0B90B]'
                      }`}
                    >
                      <Shirt className="w-3.5 h-3.5" />
                      Polera
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleSwitchAwardedItem('bolsa')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                        submission.awardedItem === 'bolsa'
                          ? 'bg-[#F0B90B]/15 border-[#F0B90B] text-[#F0B90B]'
                          : 'bg-[#181A20] border-[#2B3139] text-[#B7BDC6] hover:border-[#F0B90B]'
                      }`}
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Bolsa
                    </button>
                  </div>
                ) : null}
              </div>
            )}

            {/* Linked Professional Identity */}
            {(profile?.githubUsername || profile?.portfolioUrl) && (
              <div className="space-y-2.5 pb-5 border-b border-[#2B3139]">
                <h3 className="text-xs font-semibold text-[#848E9C]">
                  Identidad profesional vinculada
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {profile.githubUsername && (
                    <a
                      href={buildGithubProfileUrl(profile.githubUsername)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] hover:border-[#F0B90B] transition-colors group"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-mono text-[#EAECEF] truncate">
                        <Github className="w-4 h-4 text-[#F0B90B] shrink-0" />
                        @{profile.githubUsername}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#5E6673] group-hover:text-[#F0B90B] shrink-0" />
                    </a>
                  )}
                  {profile.portfolioUrl && (
                    <a
                      href={profile.portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] hover:border-[#F0B90B] transition-colors group"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-mono text-[#B7BDC6] truncate">
                        <Globe className="w-4 h-4 text-[#F0B90B] shrink-0" />
                        {formatPortfolioHost(profile.portfolioUrl)}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#5E6673] group-hover:text-[#F0B90B] shrink-0" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Proof of Work Evidence (Screenshot + Links) */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[#848E9C]">
                Evidencia Proof of Work
              </h3>

              {submission.screenshotDataUrl && (
                <div className="rounded-xl bg-[#0B0E11] border border-[#2B3139] overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#2B3139] flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#EAECEF] font-medium">
                      <ImageIcon className="w-3.5 h-3.5 text-[#F0B90B]" />
                      Pantallazo adjunto
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoomScreenshot(true)}
                      className="inline-flex items-center gap-1 text-[#F0B90B] hover:underline"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      Ampliar
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZoomScreenshot(true)}
                    className="w-full block bg-[#0B0E11] p-2 hover:opacity-95 transition-opacity"
                  >
                    <img
                      src={submission.screenshotDataUrl}
                      alt={`Pantallazo de ${submission.userName}`}
                      className="w-full max-h-64 object-contain rounded-lg"
                    />
                  </button>
                </div>
              )}

              <div className="space-y-2.5">
                {submission.githubUrl && (
                  <a
                    href={submission.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] hover:border-[#F0B90B] transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Github className="w-4 h-4 text-[#848E9C] group-hover:text-[#F0B90B] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs text-[#848E9C]">Enlace de GitHub</p>
                        <p className="text-xs font-mono text-[#EAECEF] truncate mt-0.5">
                          {submission.githubUrl}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-[#848E9C] group-hover:text-[#F0B90B] shrink-0" />
                  </a>
                )}

                {submission.deployUrl && (
                  <a
                    href={submission.deployUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] hover:border-[#F0B90B] transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Globe className="w-4 h-4 text-[#848E9C] group-hover:text-[#F0B90B] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs text-[#848E9C]">Despliegue en vivo</p>
                        <p className="text-xs font-mono text-[#EAECEF] truncate mt-0.5">
                          {submission.deployUrl}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-[#848E9C] group-hover:text-[#F0B90B] shrink-0" />
                  </a>
                )}
              </div>
            </div>

            {/* Feedback de la jornada */}
            <div className="space-y-2.5 pt-4 border-t border-[#2B3139]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#848E9C]">
                  Feedback de la jornada
                </h3>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#EAECEF] tabular-nums">
                  <Star className="w-3.5 h-3.5 text-[#F0B90B] fill-[#F0B90B]" />
                  {submission.feedbackRating} / 5
                </span>
              </div>
              <p className="text-sm text-[#B7BDC6] leading-relaxed whitespace-pre-line">
                {submission.feedbackText}
              </p>
            </div>

            {/* Optional Attendee Notes */}
            {submission.notes && (
              <div className="space-y-2 pt-4 border-t border-[#2B3139]">
                <h3 className="text-xs font-semibold text-[#848E9C]">
                  Resumen del avance construido
                </h3>
                <p className="text-sm text-[#B7BDC6] leading-relaxed whitespace-pre-line">
                  {submission.notes}
                </p>
              </div>
            )}

            {/* Review Audit Trail */}
            {(submission.reviewedBy || submission.claimedAt) && (
              <div className="pt-4 border-t border-[#2B3139] text-xs text-[#848E9C] space-y-1">
                {submission.reviewedBy && (
                  <p>
                    Última revisión por{' '}
                    <span className="text-[#EAECEF]">{submission.reviewedBy}</span>
                    {submission.reviewedAt ? ` · ${formatDateTime(submission.reviewedAt)}` : ''}
                  </p>
                )}
                {submission.claimedAt && (
                  <p>
                    Merch entregada el{' '}
                    <span className="text-[#EAECEF]">{formatDateTime(submission.claimedAt)}</span>
                  </p>
                )}
              </div>
            )}

            {/* Participation Certificate */}
            {isSubmissionCertificateEligible(submission) && (
              <div className="pt-4 border-t border-[#2B3139] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-[#EAECEF] flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#F0B90B] shrink-0" />
                    Certificado de participación verificado
                  </p>
                  <p className="text-xs text-[#848E9C] truncate">
                    Disponible para {submission.userName} · {submission.passCode}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDownloadCertificate('pdf')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#1E2329] border border-[#2B3139] text-xs font-medium text-[#F0B90B] hover:border-[#F0B90B] transition-colors whitespace-nowrap disabled:opacity-60"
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#1E2329] border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors whitespace-nowrap disabled:opacity-60"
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
            <div className="space-y-2 pt-4 border-t border-[#2B3139]">
              <label
                htmlFor="admin-note-input"
                className="block text-xs font-semibold text-[#848E9C]"
              >
                Nota para el asistente (visible en su pase digital)
              </label>
              <textarea
                id="admin-note-input"
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Ej. Excelente entrega · o indica qué corregir si solicitas ajustes."
                maxLength={VALIDATION.ADMIN_NOTE_MAX}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none resize-y"
              />
            </div>

            {actionError && (
              <div className="p-3.5 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}
          </div>

          {/* Sticky Drawer Action Footer */}
          <div className="p-5 border-t border-[#2B3139] bg-[#0B0E11] space-y-3 shrink-0">
            {submission.status === 'merch_claimed' ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-[#848E9C]">
                  <Gift className="w-4 h-4 text-[#F0B90B]" />
                  <span>Merch confirmada y entregada</span>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleUndoClaim()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#2B3139] text-xs font-medium text-[#848E9C] hover:text-[#EAECEF] hover:border-[#474D57] transition-colors whitespace-nowrap disabled:opacity-60"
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
                {standClaimable && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleClaimMerch()}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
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
                      className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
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
                    className={`min-h-[46px] px-4 py-2.5 rounded-xl border border-[#2B3139] bg-[#1E2329] text-sm font-medium text-[#FCA5A5] hover:border-[#F6465D] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 ${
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

      {zoomScreenshot && submission.screenshotDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pantallazo en tamaño completo"
          className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomScreenshot(false)}
        >
          <div
            className="relative max-w-5xl w-full bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#2B3139] flex items-center justify-between">
              <span className="text-xs font-mono text-[#EAECEF]">
                {submission.userName} · {submission.passCode}
              </span>
              <button
                type="button"
                onClick={() => setZoomScreenshot(false)}
                aria-label="Cerrar vista ampliada"
                className="p-1.5 rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#0B0E11] flex items-center justify-center max-h-[82vh] overflow-auto">
              <img
                src={submission.screenshotDataUrl}
                alt={`Pantallazo de ${submission.userName}`}
                className="max-w-full max-h-[75vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
