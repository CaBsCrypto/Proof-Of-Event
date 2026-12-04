import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Gift, Plus } from 'lucide-react';
import {
  buildEventCompletionRows,
  buildMerchPaceSeries,
  formatPickupDuration,
  type EventCompletionRow,
  type MerchPaceGranularity,
  type MerchPacePoint,
} from '@/src/lib/analyticsMetrics';
import type { EventItem, Submission } from '@/src/types';

interface AnalyticsPanelProps {
  events: EventItem[];
  submissions: Submission[];
  loading: boolean;
  selectedSlug: string | null;
  onSelectEvent: (slug: string) => void;
  onCreateEvent: () => void;
  onOpenStand: () => void;
}

interface EventTooltipPayloadItem {
  payload?: EventCompletionRow;
}

interface PaceTooltipPayloadItem {
  payload?: MerchPacePoint;
}

function SubmissionsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: EventTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-[#1E2329] border border-[#3B424D] rounded-xl px-3.5 py-3 shadow-xl text-xs space-y-2 min-w-[210px]">
      <div>
        <p className="font-display font-semibold text-[#EAECEF] text-sm">{row.title}</p>
        <p className="font-mono text-[11px] text-[#848E9C]">{row.slug}</p>
      </div>
      <div className="space-y-1 pt-1.5 border-t border-[#2B3139] font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#848E9C]">Envíos totales</span>
          <span className="font-semibold text-[#EAECEF]">{row.total}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#0ECB81]">Merch entregada</span>
          <span className="text-[#EAECEF]">{row.claimed}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#F0B90B]">Aprobados por retirar</span>
          <span className="text-[#EAECEF]">{row.approvedReady}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#F59E0B]">Pendientes</span>
          <span className="text-[#EAECEF]">{row.pending}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#F6465D]">Requiere ajustes</span>
          <span className="text-[#EAECEF]">{row.changesRequested}</span>
        </div>
      </div>
    </div>
  );
}

function CompletionRateTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: EventTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-[#1E2329] border border-[#3B424D] rounded-xl px-3.5 py-3 shadow-xl text-xs space-y-2 min-w-[225px]">
      <div>
        <p className="font-display font-semibold text-[#EAECEF] text-sm">{row.title}</p>
        <p className="font-mono text-[11px] text-[#848E9C]">{row.slug}</p>
      </div>
      <div className="space-y-1 pt-1.5 border-t border-[#2B3139] font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#F0B90B]">Completitud de tareas</span>
          <span className="font-semibold text-[#F0B90B]">{row.completionRate.toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#848E9C]">Tareas completadas</span>
          <span className="text-[#EAECEF]">
            {row.completedTotal} / {row.total}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#0ECB81]">Merch retirada</span>
          <span className="text-[#EAECEF]">
            {row.claimed} ({row.merchClaimRate.toFixed(1)}%)
          </span>
        </div>
        {row.merchStock > 0 && row.stockUsageRate !== null && (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-[#2B3139]">
            <span className="text-[#848E9C]">Uso de stock</span>
            <span className="text-[#EAECEF]">
              {row.claimed} / {row.merchStock} ({row.stockUsageRate.toFixed(0)}%)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function MerchPaceTooltip({
  active,
  payload,
  stockLimit,
}: {
  active?: boolean;
  payload?: PaceTooltipPayloadItem[];
  stockLimit?: number | null;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="bg-[#1E2329] border border-[#3B424D] rounded-xl px-3.5 py-3 shadow-xl text-xs space-y-2 min-w-[215px]">
      <p className="font-display font-semibold text-[#EAECEF] text-sm">{point.fullLabel}</p>
      <div className="space-y-1 pt-1.5 border-t border-[#2B3139] font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#F0B90B]">Entregas en franja</span>
          <span className="font-semibold text-[#EAECEF]">{point.delivered}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#0ECB81]">Acumulado entregado</span>
          <span className="font-semibold text-[#0ECB81]">{point.cumulative}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#848E9C]">Tareas aprobadas</span>
          <span className="text-[#B7BDC6]">{point.approvedInBucket}</span>
        </div>
        {stockLimit && stockLimit > 0 ? (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-[#2B3139]">
            <span className="text-[#848E9C]">Stock restante</span>
            <span className="text-[#EAECEF]">
              {Math.max(0, stockLimit - point.cumulative)} / {stockLimit}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const GRANULARITY_LABELS: { id: MerchPaceGranularity; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: '30m', label: '30 min' },
  { id: '1h', label: 'Por hora' },
  { id: '1d', label: 'Por día' },
];

export function AnalyticsPanel({
  events,
  submissions,
  loading,
  selectedSlug,
  onSelectEvent,
  onCreateEvent,
  onOpenStand,
}: AnalyticsPanelProps) {
  const [scope, setScope] = useState<'all' | 'active'>('all');
  const [paceEventFilter, setPaceEventFilter] = useState<string>('all');
  const [granularity, setGranularity] = useState<MerchPaceGranularity>('auto');

  const scopedEvents = useMemo(
    () => (scope === 'active' ? events.filter((e) => e.status === 'active') : events),
    [events, scope]
  );

  const scopedEventSlugs = useMemo(
    () => new Set(scopedEvents.map((e) => e.slug)),
    [scopedEvents]
  );

  const effectivePaceEventFilter = useMemo(() => {
    if (paceEventFilter === 'all') return 'all';
    return scopedEventSlugs.has(paceEventFilter) ? paceEventFilter : 'all';
  }, [paceEventFilter, scopedEventSlugs]);

  const scopedSubmissions = useMemo(
    () => submissions.filter((s) => scopedEventSlugs.has(s.eventId)),
    [submissions, scopedEventSlugs]
  );

  const eventRows = useMemo(
    () => buildEventCompletionRows(scopedEvents, scopedSubmissions),
    [scopedEvents, scopedSubmissions]
  );

  const merchPace = useMemo(
    () => buildMerchPaceSeries(scopedSubmissions, granularity, effectivePaceEventFilter),
    [scopedSubmissions, granularity, effectivePaceEventFilter]
  );

  const selectedPaceEvent = useMemo(
    () =>
      effectivePaceEventFilter === 'all'
        ? null
        : scopedEvents.find((e) => e.slug === effectivePaceEventFilter) ?? null,
    [scopedEvents, effectivePaceEventFilter]
  );

  const totals = useMemo(() => {
    let totalSubmissions = 0;
    let totalCompleted = 0;
    let totalClaimed = 0;
    let totalPending = 0;

    for (const r of eventRows) {
      totalSubmissions += r.total;
      totalCompleted += r.completedTotal;
      totalClaimed += r.claimed;
      totalPending += r.pending;
    }

    const globalCompletionRate =
      totalSubmissions > 0 ? (totalCompleted / totalSubmissions) * 100 : 0;
    const globalPassClaimRate =
      totalCompleted > 0 ? (totalClaimed / totalCompleted) * 100 : 0;

    return {
      totalSubmissions,
      totalCompleted,
      totalClaimed,
      totalPending,
      globalCompletionRate,
      globalPassClaimRate,
    };
  }, [eventRows]);

  if (loading) {
    return (
      <section className="space-y-6">
        <div className="h-24 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
        <div className="h-80 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
          <div className="h-80 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
        </div>
      </section>
    );
  }

  if (events.length === 0) {
    return (
      <section className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-8 sm:p-12 text-center max-w-xl mx-auto my-8 space-y-5">
        <div className="w-12 h-12 rounded-xl bg-[#1E2329] border border-[#2B3139] flex items-center justify-center mx-auto text-[#F0B90B]">
          <BarChart3 className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-[#EAECEF]">
            Aún no hay datos de estadísticas
          </h1>
          <p className="text-sm text-[#848E9C] leading-relaxed">
            Crea tu primer evento y recibe envíos de asistentes para visualizar la tasa de
            completitud de tareas por evento y el ritmo de entrega de merch en tiempo real.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateEvent}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors"
        >
          <Plus className="w-4 h-4" />
          Crear primer evento
        </button>
      </section>
    );
  }

  const paceStockLimit =
    selectedPaceEvent && selectedPaceEvent.merchStock > 0
      ? selectedPaceEvent.merchStock
      : null;

  const granularityCaption =
    merchPace.resolvedGranularity === '30m'
      ? 'Intervalos de 30 minutos'
      : merchPace.resolvedGranularity === '1h'
        ? 'Intervalos por hora'
        : 'Intervalos por día';

  return (
    <section className="space-y-6">
      {/* Header + Scope Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#EAECEF]">
            Estadísticas y rendimiento
          </h1>
          <p className="text-sm text-[#848E9C] mt-1">
            Tasa de completitud de tareas por evento y ritmo de entrega de merch en tiempo real.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#181A20] border border-[#2B3139] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-3.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              scope === 'all'
                ? 'bg-[#1E2329] text-[#F0B90B]'
                : 'text-[#848E9C] hover:text-[#EAECEF]'
            }`}
          >
            Todos los eventos ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('active')}
            className={`px-3.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              scope === 'active'
                ? 'bg-[#1E2329] text-[#F0B90B]'
                : 'text-[#848E9C] hover:text-[#EAECEF]'
            }`}
          >
            Solo activos ({events.filter((e) => e.status === 'active').length})
          </button>
        </div>
      </div>

      {/* 4-column Global KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#2B3139] rounded-2xl bg-[#181A20] divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-[#2B3139] overflow-hidden">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#848E9C]">Tasa global de completitud</p>
          <p className="font-mono text-2xl font-semibold text-[#F0B90B] tabular-nums mt-1">
            {totals.totalSubmissions > 0 ? `${totals.globalCompletionRate.toFixed(1)}%` : '—'}
          </p>
          <p className="text-xs text-[#5E6673] mt-1 font-mono tabular-nums">
            {totals.totalCompleted} de {totals.totalSubmissions} tareas aprobadas
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#848E9C]">Merch entregada</p>
          <p className="font-mono text-2xl font-semibold text-[#0ECB81] tabular-nums mt-1">
            {totals.totalClaimed}
          </p>
          <p className="text-xs text-[#5E6673] mt-1 font-mono tabular-nums">
            {totals.totalCompleted > 0
              ? `${totals.globalPassClaimRate.toFixed(0)}% de pases canjeados`
              : `${totals.totalPending} pendientes`}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#848E9C]">Ritmo de entrega</p>
          <p className="font-mono text-2xl font-semibold text-[#EAECEF] tabular-nums mt-1">
            {merchPace.deliveriesPerHour !== null
              ? `${merchPace.deliveriesPerHour} / h`
              : '—'}
          </p>
          <p className="text-xs text-[#5E6673] mt-1 font-mono tabular-nums truncate">
            {merchPace.peakDelivered > 0 && merchPace.peakLabel
              ? `Pico: ${merchPace.peakDelivered} (${merchPace.peakLabel})`
              : 'Sin entregas registradas'}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#848E9C]">Tiempo medio de retiro</p>
          <p className="font-mono text-2xl font-semibold text-[#EAECEF] tabular-nums mt-1">
            {formatPickupDuration(merchPace.avgPickupMinutes)}
          </p>
          <p className="text-xs text-[#5E6673] mt-1">Desde aprobación hasta stand</p>
        </div>
      </div>

      {eventRows.length === 0 ? (
        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-8 text-center text-sm text-[#848E9C]">
          No hay eventos activos en este filtro. Cambia a &ldquo;Todos los eventos&rdquo; para ver
          el histórico completo.
        </div>
      ) : (
        <>
          {/* Featured Full-Width Time Series: Merch Delivery Pace Over Time */}
          <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#EAECEF]">
                  Ritmo de entrega de merch a lo largo del tiempo
                </h2>
                <p className="text-xs text-[#848E9C] mt-0.5">
                  Entregas confirmadas en el stand por franja horaria y acumulado total ·{' '}
                  {granularityCaption}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Filtrar ritmo por evento"
                  value={effectivePaceEventFilter}
                  onChange={(e) => setPaceEventFilter(e.target.value)}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[#0B0E11] border border-[#2B3139] text-xs text-[#EAECEF] focus:border-[#F0B90B] focus:outline-none max-w-[220px]"
                >
                  <option value="all">Todos los eventos ({scopedEvents.length})</option>
                  {scopedEvents.map((evt) => (
                    <option key={evt.slug} value={evt.slug}>
                      {evt.title}
                    </option>
                  ))}
                </select>

                <div className="inline-flex p-0.5 rounded-lg bg-[#0B0E11] border border-[#2B3139]">
                  {GRANULARITY_LABELS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGranularity(item.id)}
                      className={`px-2.5 py-1 min-h-[30px] rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        granularity === item.id
                          ? 'bg-[#1E2329] text-[#F0B90B]'
                          : 'text-[#848E9C] hover:text-[#EAECEF]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {merchPace.points.length === 0 ? (
              <div className="border border-dashed border-[#2B3139] rounded-xl py-10 px-6 text-center space-y-3">
                <p className="text-sm font-medium text-[#EAECEF]">
                  Todavía no hay entregas de merch registradas en este filtro
                </p>
                <p className="text-xs text-[#848E9C] max-w-md mx-auto leading-relaxed">
                  En cuanto confirmes entregas de pases digitales en el stand, aquí se graficará el
                  ritmo por franja horaria y la curva acumulada en tiempo real.
                </p>
                <button
                  type="button"
                  onClick={onOpenStand}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#F0B90B] hover:border-[#F0B90B] transition-colors whitespace-nowrap"
                >
                  <Gift className="w-3.5 h-3.5" />
                  Ir al stand de merch
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#848E9C]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#F0B90B]" />
                      Entregas por franja
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-0.5 bg-[#0ECB81]" />
                      Acumulado entregado
                    </span>
                    {paceStockLimit && (
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <span className="w-3 border-t border-dashed border-[#5E6673]" />
                        Stock objetivo ({paceStockLimit})
                      </span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[#B7BDC6]">
                    Total entregado: {merchPace.totalDelivered}
                  </span>
                </div>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={merchPace.points}
                      margin={{ top: 10, right: 8, left: -16, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id="merchCumulativeFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0ECB81" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#0ECB81" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        stroke="#2B3139"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#848E9C', fontSize: 11 }}
                        axisLine={{ stroke: '#2B3139' }}
                        tickLine={false}
                        minTickGap={24}
                      />
                      <YAxis
                        yAxisId="left"
                        allowDecimals={false}
                        tick={{ fill: '#848E9C', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        allowDecimals={false}
                        tick={{ fill: '#5E6673', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        domain={
                          paceStockLimit
                            ? [0, Math.max(paceStockLimit, merchPace.totalDelivered)]
                            : ['auto', 'auto']
                        }
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                        content={<MerchPaceTooltip stockLimit={paceStockLimit} />}
                      />
                      {paceStockLimit && (
                        <ReferenceLine
                          yAxisId="right"
                          y={paceStockLimit}
                          stroke="#5E6673"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Bar
                        yAxisId="left"
                        dataKey="delivered"
                        name="Entregas por franja"
                        fill="#F0B90B"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={32}
                      />
                      <Area
                        yAxisId="right"
                        type="monotone"
                        dataKey="cumulative"
                        name="Acumulado"
                        stroke="#0ECB81"
                        strokeWidth={2}
                        fill="url(#merchCumulativeFill)"
                        dot={{ r: 3, fill: '#0ECB81', strokeWidth: 0 }}
                        activeDot={{ r: 5, fill: '#F0B90B', stroke: '#0B0E11', strokeWidth: 2 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>

          {/* Two Recharts Panels Side-by-Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Tasa de completitud de tareas por evento (%) */}
            <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#EAECEF]">
                    Tasa de completitud de tareas por evento
                  </h2>
                  <p className="text-xs text-[#848E9C] mt-0.5">
                    Tareas aprobadas y porcentaje con merch retirada sobre envíos totales
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#848E9C]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#F0B90B]" />
                    Completitud (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0ECB81]" />
                    Merch retirada (%)
                  </span>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={eventRows}
                    margin={{ top: 8, right: 12, left: -10, bottom: 8 }}
                  >
                    <CartesianGrid
                      stroke="#2B3139"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fill: '#848E9C', fontSize: 11 }}
                      axisLine={{ stroke: '#2B3139' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fill: '#848E9C', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                      content={<CompletionRateTooltip />}
                    />
                    <Bar
                      dataKey="completionRate"
                      name="Completitud de tareas"
                      fill="#F0B90B"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="merchClaimRate"
                      name="Merch retirada"
                      fill="#0ECB81"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Envíos totales por evento (stacked by status) */}
            <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#EAECEF]">
                    Envíos totales por evento
                  </h2>
                  <p className="text-xs text-[#848E9C] mt-0.5">
                    Desglose por estado de validación y entrega
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#848E9C]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0ECB81]" />
                    Entregada
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#F0B90B]" />
                    Aprobado
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B]" />
                    Pendiente
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#F6465D]" />
                    Ajustes
                  </span>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={eventRows}
                    margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                  >
                    <CartesianGrid
                      stroke="#2B3139"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fill: '#848E9C', fontSize: 11 }}
                      axisLine={{ stroke: '#2B3139' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#848E9C', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                      content={<SubmissionsTooltip />}
                    />
                    <Bar
                      dataKey="claimed"
                      stackId="submissions"
                      name="Merch entregada"
                      fill="#0ECB81"
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="approvedReady"
                      stackId="submissions"
                      name="Aprobados"
                      fill="#F0B90B"
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="pending"
                      stackId="submissions"
                      name="Pendientes"
                      fill="#F59E0B"
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="changesRequested"
                      stackId="submissions"
                      name="Ajustes"
                      fill="#F6465D"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* High-Density Per-Event Breakdown Table */}
          <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#2B3139] flex items-center justify-between text-xs text-[#848E9C]">
              <span className="font-medium text-[#EAECEF]">
                Detalle comparativo por evento
              </span>
              <span>Haz clic en un evento para inspeccionar su QR y bandeja</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2B3139] text-xs text-[#848E9C]">
                    <th className="py-3 px-4 font-medium">Evento</th>
                    <th className="py-3 px-4 font-medium">Estado</th>
                    <th className="py-3 px-4 font-medium text-right">Envíos</th>
                    <th className="py-3 px-4 font-medium text-right">Completadas</th>
                    <th className="py-3 px-4 font-medium text-right">Tasa completitud</th>
                    <th className="py-3 px-4 font-medium text-right">Merch entregada</th>
                    <th className="py-3 px-4 font-medium text-right">Canje pases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B3139] text-sm">
                  {eventRows.map((row) => {
                    const isCurrent = row.slug === selectedSlug;
                    return (
                      <tr
                        key={row.slug}
                        onClick={() => onSelectEvent(row.slug)}
                        className={`transition-colors cursor-pointer ${
                          isCurrent ? 'bg-[#1E2329]' : 'hover:bg-[#1E2329]/70'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#EAECEF] truncate max-w-[240px]">
                            {row.title}
                          </p>
                          <p className="text-xs font-mono text-[#5E6673] truncate max-w-[240px]">
                            {row.slug}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              row.status === 'active'
                                ? 'text-[#F0B90B] font-medium'
                                : 'text-[#848E9C]'
                            }
                          >
                            {row.status === 'active' ? 'Activo' : 'Cerrado'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#EAECEF] tabular-nums">
                          {row.total}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#F0B90B] tabular-nums">
                          {row.completedTotal}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#EAECEF] tabular-nums">
                          {row.total > 0 ? `${row.completionRate.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#0ECB81] tabular-nums">
                          {row.claimed}
                          {row.merchStock > 0 && (
                            <span className="text-[#5E6673]"> / {row.merchStock}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#B7BDC6] tabular-nums">
                          {row.completedTotal > 0 ? `${row.passClaimRate.toFixed(0)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
