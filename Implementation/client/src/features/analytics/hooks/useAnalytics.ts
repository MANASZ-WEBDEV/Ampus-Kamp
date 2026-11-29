import { useQuery, useMutation } from '@tanstack/react-query';
import { getRanking, getBreakdown, getSummary, getMyPoints, getLeaderboard, getTimeseries, exportCsv } from '../api/analytics.api';
import type { AnalyticsMetric, LeaderboardRoleFilter, TimeseriesRange, TimeseriesScope } from '../types';

// ── Cache key factory ─────────────────────────────────────────────────────────

export const analyticsKeys = {
  me:          ()                                                         => ['analytics', 'me'] as const,
  timeseries:  (range: TimeseriesRange, from: string, to: string, scope: TimeseriesScope) =>
    ['analytics', 'timeseries', range, from, to, scope] as const,
  leaderboard: (year: number, role: LeaderboardRoleFilter, limit: number) =>
    ['analytics', 'leaderboard', year, role, limit] as const,
  ranking:     (year: number, metric: AnalyticsMetric)                    =>
    ['analytics', 'ranking', year, metric] as const,
  breakdown:   (deptId: string, year: number)                             =>
    ['analytics', 'breakdown', deptId, year] as const,
  summary:     (year: number)                                             =>
    ['analytics', 'summary', year] as const,
};

const STALE_MS = 5 * 60 * 1_000; // 5 min — mirrors server node-cache TTL

// ── useMyPoints ───────────────────────────────────────────────────────────────

export function useMyPoints() {
  return useQuery({
    queryKey: analyticsKeys.me(),
    queryFn:  getMyPoints,
    staleTime: 30_000,
  });
}

// ── useLeaderboard ────────────────────────────────────────────────────────────

export function useLeaderboard(
  year: number,
  role: LeaderboardRoleFilter = 'all',
  limit = 25,
) {
  return useQuery({
    queryKey: analyticsKeys.leaderboard(year, role, limit),
    queryFn:  () => getLeaderboard(year, role, limit),
    staleTime: 60_000,
  });
}

// ── useTimeseries ─────────────────────────────────────────────────────────────

export function useTimeseries(params: {
  range: TimeseriesRange;
  from?: string;
  to?:   string;
  scope?: TimeseriesScope;
}) {
  const scope = params.scope ?? 'institute';
  const from  = params.from ?? '';
  const to    = params.to ?? '';
  return useQuery({
    queryKey: analyticsKeys.timeseries(params.range, from, to, scope),
    queryFn:  () => getTimeseries({ ...params, scope }),
    staleTime: 60_000,
    enabled: params.range !== 'custom' || (Boolean(from) && Boolean(to)),
  });
}

// ── useRanking ────────────────────────────────────────────────────────────────

export function useRanking(year: number, metric: AnalyticsMetric = 'participationRate') {
  return useQuery({
    queryKey: analyticsKeys.ranking(year, metric),
    queryFn:  () => getRanking(year, metric),
    staleTime: STALE_MS,
  });
}

// ── useBreakdown ──────────────────────────────────────────────────────────────

export function useBreakdown(deptId: string | undefined, year: number) {
  return useQuery({
    queryKey: analyticsKeys.breakdown(deptId ?? '', year),
    queryFn:  () => getBreakdown(deptId!, year),
    enabled:  !!deptId,
    staleTime: STALE_MS,
  });
}

// ── useSummary ────────────────────────────────────────────────────────────────

export function useSummary(year: number) {
  return useQuery({
    queryKey: analyticsKeys.summary(year),
    queryFn:  () => getSummary(year),
    staleTime: STALE_MS,
  });
}

// ── useExportCsv ──────────────────────────────────────────────────────────────

/** Imperative download — useMutation, not useQuery (user-triggered action). */
export function useExportCsv() {
  return useMutation({
    mutationFn: (year: number) => exportCsv(year),
  });
}
