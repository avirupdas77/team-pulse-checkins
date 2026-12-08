import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentMonthKey } from '@/lib/badges';
import { Navbar } from '@/components/Navbar';
import { EmployeeCheckinView } from '@/components/EmployeeCheckinView';
import { ManagerDashboard } from '@/components/ManagerDashboard';
import type {
  AiSummary,
  Checkin,
  CheckinWithSummary,
  Employee,
  TeamMemberPulse,
} from '@/types/database';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<{ view?: string; month?: string }>;
}

function unwrapSummary(raw: CheckinWithSummary['ai_summaries']): AiSummary | null {
  if (!raw) return null;
  return Array.isArray(raw) ? (raw[0] ?? null) : raw;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: currentEmployee, error: empError } = await supabase
    .from('employees')
    .select('id, name, email, role, manager_id')
    .eq('id', user.id)
    .single<Employee>();

  if (empError || !currentEmployee) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-4 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">Employee profile not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            Signed in as <span className="font-mono text-slate-800">{user.email}</span>, but no
            matching row exists in <code className="font-mono">public.employees</code>. Run{' '}
            <code className="font-mono">supabase/seed.sql</code> or insert your user record.
          </p>
        </div>
      </main>
    );
  }

  const showTeamDashboard = currentEmployee.role === 'manager' && params.view !== 'checkin';

  if (showTeamDashboard) {
    const [{ data: teamEmployees }, { data: teamCheckins }] = await Promise.all([
      supabase
        .from('employees')
        .select('id, name, email, role, manager_id')
        .order('name', { ascending: true })
        .returns<Employee[]>(),
      supabase
        .from('checkins')
        .select(
          `
            id, employee_id, month, goals_progress, achievements, blockers, self_rating, created_at,
            ai_summaries ( id, checkin_id, summary, sentiment, flags, action_items, created_at )
          `
        )
        .order('month', { ascending: false })
        .returns<CheckinWithSummary[]>(),
    ]);

    const employees = teamEmployees ?? [];
    const checkins = teamCheckins ?? [];

    const monthSet = new Set<string>([getCurrentMonthKey()]);
    for (const c of checkins) {
      monthSet.add(c.month);
    }
    const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

    const latestMonthWithData = checkins[0]?.month ?? getCurrentMonthKey();
    const selectedMonth =
      params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)
        ? params.month
        : latestMonthWithData;

    const checkinsByEmployee = new Map<string, CheckinWithSummary[]>();
    for (const c of checkins) {
      const list = checkinsByEmployee.get(c.employee_id) ?? [];
      list.push(c);
      checkinsByEmployee.set(c.employee_id, list);
    }

    const teamPulse: TeamMemberPulse[] = employees.map((emp) => {
      const empCheckins = checkinsByEmployee.get(emp.id) ?? [];
      const current = empCheckins.find((c) => c.month === selectedMonth) ?? null;
      const previous = empCheckins.find((c) => c.month < selectedMonth) ?? null;

      return {
        employee: emp,
        checkin: current
          ? ({
              id: current.id,
              employee_id: current.employee_id,
              month: current.month,
              goals_progress: current.goals_progress,
              achievements: current.achievements,
              blockers: current.blockers,
              self_rating: current.self_rating,
              created_at: current.created_at,
            } satisfies Checkin)
          : null,
        aiSummary: current ? unwrapSummary(current.ai_summaries) : null,
        previousCheckin: previous
          ? ({
              id: previous.id,
              employee_id: previous.employee_id,
              month: previous.month,
              goals_progress: previous.goals_progress,
              achievements: previous.achievements,
              blockers: previous.blockers,
              self_rating: previous.self_rating,
              created_at: previous.created_at,
            } satisfies Checkin)
          : null,
      };
    });

    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar employee={currentEmployee} activeTab="team" />
        <ManagerDashboard
          manager={currentEmployee}
          selectedMonth={selectedMonth}
          availableMonths={availableMonths}
          teamPulse={teamPulse}
        />
      </div>
    );
  }

  // Employee View (also available to managers via ?view=checkin)
  const { data: ownCheckins } = await supabase
    .from('checkins')
    .select(
      `
        id, employee_id, month, goals_progress, achievements, blockers, self_rating, created_at,
        ai_summaries ( id, checkin_id, summary, sentiment, flags, action_items, created_at )
      `
    )
    .eq('employee_id', currentEmployee.id)
    .order('month', { ascending: false })
    .returns<CheckinWithSummary[]>();

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar employee={currentEmployee} activeTab="checkin" />
      <EmployeeCheckinView
        employee={currentEmployee}
        initialCheckins={ownCheckins ?? []}
      />
    </div>
  );
}
