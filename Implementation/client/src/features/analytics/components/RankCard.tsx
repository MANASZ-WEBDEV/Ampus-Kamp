import { useNavigate } from 'react-router-dom';
import type { DeptRankRow, AnalyticsMetric } from '../types';

const MEDAL: Record<number, { bg: string; text: string; icon: string }> = {
  1: { bg: 'bg-amber-100',  text: 'text-amber-700',  icon: 'emoji_events' },
  2: { bg: 'bg-slate-200',  text: 'text-slate-700',  icon: 'emoji_events' },
  3: { bg: 'bg-orange-100', text: 'text-orange-700', icon: 'emoji_events' },
};

interface RankCardProps {
  row:          DeptRankRow;
  activeMetric: AnalyticsMetric;
}

export function RankCard({ row, activeMetric }: RankCardProps) {
  const navigate = useNavigate();
  const medal    = MEDAL[row.rank];
  const rankStr  = String(row.rank).padStart(2, '0');

  return (
    <div
      id={`rank-card-${row.department.id}`}
      role="button"
      tabIndex={0}
      onClick={() => navigate(`/analytics/${row.department.id}`)}
      onKeyDown={e => e.key === 'Enter' && navigate(`/analytics/${row.department.id}`)}
      className="group bg-surface-container-lowest rounded-2xl px-5 py-4 border border-outline-variant/25 shadow-sm hover:shadow-md hover:border-primary/40 transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
    >
      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        {/* Left: Rank badge + Department identity */}
        <div className="flex items-center gap-3.5 lg:w-[34%] min-w-0">
          <div className="flex-shrink-0">
            {medal ? (
              <span className={`w-10 h-10 rounded-xl ${medal.bg} ${medal.text} flex items-center justify-center`}>
                <span className="material-symbols-outlined text-[20px]">{medal.icon}</span>
              </span>
            ) : (
              <span className="w-10 h-10 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-center font-label-md text-xs font-bold text-on-surface-variant">
                {rankStr}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold tracking-wider text-outline uppercase">
                #{rankStr} Rank
              </span>
              <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-bold">
                {row.department.code}
              </span>
            </div>
            <h3 className="font-title-sm text-[15px] font-bold text-on-surface truncate mt-0.5">
              {row.department.name}
            </h3>
            <p className="text-xs text-on-surface-variant truncate mt-0.5">
              {row.studentStrength > 0
                ? `${row.uniqueStudents} / ${row.studentStrength} enrolled active`
                : `${row.uniqueStudents} active contributor${row.uniqueStudents === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {/* Middle: 4-metric telemetry strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 bg-surface-container-low/60 rounded-xl px-4 py-3 border border-outline-variant/15">
          <div>
            <p className={`text-[10px] font-semibold uppercase tracking-wider ${activeMetric === 'participationRate' ? 'text-primary' : 'text-outline'}`}>
              Participation
            </p>
            <p className="text-base font-extrabold text-on-surface tabular-nums mt-0.5">
              {row.participationRate.toFixed(1)}%
            </p>
            <p className="text-[11px] text-on-surface-variant">
              {row.uniqueStudents} w/ certs
            </p>
          </div>

          <div>
            <p className={`text-[10px] font-semibold uppercase tracking-wider ${activeMetric === 'perHundred' ? 'text-primary' : 'text-outline'}`}>
              Certs / 100
            </p>
            <p className="text-base font-extrabold text-on-surface tabular-nums mt-0.5">
              {row.perHundred.toFixed(1)}
            </p>
            <p className="text-[11px] text-on-surface-variant">
              {row.totalCredentials} verified ({row.credentialPoints ?? 0} pts)
            </p>
          </div>

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-outline">
              Events Cond.
            </p>
            <p className="text-base font-extrabold text-on-surface tabular-nums mt-0.5">
              {row.publishedEvents ?? 0} Evts
            </p>
            <p className="text-[11px] text-emerald-700 font-medium">
              +{row.eventPoints ?? 0} pts earned
            </p>
          </div>

          <div>
            <p className={`text-[10px] font-semibold uppercase tracking-wider ${activeMetric === 'weightedPoints' ? 'text-primary' : 'text-outline'}`}>
              {row.studentStrength > 0 ? 'Composite Wt.' : 'Total Score'}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-base font-extrabold text-on-surface tabular-nums">
                {row.studentStrength > 0
                  ? row.weightedPointsPerHundred.toFixed(1)
                  : (row.totalPoints ?? 0)}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-primary text-on-primary text-[10px] font-bold tabular-nums">
                {row.totalPoints ?? 0} PTS
              </span>
            </div>
            <p className="text-[11px] text-on-surface-variant">
              Combined dept pts
            </p>
          </div>
        </div>

        {/* Right: Inspect CTA */}
        <div className="flex items-center justify-end lg:w-auto shrink-0">
          <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-xs font-semibold text-on-surface group-hover:border-primary/40 group-hover:text-primary transition-colors">
            Inspect Breakdown
            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
          </span>
        </div>
      </div>
    </div>
  );
}
