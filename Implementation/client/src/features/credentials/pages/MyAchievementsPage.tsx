import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppBar } from '@/components/layout/AppBar';
import { BottomNav } from '@/components/layout/BottomNav';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useMyPoints } from '@/features/analytics/hooks/useAnalytics';
import { PointsTrendChart } from '@/features/analytics/components/PointsTrendChart';
import { useMyCredentials } from '../hooks/useCredentials';
import { CredentialCard } from '../components/CredentialCard';

const TABS = [
  { key: 'all', label: 'All', icon: 'apps' },
  { key: 'verified', label: 'Verified', icon: 'verified' },
  { key: 'pending', label: 'Pending', icon: 'schedule' },
  { key: 'rejected', label: 'Rejected', icon: 'cancel' },
] as const;

type TabKey = typeof TABS[number]['key'];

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
    <div className="bg-surface-container-lowest rounded-2xl p-4 sm:p-5 border border-outline-variant/25 shadow-sm flex flex-col justify-between gap-2.5">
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

/**
 * MyAchievementsPage  /badges
 * Credential & achievement portfolio for students and staff.
 */
export default function MyAchievementsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: credentials = [], isLoading, error, refetch } = useMyCredentials();
  const { data: myPoints } = useMyPoints();

  const [activeTab, setActiveTab] = useState<TabKey>('all');
  const [search, setSearch] = useState('');

  const counts = {
    all: credentials.length,
    verified: credentials.filter(c => c.verification.status === 'verified').length,
    pending: credentials.filter(c => c.verification.status === 'pending').length,
    rejected: credentials.filter(c => c.verification.status === 'rejected').length,
  };

  const filtered = credentials.filter(c => {
    if (activeTab !== 'all' && c.verification.status !== activeTab) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const title =
      (typeof c.courseId === 'object' && c.courseId?.name) ||
      c.otherCourseName ||
      c.issuer;
    return (
      title.toLowerCase().includes(q) ||
      c.issuer.toLowerCase().includes(q) ||
      c.certificateId.toLowerCase().includes(q)
    );
  });

  const isStaff = user?.role !== 'student';

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-12">
      <AppBar subtitle="Achievements & Badges" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* ── Breadcrumb + Status ─────────────────────────────────────────── */}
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
            <span className="font-semibold text-on-surface">Achievements &amp; Badges</span>
          </div>

          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-lowest border border-outline-variant/25 text-[11px] font-medium text-on-surface-variant w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {user?.name ?? 'Account'} · {typeof user?.department === 'object' && user.department?.code ? user.department.code : 'Campus'}
          </span>
        </div>

        {/* ── Hero Header & Primary CTA ───────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-1 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">military_tech</span>
              Verified Credential Portfolio
            </p>
            <h1 className="font-headline-xl text-2xl sm:text-4xl font-bold text-on-surface tracking-tight leading-tight">
              My Achievements
            </h1>
            <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
              {isStaff
                ? 'Track your verified certifications and conducted events contributing to your leaderboard standing.'
                : 'Manage your submitted certifications, track faculty verification status, and monitor earned activity points.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="px-3.5 py-2.5 rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-on-surface text-xs font-semibold shadow-sm hover:bg-surface-container transition-colors"
            >
              View Profile
            </button>
            <button
              id="fab-add-achievement"
              type="button"
              onClick={() => navigate('/achievements/add')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold shadow-sm hover:bg-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]">add_circle</span>
              Add Achievement
            </button>
          </div>
        </div>

        {/* ── 4-KPI Strip ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Total Activity Points"
            value={myPoints?.totalPoints ?? 0}
            unit="pts"
            sub={
              isStaff
                ? `${myPoints?.eventPoints ?? 0} evt + ${myPoints?.credentialPoints ?? 0} cert pts`
                : `${myPoints?.verifiedCount ?? counts.verified} verified cert${counts.verified === 1 ? '' : 's'}`
            }
            icon="stars"
          />
          <KpiCard
            label="Verified"
            value={counts.verified}
            unit="certs"
            sub="Approved & counted in ranking"
            icon="verified"
          />
          <KpiCard
            label="Pending Review"
            value={counts.pending}
            unit="in queue"
            sub="Editable until verified"
            icon="schedule"
          />
          <KpiCard
            label="Needs Resubmit"
            value={counts.rejected}
            unit="rejected"
            sub="Review faculty note to fix"
            icon="error_outline"
          />
        </div>

        {/* ── Filter & Search Bar ─────────────────────────────────────────── */}
        <div className="bg-surface-container-lowest rounded-2xl px-4 py-3 border border-outline-variant/25 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {TABS.map(tab => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                    }`}
                >
                  <span className="material-symbols-outlined text-[15px]">{tab.icon}</span>
                  {tab.label}
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${active ? 'bg-on-primary/20 text-on-primary' : 'bg-surface-container text-outline'
                      }`}
                  >
                    {counts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-72">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[17px]">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search course, issuer, or cert ID…"
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-surface-container-low text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>
        </div>

        {/* ── Credentials Grid ────────────────────────────────────────────── */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-44 rounded-2xl bg-surface-container-lowest border border-outline-variant/25 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-error-container/40 border border-error/25 text-sm flex items-start gap-3">
            <span className="material-symbols-outlined text-[20px] text-error shrink-0">error</span>
            <div>
              <p className="font-semibold text-on-surface">Failed to load credentials</p>
              <button type="button" onClick={() => refetch()} className="mt-1 underline text-xs text-primary font-semibold">
                Retry
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 p-12 text-center flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-[32px]">military_tech</span>
            </div>
            <div>
              <p className="font-semibold text-on-surface">
                {credentials.length === 0 ? 'No achievements yet' : 'No matching achievements'}
              </p>
              <p className="text-sm text-on-surface-variant mt-1">
                {credentials.length === 0
                  ? 'Upload your first certificate to earn verified points.'
                  : 'Try switching tabs or clearing your search filter.'}
              </p>
            </div>
            {credentials.length === 0 && (
              <button
                type="button"
                onClick={() => navigate('/achievements/add')}
                className="mt-1 px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors"
              >
                Add Achievement
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map(cred => (
              <CredentialCard
                key={cred._id}
                credential={cred}
                onEdit={c => navigate('/achievements/add', { state: { edit: c } })}
                onResubmit={c => navigate('/achievements/add', { state: { resubmit: c } })}
              />
            ))}
          </div>
        )}

        {/* ── Points Timeline ─────────────────────────────────────────────── */}
        <PointsTrendChart scope="me" title="My Points Over Time" />
      </main>

      <BottomNav />
    </div>
  );
}
