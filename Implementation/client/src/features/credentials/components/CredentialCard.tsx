import type { Credential } from '../types';

const TIER_CONFIG: Record<string, { label: string; pts: string; color: string; icon: string }> = {
  pass:         { label: 'Pass',         pts: '+1 pt',  color: 'bg-surface-container text-on-surface-variant', icon: 'verified' },
  elite:        { label: 'Elite',        pts: '+2 pts', color: 'bg-emerald-50 text-emerald-700',              icon: 'stars' },
  elite_silver: { label: 'Elite Silver', pts: '+3 pts', color: 'bg-teal-50 text-teal-700',                    icon: 'workspace_premium' },
  elite_gold:   { label: 'Elite Gold',   pts: '+4 pts', color: 'bg-amber-50 text-amber-800',                  icon: 'emoji_events' },
};

const DEFAULT_TIER = TIER_CONFIG.pass!;

const STATUS_CONFIG = {
  pending:  { label: 'Pending Review', color: 'bg-amber-50 text-amber-700 border border-amber-200',        icon: 'schedule' },
  verified: { label: 'Verified',       color: 'bg-emerald-50 text-emerald-700 border border-emerald-200',  icon: 'verified' },
  rejected: { label: 'Rejected',       color: 'bg-error-container/60 text-error border border-error/20',   icon: 'cancel' },
} as const;

interface Props {
  credential: Credential;
  onResubmit?: (credential: Credential) => void;
  onEdit?:     (credential: Credential) => void;
}

export function CredentialCard({ credential, onResubmit, onEdit }: Props) {
  const tier   = TIER_CONFIG[credential.tier] ?? DEFAULT_TIER;
  const status = STATUS_CONFIG[credential.verification.status] ?? STATUS_CONFIG.pending;

  const title =
    (typeof credential.courseId === 'object' && credential.courseId?.name) ||
    credential.otherCourseName ||
    credential.issuer;

  return (
    <article
      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/25 shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4"
    >
      <div>
        {/* Top row: icon + title/issuer + tier badge */}
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <span
              className="material-symbols-outlined text-[22px] text-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              {tier.icon}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-title-sm text-[15px] font-bold text-on-surface truncate leading-snug">
              {title}
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5 truncate">
              {credential.issuer} · {credential.session} {credential.year}
            </p>
          </div>

          <span className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${tier.color}`}>
            {tier.label} · {tier.pts}
          </span>
        </div>

        {/* Metadata row */}
        <div className="mt-4 pt-3 border-t border-outline-variant/15 flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 text-on-surface-variant min-w-0">
            <span className="material-symbols-outlined text-[14px] text-outline">tag</span>
            <span className="font-mono font-semibold text-on-surface truncate">
              {credential.certificateId}
            </span>
          </div>

          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${status.color}`}>
            <span
              className="material-symbols-outlined text-[13px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              {status.icon}
            </span>
            {status.label}
          </span>
        </div>

        {/* Rejection reason */}
        {credential.verification.status === 'rejected' && credential.verification.reason && (
          <div className="mt-3 p-3 rounded-xl bg-error-container/40 border border-error/20 flex items-start gap-2">
            <span className="material-symbols-outlined text-[15px] text-error shrink-0 mt-0.5">
              warning
            </span>
            <p className="text-xs text-on-surface leading-relaxed">
              {credential.verification.reason}
            </p>
          </div>
        )}

        {/* QR auto-verified note */}
        {credential.verification.status === 'verified' &&
          credential.verification.method === 'issuer_qr' && (
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-on-surface-variant">
            <span className="material-symbols-outlined text-[13px] text-primary">qr_code_scanner</span>
            Auto-verified via issuer QR
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-end gap-2">
        <a
          href={credential.proofUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-colors"
        >
          <span className="material-symbols-outlined text-[15px]">visibility</span>
          View Proof
        </a>

        {credential.verification.status === 'pending' && onEdit && (
          <button
            type="button"
            onClick={() => onEdit(credential)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-outline-variant/30 hover:border-primary/40 hover:text-primary text-on-surface text-xs font-semibold transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">edit</span>
            Edit
          </button>
        )}

        {credential.verification.status === 'rejected' && onResubmit && (
          <button
            type="button"
            onClick={() => onResubmit(credential)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">upload_file</span>
            Resubmit
          </button>
        )}
      </div>
    </article>
  );
}
