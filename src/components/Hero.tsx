import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Dices,
  Gift,
  Timer,
  Zap,
} from 'lucide-react';
import type { EventItem } from '@/src/types';
import { MERCH_BANNER_IMAGE } from '@/src/types';

interface PortalHeroProps {
  variant: 'portal';
  featuredEvent?: EventItem | null;
  codeInput: string;
  onCodeInputChange: (value: string) => void;
  onJumpToEvent: (e: React.FormEvent) => void;
  onOpenFeaturedEvent?: (slug: string) => void;
  userEmail?: string | null;
  userRoleLabel?: string;
  userRoleTextClass?: string;
  authError?: string | null;
}

interface EventHeroProps {
  variant: 'event';
  event: EventItem;
  hasSubmission: boolean;
  onStartSubmission?: () => void;
}

export type HeroProps = PortalHeroProps | EventHeroProps;

function formatStockMetric(event?: EventItem | null): { value: string; caption: string } {
  if (!event) {
    return {
      value: 'Edición limitada',
      caption: 'Stock controlado en vivo por cada sesión',
    };
  }

  const hasItemized = event.shirtStock > 0 || event.bagStock > 0;
  if (hasItemized) {
    const parts: string[] = [];
    if (event.shirtStock > 0) {
      parts.push(`${event.shirtStock} ${event.shirtStock === 1 ? 'polera' : 'poleras'}`);
    }
    if (event.bagStock > 0) {
      parts.push(`${event.bagStock} ${event.bagStock === 1 ? 'bolsa' : 'bolsas'}`);
    }
    return {
      value: parts.join(' · '),
      caption: event.merchName || 'Entrega verificada sin duplicados',
    };
  }

  if (event.merchStock > 0) {
    return {
      value: `${event.merchStock} ${event.merchStock === 1 ? 'unidad' : 'unidades'}`,
      caption: event.merchName || 'Entrega verificada sin duplicados',
    };
  }

  return {
    value: 'Edición limitada',
    caption: event.merchName || 'Control exacto en el stand',
  };
}

export function Hero(props: HeroProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (props.variant === 'event') {
    const { event, hasSubmission, onStartSubmission } = props;
    const speedSlots = event.speedWinnersCount > 0 ? event.speedWinnersCount : 1;
    const stockMetric = formatStockMetric(event);
    const isClosed = event.status !== 'active';

    return (
      <section
        aria-label="Narrativa carrera contra el tiempo"
        className="rounded-2xl border border-[#2B3139] border-t-2 border-t-[#F0B90B] bg-[#181A20] overflow-hidden"
      >
        <div className="bnb-hero-grid px-6 py-6 sm:px-8 sm:py-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3.5 max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#F0B90B]">
              <Timer className="w-4 h-4 shrink-0" />
              <span>
                Carrera contra el tiempo · PoW Pass
                <span className="text-[#5E6673] mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className={isClosed ? 'text-[#F6465D]' : 'text-[#0ECB81]'}>
                  {isClosed ? 'Envíos cerrados' : 'Envíos abiertos'}
                </span>
              </span>
            </p>

            <h1 className="font-display text-[clamp(1.75rem,3.3vw,2.65rem)] font-bold tracking-tight text-[#EAECEF] leading-[1.08]">
              Sé de los más rápidos y{' '}
              <span className="text-[#F0B90B]">asegura tu merch garantizada.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#B7BDC6] leading-relaxed">
              Cada minuto cuenta en <span className="text-[#EAECEF] font-medium">{event.title}</span>.{' '}
              {speedSlots === 1
                ? 'El primer builder en completar y validar su Proof of Work elige su merch directa al instante;'
                : `Los ${speedSlots} builders más rápidos en completar y validar su Proof of Work obtienen merch garantizada al instante;`}{' '}
              todos los demás que terminen el reto ingresan automáticamente al sorteo interno por el
              stock restante.
            </p>
          </div>

          {onStartSubmission && (!isClosed || hasSubmission) && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={onStartSubmission}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0"
              >
                {hasSubmission ? 'Ver mi estado y pase' : 'Enviar mi Proof of Work'}
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Hairline-divided 3-column race telemetry strip */}
        <div className="border-t border-[#2B3139] bg-[#0B0E11]/70 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#2B3139]">
          <div className="px-6 py-4 flex items-start gap-3">
            <Zap className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs text-[#848E9C]">Merch garantizada por velocidad</p>
              <p className="font-mono text-sm sm:text-base font-bold text-[#F0B90B] tabular-nums mt-0.5">
                {speedSlots === 1 ? 'Top 1 más rápido' : `Top ${speedSlots} más rápidos`}
              </p>
              <p className="text-xs text-[#848E9C] mt-0.5">
                Elección directa de premio en el stand
              </p>
            </div>
          </div>

          <div className="px-6 py-4 flex items-start gap-3">
            <Gift className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs text-[#848E9C]">Stock oficial del evento</p>
              <p className="font-mono text-sm sm:text-base font-bold text-[#EAECEF] tabular-nums mt-0.5 truncate">
                {stockMetric.value}
              </p>
              <p className="text-xs text-[#848E9C] mt-0.5 truncate">{stockMetric.caption}</p>
            </div>
          </div>

          <div className="px-6 py-4 flex items-start gap-3">
            <Dices className="w-4 h-4 text-[#0ECB81] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs text-[#848E9C]">Resto de finalistas validados</p>
              <p className="font-mono text-sm sm:text-base font-bold text-[#0ECB81] tabular-nums mt-0.5">
                {event.raffleEnabled ? 'Sorteo interno automático' : 'Pase + certificado oficial'}
              </p>
              <p className="text-xs text-[#848E9C] mt-0.5">
                {event.raffleEnabled
                  ? 'Ingreso directo a la lista en espera'
                  : 'Validación verificable con código único'}
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Portal Hero Variant
  const {
    featuredEvent,
    codeInput,
    onCodeInputChange,
    onJumpToEvent,
    onOpenFeaturedEvent,
    userEmail,
    userRoleLabel,
    userRoleTextClass,
    authError,
  } = props;

  const speedSlots =
    featuredEvent && featuredEvent.speedWinnersCount > 0 ? featuredEvent.speedWinnersCount : 1;
  const stockMetric = formatStockMetric(featuredEvent);
  const hasFeaturedCta = Boolean(featuredEvent && onOpenFeaturedEvent);

  return (
    <section aria-label="Presentación PoW Pass" className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left Narrative + Primary Action Column */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-8">
          <div className="space-y-5">
            <p className="inline-flex items-center gap-2 text-sm font-medium text-[#F0B90B]">
              <Timer className="w-4 h-4 shrink-0" />
              <span>Carrera contra el tiempo · Proof of Work en vivo</span>
            </p>

            <h1 className="font-display text-[clamp(2.25rem,4.3vw,3.5rem)] font-bold tracking-tight text-[#EAECEF] leading-[1.06]">
              Completa el reto primero.{' '}
              <span className="text-[#F0B90B]">Asegura tu merch.</span>
            </h1>

            <p className="text-base text-[#B7BDC6] leading-relaxed max-w-xl">
              PoW Pass convierte cada taller o charla en una carrera contra el reloj: sube tu
              evidencia técnica cuanto antes.{' '}
              <span className="text-[#EAECEF] font-medium">
                Solo los más rápidos en ser validados obtienen merch garantizada
              </span>{' '}
              para retirar en el stand, mientras que todos los demás que completen el desafío entran
              automáticamente al sorteo interno por el stock restante.
            </p>
          </div>

          <div className="space-y-4">
            {hasFeaturedCta && featuredEvent && onOpenFeaturedEvent && (
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenFeaturedEvent(featuredEvent.slug)}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0"
                >
                  Entrar al reto en vivo
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="min-w-0 text-xs text-[#848E9C]">
                  <p className="text-[#EAECEF] font-medium truncate">{featuredEvent.title}</p>
                  <p className="font-mono text-[#848E9C] tabular-nums">{stockMetric.value}</p>
                </div>
              </div>
            )}

            {/* Direct Slug / Code Jumper */}
            <form onSubmit={onJumpToEvent} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => onCodeInputChange(e.target.value)}
                placeholder="Ingresa el código o enlace del evento (ej. build-day-2026)"
                className="flex-1 px-4 py-3 min-h-[48px] rounded-xl bg-[#181A20] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
              />
              <button
                type="submit"
                className={
                  hasFeaturedCta
                    ? 'inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#1E2329] border border-[#2B3139] text-[#EAECEF] text-sm font-semibold hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap shrink-0'
                    : 'inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0'
                }
              >
                {hasFeaturedCta ? 'Abrir código' : 'Entrar al evento'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {authError && <p className="text-xs text-[#FCA5A5]">{authError}</p>}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#848E9C]">
              {userEmail ? (
                <span>
                  Sesión activa como <span className="text-[#EAECEF]">{userEmail}</span>
                  {userRoleLabel && (
                    <>
                      {' · '}
                      <span className={userRoleTextClass || 'text-[#B7BDC6]'}>{userRoleLabel}</span>
                    </>
                  )}
                </span>
              ) : (
                <span>
                  ¿Organizas el evento? Inicia sesión con tu cuenta de Google autorizada para
                  gestionar aprobaciones y sorteos.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: BNB Race Tiers + Merch Showcase */}
        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#2B3139] border-t-2 border-t-[#F0B90B] bg-[#181A20] flex flex-col">
          <div className="relative h-48 sm:h-52 bg-[#1E2329] overflow-hidden shrink-0">
            {!imgFailed ? (
              <img
                src={MERCH_BANNER_IMAGE}
                alt="Kit de merch oficial para builders que completan su Proof of Work"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#1E2329] to-[#0B0E11] flex items-center justify-center p-8">
                <Gift className="w-12 h-12 text-[#F0B90B]" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#181A20] via-[#0B0E11]/45 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 space-y-0.5">
              <p className="text-xs text-[#F0B90B] font-medium">Stock oficial · Entrega verificada</p>
              <p className="font-display text-lg font-bold text-[#EAECEF] leading-snug">
                {featuredEvent ? featuredEvent.merchName : 'Merch oficial PoW Pass'}
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#2B3139] flex-1 flex flex-col justify-center">
            <div className="px-5 py-4 flex items-start gap-3.5">
              <Zap className="w-4 h-4 text-[#F0B90B] shrink-0 mt-1" />
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-mono text-[#F0B90B]">
                  01 · MERCH GARANTIZADA POR VELOCIDAD
                </p>
                <p className="text-sm font-medium text-[#EAECEF]">
                  {speedSlots === 1
                    ? 'El primero en validar elige su premio directo'
                    : `Los ${speedSlots} más rápidos eligen su premio directo`}
                </p>
                <p className="text-xs text-[#848E9C] leading-relaxed">
                  Sin sorteos ni esperas: apenas se aprueba tu avance, aseguras polera o bolsa en el
                  stand.
                </p>
              </div>
            </div>

            <div className="px-5 py-4 flex items-start gap-3.5">
              <Dices className="w-4 h-4 text-[#0ECB81] shrink-0 mt-1" />
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-mono text-[#0ECB81]">
                  02 · LISTA EN ESPERA Y SORTEO INTERNO
                </p>
                <p className="text-sm font-medium text-[#EAECEF]">
                  El resto de finalistas compite por el stock restante
                </p>
                <p className="text-xs text-[#848E9C] leading-relaxed">
                  Cada entrega aprobada después del podio entra automáticamente al sorteo aleatorio
                  y desbloquea su certificado.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width 3-Column BNB Race Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 rounded-2xl border border-[#2B3139] bg-[#181A20] divide-y sm:divide-y-0 sm:divide-x divide-[#2B3139]">
        <div className="px-5 py-4 space-y-1">
          <p className="text-xs text-[#848E9C]">Cupo garantizado por velocidad</p>
          <p className="font-mono text-lg font-bold text-[#F0B90B] tabular-nums">
            {speedSlots === 1 ? 'Top 1 validado' : `Top ${speedSlots} validados`}
          </p>
          <p className="text-xs text-[#848E9C]">Canje inmediato en el stand del evento</p>
        </div>

        <div className="px-5 py-4 space-y-1">
          <p className="text-xs text-[#848E9C]">Inventario activo</p>
          <p className="font-mono text-lg font-bold text-[#EAECEF] tabular-nums truncate">
            {stockMetric.value}
          </p>
          <p className="text-xs text-[#848E9C] truncate">{stockMetric.caption}</p>
        </div>

        <div className="px-5 py-4 space-y-1">
          <p className="text-xs text-[#848E9C]">Resto de participantes aprobados</p>
          <p className="font-mono text-lg font-bold text-[#0ECB81] tabular-nums">
            Sorteo interno
          </p>
          <p className="text-xs text-[#848E9C]">Lista en espera automática + certificado</p>
        </div>
      </div>
    </section>
  );
}
