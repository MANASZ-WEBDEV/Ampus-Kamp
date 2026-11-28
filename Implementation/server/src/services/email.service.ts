import nodemailer from 'nodemailer';
import { env } from '@/config/env';

// ── Transporter ──────────────────────────────────────────────────────────────

/**
 * If SMTP env vars are configured, use nodemailer.
 * If not (local dev), fall back to Ethereal / console.log so developers
 * can see OTPs without needing an actual mail server.
 */
function createTransporter() {
  if (env.EMAIL_HOST) {
    return nodemailer.createTransport({
      host: env.EMAIL_HOST,
      port: env.EMAIL_PORT ?? 587,
      secure: (env.EMAIL_PORT ?? 587) === 465,
      auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
    });
  }
  // No SMTP config → use Ethereal (auto-created test account)
  return null;
}

const transporter = createTransporter();

// ── HTML builder ─────────────────────────────────────────────────────────────

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Shared HTML wrapper — table-based card with campus-green header, greeting, CTA & fallback link */
function buildHtml(opts: {
  name?:     string;
  category?: string;
  heading:   string;
  bodyHtml:  string;
  ctaUrl?:   string;
  ctaLabel?: string;
  footerNote?: string;
}): string {
  const safeName     = opts.name ? escapeHtml(opts.name) : '';
  const safeCategory = opts.category ? escapeHtml(opts.category) : '';
  const safeHeading  = escapeHtml(opts.heading);
  const portalUrl    = 'https://www.ampus.whymanas.tech';

  const categoryBadge = safeCategory
    ? `<td align="right" style="vertical-align:middle;">
         <span style="display:inline-block;background:#0f5e59;color:#ecfdf5;border:1px solid #147a73;
                      padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;
                      letter-spacing:0.05em;text-transform:uppercase;white-space:nowrap;">
           ${safeCategory}
         </span>
       </td>`
    : '';

  const greeting = safeName
    ? `<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:#475569;">Hi ${safeName},</p>`
    : '';

  const cta = opts.ctaUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;">
         <tr>
           <td style="border-radius:8px;background:#004541;">
             <a href="${escapeHtml(opts.ctaUrl)}"
                style="display:inline-block;padding:12px 24px;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
                       font-weight:600;font-size:14px;text-decoration:none;border-radius:8px;">
               ${escapeHtml(opts.ctaLabel ?? 'Open App')} &rarr;
             </a>
           </td>
         </tr>
       </table>`
    : '';

  const footerText =
    opts.footerNote ??
    'You received this notification because you have an active account on Campus Innovation Platform.';

  return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f6f8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
               style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="background:#004541;padding:20px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <div style="font-size:15px;font-weight:700;color:#ffffff;letter-spacing:0.01em;">
                      Campus Innovation Platform
                    </div>
                    <div style="font-size:11px;color:#a7f3d0;letter-spacing:0.06em;text-transform:uppercase;margin-top:2px;">
                      Engineering Incubator Hub
                    </div>
                  </td>
                  ${categoryBadge}
                </tr>
              </table>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:28px 28px 26px;">
              ${greeting}
              <h1 style="margin:0 0 14px;font-size:20px;line-height:1.35;font-weight:700;color:#0f172a;">
                ${safeHeading}
              </h1>
              <div style="margin:0;font-size:15px;line-height:1.65;color:#334155;">
                ${opts.bodyHtml}
              </div>
              ${cta}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                ${escapeHtml(footerText)}
                <a href="${escapeHtml(portalUrl)}" style="color:#0f766e;text-decoration:none;font-weight:600;margin-left:4px;">Open Portal</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

// ── OTP emails (F-1) ─────────────────────────────────────────────────────────

interface OtpEmailPayload {
  to:      string;
  name:    string;
  code:    string;
  purpose: 'email_verification' | 'password_reset';
}

export async function sendOtpEmail(payload: OtpEmailPayload): Promise<void> {
  const { to, name, code, purpose } = payload;

  const subject =
    purpose === 'email_verification'
      ? 'Campus Innovation Platform — Verify Your Email'
      : 'Campus Innovation Platform — Password Reset Code';

  const text = `
Hi ${name},

Your ${purpose === 'email_verification' ? 'email verification' : 'password reset'} code is:

  ${code}

This code expires in 10 minutes.
Do not share this code with anyone.

— Campus Innovation Platform
`.trim();

  const heading =
    purpose === 'email_verification' ? 'Verify your email' : 'Reset your password';
  const category =
    purpose === 'email_verification' ? 'Verification' : 'Security';

  const bodyHtml = `
    <p style="margin:0 0 20px;">Use the verification code below to complete your request.</p>
    <div style="background:#0f5e59;color:#ffffff;text-align:center;padding:18px 20px;border-radius:10px;
                letter-spacing:0.22em;font-size:30px;font-family:'JetBrains Mono',Consolas,monospace;font-weight:700;">
      ${escapeHtml(code)}
    </div>
    <p style="margin:18px 0 0;font-size:13px;color:#64748b;">
      This code is valid for <strong>10 minutes</strong>. Do not share it with anyone.
    </p>`;

  const html = buildHtml({
    name,
    category,
    heading,
    bodyHtml,
    footerNote: 'If you did not request this code, you can safely ignore this email.',
  });

  if (!transporter) {
    console.info(`\n📧  OTP EMAIL (dev mode — no SMTP configured)
  To:      ${to}
  Subject: ${subject}
  Code:    ${code}\n`);
    return;
  }

  await transporter.sendMail({
    from: `"Campus Innovation Platform" <${env.EMAIL_FROM ?? env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html,
  });
}

// ── Notification emails (F-9) ────────────────────────────────────────────────

export interface NotificationEmailPayload {
  to:        string;
  name:      string;
  category?: string;
  subject:   string;
  heading:   string;
  body:      string;
  ctaUrl?:   string;
  ctaLabel?: string;
}

/**
 * sendNotificationEmail — transactional notification email (F-9).
 *
 * Uses the same transporter and dev-fallback pattern as sendOtpEmail.
 */
export async function sendNotificationEmail(
  payload: NotificationEmailPayload,
): Promise<void> {
  const { to, name, category, subject, heading, body, ctaUrl, ctaLabel } = payload;

  const text = `Hi ${name},\n\n${heading}\n\n${body}${ctaUrl ? `\n\n${ctaLabel ?? 'Open App'}: ${ctaUrl}` : ''}\n\n— Campus Innovation Platform`;
  const html = buildHtml({
    name,
    category,
    heading,
    bodyHtml: escapeHtml(body).replace(/\n/g, '<br>'),
    ctaUrl,
    ctaLabel,
  });

  if (!transporter) {
    console.info(`\n📧  NOTIFICATION EMAIL (dev mode — no SMTP configured)
  To:      ${to}
  Subject: ${subject}\n`);
    return;
  }

  await transporter.sendMail({
    from: `"Campus Innovation Platform" <${env.EMAIL_FROM ?? env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html,
  });
}
