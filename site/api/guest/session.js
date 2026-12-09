'use strict';

// Preview-only server-side proxy for Supabase anonymous sign-in.
// Keeps browser CORS/preflight out of the guest bootstrap path.
const UPSTREAM = 'https://shmpnhabverirlkgmjat.supabase.co/auth/v1/signup';
const PREVIEW_ANON_KEY = 'sb_publishable_hheLtzs5FTCrKYzIneWGog_Vmg24F0W';

module.exports = async function guestSession(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    let body = req.body;
    if (body === undefined || body === null) {
      const chunks = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const raw = Buffer.concat(chunks).toString('utf8');
      body = raw ? JSON.parse(raw) : { data: {} };
    }
    const response = await fetch(UPSTREAM, {
      method: 'POST',
      headers: {
        apikey: PREVIEW_ANON_KEY,
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });
    const payload = await response.text();
    res.setHeader('content-type', response.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-shiqi-guest-proxy', 'preview');
    return res.status(response.status).send(payload);
  } catch (error) {
    console.error('[preview-guest-session] upstream failure:', error && error.message ? error.message : String(error));
    return res.status(502).json({
      ok: false,
      error: 'guest_session_unavailable',
      message: 'Não foi possível iniciar a sessão temporária do Preview.'
    });
  }
};
