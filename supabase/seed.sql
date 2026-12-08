-- =============================================================================
-- Seed Data: 20 Realistic Employees (3 Managers + 17 ICs), Check-ins & AI Summaries
-- Demo Password for ALL accounts: DemoPass123!
-- =============================================================================

DO $$
DECLARE
  pw_hash text := crypt('DemoPass123!', gen_salt('bf'));

  -- Fixed deterministic UUIDs for 20 employees
  -- Top-level Manager / Director (sees all 20 employees via RLS)
  u01 uuid := '11111111-1111-4111-8111-111111111101'; -- Maya Lin (VP of Engineering - manager)

  -- Team Managers (report to Maya; each sees their own team)
  u02 uuid := '11111111-1111-4111-8111-111111111102'; -- Marcus Vance (Platform Manager)
  u03 uuid := '11111111-1111-4111-8111-111111111103'; -- Priya Nair (Product Eng Manager)

  -- Team A: Platform & Infrastructure (reports to Marcus u02)
  u04 uuid := '11111111-1111-4111-8111-111111111104'; -- Alex Rivera
  u05 uuid := '11111111-1111-4111-8111-111111111105'; -- Sofia Chen
  u06 uuid := '11111111-1111-4111-8111-111111111106'; -- Liam O'Connor
  u07 uuid := '11111111-1111-4111-8111-111111111107'; -- Aisha Patel
  u08 uuid := '11111111-1111-4111-8111-111111111108'; -- Noah Kim
  u09 uuid := '11111111-1111-4111-8111-111111111109'; -- Elena Rostova
  u10 uuid := '11111111-1111-4111-8111-111111111110'; -- Mateo Silva
  u11 uuid := '11111111-1111-4111-8111-111111111111'; -- Hannah Brooks

  -- Team B: Product & Design (reports to Priya u03)
  u12 uuid := '11111111-1111-4111-8111-111111111112'; -- David Okafor
  u13 uuid := '11111111-1111-4111-8111-111111111113'; -- Chloe Laurent
  u14 uuid := '11111111-1111-4111-8111-111111111114'; -- Ethan Wright
  u15 uuid := '11111111-1111-4111-8111-111111111115'; -- Yuki Tanaka
  u16 uuid := '11111111-1111-4111-8111-111111111116'; -- Omar Hassan
  u17 uuid := '11111111-1111-4111-8111-111111111117'; -- Grace Park
  u18 uuid := '11111111-1111-4111-8111-111111111118'; -- Lucas Weber
  u19 uuid := '11111111-1111-4111-8111-111111111119'; -- Zara Al-Mansoor
  u20 uuid := '11111111-1111-4111-8111-111111111120'; -- Ryan Gallagher

  -- Helper check-in IDs for AI summary mapping
  c_id uuid;
BEGIN
  -- Insert auth.users + auth.identities + public.employees for all 20 people
  CREATE TEMP TABLE tmp_seed_people (
    id uuid,
    name text,
    email text,
    role text,
    manager_id uuid
  ) ON COMMIT DROP;

  INSERT INTO tmp_seed_people (id, name, email, role, manager_id) VALUES
    (u01, 'Maya Lin',        'maya.lin@acme.dev',        'manager',  NULL),
    (u02, 'Marcus Vance',    'marcus.vance@acme.dev',    'manager',  u01),
    (u03, 'Priya Nair',      'priya.nair@acme.dev',      'manager',  u01),
    (u04, 'Alex Rivera',     'alex.rivera@acme.dev',     'employee', u02),
    (u05, 'Sofia Chen',      'sofia.chen@acme.dev',      'employee', u02),
    (u06, 'Liam O''Connor',  'liam.oconnor@acme.dev',    'employee', u02),
    (u07, 'Aisha Patel',     'aisha.patel@acme.dev',     'employee', u02),
    (u08, 'Noah Kim',        'noah.kim@acme.dev',        'employee', u02),
    (u09, 'Elena Rostova',   'elena.rostova@acme.dev',   'employee', u02),
    (u10, 'Mateo Silva',     'mateo.silva@acme.dev',     'employee', u02),
    (u11, 'Hannah Brooks',   'hannah.brooks@acme.dev',   'employee', u02),
    (u12, 'David Okafor',    'david.okafor@acme.dev',    'employee', u03),
    (u13, 'Chloe Laurent',   'chloe.laurent@acme.dev',   'employee', u03),
    (u14, 'Ethan Wright',    'ethan.wright@acme.dev',    'employee', u03),
    (u15, 'Yuki Tanaka',     'yuki.tanaka@acme.dev',     'employee', u03),
    (u16, 'Omar Hassan',     'omar.hassan@acme.dev',     'employee', u03),
    (u17, 'Grace Park',      'grace.park@acme.dev',      'employee', u03),
    (u18, 'Lucas Weber',     'lucas.weber@acme.dev',     'employee', u03),
    (u19, 'Zara Al-Mansoor', 'zara.almansoor@acme.dev',  'employee', u03),
    (u20, 'Ryan Gallagher',  'ryan.gallagher@acme.dev',  'employee', u03);

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  SELECT
    '00000000-0000-0000-0000-000000000000',
    p.id,
    'authenticated',
    'authenticated',
    p.email,
    pw_hash,
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('name', p.name),
    now(),
    now(),
    '', '', '', ''
  FROM tmp_seed_people p
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id,
    last_sign_in_at, created_at, updated_at
  )
  SELECT
    gen_random_uuid(),
    p.id,
    jsonb_build_object('sub', p.id::text, 'email', p.email, 'email_verified', true, 'phone_verified', false),
    'email',
    p.id::text,
    now(),
    now(),
    now()
  FROM tmp_seed_people p
  WHERE NOT EXISTS (
    SELECT 1 FROM auth.identities i WHERE i.user_id = p.id AND i.provider = 'email'
  );

  INSERT INTO public.employees (id, name, email, role, manager_id)
  SELECT id, name, email, role, manager_id
  FROM tmp_seed_people
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    email = EXCLUDED.email,
    role = EXCLUDED.role,
    manager_id = EXCLUDED.manager_id;

  -- ===========================================================================
  -- Past Month Check-ins (2026-11) for continuity & repeated-blocker context
  -- ===========================================================================
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES
    (u04, '2026-11',
     'Migrated 70% of core billing webhooks to the new queue worker.',
     'Cut webhook retry failures by 45% in staging.',
     'Still waiting on SecOps IAM role approval for production SQS dead-letter queues.',
     4, '2026-11-28T16:10:00Z'),
    (u06, '2026-11',
     'Rebuilding CI runner caching and parallel test sharding.',
     'Reduced PR build times from 18 mins to 11 mins.',
     'On-call pager load has been heavy (4 incidents this week); little time for deep work.',
     3, '2026-11-29T19:45:00Z'),
    (u12, '2026-11',
     'Shipped v1 of the new onboarding checklist and telemetry events.',
     'Activation rate improved by 6.2% in A/B cohort.',
     'Design specs for enterprise SSO settings changed twice mid-sprint.',
     4, '2026-11-27T14:20:00Z')
  ON CONFLICT (employee_id, month) DO NOTHING;

  -- ===========================================================================
  -- Current Month Check-ins (2026-12): 15 submitted, 5 pending (for realistic dashboard)
  -- Pending: u08 (Noah), u11 (Hannah), u15 (Yuki), u18 (Lucas), u20 (Ryan)
  -- ===========================================================================

  -- Maya Lin (u01)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u01, '2026-12',
    'Finalized Q1 headcount plan and aligned Platform & Product OKRs ahead of board review.',
    'Signed off on multi-region failover drill with zero customer downtime.',
    'Need faster turnaround on security vendor procurement before Q1 kickoff.',
    4, '2026-12-06T10:15:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Maya completed Q1 headcount planning and led a zero-downtime failover drill. Procurement speed for security vendors remains the main operational friction.',
    'positive',
    ARRAY[]::text[],
    '["Escalate security vendor procurement review with Finance/Legal", "Share Q1 OKR alignment deck before next week"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Marcus Vance (u02)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u02, '2026-12',
    'Platform reliability is at 99.97% MTD. Database read-replica rollout is 85% complete.',
    'Onboarded two new backend engineers and stabilized deployment rollbacks.',
    'Covering for unstaffed SRE rotation is pulling time away from architectural reviews.',
    4, '2026-12-06T11:30:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Marcus kept platform uptime at 99.97% and progressed the replica rollout, though SRE rotation coverage is stretching his bandwidth.',
    'neutral',
    ARRAY['scope_creep']::text[],
    '["Review SRE on-call rotation staffing with Maya", "Defer non-critical architecture RFCs until January"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Priya Nair (u03)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u03, '2026-12',
    'Product engineering velocity hit all sprint commitments for the enterprise reporting release.',
    'Delivered executive CSV/PDF exports 3 days ahead of schedule.',
    'Cross-team API contract changes from Platform sometimes arrive without notice.',
    5, '2026-12-06T15:05:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Priya''s team delivered enterprise reporting ahead of schedule with strong morale. Minor cross-team API coordination friction with Platform.',
    'positive',
    ARRAY[]::text[],
    '["Set up weekly API contract sync between Priya and Marcus"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Alex Rivera (u04) - Repeated Blocker!
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u04, '2026-12',
    'Billing queue worker is code-complete in staging, waiting on final prod cutover.',
    'Wrote full integration test suite and automated load tests up to 5k msg/sec.',
    'Still blocked on SecOps IAM role approval for production SQS dead-letter queues — this has been pending since November.',
    3, '2026-12-07T09:40:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Alex completed staging work and load testing for the billing worker, but production launch remains stalled for a second consecutive month awaiting SecOps IAM approval.',
    'concerned',
    ARRAY['repeated_blocker']::text[],
    '["Escalate SecOps IAM ticket directly to Security Lead today", "Pair with Alex to identify a temporary scoped role workaround"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Sofia Chen (u05)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u05, '2026-12',
    'Completed Postgres query optimization across top 10 slowest dashboard endpoints.',
    'Cut p95 API latency from 640ms down to 145ms.',
    'None right now — ready to pick up the caching layer RFC.',
    5, '2026-12-05T17:20:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Sofia achieved a 77% reduction in p95 latency across core endpoints with zero blockers and high energy.',
    'positive',
    ARRAY['recognition_needed']::text[],
    '["Recognize Sofia''s latency win at the engineering all-hands", "Assign caching layer RFC lead"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Liam O'Connor (u06) - Burnout Risk + Low Rating!
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u06, '2026-12',
    'Barely touched Q4 observability roadmap due to nonstop reactive support and late-night pages.',
    'Patched 3 memory-leak incidents in the ingestion service over the weekend.',
    'Exhausted after back-to-back on-call escalations and weekend work. Feeling burned out and falling behind on planned goals.',
    2, '2026-12-07T21:10:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Liam reports acute exhaustion from repeated on-call escalations and weekend incident work, causing planned observability work to stall and a low 2/5 self-rating.',
    'at_risk',
    ARRAY['burnout_risk', 'low_rating', 'repeated_blocker']::text[],
    '["Schedule an immediate 1:1 check-in with Liam within 24 hours", "Rotate Liam off primary on-call and encourage comp time off", "Audit ingestion service memory leaks for permanent fix"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Aisha Patel (u07)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u07, '2026-12',
    'Rolled out automated schema drift checks to all microservices.',
    'Prevented 2 breaking migrations before reaching production.',
    'Minor friction getting legacy Python service pipelines onto the shared runner.',
    4, '2026-12-06T13:50:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Aisha shipped schema drift checks across microservices and caught two breaking migrations early; only minor legacy CI migration friction remains.',
    'positive',
    ARRAY[]::text[],
    '["Provide pairing support for migrating the remaining legacy Python pipeline"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Elena Rostova (u09)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u09, '2026-12',
    'Completed OAuth token rotation service and updated SOC2 audit evidence.',
    'Passed external security penetration test with zero high-severity findings.',
    'Waiting on product copy review for the new security settings banner.',
    5, '2026-12-06T18:00:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Elena delivered token rotation and cleared the external pen test with zero high-severity findings.',
    'positive',
    ARRAY['recognition_needed']::text[],
    '["Nudge Product Marketing for copy sign-off on security banner"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Mateo Silva (u10)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u10, '2026-12',
    'Built staging data anonymizer; running benchmark checks now.',
    'Reduced staging seed refresh time from 40 mins to 6 mins.',
    'Unclear which team owns PII scrubbing rules for analytics exports.',
    3, '2026-12-07T12:15:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Mateo drastically sped up staging refreshes but needs ownership clarity on PII scrubbing rules for analytics exports.',
    'neutral',
    ARRAY['unclear_ownership']::text[],
    '["Clarify PII governance ownership between Data and Platform teams"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- David Okafor (u12) - Repeated Blocker / Scope Creep
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u12, '2026-12',
    'Enterprise SSO UI is 90% implemented, though edge-case SAML flows keep expanding.',
    'Completed SCIM directory sync preview with two pilot customers.',
    'Requirements for enterprise SSO keep shifting mid-sprint, same issue as last month.',
    3, '2026-12-07T15:30:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'David shipped SCIM pilot syncs, but recurring mid-sprint scope changes on enterprise SSO are creating rework for a second straight month.',
    'concerned',
    ARRAY['repeated_blocker', 'scope_creep']::text[],
    '["Freeze enterprise SSO v1 scope with Product Management", "Defer edge-case SAML additions to a follow-up milestone"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Chloe Laurent (u13)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u13, '2026-12',
    'Shipped accessible keyboard navigation across the entire workspace table component.',
    'Achieved 100% WCAG AA audit pass on core customer views.',
    'No blockers; collaborating smoothly with backend on pagination cursors.',
    5, '2026-12-05T16:40:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Chloe achieved full WCAG AA compliance on core customer views with smooth cross-functional collaboration and zero blockers.',
    'positive',
    ARRAY[]::text[],
    '["Share accessibility test checklist as a team template"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Ethan Wright (u14) - Low Rating / Burnout Watch
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u14, '2026-12',
    'Progress on mobile responsive views slipped due to constant urgent bug fixes in billing UI.',
    'Resolved 14 high-priority customer-reported UI regressions.',
    'Context switching across 3 concurrent projects is leaving me stretched thin and unsure what to prioritize.',
    2, '2026-12-08T08:50:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Ethan cleared 14 urgent regressions but is stretched across three competing projects, resulting in slipped roadmap goals and a 2/5 self-rating.',
    'at_risk',
    ARRAY['burnout_risk', 'low_rating', 'scope_creep']::text[],
    '["Re-prioritize Ethan''s active projects down to 1 primary focus", "Hold prioritization sync with Priya and Product this week"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Omar Hassan (u16)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u16, '2026-12',
    'Implemented real-time notification badges and WebSocket reconnect backoff.',
    'Dropped duplicate notification alerts by 92% in telemetry.',
    'Need QA environment seed script updated with multi-org test tenants.',
    4, '2026-12-06T20:10:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Omar improved WebSocket reliability and cut duplicate alerts by 92%; only needs updated multi-org QA seed data.',
    'positive',
    ARRAY[]::text[],
    '["Coordinate with Mateo to add multi-org tenants to the QA seed script"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Grace Park (u17)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u17, '2026-12',
    'Completed design system token migration and dark-mode contrast audit.',
    'Cut CSS bundle size by 28% across the web app.',
    'Waiting on design sign-off for empty-state illustrations.',
    4, '2026-12-07T11:05:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Grace completed the design token migration and shrank the CSS bundle by 28%, awaiting final illustration sign-off.',
    'positive',
    ARRAY[]::text[],
    '["Follow up with Design Lead on empty-state illustration approval"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

  -- Zara Al-Mansoor (u19)
  INSERT INTO public.checkins (employee_id, month, goals_progress, achievements, blockers, self_rating, created_at)
  VALUES (
    u19, '2026-12',
    'Built customer usage analytics export API and rate-limiting middleware.',
    'Zero timeouts in 48-hour soak test with realistic export payloads.',
    'Would appreciate mentoring feedback on GraphQL vs REST tradeoffs for Q1 endpoints.',
    4, '2026-12-07T14:45:00Z'
  )
  ON CONFLICT (employee_id, month) DO UPDATE SET goals_progress = EXCLUDED.goals_progress
  RETURNING id INTO c_id;
  INSERT INTO public.ai_summaries (checkin_id, summary, sentiment, flags, action_items)
  VALUES (
    c_id,
    'Zara shipped a resilient analytics export API and is proactively seeking architectural mentorship ahead of Q1 API design.',
    'positive',
    ARRAY[]::text[],
    '["Pair Zara with a Staff Engineer for Q1 GraphQL/REST design review"]'::jsonb
  ) ON CONFLICT (checkin_id) DO NOTHING;

END $$;
