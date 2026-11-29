import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AppBar } from '@/components/layout/AppBar';
import { BottomNav } from '@/components/layout/BottomNav';
import { useAuth } from '@/features/auth/context/AuthContext';
import { apiClient } from '@/lib/apiClient';
import { updateRegistration, respondMember } from '../api/registrations.api';
import { registrationKeys, useMyRegistrationsHub } from '../hooks/useRegistration';
import type { MyHubRegistration } from '../types';

type HubTab = 'active' | 'forming' | 'past' | 'posts';

const TABS: { key: HubTab; label: string; icon: string }[] = [
  { key: 'active',  label: 'Active',                 icon: 'event_available' },
  { key: 'forming', label: 'Teams Forming & Invites', icon: 'group_add' },
  { key: 'past',    label: 'Past & Withdrawn',       icon: 'history' },
  { key: 'posts',   label: 'My Posts & Looking',     icon: 'campaign' },
];

function KpiCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: number;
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
      <div className="font-headline-lg text-2xl sm:text-[1.75rem] font-bold text-on-surface tabular-nums leading-none">
        {value}
      </div>
      <p className="text-xs text-on-surface-variant truncate">{sub}</p>
    </div>
  );
}

function formatShortDate(iso?: string): string {
  if (!iso) return 'TBA';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function daysUntil(iso?: string): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

const PAST_EVENT_STATUSES = new Set(['concluded', 'archived']);

export default function MyRegistrationsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: hub, isLoading, isError, refetch } = useMyRegistrationsHub();

  const [activeTab, setActiveTab] = useState<HubTab>('active');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const registrations = hub?.registrations ?? [];
  const teamPosts     = hub?.teamPosts ?? [];
  const lookingFlags  = hub?.lookingFlags ?? [];

  const isPastReg = (r: MyHubRegistration) =>
    r.status === 'withdrawn' || PAST_EVENT_STATUSES.has(r.event.status);

  const isFormingReg = (r: MyHubRegistration) => {
    if (isPastReg(r)) return false;
    const myMember = r.members.find(m => m.userId === user?.id);
    return r.status === 'draft' || myMember?.status === 'invited';
  };

  const activeRegs = registrations.filter(
    r => !isPastReg(r) && !isFormingReg(r) && (r.status === 'submitted' || r.status === 'locked'),
  );
  const formingRegs = registrations.filter(isFormingReg);
  const pastRegs    = registrations.filter(isPastReg);

  const counts: Record<HubTab, number> = {
    active:  activeRegs.length,
    forming: formingRegs.length,
    past:    pastRegs.length,
    posts:   teamPosts.length + lookingFlags.length,
  };

  async function refreshHub(eventId?: string) {
    await qc.invalidateQueries({ queryKey: registrationKeys.hub() });
    if (eventId) {
      await qc.invalidateQueries({ queryKey: registrationKeys.mine(eventId) });
    }
  }

  async function handleWithdraw(reg: MyHubRegistration) {
    setActionError('');
    setBusyId(reg.id);
    try {
      await updateRegistration(reg.id, { action: 'withdraw' });
      await refreshHub(reg.event.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to withdraw registration.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmitTeam(reg: MyHubRegistration) {
    setActionError('');
    setBusyId(reg.id);
    try {
      await updateRegistration(reg.id, { action: 'submit' });
      await refreshHub(reg.event.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to submit team.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRespondInvite(reg: MyHubRegistration, action: 'confirm' | 'decline') {
    if (!user?.id) return;
    setActionError('');
    setBusyId(reg.id);
    try {
      await respondMember(reg.id, user.id, { action });
      await refreshHub(reg.event.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to respond to invitation.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleTurnOffLooking(eventId: string, flagId: string) {
    setActionError('');
    setBusyId(flagId);
    try {
      await apiClient.put(`/events/${eventId}/looking`, {});
      await refreshHub(eventId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update looking status.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-12">
      <AppBar subtitle="My Registrations" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Breadcrumb */}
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
            <span className="font-semibold text-on-surface">My Registrations</span>
          </div>

          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-lowest border border-outline-variant/25 text-[11px] font-medium text-on-surface-variant w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {user?.name ?? 'Student'} · Event &amp; Squad Tracker
          </span>
        </div>

        {/* Hero Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-1 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">event_note</span>
              Student Event &amp; Team Hub
            </p>
            <h1 className="font-headline-xl text-2xl sm:text-4xl font-bold text-on-surface tracking-tight leading-tight">
              My Registrations
            </h1>
            <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
              Track active event registrations, pending team formations and invites, past participation,
              and your squad recruitment posts.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/teams')}
              className="px-3.5 py-2.5 rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-on-surface text-xs font-semibold shadow-sm hover:bg-surface-container transition-colors"
            >
              Team Finder
            </button>
            <button
              type="button"
              onClick={() => navigate('/events')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold shadow-sm hover:bg-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]">explore</span>
              Browse Events
            </button>
          </div>
        </div>

        {/* 4-KPI Executive Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Active Registrations"
            value={counts.active}
            sub="Confirmed & upcoming events"
            icon="event_available"
          />
          <KpiCard
            label="Teams Forming"
            value={counts.forming}
            sub="Draft squads & pending invites"
            icon="group_add"
          />
          <KpiCard
            label="Past & Withdrawn"
            value={counts.past}
            sub="Completed or withdrawn entries"
            icon="history"
          />
          <KpiCard
            label="Posts & Looking"
            value={counts.posts}
            sub={`${teamPosts.length} post${teamPosts.length === 1 ? '' : 's'} · ${lookingFlags.length} looking`}
            icon="campaign"
          />
        </div>

        {/* Tabs */}
        <div className="bg-surface-container-lowest rounded-2xl px-4 py-3 border border-outline-variant/25 shadow-sm flex items-center gap-1.5 flex-wrap">
          {TABS.map(tab => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">{tab.icon}</span>
                {tab.label}
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    active ? 'bg-on-primary/20 text-on-primary' : 'bg-surface-container text-outline'
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        {actionError && (
          <div className="p-3.5 rounded-xl bg-error-container/40 border border-error/25 text-xs text-error font-medium flex items-center justify-between gap-2">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError('')} className="underline font-semibold">
              Dismiss
            </button>
          </div>
        )}

        {/* Content */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-44 rounded-2xl bg-surface-container-lowest border border-outline-variant/25 animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-6 rounded-2xl bg-error-container/40 border border-error/25 text-sm flex items-center justify-between gap-3">
            <span className="text-on-surface font-medium">Failed to load your registrations.</span>
            <button type="button" onClick={() => refetch()} className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold">
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* ── TAB 1: Active ─────────────────────────────────────────────── */}
            {activeTab === 'active' && (
              activeRegs.length === 0 ? (
                <EmptyState
                  icon="event_available"
                  title="No active registrations"
                  desc="Explore upcoming hackathons, workshops, and competitions to register."
                  ctaLabel="Browse Events"
                  onCta={() => navigate('/events')}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeRegs.map(reg => (
                    <article
                      key={reg.id}
                      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 shadow-sm p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-bold uppercase">
                                {reg.event.type}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                {reg.type === 'tracking' ? 'Tracked External' : reg.status === 'locked' ? 'Locked' : 'Confirmed'}
                              </span>
                            </div>
                            <h3 className="font-title-sm text-base font-bold text-on-surface truncate">
                              {reg.event.title}
                            </h3>
                            <p className="text-xs text-on-surface-variant mt-0.5">
                              {reg.event.organizer ? `${reg.event.organizer} · ` : ''}
                              Event Date: {formatShortDate(reg.event.eventDate ?? reg.event.deadline)}
                            </p>
                          </div>
                        </div>

                        {reg.type === 'team' && (
                          <div className="mt-3 p-3 rounded-xl bg-surface-container-low border border-outline-variant/15 text-xs">
                            <p className="font-semibold text-on-surface mb-1">
                              Team: {reg.teamName || 'Unnamed Squad'} · Leader: {reg.leader.name}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {reg.members.map(m => (
                                <span
                                  key={m.userId}
                                  className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant/25 text-[11px] font-medium text-on-surface"
                                >
                                  {m.name}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/events/${reg.event.id}`)}
                          className="px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-colors"
                        >
                          View Event
                        </button>
                        {reg.status !== 'locked' && (
                          <button
                            type="button"
                            disabled={busyId === reg.id}
                            onClick={() => handleWithdraw(reg)}
                            className="px-3.5 py-1.5 rounded-xl border border-error/30 text-error hover:bg-error-container/30 text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            {busyId === reg.id ? 'Withdrawing…' : 'Withdraw'}
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )
            )}

            {/* ── TAB 2: Teams Forming & Invites ────────────────────────────── */}
            {activeTab === 'forming' && (
              formingRegs.length === 0 ? (
                <EmptyState
                  icon="group_add"
                  title="No teams forming or pending invites"
                  desc="Draft teams awaiting teammate confirmation or team invitations will appear here."
                  ctaLabel="Find a Squad"
                  onCta={() => navigate('/teams')}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {formingRegs.map(reg => {
                    const myMember = reg.members.find(m => m.userId === user?.id);
                    const isInvite = myMember?.status === 'invited';
                    const isLeader = reg.leader.id === user?.id;
                    const confirmedCount = reg.members.filter(m => m.status === 'confirmed').length;
                    const minSize = reg.event.teamSize?.min ?? 1;
                    const maxSize = reg.event.teamSize?.max ?? 4;
                    const daysLeft = daysUntil(reg.event.deadline);

                    return (
                      <article
                        key={reg.id}
                        className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 shadow-sm p-5 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 flex-wrap mb-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                              {isInvite ? 'Pending Your Invite' : `Draft Team (${confirmedCount}/${maxSize} confirmed)`}
                            </span>
                            {daysLeft !== null && daysLeft >= 0 && daysLeft <= 3 && (
                              <span className="px-2 py-0.5 rounded-full bg-error-container/60 text-error text-[11px] font-bold">
                                Closes in {daysLeft}d
                              </span>
                            )}
                          </div>

                          <h3 className="font-title-sm text-base font-bold text-on-surface truncate">
                            {reg.teamName || 'Unnamed Squad'} — {reg.event.title}
                          </h3>
                          <p className="text-xs text-on-surface-variant mt-0.5">
                            Leader: {reg.leader.name} · Min {minSize}, Max {maxSize} · Deadline: {formatShortDate(reg.event.deadline)}
                          </p>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {reg.members.map(m => (
                              <span
                                key={m.userId}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                  m.status === 'confirmed'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : m.status === 'invited'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-error-container/40 text-error border-error/20'
                                }`}
                              >
                                {m.name} · {m.status}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-end gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => navigate(`/events/${reg.event.id}`)}
                            className="px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-colors"
                          >
                            View Event
                          </button>

                          {isInvite ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === reg.id}
                                onClick={() => handleRespondInvite(reg, 'decline')}
                                className="px-3.5 py-1.5 rounded-xl border border-error/30 text-error hover:bg-error-container/30 text-xs font-semibold disabled:opacity-50"
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                disabled={busyId === reg.id}
                                onClick={() => handleRespondInvite(reg, 'confirm')}
                                className="px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container disabled:opacity-50"
                              >
                                Accept Invite
                              </button>
                            </>
                          ) : isLeader && confirmedCount >= minSize ? (
                            <button
                              type="button"
                              disabled={busyId === reg.id}
                              onClick={() => handleSubmitTeam(reg)}
                              className="px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container disabled:opacity-50"
                            >
                              {busyId === reg.id ? 'Submitting…' : 'Submit Team'}
                            </button>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            )}

            {/* ── TAB 3: Past & Withdrawn ───────────────────────────────────── */}
            {activeTab === 'past' && (
              pastRegs.length === 0 ? (
                <EmptyState
                  icon="history"
                  title="No past or withdrawn registrations"
                  desc="Concluded events and withdrawn registrations will appear here."
                  ctaLabel="Browse Events"
                  onCta={() => navigate('/events')}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pastRegs.map(reg => (
                    <article
                      key={reg.id}
                      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 shadow-sm p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant text-[11px] font-bold uppercase">
                            {reg.event.type}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface-container text-outline text-[11px] font-semibold capitalize">
                            {reg.status === 'withdrawn' ? 'Withdrawn' : reg.event.status}
                          </span>
                        </div>
                        <h3 className="font-title-sm text-base font-bold text-on-surface truncate">
                          {reg.event.title}
                        </h3>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          {reg.teamName ? `Team: ${reg.teamName} · ` : ''}
                          {formatShortDate(reg.event.eventDate ?? reg.event.deadline)}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/events/${reg.event.id}`)}
                          className="px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-colors"
                        >
                          View Event
                        </button>
                        {reg.status !== 'withdrawn' && (
                          <button
                            type="button"
                            onClick={() => navigate('/achievements/add')}
                            className="px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors"
                          >
                            Log Certificate
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )
            )}

            {/* ── TAB 4: My Posts & Looking ─────────────────────────────────── */}
            {activeTab === 'posts' && (
              teamPosts.length === 0 && lookingFlags.length === 0 ? (
                <EmptyState
                  icon="campaign"
                  title="No team posts or looking flags"
                  desc="Post a squad requirement or mark yourself as looking for a team on any event."
                  ctaLabel="Open Team Finder"
                  onCta={() => navigate('/teams')}
                />
              ) : (
                <div className="space-y-6">
                  {teamPosts.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-title-md text-base font-bold text-on-surface">
                        My Team Recruitment Posts ({teamPosts.length})
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {teamPosts.map(post => (
                          <article
                            key={post.id}
                            className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 shadow-sm p-5 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold uppercase">
                                  {post.status} · {post.spotsLeft}/{post.spotsTotal} spots open
                                </span>
                                <span className="text-[11px] text-outline">
                                  {formatShortDate(post.createdAt)}
                                </span>
                              </div>
                              <h3 className="font-title-sm text-base font-bold text-on-surface truncate">
                                {post.title}
                              </h3>
                              <p className="text-xs text-on-surface-variant mt-0.5 truncate">
                                Event: {post.event.title}
                              </p>
                              {post.rolesNeeded.length > 0 && (
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                  {post.rolesNeeded.map(role => (
                                    <span
                                      key={role}
                                      className="px-2 py-0.5 rounded-md bg-surface-container-low text-on-surface-variant text-[11px] font-medium"
                                    >
                                      {role}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="pt-3 border-t border-outline-variant/15 flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => navigate(`/events/${post.event.id}/teams`)}
                                className="px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold"
                              >
                                View Squad Posts
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                  {lookingFlags.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-title-md text-base font-bold text-on-surface">
                        Events Where I&apos;m Looking for a Team ({lookingFlags.length})
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {lookingFlags.map(flag => (
                          <article
                            key={flag.id}
                            className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 shadow-sm p-5 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-bold uppercase">
                                Looking for Team
                              </span>
                              <h3 className="font-title-sm text-base font-bold text-on-surface truncate mt-1.5">
                                {flag.event.title}
                              </h3>
                              {flag.note && (
                                <p className="text-xs text-on-surface-variant mt-1 italic">
                                  &ldquo;{flag.note}&rdquo;
                                </p>
                              )}
                            </div>

                            <div className="pt-3 border-t border-outline-variant/15 flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => navigate(`/events/${flag.event.id}/looking`)}
                                className="px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold"
                              >
                                View Looking List
                              </button>
                              <button
                                type="button"
                                disabled={busyId === flag.id}
                                onClick={() => handleTurnOffLooking(flag.event.id, flag.id)}
                                className="px-3.5 py-1.5 rounded-xl border border-error/30 text-error hover:bg-error-container/30 text-xs font-semibold disabled:opacity-50"
                              >
                                {busyId === flag.id ? 'Updating…' : 'Turn Off'}
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )
            )}
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}

function EmptyState({
  icon,
  title,
  desc,
  ctaLabel,
  onCta,
}: {
  icon: string;
  title: string;
  desc: string;
  ctaLabel: string;
  onCta: () => void;
}) {
  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 p-12 text-center flex flex-col items-center gap-3">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
        <span className="material-symbols-outlined text-[32px]">{icon}</span>
      </div>
      <div>
        <p className="font-semibold text-on-surface">{title}</p>
        <p className="text-sm text-on-surface-variant mt-1">{desc}</p>
      </div>
      <button
        type="button"
        onClick={onCta}
        className="mt-1 px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors"
      >
        {ctaLabel}
      </button>
    </div>
  );
}
