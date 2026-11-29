import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useRanking, useSummary, useExportCsv } from '../hooks/useAnalytics';
import { ContributorLeaderboard } from '../components/ContributorLeaderboard';
import { PointsTrendChart } from '../components/PointsTrendChart';
import type { AnalyticsMetric } from '../types';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 2023 }, (_, i) => CURRENT_YEAR - i);

const METRICS: { id: AnalyticsMetric; label: string }[] = [
  { id: 'participationRate', label: 'Participation Rate (%)' },
  { id: 'perHundred',        label: 'Certificates per 100 Students' },
  { id: 'weightedPoints',    label: 'Weighted Points per 100 Students' },
];

export default function CollegeLeaderboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [year, setYear] = useState(0);
  const [activeMetric, setActiveMetric] = useState<AnalyticsMetric>('weightedPoints');
  const [search, setSearch] = useState('');

  const { data: rows = [], isLoading, isError } = useRanking(year, activeMetric);
  const { data: summary } = useSummary(year);
  const exportMutation = useExportCsv();

  const filteredRows = rows.filter(r => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.department.name.toLowerCase().includes(q) ||
      r.department.code.toLowerCase().includes(q)
    );
  });

  const totalEnrolled = rows.reduce((acc, r) => acc + r.studentStrength, 0);
  const totalEvents   = rows.reduce((acc, r) => acc + (r.publishedEvents ?? 0), 0);
  const totalEvtPts   = rows.reduce((acc, r) => acc + (r.eventPoints ?? 0), 0);

  const initials = (user?.name ?? 'AD')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="min-h-screen bg-background font-body-md text-on-surface antialiased">
      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant/10 h-14 flex items-center px-6 gap-4">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="flex items-center gap-2 text-on-surface-variant hover:text-on-surface font-label-md text-xs"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Admin Console
        </button>

        <div className="flex-1 max-w-md ml-2">
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[17px]">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Filter departments by name or code…"
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-surface-container text-on-surface text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <div className="text-right hidden sm:block">
            <div className="font-label-md text-[12px] text-on-surface font-semibold leading-none">
              {user?.name ?? 'Administrator'}
            </div>
            <div className="font-label-sm text-xs text-on-surface-variant uppercase">
              {user?.role ?? 'admin'}
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-label-md text-[12px] font-bold">
            {initials}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-6 pb-12 flex flex-col gap-6">
        {/* Hero */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-label-sm text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Analytics Telemetry · {year === 0 ? 'All Time' : year}
              </span>
            </div>
            <h1 className="font-headline-xl text-2xl sm:text-3xl font-bold text-on-surface leading-tight mb-1">
              College Leaderboard &amp; Department Rankings
            </h1>
            <p className="font-body-md text-sm text-on-surface-variant max-w-2xl">
              Live standings across departments and individual contributors (students, faculty, HODs, and admins)
              combining verified achievements and conducted events.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <select
              value={year}
              onChange={e => setYear(Number(e.target.value))}
              className="px-3 py-2 rounded-lg border border-outline-variant/30 bg-surface-container-lowest text-on-surface text-xs font-semibold"
            >
              <option value={0}>All Time</option>
              {YEARS.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>

            <button
              id="download-audit-btn"
              type="button"
              onClick={() => exportMutation.mutate(year)}
              disabled={exportMutation.isPending || rows.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label-lg text-[12px] font-semibold shadow-sm hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              {exportMutation.isPending ? 'Exporting…' : 'Export Ranking CSV'}
            </button>
          </div>
        </div>

        {/* Metric toggle */}
        <div className="flex items-center gap-1 bg-surface-container rounded-xl p-1 w-fit flex-wrap">
          {METRICS.map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveMetric(m.id)}
              className={`px-3 py-1.5 rounded-lg font-label-md text-xs transition-all ${
                activeMetric === m.id
                  ? 'bg-primary text-on-primary font-semibold shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* 4-KPI row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/20">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-xs text-outline uppercase tracking-wider">Enrolled Students</span>
              <span className="material-symbols-outlined text-[18px] text-outline">school</span>
            </div>
            <div className="flex items-end gap-1.5 mb-0.5">
              <span className="font-headline-lg text-2xl font-bold text-on-surface leading-none tabular-nums">
                {totalEnrolled.toLocaleString()}
              </span>
              <span className="font-label-sm text-xs text-on-surface-variant mb-0.5">
                {summary?.totalDepts ?? rows.length} Depts
              </span>
            </div>
            <p className="font-label-sm text-xs text-on-surface-variant">
              Avg participation:{' '}
              <span className="text-primary font-semibold">
                {summary ? `${summary.avgParticipationRate.toFixed(1)}%` : '—'}
              </span>
            </p>
          </div>

          <div className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/20">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-xs text-outline uppercase tracking-wider">Verified Credentials</span>
              <span className="material-symbols-outlined text-[18px] text-outline">verified</span>
            </div>
            <div className="flex items-end gap-1.5 mb-0.5">
              <span className="font-headline-lg text-2xl font-bold text-on-surface leading-none tabular-nums">
                {summary?.totalVerified ?? 0}
              </span>
              <span className="font-label-sm text-xs text-on-surface-variant mb-0.5">Approved</span>
            </div>
            <p className="font-label-sm text-xs text-on-surface-variant">
              Students w/ certs: <span className="font-semibold">{summary?.totalStudentsWithCreds ?? 0}</span>
            </p>
          </div>

          <div className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/20">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-xs text-outline uppercase tracking-wider">Conducted Events</span>
              <span className="material-symbols-outlined text-[18px] text-outline">event_available</span>
            </div>
            <div className="flex items-end gap-1.5 mb-0.5">
              <span className="font-headline-lg text-2xl font-bold text-on-surface leading-none tabular-nums">
                {totalEvents}
              </span>
              <span className="font-label-sm text-xs text-on-surface-variant mb-0.5">+{totalEvtPts} pts</span>
            </div>
            <p className="font-label-sm text-xs text-on-surface-variant">
              Live, closed, concluded &amp; archived
            </p>
          </div>

          <div className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/20">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-xs text-outline uppercase tracking-wider">Leading Department</span>
              <span className="material-symbols-outlined text-[18px] text-outline">emoji_events</span>
            </div>
            <div className="font-headline-lg text-lg font-bold text-on-surface leading-tight truncate">
              {summary?.topDept?.name ?? rows[0]?.department.name ?? '—'}
            </div>
            <p className="font-label-sm text-xs text-emerald-700 mt-1">
              {summary?.topDept ? `${summary.topDept.rate.toFixed(1)}% participation` : 'No verified data yet'}
            </p>
          </div>
        </div>

        {/* Department Leaderboard table */}
        <div className="bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/20 overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-outline-variant/10 flex-wrap gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="font-headline-sm text-[16px] text-on-surface font-bold">
                Department Leaderboard
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary font-label-sm text-xs font-semibold">
                {year} Standings
              </span>
            </div>
          </div>

          {isLoading ? (
            <div className="p-6 space-y-3">
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="h-12 bg-surface-container rounded-xl animate-pulse" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-8 text-center text-sm text-error">
              Failed to load department rankings.
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-on-surface-variant">
              No department ranking data found for {year}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-surface-container-low">
                    {['Rank', 'Department', 'Enrolled', 'Participation Rate', 'Verified Certs', 'Events', 'Weighted Pts / 100', 'Action'].map(h => (
                      <th key={h} className="px-4 py-3 text-left font-label-sm text-xs text-outline uppercase tracking-wider whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/10">
                  {filteredRows.map(row => (
                    <tr key={row.department.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="px-4 py-4 w-16">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center font-label-md text-[12px] font-bold ${
                          row.rank === 1
                            ? 'bg-amber-400 text-amber-950'
                            : row.rank === 2
                            ? 'bg-slate-200 text-slate-700'
                            : row.rank === 3
                            ? 'bg-orange-200 text-orange-800'
                            : 'bg-surface-container text-on-surface'
                        }`}>
                          {row.rank}
                        </div>
                      </td>

                      <td className="px-4 py-4 min-w-[220px]">
                        <div className="flex items-center gap-2">
                          <span className="font-label-lg text-[13px] text-on-surface font-bold">
                            {row.department.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-label-sm text-xs font-bold">
                            {row.department.code}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-4 font-label-md text-[13px] text-on-surface font-semibold tabular-nums">
                        {row.studentStrength}
                      </td>

                      <td className="px-4 py-4 min-w-[150px]">
                        <div className="font-label-md text-[13px] text-on-surface font-semibold mb-1 tabular-nums">
                          {row.participationRate.toFixed(1)}%
                          <span className="text-outline font-normal ml-1 text-xs">
                            ({row.uniqueStudents} stud.)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(row.participationRate, 100)}%` }}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap tabular-nums">
                        <div className="font-label-md text-[13px] text-on-surface font-semibold">
                          {row.totalCredentials}
                        </div>
                        <div className="font-label-sm text-xs text-on-surface-variant">
                          {row.perHundred.toFixed(1)} / 100 stud
                        </div>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap tabular-nums">
                        <div className="font-label-md text-[13px] text-on-surface font-semibold">
                          {row.publishedEvents ?? 0}
                        </div>
                        <div className="font-label-sm text-xs text-on-surface-variant">
                          +{row.eventPoints ?? 0} pts
                        </div>
                      </td>

                      <td className="px-4 py-4 font-label-md text-[13px] font-bold text-primary tabular-nums">
                        {row.weightedPointsPerHundred.toFixed(1)}
                      </td>

                      <td className="px-4 py-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/analytics/${row.department.id}`)}
                          className="px-2.5 py-1.5 rounded-lg border border-outline-variant/20 text-on-surface font-label-md text-xs hover:bg-surface-container transition-colors whitespace-nowrap"
                        >
                          Breakdown →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Points Over Time Graph */}
        <PointsTrendChart scope="institute" />

        {/* Top Contributors (Students + Faculty/HOD/Admin + Departments) */}
        <ContributorLeaderboard year={year} />
      </main>
    </div>
  );
}
