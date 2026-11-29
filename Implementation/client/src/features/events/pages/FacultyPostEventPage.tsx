import { useState, useCallback, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useCreateEvent } from '../hooks/useCreateEvent';
import { EVENTS_QUERY_KEY } from '../hooks/useEvents';
import { publishEvent } from '../api/events.api';
import type { CreateEventInput, EventType, Coordinator, RegistrationMode } from '../types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { AppBar } from '@/components/layout/AppBar';
import { BottomNav } from '@/components/layout/BottomNav';
import { EventBannerUploader } from '../components/EventBannerUploader';

// ── Constants (matches ExtractionConfirmForm & server schema) ─────────────────

const EVENT_TYPES: { value: EventType; label: string; icon: string; color: string }[] = [
  { value: 'hackathon',   label: 'Hackathon',   icon: 'bolt',          color: 'bg-tertiary-fixed text-on-tertiary-fixed' },
  { value: 'competition', label: 'Competition', icon: 'trophy',        color: 'bg-primary-fixed text-on-primary-fixed-variant' },
  { value: 'sports',      label: 'Sports',      icon: 'sports_soccer', color: 'bg-primary-fixed-dim text-on-primary-fixed-variant' },
  { value: 'workshop',    label: 'Workshop',    icon: 'build',         color: 'bg-secondary-fixed text-on-secondary-fixed' },
  { value: 'seminar',     label: 'Seminar',     icon: 'school',        color: 'bg-surface-variant text-on-surface-variant' },
  { value: 'other',       label: 'Other',       icon: 'more_horiz',    color: 'bg-surface-container text-on-surface-variant' },
];

const BRANCH_OPTIONS = ['CSE', 'CSIT', 'IT', 'ECE', 'ME', 'CE', 'EE'];
const YEAR_OPTIONS   = [1, 2, 3, 4];

function dateInputToIso(val: string): string | undefined {
  if (!val) return undefined;
  try {
    return new Date(`${val}T00:00:00.000Z`).toISOString();
  } catch {
    return undefined;
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function FacultyPostEventPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { mutateAsync: createEvent, isPending } = useCreateEvent();

  const [form, setForm] = useState<CreateEventInput>({
    title:            '',
    type:             'hackathon',
    organizer:        '',
    deadline:         '',
    eventDate:        '',
    eligibility:      { branches: [...BRANCH_OPTIONS], years: [...YEAR_OPTIONS] },
    teamSize:         { min: 1, max: 4 },
    fee:              '',
    prizePool:        '',
    link:             '',
    summary:          '',
    requiresFemale:   false,
    registrationMode: 'in_app',
  });

  const [coordinators, setCoordinators] = useState<Coordinator[]>([{ name: '', phone: '' }]);
  const [isSelfCoord,  setIsSelfCoord]  = useState(false);
  const [submitMode,   setSubmitMode]   = useState<'draft' | 'publish'>('publish');
  const [isPublishing, setIsPublishing] = useState(false);
  const [error,        setError]        = useState('');

  function set<K extends keyof CreateEventInput>(key: K, value: CreateEventInput[K]) {
    setForm(prev => ({ ...prev, [key]: value }));
  }

  function toggleBranch(branch: string) {
    setForm(prev => {
      const branches = prev.eligibility?.branches ?? [];
      return {
        ...prev,
        eligibility: {
          ...prev.eligibility,
          branches: branches.includes(branch)
            ? branches.filter(b => b !== branch)
            : [...branches, branch],
        },
      };
    });
  }

  function toggleYear(year: number) {
    setForm(prev => {
      const years = prev.eligibility?.years ?? [];
      return {
        ...prev,
        eligibility: {
          ...prev.eligibility,
          years: years.includes(year)
            ? years.filter(y => y !== year)
            : [...years, year],
        },
      };
    });
  }

  const updateCoordinator = useCallback((idx: number, field: keyof Coordinator, val: string) => {
    setCoordinators(prev => prev.map((c, i) => (i === idx ? { ...c, [field]: val } : c)));
  }, []);

  const addCoordinator = useCallback(() => {
    setCoordinators(prev => [...prev, { name: '', phone: '' }]);
  }, []);

  const removeCoordinator = useCallback((idx: number) => {
    setCoordinators(prev => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    try {
      const currentBranches = form.eligibility?.branches ?? [];
      const currentYears    = form.eligibility?.years ?? [];

      const normalisedBranches = currentBranches.length === BRANCH_OPTIONS.length ? [] : currentBranches;
      const normalisedYears    = currentYears.length === YEAR_OPTIONS.length ? [] : currentYears;

      const manualCoords = coordinators
        .filter(c => c.name.trim().length > 0)
        .map(c => ({ name: c.name.trim(), phone: c.phone?.trim() || undefined }));

      const selfCoord: Coordinator[] =
        isSelfCoord && user?.name
          ? [{ name: user.name, phone: user.phone || undefined }]
          : [];

      const mergedCoordinators = [...selfCoord, ...manualCoords];

      const payload: CreateEventInput = {
        ...form,
        organizer:        form.organizer?.trim() || undefined,
        fee:              form.fee?.trim() || (form.link?.trim() ? '0' : undefined),
        prizePool:        form.prizePool?.trim() || undefined,
        link:             form.link?.trim() || undefined,
        summary:          form.summary?.trim() ? form.summary.trim().slice(0, 200) : undefined,
        deadline:         dateInputToIso(form.deadline ?? ''),
        eventDate:        dateInputToIso(form.eventDate ?? ''),
        eligibility: {
          branches: normalisedBranches,
          years:    normalisedYears,
        },
        coordinators:     mergedCoordinators.length > 0 ? mergedCoordinators : undefined,
        requiresFemale:   form.requiresFemale ?? false,
        registrationMode: form.registrationMode ?? 'in_app',
      };

      const created = await createEvent(payload);
      if (submitMode === 'publish') {
        setIsPublishing(true);
        await publishEvent(created.id);
        void qc.invalidateQueries({ queryKey: [EVENTS_QUERY_KEY] });
      }
      navigate('/events/my');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create event. Please try again.');
    } finally {
      setIsPublishing(false);
    }
  }

  const selectedBranches = form.eligibility?.branches ?? [];
  const selectedYears    = form.eligibility?.years ?? [];
  const activeTypeInfo   = EVENT_TYPES.find(t => t.value === form.type) ?? EVENT_TYPES[0]!;

  return (
    <div className="min-h-screen bg-background font-body-md text-on-surface antialiased">
      <AppBar subtitle="Faculty Portal" />

      <main className="w-full pt-16 max-w-6xl mx-auto px-4 lg:px-8 pb-28 lg:pb-12">

        {/* ── Header + AI Paste shortcut ───────────────────────────────────── */}
        <div className="py-5 border-b border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mb-1">
              <span>Faculty Portal</span>
              <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              <span className="text-primary font-semibold">Post New Event</span>
            </div>
            <h1 className="font-headline-lg text-2xl font-bold text-on-surface">
              Create Campus Event
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Fill in the event details manually, or switch to AI Paste to auto-fill from an announcement.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/events/paste')}
            className="self-start sm:self-auto flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
            Have a notice? Paste with AI →
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          {/* ── Form (Left 8 cols) ─────────────────────────────────────────── */}
          <form onSubmit={handleSubmit} className="lg:col-span-8 flex flex-col gap-5">

            {error && (
              <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs flex items-start gap-2">
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                {error}
              </div>
            )}

            {/* Event Type */}
            <div>
              <label className="font-label-lg text-sm text-on-surface mb-2 block">
                Event Type <span className="text-error">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {EVENT_TYPES.map(t => {
                  const sel = form.type === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => set('type', t.value)}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                        sel
                          ? 'border-primary bg-primary/10 shadow-sm'
                          : 'border-outline-variant/25 bg-surface-container-lowest hover:border-outline-variant/50'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.color}`}>
                        <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
                      </div>
                      <span className="font-label-sm text-xs text-on-surface font-bold">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Event Title */}
            <div>
              <label htmlFor="manual-title" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                Event Title <span className="text-error">*</span>
              </label>
              <input
                id="manual-title"
                required
                value={form.title}
                onChange={e => set('title', e.target.value)}
                placeholder="e.g. Smart India Hackathon 2026"
                className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
              />
            </div>

            {/* Organizer */}
            <div>
              <label htmlFor="manual-organizer" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                {form.link ? 'Organizer / Department (Optional — external event)' : 'Organizer / Department'}
              </label>
              <input
                id="manual-organizer"
                value={form.organizer ?? ''}
                onChange={e => set('organizer', e.target.value)}
                placeholder="e.g. Dept of CSE & Innovation Council"
                className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
              />
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="manual-eventDate" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                  Event Date
                </label>
                <input
                  id="manual-eventDate"
                  type="date"
                  value={form.eventDate ?? ''}
                  onChange={e => set('eventDate', e.target.value)}
                  className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                />
              </div>
              <div>
                <label htmlFor="manual-deadline" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                  Reg. Deadline <span className="text-error">*</span>
                </label>
                <input
                  id="manual-deadline"
                  required
                  type="date"
                  value={form.deadline ?? ''}
                  onChange={e => set('deadline', e.target.value)}
                  className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                />
              </div>
            </div>

            {/* Open to Branches */}
            <div>
              <label className="font-label-lg text-sm text-on-surface mb-1.5 block">Open to Branches</label>
              <div className="flex flex-wrap gap-2">
                {BRANCH_OPTIONS.map(b => {
                  const sel = selectedBranches.includes(b);
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => toggleBranch(b)}
                      className={`px-3 py-1.5 rounded-full font-label-lg text-xs transition-all ${
                        sel ? 'bg-primary-container text-on-primary shadow-sm' : 'bg-surface-container-low text-on-surface-variant'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Open to Years */}
            <div>
              <label className="font-label-lg text-sm text-on-surface mb-1.5 block">Open to Years</label>
              <div className="flex gap-2">
                {YEAR_OPTIONS.map(y => {
                  const sel = selectedYears.includes(y);
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => toggleYear(y)}
                      className={`w-12 h-12 rounded-xl font-label-lg text-sm font-bold transition-all ${
                        sel ? 'bg-primary-container text-on-primary shadow-sm' : 'bg-surface-container-low text-on-surface-variant'
                      }`}
                    >
                      {y}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Team Size */}
            <div>
              <label className="font-label-lg text-sm text-on-surface mb-1.5 block">Team Size</label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="manual-teamMin" className="font-label-sm text-xs text-on-surface-variant mb-1 block">
                    Min Members
                  </label>
                  <input
                    id="manual-teamMin"
                    type="number"
                    min={1}
                    max={form.teamSize?.max ?? 20}
                    value={form.teamSize?.min ?? 1}
                    onChange={e => set('teamSize', { min: +e.target.value, max: form.teamSize?.max ?? 4 })}
                    className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                  />
                </div>
                <div>
                  <label htmlFor="manual-teamMax" className="font-label-sm text-xs text-on-surface-variant mb-1 block">
                    Max Members
                  </label>
                  <input
                    id="manual-teamMax"
                    type="number"
                    min={form.teamSize?.min ?? 1}
                    max={20}
                    value={form.teamSize?.max ?? 4}
                    onChange={e => set('teamSize', { min: form.teamSize?.min ?? 1, max: +e.target.value })}
                    className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                  />
                </div>
              </div>
            </div>

            {/* Gender Criteria Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20 shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-secondary/15 text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">female</span>
                </div>
                <div>
                  <div className="font-label-md text-xs font-bold text-on-surface">
                    At least 1 Female Member Mandatory
                  </div>
                  <div className="font-body-sm text-xs text-on-surface-variant">
                    Enforce gender diversity in registered teams (e.g. SIH hackathon criterion)
                  </div>
                </div>
              </div>
              <button
                type="button"
                id="manual-requiresFemale"
                role="switch"
                aria-checked={form.requiresFemale ?? false}
                onClick={() => set('requiresFemale', !(form.requiresFemale ?? false))}
                className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${
                  form.requiresFemale ? 'bg-primary' : 'bg-surface-container-high'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 mt-1 ${
                    form.requiresFemale ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Entry Fee & Prize Pool */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="manual-fee" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                  Entry Fee
                </label>
                <input
                  id="manual-fee"
                  value={form.fee ?? ''}
                  onChange={e => set('fee', e.target.value)}
                  placeholder={form.link ? '0 (check external site)' : 'e.g. ₹200 or Free'}
                  className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                />
              </div>
              <div>
                <label htmlFor="manual-prizePool" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                  Prize Pool
                </label>
                <input
                  id="manual-prizePool"
                  value={form.prizePool ?? ''}
                  onChange={e => set('prizePool', e.target.value)}
                  placeholder="e.g. ₹1,50,000"
                  className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                />
              </div>
            </div>

            {/* Registration Mode */}
            <div>
              <label className="font-label-lg text-sm text-on-surface mb-1.5 block">Registration Mode</label>
              <div className="grid grid-cols-2 gap-3">
                {(['in_app', 'external'] as RegistrationMode[]).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => set('registrationMode', mode)}
                    className={`flex items-center gap-2 p-3 rounded-xl border-2 transition-all ${
                      form.registrationMode === mode
                        ? 'border-primary bg-primary/10'
                        : 'border-outline-variant/30 bg-surface-container-lowest'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px] text-primary">
                      {mode === 'in_app' ? 'app_registration' : 'open_in_new'}
                    </span>
                    <span className="font-label-lg text-xs text-on-surface font-bold">
                      {mode === 'in_app' ? 'In-App' : 'External'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Registration / Info URL */}
            <div>
              <label htmlFor="manual-link" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                Registration / Info URL
              </label>
              <input
                id="manual-link"
                type="url"
                value={form.link ?? ''}
                onChange={e => {
                  const nextLink = e.target.value;
                  set('link', nextLink);
                  if (nextLink.trim() && form.registrationMode === 'in_app') {
                    set('registrationMode', 'external');
                  }
                }}
                placeholder="https://..."
                className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm font-code-sm"
              />
            </div>

            {/* Event Summary */}
            <div>
              <label htmlFor="manual-summary" className="font-label-lg text-sm text-on-surface mb-1.5 block">
                Event Summary
              </label>
              <textarea
                id="manual-summary"
                rows={3}
                maxLength={200}
                value={form.summary ?? ''}
                onChange={e => set('summary', e.target.value)}
                placeholder="Brief description for students…"
                className="w-full px-4 py-3 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm resize-none"
              />
              <span className="font-label-sm text-xs text-on-surface-variant mt-1 block text-right">
                {(form.summary ?? '').length}/200
              </span>
            </div>

            {/* Banner Image */}
            <EventBannerUploader
              value={form.bannerImageUrl ?? ''}
              onChange={url => set('bannerImageUrl', url)}
            />

            {/* Coordinators */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="font-label-lg text-sm text-on-surface">
                  Coordinators / Points of Contact
                </label>
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSelfCoord}
                      onChange={e => setIsSelfCoord(e.target.checked)}
                      className="accent-primary rounded"
                    />
                    Include me ({user?.name ?? 'Faculty'})
                  </label>
                  <button
                    type="button"
                    onClick={addCoordinator}
                    className="text-xs font-label-md text-primary hover:underline flex items-center gap-1 font-semibold"
                  >
                    <span className="material-symbols-outlined text-[16px]">add_circle</span>
                    Add Coordinator
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-2.5">
                {coordinators.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Coordinator Name"
                      value={c.name}
                      onChange={e => updateCoordinator(i, 'name', e.target.value)}
                      className="flex-1 px-4 py-2.5 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                    />
                    <input
                      type="text"
                      placeholder="Phone / WhatsApp"
                      value={c.phone ?? ''}
                      onChange={e => updateCoordinator(i, 'phone', e.target.value)}
                      className="w-40 px-4 py-2.5 bg-surface-container-low text-on-surface text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
                    />
                    {coordinators.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCoordinator(i)}
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-outline hover:text-error hover:bg-error-container/20 transition-all shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap sm:flex-nowrap gap-3 pt-1 pb-4">
              <button
                type="button"
                onClick={() => navigate(-1)}
                disabled={isPending || isPublishing}
                className="h-12 px-4 rounded-xl bg-surface-container-low text-on-surface font-label-lg text-sm font-semibold hover:bg-surface-container transition-all active:scale-95 disabled:opacity-60"
              >
                Cancel
              </button>

              <button
                type="submit"
                id="manual-save-draft"
                onClick={() => setSubmitMode('draft')}
                disabled={isPending || isPublishing || !form.title || !form.deadline}
                className="h-12 px-5 rounded-xl bg-surface-container text-on-surface border border-outline-variant/30 font-label-lg text-sm font-semibold hover:bg-surface-container-high active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">save</span>
                {isPending && submitMode === 'draft' ? 'Saving…' : 'Save Draft'}
              </button>

              <button
                type="submit"
                id="manual-publish-submit"
                onClick={() => setSubmitMode('publish')}
                disabled={isPending || isPublishing || !form.title || !form.deadline}
                className="flex-1 h-12 rounded-xl bg-primary text-on-primary font-label-lg text-sm font-bold shadow-md hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {(isPending && submitMode === 'publish') || isPublishing ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
                    Publishing…
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[20px]">publish</span>
                    Publish Event
                  </>
                )}
              </button>
            </div>
          </form>

          {/* ── Live Student Card Preview (Right 4 cols) ───────────────────── */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 flex flex-col gap-3">
            <div className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
              Live Student Card Preview
            </div>
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm overflow-hidden">
              <div className="bg-primary p-5 text-on-primary">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold uppercase tracking-wider">
                    {activeTypeInfo.label}
                  </span>
                  {form.deadline && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold">
                      Due {form.deadline}
                    </span>
                  )}
                </div>
                <h2 className="font-headline-sm text-lg font-bold leading-snug line-clamp-2">
                  {form.title.trim() || 'Untitled Campus Event'}
                </h2>
                {form.organizer?.trim() && (
                  <p className="text-xs text-white/80 mt-1 truncate">{form.organizer}</p>
                )}
              </div>

              <div className="p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                  <span>
                    Squad: {form.teamSize?.min ?? 1}–{form.teamSize?.max ?? 4} members
                  </span>
                  {form.prizePool?.trim() && (
                    <>
                      <span>•</span>
                      <span className="font-semibold text-on-surface">Prize: {form.prizePool}</span>
                    </>
                  )}
                </div>

                <p className="text-xs text-on-surface-variant line-clamp-3">
                  {form.summary?.trim() || 'Your event summary will appear here for students.'}
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-surface-container text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-surface-container font-semibold text-on-surface">
                    {form.fee?.trim() || (form.link?.trim() ? '0' : 'Free')}
                  </span>
                  <span className="font-semibold text-primary">
                    {form.registrationMode === 'external' ? 'External Link →' : 'Register In-App →'}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}
