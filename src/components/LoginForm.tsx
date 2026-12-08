'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { KeyRound, Loader2, ShieldCheck, UserCheck } from 'lucide-react';

interface DemoAccount {
  label: string;
  role: 'Manager' | 'Employee';
  email: string;
  note: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Maya Lin',
    role: 'Manager',
    email: 'maya.lin@acme.dev',
    note: 'VP Engineering — sees all 20 employees via RLS',
  },
  {
    label: 'Marcus Vance',
    role: 'Manager',
    email: 'marcus.vance@acme.dev',
    note: 'Platform Lead — sees only his 8 direct reports',
  },
  {
    label: 'Alex Rivera',
    role: 'Employee',
    email: 'alex.rivera@acme.dev',
    note: 'IC (Repeated Blocker) — sees only own check-ins',
  },
  {
    label: "Liam O'Connor",
    role: 'Employee',
    email: 'liam.oconnor@acme.dev',
    note: 'IC (Burnout Risk) — sees only own check-ins',
  },
];

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setEmail(demoEmail);
    setPassword('DemoPass123!');
    setError(null);
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Sign in to PulseCheck</h1>
            <p className="text-sm text-slate-500">Monthly team check-ins & AI summaries</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              Work email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@acme.dev"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                Sign in
              </>
            )}
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Seeded Demo Accounts
          </span>
          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
            DemoPass123!
          </span>
        </div>
        <div className="space-y-2">
          {DEMO_ACCOUNTS.map((acct) => (
            <button
              key={acct.email}
              type="button"
              onClick={() => fillDemo(acct.email)}
              className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                  <span className="text-sm font-medium text-slate-900">{acct.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      acct.role === 'Manager'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {acct.role}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">{acct.note}</p>
              </div>
              <span className="shrink-0 text-xs font-medium text-indigo-600">Fill</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
