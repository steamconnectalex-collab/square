'use strict';

// Explicit Preview signup endpoint. Kept separate from catch-all routing
// so /api/auth/signup is always resolved as a concrete Vercel Function.
const UPSTREAM = 'https://shmpnhabverirlkgmjat.supabase.co/functions/v1/auth/signup';
const PREVIEW_ANON_KEY = 'sb_publishable_hheLtzs5FTCrKYzIneWGog_Vmg24F0W';

module.exports = async function signup(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed', message: 'Método não permitido.' });
  }

  try {
    const headers = {
      apikey: PREVIEW_ANON_KEY,
      'content-type': 'application/json',
      accept: 'application/json'
    };
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    if (req.headers['x-client-info']) headers['x-client-info'] = req.headers['x-client-info'];

    let body = req.body;
    if (body === undefined || body === null) {
      const chunks = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const raw = Buffer.concat(chunks).toString('utf8');
      body = raw ? JSON.parse(raw) : {};
    }
    const response = await fetch(UPSTREAM, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });

    const text = await response.text();
    res.setHeader('content-type', response.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-shiqi-auth-proxy', 'preview-signup');
    return res.status(response.status).send(text);
  } catch (error) {
    console.error('[preview-signup] proxy failure:', error && error.stack ? error.stack : String(error));
    return res.status(502).json({
      ok: false,
      error: 'auth_proxy_failed',
      message: 'Não foi possível alcançar o serviço de cadastro do Preview.'
    });
  }
};
