import { useMemo } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Gift } from 'lucide-react';
import {
  buildEventCompletionRows,
  buildMerchPaceSeries,
  type EventCompletionRow,
  type MerchPacePoint,
} from '@/src/lib/analyticsMetrics';
import type { EventItem, Submission } from '@/src/types';

interface OverviewStatsSectionProps {
  events: EventItem[];
  submissions: Submission[];
  selectedSlug: string;
  loading: boolean;
  onOpenFullStats: () => void;
  onOpenStand: () => void;
}

function CompactCompletionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: EventCompletionRow }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-[#161B22] border border-[#2D3643] rounded-xl px-3 py-2.5 shadow-xl text-xs space-y-1.5 min-w-[190px]">
      <p className="font-display font-semibold text-[#F3F5F7]">{row.title}</p>
      <div className="space-y-1 pt-1 border-t border-[#242B35] font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#A3E635]">Completitud</span>
          <span className="font-semibold text-[#F3F5F7]">{row.completionRate.toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#94A3B8]">Completadas</span>
          <span className="text-[#F3F5F7]">
            {row.completedTotal} / {row.total}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#22C55E]">Merch entregada</span>
          <span className="text-[#F3F5F7]">{row.claimed}</span>
        </div>
      </div>
    </div>
  );
}

function CompactPaceTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: MerchPacePoint }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="bg-[#161B22] border border-[#2D3643] rounded-xl px-3 py-2.5 shadow-xl text-xs space-y-1.5 min-w-[185px]">
      <p className="font-display font-semibold text-[#F3F5F7]">{point.fullLabel}</p>
      <div className="space-y-1 pt-1 border-t border-[#242B35] font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#A3E635]">En franja</span>
          <span className="text-[#F3F5F7]">{point.delivered}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#22C55E]">Acumulado</span>
          <span className="font-semibold text-[#22C55E]">{point.cumulative}</span>
        </div>
      </div>
    </div>
  );
}

export function OverviewStatsSection({
  events,
  submissions,
  selectedSlug,
  loading,
  onOpenFullStats,
  onOpenStand,
}: OverviewStatsSectionProps) {
  const eventRows = useMemo(
    () => buildEventCompletionRows(events.slice(0, 6), submissions),
    [events, submissions]
  );

  const selectedPace = useMemo(
    () => buildMerchPaceSeries(submissions, 'auto', selectedSlug),
    [submissions, selectedSlug]
  );

  const globalPace = useMemo(
    () => buildMerchPaceSeries(submissions, 'auto', 'all'),
    [submissions]
  );

  // Show the selected event's merch pace if it has deliveries, otherwise fall back to global pace across events
  const activePace = selectedPace.totalDelivered > 0 ? selectedPace : globalPace;
  const showingSelectedOnly = selectedPace.totalDelivered > 0;

  if (loading) {
    return (
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-64 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
        <div className="h-64 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <h2 className="font-display text-sm font-semibold text-[#F3F5F7]">
            Estadísticas en tiempo real
          </h2>
          <span aria-hidden="true">·</span>
          <span>Completitud de tareas y ritmo de entrega de merch</span>
        </div>
        <button
          type="button"
          onClick={onOpenFullStats}
          className="text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap"
        >
          Ver estadísticas completas →
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Compact Chart 1: Tasa de completitud por evento */}
        <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#F3F5F7]">
                Tasa de completitud por evento
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Porcentaje de tareas aprobadas sobre envíos recibidos
              </p>
            </div>
            <span className="font-mono text-xs text-[#A3E635] tabular-nums shrink-0">
              0–100%
            </span>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={eventRows}
                margin={{ top: 6, right: 8, left: -14, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#242B35"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: '#242B35' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  content={<CompactCompletionTooltip />}
                />
                <Bar
                  dataKey="completionRate"
                  name="Completitud"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={38}
                >
                  {eventRows.map((entry) => (
                    <Cell
                      key={entry.slug}
                      fill={
                        entry.total === 0
                          ? '#242B35'
                          : entry.slug === selectedSlug
                            ? '#A3E635'
                            : '#4D7C0F'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Compact Chart 2: Ritmo de entrega de merch */}
        <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#F3F5F7]">
                Ritmo de entrega de merch
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {showingSelectedOnly
                  ? 'Entregas del evento seleccionado a lo largo del tiempo'
                  : 'Entregas acumuladas en el stand a lo largo del tiempo'}
              </p>
            </div>
            {activePace.deliveriesPerHour !== null && (
              <span className="font-mono text-xs text-[#22C55E] tabular-nums shrink-0">
                {activePace.deliveriesPerHour} / h
              </span>
            )}
          </div>

          {activePace.points.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-[#242B35] rounded-xl px-5 space-y-3">
              <p className="text-xs text-[#94A3B8] max-w-xs leading-relaxed">
                Aún no se registran entregas de merch. La curva de ritmo aparecerá automáticamente al
                canjear pases en el stand.
              </p>
              <button
                type="button"
                onClick={onOpenStand}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-lg border border-[#242B35] text-xs font-medium text-[#A3E635] hover:border-[#A3E635] transition-colors whitespace-nowrap"
              >
                <Gift className="w-3.5 h-3.5" />
                Abrir stand de merch
              </button>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={activePace.points}
                  margin={{ top: 6, right: 8, left: -18, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="overviewPaceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22C55E" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#22C55E" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="#242B35"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={{ stroke: '#242B35' }}
                    tickLine={false}
                    minTickGap={22}
                  />
                  <YAxis
                    yAxisId="left"
                    allowDecimals={false}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    content={<CompactPaceTooltip />}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="delivered"
                    name="Entregas en franja"
                    fill="#A3E635"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="cumulative"
                    name="Acumulado"
                    stroke="#22C55E"
                    strokeWidth={2}
                    fill="url(#overviewPaceFill)"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
