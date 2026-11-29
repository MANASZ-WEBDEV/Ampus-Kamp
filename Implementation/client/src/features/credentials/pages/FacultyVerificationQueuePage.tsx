import { useState, useMemo } from 'react';
import { AppBar } from '@/components/layout/AppBar';
import { BottomNav } from '@/components/layout/BottomNav';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  useCourseSearch,
  usePendingCredentials,
  useMyApprovals,
  useVerifyParticipation,
} from '../hooks/useCredentials';
import { VerifyModal } from '../components/VerifyModal';
import type { Credential, Participation } from '../types';

type QueueItem =
  | { kind: 'credential'; item: Credential }
  | { kind: 'participation'; item: Participation };

const TIER_LABELS: Record<Credential['tier'], string> = {
  pass: 'Pass',
  elite: 'Elite',
  elite_silver: 'Elite + Silver',
  elite_gold: 'Elite + Gold',
};

function getCourseName(cred: Credential): string {
  if (cred.courseId && typeof cred.courseId === 'object' && cred.courseId.name) {
    return cred.courseId.name;
  }
  return cred.otherCourseName || 'Course Certificate';
}

function getCourseCategory(cred: Credential): string {
  if (cred.courseId && typeof cred.courseId === 'object' && cred.courseId.category) {
    return cred.courseId.category;
  }
  return 'Other / Custom';
}

function getStudentLabel(cred: Credential): { name: string; enrollmentNo?: string } {
  if (cred.studentId && typeof cred.studentId === 'object') {
    return {
      name: cred.studentId.name || 'Student',
      enrollmentNo: cred.studentId.enrollmentNo,
    };
  }
  return { name: 'Student' };
}

function formatSession(session: string, year: number): string {
  const s = session?.trim() ?? '';
  if (!s) return String(year);
  return s.includes(String(year)) ? s : `${s} ${year}`;
}

function resolveProofUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const apiBase = import.meta.env.VITE_API_URL as string | undefined;
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    const origin = new URL(apiBase).origin;
    return `${origin}${url.startsWith('/') ? url : `/${url}`}`;
  }
  return url;
}

export default function FacultyVerificationQueuePage() {
  const { user } = useAuth();
  const { data: credentials = [], isLoading, isError, refetch } = usePendingCredentials();
  const {
    data: approvals = [],
    isLoading: approvalsLoading,
    isError: approvalsError,
    refetch: refetchApprovals,
  } = useMyApprovals();
  const { data: catalogCourses = [] } = useCourseSearch();
  const { mutateAsync: verifyParticipationMut } = useVerifyParticipation();

  const [activeTab, setActiveTab] = useState<'pending' | 'approvals'>('pending');
  const [selected, setSelected] = useState<QueueItem | null>(null);
  const [search, setSearch]     = useState('');
  const [issuerFilter, setIssuerFilter] = useState<string>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const activeSource = activeTab === 'pending' ? credentials : approvals;

  const issuers = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeSource) {
      if (c.issuer) set.add(c.issuer);
    }
    return [...set].sort();
  }, [activeSource]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of approvals) {
      const cat = getCourseCategory(c);
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    for (const c of catalogCourses) {
      if (c.category && !counts.has(c.category)) counts.set(c.category, 0);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [approvals, catalogCourses]);

  const courseOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of activeSource) {
      const name = getCourseName(c);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const allNames = new Set<string>([
      ...catalogCourses.map(c => c.name),
      ...counts.keys(),
    ]);
    return [...allNames]
      .sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b))
      .map(name => ({ name, count: counts.get(name) ?? 0 }));
  }, [catalogCourses, activeSource]);

  const filtered = useMemo(() => {
    let list = activeSource;
    if (issuerFilter !== 'all') {
      list = list.filter(c => c.issuer === issuerFilter);
    }
    if (courseFilter !== 'all') {
      list = list.filter(c => getCourseName(c) === courseFilter);
    }
    if (activeTab === 'approvals' && categoryFilter !== 'all') {
      list = list.filter(c => getCourseCategory(c) === categoryFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(c => {
        const student = getStudentLabel(c);
        const courseName = getCourseName(c);
        return `${student.name} ${student.enrollmentNo ?? ''} ${courseName} ${c.issuer} ${c.certificateId} ${c.session} ${c.year}`
          .toLowerCase()
          .includes(q);
      });
    }
    return list;
  }, [activeSource, activeTab, issuerFilter, courseFilter, categoryFilter, search]);

  const groupedApprovals = useMemo(() => {
    if (activeTab !== 'approvals') return [];
    const groups = new Map<string, Credential[]>();
    for (const cred of filtered) {
      const cat = getCourseCategory(cred);
      const arr = groups.get(cat) ?? [];
      arr.push(cred);
      groups.set(cat, arr);
    }
    return [...groups.entries()].map(([category, items]) => ({ category, items }));
  }, [activeTab, filtered]);

  async function handleVerifyParticipation(id: string, verdict: 'verified' | 'rejected', reason?: string) {
    await verifyParticipationMut({ id, input: { verdict, reason } });
  }

  return (
    <div className="min-h-screen bg-background font-body-md text-on-surface antialiased">
      <AppBar subtitle="Verification Queue" />

      <main className="w-full pt-16 max-w-5xl mx-auto px-4 lg:px-8 pb-28 lg:pb-12">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="py-5 border-b border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-on-surface-variant mb-1">
              <span>Verified Academic Portal</span>
              <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              <span className="text-primary font-semibold">Faculty Verification Queue</span>
            </div>
            <h1 className="font-headline-lg text-2xl font-bold text-on-surface">
              Credential Verification Queue
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Review student certificate submissions for {typeof user?.department === 'object' ? user.department.code : (user?.department ?? 'your department')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs font-semibold">
              {credentials.length} pending
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold">
              {approvals.length} approved
            </span>
            <button
              onClick={() => { refetch(); refetchApprovals(); }}
              className="p-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant transition-colors"
              title="Refresh queue"
            >
              <span className="material-symbols-outlined text-[18px]">refresh</span>
            </button>
          </div>
        </div>

        {/* ── Tabs: Pending Queue | My Approvals ──────────────────────────── */}
        <div className="mt-4 flex items-center gap-2 border-b border-outline-variant/15 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeTab === 'pending'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            Pending Queue ({credentials.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeTab === 'approvals'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            My Approvals ({approvals.length})
          </button>
        </div>

        {/* ── Search, Category, Course & Issuer Filters ───────────────────── */}
        <div className="mt-4 flex flex-col sm:flex-row flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by student, enrollment no, course, or cert ID..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-surface-container-lowest border border-outline-variant/20
                         text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          {activeTab === 'approvals' && categories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              aria-label="Filter by course category"
              className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant/20
                         text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All Categories ({approvals.length})</option>
              {categories.map(cat => (
                <option key={cat.name} value={cat.name}>
                  {cat.count > 0 ? `${cat.name} (${cat.count})` : cat.name}
                </option>
              ))}
            </select>
          )}
          {courseOptions.length > 0 && (
            <select
              value={courseFilter}
              onChange={e => setCourseFilter(e.target.value)}
              aria-label="Filter by course"
              className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant/20
                         text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 max-w-full sm:max-w-[240px]"
            >
              <option value="all">All Courses ({activeSource.length})</option>
              {courseOptions.map(opt => (
                <option key={opt.name} value={opt.name}>
                  {opt.count > 0 ? `${opt.name} (${opt.count})` : opt.name}
                </option>
              ))}
            </select>
          )}
          {issuers.length > 0 && (
            <select
              value={issuerFilter}
              onChange={e => setIssuerFilter(e.target.value)}
              aria-label="Filter by issuer"
              className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant/20
                         text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All Issuers ({activeSource.length})</option>
              {issuers.map(iss => (
                <option key={iss} value={iss}>{iss}</option>
              ))}
            </select>
          )}
        </div>

        {/* ── Loading ─────────────────────────────────────────────────────── */}
        {(activeTab === 'pending' ? isLoading : approvalsLoading) && (
          <div className="mt-5 flex flex-col gap-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-28 rounded-2xl bg-surface-container-high animate-pulse" />
            ))}
          </div>
        )}

        {/* ── Error ───────────────────────────────────────────────────────── */}
        {(activeTab === 'pending' ? (isError && !isLoading) : (approvalsError && !approvalsLoading)) && (
          <div className="mt-6 p-6 rounded-2xl bg-error-container/30 border border-error/20 flex flex-col items-center gap-3 text-center">
            <span className="material-symbols-outlined text-[32px] text-error">error_outline</span>
            <p className="text-sm font-semibold text-on-surface">
              {activeTab === 'pending' ? "Couldn't load pending credentials." : "Couldn't load your approvals."}
            </p>
            <button
              onClick={() => (activeTab === 'pending' ? refetch() : refetchApprovals())}
              className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {/* ── Empty State ─────────────────────────────────────────────────── */}
        {!(activeTab === 'pending' ? isLoading || isError : approvalsLoading || approvalsError) && filtered.length === 0 && (
          <div className="mt-8 p-10 rounded-2xl bg-surface-container-lowest border border-outline-variant/15 flex flex-col items-center gap-3 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px] text-emerald-600">task_alt</span>
            </div>
            <div>
              <h2 className="font-headline-sm text-base font-bold text-on-surface">
                {activeSource.length === 0
                  ? (activeTab === 'pending' ? 'Verification queue is clear' : 'No approvals yet')
                  : 'No matching submissions'}
              </h2>
              <p className="text-xs text-on-surface-variant mt-1 max-w-sm">
                {activeSource.length === 0
                  ? (activeTab === 'pending'
                      ? 'All student credential submissions for your department have been reviewed.'
                      : 'Certificates you approve will appear here, grouped by course category.')
                  : 'Try clearing your search or filters.'}
              </p>
            </div>
            {(search || issuerFilter !== 'all' || courseFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                onClick={() => { setSearch(''); setIssuerFilter('all'); setCourseFilter('all'); setCategoryFilter('all'); }}
                className="px-4 py-2 rounded-xl bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high"
              >
                Clear Filters
              </button>
            )}
          </div>
        )}

        {/* ── Pending Credentials List ────────────────────────────────────── */}
        {activeTab === 'pending' && !isLoading && !isError && filtered.length > 0 && (
          <div className="mt-5 flex flex-col gap-3">
            {filtered.map(cred => {
              const student = getStudentLabel(cred);
              const courseName = getCourseName(cred);
              return (
                <article
                  key={cred._id}
                  className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/20
                             shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                        {cred.issuer}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-secondary-fixed/60 text-on-secondary-fixed text-xs font-semibold">
                        {TIER_LABELS[cred.tier] ?? cred.tier}
                      </span>
                      <span className="text-xs text-on-surface-variant">
                        {formatSession(cred.session, cred.year)}
                      </span>
                    </div>

                    <h2 className="font-headline-sm text-base font-bold text-on-surface truncate">
                      {student.name}
                      {student.enrollmentNo && (
                        <span className="font-normal text-sm text-on-surface-variant ml-2">
                          · {student.enrollmentNo}
                        </span>
                      )}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                      <span className="font-medium text-on-surface">{courseName}</span>
                      <span>•</span>
                      <span className="font-code-sm">Cert ID: {cred.certificateId}</span>
                      <span>•</span>
                      <span>
                        Submitted {new Date(cred.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric', month: 'short', year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {cred.proofUrl && (
                      <a
                        href={resolveProofUrl(cred.proofUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high
                                   text-on-surface text-xs font-semibold flex items-center gap-1 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                        View Proof
                      </a>
                    )}
                    <button
                      id={`verify-cred-${cred._id}`}
                      onClick={() => setSelected({ kind: 'credential', item: cred })}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-on-primary
                                 text-xs font-semibold shadow-sm transition-all flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">fact_check</span>
                      Review &amp; Verify
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* ── My Approvals (grouped by course category) ───────────────────── */}
        {activeTab === 'approvals' && !approvalsLoading && !approvalsError && groupedApprovals.length > 0 && (
          <div className="mt-5 flex flex-col gap-6">
            {groupedApprovals.map(group => (
              <section key={group.category} className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-headline-sm text-sm font-bold text-on-surface uppercase tracking-wider">
                    {group.category}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                    {group.items.length} approved
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {group.items.map(cred => {
                    const student = getStudentLabel(cred);
                    const courseName = getCourseName(cred);
                    return (
                      <article
                        key={cred._id}
                        className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/20
                                   shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                              Verified
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                              {cred.issuer}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-secondary-fixed/60 text-on-secondary-fixed text-xs font-semibold">
                              {TIER_LABELS[cred.tier] ?? cred.tier}
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              {formatSession(cred.session, cred.year)}
                            </span>
                          </div>

                          <h3 className="font-headline-sm text-base font-bold text-on-surface truncate">
                            {student.name}
                            {student.enrollmentNo && (
                              <span className="font-normal text-sm text-on-surface-variant ml-2">
                                · {student.enrollmentNo}
                              </span>
                            )}
                          </h3>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                            <span className="font-medium text-on-surface">{courseName}</span>
                            <span>•</span>
                            <span className="font-code-sm">Cert ID: {cred.certificateId}</span>
                            {cred.verification?.verifiedAt && (
                              <>
                                <span>•</span>
                                <span>
                                  Approved {new Date(cred.verification.verifiedAt).toLocaleDateString('en-IN', {
                                    day: 'numeric', month: 'short', year: 'numeric',
                                  })}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {cred.proofUrl && (
                          <a
                            href={resolveProofUrl(cred.proofUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 px-3 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high
                                       text-on-surface text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                            View Proof
                          </a>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {selected && (
        <VerifyModal
          item={selected.item}
          type={selected.kind}
          onClose={() => setSelected(null)}
          onVerify={
            selected.kind === 'participation'
              ? handleVerifyParticipation
              : undefined
          }
        />
      )}

      <BottomNav />
    </div>
  );
}
