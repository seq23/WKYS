const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function reply(status, message) {
  return new Response(JSON.stringify({ ok: status >= 200 && status < 300, message }), { status, headers });
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin');
  if (origin !== new URL(request.url).origin) return reply(403, 'Invalid request origin.');
  if (!request.headers.get('content-type')?.includes('application/json')) return reply(415, 'Invalid request format.');

  let body;
  try {
    body = await request.json();
  } catch {
    return reply(400, 'Invalid JSON.');
  }

  const email = String(body?.email || '').trim().toLowerCase();
  const title = String(body?.title || '').trim().slice(0, 200);
  const source = String(body?.source || 'directory.wekeepyouspry.com').trim().slice(0, 120);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !title) {
    return reply(400, 'Please provide a valid email and blueprint title.');
  }

  const webhook = env?.WKYS_DIRECTORY_WEBHOOK_URL;
  if (!/^https:\/\/.+/.test(webhook || '')) {
    return reply(503, 'Directory email webhook is not configured.');
  }

  try {
    const res = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, title, source, received_at: new Date().toISOString() }),
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return reply(502, 'Webhook rejected delivery.');
    return reply(200, 'Sent. Check your inbox.');
  } catch {
    return reply(502, 'Webhook delivery failed.');
  }
}

export function onRequest({ request, env }) {
  return request.method === 'POST' ? onRequestPost({ request, env }) : reply(405, 'Method not allowed.');
}
