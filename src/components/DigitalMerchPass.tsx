import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gift,
  Github,
  Globe,
  Pencil,
  Star,
} from 'lucide-react';
import { QrCodeDisplay } from '@/src/components/QrCodeDisplay';
import { formatDateTime } from '@/src/lib/utils';
import type { Submission } from '@/src/types';
import { STATUS_META } from '@/src/types';

interface DigitalMerchPassProps {
  submission: Submission;
  onEdit?: () => void;
}

export function DigitalMerchPass({ submission, onEdit }: DigitalMerchPassProps) {
  const statusInfo = STATUS_META[submission.status];
  const canEdit =
    submission.status === 'pending' || submission.status === 'changes_requested';
  const showVerificationQr = submission.status === 'approved';
  const qrPayload = `POWPASS:${submission.eventId}:${submission.passCode}`;

  return (
    <div className="bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden">
      {/* Pass Header */}
      <div className="p-5 sm:p-6 border-b border-[#242B35] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>Pase digital Proof of Work</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{submission.passCode}</span>
          </div>
          <div className={`flex items-center gap-2.5 text-base sm:text-lg font-display font-semibold ${statusInfo.textClass}`}>
            {submission.status === 'pending' && <Clock className="w-5 h-5 shrink-0" />}
            {submission.status === 'changes_requested' && (
              <AlertCircle className="w-5 h-5 shrink-0" />
            )}
            {submission.status === 'approved' && (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            )}
            {submission.status === 'merch_claimed' && (
              <Gift className="w-5 h-5 shrink-0" />
            )}
            <span>{statusInfo.label}</span>
          </div>
          <p className="text-sm text-[#9CA3AF] leading-relaxed">
            {statusInfo.description}
          </p>
        </div>

        {canEdit && onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#161B22] border border-[#2D3643] text-sm font-medium text-[#F3F5F7] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors whitespace-nowrap shrink-0"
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
        <div className="px-5 sm:px-6 py-4 bg-[#161B22] border-b border-[#242B35]">
          <p className="text-xs font-medium text-[#94A3B8] mb-1">
            Nota del equipo organizador
          </p>
          <p className="text-sm text-[#F3F5F7] leading-relaxed">
            {submission.adminNote}
          </p>
        </div>
      )}

      {/* Main Credential Body */}
      <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className={showVerificationQr ? 'md:col-span-7 space-y-5' : 'md:col-span-12 space-y-5'}>
          {/* Attendee + Merch Identity */}
          <div className="flex items-center gap-3.5">
            {submission.userPhoto ? (
              <img
                src={submission.userPhoto}
                alt={submission.userName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border border-[#242B35]"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#161B22] border border-[#242B35] flex items-center justify-center font-display font-semibold text-sm text-[#A3E635]">
                {submission.userName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-base font-semibold text-[#F3F5F7] truncate">
                {submission.userName}
              </p>
              <p className="text-xs text-[#94A3B8] truncate">{submission.userEmail}</p>
            </div>
          </div>

          {/* Code & Reward Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#242B35]">
            <div>
              <p className="text-xs text-[#94A3B8] mb-1">Código de verificación</p>
              <p className="font-mono text-2xl font-semibold tracking-wider text-[#F3F5F7] tabular-nums">
                {submission.passCode}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#94A3B8] mb-1">Merch asignada</p>
              <p className="text-sm font-medium text-[#F3F5F7] leading-snug">
                {submission.merchName}
              </p>
              <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                {submission.eventTitle}
              </p>
            </div>
          </div>

          {/* Submitted Proof Summary */}
          <div className="space-y-2.5 pt-4 border-t border-[#242B35]">
            <p className="text-xs text-[#94A3B8]">Evidencia enviada</p>
            <div className="flex flex-wrap gap-3">
              <a
                href={submission.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors max-w-full"
              >
                <Github className="w-4 h-4 text-[#94A3B8] shrink-0" />
                <span className="truncate max-w-[220px]">Repositorio GitHub</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              </a>
              <a
                href={submission.deployUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors max-w-full"
              >
                <Globe className="w-4 h-4 text-[#94A3B8] shrink-0" />
                <span className="truncate max-w-[220px]">Despliegue en vivo</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8] pt-1">
              <span className="inline-flex items-center gap-1 text-[#F3F5F7] font-mono tabular-nums">
                <Star className="w-3.5 h-3.5 text-[#A3E635] fill-[#A3E635]" />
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

        {/* High-Contrast Stand Verification QR (unlocked once approved) */}
        {showVerificationQr && (
          <div className="md:col-span-5 flex flex-col items-center justify-center p-5 rounded-xl bg-[#090B0E] border border-[#242B35] text-center space-y-3">
            <QrCodeDisplay
              value={qrPayload}
              size={180}
              label={`Código de canje ${submission.passCode}`}
            />
            <div>
              <p className="text-xs font-medium text-[#A3E635]">
                Presenta este pase en el stand
              </p>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                El staff validará tu código {submission.passCode}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Automatic Certificate Unlock Hint before Approval */}
      {canEdit && (
        <div className="px-5 sm:px-6 py-3.5 bg-[#0C0F14] border-t border-[#242B35] flex items-center gap-2.5 text-xs text-[#94A3B8]">
          <Award className="w-4 h-4 text-[#64748B] shrink-0" />
          <span>
            Tu certificado oficial de participación en PDF e imagen se generará automáticamente en
            cuanto el equipo apruebe tus tareas.
          </span>
        </div>
      )}
    </div>
  );
}
