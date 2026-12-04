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
    <div className="bg-[#1E2329] border border-[#3B424D] rounded-xl px-3 py-2.5 shadow-xl text-xs space-y-1.5 min-w-[190px]">
      <p className="font-display font-semibold text-[#EAECEF]">{row.title}</p>
      <div className="space-y-1 pt-1 border-t border-[#2B3139] font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#F0B90B]">Completitud</span>
          <span className="font-semibold text-[#EAECEF]">{row.completionRate.toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#848E9C]">Completadas</span>
          <span className="text-[#EAECEF]">
            {row.completedTotal} / {row.total}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#0ECB81]">Merch entregada</span>
          <span className="text-[#EAECEF]">{row.claimed}</span>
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
    <div className="bg-[#1E2329] border border-[#3B424D] rounded-xl px-3 py-2.5 shadow-xl text-xs space-y-1.5 min-w-[185px]">
      <p className="font-display font-semibold text-[#EAECEF]">{point.fullLabel}</p>
      <div className="space-y-1 pt-1 border-t border-[#2B3139] font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#F0B90B]">En franja</span>
          <span className="text-[#EAECEF]">{point.delivered}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#0ECB81]">Acumulado</span>
          <span className="font-semibold text-[#0ECB81]">{point.cumulative}</span>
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
        <div className="h-64 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
        <div className="h-64 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#848E9C]">
          <h2 className="font-display text-sm font-semibold text-[#EAECEF]">
            Estadísticas en tiempo real
          </h2>
          <span aria-hidden="true">·</span>
          <span>Completitud de tareas y ritmo de entrega de merch</span>
        </div>
        <button
          type="button"
          onClick={onOpenFullStats}
          className="text-xs font-medium text-[#F0B90B] hover:underline whitespace-nowrap"
        >
          Ver estadísticas completas →
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Compact Chart 1: Tasa de completitud por evento */}
        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#EAECEF]">
                Tasa de completitud por evento
              </h3>
              <p className="text-xs text-[#848E9C] mt-0.5">
                Porcentaje de tareas aprobadas sobre envíos recibidos
              </p>
            </div>
            <span className="font-mono text-xs text-[#F0B90B] tabular-nums shrink-0">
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
                          ? '#2B3139'
                          : entry.slug === selectedSlug
                            ? '#F0B90B'
                            : '#9A7406'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Compact Chart 2: Ritmo de entrega de merch */}
        <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#EAECEF]">
                Ritmo de entrega de merch
              </h3>
              <p className="text-xs text-[#848E9C] mt-0.5">
                {showingSelectedOnly
                  ? 'Entregas del evento seleccionado a lo largo del tiempo'
                  : 'Entregas acumuladas en el stand a lo largo del tiempo'}
              </p>
            </div>
            {activePace.deliveriesPerHour !== null && (
              <span className="font-mono text-xs text-[#0ECB81] tabular-nums shrink-0">
                {activePace.deliveriesPerHour} / h
              </span>
            )}
          </div>

          {activePace.points.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-[#2B3139] rounded-xl px-5 space-y-3">
              <p className="text-xs text-[#848E9C] max-w-xs leading-relaxed">
                Aún no se registran entregas de merch. La curva de ritmo aparecerá automáticamente al
                canjear pases en el stand.
              </p>
              <button
                type="button"
                onClick={onOpenStand}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#F0B90B] hover:border-[#F0B90B] transition-colors whitespace-nowrap"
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
                    minTickGap={22}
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
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    content={<CompactPaceTooltip />}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="delivered"
                    name="Entregas en franja"
                    fill="#F0B90B"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="cumulative"
                    name="Acumulado"
                    stroke="#0ECB81"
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
