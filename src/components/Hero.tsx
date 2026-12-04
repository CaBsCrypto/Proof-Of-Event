import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Gift,
  Timer,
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
    const evidence = [
      event.requireScreenshot ? 'Captura de pantalla' : null,
      event.requireGithub ? 'Repositorio de GitHub' : null,
      event.requireDeploy ? 'Enlace de la demo' : null,
    ].filter(Boolean);
    const isClosed = event.status !== 'active';

    return (
      <section
        aria-labelledby="event-title"
        className="rounded-2xl border border-[#2B3139] border-t-2 border-t-[#F0B90B] bg-[#181A20] overflow-hidden"
      >
        <div className="bnb-hero-grid px-3.5 py-3.5 sm:px-8 sm:py-8 space-y-2.5 sm:space-y-4">
          <p className={`text-sm font-semibold ${isClosed ? 'text-[#FCA5A5]' : 'text-[#0ECB81]'}`}>
            {isClosed ? 'Envíos cerrados' : 'Envíos abiertos'}
          </p>
          <h1 id="event-title" className="font-display text-[clamp(1.4rem,5.5vw,2.65rem)] font-bold tracking-tight text-[#EAECEF] leading-tight break-words">
            {event.title}
          </h1>
          <p className="hidden sm:block text-sm sm:text-base text-[#B7BDC6]">
            Envía tu evidencia y revisa el estado de tu entrega. Si obtienes un premio, tu pase mostrará el QR para retirarlo en el stand.
          </p>
          <div className="border-t border-[#2B3139] pt-2.5 sm:pt-4 space-y-1.5">
            <h2 className="text-sm font-semibold text-[#EAECEF]">Qué tienes que hacer</h2>
            {event.description && <p className="text-sm text-[#B7BDC6] whitespace-pre-line break-words">{event.description}</p>}
            {evidence.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#B7BDC6]">Evidencia obligatoria</p>
                <ul className="flex flex-wrap gap-1.5">
                  {evidence.map((item) => <li key={item} className="rounded-md bg-[#1E2329] px-2 py-1 text-xs text-[#EAECEF]">{item}</li>)}
                </ul>
              </div>
            )}
          </div>
          {onStartSubmission && (!isClosed || hasSubmission) && (
            <button
              type="button"
              onClick={onStartSubmission}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors"
            >
              {hasSubmission ? 'Ver mi entrega y pase' : 'Entregar mi trabajo'}
              <ArrowDown className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          )}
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

  const stockMetric = formatStockMetric(featuredEvent);
  const hasFeaturedCta = Boolean(featuredEvent && onOpenFeaturedEvent);

  return (
    <section aria-label="Presentación PoW Pass" className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-stretch">
        {/* Left Narrative + Primary Action Column */}
        <div className="min-w-0 lg:col-span-7 flex flex-col justify-between gap-4 lg:gap-8">
          <div className="space-y-2 sm:space-y-5">
            <p className="inline-flex items-center gap-2 text-sm font-medium text-[#F0B90B]">
              <Timer className="w-4 h-4 shrink-0" />
              <span>Proof of Event · Evidencia y canje</span>
            </p>

            <h1 className="font-display text-[clamp(1.75rem,5.3vw,3.5rem)] font-bold tracking-tight text-[#EAECEF] leading-[1.06]">
              Completa el reto.{' '}
              <span className="text-[#F0B90B]">Demuestra lo que hiciste.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#B7BDC6] leading-relaxed max-w-xl">
              Ingresa con el QR o código de tu evento. Envía tu evidencia y revisa el estado de tu entrega.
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
                aria-label="Código o enlace del evento"
                value={codeInput}
                onChange={(e) => onCodeInputChange(e.target.value)}
                placeholder="Código o enlace del evento"
                autoCapitalize="none"
                spellCheck={false}
                className="min-w-0 flex-1 px-4 py-3 min-h-[48px] rounded-xl bg-[#181A20] border border-[#2B3139] text-base sm:text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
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
                  Sesión activa como <span className="text-[#EAECEF] [overflow-wrap:anywhere]">{userEmail}</span>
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
        <div className="hidden lg:flex lg:col-span-5 rounded-2xl overflow-hidden border border-[#2B3139] border-t-2 border-t-[#F0B90B] bg-[#181A20] flex-col">
          <div className="relative h-48 sm:h-52 bg-[#1E2329] overflow-hidden shrink-0">
            {!imgFailed ? (
              <img
                src={MERCH_BANNER_IMAGE}
                alt="Kit de merch oficial para builders que completan su Proof of Work"
                loading="lazy"
                decoding="async"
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
              <p className="text-xs text-[#F0B90B] font-medium">Recompensas del evento</p>
              <p className="font-display text-lg font-bold text-[#EAECEF] leading-snug">
                {featuredEvent ? featuredEvent.merchName : 'Revisa las reglas de tu evento'}
              </p>
            </div>
          </div>

          <ol aria-label="Cómo funciona" className="divide-y divide-[#2B3139] flex-1">
            {[
              ['Envía', 'Comparte solo la evidencia que pide la consigna.'],
              ['Valida', 'El equipo revisa tu entrega y puede pedir ajustes.'],
              ['Canjea', 'Si tienes un premio asignado, muestra tu QR en el stand.'],
            ].map(([title, body], index) => (
              <li key={title} className="px-5 py-4 flex gap-3">
                <span className="font-mono text-[#F0B90B]" aria-hidden="true">{index + 1}</span>
                <div><p className="font-semibold text-[#EAECEF]">{title}</p>
                <p className="text-sm text-[#B7BDC6]">{body}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
