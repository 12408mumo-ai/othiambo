import type { ReactNode } from 'react';
import { Loader2, Inbox } from 'lucide-react';

/** Full-page or inline loading spinner. */
export function Spinner({ label, inline = false }: { label?: string; inline?: boolean }) {
  const body = (
    <>
      <Loader2 size={inline ? 16 : 26} className="animate-spin text-navy-600" aria-hidden />
      {label && <span className={inline ? 'text-sm text-navy-700' : 'text-sm text-navy-700'}>{label}</span>}
    </>
  );
  if (inline) return <span className="inline-flex items-center gap-2">{body}</span>;
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-navy-700" role="status">
      {body}
    </div>
  );
}

/** Consistent empty state for lists with no data. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-dashed border-line bg-white/60 px-6 py-14 text-center">
      <span className="mb-1 flex h-11 w-11 items-center justify-center rounded-full bg-navy-50 text-navy-500">
        <Inbox size={20} aria-hidden />
      </span>
      <p className="font-medium text-navy-900">{title}</p>
      {description && <p className="max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** Inline error banner. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
    >
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary shrink-0 py-1.5! text-red-700">
          Try again
        </button>
      )}
    </div>
  );
}

type BadgeTone = 'navy' | 'gold' | 'green' | 'red' | 'slate' | 'amber';

const TONES: Record<BadgeTone, string> = {
  navy: 'bg-navy-50 text-navy-700 border-navy-100',
  gold: 'bg-champagne-50 text-champagne-700 border-champagne-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
};

export function Badge({ tone = 'slate', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

/** Page heading with optional actions. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-semibold text-navy-900 sm:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
