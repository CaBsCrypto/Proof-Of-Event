import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Github,
  Loader2,
  MapPin,
  Search,
  Trophy,
  Zap,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { getPublicCertificateByPassCode } from '@/src/lib/firestoreService';
import { formatDateTime } from '@/src/lib/utils';
import type { CertificateRecord } from '@/src/types';
import { AWARD_TIER_META } from '@/src/types';

interface CertificateVerificationViewProps {
  initialPassCode: string;
  onNavigateHome: () => void;
  onVerifyAnother: (passCode: string) => void;
}

export function CertificateVerificationView({
  initialPassCode,
  onNavigateHome,
  onVerifyAnother,
}: CertificateVerificationViewProps) {
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<CertificateRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchCode, setSearchCode] = useState(initialPassCode);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSearchCode(initialPassCode);

    void getPublicCertificateByPassCode(initialPassCode)
      .then((found) => {
        if (!active) return;
        setRecord(found);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError('No se pudo consultar el registro público de certificados en este momento.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialPassCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchCode.trim().toUpperCase();
    if (!cleaned) return;
    onVerifyAnother(cleaned);
  };

  return (
    <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex flex-col">
      <header className="sticky top-0 z-30 h-14 bg-[#0B0E11]/95 backdrop-blur-md border-b border-[#2B3139]">
        <div className="max-w-4xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#EAECEF] hover:text-[#F0B90B] transition-colors whitespace-nowrap min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4 text-[#848E9C]" />
            <BrandMark className="w-5 h-5 shrink-0" />
            <span>PoW Pass</span>
          </button>
          <span className="text-xs font-mono text-[#848E9C] tabular-nums">
            Verificador oficial
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        {loading ? (
          <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-10 flex items-center justify-center gap-3 text-sm text-[#848E9C]">
            <Loader2 className="w-4 h-4 animate-spin text-[#F0B90B]" />
            Verificando autenticidad del certificado...
          </div>
        ) : error ? (
          <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-[#F6465D]">
              <AlertCircle className="w-5 h-5" />
              <h1 className="font-display text-lg font-bold text-[#EAECEF]">
                Error de verificación
              </h1>
            </div>
            <p className="text-sm text-[#848E9C]">{error}</p>
          </div>
        ) : !record ? (
          <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-[#F6465D]">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h1 className="font-display text-xl font-bold text-[#EAECEF]">
                Certificado no encontrado
              </h1>
            </div>
            <p className="text-sm text-[#848E9C] leading-relaxed">
              El código <span className="font-mono text-[#EAECEF]">{initialPassCode}</span> no
              figura en el registro público de certificados aprobados. Verifica que el código esté
              bien escrito o que el organizador ya haya aprobado la entrega.
            </p>
          </div>
        ) : (
          <article className="bg-[#181A20] border border-[#2B3139] border-t-2 border-t-[#0ECB81] rounded-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-[#2B3139] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#12151A]">
              <div className="flex items-center gap-2.5 text-[#0ECB81]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span className="font-display text-base font-bold">
                  Certificado auténtico verificado
                </span>
              </div>
              <span className="font-mono text-xs text-[#F0B90B] tabular-nums">
                CÓDIGO · {record.passCode}
              </span>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <p className="text-xs text-[#848E9C]">Titular verificado</p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#EAECEF]">
                  {record.participantName}
                </h1>
                {record.awardTier === 'speed_champion' && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F0B90B] pt-1">
                    <Zap className="w-3.5 h-3.5" />
                    Ganador por velocidad #{record.awardRank || 1} · Proof of Work validado
                  </p>
                )}
                {record.awardTier === 'raffle_winner' && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0ECB81] pt-1">
                    <Trophy className="w-3.5 h-3.5" />
                    {AWARD_TIER_META.raffle_winner.label}
                  </p>
                )}
              </div>

              <div className="pt-5 border-t border-[#2B3139] space-y-2">
                <p className="text-xs text-[#848E9C]">Evento completado</p>
                <p className="font-display text-xl font-bold text-[#F0B90B]">
                  {record.eventTitle}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#848E9C]">
                  {record.eventDate && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {record.eventDate}
                    </span>
                  )}
                  {record.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {record.location}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-5 border-t border-[#2B3139] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <p className="text-[#848E9C]">Fecha de validación</p>
                  <p className="text-sm font-medium text-[#EAECEF]">
                    {formatDateTime(record.issuedAt)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[#848E9C]">Estado oficial</p>
                  <p className="text-sm font-medium text-[#0ECB81] inline-flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    Proof of Work aprobado
                  </p>
                </div>
              </div>

              {record.githubUrl && (
                <div className="pt-5 border-t border-[#2B3139]">
                  <a
                    href={record.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-xs font-mono text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors"
                  >
                    <Github className="w-4 h-4 shrink-0" />
                    <span className="truncate max-w-xs sm:max-w-md">{record.githubUrl}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}
            </div>
          </article>
        )}

        {/* Verify Another Code */}
        <form
          onSubmit={handleSubmit}
          className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5E6673] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="Verificar otro código (ej. POW-7X3K9A)"
              className="w-full pl-9 pr-3 py-2.5 min-h-[42px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap"
          >
            Verificar código
          </button>
        </form>
      </main>
    </div>
  );
}
