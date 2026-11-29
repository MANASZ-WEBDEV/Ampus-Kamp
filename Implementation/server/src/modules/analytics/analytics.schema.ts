import { z } from 'zod';

const objectId = (field: string) =>
  z.string().regex(/^[a-f\d]{24}$/i, `Invalid ${field}`);

// ── Shared ────────────────────────────────────────────────────────────────────

const CURRENT_YEAR = new Date().getFullYear();

const yearSchema = z.coerce
  .number()
  .int()
  .refine(y => y === 0 || (y >= 2020 && y <= 2100), 'Year must be 0 (All Time) or between 2020 and 2100')
  .default(CURRENT_YEAR);

// ── Ranking query ─────────────────────────────────────────────────────────────

export const rankingQuerySchema = z.object({
  year:   yearSchema,
  metric: z
    .enum(['participationRate', 'perHundred', 'weightedPoints'])
    .default('participationRate'),
});

export type RankingQuery = z.infer<typeof rankingQuerySchema>;

// ── Breakdown query ───────────────────────────────────────────────────────────

export const breakdownParamsSchema = z.object({
  deptId: objectId('deptId'),
});

export const breakdownQuerySchema = z.object({
  year: yearSchema,
});

export type BreakdownQuery  = z.infer<typeof breakdownQuerySchema>;
export type BreakdownParams = z.infer<typeof breakdownParamsSchema>;

// ── Summary query ─────────────────────────────────────────────────────────────

export const summaryQuerySchema = z.object({
  year: yearSchema,
});

export type SummaryQuery = z.infer<typeof summaryQuerySchema>;

// ── Leaderboard query ─────────────────────────────────────────────────────────

export const leaderboardQuerySchema = z.object({
  year:  yearSchema,
  role:  z.enum(['all', 'student', 'staff']).default('all'),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;

// ── Timeseries query ──────────────────────────────────────────────────────────

export const timeseriesQuerySchema = z.object({
  range: z.enum(['7d', '30d', '1y', 'custom']).default('30d'),
  from:  z.string().optional(),
  to:    z.string().optional(),
  scope: z.enum(['institute', 'department', 'me']).default('institute'),
});

export type TimeseriesQuery = z.infer<typeof timeseriesQuerySchema>;
