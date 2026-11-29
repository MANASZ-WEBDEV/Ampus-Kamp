import { useState } from 'react';
import { useLeaderboard, useRanking } from '../hooks/useAnalytics';
import type { LeaderboardRoleFilter } from '../types';

type LeaderboardTab = LeaderboardRoleFilter | 'departments';

const ROLE_TABS: { key: LeaderboardTab; label: string }[] = [
  { key: 'all',         label: 'All' },
  { key: 'student',     label: 'Students' },
  { key: 'staff',       label: 'Faculty & Staff' },
  { key: 'departments', label: 'Departments' },
];

const ROLE_LABEL: Record<string, { text: string; cls: string }> = {
  student:   { text: 'Student',  cls: 'bg-sky-50 text-sky-700' },
  faculty:   { text: 'Faculty',  cls: 'bg-emerald-50 text-emerald-700' },
  dept_head: { text: 'HOD',      cls: 'bg-purple-50 text-purple-700' },
  admin:     { text: 'Admin',    cls: 'bg-amber-50 text-amber-800' },
};

interface ContributorLeaderboardProps {
  year: number;
  limit?: number;
}

export function ContributorLeaderboard({ year, limit = 25 }: ContributorLeaderboardProps) {
  const [tab, setTab] = useState<LeaderboardTab>('all');
  const isDeptTab = tab === 'departments';

  const {
    data: entries = [],
    isLoading: loadingUsers,
    isError: errorUsers,
  } = useLeaderboard(year, isDeptTab ? 'all' : tab, limit);

  const {
    data: deptRows = [],
    isLoading: loadingDepts,
    isError: errorDepts,
  } = useRanking(year, 'weightedPoints');

  const sortedDepts = [...deptRows]
    .sort((a, b) => (b.totalPoints ?? 0) - (a.totalPoints ?? 0) || b.weightedPointsPerHundred - a.weightedPointsPerHundred)
    .map((d, idx) => ({ ...d, standingsRank: idx + 1 }));

  const isLoading = isDeptTab ? loadingDepts : loadingUsers;
  const isError   = isDeptTab ? errorDepts : errorUsers;
  const yearLabel = year === 0 ? 'All Time' : String(year);

  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-sm overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between border-b border-outline-variant/15 flex-wrap gap-3">
        <div>
          <h2 className="font-title-md text-[16px] text-on-surface font-bold flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">emoji_events</span>
            {isDeptTab ? 'Department Standings' : 'Top Contributors Leaderboard'}
          </h2>
          <p className="font-label-sm text-xs text-on-surface-variant mt-0.5">
            {yearLabel} · {isDeptTab
              ? 'Combined points of Students, Faculty & HOD per department'
              : 'Verified achievements + conducted events'}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-surface-container rounded-xl p-1 flex-wrap">
          {ROLE_TABS.map(t => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg font-label-md text-xs transition-all ${
                tab === t.key
                  ? 'bg-primary text-on-primary font-semibold shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="p-5 space-y-2.5">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="h-12 bg-surface-variant/60 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="p-8 text-center text-sm text-error">
          Failed to load leaderboard.
        </div>
      ) : isDeptTab ? (
        sortedDepts.length === 0 ? (
          <div className="p-8 text-center text-sm text-on-surface-variant">
            No department points recorded for {yearLabel} yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-outline-variant/15 bg-surface-container/40 text-[11px] uppercase tracking-wider text-outline font-semibold">
                  <th className="py-2.5 px-4 w-12">#</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4 text-right">Certs</th>
                  <th className="py-2.5 px-4 text-right">Events</th>
                  <th className="py-2.5 px-4 text-right">Total Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/10 text-sm">
                {sortedDepts.map(row => (
                  <tr key={row.department.id} className="hover:bg-surface-container/30 transition-colors">
                    <td className="py-3 px-4 font-bold tabular-nums text-on-surface-variant">
                      {row.standingsRank <= 3 ? (
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                            row.standingsRank === 1
                              ? 'bg-amber-100 text-amber-800'
                              : row.standingsRank === 2
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-orange-100 text-orange-800'
                          }`}
                        >
                          {row.standingsRank}
                        </span>
                      ) : (
                        row.standingsRank
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-on-surface">{row.department.name}</span>
                        <span className="px-2 py-0.5 rounded bg-surface-container text-xs font-medium text-on-surface-variant">
                          {row.department.code}
                        </span>
                      </div>
                      <p className="text-xs text-outline">
                        {row.uniqueStudents} / {row.studentStrength} students w/ certs
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-on-surface-variant">
                      {row.totalCredentials} ({row.credentialPoints ?? 0} pts)
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-on-surface-variant">
                      {row.publishedEvents ?? 0} ({row.eventPoints ?? 0} pts)
                    </td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-primary">
                      {row.totalPoints ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : entries.length === 0 ? (
        <div className="p-8 text-center text-sm text-on-surface-variant">
          No contributor points recorded for {yearLabel} yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-outline-variant/15 bg-surface-container/40 text-[11px] uppercase tracking-wider text-outline font-semibold">
                <th className="py-2.5 px-4 w-12">#</th>
                <th className="py-2.5 px-4">Contributor</th>
                <th className="py-2.5 px-4">Dept</th>
                <th className="py-2.5 px-4 text-right">Certs</th>
                <th className="py-2.5 px-4 text-right">Events</th>
                <th className="py-2.5 px-4 text-right">Total Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10 text-sm">
              {entries.map(item => {
                const badge = ROLE_LABEL[item.user.role] ?? {
                  text: item.user.role,
                  cls:  'bg-surface-container text-on-surface-variant',
                };
                return (
                  <tr key={item.user.id} className="hover:bg-surface-container/30 transition-colors">
                    <td className="py-3 px-4 font-bold tabular-nums text-on-surface-variant">
                      {item.rank <= 3 ? (
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                            item.rank === 1
                              ? 'bg-amber-100 text-amber-800'
                              : item.rank === 2
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-orange-100 text-orange-800'
                          }`}
                        >
                          {item.rank}
                        </span>
                      ) : (
                        item.rank
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-on-surface">{item.user.name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.cls}`}>
                          {badge.text}
                        </span>
                      </div>
                      <p className="text-xs text-outline">{item.user.enrollmentNo}</p>
                    </td>
                    <td className="py-3 px-4">
                      {item.user.department ? (
                        <span className="px-2 py-0.5 rounded bg-surface-container text-xs font-medium text-on-surface-variant">
                          {item.user.department.code}
                        </span>
                      ) : (
                        <span className="text-xs text-outline">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-on-surface-variant">
                      {item.verifiedCerts} ({item.credentialPoints} pts)
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-on-surface-variant">
                      {item.publishedEventsCount} ({item.eventPoints} pts)
                    </td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-primary">
                      {item.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
