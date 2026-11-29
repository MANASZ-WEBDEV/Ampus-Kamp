import mongoose from 'mongoose';
import NodeCache from 'node-cache';
import { Event, type IEvent } from '@/models/event.model';
import { Bookmark } from '@/models/bookmark.model';
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  ValidationError,
} from '@/shared/errors';
import type { AuthUser } from '@/shared/types';
import type {
  CreateEventBody,
  UpdateEventBody,
  ListEventsQuery,
} from './event.schema';
import { Notification }            from '@/models/notification.model';
import { buildEmailPayload }       from '@/modules/notifications/notification.service';
import { sendNotificationEmail }   from '@/services/email.service';
import { invalidateAllHomeCaches } from '@/modules/home/home.service';
import { invalidateCachePrefix } from '@/shared/cache';

// ── In-memory cache ──────────────────────────────────────────────────────────
// 60-second TTL on feed queries; invalidated on publish/close/delete.
// node-cache is already a dependency — zero infra cost.

const feedCache = new NodeCache({ stdTTL: 60, checkperiod: 30 });

function invalidateFeedCache(): void {
  feedCache.flushAll();
}

/** Exported for use in tests to prevent cache contamination between test cases. */
export function flushFeedCache(): void {
  feedCache.flushAll();
}

// ── Public shape types ────────────────────────────────────────────────────────

export interface EventCard {
  id: string;
  title: string;
  type: IEvent['type'];
  organizer?: string;
  deadline?: Date;
  eventDate?: Date;
  eligibility: IEvent['eligibility'];
  teamSize: IEvent['teamSize'];
  fee?: string;
  prizePool?: string;
  link?: string;
  bannerImageUrl?: string;
  summary?: string;
  coordinators?: IEvent['coordinators'];
  requiresFemale?: boolean;
  registrationMode: IEvent['registrationMode'];
  registrationDeadline?: Date;
  counters: IEvent['counters'];
  status: IEvent['status'];
  postedBy: { id: string; name: string };
  isBookmarked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventDetail extends EventCard {
  rawMessage?: string; // Only populated for faculty who own the event
}

export interface ToggleBookmarkResult {
  bookmarked: boolean;
}

// ── Private helpers ───────────────────────────────────────────────────────────

/**
 * assertOwnerOrAdmin — throws ForbiddenError unless the actor is the event owner
 * or has role admin/dept_head.
 *
 * Single place for this check — both edit and state-transition routes call this.
 */
function assertOwnerOrAdmin(event: IEvent, actor: AuthUser): void {
  const isOwner = event.postedBy.toString() === actor.id;
  const isPrivileged = actor.role === 'admin' || actor.role === 'dept_head';
  if (!isOwner && !isPrivileged) {
    throw new ForbiddenError(
      'You can only modify events that you posted. Contact an admin for help.',
    );
  }
}

/**
 * toEventCard — strips rawMessage and shapes a lean IEvent into a public card.
 */
function toEventCard(
  doc: IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } | mongoose.Types.ObjectId },
  isBookmarked: boolean,
): EventCard {
  // postedBy may be populated (object) or unpopulated (ObjectId)
  const poster =
    typeof doc.postedBy === 'object' && 'name' in doc.postedBy
      ? { id: (doc.postedBy as { _id: mongoose.Types.ObjectId; name: string })._id.toString(), name: (doc.postedBy as { _id: mongoose.Types.ObjectId; name: string }).name }
      : { id: doc.postedBy.toString(), name: '' };

  return {
    id: doc._id.toString(),
    title: doc.title,
    type: doc.type,
    organizer: doc.organizer,
    deadline: doc.deadline,
    eventDate: doc.eventDate,
    eligibility: doc.eligibility,
    teamSize: doc.teamSize,
    fee: doc.fee,
    prizePool: doc.prizePool,
    link: doc.link,
    bannerImageUrl: doc.bannerImageUrl,
    summary: doc.summary,
    coordinators: doc.coordinators,
    requiresFemale: doc.requiresFemale ?? false,
    registrationMode: doc.registrationMode,
    registrationDeadline: doc.registrationDeadline,
    counters: doc.counters,
    status: doc.status,
    postedBy: poster,
    isBookmarked,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * injectBookmarks — given a list of events and a userId, returns a Set of
 * event IDs the user has bookmarked. One DB call regardless of page size.
 */
async function getBookmarkedIds(userId: string, eventIds: string[]): Promise<Set<string>> {
  if (eventIds.length === 0) return new Set();
  const bookmarks = await Bookmark.find({
    userId,
    eventId: { $in: eventIds },
  })
    .select('eventId')
    .lean();
  return new Set(bookmarks.map((b) => b.eventId.toString()));
}

/**
 * buildFeedFilter — constructs the MongoDB query filter for the event feed.
 *
 * Students always see only published events.
 * Faculty/admin can filter by status.
 * All roles filter out soft-deleted events.
 */
function buildFeedFilter(
  actor: AuthUser,
  query: ListEventsQuery,
): mongoose.FilterQuery<IEvent> {
  const filter: mongoose.FilterQuery<IEvent> = {
    // Never show soft-deleted events to anyone
    deletedAt: { $exists: false },
  };

  // Role-based status enforcement
  if (actor.role === 'student') {
    if (query.status && query.status.length > 0) {
      // Students can view published or archived events, but never draft or closed
      // Students can see published, registration_closed, concluded, and archived events
      const allowed = query.status.filter(
        (s) => s === 'published' || s === 'registration_closed' || s === 'concluded' || s === 'archived',
      );
      filter['status'] = allowed.length > 0 ? { $in: allowed } : { $in: ['published', 'registration_closed'] };
    } else {
      // Default student feed: show open + registration-closed (event upcoming)
      filter['status'] = { $in: ['published', 'registration_closed'] };
    }
  } else if (query.status && query.status.length > 0) {
    filter['status'] = { $in: query.status };
  }

  // Type filter
  if (query.type && query.type.length > 0) {
    filter['type'] = { $in: query.type };
  }

  // Branch filter — match events where eligibility.branches is empty (open to all)
  // OR contains one of the requested branches.
  if (query.branch && query.branch.length > 0) {
    filter['$or'] = [
      { 'eligibility.branches': { $size: 0 } },
      { 'eligibility.branches': { $in: query.branch } },
    ];
  }

  // Year filter — same logic as branch
  if (query.year && query.year.length > 0) {
    const yearFilter = [
      { 'eligibility.years': { $size: 0 } },
      { 'eligibility.years': { $in: query.year } },
    ];
    if (filter['$or']) {
      // Combine with existing $or using $and
      filter['$and'] = [{ $or: filter['$or'] as mongoose.FilterQuery<IEvent>[] }, { $or: yearFilter }];
      delete filter['$or'];
    } else {
      filter['$or'] = yearFilter;
    }
  }

  return filter;
}

/**
 * decodeCursor / encodeCursor — compound cursor encoding.
 * Cursor encodes { deadline: ISO | null, _id: hex } as base64 JSON.
 */
interface Cursor { deadline: string | null; _id: string }

function encodeCursor(event: IEvent): string {
  const payload: Cursor = {
    deadline: event.deadline ? event.deadline.toISOString() : null,
    _id: event._id.toString(),
  };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

function decodeCursor(cursor: string): Cursor | null {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as Cursor;
  } catch {
    return null;
  }
}

// ── Service Functions ─────────────────────────────────────────────────────────

// ── GET /api/v1/events ────────────────────────────────────────────────────────

export async function listEvents(actor: AuthUser, query: ListEventsQuery) {
  const cacheKey = `feed:${actor.role}:${JSON.stringify(query)}`;
  const cached = feedCache.get<EventCard[]>(cacheKey);
  if (cached) {
    return { items: cached, hasMore: false, nextCursor: undefined };
  }

  const filter = buildFeedFilter(actor, query);
  const limit = query.limit ?? 20;

  // Apply compound cursor (deadline ASC, _id ASC)
  if (query.cursor) {
    const c = decodeCursor(query.cursor);
    if (c) {
      const cursorDeadline = c.deadline ? new Date(c.deadline) : null;
      if (cursorDeadline) {
        filter['$and'] = [
          ...(filter['$and'] ?? []),
          {
            $or: [
              { deadline: { $gt: cursorDeadline } },
              {
                deadline: cursorDeadline,
                _id: { $gt: new mongoose.Types.ObjectId(c._id) },
              },
            ],
          },
        ];
      } else {
        // Events with no deadline come after those with deadlines
        filter['$and'] = [
          ...(filter['$and'] ?? []),
          {
            $or: [
              { deadline: { $exists: false } },
              { deadline: null },
            ],
            _id: { $gt: new mongoose.Types.ObjectId(c._id) },
          },
        ];
      }
    }
  }

  const docs = await Event.find(filter)
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .sort({ deadline: 1, _id: 1 })
    .limit(limit + 1)
    .lean();

  const hasMore = docs.length > limit;
  if (hasMore) docs.pop();

  const eventIds = docs.map((d) => d._id.toString());
  const bookmarkedIds = await getBookmarkedIds(actor.id, eventIds);

  const items = docs.map((d) =>
    toEventCard(d as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } }, bookmarkedIds.has(d._id.toString())),
  );

  const nextCursor =
    hasMore && docs.length > 0
      ? encodeCursor(docs[docs.length - 1] as unknown as IEvent)
      : undefined;

  // Cache feed pages (not personalized cursors — only first page)
  if (!query.cursor) {
    feedCache.set(cacheKey, items);
  }

  return { items, hasMore, nextCursor };
}

// ── GET /api/v1/events/:id ────────────────────────────────────────────────────

export async function getEventById(actor: AuthUser, id: string): Promise<EventDetail> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Event not found.');
  }

  const doc = await Event.findOne({
    _id: id,
    deletedAt: { $exists: false },
  })
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .lean();

  if (!doc) throw new NotFoundError('Event not found.');

  // Students cannot see draft events
  if (actor.role === 'student' && doc.status === 'draft') {
    throw new NotFoundError('Event not found.');
  }

  const isBookmarked = !!(await Bookmark.exists({ userId: actor.id, eventId: id }));
  const card = toEventCard(
    doc as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } },
    isBookmarked,
  );

  // rawMessage: only show to faculty/admin who own the event
  const isOwner = doc.postedBy._id.toString() === actor.id;
  const isPrivileged = actor.role === 'admin' || actor.role === 'dept_head';
  const includeRaw = (isOwner || isPrivileged) && actor.role !== 'student';

  return {
    ...card,
    rawMessage: includeRaw ? doc.rawMessage : undefined,
  };
}

// ── GET /api/v1/events/my ─────────────────────────────────────────────────────

export async function getMyEvents(actor: AuthUser, query: ListEventsQuery) {
  const filter: mongoose.FilterQuery<IEvent> = {
    postedBy: actor.id,
    deletedAt: { $exists: false },
  };

  const limit = query.limit ?? 20;

  // Allow status filter for own events
  if (query.status && query.status.length > 0) {
    filter['status'] = { $in: query.status };
  }

  if (query.cursor) {
    const c = decodeCursor(query.cursor);
    if (c) {
      filter['_id'] = { $lt: new mongoose.Types.ObjectId(c._id) };
    }
  }

  const docs = await Event.find(filter)
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = docs.length > limit;
  if (hasMore) docs.pop();

  const eventIds = docs.map((d) => d._id.toString());
  const bookmarkedIds = await getBookmarkedIds(actor.id, eventIds);

  const items = docs.map((d) =>
    toEventCard(d as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } }, bookmarkedIds.has(d._id.toString())),
  );

  const nextCursor =
    hasMore && docs.length > 0
      ? encodeCursor(docs[docs.length - 1] as unknown as IEvent)
      : undefined;

  return { items, hasMore, nextCursor };
}

// ── POST /api/v1/events ───────────────────────────────────────────────────────

export async function createEvent(actor: AuthUser, body: CreateEventBody): Promise<EventDetail> {
  // registrationDeadline defaults to deadline if not provided (SDE suggestion #6)
  const registrationDeadline =
    body.registrationDeadline ?? body.deadline ?? undefined;

  // link: treat empty string as "no link"
  const link = body.link === '' ? undefined : body.link;
  const bannerImageUrl = body.bannerImageUrl === '' ? undefined : body.bannerImageUrl;

  const event = await Event.create({
    title: body.title,
    type: body.type,
    organizer: body.organizer,
    deadline: body.deadline,
    eventDate: body.eventDate,
    eligibility: body.eligibility ?? { branches: [], years: [] },
    teamSize: body.teamSize ?? { min: 1, max: 1 },
    fee: body.fee,
    prizePool: body.prizePool,
    link,
    bannerImageUrl,
    summary: body.summary,
    coordinators: body.coordinators,
    requiresFemale: body.requiresFemale ?? false,
    registrationMode: body.registrationMode ?? 'external',
    registrationDeadline,
    postedBy: actor.id,
    status: 'draft',
    // ── F-3: stored only when event was created via Paste-to-Post ────────────
    // rawMessage is NEVER sent back to students (excluded in toEventCard).
    ...(body.rawMessage ? { rawMessage: body.rawMessage } : {}),
    ...(body.extraction ? { extraction: body.extraction } : {}),
  });

  const populated = await Event.findById(event._id)
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .lean();

  return {
    ...toEventCard(
      populated as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } },
      false,
    ),
    rawMessage: undefined, // never expose to client on create response
  };
}


// ── PUT /api/v1/events/:id ────────────────────────────────────────────────────

export async function updateEvent(
  actor: AuthUser,
  id: string,
  body: UpdateEventBody,
): Promise<EventDetail> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Event not found.');
  }

  const event = await Event.findOne({ _id: id, deletedAt: { $exists: false } });
  if (!event) throw new NotFoundError('Event not found.');

  assertOwnerOrAdmin(event, actor);

  // Only draft and published events can be edited
  if (
    event.status === 'registration_closed' ||
    event.status === 'concluded' ||
    event.status === 'archived'
  ) {
    throw new ConflictError(
      `Cannot edit a ${event.status} event. Archive or restore it first.`,
    );
  }

  // Merge update
  const link = body.link === '' ? undefined : body.link;
  const bannerImageUrl =
    body.bannerImageUrl === '' ? undefined : body.bannerImageUrl;
  const updates: Partial<IEvent> = {
    ...(body.title !== undefined && { title: body.title }),
    ...(body.type !== undefined && { type: body.type }),
    ...(body.organizer !== undefined && { organizer: body.organizer }),
    ...(body.deadline !== undefined && { deadline: body.deadline }),
    ...(body.eventDate !== undefined && { eventDate: body.eventDate }),
    ...(body.eligibility !== undefined && { eligibility: body.eligibility }),
    ...(body.teamSize !== undefined && { teamSize: body.teamSize }),
    ...(body.fee !== undefined && { fee: body.fee }),
    ...(body.prizePool !== undefined && { prizePool: body.prizePool }),
    ...(link !== undefined && { link }),
    ...(body.bannerImageUrl !== undefined && { bannerImageUrl }),
    ...(body.summary !== undefined && { summary: body.summary }),
    ...(body.coordinators !== undefined && { coordinators: body.coordinators }),
    ...(body.requiresFemale !== undefined && { requiresFemale: body.requiresFemale }),
    ...(body.registrationMode !== undefined && { registrationMode: body.registrationMode }),
    ...(body.registrationDeadline !== undefined && { registrationDeadline: body.registrationDeadline }),
  };

  const updated = await Event.findByIdAndUpdate(id, { $set: updates }, { new: true })
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .lean();

  if (!updated) throw new NotFoundError('Event not found.');

  invalidateFeedCache();
  invalidateCachePrefix('analytics:');

  const isOwner = updated.postedBy._id.toString() === actor.id;
  return {
    ...toEventCard(
      updated as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } },
      false,
    ),
    rawMessage: isOwner || actor.role === 'admin' ? updated.rawMessage : undefined,
  };
}

// ── PATCH /api/v1/events/:id/publish ─────────────────────────────────────────

export async function publishEvent(actor: AuthUser, id: string): Promise<EventDetail> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Event not found.');
  }

  const event = await Event.findOne({ _id: id, deletedAt: { $exists: false } });
  if (!event) throw new NotFoundError('Event not found.');

  assertOwnerOrAdmin(event, actor);

  if (event.status !== 'draft') {
    throw new ConflictError(
      `Only draft events can be published. Current status: '${event.status}'.`,
    );
  }

  if (!event.title || !event.deadline) {
    throw new ValidationError(
      'An event must have a title and a deadline before it can be published.',
    );
  }

  const updated = await Event.findByIdAndUpdate(
    id,
    { $set: { status: 'published' } },
    { new: true },
  )
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .lean();

  if (!updated) throw new NotFoundError('Event not found.');

  invalidateFeedCache();
  invalidateCachePrefix('analytics:');

  // Async fan-out — notify all active students (non-blocking).
  // Eligibility scoping is a feed concern, not a notification concern.
  void notifyMatchingStudents(id, updated.title);
  invalidateAllHomeCaches(); // all student home feeds may show this event

  return {
    ...toEventCard(
      updated as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } },
      false,
    ),
    rawMessage: undefined,
  };
}

/**
 * notifyMatchingStudents — fan-out event_new notification to all active students.
 * Department eligibility is enforced at the feed level; the notification is
 * campus-wide so students can discover events outside their defaults.
 * Fully async — errors are logged only, never bubble to the caller.
 */
async function notifyMatchingStudents(
  eventId:    string,
  eventTitle: string,
): Promise<void> {
  try {
    const { User } = await import('@/models/user.model');
    const students = await User.find({
      status: 'active',
      role:   'student',
    })
      .select('_id name email')
      .lean();

    if (students.length === 0) return;

    const payload = {
      type: 'event_new' as const,
      eventId,
      eventTitle,
    };

    // 1. In-app: single bulk insert (zero N+1 DB writes)
    await Notification.insertMany(
      students.map((s) => ({
        userId: s._id,
        type:   'event_new',
        payload,
      })),
      { ordered: false },
    );

    // 2. Email: send in small batches with a short delay to avoid SMTP throttling
    const BATCH_SIZE = 15;
    const BATCH_DELAY_MS = 100;

    for (let i = 0; i < students.length; i += BATCH_SIZE) {
      const batch = students.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(
        batch
          .filter((s) => Boolean(s.email))
          .map((s) =>
            sendNotificationEmail(
              buildEmailPayload(s.name, s.email, payload),
            ),
          ),
      );

      if (i + BATCH_SIZE < students.length) {
        await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY_MS));
      }
    }
  } catch (err) {
    console.error('[notifyMatchingStudents] Failed:', err);
  }
}


// ── PATCH /api/v1/events/:id/close ───────────────────────────────────────────


export async function closeEvent(actor: AuthUser, id: string): Promise<EventDetail> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Event not found.');
  }

  const event = await Event.findOne({ _id: id, deletedAt: { $exists: false } });
  if (!event) throw new NotFoundError('Event not found.');

  assertOwnerOrAdmin(event, actor);

  if (event.status !== 'published' && event.status !== 'registration_closed') {
    throw new ConflictError(
      `Only published or registration-closed events can be manually closed. Current status: '${event.status}'.`,
    );
  }

  const updated = await Event.findByIdAndUpdate(
    id,
    { $set: { status: 'registration_closed' } },
    { new: true },
  )
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .lean();

  if (!updated) throw new NotFoundError('Event not found.');

  invalidateFeedCache();
  invalidateCachePrefix('analytics:');

  return {
    ...toEventCard(
      updated as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } },
      false,
    ),
    rawMessage: undefined,
  };
}

// ── PATCH /api/v1/events/:id/archive ──────────────────────────────────────────

export async function archiveEvent(actor: AuthUser, id: string): Promise<EventDetail> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Event not found.');
  }

  const event = await Event.findOne({ _id: id, deletedAt: { $exists: false } });
  if (!event) throw new NotFoundError('Event not found.');

  assertOwnerOrAdmin(event, actor);

  if (
    event.status !== 'concluded' &&
    event.status !== 'registration_closed' &&
    event.status !== 'published'
  ) {
    throw new ConflictError(
      `Only published, registration-closed, or concluded events can be archived. Current status: '${event.status}'.`,
    );
  }

  const updated = await Event.findByIdAndUpdate(
    id,
    { $set: { status: 'archived' } },
    { new: true },
  )
    .populate<{ postedBy: { _id: mongoose.Types.ObjectId; name: string } }>('postedBy', 'name')
    .lean();

  if (!updated) throw new NotFoundError('Event not found.');

  invalidateFeedCache();
  invalidateCachePrefix('analytics:');

  return {
    ...toEventCard(
      updated as unknown as IEvent & { postedBy: { _id: mongoose.Types.ObjectId; name: string } },
      false,
    ),
    rawMessage: undefined,
  };
}

// ── DELETE /api/v1/events/:id ─────────────────────────────────────────────────

export async function deleteEvent(actor: AuthUser, id: string): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Event not found.');
  }

  const event = await Event.findOne({ _id: id, deletedAt: { $exists: false } });
  if (!event) throw new NotFoundError('Event not found.');

  assertOwnerOrAdmin(event, actor);

  // Soft-delete: set deletedAt timestamp — admin can recover via DB query
  await Event.findByIdAndUpdate(id, { $set: { deletedAt: new Date() } });

  invalidateFeedCache();
  invalidateCachePrefix('analytics:');
}

// ── POST /api/v1/events/:id/bookmark ─────────────────────────────────────────

export async function toggleBookmark(
  actor: AuthUser,
  eventId: string,
): Promise<ToggleBookmarkResult> {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new NotFoundError('Event not found.');
  }

  // Verify event exists and is published
  const event = await Event.findOne({
    _id: eventId,
    status: 'published',
    deletedAt: { $exists: false },
  });
  if (!event) throw new NotFoundError('Event not found or not available for bookmarking.');

  // Toggle: if bookmark exists → remove; else → create
  const existing = await Bookmark.findOne({ userId: actor.id, eventId });
  if (existing) {
    await Bookmark.deleteOne({ _id: existing._id });
    return { bookmarked: false };
  }

  await Bookmark.create({ userId: actor.id, eventId });
  return { bookmarked: true };
}

// ── Used by cron job (jobs/closeEvents.ts) ────────────────────────────────────

/**
 * closeExpiredEvents — transitions published events to registration_closed
 * when their registrationDeadline (or deadline) has passed but the event date
 * is still in the future (or unknown). Called by cron at 00:05.
 */
export async function closeExpiredEvents(): Promise<number> {
  const now = new Date();
  const result = await Event.updateMany(
    {
      status: 'published',
      $or: [
        // registrationDeadline set and passed, event date still upcoming or unknown
        {
          registrationDeadline: { $lt: now },
          $or: [{ eventDate: { $gte: now } }, { eventDate: { $exists: false } }],
        },
        // no registrationDeadline — fall back to deadline field
        {
          registrationDeadline: { $exists: false },
          deadline: { $lt: now },
          $or: [{ eventDate: { $gte: now } }, { eventDate: { $exists: false } }],
        },
      ],
      deletedAt: { $exists: false },
    },
    { $set: { status: 'registration_closed' } },
  );

  if (result.modifiedCount > 0) {
    invalidateFeedCache();
  invalidateCachePrefix('analytics:');
  }

  return result.modifiedCount;
}

/**
 * concludeExpiredEvents — transitions registration_closed (and any published)
 * events to concluded when their eventDate has passed.
 * Called by cron at 00:10 (after closeExpiredEvents).
 */
export async function concludeExpiredEvents(): Promise<number> {
  const now = new Date();
  const result = await Event.updateMany(
    {
      status: { $in: ['published', 'registration_closed'] },
      eventDate: { $lt: now },
      deletedAt: { $exists: false },
    },
    { $set: { status: 'concluded' } },
  );

  if (result.modifiedCount > 0) {
    invalidateFeedCache();
  invalidateCachePrefix('analytics:');
  }

  return result.modifiedCount;
}

/**
 * autoArchiveOldEvents — archives concluded events older than 90 days.
 * Called by cron on the 1st of each month.
 */
export async function autoArchiveOldEvents(): Promise<number> {
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const result = await Event.updateMany(
    {
      status: 'concluded',
      eventDate: { $lt: cutoff },
      deletedAt: { $exists: false },
    },
    { $set: { status: 'archived' } },
  );

  if (result.modifiedCount > 0) {
    invalidateFeedCache();
  invalidateCachePrefix('analytics:');
  }

  return result.modifiedCount;
}

// ── Used by user service (future) ─────────────────────────────────────────────
// These are exported for F-3 to call when setting rawMessage + extraction metadata

export async function setRawMessage(
  eventId: string,
  rawMessage: string,
  extraction: IEvent['extraction'],
): Promise<void> {
  await Event.findByIdAndUpdate(eventId, {
    $set: { rawMessage, extraction },
  });
  invalidateFeedCache();
  invalidateCachePrefix('analytics:');
}
