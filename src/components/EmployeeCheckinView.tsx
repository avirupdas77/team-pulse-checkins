'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  formatMonthLabel,
  getCurrentMonthKey,
  getFlagMeta,
  SENTIMENT_STYLES,
} from '@/lib/badges';
import type { AiSummary, Checkin, CheckinWithSummary, Employee } from '@/types/database';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';

interface EmployeeCheckinViewProps {
  employee: Employee;
  initialCheckins: CheckinWithSummary[];
}

const RATING_LABELS: Record<number, string> = {
  1: '1 — Struggling',
  2: '2 — Stretched',
  3: '3 — Steady',
  4: '4 — Strong',
  5: '5 — Thriving',
};

function unwrapSummary(raw: CheckinWithSummary['ai_summaries']): AiSummary | null {
  if (!raw) return null;
  return Array.isArray(raw) ? (raw[0] ?? null) : raw;
}

export function EmployeeCheckinView({ employee, initialCheckins }: EmployeeCheckinViewProps) {
  const router = useRouter();
  const defaultMonth = getCurrentMonthKey();

  const [checkins, setCheckins] = useState<CheckinWithSummary[]>(initialCheckins);
  const existingForDefault = initialCheckins.find((c) => c.month === defaultMonth);

  const [month, setMonth] = useState<string>(defaultMonth);
  const [goalsProgress, setGoalsProgress] = useState<string>(
    existingForDefault?.goals_progress ?? ''
  );
  const [achievements, setAchievements] = useState<string>(
    existingForDefault?.achievements ?? ''
  );
  const [blockers, setBlockers] = useState<string>(existingForDefault?.blockers ?? '');
  const [selfRating, setSelfRating] = useState<number>(existingForDefault?.self_rating ?? 4);

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  function handleMonthChange(nextMonth: string) {
    setMonth(nextMonth);
    setStatusMessage(null);
    const match = checkins.find((c) => c.month === nextMonth);
    if (match) {
      setGoalsProgress(match.goals_progress);
      setAchievements(match.achievements);
      setBlockers(match.blockers);
      setSelfRating(match.self_rating);
    } else {
      setGoalsProgress('');
      setAchievements('');
      setBlockers('');
      setSelfRating(4);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);

    try {
      const supabase = createClient();
      const { data: savedCheckin, error: saveError } = await supabase
        .from('checkins')
        .upsert(
          {
            employee_id: employee.id,
            month,
            goals_progress: goalsProgress.trim(),
            achievements: achievements.trim(),
            blockers: blockers.trim(),
            self_rating: selfRating,
          },
          { onConflict: 'employee_id,month' }
        )
        .select('id, employee_id, month, goals_progress, achievements, blockers, self_rating, created_at')
        .single<Checkin>();

      if (saveError || !savedCheckin) {
        throw new Error(saveError?.message || 'Failed to save check-in.');
      }

      // Trigger server-side AI analysis (keeps AI API keys strictly server-side)
      let savedAiSummary: AiSummary | null = null;
      let aiWarning: string | null = null;

      const aiRes = await fetch('/api/analyze-checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkinId: savedCheckin.id }),
      });

      if (aiRes.ok) {
        const payload = (await aiRes.json()) as { summary?: AiSummary };
        savedAiSummary = payload.summary ?? null;
      } else {
        const errPayload = (await aiRes.json().catch(() => null)) as { error?: string } | null;
        aiWarning =
          errPayload?.error || 'Check-in saved, but AI summary could not be generated right now.';
      }

      const merged: CheckinWithSummary = {
        ...savedCheckin,
        ai_summaries: savedAiSummary,
      };

      setCheckins((prev) => {
        const filtered = prev.filter((item) => item.id !== merged.id && item.month !== merged.month);
        return [merged, ...filtered].sort((a, b) => b.month.localeCompare(a.month));
      });

      if (aiWarning) {
        setStatusMessage({
          type: 'warning',
          text: `Check-in for ${formatMonthLabel(month)} saved. Note: ${aiWarning}`,
        });
      } else {
        setStatusMessage({
          type: 'success',
          text: `Check-in for ${formatMonthLabel(month)} submitted and analyzed with AI.`,
        });
      }

      router.refresh();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit check-in.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const isEditingExisting = checkins.some((c) => c.month === month);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Monthly Check-In</h1>
          <p className="mt-1 text-sm text-slate-600">
            Share your progress, wins, and blockers. Only you and your management chain can view
            your submissions.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
          <Calendar className="h-3.5 w-3.5 text-indigo-600" />
          {checkins.length} submission{checkins.length === 1 ? '' : 's'} recorded
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left column: Check-in Form */}
        <section className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isEditingExisting ? 'Update Check-In' : 'New Monthly Check-In'}
                </h2>
                <p className="text-xs text-slate-500">
                  Takes ~3 minutes · AI summary runs automatically on submit
                </p>
              </div>
              <div>
                <label htmlFor="checkin-month" className="sr-only">
                  Month
                </label>
                <input
                  id="checkin-month"
                  type="month"
                  required
                  value={month}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="goals-progress" className="block text-sm font-medium text-slate-800">
                Goals &amp; Progress
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                How did your key goals or sprint commitments progress this month?
              </p>
              <textarea
                id="goals-progress"
                required
                rows={3}
                value={goalsProgress}
                onChange={(e) => setGoalsProgress(e.target.value)}
                placeholder="e.g. Shipped billing queue worker to staging; 85% through database migration..."
                className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="achievements" className="block text-sm font-medium text-slate-800">
                Key Achievements
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                What wins, launches, or improvements are you most proud of?
              </p>
              <textarea
                id="achievements"
                required
                rows={3}
                value={achievements}
                onChange={(e) => setAchievements(e.target.value)}
                placeholder="e.g. Cut p95 API latency from 640ms to 145ms and mentored two teammates..."
                className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="blockers" className="block text-sm font-medium text-slate-800">
                Blockers, Workload &amp; Support Needed
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                Any dependencies, repeated friction, or workload concerns your manager should know?
              </p>
              <textarea
                id="blockers"
                rows={3}
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                placeholder="e.g. Waiting on IAM role approval since last month, or heavy on-call load..."
                className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="block text-sm font-medium text-slate-800">
                  Monthly Self-Rating
                </span>
                <span className="text-xs font-medium text-indigo-700">
                  {RATING_LABELS[selfRating]}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((value) => {
                  const selected = selfRating === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setSelfRating(value)}
                      className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-sm font-semibold transition ${
                        selected
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${selected ? 'fill-white' : 'fill-slate-300 text-slate-400'}`} />
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>

            {statusMessage && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
                  statusMessage.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : statusMessage.type === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{statusMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving &amp; running AI summary...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  {isEditingExisting ? 'Update Check-In' : 'Submit Monthly Check-In'}
                </>
              )}
            </button>
          </form>
        </section>

        {/* Right column: Past Submissions */}
        <section className="space-y-4 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">Past Submissions</h2>

          {checkins.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No check-ins submitted yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Complete the form on the left to submit your first monthly check-in.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {checkins.map((item) => {
                const ai = unwrapSummary(item.ai_summaries);
                const sentimentStyle = ai ? SENTIMENT_STYLES[ai.sentiment] : null;

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-semibold text-slate-900">
                          {formatMonthLabel(item.month)}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          Rating: {item.self_rating}/5
                        </span>
                      </div>
                      {sentimentStyle && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${sentimentStyle.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${sentimentStyle.dotClass}`} />
                          {sentimentStyle.label}
                        </span>
                      )}
                    </div>

                    <dl className="mt-3 space-y-2.5 text-sm">
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Goals &amp; Progress
                        </dt>
                        <dd className="mt-0.5 text-slate-800">{item.goals_progress}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Achievements
                        </dt>
                        <dd className="mt-0.5 text-slate-800">{item.achievements}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Blockers
                        </dt>
                        <dd className="mt-0.5 text-slate-700">
                          {item.blockers || 'No blockers reported.'}
                        </dd>
                      </div>
                    </dl>

                    {ai && (
                      <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
                          <Sparkles className="h-3.5 w-3.5" />
                          AI Summary
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">{ai.summary}</p>
                        {ai.flags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {ai.flags.map((flag) => {
                              const meta = getFlagMeta(flag);
                              return (
                                <span
                                  key={flag}
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.className}`}
                                >
                                  {meta.label}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
