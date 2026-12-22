/**
 * ai-assist — extensible AI layer for EV Care 360.
 *
 * POST /functions/v1/ai-assist   (signed-in user JWT required)
 * Body: { action: 'classify' | 'chat' | 'summarize' | 'duplicates', payload: {...} }
 *
 * Actions:
 *  - classify:   suggestion for category, priority, summary, language (en/ta/hi)
 *  - summarize:  concise complaint summary for technicians
 *  - chat:       customer support assistant (never diagnoses safety issues)
 *  - duplicates: compares a draft complaint against the customer's recent history
 *
 * Safety: AI output is advisory only. `human_review_required` is always true and
 * the database keeps ai_* columns separate from the authoritative fields.
 * The Google API key is stored as the GOOGLE_API_KEY Edge Function secret.
 */
import { preflight, json, errorResponse } from '../_shared/cors.ts';
import { userClient, serviceClient } from '../_shared/supabase.ts';

interface AiConfig {
  enabled: boolean;
  provider: string;
  model: string;
  human_review_required: boolean;
}

const SYSTEM_GUARDRAILS = `You are the EV Care 360 assistant for electric vehicle service complaints in India.
Rules:
- Never give a final technical diagnosis, never approve or reject warranty claims, and never tell a user a vehicle is safe to drive.
- If the user mentions smoke, fire, burning smell, severe overheating, brake failure, a vehicle shutting down while driving, or anyone in danger, set "escalate": true and tell them to use the Emergency Assistance flow and call 112 / the manufacturer helpline immediately.
- Keep answers short (max 80 words), practical and empathetic.
- Respond in the user's language: English, Tamil or Hindi.
- Always answer with a single JSON object.`;

function extractJson(text: string): Record<string, unknown> {
  const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    return { raw: cleaned };
  }
}

async function callGemini(model: string, apiKey: string, prompt: string, system: string): Promise<Record<string, unknown>> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 1024 },
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`AI provider error (${res.status}): ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '{}';
  return extractJson(text);
}

// Small in-memory rate limiter (per isolate). Production deployments should also
// enforce provider-side quotas and API gateway rate limits.
const hits = new Map<string, { count: number; resetAt: number }>();
function rateLimited(userId: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = hits.get(userId);
  if (!entry || entry.resetAt < now) {
    hits.set(userId, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  const ctx = await userClient(req);
  if (!ctx) return errorResponse('Authentication required', 401, 'unauthenticated');
  const userId = ctx.user.id;

  if (rateLimited(userId)) return errorResponse('Too many AI requests. Please try again in a minute.', 429, 'rate_limited');

  const apiKey = Deno.env.get('GOOGLE_API_KEY') ?? '';
  const admin = serviceClient();

  const { data: setting } = await admin.from('platform_settings').select('value').eq('key', 'ai').maybeSingle();
  const config = (setting?.value ?? { enabled: false, provider: 'google_gemini', model: 'gemini-2.0-flash', human_review_required: true }) as AiConfig;

  if (!config.enabled) {
    return json({ enabled: false, message: 'AI assist is disabled by the platform administrator. Complete the form manually.' });
  }
  if (!apiKey) return errorResponse('AI provider key is not configured', 503, 'ai_unavailable');

  try {
    const { action, payload } = await req.json();
    const model = config.model || 'gemini-2.0-flash';

    if (action === 'classify') {
      const { data: categories } = await admin
        .from('complaint_categories')
        .select('code, name, default_priority, is_safety_critical')
        .eq('is_active', true)
        .order('sort_order');
      const list = (categories ?? []).map((c: { code: string; name: string; default_priority: string; is_safety_critical: boolean }) =>
        `${c.code}: ${c.name} (default priority ${c.default_priority}${c.is_safety_critical ? ', safety-critical' : ''})`,
      );
      const prompt = `Classify this EV complaint for a service platform.
Title: ${payload?.title ?? ''}
Description: ${payload?.description ?? ''}

Available categories:
${list.join('\n')}

Return JSON with keys: category_code (one of the codes above), priority (low|medium|high|critical|emergency),
summary (max 35 words), language (en|ta|hi), confidence (0-1), safety_flags (array of strings), reasoning (max 25 words).
Choose "emergency" only for immediate danger such as smoke, fire, brake failure, or sudden shutdown while driving.`;
      const result = await callGemini(model, apiKey, prompt, SYSTEM_GUARDRAILS + '\nYou are classifying a complaint. Return JSON only.');
      return json({ enabled: true, action, result, human_review_required: true, model });
    }

    if (action === 'summarize') {
      const prompt = `Summarise this EV complaint for a service technician in max 45 words. Return JSON with keys: summary, key_points (array), suggested_checks (array of 3 checks).
Complaint: ${payload?.title ?? ''}
Details: ${payload?.description ?? ''}
Category: ${payload?.category ?? ''}
Vehicle: ${payload?.vehicle ?? ''}`;
      const result = await callGemini(model, apiKey, prompt, SYSTEM_GUARDRAILS + '\nYou are summarising for a technician. Return JSON only.');
      return json({ enabled: true, action, result, human_review_required: true, model });
    }

    if (action === 'chat') {
      const history = Array.isArray(payload?.messages) ? payload.messages.slice(-8) : [];
      const transcript = history
        .map((m: { role?: string; content?: string }) => `${m.role === 'assistant' ? 'Assistant' : 'Customer'}: ${String(m.content ?? '').slice(0, 800)}`)
        .join('\n');
      const prompt = `Customer's registered vehicles: ${payload?.vehicles ?? 'not provided'}
Complaint context: ${payload?.complaint ?? 'none'}
Language hint: ${payload?.language ?? 'auto'}

Conversation so far:
${transcript}

Respond to the customer's last message. Return JSON with keys: reply (string), escalate (boolean), suggested_actions (array of short strings).`;
      const result = await callGemini(model, apiKey, prompt, SYSTEM_GUARDRAILS);
      return json({ enabled: true, action, result, human_review_required: true, model });
    }

    if (action === 'duplicates') {
      const { data: recent } = await admin
        .from('complaints')
        .select('complaint_number, title, category_id, created_at, status')
        .eq('customer_id', userId)
        .order('created_at', { ascending: false })
        .limit(8);
      if (!recent || recent.length === 0) {
        return json({ enabled: true, action, result: { duplicate_of: null, confidence: 0, reason: 'No previous complaints' }, human_review_required: true, model });
      }
      const prompt = `New complaint: ${payload?.title ?? ''} — ${payload?.description ?? ''}
Previous complaints (JSON): ${JSON.stringify(recent)}
Is the new complaint describing the same issue as an existing open complaint? Return JSON with keys: duplicate_of (complaint_number or null), confidence (0-1), reason (max 30 words).`;
      const result = await callGemini(model, apiKey, prompt, SYSTEM_GUARDRAILS + '\nYou detect duplicate complaints. Return JSON only.');
      return json({ enabled: true, action, result, human_review_required: true, model });
    }

    return errorResponse('Unknown action', 400);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'AI request failed', 500);
  }
});
