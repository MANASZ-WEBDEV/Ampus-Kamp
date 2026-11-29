import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppBar } from '@/components/layout/AppBar';
import { BottomNav } from '@/components/layout/BottomNav';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useRanking, useSummary, useExportCsv } from '../hooks/useAnalytics';
import { RankCard } from '../components/RankCard';
import { ContributorLeaderboard } from '../components/ContributorLeaderboard';
import { PointsTrendChart } from '../components/PointsTrendChart';
import type { AnalyticsMetric } from '../types';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 2023 }, (_, i) => CURRENT_YEAR - i);

const METRICS: { key: AnalyticsMetric; label: string; icon: string }[] = [
  { key: 'weightedPoints',    label: 'Weighted Points (Composite)', icon: 'stars' },
  { key: 'participationRate', label: 'Participation Rate',          icon: 'groups' },
  { key: 'perHundred',        label: 'Certs per 100',               icon: 'workspace_premium' },
];

function KpiCard({
  label,
  value,
  unit,
  sub,
  icon,
}: {
  label: string;
  value: string | number;
  unit?: string;
  sub: string;
  icon: string;
}) {
  return (
    <div className="bg-surface-container-lowest rounded-2xl p-4 sm:p-5 border border-outline-variant/25 shadow-sm flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-outline">
          {label}
        </span>
        <span className="w-8 h-8 rounded-lg bg-surface-container-low border border-outline-variant/20 flex items-center justify-center text-on-surface-variant">
          <span className="material-symbols-outlined text-[17px]">{icon}</span>
        </span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="font-headline-lg text-2xl sm:text-[1.75rem] font-bold text-on-surface tabular-nums leading-none">
          {value}
        </span>
        {unit && (
          <span className="text-xs font-bold text-on-surface-variant uppercase">{unit}</span>
        )}
      </div>
      <p className="text-xs text-on-surface-variant truncate">{sub}</p>
    </div>
  );
}

function RankSkeleton() {
  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/25 animate-pulse">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-surface-container" />
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-surface-container rounded w-1/3" />
          <div className="h-3 bg-surface-container rounded w-1/4" />
        </div>
        <div className="hidden sm:block h-12 w-1/2 bg-surface-container rounded-xl" />
      </div>
    </div>
  );
}

export default function DepartmentRankingPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [year, setYear] = useState(0);
  const [metric, setMetric] = useState<AnalyticsMetric>('weightedPoints');

  const isAdmin    = user?.role === 'admin';
  const isDeptHead = user?.role === 'dept_head';

  const { data: rows = [], isLoading, isError } = useRanking(year, metric);
  const { data: summary } = useSummary(year);
  const exportMutation = useExportCsv();

  const totalPoints = rows.reduce((s, r) => s + (r.totalPoints ?? 0), 0);
  const totalCerts  = rows.reduce((s, r) => s + r.totalCredentials, 0);
  const totalEvents = rows.reduce((s, r) => s + (r.publishedEvents ?? 0), 0);
  const yearLabel   = year === 0 ? 'All Time' : String(year);

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-12">
      <AppBar subtitle="Institutional Analytics" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* ── Breadcrumb + Live Telemetry Bar ─────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hover:text-primary transition-colors"
            >
              Campus Portal
            </button>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="font-semibold text-on-surface">
              Institutional Analytics &amp; Department Ranking
            </span>
          </div>

          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-lowest border border-outline-variant/25 text-[11px] font-medium text-on-surface-variant w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live Telemetry · {yearLabel}
          </span>
        </div>

        {/* ── Hero Header & Actions ───────────────────────────────────────── */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-1 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">analytics</span>
              Department Performance &amp; Leaderboard
            </p>
            <h1 className="font-headline-xl text-2xl sm:text-4xl font-bold text-on-surface tracking-tight leading-tight">
              Institutional Analytics &amp; Department Ranking
            </h1>
            <p className="text-sm text-on-surface-variant mt-1.5 max-w-2xl">
              Real-time credential verification, faculty event velocity, and combined department standings
              across students, faculty, and department heads.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <select
              id="year-picker"
              value={year}
              onChange={e => setYear(Number(e.target.value))}
              className="px-3.5 py-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-on-surface text-xs font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value={0}>All Time</option>
              {YEARS.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => navigate('/credentials/verify')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-on-surface text-xs font-semibold shadow-sm hover:bg-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[16px] text-primary">fact_check</span>
              Verify Queue
            </button>

            {isAdmin && (
              <button
                id="export-csv-btn"
                type="button"
                onClick={() => exportMutation.mutate(year)}
                disabled={exportMutation.isPending || rows.length === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold shadow-sm hover:bg-primary-container disabled:opacity-50 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                {exportMutation.isPending ? 'Exporting…' : 'Export CSV'}
              </button>
            )}
          </div>
        </div>

        {/* ── 4-KPI Executive Strip ───────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Total Activity Points"
            value={totalPoints.toLocaleString()}
            unit="pts"
            sub={`${yearLabel} across ${rows.length} active dept${rows.length === 1 ? '' : 's'}`}
            icon="stars"
          />
          <KpiCard
            label="Verified Credentials"
            value={summary?.totalVerified ?? totalCerts}
            unit="certs"
            sub={`${summary?.totalStudentsWithCreds ?? 0} verified contributors`}
            icon="verified"
          />
          <KpiCard
            label="Conducted Events"
            value={totalEvents}
            unit="events"
            sub="Published, closed & archived"
            icon="bolt"
          />
          <KpiCard
            label="Leading Department"
            value={rows[0]?.department.code ?? '—'}
            sub={rows[0] ? `${rows[0].totalPoints ?? 0} combined pts` : 'No activity yet'}
            icon="emoji_events"
          />
        </div>

        {/* ── Metric Filter Bar ───────────────────────────────────────────── */}
        <div className="bg-surface-container-lowest rounded-2xl px-4 py-2.5 border border-outline-variant/25 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-outline">
            Ranking Metric
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {METRICS.map(m => (
              <button
                key={m.key}
                id={`metric-${m.key}`}
                type="button"
                onClick={() => setMetric(m.key)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  metric === m.key
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">{m.icon}</span>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Department Benchmark Scorecards ─────────────────────────────── */}
        <section className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="font-title-md text-lg font-bold text-on-surface">
                Department Benchmark Scorecards
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-surface-container text-[11px] font-semibold text-on-surface-variant">
                {yearLabel}
              </span>
            </div>
            {isDeptHead && (
              <p className="text-xs text-on-surface-variant">
                Click your department scorecard to inspect category &amp; course breakdown.
              </p>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map(i => <RankSkeleton key={i} />)}
            </div>
          ) : isError ? (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 p-10 text-center">
              <span className="material-symbols-outlined text-4xl text-error mb-2 block">
                error_outline
              </span>
              <p className="text-sm text-on-surface-variant">
                Failed to load department rankings. Please try again.
              </p>
            </div>
          ) : rows.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 p-10 text-center">
              <span className="material-symbols-outlined text-4xl text-outline mb-2 block">
                leaderboard
              </span>
              <p className="text-base font-semibold text-on-surface mb-1">
                No activity for {yearLabel}
              </p>
              <p className="text-sm text-on-surface-variant">
                No verified credentials or conducted events found for this period.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map(row => (
                <RankCard
                  key={row.department.id}
                  row={row}
                  activeMetric={metric}
                />
              ))}
            </div>
          )}
        </section>

        {/* ── Full-Width Points Activity Over Time Chart ──────────────────── */}
        <PointsTrendChart
          scope="institute"
          title="Points Activity Over Time & Event Velocity"
        />

        {/* ── Top Contributors & Department Standings ─────────────────────── */}
        <ContributorLeaderboard year={year} />
      </main>

      <BottomNav />
    </div>
  );
}
