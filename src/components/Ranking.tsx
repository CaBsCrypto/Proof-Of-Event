import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Gift,
  Medal,
  Trophy,
} from 'lucide-react';
import { subscribeRankings } from '@/src/lib/firestoreService';
import { formatQuotaOrPermissionError } from '@/src/lib/utils';
import type { RankingEntry } from '@/src/types';

interface RankingProps {
  currentEventSlug?: string;
  currentEventTitle?: string;
  currentUserId?: string | null;
}

type RankingScope = 'global' | 'event';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function ParticipantAvatar({
  name,
  photoUrl,
  size = 'md',
  highlight = false,
}: {
  name: string;
  photoUrl: string;
  size?: 'sm' | 'md';
  highlight?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'w-9 h-9 text-xs' : 'w-11 h-11 text-sm';

  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} rounded-full object-cover shrink-0 border ${
          highlight ? 'border-[#A3E635]' : 'border-[#242B35]'
        }`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dim} rounded-full shrink-0 flex items-center justify-center font-display font-bold border ${
        highlight
          ? 'bg-[#A3E635]/15 border-[#A3E635]/60 text-[#A3E635]'
          : 'bg-[#161B22] border-[#242B35] text-[#CBD5E1]'
      }`}
    >
      {getInitials(name)}
    </div>
  );
}

export function Ranking({
  currentEventSlug,
  currentEventTitle,
  currentUserId,
}: RankingProps) {
  const [entries, setEntries] = useState<RankingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<RankingScope>(currentEventSlug ? 'event' : 'global');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setScope(currentEventSlug ? 'event' : 'global');
  }, [currentEventSlug]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const unsub = subscribeRankings(
      (list) => {
        setEntries(list);
        setLoading(false);
      },
      (err) => {
        setError(formatQuotaOrPermissionError(err));
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const visibleEntries = useMemo(() => {
    if (scope === 'event' && currentEventSlug) {
      return entries.filter((e) => e.approvedEventIds.includes(currentEventSlug));
    }
    return entries;
  }, [entries, scope, currentEventSlug]);

  const totals = useMemo(() => {
    const totalApproved = visibleEntries.reduce((acc, e) => acc + e.approvedCount, 0);
    const maxApproved = visibleEntries[0]?.approvedCount ?? 1;
    return { totalApproved, maxApproved };
  }, [visibleEntries]);

  const myRankIndex = useMemo(() => {
    if (!currentUserId) return -1;
    return visibleEntries.findIndex((e) => e.userId === currentUserId);
  }, [visibleEntries, currentUserId]);

  const myEntry = myRankIndex >= 0 ? visibleEntries[myRankIndex] : null;
  const aboveEntry = myRankIndex > 0 ? visibleEntries[myRankIndex - 1] : null;
  const tasksToClimb =
    myEntry && aboveEntry ? Math.max(1, aboveEntry.approvedCount - myEntry.approvedCount + 1) : 0;

  const podium = visibleEntries.slice(0, 3);
  const rest = visibleEntries.slice(3);
  const displayedRest = showAll ? rest : rest.slice(0, 7);

  const eventCount = useMemo(() => {
    if (!currentEventSlug) return 0;
    return entries.filter((e) => e.approvedEventIds.includes(currentEventSlug)).length;
  }, [entries, currentEventSlug]);

  return (
    <section aria-labelledby="ranking-heading" className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
            <span className="text-[#A3E635] font-medium">Ranking en vivo</span>
            {!loading && visibleEntries.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {visibleEntries.length}{' '}
                  {visibleEntries.length === 1 ? 'participante' : 'participantes'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {totals.totalApproved}{' '}
                  {totals.totalApproved === 1 ? 'tarea aprobada' : 'tareas aprobadas'}
                </span>
              </>
            )}
          </div>
          <h2
            id="ranking-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#F3F5F7]"
          >
            Participantes más activos
          </h2>
          <p className="text-sm text-[#94A3B8]">
            {scope === 'event' && currentEventTitle
              ? `Builders con tarea aprobada en ${currentEventTitle}, ordenados por total de entregas validadas.`
              : 'Clasificación basada en tareas de Proof of Work aprobadas por el equipo organizador.'}
          </p>
        </div>

        {/* Scope Segmented Control (when embedded inside a specific event) */}
        {currentEventSlug && (
          <div
            role="tablist"
            aria-label="Alcance del ranking"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#11151B] border border-[#242B35] self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'event'}
              onClick={() => {
                setScope('event');
                setShowAll(false);
              }}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                scope === 'event'
                  ? 'bg-[#161B22] text-[#A3E635]'
                  : 'text-[#94A3B8] hover:text-[#F3F5F7]'
              }`}
            >
              Este evento ({eventCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'global'}
              onClick={() => {
                setScope('global');
                setShowAll(false);
              }}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                scope === 'global'
                  ? 'bg-[#161B22] text-[#A3E635]'
                  : 'text-[#94A3B8] hover:text-[#F3F5F7]'
              }`}
            >
              Global ({entries.length})
            </button>
          </div>
        )}
      </div>

      {/* Signed-in Attendee Position Strip */}
      {currentUserId && !loading && !error && (
        <div
          className={`rounded-2xl border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            myEntry
              ? 'bg-[#161B22] border-[#A3E635]/45'
              : 'bg-[#11151B] border-[#242B35]'
          }`}
        >
          {myEntry ? (
            <>
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="font-mono text-xl font-bold text-[#A3E635] tabular-nums shrink-0">
                  #{myRankIndex + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F3F5F7] truncate">
                    Tu posición actual · {myEntry.approvedCount}{' '}
                    {myEntry.approvedCount === 1 ? 'tarea aprobada' : 'tareas aprobadas'}
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    {myRankIndex === 0
                      ? 'Lideras el ranking en este momento. Sigue construyendo en las próximas jornadas.'
                      : `Te ${tasksToClimb === 1 ? 'falta' : 'faltan'} ${tasksToClimb} ${
                          tasksToClimb === 1 ? 'tarea aprobada' : 'tareas aprobadas'
                        } para superar el puesto #${myRankIndex}.`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-[#94A3B8] tabular-nums shrink-0">
                <span>
                  {myEntry.approvedEventIds.length}{' '}
                  {myEntry.approvedEventIds.length === 1 ? 'evento' : 'eventos'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#F3F5F7]">{myEntry.claimedCount} merch</span>
              </div>
            </>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#F3F5F7]">
                  Aún no figuras en{' '}
                  {scope === 'event' ? 'el ranking de este evento' : 'el ranking general'}
                </p>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Envía tu Proof of Work y consigue la aprobación del equipo para entrar al tablero.
                </p>
              </div>
              {scope === 'event' && entries.some((e) => e.userId === currentUserId) && (
                <button
                  type="button"
                  onClick={() => setScope('global')}
                  className="text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Ver mi puesto global →
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Body States */}
      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-36 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
            <div className="h-36 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
            <div className="h-36 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
          </div>
          <div className="h-32 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
        </div>
      ) : error ? (
        <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-6 flex items-start gap-3 text-sm text-[#FCA5A5]">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#EF4444]" />
          <div>
            <p className="font-medium text-[#F3F5F7]">No se pudo cargar el ranking</p>
            <p className="text-xs text-[#94A3B8] mt-1">{error}</p>
          </div>
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-8 text-center space-y-3">
          <Trophy className="w-8 h-8 text-[#64748B] mx-auto" />
          <div className="space-y-1">
            <p className="font-display text-base font-semibold text-[#F3F5F7]">
              {scope === 'event'
                ? 'Todavía no hay tareas aprobadas en este evento'
                : 'El ranking está esperando a los primeros builders'}
            </p>
            <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
              {scope === 'event'
                ? 'Sé el primero en completar tu entrega y recibir la validación para liderar la jornada.'
                : 'A medida que el equipo apruebe las entregas de Proof of Work, los participantes aparecerán aquí en tiempo real.'}
            </p>
          </div>
          {scope === 'event' && entries.length > 0 && (
            <button
              type="button"
              onClick={() => setScope('global')}
              className="inline-flex items-center justify-center px-4 py-2 min-h-[40px] rounded-xl border border-[#242B35] text-xs font-medium text-[#A3E635] hover:border-[#A3E635] transition-colors"
            >
              Ver ranking global ({entries.length})
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {podium.map((entry, index) => {
              const rank = index + 1;
              const isMe = Boolean(currentUserId && entry.userId === currentUserId);
              const pct = Math.max(
                14,
                Math.round((entry.approvedCount / Math.max(1, totals.maxApproved)) * 100)
              );

              const rankAccentClass =
                rank === 1
                  ? 'text-[#A3E635]'
                  : rank === 2
                    ? 'text-[#CBD5E1]'
                    : 'text-[#F59E0B]';

              const barColorClass =
                rank === 1
                  ? 'bg-[#A3E635]'
                  : rank === 2
                    ? 'bg-[#94A3B8]'
                    : 'bg-[#F59E0B]';

              return (
                <div
                  key={entry.userId}
                  className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-colors ${
                    isMe
                      ? 'bg-[#161B22] border-[#A3E635]/60'
                      : rank === 1
                        ? 'bg-[#13191F] border-[#A3E635]/35'
                        : 'bg-[#11151B] border-[#242B35]'
                  }`}
                >
                  {/* Rank & Medal Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {rank === 1 && <Trophy className="w-4 h-4 text-[#A3E635]" />}
                      {rank === 2 && <Award className="w-4 h-4 text-[#CBD5E1]" />}
                      {rank === 3 && <Medal className="w-4 h-4 text-[#F59E0B]" />}
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${rankAccentClass}`}
                      >
                        Puesto 0{rank}
                      </span>
                    </div>
                    {isMe && (
                      <span className="text-xs font-semibold text-[#A3E635]">Tú</span>
                    )}
                  </div>

                  {/* Participant Identity */}
                  <div className="flex items-center gap-3 min-w-0">
                    <ParticipantAvatar
                      name={entry.userName}
                      photoUrl={entry.userPhoto}
                      size="md"
                      highlight={rank === 1 || isMe}
                    />
                    <div className="min-w-0">
                      <p className="font-display text-base font-bold text-[#F3F5F7] truncate">
                        {entry.userName}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate mt-0.5">
                        {entry.lastEventTitle}
                      </p>
                    </div>
                  </div>

                  {/* Score & Proportional Progress */}
                  <div className="space-y-2.5 pt-3 border-t border-[#242B35]">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-2xl font-bold text-[#F3F5F7] tabular-nums">
                          {entry.approvedCount}
                        </span>
                        <span className="text-xs text-[#94A3B8]">
                          {entry.approvedCount === 1 ? 'aprobada' : 'aprobadas'}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                        <Gift className="w-3.5 h-3.5 text-[#64748B]" />
                        {entry.claimedCount} merch
                      </span>
                    </div>

                    <div
                      aria-hidden="true"
                      className="h-1.5 w-full rounded-full bg-[#1C232D] overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Remaining Standings (#4+) */}
          {rest.length > 0 && (
            <div className="bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#242B35] flex items-center justify-between text-xs text-[#94A3B8]">
                <span>Tabla general</span>
                <span className="font-mono tabular-nums">Tareas aprobadas</span>
              </div>

              <div className="divide-y divide-[#242B35]">
                {displayedRest.map((entry, idx) => {
                  const rank = idx + 4;
                  const isMe = Boolean(currentUserId && entry.userId === currentUserId);
                  const pct = Math.max(
                    10,
                    Math.round((entry.approvedCount / Math.max(1, totals.maxApproved)) * 100)
                  );

                  return (
                    <div
                      key={entry.userId}
                      className={`px-4 sm:px-5 py-3.5 min-h-[60px] flex items-center justify-between gap-4 transition-colors ${
                        isMe ? 'bg-[#161B22]' : 'hover:bg-[#141A22]'
                      }`}
                    >
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums w-7 shrink-0 ${
                            isMe ? 'text-[#A3E635]' : 'text-[#64748B]'
                          }`}
                        >
                          #{String(rank).padStart(2, '0')}
                        </span>

                        <ParticipantAvatar
                          name={entry.userName}
                          photoUrl={entry.userPhoto}
                          size="sm"
                          highlight={isMe}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="text-sm font-medium text-[#F3F5F7] truncate">
                              {entry.userName}
                            </p>
                            {isMe && (
                              <span className="text-xs font-semibold text-[#A3E635] shrink-0">
                                Tú
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#94A3B8] truncate mt-0.5">
                            {entry.lastEventTitle} · {entry.approvedEventIds.length}{' '}
                            {entry.approvedEventIds.length === 1 ? 'evento' : 'eventos'}
                          </p>
                        </div>
                      </div>

                      {/* Desktop proportional activity bar */}
                      <div className="hidden md:flex items-center w-36 shrink-0">
                        <div className="h-1.5 w-full rounded-full bg-[#1C232D] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isMe ? 'bg-[#A3E635]' : 'bg-[#475569]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {/* Metrics */}
                      <div className="flex items-center gap-3 shrink-0 text-right">
                        <div className="flex items-center gap-1.5 font-mono text-sm font-semibold text-[#F3F5F7] tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#A3E635]" />
                          <span>{entry.approvedCount}</span>
                        </div>
                        <span className="hidden sm:inline font-mono text-xs text-[#64748B] tabular-nums w-16">
                          {entry.claimedCount} merch
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {rest.length > 7 && (
                <div className="px-5 py-3 border-t border-[#242B35] bg-[#0D1116] flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#A3E635] transition-colors min-h-[36px] px-3"
                  >
                    {showAll ? (
                      <>
                        <ChevronUp className="w-4 h-4" />
                        Mostrar menos
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4" />
                        Ver todos los participantes ({visibleEntries.length})
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
