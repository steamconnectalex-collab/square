'use strict';

// Fixed-origin proxy for the isolated Shiqi Preview auth Edge Function.
// This is deliberately not a general-purpose proxy.
const UPSTREAM = 'https://shmpnhabverirlkgmjat.supabase.co/functions/v1/auth';
const PREVIEW_ANON_KEY = 'sb_publishable_hheLtzs5FTCrKYzIneWGog_Vmg24F0W';
const ALLOWED_PATHS = new Set([
  'health', 'guest/init', 'signup', 'verify', 'resend', 'login', 'login/totp',
  'forgot', 'reset', 'email/change/request', 'email/change/confirm',
  'account/deactivate', 'account/delete', 'mfa/enrolled-notification',
  'mfa/recovery', 'mfa/disable'
]);

module.exports = async function authProxy(req, res) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST' && method !== 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'method_not_allowed', message: 'Método não permitido.' });
  }
  if (method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(204).end();
  }

  try {
    const requestUrl = new URL(req.url || '/', 'https://preview.invalid');
    const prefix = '/api/auth/';
    if (!requestUrl.pathname.startsWith(prefix)) {
      return res.status(404).json({ error: 'not_found', message: 'Rota não encontrada.' });
    }
    const route = requestUrl.pathname.slice(prefix.length).replace(/\\/+$/, '');
    if (!ALLOWED_PATHS.has(route) || route.includes('..')) {
      return res.status(404).json({ error: 'not_found', message: 'Rota não encontrada.' });
    }

    const headers = {
      'apikey': PREVIEW_ANON_KEY,
      'accept': req.headers.accept || 'application/json'
    };
    if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    if (req.headers['x-client-info']) headers['x-client-info'] = req.headers['x-client-info'];

    const init = { method, headers };
    if (method === 'POST') {
      let body = req.body;
      if (body !== undefined && body !== null) {
        init.body = Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body);
      } else {
        const chunks = [];
        for await (const chunk of req) chunks.push(Buffer.from(chunk));
        init.body = Buffer.concat(chunks);
      }
    }

    const upstreamUrl = UPSTREAM + '/' + route + requestUrl.search;
    const upstream = await fetch(upstreamUrl, init);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('content-type', contentType);
    const cacheControl = upstream.headers.get('cache-control');
    if (cacheControl) res.setHeader('cache-control', cacheControl);
    res.setHeader('x-shiqi-auth-proxy', 'preview');
    const payload = Buffer.from(await upstream.arrayBuffer());
    return res.status(upstream.status).send(payload);
  } catch (error) {
    console.error('[preview-auth-proxy] upstream failure:', error && error.message ? error.message : String(error));
    return res.status(502).json({
      error: 'auth_upstream_unavailable',
      message: 'O serviço de autenticação do Preview está temporariamente indisponível.'
    });
  }
};
