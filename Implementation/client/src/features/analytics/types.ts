// ── Metric types ──────────────────────────────────────────────────────────────

export type AnalyticsMetric =
  | 'participationRate'
  | 'perHundred'
  | 'weightedPoints';

// ── Ranking ───────────────────────────────────────────────────────────────────

export interface DeptRankRow {
  rank:                     number;
  department:               { id: string; code: string; name: string };
  studentStrength:          number;
  uniqueStudents:           number;
  totalCredentials:         number;
  participationRate:        number;   // uniqueStudents / strength * 100
  perHundred:               number;   // totalCredentials / strength * 100
  weightedPointsPerHundred: number;   // (Σ(tierPoints[tier] * count) + eventPoints) / strength * 100
  publishedEvents?:         number;
  eventPoints?:             number;
}

// ── Contributor Leaderboard ───────────────────────────────────────────────────

export type LeaderboardRoleFilter = 'all' | 'student' | 'staff';

export interface LeaderboardEntry {
  rank: number;
  user: {
    id:           string;
    name:         string;
    enrollmentNo: string;
    role:         string;
    department:   { id: string; code: string; name: string } | null;
  };
  credentialPoints:     number;
  eventPoints:          number;
  totalPoints:          number;
  verifiedCerts:        number;
  publishedEventsCount: number;
}

// ── Breakdown ─────────────────────────────────────────────────────────────────

export interface CategoryCount { category: string; count: number }
export interface TierCount     { tier: string;     count: number }
export interface TopCourse     { name: string; issuer: string; count: number }

export interface DeptBreakdown {
  byCategory: CategoryCount[];
  byTier:     TierCount[];
  topCourses: TopCourse[];
}

// ── Institute summary ─────────────────────────────────────────────────────────

export interface InstituteSummary {
  totalDepts:             number;
  totalVerified:          number;
  totalStudentsWithCreds: number;
  avgParticipationRate:   number;
  topDept:                { name: string; rate: number } | null;
  byTier:                 Record<string, number>;
}
