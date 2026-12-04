import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Dices,
  Gift,
  Loader2,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useToast } from '@/src/components/Toast';
import {
  computeEventInventory,
  drawRaffleWinners,
  getWaitlistParticipants,
  revokeRaffleWinner,
  selectExtraWinner,
  updateSubmissionAward,
  type RaffleDrawWinner,
} from '@/src/lib/firestoreService';
import { formatDateTime, formatQuotaOrPermissionError } from '@/src/lib/utils';
import type { EventItem, MerchItemType, Submission } from '@/src/types';
import { formatAssignedReward, SHIRT_SIZES } from '@/src/types';

interface MerchRafflePanelProps {
  event: EventItem;
  submissions: Submission[];
  onGoToStandWithCode: (passCode: string) => void;
  onEditEvent: () => void;
}

export function MerchRafflePanel({
  event,
  submissions,
  onGoToStandWithCode,
  onEditEvent,
}: MerchRafflePanelProps) {
  const { showToast } = useToast();

  const [drawing, setDrawing] = useState(false);
  const [rollingName, setRollingName] = useState<string | null>(null);
  const [lastRevealed, setLastRevealed] = useState<RaffleDrawWinner[]>([]);
  const [busySubId, setBusySubId] = useState<string | null>(null);

  const inventory = useMemo(
    () => computeEventInventory(event, submissions),
    [event, submissions]
  );

  const speedChampions = useMemo(
    () =>
      submissions
        .filter(
          (s) =>
            (s.status === 'approved' || s.status === 'merch_claimed') &&
            s.awardTier === 'speed_champion'
        )
        .sort((a, b) => (a.awardRank || 999) - (b.awardRank || 999)),
    [submissions]
  );

  const waitlist = useMemo(
    () => getWaitlistParticipants(event, submissions),
    [event, submissions]
  );

  const raffleWinners = useMemo(
    () =>
      submissions
        .filter(
          (s) =>
            (s.status === 'approved' || s.status === 'merch_claimed') &&
            s.awardTier === 'raffle_winner'
        )
        .sort((a, b) => {
          const aMs = a.reviewedAt?.toMillis() ?? 0;
          const bMs = b.reviewedAt?.toMillis() ?? 0;
          return bMs - aMs;
        }),
    [submissions]
  );

  const canDrawFromStockCount = useMemo(() => {
    if (waitlist.length === 0) return 0;
    if (inventory.hasItemizedStock) {
      return Math.min(waitlist.length, inventory.totalRemaining);
    }
    if (inventory.totalStock > 0) {
      return Math.min(waitlist.length, inventory.totalRemaining);
    }
    return waitlist.length;
  }, [waitlist.length, inventory]);

  const runSpinAnimation = async (steps: number) => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!reducedMotion && waitlist.length > 0) {
      for (let i = 0; i < steps; i += 1) {
        const pick = waitlist[Math.floor(Math.random() * waitlist.length)];
        setRollingName(pick.userName);
        await new Promise((r) => window.setTimeout(r, 70 + i * 10));
      }
    }
  };

  const handleSelectExtraWinner = async () => {
    if (drawing || waitlist.length === 0) return;
    setDrawing(true);
    setLastRevealed([]);

    try {
      await runSpinAnimation(14);
      const winner = await selectExtraWinner(event, submissions);
      setRollingName(null);

      if (winner) {
        setLastRevealed([winner]);
        const rewardLabel = formatAssignedReward(
          winner.awardedItem,
          winner.submission.shirtSize,
          event.merchName
        );
        showToast(
          `¡Ganador Extra seleccionado! ${winner.submission.userName} (${winner.submission.passCode}) — ${rewardLabel}.`,
          'success'
        );
      } else {
        showToast('No hay participantes en espera para sortear.', 'info');
      }
    } catch (err) {
      setRollingName(null);
      showToast(formatQuotaOrPermissionError(err), 'error');
    } finally {
      setDrawing(false);
    }
  };

  const runBatchDraw = async (count: number) => {
    if (drawing || canDrawFromStockCount <= 0) return;
    setDrawing(true);
    setLastRevealed([]);

    try {
      await runSpinAnimation(10);
      const winners = await drawRaffleWinners(event, submissions, count);
      setRollingName(null);
      setLastRevealed(winners);

      if (winners.length === 1) {
        const w = winners[0];
        const rewardLabel = formatAssignedReward(
          w.awardedItem,
          w.submission.shirtSize,
          event.merchName
        );
        showToast(
          `¡Ganador sorteado! ${w.submission.userName} (${w.submission.passCode}) — ${rewardLabel}.`,
          'success'
        );
      } else if (winners.length > 1) {
        showToast(
          `Sorteo completado: ${winners.length} ganadores desbloqueados con pase listo para el stand.`,
          'success'
        );
      } else {
        showToast('No hay stock restante o participantes en espera para sortear.', 'info');
      }
    } catch (err) {
      setRollingName(null);
      showToast(formatQuotaOrPermissionError(err), 'error');
    } finally {
      setDrawing(false);
    }
  };

  const handleRevokeWinner = async (sub: Submission) => {
    if (sub.status === 'merch_claimed') return;
    setBusySubId(sub.id);
    try {
      await revokeRaffleWinner(sub.id, event);
      showToast(
        `${sub.userName} volvió al bombo de la lotería y su ítem regresó al stock disponible.`,
        'info'
      );
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    } finally {
      setBusySubId(null);
    }
  };

  const handleSwitchItem = async (sub: Submission, nextItem: MerchItemType) => {
    if (sub.status === 'merch_claimed' || sub.awardedItem === nextItem) return;
    setBusySubId(sub.id);
    try {
      await updateSubmissionAward(sub.id, {
        awardTier: sub.awardTier,
        awardedItem: nextItem,
        event,
      });
      showToast(
        `Premio actualizado para ${sub.userName}: ${nextItem === 'polera' ? 'Polera' : 'Bolsa'}.`,
        'success'
      );
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    } finally {
      setBusySubId(null);
    }
  };

  return (
    <section className="space-y-6">
      {/* Header & Stock Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#EAECEF]">
            Lotería Interna y Stock de Merch
          </h2>
          <p className="text-sm text-[#848E9C] mt-0.5">
            Control en vivo de poleras, bolsas, ganadores por velocidad y sorteo entre entregas
            validadas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/?view=simulacion"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[#474D57] px-3.5 py-2 text-xs font-semibold text-[#F0B90B] hover:border-[#F0B90B] transition-colors"
          >
            Probar simulación
            <span className="sr-only"> (abre en una pestaña nueva)</span>
          </a>
          <button
            type="button"
            onClick={onEditEvent}
            className="px-3.5 py-2 min-h-[44px] rounded-xl border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors"
          >
            Ajustar stock y reglas
          </button>
        </div>
      </div>

      {/* Live Inventory KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#848E9C]">
            <span>Poleras disponibles</span>
            <Shirt className="w-4 h-4 text-[#F0B90B]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#EAECEF] tabular-nums">
            {inventory.shirtRemaining}
            <span className="text-sm font-normal text-[#5E6673]"> / {inventory.shirtTotal}</span>
          </p>
          <p className="text-[11px] text-[#848E9C] font-mono tabular-nums">
            {inventory.shirtAssigned} asignadas · {inventory.shirtClaimed} entregadas
          </p>
        </div>

        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#848E9C]">
            <span>Bolsas disponibles</span>
            <ShoppingBag className="w-4 h-4 text-[#F0B90B]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#EAECEF] tabular-nums">
            {inventory.bagRemaining}
            <span className="text-sm font-normal text-[#5E6673]"> / {inventory.bagTotal}</span>
          </p>
          <p className="text-[11px] text-[#848E9C] font-mono tabular-nums">
            {inventory.bagAssigned} asignadas · {inventory.bagClaimed} entregadas
          </p>
        </div>

        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#848E9C]">
            <span>Cupo por velocidad</span>
            <Zap className="w-4 h-4 text-[#F0B90B]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#F0B90B] tabular-nums">
            {inventory.speedSlotsUsed}
            <span className="text-sm font-normal text-[#5E6673]">
              {' '}
              / {inventory.speedSlotsTotal}
            </span>
          </p>
          <p className="text-[11px] text-[#848E9C]">
            {inventory.speedSlotsRemaining > 0
              ? `${inventory.speedSlotsRemaining} puesto directo abierto`
              : 'Elección directa completada'}
          </p>
        </div>

        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#848E9C]">
            <span>Lista en espera</span>
            <Dices className="w-4 h-4 text-[#0ECB81]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#0ECB81] tabular-nums">
            {waitlist.length}
          </p>
          <p className="text-[11px] text-[#848E9C] font-mono tabular-nums">
            {inventory.raffleWinnersCount} ganadores extra/sorteo
          </p>
        </div>
      </div>

      {/* Size Demand Bar (when shirts are configured) */}
      {inventory.shirtTotal > 0 && (
        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-[#848E9C] font-medium">
            Tallas solicitadas (aprobados + lotería):
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            {SHIRT_SIZES.map((sz) => (
              <span key={sz} className="text-[#EAECEF]">
                <span className="text-[#848E9C]">{sz}:</span> {inventory.sizeDemand[sz]}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Automatic Waitlist & Random Extra Winner Stage */}
      <div className="bg-[#181A20] border border-[#2B3139] border-t-2 border-t-[#F0B90B] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F0B90B]">
              <Dices className="w-4 h-4" />
              <span>Lista automática en espera · Sorteo aleatorio</span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#EAECEF]">
              Participantes en espera (reto completado sin merch directa)
            </h3>
            <p className="text-xs text-[#848E9C] leading-relaxed max-w-xl">
              Esta lista se genera automáticamente con quienes aprobaron el reto y no alcanzaron el
              cupo directo. Usa <strong className="text-[#EAECEF]">Seleccionar Ganador Extra</strong>{' '}
              para elegir al azar a un ganador y activar su pase QR en tiempo real
              {inventory.totalStock > 0 && inventory.totalRemaining === 0
                ? ' (el stock nominal llegó a 0, pero puedes asignar un cupo extra).'
                : '.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={drawing || waitlist.length === 0}
              onClick={() => void handleSelectExtraWinner()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-40"
            >
              {drawing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              Seleccionar Ganador Extra
            </button>

            {canDrawFromStockCount > 1 && (
              <button
                type="button"
                disabled={drawing}
                onClick={() => void runBatchDraw(canDrawFromStockCount)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#3B424D] bg-[#1E2329] text-sm font-medium text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap disabled:opacity-40"
              >
                <Dices className="w-4 h-4" />
                Sortear stock ({canDrawFromStockCount})
              </button>
            )}
          </div>
        </div>

        {/* Live Roulette Reveal Display */}
        {rollingName && (
          <div className="rounded-xl bg-[#0B0E11] border border-[#F0B90B]/60 p-6 text-center space-y-1.5">
            <p className="text-xs font-mono text-[#F0B90B] uppercase tracking-wider">
              Seleccionando Ganador Extra de la lista en espera...
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-[#EAECEF]">
              {rollingName}
            </p>
          </div>
        )}

        {!rollingName && lastRevealed.length > 0 && (
          <div className="rounded-xl bg-[#0B0E11] border border-[#0ECB81]/50 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#0ECB81]">
                <Trophy className="w-4 h-4" />
                {lastRevealed.length === 1
                  ? '¡Ganador Extra seleccionado!'
                  : `${lastRevealed.length} ganadores seleccionados en este sorteo`}
              </span>
              <button
                type="button"
                onClick={() => setLastRevealed([])}
                className="text-xs text-[#848E9C] hover:text-[#EAECEF]"
              >
                Ocultar
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {lastRevealed.map((w) => (
                <div
                  key={w.submission.id}
                  className="p-3.5 rounded-xl bg-[#181A20] border border-[#2B3139] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#EAECEF] truncate">
                      {w.submission.userName}
                    </p>
                    <p className="text-xs text-[#848E9C] font-mono tabular-nums">
                      {w.submission.passCode} ·{' '}
                      <span className="text-[#F0B90B]">
                        {formatAssignedReward(w.awardedItem, w.submission.shirtSize, event.merchName)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGoToStandWithCode(w.submission.passCode)}
                    className="px-3 py-1.5 min-h-[34px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0"
                  >
                    Entregar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Automatic Waitlist Roster */}
        {waitlist.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-xs text-[#848E9C]">
            No hay participantes en espera todavía. Cuando apruebes entregas adicionales que no
            alcancen merch directa (tras el ganador por velocidad o al agotarse el stock), aparecerán
            aquí automáticamente listos para el sorteo.
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#848E9C]">
              <span>Participantes en espera (reto completado y validado)</span>
              <span className="font-mono tabular-nums">
                {waitlist.length} {waitlist.length === 1 ? 'participante' : 'participantes'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {waitlist.map((sub) => (
                <div
                  key={sub.id}
                  className="px-3.5 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-medium text-[#EAECEF] truncate">{sub.userName}</p>
                      <span className="text-[10px] font-medium text-[#F0B90B] shrink-0">
                        En espera
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-[#848E9C] tabular-nums truncate">
                      {sub.passCode}
                      {sub.merchPreference
                        ? ` · Pref: ${sub.merchPreference === 'polera' ? `Polera${sub.shirtSize ? ` ${sub.shirtSize}` : ''}` : 'Bolsa'}`
                        : ''}
                    </p>
                    <p className="text-[10px] text-[#5E6673] truncate">
                      Validado {formatDateTime(sub.reviewedAt ?? sub.createdAt)}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#5E6673] tabular-nums shrink-0">
                    #{sub.awardRank || '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Speed Champions & Raffle Winners Roster */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Speed Champions */}
        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#2B3139] flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-display font-semibold text-[#EAECEF]">
              <Zap className="w-4 h-4 text-[#F0B90B]" />
              Ganadores por velocidad
            </span>
            <span className="font-mono text-xs text-[#848E9C] tabular-nums">
              {speedChampions.length}/{inventory.speedSlotsTotal}
            </span>
          </div>

          {speedChampions.length === 0 ? (
            <p className="p-5 text-xs text-[#848E9C]">
              El primer asistente cuya entrega apruebes ganará automáticamente su elección directa
              de Bolsa o Polera.
            </p>
          ) : (
            <div className="divide-y divide-[#2B3139]">
              {speedChampions.map((sub) => (
                <div key={sub.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#F0B90B] tabular-nums">
                        #{sub.awardRank || 1}
                      </span>
                      <p className="text-sm font-semibold text-[#EAECEF] truncate">
                        {sub.userName}
                      </p>
                    </div>
                    <p className="text-xs font-mono text-[#848E9C] tabular-nums">
                      {sub.passCode} ·{' '}
                      <span className="text-[#EAECEF]">
                        {formatAssignedReward(sub.awardedItem, sub.shirtSize, event.merchName)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {sub.status === 'approved' && inventory.hasItemizedStock && (
                      <button
                        type="button"
                        disabled={busySubId === sub.id}
                        onClick={() =>
                          void handleSwitchItem(
                            sub,
                            sub.awardedItem === 'bolsa' ? 'polera' : 'bolsa'
                          )
                        }
                        className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-[#2B3139] text-[11px] font-medium text-[#B7BDC6] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap"
                      >
                        Cambiar a {sub.awardedItem === 'bolsa' ? 'Polera' : 'Bolsa'}
                      </button>
                    )}
                    {sub.status === 'merch_claimed' ? (
                      <span className="inline-flex items-center gap-1 text-xs text-[#0ECB81] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Entregada
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onGoToStandWithCode(sub.passCode)}
                        className="px-3 py-1.5 min-h-[34px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap"
                      >
                        Entregar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Raffle Winners */}
        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#2B3139] flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-display font-semibold text-[#EAECEF]">
              <Gift className="w-4 h-4 text-[#0ECB81]" />
              Ganadores de la Lotería Interna
            </span>
            <span className="font-mono text-xs text-[#848E9C] tabular-nums">
              {raffleWinners.length}
            </span>
          </div>

          {raffleWinners.length === 0 ? (
            <p className="p-5 text-xs text-[#848E9C]">
              Cuando ejecutes el sorteo, los ganadores aparecerán aquí con su prenda asignada y
              acceso directo al stand.
            </p>
          ) : (
            <div className="divide-y divide-[#2B3139] max-h-80 overflow-y-auto">
              {raffleWinners.map((sub) => (
                <div key={sub.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-[#EAECEF] truncate">{sub.userName}</p>
                    <p className="text-xs font-mono text-[#848E9C] tabular-nums">
                      {sub.passCode} ·{' '}
                      <span className="text-[#0ECB81]">
                        {formatAssignedReward(sub.awardedItem, sub.shirtSize, event.merchName)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {sub.status === 'merch_claimed' ? (
                      <span className="inline-flex items-center gap-1 text-xs text-[#0ECB81] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Entregada
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busySubId === sub.id}
                          onClick={() => void handleRevokeWinner(sub)}
                          title="Devolver al sorteo si no se presentó en el stand"
                          className="p-2 min-h-[34px] rounded-lg border border-[#2B3139] text-[#848E9C] hover:text-[#FCA5A5] hover:border-[#F6465D] transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onGoToStandWithCode(sub.passCode)}
                          className="px-3 py-1.5 min-h-[34px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap"
                        >
                          Entregar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
