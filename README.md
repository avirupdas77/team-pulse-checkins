# PulseCheck — Monthly Check-Ins & AI Team Pulse

A full-stack Next.js (App Router) + Supabase + AI API application for monthly employee check-ins, manager/HR pulse monitoring, and automated risk/sentiment analysis protected by Postgres Row Level Security (RLS).

## Architecture Overview

- **Auth & Roles**: Supabase Auth (`email` + `password`) mapped 1:1 to `public.employees` (`employee` and `manager` roles).
- **Database Schema** (`supabase/migrations/001_schema_and_rls.sql`):
  - `employees (id, name, email, role, manager_id)`
  - `checkins (id, employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)`
  - `ai_summaries (id, checkin_id, summary, sentiment, flags, action_items, created_at)`
- **Row Level Security**:
  - Employees can only `SELECT` their own profile/check-ins/AI summaries and `INSERT`/`UPDATE` their own check-ins.
  - Managers can `SELECT` employees, check-ins, and AI summaries for their reporting hierarchy via `public.is_manager_of(uuid)` (`SECURITY DEFINER`, recursion-safe).
  - `ai_summaries` writes occur exclusively server-side using `SUPABASE_SERVICE_ROLE_KEY`.
- **Server-Side AI Analysis** (`src/app/api/analyze-checkin/route.ts` + `src/lib/ai.ts`):
  - Verifies the user session and fetches the check-in through the RLS-scoped Supabase client (plus up to 2 prior months to detect `repeated_blocker`).
  - Sends a structured JSON prompt to OpenAI (`OPENAI_API_KEY`) or Gemini (`GEMINI_API_KEY`) and stores `summary`, `sentiment`, `flags`, and `action_items`.
- **Seed Data** (`supabase/seed.sql`):
  - 20 realistic employees (`1` VP/Director, `2` Team Managers, `17` ICs) with `auth.users` accounts, `2026-11` history, and `2026-12` check-ins (15 submitted, 5 pending) + AI summaries.

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and fill in your Supabase & AI credentials:
   ```bash
   cp .env.example .env.local
   ```
   > Keep `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, and `GEMINI_API_KEY` server-only (never prefix them with `NEXT_PUBLIC_`).

3. **Apply schema & seed 20 sample employees in Supabase**:
   Run the two SQL files in order via the Supabase SQL Editor (or `supabase db reset` if using Supabase CLI):
   1. `supabase/migrations/001_schema_and_rls.sql`
   2. `supabase/seed.sql`

4. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Demo Accounts (Password: `DemoPass123!`)

| Account | Email | Role | RLS Scope |
| --- | --- | --- | --- |
| Maya Lin | `maya.lin@acme.dev` | `manager` (VP Eng) | Sees all 20 employees |
| Marcus Vance | `marcus.vance@acme.dev` | `manager` (Platform Lead) | Sees his 8 direct reports |
| Priya Nair | `priya.nair@acme.dev` | `manager` (Product Lead) | Sees her 9 direct reports |
| Alex Rivera | `alex.rivera@acme.dev` | `employee` | Sees only own check-ins (`repeated_blocker` example) |
| Liam O'Connor | `liam.oconnor@acme.dev` | `employee` | Sees only own check-ins (`burnout_risk` example) |
