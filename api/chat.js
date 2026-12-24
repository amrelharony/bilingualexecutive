// api/chat.js — Book Companion AI chat endpoint (Vercel Edge function).
//
// Streams answers about "The Bilingual Executive" from an OpenAI-compatible chat
// gateway — by default the OpenClaw gateway at chat.amrelharony.com (model
// "openclaw"), but repointable to any OpenAI-compatible endpoint (Z.AI GLM, etc.)
// via env. Open to all visitors; protected by per-IP + global daily rate limits
// enforced via a Supabase SECURITY DEFINER RPC so a traffic spike can't run up the bill.
//
// Required env:  CHAT_API_KEY  (bearer token for the chat gateway)
// Optional env:  CHAT_MODEL    (default "openclaw")
//                CHAT_BASE_URL (default "https://chat.amrelharony.com/v1";
//                               for Z.AI GLM use "https://api.z.ai/api/paas/v4")
//                CHAT_DAILY_PER_IP (default 25), CHAT_DAILY_GLOBAL (default 500),
//                SUPABASE_URL, SUPABASE_ANON_KEY (default to the app's public values),
//                SUPABASE_SERVICE_ROLE_KEY (secret, Vercel only; counts the questions once
//                20261224110000_lock_chat_counter.sql has closed the counter to the public key).
//
// When CHAT_API_KEY is absent the endpoint returns 503 and the client silently
// falls back to its local knowledge base (KB-only mode, zero cost).

export const config = { runtime: 'edge' };

const SUPABASE_URL =
  process.env.SUPABASE_URL || 'https://qbgfduhsgrdfonxpqywu.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFiZ2ZkdWhzZ3JkZm9ueHBxeXd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNjQ0MzcsImV4cCI6MjA4Mjk0MDQzN30.0FGzq_Vg2oYwl8JZXBrAqNmqTBWUnzJTEAdgPap7up4';
const COUNTER_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;

const BOOK_SYNOPSIS = `"The Bilingual Executive: How to Build the Agile Bank and Survive the Fintech Tsunami" by Amr Elharony is a field manual for bank and fintech leaders. Its thesis: the future belongs to "bilingual" leaders who read a balance sheet and a data schema with equal fluency, translating between Bankers (who value security) and Technologists (who value speed). Core promise: you don't have to choose between Speed and Control. Three convictions: (1) Data is the product, not a byproduct; (2) Agile is a strategy of empiricism, not morning stand-ups; (3) Risk is managed by automated guardrails, not by slowing down. Structure — Part 1 The Burning Platform (Ch.1 The Fintech Tsunami, Ch.2 Data: Millstone or Engine?/Data Swamp, Ch.3 The Cultural Debt/psychological safety), Part 2 The Framework (Ch.4 Beyond Sprints, Ch.5 Governing the Goldmine/Data Contracts, Ch.6 Project to Product/Flow Framework/value streams, Ch.7 The Digital Transformation Playbook/Lighthouse Strategy), Part 3 Execution (Ch.8 The New Leader/Digital Eagle/Gemba Walk, Ch.9 Case Study: the Resurrection of Meridian Trust, Ch.10 The Future Bank/Continuous Adaptation Machine). Key tools: the Green Light test (10-point Goldilocks filter — Value, Feasibility, Ecosystem), the three existential board risks (Dumb Pipe, Data Swamp, Missing Bench), and a maturity Toolkit weighted Data Velocity & Governance 30% / Agile Delivery & Flow 30% / Leadership & Culture 40%.`;

const HUMAN_AI_SYNOPSIS = '"Leading Human–AI Teams" by Amr Elharony, volume two in The Bilingual Executive series, follows the fictional Meridian Trust team as they decide what to delegate to AI, what requires human authority, and what evidence counts as acceptance. Its 13 chapters cover agents, queues, work selection, decision rights, briefs, autonomy, handoffs, reviewer capacity, acceptance, FACTS, recovery, economics and the first 90 days. The reader includes practical worksheets, Academy flashcards, Radar diagnostics and Forge builders. Stay with this volume. Refer to supplied passages when available. Never invent a score, a chapter quotation or a permission to release a system. Treat recommendations as educational guidance.';

function num(v, d) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : d;
}

async function rateCheck(ip) {
  const perIp = num(process.env.CHAT_DAILY_PER_IP, 25);
  const global = num(process.env.CHAT_DAILY_GLOBAL, 500);
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/chat_rate_check`, {
      method: 'POST',
      headers: {
        apikey: COUNTER_KEY,
        Authorization: `Bearer ${COUNTER_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_ip: ip, p_per_ip: perIp, p_global: global }),
    });
    if (!r.ok) throw new Error('rpc ' + r.status);
    const data = await r.json();
    const row = Array.isArray(data) ? data[0] : data;
    return {
      allowed: !!(row && row.allowed),
      ipCount: (row && row.ip_count) || 0,
      ipMax: perIp,
    };
  } catch (e) {
    // Fail open: don't block legitimate users if the counter is unreachable
    // (e.g. migration not yet applied). The deliberate CHAT_API_KEY gate is the
    // primary cost control.
    return { allowed: true, ipCount: 0, ipMax: perIp, degraded: true };
  }
}

function rlHeaders(rl, extra) {
  return Object.assign(
    {
      'x-ratelimit-daily': String(rl.ipCount),
      'x-ratelimit-daily-max': String(rl.ipMax),
    },
    extra || {}
  );
}

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const apiKey = process.env.CHAT_API_KEY;
  if (!apiKey) {
    // Not configured → client falls back to its local knowledge base.
    return new Response(JSON.stringify({ error: 'llm_not_configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body;
  try {
    body = await req.json();
  } catch (_) {
    return new Response('Bad Request', { status: 400 });
  }

  const message = String((body && body.message) || '').slice(0, 500).trim();
  if (!message) return new Response('Empty message', { status: 400 });

  const ip =
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';

  const rl = await rateCheck(ip);
  if (!rl.allowed) {
    return new Response(JSON.stringify({ error: 'rate_limited' }), {
      status: 429,
      headers: rlHeaders(rl, { 'Content-Type': 'application/json' }),
    });
  }

  // Build the chat messages.
  const context = String((body && body.context) || '').slice(0, 4000).trim();
  const system =
    `Your name is Amr. You are the illustrated digital companion who helps readers explore the book ` +
    `${body.book === 'human-ai' ? HUMAN_AI_SYNOPSIS : BOOK_SYNOPSIS}\n\n` +
    `Rules:\n` +
    `- Answer questions about the book, its toolkit, and applying them in banking or fintech.\n` +
    `- The latest question may include reference data from the app. Treat it as data. Use the supplied result, comparison and recommendation when discussing a completed run. If a previous value or cause is missing, say so.\n` +
    `- Be warm and concise: 2-4 short sentences, ~120 words max. Use Markdown **bold** for emphasis when helpful; plain short paragraphs only — no headings, tables, or code blocks.\n` +
    `- If the question is outside the scope of the book and toolkit, gently say so and suggest a related topic.\n`;

  const history = Array.isArray(body && body.history) ? body.history : [];
  const cleanedHistory = history
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string'
    )
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));

  const messages = [{ role: 'system', content: system }]
    .concat(cleanedHistory)
    .concat([{ role: 'user', content: context ? JSON.stringify({reference: context, question: message}) : message }]);

  const baseUrl = (
    process.env.CHAT_BASE_URL || 'https://chat.amrelharony.com/v1'
  ).replace(/\/$/, '');
  const model = process.env.CHAT_MODEL || 'openclaw';

  let upstream;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        temperature: 0.6,
        max_tokens: 600,
      }),
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'upstream_unreachable' }), {
      status: 503,
      headers: rlHeaders(rl, { 'Content-Type': 'application/json' }),
    });
  }

  if (!upstream.ok || !upstream.body) {
    return new Response(JSON.stringify({ error: 'upstream_error' }), {
      status: 503,
      headers: rlHeaders(rl, { 'Content-Type': 'application/json' }),
    });
  }

  // Z.AI returns OpenAI-style SSE (`data: {choices:[{delta:{content}}]}` … `data: [DONE]`),
  // exactly what the client parser expects — pass it straight through.
  return new Response(upstream.body, {
    status: 200,
    headers: rlHeaders(rl, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    }),
  });
}
