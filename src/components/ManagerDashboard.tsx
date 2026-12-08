'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatMonthLabel, getFlagMeta, SENTIMENT_STYLES } from '@/lib/badges';
import type { AiSummary, Checkin, Employee, TeamMemberPulse } from '@/types/database';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';

interface ManagerDashboardProps {
  manager: Employee;
  selectedMonth: string;
  availableMonths: string[];
  teamPulse: TeamMemberPulse[];
}

type FilterMode =
  | 'all'
  | 'submitted'
  | 'pending'
  | 'flagged'
  | 'burnout_risk'
  | 'repeated_blocker';

export function ManagerDashboard({
  manager,
  selectedMonth,
  availableMonths,
  teamPulse,
}: ManagerDashboardProps) {
  const router = useRouter();
  const [pulseList, setPulseList] = useState<TeamMemberPulse[]>(teamPulse);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Sync if props change across month navigation
  const activePulseList = useMemo(() => {
    // Keep any newly generated AI summaries in local state if same month
    const localMap = new Map(pulseList.map((item) => [item.employee.id, item]));
    return teamPulse.map((item) => {
      const local = localMap.get(item.employee.id);
      if (local && local.checkin?.id === item.checkin?.id && local.aiSummary && !item.aiSummary) {
        return { ...item, aiSummary: local.aiSummary };
      }
      return item;
    });
  }, [pulseList, teamPulse]);

  const stats = useMemo(() => {
    const total = activePulseList.length;
    const submitted = activePulseList.filter((m) => m.checkin !== null);
    const burnoutCount = submitted.filter(
      (m) =>
        m.aiSummary?.sentiment === 'at_risk' ||
        m.aiSummary?.flags.includes('burnout_risk')
    ).length;
    const repeatedBlockerCount = submitted.filter((m) =>
      m.aiSummary?.flags.includes('repeated_blocker')
    ).length;

    const ratingSum = submitted.reduce((acc, m) => acc + (m.checkin?.self_rating ?? 0), 0);
    const avgRating = submitted.length > 0 ? (ratingSum / submitted.length).toFixed(1) : '—';
    const pct = total > 0 ? Math.round((submitted.length / total) * 100) : 0;

    return {
      total,
      submittedCount: submitted.length,
      pendingCount: total - submitted.length,
      pct,
      burnoutCount,
      repeatedBlockerCount,
      avgRating,
    };
  }, [activePulseList]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activePulseList.filter((item) => {
      const matchesSearch =
        !q ||
        item.employee.name.toLowerCase().includes(q) ||
        item.employee.email.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (filter === 'submitted') return item.checkin !== null;
      if (filter === 'pending') return item.checkin === null;
      if (filter === 'flagged') {
        return Boolean(item.aiSummary && item.aiSummary.flags.length > 0);
      }
      if (filter === 'burnout_risk') {
        return Boolean(
          item.aiSummary?.flags.includes('burnout_risk') ||
            item.aiSummary?.sentiment === 'at_risk'
        );
      }
      if (filter === 'repeated_blocker') {
        return Boolean(item.aiSummary?.flags.includes('repeated_blocker'));
      }
      return true;
    });
  }, [activePulseList, search, filter]);

  const selectedMember = useMemo(
    () => activePulseList.find((m) => m.employee.id === selectedEmployeeId) ?? null,
    [activePulseList, selectedEmployeeId]
  );

  async function runAiAnalysis(checkin: Checkin, employeeId: string) {
    setAnalyzingId(checkin.id);
    setAnalysisError(null);
    try {
      const res = await fetch('/api/analyze-checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkinId: checkin.id }),
      });

      const payload = (await res.json().catch(() => null)) as {
        summary?: AiSummary;
        error?: string;
      } | null;

      if (!res.ok || !payload?.summary) {
        throw new Error(payload?.error || 'AI analysis failed.');
      }

      setPulseList((prev) =>
        prev.map((row) =>
          row.employee.id === employeeId ? { ...row, aiSummary: payload.summary! } : row
        )
      );
      router.refresh();
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to run AI analysis.');
    } finally {
      setAnalyzingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Team Pulse &amp; AI Risk Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Showing {stats.total} employee{stats.total === 1 ? '' : 's'} in {manager.name}
            &rsquo;s reporting scope (enforced by Supabase RLS).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="month-select" className="text-xs font-medium text-slate-500">
            Review Month
          </label>
          <select
            id="month-select"
            value={selectedMonth}
            onChange={(e) => router.push(`/?view=team&month=${encodeURIComponent(e.target.value)}`)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Submissions
            </span>
            <Users className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {stats.submittedCount} / {stats.total}
            </span>
            <span className="text-xs font-medium text-slate-500">({stats.pct}%)</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Burnout / At Risk
            </span>
            <Flame className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-600">{stats.burnoutCount}</span>
            <span className="text-xs text-slate-500">need immediate 1:1</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Flagged for exhaustion, overload, or at-risk sentiment
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Repeated Blockers
            </span>
            <Repeat className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700">{stats.repeatedBlockerCount}</span>
            <span className="text-xs text-slate-500">multi-month stalls</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Unresolved dependencies carried over from prior months
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Avg Self-Rating
            </span>
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats.avgRating}</span>
            <span className="text-xs text-slate-500">/ 5.0</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {stats.pendingCount} employee{stats.pendingCount === 1 ? '' : 's'} still pending
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', `All (${stats.total})`],
              ['submitted', `Submitted (${stats.submittedCount})`],
              ['pending', `Pending (${stats.pendingCount})`],
              ['flagged', 'Flagged'],
              ['burnout_risk', 'Burnout Risk'],
              ['repeated_blocker', 'Repeated Blocker'],
            ] as Array<[FilterMode, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === key
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee name or email..."
            className="w-full rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Team Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Employee
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Status
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Rating
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Sentiment
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  AI Summary &amp; Flags
                </th>
                <th className="px-5 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white text-sm">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                    No employees match the current filter.
                  </td>
                </tr>
              ) : (
                filteredList.map(({ employee, checkin, aiSummary }) => {
                  const sentimentStyle = aiSummary
                    ? SENTIMENT_STYLES[aiSummary.sentiment]
                    : null;

                  return (
                    <tr
                      key={employee.id}
                      onClick={() => {
                        setAnalysisError(null);
                        setSelectedEmployeeId(employee.id);
                      }}
                      className="cursor-pointer transition hover:bg-slate-50/80"
                    >
                      <td className="whitespace-nowrap px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{employee.name}</span>
                          {employee.role === 'manager' && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">
                              Mgr
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{employee.email}</p>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        {checkin ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Submitted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            <Clock className="h-3.5 w-3.5" />
                            Pending
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        {checkin ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                              checkin.self_rating <= 2
                                ? 'bg-rose-50 text-rose-700'
                                : checkin.self_rating === 3
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            <Star className="h-3 w-3 fill-current" />
                            {checkin.self_rating}/5
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        {sentimentStyle ? (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${sentimentStyle.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${sentimentStyle.dotClass}`} />
                            {sentimentStyle.label}
                          </span>
                        ) : checkin ? (
                          <span className="text-xs text-slate-400">Not analyzed</span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="max-w-md px-4 py-4">
                        {aiSummary ? (
                          <div className="space-y-1.5">
                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-700">
                              {aiSummary.summary}
                            </p>
                            {aiSummary.flags.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {aiSummary.flags.map((flag) => {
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
                        ) : checkin ? (
                          <span className="text-xs italic text-slate-500">
                            Check-in submitted — click Inspect to generate AI summary.
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Awaiting {formatMonthLabel(selectedMonth)} check-in
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAnalysisError(null);
                            setSelectedEmployeeId(employee.id);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Slide-Over Drawer */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setSelectedEmployeeId(null)}
        >
          <aside
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {selectedMember.employee.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedMember.employee.email} · {formatMonthLabel(selectedMonth)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmployeeId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 p-6">
              {!selectedMember.checkin ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <Clock className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    No submission for {formatMonthLabel(selectedMonth)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedMember.employee.name} has not submitted this month&rsquo;s check-in
                    yet.
                  </p>
                </div>
              ) : (
                <>
                  {/* AI Summary Box */}
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-indigo-600" />
                        <h3 className="text-sm font-semibold text-indigo-950">
                          AI Executive Summary
                        </h3>
                      </div>

                      <button
                        type="button"
                        disabled={analyzingId === selectedMember.checkin.id}
                        onClick={() =>
                          runAiAnalysis(selectedMember.checkin!, selectedMember.employee.id)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-60"
                      >
                        {analyzingId === selectedMember.checkin.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Analyzing...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" />
                            {selectedMember.aiSummary ? 'Re-run AI Analysis' : 'Run AI Analysis'}
                          </>
                        )}
                      </button>
                    </div>

                    {analysisError && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{analysisError}</span>
                      </div>
                    )}

                    {selectedMember.aiSummary ? (
                      <div className="mt-3 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              SENTIMENT_STYLES[selectedMember.aiSummary.sentiment].badgeClass
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                SENTIMENT_STYLES[selectedMember.aiSummary.sentiment].dotClass
                              }`}
                            />
                            {SENTIMENT_STYLES[selectedMember.aiSummary.sentiment].label}
                          </span>
                          {selectedMember.aiSummary.flags.map((flag) => {
                            const meta = getFlagMeta(flag);
                            return (
                              <span
                                key={flag}
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            );
                          })}
                        </div>

                        <p className="text-sm leading-relaxed text-slate-800">
                          {selectedMember.aiSummary.summary}
                        </p>

                        {selectedMember.aiSummary.action_items.length > 0 && (
                          <div className="border-t border-indigo-100 pt-3">
                            <h4 className="text-xs font-semibold uppercase tracking-wide text-indigo-900">
                              Suggested Manager Action Items
                            </h4>
                            <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                              {selectedMember.aiSummary.action_items.map((action, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                                  <span>{action}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-600">
                        No AI summary stored yet for this submission. Click &ldquo;Run AI
                        Analysis&rdquo; above to generate one via `/api/analyze-checkin`.
                      </p>
                    )}
                  </div>

                  {/* Raw Check-in Content */}
                  <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h3 className="text-sm font-semibold text-slate-900">Check-In Details</h3>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        Self-Rating: {selectedMember.checkin.self_rating} / 5
                      </span>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Goals &amp; Progress
                      </h4>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800">
                        {selectedMember.checkin.goals_progress}
                      </p>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Key Achievements
                      </h4>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800">
                        {selectedMember.checkin.achievements}
                      </p>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Blockers &amp; Concerns
                      </h4>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800">
                        {selectedMember.checkin.blockers || 'None reported.'}
                      </p>
                    </div>
                  </div>
                </>
              )}

              {/* Prior Month Context */}
              {selectedMember.previousCheckin && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Prior Month ({formatMonthLabel(selectedMember.previousCheckin.month)})
                    </span>
                    <span className="text-xs font-medium text-slate-600">
                      Rating: {selectedMember.previousCheckin.self_rating}/5
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-700">
                    <strong className="font-semibold">Previous blockers:</strong>{' '}
                    {selectedMember.previousCheckin.blockers || 'None'}
                  </p>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
