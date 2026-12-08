import type { Sentiment } from '@/types/database';

export const SENTIMENT_STYLES: Record<
  Sentiment,
  { label: string; badgeClass: string; dotClass: string }
> = {
  positive: {
    label: 'Positive',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    dotClass: 'bg-emerald-500',
  },
  neutral: {
    label: 'Neutral',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20',
    dotClass: 'bg-slate-400',
  },
  concerned: {
    label: 'Concerned',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20',
    dotClass: 'bg-amber-500',
  },
  at_risk: {
    label: 'At Risk',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
    dotClass: 'bg-rose-600',
  },
};

export const FLAG_META: Record<string, { label: string; className: string }> = {
  burnout_risk: {
    label: 'Burnout Risk',
    className: 'bg-rose-100 text-rose-800 border border-rose-200',
  },
  repeated_blocker: {
    label: 'Repeated Blocker',
    className: 'bg-amber-100 text-amber-900 border border-amber-200',
  },
  low_rating: {
    label: 'Low Self-Rating',
    className: 'bg-orange-100 text-orange-800 border border-orange-200',
  },
  scope_creep: {
    label: 'Scope Creep',
    className: 'bg-purple-100 text-purple-800 border border-purple-200',
  },
  unclear_ownership: {
    label: 'Unclear Ownership',
    className: 'bg-sky-100 text-sky-800 border border-sky-200',
  },
  recognition_needed: {
    label: 'Kudos / Recognition',
    className: 'bg-teal-100 text-teal-800 border border-teal-200',
  },
};

export function getFlagMeta(flag: string): { label: string; className: string } {
  const normalized = flag.trim().toLowerCase();
  if (FLAG_META[normalized]) {
    return FLAG_META[normalized];
  }
  const readable = normalized
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return {
    label: readable,
    className: 'bg-slate-100 text-slate-700 border border-slate-200',
  };
}

export function formatMonthLabel(month: string): string {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return month;
  }
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(Date.UTC(year, monthIndex, 1))
  );
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}
