import { Notification, type NotificationType } from '@/models/notification.model';
import { User }                               from '@/models/user.model';
import { sendNotificationEmail }             from '@/services/email.service';
import type { NotificationEmailPayload }     from '@/services/email.service';
import { invalidateHomeCache }               from '@/modules/home/home.service';
import { env }                               from '@/config/env';
import mongoose                              from 'mongoose';

// ── Helpers ───────────────────────────────────────────────────────────────────

function clientUrl(path: string): string {
  const base = env.CLIENT_URL.replace(/\/+$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

// ── Discriminated union — type-safe payload per notification type ──────────────

export type NotifPayload =
  | { type: 'event_new';         eventId: string; eventTitle: string }
  | { type: 'deadline';          eventId: string; eventTitle: string; hoursLeft: 48 | 4 }
  | { type: 'link_received';     linkId:  string; fromName:   string }
  | { type: 'link_update';       linkId:  string; status: 'accepted' | 'declined' }
  | {
      type:          'credential_update';
      credId:        string;
      status:        'verified' | 'rejected';
      courseName?:   string;
      issuer?:       string;
      verifierName?: string;
      tierLabel?:    string;
      pointsEarned?: number;
      totalPoints?:  number;
      reason?:       string;
    }
  | { type: 'link_expiring';     linkId:  string }
  | { type: 'team_invite';       regId: string; eventId: string; eventTitle: string; teamName: string; leaderName: string }
  | { type: 'team_member_joined'; regId: string; eventId: string; eventTitle: string; teamName: string; memberName: string };

// ── Email eligibility ─────────────────────────────────────────────────────────

/**
 * Send email for all notification types so students receive every
 * notification both in-app and in their college email inbox by default.
 */
function shouldEmail(_payload: NotifPayload): boolean {
  return true;
}

// ── Email payload builder ─────────────────────────────────────────────────────

export function buildEmailPayload(
  userName: string,
  userEmail: string,
  payload: NotifPayload,
): NotificationEmailPayload {
  switch (payload.type) {
    case 'event_new':
      return {
        to:       userEmail,
        name:     userName,
        category: 'New Event',
        subject:  `New Event: ${payload.eventTitle}`,
        heading:  `New event published: ${payload.eventTitle}`,
        body:     'A new event has been posted for your campus. Register before the deadline.',
        ctaUrl:   clientUrl(`/events/${payload.eventId}`),
        ctaLabel: 'View Event',
      };

    case 'deadline': {
      const hours = payload.hoursLeft;
      return {
        to:       userEmail,
        name:     userName,
        category: 'Deadline Alert',
        subject:  `Deadline in ${hours}h: ${payload.eventTitle}`,
        heading:  `Deadline approaching: ${payload.eventTitle}`,
        body:     `Registration closes in ${hours} hours. Make sure you've submitted your entry.`,
        ctaUrl:   clientUrl(`/events/${payload.eventId}`),
        ctaLabel: 'Register Now',
      };
    }

    case 'credential_update': {
      const isVerified = payload.status === 'verified';
      const course     = payload.courseName ?? 'your certificate';
      const certLine   = payload.issuer ? `${course} (${payload.issuer})` : course;
      const lines: string[] = [`Certificate: ${certLine}`];

      if (isVerified) {
        if (payload.tierLabel) {
          lines.push(
            payload.pointsEarned !== undefined
              ? `Awarded Tier: ${payload.tierLabel} (+${payload.pointsEarned} pts)`
              : `Awarded Tier: ${payload.tierLabel}`,
          );
        }
        if (payload.verifierName) {
          lines.push(`Approved By: ${payload.verifierName}`);
        }
        if (payload.totalPoints !== undefined) {
          lines.push(`Updated Total Points: ${payload.totalPoints} pts`);
        }
      } else {
        if (payload.verifierName) {
          lines.push(`Reviewed By: ${payload.verifierName}`);
        }
        if (payload.reason) {
          lines.push(`Reviewer Note: "${payload.reason}"`);
        } else {
          lines.push('Please review the certificate details and resubmit.');
        }
      }

      return {
        to:       userEmail,
        name:     userName,
        category: 'Certificate Update',
        subject:  isVerified
          ? `Certificate Verified: ${course}`
          : `Certificate Needs Attention: ${course}`,
        heading:  isVerified
          ? `${course} has been verified`
          : `${course} needs review`,
        body:     lines.join('\n'),
        ctaUrl:   clientUrl('/profile'),
        ctaLabel: 'View Profile & Points',
      };
    }

    case 'team_invite':
      return {
        to:       userEmail,
        name:     userName,
        category: 'Team Invitation',
        subject:  `${payload.leaderName} invited you to team "${payload.teamName}"`,
        heading:  `You've been invited to join a team!`,
        body:     `${payload.leaderName} added you to team "${payload.teamName}" for ${payload.eventTitle}. Visit the event page to accept or decline before the deadline.`,
        ctaUrl:   clientUrl(`/events/${payload.eventId}`),
        ctaLabel: 'View Invitation',
      };

    case 'team_member_joined':
      return {
        to:       userEmail,
        name:     userName,
        category: 'Team Update',
        subject:  `${payload.memberName} joined team "${payload.teamName}"`,
        heading:  `New team member confirmed!`,
        body:     `${payload.memberName} accepted their invite and joined team "${payload.teamName}" for ${payload.eventTitle}.`,
        ctaUrl:   clientUrl(`/events/${payload.eventId}`),
        ctaLabel: 'View Team',
      };

    case 'link_received':
      return {
        to:       userEmail,
        name:     userName,
        category: 'Team Request',
        subject:  `New team request from ${payload.fromName}`,
        heading:  `${payload.fromName} sent you a team link request`,
        body:     `${payload.fromName} wants to connect with you for an upcoming event. Review and respond in your Team Inbox.`,
        ctaUrl:   clientUrl('/teams/inbox'),
        ctaLabel: 'Open Team Inbox',
      };

    case 'link_update': {
      const accepted = payload.status === 'accepted';
      return {
        to:       userEmail,
        name:     userName,
        category: 'Team Update',
        subject:  accepted ? 'Team request accepted ✓' : 'Team request declined',
        heading:  accepted ? 'Your team request was accepted!' : 'Your team request was declined',
        body:     accepted
          ? 'Good news! Your team link request has been accepted. Open your Team Inbox to coordinate next steps.'
          : 'Your team link request was declined. You can explore other open teams and teammates in Team Finder.',
        ctaUrl:   clientUrl('/teams/inbox'),
        ctaLabel: 'View Team Inbox',
      };
    }

    case 'link_expiring':
      return {
        to:       userEmail,
        name:     userName,
        category: 'Expiring Request',
        subject:  'Pending team request expires tomorrow',
        heading:  'Action needed: Team request expiring soon',
        body:     'You have a pending team link request that expires tomorrow. Open your Team Inbox to accept or decline before it expires.',
        ctaUrl:   clientUrl('/teams/inbox'),
        ctaLabel: 'Review Request',
      };
  }
}

// ── Core fire-and-forget ──────────────────────────────────────────────────────

/**
 * _send — async implementation. Always writes in-app notification.
 * Sends email only for eligible types. Never throws — errors are logged only.
 */
async function _send(userId: string, payload: NotifPayload): Promise<void> {
  try {
    // 1. Always: write in-app notification (includes payload for UI rendering)
    await Notification.create({
      userId: new mongoose.Types.ObjectId(userId),
      type:   payload.type,
      payload,
    });

    // 2. Conditionally: send email for high-value types
    if (shouldEmail(payload)) {
      const user = await User.findById(userId).select('email name').lean();
      if (user) {
        const emailPayload = buildEmailPayload(user.name, user.email, payload);
        await sendNotificationEmail(emailPayload);
      }
    }
  } catch (err) {
    // Notification errors must never propagate to the caller.
    // Logging here gives ops visibility without breaking the main request.
    console.error(
      JSON.stringify({
        level:   'error',
        message: 'sendNotification failed',
        userId,
        type:    payload.type,
        error:   err instanceof Error ? err.message : String(err),
        timestamp: new Date().toISOString(),
      }),
    );
  }
}

/**
 * sendNotification — fire-and-forget entry point.
 *
 * Returns void synchronously. The Promise is intentionally dropped.
 * Spec: "notification sending never blocks API response."
 *
 * Usage:
 *   void sendNotification(userId, { type: 'credential_update', ... });
 *   // or equivalently:
 *   sendNotification(userId, { type: 'credential_update', ... });
 */
export function sendNotification(userId: string, payload: NotifPayload): void {
  void _send(userId, payload);
}

// ── API-facing functions ──────────────────────────────────────────────────────

/**
 * getNotifications — cursor-based pagination (ObjectId cursor, stable on fast-inserting collection).
 * Returns one extra item to determine hasMore; pops it and returns nextCursor if present.
 */
export async function getNotifications(
  userId:  string,
  cursor?: string,
  limit    = 20,
): Promise<{
  notifications: ReturnType<typeof toNotifShape>[];
  nextCursor?:   string;
}> {
  const filter: mongoose.FilterQuery<InstanceType<typeof Notification>> = { userId };

  // Cursor: show items older than the cursor _id
  if (cursor && mongoose.isValidObjectId(cursor)) {
    filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
  }

  const raw = await Notification.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore   = raw.length > limit;
  const items     = hasMore ? raw.slice(0, limit) : raw;
  const nextCursor = hasMore ? items[items.length - 1]?._id.toString() : undefined;

  return { notifications: items.map(toNotifShape), nextCursor };
}

/**
 * markRead — idempotent. No-op if already read or not found.
 * userId guard prevents marking another user's notification.
 */
export async function markRead(userId: string, notificationId: string): Promise<void> {
  if (!mongoose.isValidObjectId(notificationId)) return;
  await Notification.findOneAndUpdate(
    { _id: notificationId, userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  invalidateHomeCache(userId);
}

/**
 * markAllRead — marks every unread notification for userId as read.
 */
export async function markAllRead(userId: string): Promise<void> {
  await Notification.updateMany(
    { userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  invalidateHomeCache(userId);
}

// ── Shape helper ──────────────────────────────────────────────────────────────

function toNotifShape(doc: {
  _id:      mongoose.Types.ObjectId;
  type:     NotificationType;
  payload:  Record<string, unknown>;
  readAt?:  Date | null;
  createdAt: Date;
}) {
  return {
    id:        doc._id.toString(),
    type:      doc.type,
    payload:   doc.payload,
    readAt:    doc.readAt?.toISOString() ?? null,
    createdAt: doc.createdAt.toISOString(),
  };
}
