import type { Checkin, Sentiment } from '@/types/database';

export interface StructuredAiAnalysis {
  summary: string;
  sentiment: Sentiment;
  flags: string[];
  action_items: string[];
}

const VALID_SENTIMENTS: ReadonlySet<Sentiment> = new Set([
  'positive',
  'neutral',
  'concerned',
  'at_risk',
]);

function buildPrompt(
  employeeName: string,
  checkin: Checkin,
  previousCheckins: Checkin[]
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt = [
    'You are an engineering and HR operations assistant analyzing monthly employee check-ins.',
    'Respond ONLY with a single valid JSON object matching this exact schema:',
    '{',
    '  "summary": "2-3 concise sentences summarizing progress, wins, and risks",',
    '  "sentiment": "positive" | "neutral" | "concerned" | "at_risk",',
    '  "flags": ["zero or more snake_case flags from: burnout_risk, repeated_blocker, low_rating, scope_creep, unclear_ownership, recognition_needed"],',
    '  "action_items": ["1 to 4 concrete, actionable follow-ups for the manager"]',
    '}',
    'Guidelines:',
    '- Flag "burnout_risk" if the employee mentions exhaustion, overwork, weekend/late-night incidents, feeling stretched thin, or unsustainable pace.',
    '- Flag "repeated_blocker" if the current blocker matches or continues an unresolved blocker from prior check-ins.',
    '- Flag "low_rating" if self_rating is 1 or 2.',
    '- Flag "recognition_needed" for standout impact or major measurable wins.',
    '- Do not include markdown fences or extra commentary outside the JSON object.',
  ].join('\n');

  const historyText =
    previousCheckins.length > 0
      ? previousCheckins
          .map(
            (prev) =>
              `- Month ${prev.month} (rating ${prev.self_rating}/5): Blockers="${prev.blockers || 'None'}"; Progress="${prev.goals_progress}"`
          )
          .join('\n')
      : 'No prior check-ins recorded.';

  const userPrompt = [
    `Employee: ${employeeName}`,
    `Month: ${checkin.month}`,
    `Self Rating (1-5): ${checkin.self_rating}`,
    `Goals Progress:\n${checkin.goals_progress}`,
    `Key Achievements:\n${checkin.achievements}`,
    `Blockers & Concerns:\n${checkin.blockers || 'None reported'}`,
    '',
    `Recent Prior Check-ins (for repeated-blocker detection):\n${historyText}`,
  ].join('\n\n');

  return { systemPrompt, userPrompt };
}

function parseStructuredJson(rawText: string, selfRating: number): StructuredAiAnalysis {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as Record<string, unknown>;

  const rawSummary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
  if (!rawSummary) {
    throw new Error('AI response missing required "summary" field.');
  }

  const rawSentiment = typeof parsed.sentiment === 'string' ? parsed.sentiment.trim() : 'neutral';
  const sentiment: Sentiment = VALID_SENTIMENTS.has(rawSentiment as Sentiment)
    ? (rawSentiment as Sentiment)
    : 'neutral';

  const rawFlags = Array.isArray(parsed.flags)
    ? parsed.flags
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().toLowerCase().replace(/\s+/g, '_'))
    : [];

  if (selfRating <= 2 && !rawFlags.includes('low_rating')) {
    rawFlags.push('low_rating');
  }

  const actionItems = Array.isArray(parsed.action_items)
    ? parsed.action_items
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 5)
    : [];

  return {
    summary: rawSummary,
    sentiment,
    flags: Array.from(new Set(rawFlags)),
    action_items:
      actionItems.length > 0
        ? actionItems
        : ['Review check-in notes during the next scheduled 1:1.'],
  };
}

async function callOpenAI(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured.');
  }

  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errorBody}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('OpenAI API returned an empty completion.');
  }
  return content;
}

async function callGemini(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errorBody}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    throw new Error('Gemini API returned an empty response.');
  }
  return content;
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);
}

export async function analyzeCheckinWithAI(
  employeeName: string,
  checkin: Checkin,
  previousCheckins: Checkin[]
): Promise<StructuredAiAnalysis> {
  const { systemPrompt, userPrompt } = buildPrompt(employeeName, checkin, previousCheckins);

  const preferredProvider = (process.env.AI_PROVIDER || '').toLowerCase();
  const useGemini =
    preferredProvider === 'gemini' ||
    (!process.env.OPENAI_API_KEY && Boolean(process.env.GEMINI_API_KEY));

  const rawJson = useGemini
    ? await callGemini(systemPrompt, userPrompt)
    : await callOpenAI(systemPrompt, userPrompt);

  return parseStructuredJson(rawJson, checkin.self_rating);
}
