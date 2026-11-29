import { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useTimeseries } from '../hooks/useAnalytics';
import type { TimeseriesRange, TimeseriesScope } from '../types';

const RANGES: { key: TimeseriesRange; label: string }[] = [
  { key: '7d',     label: '7D' },
  { key: '30d',    label: '30D' },
  { key: '1y',     label: '1Y' },
  { key: 'custom', label: 'Custom' },
];

interface PointsTrendChartProps {
  scope?: TimeseriesScope;
  title?: string;
}

export function PointsTrendChart({
  scope = 'institute',
  title = 'Points Activity Over Time',
}: PointsTrendChartProps) {
  const [range, setRange] = useState<TimeseriesRange>('30d');
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyAgoStr = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(thirtyAgoStr);
  const [to, setTo]     = useState(todayStr);

  const { data: points = [], isLoading, isError } = useTimeseries({
    range,
    from: range === 'custom' ? from : undefined,
    to:   range === 'custom' ? to : undefined,
    scope,
  });

  const sumCred  = points.reduce((s, p) => s + p.credentialPoints, 0);
  const sumEvent = points.reduce((s, p) => s + p.eventPoints, 0);
  const sumTotal = sumCred + sumEvent;

  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-sm p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-title-md text-[16px] text-on-surface font-bold flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">monitoring</span>
            {title}
          </h2>
          <div className="flex items-center gap-3 mt-1 text-xs text-on-surface-variant flex-wrap">
            <span>
              Total: <strong className="text-on-surface">{sumTotal} pts</strong>
            </span>
            <span>·</span>
            <span>
              Certs: <strong className="text-emerald-700">{sumCred} pts</strong>
            </span>
            <span>·</span>
            <span>
              Events: <strong className="text-amber-700">{sumEvent} pts</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-surface-container rounded-xl p-1">
            {RANGES.map(r => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={`px-3 py-1.5 rounded-lg font-label-md text-xs transition-all ${
                  range === r.key
                    ? 'bg-primary text-on-primary font-semibold shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {range === 'custom' && (
        <div className="flex items-center gap-3 flex-wrap bg-surface-container-low p-3 rounded-xl border border-outline-variant/20">
          <label className="flex items-center gap-2 text-xs text-on-surface-variant font-medium">
            From
            <input
              type="date"
              value={from}
              max={to || todayStr}
              onChange={e => setFrom(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-outline-variant/30 bg-surface-container-lowest text-on-surface text-xs"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-on-surface-variant font-medium">
            To
            <input
              type="date"
              value={to}
              min={from}
              max={todayStr}
              onChange={e => setTo(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-outline-variant/30 bg-surface-container-lowest text-on-surface text-xs"
            />
          </label>
        </div>
      )}

      {isLoading ? (
        <div className="h-60 rounded-xl bg-surface-container animate-pulse" />
      ) : isError ? (
        <div className="h-48 flex items-center justify-center text-sm text-error">
          Failed to load points timeline.
        </div>
      ) : (
        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="credFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0f766e" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="evtFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d97706" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
                minTickGap={20}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area
                type="monotone"
                dataKey="credentialPoints"
                name="Credential Pts"
                stackId="1"
                stroke="#0f766e"
                strokeWidth={2}
                fill="url(#credFill)"
              />
              <Area
                type="monotone"
                dataKey="eventPoints"
                name="Event Pts"
                stackId="1"
                stroke="#d97706"
                strokeWidth={2}
                fill="url(#evtFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
