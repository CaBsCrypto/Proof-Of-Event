import { useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  Dices,
  ExternalLink,
  Gift,
  Github,
  Globe,
  Image as ImageIcon,
  Pencil,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { QrCodeDisplay } from '@/src/components/QrCodeDisplay';
import { formatDateTime } from '@/src/lib/utils';
import type { Submission } from '@/src/types';
import {
  formatAssignedReward,
  isSubmissionStandClaimable,
  MERCH_ITEM_LABEL,
  STATUS_META,
} from '@/src/types';

interface DigitalMerchPassProps {
  submission: Submission;
  onEdit?: () => void;
}

export function DigitalMerchPass({ submission, onEdit }: DigitalMerchPassProps) {
  const [zoomScreenshot, setZoomScreenshot] = useState(false);

  const statusInfo = STATUS_META[submission.status];
  const canEdit =
    submission.status === 'pending' || submission.status === 'changes_requested';
  const isRaffleTicket =
    submission.status === 'approved' && submission.awardTier === 'raffle_pool';
  const isSpeedChampion =
    (submission.status === 'approved' || submission.status === 'merch_claimed') &&
    submission.awardTier === 'speed_champion';
  const isRaffleWinner =
    (submission.status === 'approved' || submission.status === 'merch_claimed') &&
    submission.awardTier === 'raffle_winner';
  const showVerificationQr = isSubmissionStandClaimable(submission);
  const qrPayload = `POWPASS:${submission.eventId}:${submission.passCode}`;

  const rewardSummary = submission.awardedItem
    ? formatAssignedReward(submission.awardedItem, submission.shirtSize, submission.merchName)
    : submission.merchPreference
      ? `${MERCH_ITEM_LABEL[submission.merchPreference]}${
          submission.merchPreference === 'polera' && submission.shirtSize
            ? ` (talla ${submission.shirtSize})`
            : ''
        } · Preferencia`
      : submission.merchName;

  const headerTitle = isRaffleTicket
    ? 'Proof of Work aprobado · En Lotería Interna'
    : isSpeedChampion && submission.status === 'approved'
      ? `¡Ganador por velocidad #${submission.awardRank || 1}! Premio listo`
      : isRaffleWinner && submission.status === 'approved'
        ? '¡Ganaste en la Lotería Interna! Listo para retirar'
        : statusInfo.label;

  const headerDescription = isRaffleTicket
    ? 'Tus tareas fueron validadas y ya tienes tu certificado desbloqueado. Tu código está participando en el sorteo interno de merch; si resultas ganador, este pase habilitará tu QR de retiro al instante.'
    : isSpeedChampion && submission.status === 'approved'
      ? 'Fuiste el primero en completar y validar tu Proof of Work. Muestra este QR en el stand para retirar tu premio elegido.'
      : isRaffleWinner && submission.status === 'approved'
        ? 'Tu código salió sorteado en la Lotería Interna. Presenta este QR en el stand para retirar tu merch.'
        : statusInfo.description;

  return (
    <>
      <div className="bg-[#181A20] border border-[#2B3139] border-t-2 border-t-[#F0B90B] rounded-2xl overflow-hidden">
        {/* Pass Header */}
        <div className="p-3.5 sm:p-6 border-b border-[#2B3139] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#B7BDC6]">
              <span>
                {isRaffleTicket ? 'Ticket de Lotería Interna' : 'Pase digital Proof of Work'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{submission.passCode}</span>
            </div>
            <div
              className={`flex items-center gap-2.5 text-base sm:text-lg font-display font-semibold ${
                isRaffleTicket || isSpeedChampion
                  ? 'text-[#F0B90B]'
                  : isRaffleWinner
                    ? 'text-[#0ECB81]'
                    : statusInfo.textClass
              }`}
            >
              {submission.status === 'pending' && <Clock className="w-5 h-5 shrink-0" />}
              {submission.status === 'changes_requested' && (
                <AlertCircle className="w-5 h-5 shrink-0" />
              )}
              {isRaffleTicket && <Dices className="w-5 h-5 shrink-0" />}
              {isSpeedChampion && submission.status === 'approved' && (
                <Zap className="w-5 h-5 shrink-0" />
              )}
              {isRaffleWinner && submission.status === 'approved' && (
                <Trophy className="w-5 h-5 shrink-0" />
              )}
              {submission.status === 'approved' &&
                !isRaffleTicket &&
                !isSpeedChampion &&
                !isRaffleWinner && <CheckCircle2 className="w-5 h-5 shrink-0" />}
              {submission.status === 'merch_claimed' && <Gift className="w-5 h-5 shrink-0" />}
              <span>{headerTitle}</span>
            </div>
            <p className="text-sm text-[#848E9C] leading-relaxed">{headerDescription}</p>
          </div>

          {canEdit && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#1E2329] border border-[#3B424D] text-sm font-medium text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-4 h-4" />
              {submission.status === 'changes_requested'
                ? 'Corregir y reenviar'
                : 'Editar entrega'}
            </button>
          )}
        </div>

        {/* Organizer Note if Present */}
        {submission.adminNote && (
          <div className="px-3.5 sm:px-6 py-3 sm:py-4 bg-[#1E2329] border-b border-[#2B3139]">
            <p className="text-xs font-medium text-[#848E9C] mb-1">
              Nota del equipo organizador
            </p>
            <p className="text-sm text-[#EAECEF] leading-relaxed [overflow-wrap:anywhere]">{submission.adminNote}</p>
          </div>
        )}

        {/* Main Credential Body */}
        <div className="p-3.5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-6 items-center">
          <div
            className={
              showVerificationQr || isRaffleTicket
                ? 'min-w-0 md:col-span-7 space-y-3 sm:space-y-5'
                : 'min-w-0 md:col-span-12 space-y-3 sm:space-y-5'
            }
          >
            {/* Attendee + Merch Identity */}
            <div className="flex items-center gap-3.5">
              {submission.userPhoto ? (
                <img
                  src={submission.userPhoto}
                  alt={submission.userName}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 shrink-0 rounded-full object-cover border border-[#2B3139]"
                />
              ) : (
                <div className="w-11 h-11 shrink-0 rounded-full bg-[#1E2329] border border-[#2B3139] flex items-center justify-center font-display font-semibold text-sm text-[#F0B90B]">
                  {submission.userName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-base font-semibold text-[#EAECEF] truncate">
                  {submission.userName}
                </p>
                <p className="text-xs text-[#848E9C] truncate">{submission.userEmail}</p>
              </div>
            </div>

            {/* Code & Reward Grid */}
            <div className="grid grid-cols-1 min-[355px]:grid-cols-2 gap-3 sm:gap-4 pt-3 sm:pt-4 border-t border-[#2B3139]">
              <div>
                <p className="text-xs text-[#848E9C] mb-1">
                  {isRaffleTicket ? 'Ticket de sorteo' : 'Código de verificación'}
                </p>
                <p className="font-mono text-xl sm:text-2xl [overflow-wrap:anywhere] font-semibold tracking-wider text-[#EAECEF] tabular-nums">
                  {submission.passCode}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#848E9C] mb-1">
                  {submission.awardedItem ? 'Premio asignado' : 'Merch / Preferencia'}
                </p>
                <p className="text-sm font-medium text-[#EAECEF] leading-snug [overflow-wrap:anywhere]">
                  {rewardSummary}
                </p>
                <p className="text-xs text-[#848E9C] mt-0.5 truncate">{submission.eventTitle}</p>
              </div>
            </div>

            {/* Submitted Proof Summary */}
            <div className="space-y-2.5 pt-4 border-t border-[#2B3139]">
              <p className="text-xs text-[#848E9C]">Evidencia enviada</p>
              <div className="flex flex-wrap gap-2.5">
                {submission.screenshotDataUrl && (
                  <button
                    type="button"
                    onClick={() => setZoomScreenshot(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-lg bg-[#1E2329] border border-[#2B3139] text-xs font-medium text-[#F0B90B] hover:border-[#F0B90B] transition-colors"
                  >
                    <ImageIcon className="w-4 h-4 shrink-0" />
                    Ver pantallazo adjunto
                  </button>
                )}
                {submission.githubUrl && (
                  <a
                    href={submission.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-lg bg-[#1E2329] border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors max-w-full"
                  >
                    <Github className="w-4 h-4 text-[#848E9C] shrink-0" />
                    <span className="truncate max-w-[200px]">GitHub</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#848E9C] shrink-0" />
                  </a>
                )}
                {submission.deployUrl && (
                  <a
                    href={submission.deployUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-lg bg-[#1E2329] border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors max-w-full"
                  >
                    <Globe className="w-4 h-4 text-[#848E9C] shrink-0" />
                    <span className="truncate max-w-[200px]">Despliegue en vivo</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#848E9C] shrink-0" />
                  </a>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#848E9C] pt-1">
                <span className="inline-flex items-center gap-1 text-[#EAECEF] font-mono tabular-nums">
                  <Star className="w-3.5 h-3.5 text-[#F0B90B] fill-[#F0B90B]" />
                  {submission.feedbackRating}/5
                </span>
                <span aria-hidden="true">·</span>
                <span>Enviado {formatDateTime(submission.createdAt)}</span>
                {submission.claimedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Merch entregada {formatDateTime(submission.claimedAt)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right Panel: Stand Verification QR OR Live Raffle Ticket */}
          {showVerificationQr && (
            <div className="md:col-span-5 flex flex-col items-center justify-center p-3 sm:p-5 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-center space-y-3">
              <QrCodeDisplay
                value={qrPayload}
                size={180}
                label={`Código de canje ${submission.passCode}`}
              />
              <div>
                <p className="text-xs font-medium text-[#F0B90B]">
                  Presenta este pase en el stand
                </p>
                <p className="text-xs text-[#848E9C] mt-0.5">
                  El staff escaneará tu código {submission.passCode}
                </p>
              </div>
            </div>
          )}

          {isRaffleTicket && (
            <div className="md:col-span-5 flex flex-col items-center justify-center p-3 sm:p-6 rounded-xl bg-[#0B0E11] border border-[#F0B90B]/40 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#F0B90B]/15 border border-[#F0B90B]/40 flex items-center justify-center">
                <Dices className="w-6 h-6 text-[#F0B90B]" />
              </div>
              <div className="space-y-1">
                <p className="font-mono text-xs text-[#F0B90B] uppercase tracking-wider">
                  Ticket activo en bombo
                </p>
                <p className="font-mono text-2xl font-bold text-[#EAECEF] tabular-nums">
                  {submission.passCode}
                </p>
              </div>
              <p className="text-xs text-[#848E9C] leading-relaxed">
                Mantén esta pantalla abierta durante el sorteo del evento. Si sales ganador, tu QR
                de canje aparecerá aquí en tiempo real.
              </p>
            </div>
          )}
        </div>

        {/* Automatic Certificate Unlock Hint before Approval */}
        {canEdit && (
          <div className="px-3.5 sm:px-6 py-3.5 bg-[#12151A] border-t border-[#2B3139] flex items-center gap-2.5 text-xs text-[#848E9C]">
            <Award className="w-4 h-4 text-[#5E6673] shrink-0" />
            <span>
              Tu certificado oficial de participación en PDF e imagen se generará automáticamente en
              cuanto el equipo apruebe tu entrega.
            </span>
          </div>
        )}
      </div>

      {/* Screenshot Lightbox */}
      {zoomScreenshot && submission.screenshotDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa del pantallazo enviado"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomScreenshot(false)}
        >
          <div
            className="relative max-w-4xl w-full bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#2B3139] flex items-center justify-between">
              <span className="text-xs font-mono text-[#EAECEF]">
                Pantallazo adjunto · {submission.passCode}
              </span>
              <button
                type="button"
                onClick={() => setZoomScreenshot(false)}
                aria-label="Cerrar imagen"
                className="p-1.5 rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#0B0E11] flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={submission.screenshotDataUrl}
                alt="Pantallazo enviado por el participante"
                className="max-w-full max-h-[72vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
