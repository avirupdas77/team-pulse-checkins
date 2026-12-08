import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { analyzeCheckinWithAI, isAiConfigured } from '@/lib/ai';
import type { AiSummary, Checkin, Employee } from '@/types/database';

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as { checkinId?: unknown } | null;
    const checkinId = typeof body?.checkinId === 'string' ? body.checkinId.trim() : '';

    if (!checkinId) {
      return NextResponse.json({ error: 'Missing required field: checkinId' }, { status: 400 });
    }

    // Fetch via RLS-scoped client: only the owner or their manager can access this check-in
    const { data: checkin, error: checkinError } = await supabase
      .from('checkins')
      .select('id, employee_id, month, goals_progress, achievements, blockers, self_rating, created_at')
      .eq('id', checkinId)
      .single<Checkin>();

    if (checkinError || !checkin) {
      return NextResponse.json(
        { error: 'Check-in not found or access denied.' },
        { status: 404 }
      );
    }

    if (!isAiConfigured()) {
      return NextResponse.json(
        {
          error:
            'AI API key is not configured on the server. Set OPENAI_API_KEY or GEMINI_API_KEY in .env.local.',
        },
        { status: 503 }
      );
    }

    const { data: employee } = await supabase
      .from('employees')
      .select('id, name, email, role, manager_id')
      .eq('id', checkin.employee_id)
      .single<Employee>();

    const { data: priorCheckins } = await supabase
      .from('checkins')
      .select('id, employee_id, month, goals_progress, achievements, blockers, self_rating, created_at')
      .eq('employee_id', checkin.employee_id)
      .lt('month', checkin.month)
      .order('month', { ascending: false })
      .limit(2)
      .returns<Checkin[]>();

    const analysis = await analyzeCheckinWithAI(
      employee?.name ?? 'Team Member',
      checkin,
      priorCheckins ?? []
    );

    // Store AI summary server-side using service_role (ai_summaries is read-only to clients)
    const admin = createAdminClient();
    const { data: savedSummary, error: upsertError } = await admin
      .from('ai_summaries')
      .upsert(
        {
          checkin_id: checkin.id,
          summary: analysis.summary,
          sentiment: analysis.sentiment,
          flags: analysis.flags,
          action_items: analysis.action_items,
        },
        { onConflict: 'checkin_id' }
      )
      .select('id, checkin_id, summary, sentiment, flags, action_items, created_at')
      .single<AiSummary>();

    if (upsertError) {
      return NextResponse.json(
        { error: `Failed to store AI summary: ${upsertError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ summary: savedSummary }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
