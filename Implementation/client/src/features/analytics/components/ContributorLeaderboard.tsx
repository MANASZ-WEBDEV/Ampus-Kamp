import { useState } from 'react';
import { useLeaderboard } from '../hooks/useAnalytics';
import type { LeaderboardRoleFilter } from '../types';

const ROLE_TABS: { key: LeaderboardRoleFilter; label: string }[] = [
  { key: 'all',     label: 'All' },
  { key: 'student', label: 'Students' },
  { key: 'staff',   label: 'Faculty & Staff' },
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
  const [role, setRole] = useState<LeaderboardRoleFilter>('all');
  const { data: entries = [], isLoading, isError } = useLeaderboard(year, role, limit);

  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-sm overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between border-b border-outline-variant/15 flex-wrap gap-3">
        <div>
          <h2 className="font-title-md text-[16px] text-on-surface font-bold flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">emoji_events</span>
            Top Contributors Leaderboard
          </h2>
          <p className="font-label-sm text-xs text-on-surface-variant mt-0.5">
            {year} · Verified achievements + conducted events
          </p>
        </div>

        <div className="flex items-center gap-1 bg-surface-container rounded-xl p-1">
          {ROLE_TABS.map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setRole(tab.key)}
              className={`px-3 py-1.5 rounded-lg font-label-md text-xs transition-all ${
                role === tab.key
                  ? 'bg-primary text-on-primary font-semibold shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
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
          Failed to load contributor leaderboard.
        </div>
      ) : entries.length === 0 ? (
        <div className="p-8 text-center text-sm text-on-surface-variant">
          No contributor points recorded for {year} yet.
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
