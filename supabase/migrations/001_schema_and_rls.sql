-- =============================================================================
-- Monthly Check-In & Team Pulse Schema + Row Level Security (RLS)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Employees table (id links 1:1 with auth.users.id)
CREATE TABLE IF NOT EXISTS public.employees (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('employee', 'manager')),
  manager_id uuid REFERENCES public.employees(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_employees_manager_id ON public.employees(manager_id);

-- 2. Monthly check-ins table
CREATE TABLE IF NOT EXISTS public.checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  goals_progress text NOT NULL,
  achievements text NOT NULL,
  blockers text NOT NULL DEFAULT '',
  self_rating integer NOT NULL CHECK (self_rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, month)
);

CREATE INDEX IF NOT EXISTS idx_checkins_employee_month ON public.checkins(employee_id, month DESC);

-- 3. AI summaries table
CREATE TABLE IF NOT EXISTS public.ai_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checkin_id uuid NOT NULL UNIQUE REFERENCES public.checkins(id) ON DELETE CASCADE,
  summary text NOT NULL,
  sentiment text NOT NULL CHECK (sentiment IN ('positive', 'neutral', 'concerned', 'at_risk')),
  flags text[] NOT NULL DEFAULT '{}',
  action_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_summaries_checkin_id ON public.ai_summaries(checkin_id);

-- =============================================================================
-- Security Definer Helpers (prevent RLS recursion on self-referencing table)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_current_user_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.employees
    WHERE id = auth.uid()
      AND role = 'manager'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_manager_of(target_employee_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH RECURSIVE team_tree AS (
    SELECT id, manager_id
    FROM public.employees
    WHERE manager_id = auth.uid()
    UNION ALL
    SELECT e.id, e.manager_id
    FROM public.employees e
    INNER JOIN team_tree t ON e.manager_id = t.id
  )
  SELECT public.is_current_user_manager()
     AND EXISTS (
       SELECT 1 FROM team_tree WHERE id = target_employee_id
     );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_manager() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_manager() TO authenticated;

REVOKE ALL ON FUNCTION public.is_manager_of(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_manager_of(uuid) TO authenticated;

-- =============================================================================
-- Row Level Security Policies
-- =============================================================================

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_summaries ENABLE ROW LEVEL SECURITY;

-- Employees: users see themselves; managers see their reporting tree
DROP POLICY IF EXISTS "employees_select_own_or_team" ON public.employees;
CREATE POLICY "employees_select_own_or_team"
  ON public.employees
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id
    OR public.is_manager_of(id)
  );

-- Check-ins: employees see & submit their own; managers read their team's
DROP POLICY IF EXISTS "checkins_select_own_or_team" ON public.checkins;
CREATE POLICY "checkins_select_own_or_team"
  ON public.checkins
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = employee_id
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS "checkins_insert_own" ON public.checkins;
CREATE POLICY "checkins_insert_own"
  ON public.checkins
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = employee_id
  );

DROP POLICY IF EXISTS "checkins_update_own" ON public.checkins;
CREATE POLICY "checkins_update_own"
  ON public.checkins
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = employee_id)
  WITH CHECK (auth.uid() = employee_id);

-- AI Summaries: readable by the check-in owner and their managers.
-- Inserts/updates are performed exclusively server-side via service_role.
DROP POLICY IF EXISTS "ai_summaries_select_own_or_team" ON public.ai_summaries;
CREATE POLICY "ai_summaries_select_own_or_team"
  ON public.ai_summaries
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.checkins c
      WHERE c.id = ai_summaries.checkin_id
        AND (
          c.employee_id = auth.uid()
          OR public.is_manager_of(c.employee_id)
        )
    )
  );
