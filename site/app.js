(() => {
'use strict';

/* =====================================================================
   Shiqi. — site real: acesso à conta (cadastro com código, login, QR Code,
   recuperação de senha) + tela principal.
   Backend: Supabase Edge Function "auth" + Supabase Auth/PostgREST.
   ===================================================================== */

const C = window.SQ_CONFIG;
const BRAND = 'Shiqi';
const $root = document.getElementById('root');

/* ---------------------------------------------------------------- util */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
const userOk = (v) => /^[A-Za-z0-9._]{3,20}$/.test(String(v).trim());
const normCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const mem = {};
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v == null ? (mem[k] ?? null) : JSON.parse(v); } catch (e) { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } }
};
const tab = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ok */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* ok */ } }
};

async function api(path, body, token) {
  let res;
  try {
    res = await fetch(C.FN + path, {
      method: 'POST',
      headers: Object.assign({ 'content-type': 'application/json', apikey: C.SUPABASE_KEY }, token ? { authorization: 'Bearer ' + token } : {}),
      body: JSON.stringify(body || {})
    });
  } catch (e) {
    throw { error: 'network', message: 'Sem conexão. Verifique sua internet e tente de novo.' };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign({ status: res.status }, data && data.error ? data : { error: 'server_error', message: 'Algo deu errado. Tente de novo em instantes.' });
  }
  return data;
}

function toast(text) {
  const el = document.getElementById('toast');
  el.innerHTML = `<div class="toast" role="status">${esc(text)}</div>`;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.innerHTML = ''; }, Math.max(2400, (window.SQ_SET ? Number(window.SQ_SET.P('notif_ms')) || 3 : 3) * 1000));
}

/* --------------------------------------------------------------- icons */
const ic = (d, s = 18, c = '#55555F', w = 1.7) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const D = {
  bubble: '<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3.5 7.5 8.5 6 8.5-6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  hash: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  micOff: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16"/>',
  head: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  leave: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.3c2.2.7 3.5 2.6 3.5 5.7"/>',
  at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  help: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7"/><path d="M12 17h.01"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  dm: '<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M8 9h8M8 12.5h5"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M7.5 8a2.5 2.5 0 1 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 1 1 0 5"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  dots: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  userPlus: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6 1.4 0 2.6.3 3.7.9M18 14v6M15 17h6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
const logoMark = (s = 18) => ic(D.bubble, s, '#FFFFFF', 1.8);
const logo = (s = 18) => `<span class="logo" aria-hidden="true">${logoMark(s)}</span>`;

/* --------------------------------------------------------------- state */
const freshR = () => ({ email: '', display: '', user: '', pass: '', day: '', month: '', year: '', country: '', region: '', opt: false, terms: false, show: false, touched: false, srv: {}, busy: false, err: '' });
const freshV = () => ({ code: '', err: '', notice: '', busy: false, coolUntil: 0 });
const freshF = () => ({ email: '', touched: false, busy: false, err: '', notice: '' });
const freshN = () => ({ email: '', code: '', manual: false, pass: '', conf: '', show: false, touched: false, busy: false, err: '' });

const S = {
  view: '', session: null, profile: null, after: null,
  lId: '', lPw: '', lShow: false, lTouched: false, lErr: '', lBusy: false, lMfa: false, lCode: '', lRecUse: false, lTotp: false,
  qr: null,
  r: freshR(), pendingEmail: tab.get('sq.pending') || '', v: freshV(), f: freshF(), n: freshN(),
  ap: null, joinCode: '', previewGuestFailed: false
};
let timers = { qrPoll: null, qrClock: null, resend: null };

/* ------------------------------------------------------------- sessão */
function saveSession(d) {
  const s = d.session;
  S.session = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), user: d.user || s.user || null };
  store.set('sq.session', S.session);
  if (d.profile) { S.profile = d.profile; store.set('sq.profile', S.profile); }
}
function clearSession() {
  clearImageDraft();
  clearAttachmentCache();
  S.session = null; S.profile = null;
  store.del('sq.session'); store.del('sq.profile');
}
async function freshToken() {
  const s = S.session;
  if (!s) return null;
  if (s.expires_at - Date.now() / 1000 > 60) return s.access_token;
  try {
    const r = await fetch(C.SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: C.SUPABASE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    if (r.status === 400 || r.status === 401 || r.status === 403) { clearSession(); return null; }
    if (!r.ok) return s.access_token;
    const j = await r.json();
    S.session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + j.expires_in, user: { id: j.user.id, email: j.user.email, is_anonymous: j.user.is_anonymous === true } };
    store.set('sq.session', S.session);
    return j.access_token;
  } catch (e) { return s.access_token; }
}
async function loadProfile() {
  const t = await freshToken();
  if (!t) return;
  try {
    const r = await fetch(C.SUPABASE_URL + '/rest/v1/profiles?select=username,display_name&limit=1', { headers: { apikey: C.SUPABASE_KEY, authorization: 'Bearer ' + t, accept: 'application/json' } });
    if (!r.ok) return;
    const rows = await r.json();
    if (rows && rows[0]) { S.profile = rows[0]; store.set('sq.profile', S.profile); }
  } catch (e) { /* mantém o que já temos */ }
}
/* Nunca confia apenas na sessão salva no navegador: confirma o JWT com o Supabase Auth. */
async function validateStoredSession() {
  if (!S.session || !S.session.access_token) return false;
  const token = await freshToken();
  if (!token) return false;
  try {
    const r = await fetch(C.SUPABASE_URL + '/auth/v1/user', {
      method: 'GET',
      headers: { apikey: C.SUPABASE_KEY, authorization: 'Bearer ' + token, accept: 'application/json' },
      cache: 'no-store'
    });
    if (r.status === 401 || r.status === 403) { clearSession(); return false; }
    if (!r.ok) { S.session = null; return false; }
    const user = await r.json();
    if (!user || !user.id || (S.session.user && S.session.user.id && user.id !== S.session.user.id)) {
      clearSession();
      return false;
    }
    S.session.user = Object.assign({}, S.session.user || {}, {
      id: user.id,
      email: user.email || (S.session.user && S.session.user.email) || '',
      is_anonymous: user.is_anonymous === true
    });
    store.set('sq.session', S.session);
    return true;
  } catch (e) {
    /* Falha fechada: sem confirmação do Auth, não abre áreas privadas. */
    S.session = null;
    return false;
  }
}
async function logout() {
  const tok = S.session && S.session.access_token;
  if (window.SQ_SET) { window.SQ_SET.close(); window.SQ_SET.forget(); }
  clearSession();
  S.lId = ''; S.lPw = ''; S.lTouched = false; S.lErr = ''; S.lMfa = false; S.lCode = ''; S.lRecUse = false; S.lTotp = false;
  go('login');
  if (tok) fetch(C.SUPABASE_URL + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: C.SUPABASE_KEY, authorization: 'Bearer ' + tok } }).catch(() => {});
}
const displayName = () => (S.profile && S.profile.display_name) || (S.session && S.session.user && S.session.user.email ? S.session.user.email.split('@')[0] : 'Você');

async function onSignedIn(d) {
  saveSession(d);
  S.lPw = ''; S.lBusy = false; S.lErr = ''; S.lMfa = false; S.lCode = ''; S.lRecUse = false; S.lTotp = false;
  S.r = freshR(); S.v = freshV(); S.pendingEmail = ''; tab.del('sq.pending');
  A = null; // depois de entrar, a tela principal é sempre o painel inicial
  if (S.after) { const a = S.after; S.after = null; if (a === 'app' && S.afterAppPath) { const p = S.afterAppPath; S.afterAppPath = null; history.replaceState({ shiqi: true }, '', APP_PATHS[p] || '/app'); route(); } else go(a); } else go('app');
}

/* ---------------------------------------------------------- navegação */
const AUTH_ONLY = ['login', 'register', 'verify', 'forgot', 'forgotSent'];
const APP_PATHS = { friends: '/app', shop: '/loja', quests: '/missoes', settings: '/configuracoes', explore: '/explorar' };
function pathRoute() {
  let p = location.pathname || '/';
  try { p = decodeURIComponent(p); } catch (e) {}
  const map = { '/app': 'friends', '/configurações': 'settings', '/missões': 'quests', '/missoes': 'quests', '/configuracoes': 'settings', '/loja': 'shop', '/explorar': 'explore' };
  return map[p] || null;
}
function setAppPath(route, replace = false) {
  const path = APP_PATHS[route] || '/app';
  if (location.pathname === path && !location.hash) return;
  const url = path + location.search;
  if (replace) history.replaceState({ shiqi: true }, '', url);
  else history.pushState({ shiqi: true }, '', url);
}
function applyPathRoute(route) {
  if (!A) return;
  A.panel = null; A.pop = null; A.drawer = false;
  if (route === 'settings') {
    if (window.SQ_SET && !window.SQ_SET.isOpen()) window.SQ_SET.open();
    return;
  }
  if (window.SQ_SET && window.SQ_SET.isOpen()) window.SQ_SET.close();
  if (route === 'explore') {
    A.view = 'friends';
    A.modal = { type: 'srv', mode: 'explore', name: '', code: '', pub: false, list: null, err: '', busy: false };
    loadExplore();
  } else {
    A.modal = null;
    A.view = route === 'shop' ? 'shop' : route === 'quests' ? 'quests' : 'friends';
  }
}
function parseHash() {
  const h = location.hash.replace(/^#/, '');
  const i = h.indexOf('?');
  return { name: i < 0 ? h : h.slice(0, i), q: new URLSearchParams(i < 0 ? '' : h.slice(i + 1)) };
}
function go(name) {
  const h = '#' + name;
  if (location.hash === h) route(); else location.hash = h;
}
function stopTimers() {
  clearInterval(timers.qrPoll); clearInterval(timers.qrClock); clearInterval(timers.resend);
  timers = { qrPoll: null, qrClock: null, resend: null };
  stopAppTimers();
}
function route() {
  stopTimers();
  if (C && C.ENVIRONMENT === 'preview' && S.previewGuestFailed) {
    S.view = 'guestUnavailable';
    render({ top: true });
    return;
  }
  const { name, q } = parseHash();
  const authed = !!S.session;
  const pathInvite = !location.hash ? ((location.pathname || '').match(/^\/([A-Za-z0-9]{9})\/?$/) || [])[1] : null;
  if (pathInvite) {
    S.joinCode = pathInvite;
    if (!authed) { S.after = 'app'; go('login'); return; }
    S.view = 'app'; initApp(); openJoin(); render({ top: true }); return;
  }
  const requestedPath = !location.hash ? pathRoute() : null;
  if (requestedPath) {
    if (!authed) { S.after = 'app'; S.afterAppPath = requestedPath; go('login'); return; }
    S.view = 'app';
    initApp();
    applyPathRoute(requestedPath);
    render({ top: true });
    return;
  }
  let view = 'login';
  switch (name) {
    case '': view = authed ? 'app' : 'home'; break;
    case 'home': view = 'home'; break;
    case 'register': view = 'register'; break;
    case 'verify': view = S.pendingEmail ? 'verify' : 'login'; break;
    case 'forgot': view = 'forgot'; break;
    case 'forgot-sent': view = S.f.email ? 'forgotSent' : 'forgot'; break;
    case 'reset': {
      S.n = Object.assign(freshN(), { email: (q.get('e') || '').trim().toLowerCase(), code: normCode(q.get('c')) });
      history.replaceState(null, '', location.pathname + '#new-password');
      view = S.n.email && S.n.code ? 'newPass' : 'forgot';
      break;
    }
    case 'new-password': view = S.n.email ? 'newPass' : 'forgot'; break;
    case 'done': view = authed ? 'passDone' : 'login'; break;
    case 'qr': {
      const id = q.get('id'), s = q.get('s');
      if (id && s) { S.ap = { id, s, state: 'loading', device: '', err: '' }; history.replaceState(null, '', location.pathname + '#qr'); }
      if (!S.ap) { view = authed ? 'app' : 'login'; break; }
      if (!authed) { S.after = 'qr'; history.replaceState(null, '', location.pathname + '#login'); view = 'login'; break; }
      view = 'approve';
      break;
    }
    case 'join': {
      S.joinCode = inviteCode(q.get('c') || '');
      if (!authed) { S.after = 'app'; history.replaceState({ shiqi: true }, '', location.pathname + '#login'); view = 'login'; }
      else view = 'app';
      break;
    }
    case 'app': view = authed ? 'app' : 'login'; break;
    default: view = 'login';
  }
  if (authed && AUTH_ONLY.includes(view)) { go('app'); return; }
  S.view = view;
  if (view === 'app') { initApp(); }
  render({ top: true });
  setTimeout(() => { const el = document.querySelector('[data-autofocus]'); if (el) el.focus(); }, 0);
  if (view === 'verify') startResendTick();
  if (view === 'approve') loadApprove();
}

/* ------------------------------------------------------------- render */
let pendingAppReturn = null;

function render(o = {}) {
  syncDraftScope();
  syncAttachmentCacheScope();
  const returningTool = A?.settingsParent && !A.modal ? A.settingsParent.returnTool : null;
  const ae = document.activeElement;
  const msgs = document.getElementById('msgs');
  const pinned = msgs && msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 24;
  const snap = {
    id: ae && ae.id && $root.contains(ae) ? ae.id : null,
    s: ae && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null,
    scroll: {}
  };
  ['msgs', 'sscroll', 'mlist', 'flist', 'lj'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) snap.scroll[id] = { top: el.scrollTop, left: el.scrollLeft };
  });
  $root.querySelectorAll('[data-scroll-key]').forEach((el) => {
    const key = el.getAttribute('data-scroll-key');
    if (key) snap.scroll['key:' + key] = { top: el.scrollTop, left: el.scrollLeft };
  });
  if (pendingAppReturn && S.view === 'app') {
    Object.assign(snap.scroll, pendingAppReturn.scroll || {});
    if (!snap.id && pendingAppReturn.focusId) snap.id = pendingAppReturn.focusId;
    pendingAppReturn = null;
  }
  const views = { home: homeView, login: loginView, register: registerView, verify: verifyView, forgot: forgotView, forgotSent: forgotSentView, newPass: newPassView, passDone: passDoneView, approve: approveView, guestUnavailable: guestUnavailableView, app: appView };
  $root.innerHTML = (views[S.view] || loginView)();
  validateOpenImageViewer();
  if(A?.modal?.section==='directory') filterDirectory(A.modal);
  if (o.top) window.scrollTo(0, 0);
  Object.keys(snap.scroll).forEach((id) => {
    const el = id.startsWith('key:')
      ? $root.querySelector('[data-scroll-key="' + CSS.escape(id.slice(4)) + '"]')
      : document.getElementById(id);
    if (el) {
      el.scrollTop = snap.scroll[id].top;
      el.scrollLeft = snap.scroll[id].left;
    }
  });
  const nextMsgs = document.getElementById('msgs');
  if (nextMsgs && (o.scroll || pinned)) nextMsgs.scrollTop = nextMsgs.scrollHeight;
  if (snap.id && !o.top) {
    const el = document.getElementById(snap.id);
    if (el) { el.focus({ preventScroll: true }); if (snap.s && el.setSelectionRange) { try { el.setSelectionRange(snap.s[0], snap.s[1]); } catch (e) { /* tipo sem seleção */ } } }
  }
  if (returningTool && A?.modal?.type === 'server-settings') {
    const trigger = Array.from($root.querySelectorAll('[data-act="settings-tool"]')).find(({ dataset }) =>
      dataset.tool === returningTool.tool && dataset.id === returningTool.id && dataset.k === returningTool.k);
    (trigger || $root.querySelector('.server-settings-tab.active'))?.focus({ preventScroll: true });
  }
  if (S.view === 'app' && A && A.world === 'ready') { saveNav(); ensureThread(curKey()); }
  if (S.view === 'app' && A) updateTyping();
  if (S.view === 'app' && VC) attachVideos();
  if (S.view === 'app') hydrateAttachmentImages($root);
}

/* ----------------------------------------------------- peças de acesso */
const shell = (inner) => `<div class="au"><div class="glow g1" aria-hidden="true"></div><div class="glow g2" aria-hidden="true"></div><div class="glow g3" aria-hidden="true"></div>
<header><a class="pill" href="#home" aria-label="${BRAND} — voltar ao início">${logo(18)}${BRAND}</a></header><main>${inner}</main></div>`;

function pwField(id, bind, value, show, bad, auto) {
  return `<div class="pw"><input id="${id}" class="inp${bad ? ' bad' : ''}" type="${show ? 'text' : 'password'}" data-bind="${bind}" value="${esc(value)}" autocomplete="${auto}" aria-invalid="${!!bad}">
<button type="button" class="hov" data-act="toggle-pw" data-target="${id}" data-bind-show="${bind}" aria-label="${show ? 'Ocultar senha' : 'Mostrar senha'}">${show ? 'Ocultar' : 'Mostrar'}</button></div>`;
}
const textField = (id, label, bind, value, o = {}) => `<div class="field">
<label class="lbl" for="${id}">${label}${o.req ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>
<input id="${id}" class="inp${o.err ? ' bad' : ''}" type="${o.type || 'text'}" data-bind="${bind}" value="${esc(value)}" placeholder="${esc(o.ph || '')}" autocomplete="${o.auto || 'off'}" autocapitalize="none" spellcheck="false" ${o.focus ? 'data-autofocus' : ''} aria-invalid="${!!o.err}">
${o.err ? `<div class="err" role="alert">${esc(o.err)}</div>` : ''}</div>`;
const alertBox = (m) => (m ? `<div class="alert" role="alert">${esc(m)}</div>` : '');
const submitBtn = (busy, text, busyText) => `<button type="submit" class="btn"${busy ? ' disabled' : ''}>${busy ? busyText : text}</button>`;

/* ----- home (página inicial; HTML gerado por tools/build-home.js em site/home.js) ----- */
function homeView() { return window.SQ_HOME || ''; }

function guestUnavailableView() {
  return shell(`<section class="card" role="alert" aria-labelledby="t-preview-guest">
    <div class="center">
      <h1 id="t-preview-guest" class="ttl big">Não foi possível abrir o Preview</h1>
      <p class="lead">O acesso temporário não conseguiu iniciar. Tente novamente para conectar sua sessão de visitante.</p>
      <button type="button" class="btn primary" data-act="preview-retry">Tentar novamente</button>
    </div>
  </section>`);
}

/* ----- login ----- */
function loginView() {
  if (S.lTotp) return loginTotpView();
  const idBad = S.lTouched && !S.lId.trim();
  const pwBad = S.lTouched && !S.lPw;
  return shell(`<section class="card" aria-labelledby="t-login">
<form class="stack grow" data-form="login" novalidate>
  <div class="center"><h1 id="t-login" class="ttl big">Boas-vindas de volta!</h1><p class="lead">Que bom ver você por aqui de novo.</p></div>
  ${S.after === 'qr' ? '<div class="info" role="status">Entre na sua conta para autorizar o login no outro dispositivo.</div>' : ''}
  <div class="field">
    <label class="lbl" for="login-id">E-mail ou nome de usuário <span class="req" aria-hidden="true">*</span></label>
    <input id="login-id" class="inp${idBad ? ' bad' : ''}" type="text" data-bind="lId" value="${esc(S.lId)}" autocomplete="username" autocapitalize="none" spellcheck="false" data-autofocus aria-invalid="${idBad}">
    ${idBad ? '<div class="err" role="alert">Informe seu e-mail ou nome de usuário.</div>' : ''}
  </div>
  <div class="field">
    <label class="lbl" for="login-pw">Senha <span class="req" aria-hidden="true">*</span></label>
    ${pwField('login-pw', 'lPw', S.lPw, S.lShow, pwBad, 'current-password')}
    ${pwBad ? '<div class="err" role="alert">Informe sua senha.</div>' : ''}
    <button type="button" class="lnk sl" data-act="to-forgot">Esqueceu sua senha?</button>
  </div>
  ${S.lMfa ? `<div class="field">
    <label class="lbl" for="login-code">${S.lRecUse ? 'Código de recuperação' : 'Código do aplicativo de autenticação'} <span class="req" aria-hidden="true">*</span></label>
    <input id="login-code" class="inp" type="text" inputmode="${S.lRecUse ? 'text' : 'numeric'}" data-bind="lCode" value="${esc(S.lCode)}" maxlength="${S.lRecUse ? 12 : 8}" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" data-autofocus>
    <small class="hint">${S.lRecUse ? 'Usar um código de recuperação desliga a verificação em duas etapas da sua conta.' : 'Abra o aplicativo de autenticação e digite o código de 6 números.'}</small>
    <button type="button" class="lnk sl" data-act="login-rec">${S.lRecUse ? 'Usar o código do aplicativo' : 'Usar um código de recuperação'}</button>
  </div>` : ''}
  ${alertBox(S.lErr)}
  ${submitBtn(S.lBusy, 'Entrar', 'Entrando…')}
  <div class="small">Precisando de uma conta? <button type="button" class="lnk" data-act="to-register">Registre-se</button></div>
  <a class="lnk small" href="/ajuda" target="_blank" rel="noopener">Central de ajuda</a>
  <button type="button" class="altlogin" data-act="to-totp">${ic(D.shield || '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="m9 12 2 2 4-4"/>', 16, 'currentColor', 1.8)}<span>Entrar com o código do autenticador</span></button>
</form>
</section>`);
}

/* ----- entrar só com o código do aplicativo de autenticação (quem já ligou a verificação em duas etapas) ----- */
function loginTotpView() {
  const idBad = S.lTouched && !S.lId.trim();
  const cBad = S.lTouched && S.lCode.replace(/\D/g, '').length !== 6;
  return shell(`<section class="card" aria-labelledby="t-totp">
<form class="stack grow" data-form="logintotp" novalidate>
  <div class="center"><h1 id="t-totp" class="ttl big">Entrar com o autenticador</h1><p class="lead">Use o código de 6 números do Google Authenticator (ou do aplicativo que você configurou). Funciona só para contas que já ligaram a verificação em duas etapas.</p></div>
  <div class="field">
    <label class="lbl" for="login-id">E-mail ou nome de usuário <span class="req" aria-hidden="true">*</span></label>
    <input id="login-id" class="inp${idBad ? ' bad' : ''}" type="text" data-bind="lId" value="${esc(S.lId)}" autocomplete="username" autocapitalize="none" spellcheck="false" data-autofocus aria-invalid="${idBad}">
    ${idBad ? '<div class="err" role="alert">Informe seu e-mail ou nome de usuário.</div>' : ''}
  </div>
  <div class="field">
    <label class="lbl" for="login-code">Código do aplicativo <span class="req" aria-hidden="true">*</span></label>
    <input id="login-code" class="inp${cBad ? ' bad' : ''}" type="text" inputmode="numeric" data-bind="lCode" value="${esc(S.lCode)}" maxlength="8" autocomplete="one-time-code" spellcheck="false" aria-invalid="${cBad}">
    ${cBad ? '<div class="err" role="alert">Digite os 6 números do código.</div>' : ''}
  </div>
  ${alertBox(S.lErr)}
  ${submitBtn(S.lBusy, 'Entrar', 'Entrando…')}
  <button type="button" class="lnk sc" data-act="to-pw">Voltar para e-mail e senha</button>
</form>
</section>`);
}

/* ----- registro ----- */
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function dobParts(r) {
  const d = +r.day, m = +r.month, y = +r.year;
  if (!d || !m || !y) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || dt.getTime() > Date.now()) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
// mesma regra do Supabase Auth: minúscula, maiúscula, número e um destes símbolos
function passStrongOk(p) { return /[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p) && /[!@#$%^&*()_+\-=\[\]{};':"\\|<>?,.\/`~]/.test(p); }
function regErrors() {
  const r = S.r, e = {};
  if (!validEmail(r.email)) e.email = 'Informe um e-mail válido, como nome@exemplo.com.';
  if (!userOk(r.user)) e.user = 'Use de 3 a 20 letras, números, ponto ou sublinhado.';
  if (r.pass.length < 8) e.pass = 'Use pelo menos 8 caracteres.';
  else if (!passStrongOk(r.pass)) e.pass = 'A senha precisa ter letra maiúscula, minúscula, número e símbolo (ex.: !@#).';
  const dob = dobParts(r);
  if (!dob) e.dob = 'Informe uma data de nascimento válida.';
  else { const t = new Date(), cut = (t.getFullYear() - 13) + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); if (dob > cut) e.dob = 'É preciso ter pelo menos 13 anos para criar uma conta.'; }
  if (!r.terms) e.terms = 'Aceite os Termos de Uso e a Política de Privacidade para continuar.';
  return e;
}
function registerView() {
  const r = S.r;
  const e = r.touched ? Object.assign({}, regErrors(), r.srv) : Object.assign({}, r.srv);
  const opts = (list, val) => list.map((o) => `<option value="${o.v}"${String(val) === o.v ? ' selected' : ''}>${o.l}</option>`).join('');
  const days = Array.from({ length: 31 }, (_, i) => ({ v: String(i + 1), l: String(i + 1) }));
  const months = MONTHS.map((n, i) => ({ v: String(i + 1), l: n.charAt(0).toUpperCase() + n.slice(1) }));
  const years = []; for (let y = new Date().getFullYear(); y >= 1920; y--) years.push({ v: String(y), l: String(y) });
  const passMsg = e.pass ? ' bad' : '';
  return shell(`<section class="card" aria-labelledby="t-reg">
<form class="stack" data-form="register" novalidate>
  <h1 id="t-reg" class="ttl center">Criar uma conta</h1>
  ${textField('r-email', 'E-mail', 'r.email', r.email, { req: true, ph: 'voce@exemplo.com', err: e.email, auto: 'email', type: 'email', focus: true })}
  ${textField('r-display', 'Nome exibido', 'r.display', r.display, { ph: 'Como você quer ser chamado', auto: 'nickname' })}
  ${textField('r-user', 'Nome de usuário', 'r.user', r.user, { req: true, ph: 'seu.usuario', err: e.user, auto: 'username' })}
  <div class="field">
    <label class="lbl" for="r-country">País de cadastro <span class="soft">(opcional)</span></label>
    <select id="r-country" class="inp" data-bind="r.country">
      <option value="">Não informar</option>
      <option value="BR"${r.country === 'BR' ? ' selected' : ''}>Brasil</option>
      <option value="PT"${r.country === 'PT' ? ' selected' : ''}>Portugal</option>
      <option value="US"${r.country === 'US' ? ' selected' : ''}>Estados Unidos</option>
      <option value="CA"${r.country === 'CA' ? ' selected' : ''}>Canadá</option>
      <option value="AR"${r.country === 'AR' ? ' selected' : ''}>Argentina</option>
      <option value="CL"${r.country === 'CL' ? ' selected' : ''}>Chile</option>
      <option value="MX"${r.country === 'MX' ? ' selected' : ''}>México</option>
      <option value="GB"${r.country === 'GB' ? ' selected' : ''}>Reino Unido</option>
      <option value="ES"${r.country === 'ES' ? ' selected' : ''}>Espanha</option>
      <option value="FR"${r.country === 'FR' ? ' selected' : ''}>França</option>
      <option value="DE"${r.country === 'DE' ? ' selected' : ''}>Alemanha</option>
      <option value="IT"${r.country === 'IT' ? ' selected' : ''}>Itália</option>
      <option value="AO"${r.country === 'AO' ? ' selected' : ''}>Angola</option>
      <option value="MZ"${r.country === 'MZ' ? ' selected' : ''}>Moçambique</option>
      <option value="IN"${r.country === 'IN' ? ' selected' : ''}>Índia</option>
      <option value="JP"${r.country === 'JP' ? ' selected' : ''}>Japão</option>
      <option value="OTHER"${r.country === 'OTHER' ? ' selected' : ''}>Outro país</option>
    </select>
    <input class="inp" style="margin-top:8px" type="text" data-bind="r.region" value="${esc(r.region)}" maxlength="80" placeholder="Estado / região ampla (opcional)" autocomplete="address-level1">
    <div class="hint">Informação opcional declarada por você. Informe apenas estado/província ou região ampla; não inclua endereço, bairro ou coordenadas.</div>
  </div>
  <div class="field">
    <label class="lbl" for="r-pass">Senha <span class="req" aria-hidden="true">*</span></label>
    ${pwField('r-pass', 'r.pass', r.pass, r.show, e.pass, 'new-password')}
    <div class="hint${passMsg}" id="r-hint">Use 8 ou mais caracteres, com maiúscula, minúscula, número e símbolo.</div>
  </div>
  <div class="field">
    <span class="lbl" id="dob-label">Data de nascimento <span class="req" aria-hidden="true">*</span></span>
    <div class="dob${e.dob ? ' bad' : ''}" role="group" aria-labelledby="dob-label">
      <select id="r-day" aria-label="Dia" data-bind="r.day"><option value="">Dia</option>${opts(days, r.day)}</select>
      <select id="r-month" aria-label="Mês" data-bind="r.month"><option value="">Mês</option>${opts(months, r.month)}</select>
      <select id="r-year" aria-label="Ano" data-bind="r.year"><option value="">Ano</option>${opts(years, r.year)}</select>
    </div>
    ${e.dob ? `<div class="err" role="alert">${esc(e.dob)}</div>` : ''}
  </div>
  <div class="chk"><input id="r-opt" type="checkbox" data-bind="r.opt"${r.opt ? ' checked' : ''}><label for="r-opt">(Opcional) Pode me mandar e-mails com novidades, dicas e ofertas especiais. Você pode mudar isso a qualquer momento.</label></div>
  <div class="chk"><input id="r-terms" type="checkbox" data-bind="r.terms"${r.terms ? ' checked' : ''}><label for="r-terms">Li e aceito os <a href="/termos" target="_blank" rel="noopener">Termos de Uso</a> e a <a href="/privacidade" target="_blank" rel="noopener">Política de Privacidade</a>. Tenho pelo menos 13 anos.</label></div>
  ${e.terms ? `<div class="err" role="alert">${esc(e.terms)}</div>` : ''}
  ${alertBox(r.err)}
  ${submitBtn(r.busy, 'Criar conta', 'Criando conta…')}
  <div class="small">Já tem uma conta? <button type="button" class="lnk" data-act="to-login">Entre aqui</button></div>
</form></section>`);
}

/* ----- verificação do cadastro ----- */
function otpBoxes(code) { return [0, 1, 2, 3, 4, 5].map((i) => `<b class="${i === code.length && code.length < 6 ? 'cur' : ''}">${esc(code.charAt(i))}</b>`).join(''); }
function verifyView() {
  const v = S.v;
  return shell(`<section class="card" aria-labelledby="t-verify">
<form class="stack g20" data-form="verify" novalidate>
  <div class="head"><span class="ico">${ic(D.mail, 26, '#44444C', 1.6)}</span>
    <h1 id="t-verify" class="ttl">Confirme seu e-mail</h1>
    <p>Enviamos um código de 6 caracteres, com letras e números, para <strong>${esc(S.pendingEmail)}</strong>.</p></div>
  <div class="field" style="gap:10px">
    <label class="lbl center" for="otp">Código de verificação</label>
    <div class="otp${v.err ? ' bad' : ''}" id="otp-wrap">${otpBoxes(v.code)}<input id="otp" type="text" data-bind="v.code" value="${esc(v.code)}" maxlength="12" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" inputmode="text" data-autofocus aria-invalid="${!!v.err}"></div>
    <div id="otp-msg">${v.err ? `<div class="err center" role="alert">${esc(v.err)}</div>` : ''}${v.notice ? `<div class="hint center" role="status">${esc(v.notice)}</div>` : ''}</div>
  </div>
  ${submitBtn(v.busy, 'Verificar e entrar', 'Verificando…')}
  <div class="row"><span>Não chegou? <button type="button" class="lnk" id="resend" data-act="resend">Reenviar código</button></span>
    <button type="button" class="lnk" data-act="to-register">Usar outro e-mail</button></div>
</form></section>`);
}
function paintOtp() {
  const wrap = document.getElementById('otp-wrap');
  if (!wrap) return;
  const bs = wrap.querySelectorAll('b');
  bs.forEach((b, i) => { b.textContent = S.v.code.charAt(i); b.className = i === S.v.code.length && S.v.code.length < 6 ? 'cur' : ''; });
  wrap.classList.toggle('bad', !!S.v.err);
  const msg = document.getElementById('otp-msg');
  if (msg) msg.innerHTML = S.v.err ? `<div class="err center" role="alert">${esc(S.v.err)}</div>` : (S.v.notice ? `<div class="hint center" role="status">${esc(S.v.notice)}</div>` : '');
}
function startResendTick() {
  clearInterval(timers.resend);
  const tick = () => {
    const b = document.getElementById('resend');
    if (!b) return;
    const left = Math.ceil((S.v.coolUntil - Date.now()) / 1000);
    if (left > 0) { b.disabled = true; b.textContent = `Reenviar em ${left}s`; } else { b.disabled = false; b.textContent = 'Reenviar código'; }
  };
  tick();
  timers.resend = setInterval(tick, 1000);
}

/* ----- esqueci a senha ----- */
function forgotView() {
  const f = S.f; const bad = f.touched && !validEmail(f.email);
  return shell(`<section class="card" aria-labelledby="t-forgot">
<form class="stack g20" data-form="forgot" novalidate>
  <div class="head"><h1 id="t-forgot" class="ttl">Esqueceu a senha?</h1><p>Digite o e-mail da sua conta. Vamos enviar um código de verificação para ele.</p></div>
  ${textField('f-email', 'E-mail', 'f.email', f.email, { req: true, ph: 'voce@exemplo.com', err: bad ? 'Informe o e-mail cadastrado, no formato nome@exemplo.com.' : '', auto: 'email', type: 'email', focus: true })}
  ${alertBox(f.err)}
  ${submitBtn(f.busy, 'Enviar código', 'Enviando…')}
  <button type="button" class="lnk sc" data-act="to-login">Voltar ao login</button>
</form></section>`);
}
function forgotSentView() {
  const f = S.f;
  return shell(`<section class="card stack g20" aria-labelledby="t-sent">
  <div class="head"><span class="ico">${ic(D.mail, 26, '#44444C', 1.6)}</span>
    <h1 id="t-sent" class="ttl">Confira seu e-mail</h1>
    <p>Se existir uma conta com <strong>${esc(f.email)}</strong>, enviamos uma mensagem com o código de verificação e o botão para redefinir a senha.</p></div>
  ${f.notice ? `<div class="hint center" role="status">${esc(f.notice)}</div>` : ''}
  <button type="button" class="btn" data-act="manual-code">Já tenho o código</button>
  <div class="row"><span>Não chegou? <button type="button" class="lnk" data-act="resend-reset">Reenviar e-mail</button></span>
    <button type="button" class="lnk" data-act="to-login">Voltar ao login</button></div>
</section>`);
}

/* ----- nova senha ----- */
function newPassView() {
  const n = S.n;
  const lenOk = n.pass.length >= 8, matchOk = n.pass !== '' && n.pass === n.conf;
  const passBad = n.touched && !lenOk, confBad = n.touched && !matchOk;
  return shell(`<section class="card" aria-labelledby="t-new">
<form class="stack" data-form="newpass" novalidate>
  <div class="head"><h1 id="t-new" class="ttl">Criar nova senha</h1><p>Escolha uma senha nova para a sua conta${n.email ? ` <strong>${esc(n.email)}</strong>` : ''}.</p></div>
  ${n.manual ? `<div class="field"><label class="lbl" for="n-code">Código recebido por e-mail <span class="req" aria-hidden="true">*</span></label>
    <input id="n-code" class="inp${n.touched && n.code.length < 6 ? ' bad' : ''}" type="text" data-bind="n.code" value="${esc(n.code)}" maxlength="12" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="6 caracteres" data-autofocus></div>` : ''}
  <div class="field"><label class="lbl" for="n-pass">Nova senha <span class="req" aria-hidden="true">*</span></label>
    ${pwField('n-pass', 'n.pass', n.pass, n.show, passBad, 'new-password')}</div>
  <div class="field"><label class="lbl" for="n-conf">Confirmar nova senha <span class="req" aria-hidden="true">*</span></label>
    <input id="n-conf" class="inp${confBad ? ' bad' : ''}" type="${n.show ? 'text' : 'password'}" data-bind="n.conf" value="${esc(n.conf)}" autocomplete="new-password" aria-invalid="${confBad}" ${n.manual ? '' : 'data-autofocus'}></div>
  <ul class="rules" aria-label="Requisitos da senha">
    <li id="rule-len" class="${lenOk ? 'on' : ''}"><i aria-hidden="true"></i>Pelo menos 8 caracteres</li>
    <li id="rule-match" class="${matchOk ? 'on' : ''}"><i aria-hidden="true"></i>As duas senhas são iguais</li>
  </ul>
  ${alertBox(n.err)}
  ${n.err ? '<button type="button" class="lnk sc" data-act="to-forgot">Pedir um novo código</button>' : ''}
  ${submitBtn(n.busy, 'Salvar nova senha', 'Salvando…')}
</form></section>`);
}
function paintRules() {
  const n = S.n;
  const a = document.getElementById('rule-len'), b = document.getElementById('rule-match');
  if (a) a.className = n.pass.length >= 8 ? 'on' : '';
  if (b) b.className = n.pass !== '' && n.pass === n.conf ? 'on' : '';
}
function passDoneView() {
  return shell(`<section class="card stack g20" aria-labelledby="t-done">
  <div class="head"><span class="ico ok">${ic(D.check, 26, '#1B6B47', 2)}</span>
    <h1 id="t-done" class="ttl">Senha atualizada</h1><p>Tudo certo. Agora você já pode acessar a sua conta.</p></div>
  <button type="button" class="btn" data-act="to-app" data-autofocus>Acessar minha conta</button>
</section>`);
}

/* ----- autorizar login por QR (dispositivo já conectado) ----- */
function approveView() {
  const a = S.ap || {};
  let inner;
  if (a.state === 'loading') inner = '<div role="status" aria-busy="true" aria-label="Carregando" style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:8px 0"><i class="sk c" style="width:56px;height:56px"></i><i class="sk" style="height:16px;width:220px"></i><i class="sk" style="height:11px;width:260px"></i><i class="sk" style="height:11px;width:200px"></i><i class="sk p" style="height:44px;width:100%;margin-top:10px"></i></div>';
  else if (a.state === 'ask') {
    inner = `<div class="head"><span class="ico">${ic(D.at, 26, '#44444C', 1.6)}</span>
      <h1 class="ttl">Entrar em outro dispositivo?</h1>
      <p>Alguém está tentando entrar na ${BRAND} como <strong>${esc(displayName())}</strong> a partir de <strong>${esc(a.device)}</strong>. Só autorize se foi você.</p></div>
      ${alertBox(a.err)}
      <button type="button" class="btn" data-act="qr-approve"${a.busy ? ' disabled' : ''}>${a.busy ? 'Autorizando…' : 'Autorizar login'}</button>
      <button type="button" class="lnk sc" data-act="qr-deny">Não fui eu, negar</button>`;
  } else if (a.state === 'done') {
    inner = `<div class="head"><span class="ico ok">${ic(D.check, 26, '#1B6B47', 2)}</span><h1 class="ttl">Login autorizado</h1><p>Pronto! O outro dispositivo já deve estar entrando na sua conta.</p></div>
      <button type="button" class="btn ghost" data-act="to-app">Ir para o app</button>`;
  } else if (a.state === 'denied') {
    inner = `<div class="head"><span class="ico">${ic(D.close, 24, '#B3261E', 2)}</span><h1 class="ttl">Login negado</h1><p>Tudo bem, ninguém entrou na sua conta. Se não foi você, vale trocar a sua senha.</p></div>
      <button type="button" class="btn ghost" data-act="to-app">Ir para o app</button>`;
  } else {
    inner = `<div class="head"><span class="ico">${ic(D.close, 24, '#B3261E', 2)}</span><h1 class="ttl">Código expirado</h1><p>${esc(a.err || 'Esse QR Code expirou ou já foi usado. Gere um novo na tela de login do outro dispositivo.')}</p></div>
      <button type="button" class="btn ghost" data-act="to-app">Ir para o app</button>`;
  }
  return shell(`<section class="card stack g20" aria-live="polite">${inner}</section>`);
}
async function loadApprove() {
  const a = S.ap; if (!a) return;
  try {
    const d = await api('/qr/info', { id: a.id, approve_secret: a.s });
    a.state = 'ask'; a.device = d.device; a.err = '';
  } catch (e) { a.state = 'gone'; a.err = e.message; }
  if (S.view === 'approve') render();
}
async function decideApprove(decision) {
  const a = S.ap; if (!a || a.busy) return;
  a.busy = true; a.err = ''; render();
  try {
    const tok = await freshToken();
    if (!tok) { S.after = 'qr'; go('login'); return; }
    await api('/qr/approve', { id: a.id, approve_secret: a.s, decision }, tok);
    a.state = decision === 'deny' ? 'denied' : 'done';
  } catch (e) {
    if (e.error === 'expired' || e.status === 410) { a.state = 'gone'; a.err = e.message; } else a.err = e.message;
  }
  a.busy = false;
  if (S.view === 'approve') render();
}

/* ----------------------------------------------------------------- QR */
function qrSvg(text) {
  const m = window.SquareQR.matrix(text, 'M');
  const n = m.length, q = 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) d += `M${c + q} ${r + q}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges" role="img" aria-label="Código QR para entrar"><path d="${d}" fill="#1D1D22"/></svg>`;
}
function qrBoxHTML() {
  const q = S.qr || { state: 'loading' };
  let inner;
  if (q.state === 'ready') {
    try { inner = qrSvg(q.url) + `<div class="qrlogo" aria-hidden="true"><span>${logoMark(16)}</span></div>`; } catch (e) { q.state = 'error'; }
  }
  if (q.state === 'loading') inner = '<i class="sk" role="status" aria-label="Gerando código" style="width:100%;height:100%;border-radius:14px"></i>';
  else if (q.state !== 'ready') {
    const msg = q.state === 'denied' ? 'Login recusado no outro dispositivo.' : q.state === 'error' ? 'Não foi possível gerar o código.' : 'Este código expirou.';
    inner = `<div class="qrover"><span>${msg}</span><button type="button" data-act="qr-new">Gerar novo código</button></div>`;
  }
  return `<div class="qrbox">${inner}</div>`;
}
function paintQr() { const el = document.getElementById('qr-box'); if (el) el.innerHTML = qrBoxHTML(); }
function qrEnsure() {
  const q = S.qr;
  if (q && q.state === 'ready' && Date.now() < q.exp - 10000) { qrWatch(); paintQr(); return; }
  qrStart();
}
async function qrStart() {
  clearInterval(timers.qrPoll); clearInterval(timers.qrClock);
  S.qr = { state: 'loading' }; paintQr();
  try {
    const d = await api('/qr/create', {});
    S.qr = { state: 'ready', id: d.id, poll: d.poll_secret, url: d.url, exp: Date.now() + d.ttl * 1000 };
    if (S.view !== 'login') return;
    paintQr(); qrWatch();
  } catch (e) { S.qr = { state: 'error' }; paintQr(); }
}
function qrWatch() {
  clearInterval(timers.qrPoll); clearInterval(timers.qrClock);
  timers.qrPoll = setInterval(qrTick, 2000);
  timers.qrClock = setInterval(() => { if (S.qr && S.qr.state === 'ready' && Date.now() > S.qr.exp) { qrStop('expired'); } }, 1000);
}
function qrStop(state) { clearInterval(timers.qrPoll); clearInterval(timers.qrClock); if (S.qr) S.qr.state = state; paintQr(); }
let qrBusy = false;
async function qrTick() {
  const q = S.qr;
  if (!q || q.state !== 'ready' || qrBusy || document.hidden) return;
  qrBusy = true;
  try {
    const d = await api('/qr/poll', { id: q.id, poll_secret: q.poll });
    if (S.qr !== q) return;
    if (d.status === 'approved') { clearInterval(timers.qrPoll); clearInterval(timers.qrClock); S.qr = null; await onSignedIn(d); }
    else if (d.status === 'denied') qrStop('denied');
    else if (d.status === 'expired') qrStop('expired');
  } catch (e) {
    // 404 = o servidor não conhece mais este código; outras falhas (rede) tentam de novo no próximo ciclo
    if (e && e.status === 404 && S.qr === q) qrStop('expired');
  } finally { qrBusy = false; }
}

/* ------------------------------------------------------ ações de acesso */
async function doLoginTotp() {
  S.lTouched = true;
  const code = S.lCode.replace(/\D/g, '');
  if (!S.lId.trim() || code.length !== 6) { render(); return; }
  S.lBusy = true; S.lErr = ''; render();
  try {
    const d = await api('/login/totp', { identifier: S.lId.trim(), code });
    S.lTotp = false; S.lCode = '';
    await onSignedIn(d);
  } catch (e) {
    S.lBusy = false; S.lErr = e.message || 'Não foi possível entrar agora.';
    if (S.view === 'login') render();
  }
}
async function doLogin() {
  S.lTouched = true;
  if (!S.lId.trim() || !S.lPw) { render(); return; }
  S.lBusy = true; S.lErr = ''; render();
  try {
    if (S.lMfa && !S.lCode.trim()) { S.lBusy = false; S.lErr = 'Digite o código para continuar.'; render(); return; }
    const body = { identifier: S.lId.trim(), password: S.lPw };
    if (S.lMfa) body[S.lRecUse ? 'recovery_code' : 'code'] = S.lCode.trim();
    const d = await api('/login', body);
    if (d.mfa_required) { S.lMfa = true; S.lBusy = false; S.lErr = ''; render(); return; }
    await onSignedIn(d);
    if (d.mfa_disabled) setTimeout(() => toast('A verificação em duas etapas foi desligada. Ligue de novo em Configurações > Conta.'), 600);
  } catch (e) {
    S.lBusy = false;
    if (e.error === 'unverified') {
      S.pendingEmail = e.email; tab.set('sq.pending', e.email);
      S.v = freshV(); S.v.notice = 'Falta confirmar seu e-mail. Digite o código que enviamos para a sua caixa de entrada.'; S.v.coolUntil = Date.now() + 30000;
      go('verify'); return;
    }
    S.lErr = e.message || 'Não foi possível entrar agora.';
    if (S.view === 'login') render();
  }
}
async function doRegister() {
  const r = S.r;
  r.touched = true; r.err = '';
  if (Object.keys(regErrors()).length) { render(); const bad = document.querySelector('.inp.bad, .dob.bad select'); if (bad) bad.focus(); return; }
  r.busy = true; r.srv = {}; render();
  try {
    const d = await api('/signup', {
      email: r.email.trim(), username: r.user.trim(), display_name: r.display.trim(), password: r.pass,
      signup_country: r.country || null, signup_region: r.region.trim() || null,
      birth_date: dobParts(r), marketing_opt_in: !!r.opt, accept_terms: !!r.terms
    });
    S.pendingEmail = d.email; tab.set('sq.pending', d.email);
    S.v = freshV(); S.v.coolUntil = Date.now() + 30000;
    if (d.sent === false) S.v.notice = 'Já enviamos um código há poucos instantes. Confira sua caixa de entrada.';
    r.pass = ''; r.busy = false;
    go('verify');
  } catch (e) {
    r.busy = false;
    const m = { email_taken: 'email', invalid_email: 'email', username_taken: 'user', invalid_username: 'user', weak_password: 'pass', pwned_password: 'pass', invalid_birth_date: 'dob', too_young: 'dob', terms_required: 'terms' }[e.error];
    if (m) r.srv = { [m]: e.message }; else r.err = e.message || 'Não foi possível criar a conta agora.';
    if (S.view === 'register') render();
  }
}
async function doVerify() {
  const v = S.v;
  if (v.busy) return;
  if (v.code.length < 6) { v.err = 'Digite os 6 caracteres do código.'; paintOtp(); return; }
  v.busy = true; v.err = ''; v.notice = ''; render();
  try {
    const d = await api('/verify', { email: S.pendingEmail, code: v.code });
    await onSignedIn(d);
  } catch (e) {
    v.busy = false; v.err = e.message || 'Não foi possível verificar o código.';
    if (e.error === 'wrong_code' || e.error === 'expired' || e.error === 'locked') v.code = '';
    if (S.view === 'verify') { render(); startResendTick(); const el = document.getElementById('otp'); if (el) el.focus(); }
  }
}
async function doResend() {
  const v = S.v;
  if (Date.now() < v.coolUntil) return;
  v.err = ''; v.notice = '';
  try {
    await api('/resend', { email: S.pendingEmail });
    v.coolUntil = Date.now() + 30000; v.notice = 'Enviamos um novo código. Confira seu e-mail.';
  } catch (e) {
    if (e.retry_after) v.coolUntil = Date.now() + e.retry_after * 1000;
    v.err = e.message;
  }
  paintOtp(); startResendTick();
}
async function doForgot() {
  const f = S.f; f.touched = true; f.err = '';
  if (!validEmail(f.email)) { render(); return; }
  f.busy = true; render();
  try {
    await api('/forgot', { email: f.email.trim() });
    f.email = f.email.trim().toLowerCase(); f.busy = false; f.notice = '';
    go('forgot-sent');
  } catch (e) { f.busy = false; f.err = e.message; if (S.view === 'forgot') render(); }
}
async function doResendReset() {
  S.f.notice = '';
  try { await api('/forgot', { email: S.f.email }); S.f.notice = 'Pronto. Se houver uma conta, o e-mail chega em instantes.'; }
  catch (e) { S.f.notice = e.message; }
  if (S.view === 'forgotSent') render();
}
async function doReset() {
  const n = S.n; n.touched = true; n.err = '';
  const lenOk = n.pass.length >= 8, matchOk = n.pass === n.conf;
  if (!lenOk || !matchOk || n.code.length < 6) { render(); return; }
  n.busy = true; render();
  try {
    const d = await api('/reset', { email: n.email, code: n.code, password: n.pass });
    if (d.mfa_required) { S.n = freshN(); S.lMfa = false; S.lErr = 'Senha alterada! Entre com a senha nova e o código do aplicativo de autenticação.'; go('login'); return; }
    saveSession(d);
    S.n = freshN();
    go('done');
  } catch (e) { n.busy = false; n.err = e.message; if (S.view === 'newPass') render(); }
}

/* =====================================================================
   TELA PRINCIPAL — dados reais do Supabase (servidores, canais, mensagens e perfis).
   Ainda de demonstração: jogos, música, notícias, amigos/DM, voz.
   ===================================================================== */
const G = {
  lilac: 'linear-gradient(135deg,#D9CDF2,#9D8CCF)', rose: 'linear-gradient(135deg,#FAD3DC,#E897AB)',
  sky: 'linear-gradient(135deg,#C9E6F0,#7DB8CF)', mint: 'linear-gradient(135deg,#CBE9D9,#78BE9D)',
  sand: 'linear-gradient(135deg,#F9E5C0,#EBBA6C)', slate: 'linear-gradient(135deg,#DCDCE4,#9A9AA7)'
};
const TILES = ['linear-gradient(160deg,#F4C7D3,#B79BDB)', 'linear-gradient(160deg,#F7DDB5,#E39B6B)', 'linear-gradient(160deg,#BFE3EE,#6C9AD0)', 'linear-gradient(160deg,#CBE9D9,#78BE9D)', 'linear-gradient(160deg,#F4C7D3,#E06A7A)', 'linear-gradient(160deg,#DCDCE4,#9A9AA7)'];
const ACCENTS = ['#9D8CCF', '#E897AB', '#7DB8CF', '#78BE9D', '#EBBA6C', '#9A9AA7'];
const hashOf = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const gradFor = (id) => { const k = Object.keys(G); return G[k[hashOf(id) % k.length]]; };
const tileFor = (id) => TILES[hashOf(id) % TILES.length];
const avatarUrl = (path) => C.SUPABASE_URL + '/storage/v1/object/public/avatars/' + path;
const avBg = (path, fallback) => (path ? `url('${avatarUrl(path)}') center/cover no-repeat, ${fallback}` : fallback);
const meBg = () => (A && A.me && A.me.g) || G.lilac;
const meIni = (name) => (A && A.me && A.me.avatar ? '' : (name.charAt(0) || '?').toUpperCase());
const myId = () => (S.session && S.session.user && S.session.user.id) || '';

const PANELS = {
  notif: { title: 'Notificações', items: [] },
  pins: { title: 'Mensagens fixadas', items: [] },
  mentions: { title: 'Menções', items: [] },
  search: { title: 'Buscar mensagens', items: [] },
  help: { title: 'Central de ajuda', items: [{ t: 'Como criar um servidor', s: 'Clique no “+” da barra lateral e escolha “Criar o meu”.' }, { t: 'Como convidar amigos', s: 'Dentro do servidor, clique em “Convidar” e envie o link.' }, { t: 'Atalhos do teclado', s: 'Enter envia a mensagem que você escreveu.' }] }
};
const STICKERS = [['🐱', 'gato'], ['🐶', 'cachorro'], ['🦊', 'raposa'], ['🐼', 'panda'], ['🐸', 'sapo'], ['🦄', 'unicórnio'], ['🐙', 'polvo'], ['🦖', 'dinossauro'], ['🍕', 'pizza'], ['🍩', 'rosquinha'], ['🍉', 'melancia'], ['☕', 'café'], ['🎸', 'guitarra'], ['🚀', 'foguete'], ['🌈', 'arco-íris'], ['⭐', 'estrela'], ['💜', 'coração roxo'], ['🔥', 'fogo'], ['👋', 'oi'], ['🎉', 'festa'], ['😎', 'legal'], ['🥳', 'comemorando'], ['😴', 'dormindo'], ['🤯', 'mente explodindo']];
const EMOJIS = [['😀', 'Sorriso'], ['😂', 'Rindo'], ['👍', 'Joia'], ['🔥', 'Fogo'], ['🎮', 'Controle'], ['🎉', 'Festa'], ['❤️', 'Coração'], ['😮', 'Surpresa']];

/* ----------------------------------------------------- acesso ao banco */
async function sb(path, o = {}) {
  const t = await freshToken();
  if (!t) throw { message: 'not_authenticated', status: 401 };
  const headers = { apikey: C.SUPABASE_KEY, authorization: 'Bearer ' + t, accept: 'application/json' };
  if (o.body !== undefined) headers['content-type'] = 'application/json';
  if (o.prefer) headers.prefer = o.prefer;
  let res;
  try {
    res = await fetch(C.SUPABASE_URL + path, { method: o.method || 'GET', headers, body: o.body !== undefined ? JSON.stringify(o.body) : undefined });
  } catch (e) { throw { message: 'network', status: 0 }; }
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw { message: (j && (j.message || j.error)) || '', status: res.status }; }
  if (res.status === 204) return null;
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}
const rpc = (name, args) => sb('/rest/v1/rpc/' + name, { method: 'POST', body: args || {} });
/* ponte para as Configurações (settings.js) */
window.SQ_API = {
  syncSend: () => { if (typeof syncSend === 'function') syncSend(); },
  voiceApply: () => { if (typeof voiceApply === 'function') voiceApply(); },
  rpc, sb, toast, displayName, logout: () => logout(),
  me: () => (A && A.me) || null,
  email: () => (S.session && S.session.user && S.session.user.email) || '',
  plan: () => (A && A.plan) || 'free',
  servers: () => SERVERS,
  unread: () => (A && A.unread ? Object.keys(A.unread).filter((k) => A.unread[k]).length : 0),
  reload: () => { if (A && S.view === 'app') loadWorld(); },
  setEmail: (e) => { if (S.session) { S.session.user = Object.assign({}, S.session.user, { email: e }); store.set('sq.session', S.session); } },
  fn: async (path, body) => { const t = await freshToken(); return api(path, body || {}, t); },
  authFetch: async (path, o = {}) => {
    const t = await freshToken();
    return fetch(C.SUPABASE_URL + path, { method: o.method || 'GET', headers: { apikey: C.SUPABASE_KEY, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: o.body !== undefined ? JSON.stringify(o.body) : undefined });
  },
  editProfile: () => { if (window.SQ_PERFIL) window.SQ_PERFIL.open(); },
  errorText: errText,
  esc, ic, D,
  render: () => { if (A && S.view === 'app') render(); },
  go: (v) => { if (A) { A.view = v; A.panel = null; A.modal = null; A.drawer = false; render(); } },
  saveProfile: async (f) => {
    const id = myId();
    const rows = await sb('/rest/v1/profiles?id=eq.' + encodeURIComponent(id) + '&select=id', {
      method: 'PATCH', body: f, prefer: 'return=representation'
    });
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0].id !== id) {
      throw { message: 'profile_update_not_applied', status: 409 };
    }
    await loadWorld();
    if (!A || A.owner !== id || !A.me) throw { message: 'profile_refresh_failed', status: 500 };
    return A.me;
  },
  uploadAvatar: async (blob) => {
    const id = myId(), old = (A && A.me && A.me.avatar) || '', path = id + '/' + Date.now() + '.jpg';
    await storageCall('POST', path, blob, 'image/jpeg');
    try {
      const rows = await sb('/rest/v1/profiles?id=eq.' + encodeURIComponent(id) + '&select=id', {
        method: 'PATCH', body: { avatar_path: path }, prefer: 'return=representation'
      });
      if (!Array.isArray(rows) || rows.length !== 1 || rows[0].id !== id) {
        throw { message: 'profile_update_not_applied', status: 409 };
      }
    } catch (e) {
      await storageCall('DELETE', path).catch(() => {});
      throw e;
    }
    if (old) await storageCall('DELETE', old).catch(() => {});
    await loadWorld();
  },
  removeAvatar: async () => {
    const id = myId(), old = (A && A.me && A.me.avatar) || '';
    if (!old) return;
    const rows = await sb('/rest/v1/profiles?id=eq.' + encodeURIComponent(id) + '&select=id', {
      method: 'PATCH', body: { avatar_path: null }, prefer: 'return=representation'
    });
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0].id !== id) {
      throw { message: 'profile_update_not_applied', status: 409 };
    }
    await storageCall('DELETE', old).catch(() => {});
    await loadWorld();
  },
  accents: ACCENTS, avatarUrl,
};
const ERRS = {
  invalid_event_room:'Escolha uma sala de voz disponível neste servidor.',
  app_already_installed:'Aplicativo já instalado.', app_command_taken:'Outro bot já usa esse comando nesse canal.',
  invalid_app_reply:'Preencha a resposta com até 500 caracteres.', app_not_installed:'A instalação mudou. Reabra o diretório.',
  bot_limit:'Limite de bots atingido.', invalid_permission_scope:'Confira o canal e suas permissões.',
  verification_required: 'Confira os requisitos de participação do servidor.',
  rules_changed: 'As regras mudaram. Reabra o painel para consultar a versão atual.',
  rules_required: 'Aceite as regras do servidor para participar.',
  event_changed: 'O evento mudou ou já começou. Feche e abra Eventos novamente para atualizar.',
  automod_block:'Mensagem bloqueada pelo AutoMod. A moderação pode consultar o texto.',
  automod_term:'Esta mensagem contém um termo bloqueado pelo servidor.',
  automod_link:'Este link não é permitido neste servidor.',
  automod_invalid:'Confira os termos, domínios, canais e cargos selecionados.',
  automod_stale:'A regra mudou. Feche e reabra o AutoMod para atualizar.',
  automod_limit:'Este servidor já tem 10 regras.',
  stats_forbidden:'É preciso poder moderar membros e consultar a auditoria.',
  duplicate_appeal:'Já existe um recurso para esta medida. Consulte Meus pedidos.',
  invalid_appeal:'Medida indisponível ou já analisada. Atualize a lista.',
  warning_needs_ban:'Esta advertência implicaria banimento. Peça a um moderador com permissão para banir.',
  warning_changed:'A contagem ou a regra mudou. Revise a medida e confirme novamente.',
  report_invalid:'Confira os dados e o acesso à mensagem.',
  report_limit:'Limite de denúncias atingido. Aguarde alguns minutos.',
  report_duplicate:'Você já denunciou esta mensagem.',
  report_unavailable:'Denúncia já analisada ou indisponível. Atualize a fila.',
  guard_repeats:'Mensagem repetida. Aguarde 30 segundos.',
  guard_links:'Você acabou de entrar. Aguarde um minuto antes de enviar mais links.',
  guard_mentions:'Use no máximo cinco menções por mensagem neste servidor.',
  guard_paused:'O servidor pausou novas entradas temporariamente. Tente novamente mais tarde.',
  guard_surge:'Muitas pessoas entrando agora. Tente novamente em 30 segundos.',
  invalid_moderation:'A medida mudou ou expirou. Reabra o histórico.',
  'missing_permission:moderate_members':'Você não tem permissão para moderar membros.',
  channel_slow_mode:'Modo lento ativo. Aguarde o intervalo do canal antes de enviar outra mensagem.',
  channel_voice_limit:'Essa sala atingiu o limite de participantes.',
  category_channels_changed:'A lista de canais mudou. Atualize o servidor e revise a cópia.',
  category_not_empty:'Mova os canais antes de excluir a categoria.',
  channel_confirmation:'Digite o nome exato para confirmar.',
  voice_in_use:'A sala ainda tem participantes.',
  last_text_channel:'Mantenha pelo menos um canal de texto no servidor.',
  server_categories_server_id_name_key:'Já existe uma categoria com esse nome.',
  not_authenticated: 'Sua sessão expirou. Entre de novo.', network: 'Sem conexão. Verifique sua internet e tente de novo.',
  invalid_name: 'O nome está fora do tamanho permitido.', too_many_servers: 'Você atingiu o limite de servidores.',
  too_many_channels: 'Esse servidor já tem o máximo de canais.', not_owner: 'Só o dono do servidor pode fazer isso.',
  not_member: 'Você não faz parte deste servidor.', user_not_found: 'Não encontramos ninguém com esse @usuário.', requests_closed: 'Esta pessoa não está aceitando pedidos de amizade de você.', rate_limited: 'Calma! Você está enviando mensagens rápido demais. Espere alguns segundos.', banned: 'Você foi banido deste servidor.', cannot_remove_self: 'Você não pode fazer isso com você mesmo.', voice_full: 'A sala de voz está cheia (máximo de 10 pessoas).', not_member: 'Você não faz parte deste servidor.', you_blocked: 'Você bloqueou essa pessoa. Desbloqueie para adicioná-la.', cannot_add_self: 'Você não pode adicionar a si mesmo.',
  too_many_requests: 'Você já tem pedidos demais esperando resposta.', no_request: 'Esse pedido não existe mais.', not_friends: 'Vocês ainda não são amigos.', not_owner: 'Só o dono do servidor faz isso.', past_date: 'A data do evento precisa ser no futuro.', too_many_events: 'Este servidor já tem eventos demais marcados.', invalid_thread: 'Não dá para responder a essa mensagem.', dm_closed: 'Esta pessoa não está aceitando mensagens diretas de você.', invalid_invite: 'Convite inválido ou expirado.',
  missing_permission: 'Você não tem a permissão necessária para esta ação.',
  role_hierarchy_violation: 'Você não pode alterar cargos ou membros no mesmo nível ou acima do seu.',
  role_permission_escalation: 'Você não pode conceder permissões que não possui.',
  role_not_found_or_protected: 'Este cargo não existe ou é protegido.',
  invalid_role_name: 'O nome do cargo precisa ter de 1 a 32 caracteres.',
  invalid_role_color: 'Escolha uma cor válida para o cargo.',
  invalid_role_permissions: 'Uma ou mais permissões selecionadas não são válidas.',
  invalid_role_position: 'A prioridade do cargo precisa ser um número válido.',
  not_server_member: 'Esta pessoa não faz mais parte do servidor.',
  cannot_assign_owner: 'O proprietário do servidor não recebe cargos comuns.',
  cannot_remove_owner: 'O proprietário não pode ser expulso ou banido.',
  profile_update_not_applied: 'Não foi possível atualizar o perfil. Confira sua conexão e tente novamente.',
  profile_refresh_failed: 'O perfil foi salvo, mas não foi possível atualizar a tela. Reabra o perfil.',
  'row-level security': 'Você não tem permissão para isso.', 'violates check constraint': 'Algum campo está fora do tamanho permitido.'
};
function errText(e) {
  const m = String((e && e.message) || '');
  for (const k of Object.keys(ERRS)) if (m.indexOf(k) !== -1) return ERRS[k];
  return 'Algo deu errado. Tente de novo em instantes.';
}

/* ---------------------------------------------------------------- estado */
let SERVERS = [];
let A = null;
const imageDraft = window.createChatAttachmentDraft({
  createURL: file => URL.createObjectURL(file),
  revokeURL: url => URL.revokeObjectURL(url),
  decode: async url => { const img = new Image(); img.src = url; await img.decode(); }
});
const documentDraftEnabled = C.ENVIRONMENT === 'preview' && C.DOCUMENT_DRAFT_ENABLED === true && !!window.SQ_DOCUMENT_DRAFT && !!window.SQ_DOCUMENT_POLICY;
const documentSendEnabled = documentDraftEnabled && C.DOCUMENT_SEND_ENABLED === true && typeof window.createDocumentSender === 'function';
const documentDraft = documentDraftEnabled ? window.SQ_DOCUMENT_DRAFT.createDocumentDraft(window.SQ_DOCUMENT_POLICY) : null;
let documentProgress = '';
async function documentRequest(path,body,extra={}) {
  const state=A,owner=myId(),key=A?curKey():'',generation=draftGeneration;
  const token=await freshToken();
  if (!token || !owner || A!==state || myId()!==owner || curKey()!==key || draftGeneration!==generation) throw Error('document_scope_changed');
  const response=await fetch(C.SUPABASE_URL+path,{method:'POST',headers:{apikey:C.SUPABASE_KEY,authorization:'Bearer '+token,'content-type':'application/json',...extra},body:extra['content-type']==='application/octet-stream'?body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(Error(result?.message||result?.error||'document_request_failed'),{status:response.status});
  return result;
}
const documentSender = documentSendEnabled ? window.createDocumentSender({
 reserve:args=>documentRequest('/rest/v1/rpc/reserve_chat_document',args),
 upload:(id,file)=>documentRequest('/functions/v1/chat-document-upload',file,{'content-type':'application/octet-stream','x-document-id':id}),
 publish:args=>documentRequest('/rest/v1/rpc/publish_chat_documents',args)
}) : null;
let draftScopeState = null, draftScopeOwner = '', draftScopeKey = '', imageProgress = '', draftGeneration = 0;
const uploadedDraftImages = new Map();
let pendingImagePublication = null, imageRetrySendId = null;
let uploadCleanupOwner = '', uploadCleanupAt = 0;
const ONLINE_MS = 150000;
const FIELDS = 'id,author_id,content,created_at,edited_at,attachment_path,attachment_alt,attachment_sensitivity,extra_attachments,thread_of';
const mapMsg = (r) => ({ id: r.id, from: r.author_id, text: r.content, at: r.created_at, edited: !!r.edited_at, img: r.attachment_path || '', alt: r.attachment_alt || '', sensitivity: r.attachment_sensitivity || 'none', extra: Array.isArray(r.extra_attachments) ? r.extra_attachments.slice(0,4) : [], thread: r.thread_of || null });
const ATT_URL_CACHE = new Map();
const ATT_URL_PENDING = new Map();
const ATT_IMAGE_SIZE = new Map();
let attachmentCacheScope = null, attachmentCacheEpoch = 0;
function clearAttachmentCache() {
  attachmentCacheEpoch++; ATT_URL_CACHE.clear(); ATT_URL_PENDING.clear(); ATT_IMAGE_SIZE.clear();
  IMAGE_VIEWER?.downloadController?.abort();
  IMAGE_VIEWER = null;
}
function syncAttachmentCacheScope() {
  const scope = JSON.stringify([myId(), A ? curKey() : '']);
  if (scope !== attachmentCacheScope) { clearAttachmentCache(); attachmentCacheScope = scope; }
}
let IMAGE_VIEWER = null, imageViewerRequest = 0;
function imageViewerHTML() {
  if (!IMAGE_VIEWER) return '';
  const z = IMAGE_VIEWER.zoom || 1;
  const {items,index} = IMAGE_VIEWER;
  const nav = items.length > 1 ? `<div class="img-lb-nav" role="group" aria-label="Navegação de imagens"><button type="button" id="img-lb-prev" data-act="image-prev" aria-label="Imagem anterior" ${index===0?'disabled':''}>‹</button><span class="img-lb-count" aria-live="polite">${index+1}/${items.length}</span><button type="button" id="img-lb-next" data-act="image-next" aria-label="Próxima imagem" ${index===items.length-1?'disabled':''}>›</button></div>` : '';
  return `<div class="img-lightbox" data-act="image-close" role="dialog" aria-modal="true" aria-label="Visualizador de imagem">
    ${nav}
    <button type="button" id="img-lb-download" class="img-lb-download" data-act="image-download" aria-label="Baixar imagem" ${IMAGE_VIEWER.downloading?'disabled':''}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></button>
    <button type="button" id="img-lb-close" class="img-lb-close" data-act="image-close" aria-label="Fechar imagem">${ic(D.close, 22, "currentColor", 2)}</button>
    <div class="img-lb-stage${z===1?' img-lb-fitted':''}" data-image-stage>
      <img class="img-lb-photo" src="${esc(IMAGE_VIEWER.src)}" alt="${esc(IMAGE_VIEWER.alt || 'Imagem ampliada')}" draggable="false" style="transform:scale(${z})">
    </div>
    <div class="img-lb-tools" role="toolbar" aria-label="Controles de zoom">
      <button type="button" data-act="image-zoom-out" aria-label="Diminuir zoom">−</button>
      <span>${Math.round(z * 100)}%</span>
      <button type="button" data-act="image-zoom-in" aria-label="Aumentar zoom">+</button>
      <button type="button" data-act="image-zoom-reset">Ajustar</button>
    </div>
  </div>`;
}
function imageZoom(delta) {
  if (!IMAGE_VIEWER) return;
  IMAGE_VIEWER.zoom = Math.max(0.5, Math.min(4, Math.round((IMAGE_VIEWER.zoom + delta) * 100) / 100));
  const img = document.querySelector('.img-lb-photo'), label = document.querySelector('.img-lb-tools span');
  if (img) img.style.transform = `scale(${IMAGE_VIEWER.zoom})`;
  document.querySelector('.img-lb-stage')?.classList.toggle('img-lb-fitted',IMAGE_VIEWER.zoom===1);
  if (label) label.textContent = Math.round(IMAGE_VIEWER.zoom * 100) + '%';
}
function imageViewerButtons(messageId) {
  return Array.from($root.querySelectorAll('[data-viewer-message][data-act="image-open"],[data-viewer-message][data-act="att-show"]')).filter(button=>button.dataset.viewerMessage===messageId);
}
async function openImageViewer(button) {
  const messageId=button.dataset.viewerMessage, path=button.dataset.attPath;
  const group=button.closest('.chat-image-gallery');
  // Hidden-by-preference images require their own explicit click.
  const buttons=group && button.dataset.act==='image-open' ? Array.from(group.querySelectorAll('[data-act="image-open"]')) : [button];
  const items=buttons.map(el=>({path:el.dataset.attPath,alt:el.dataset.alt||'Imagem enviada'})).slice(0,5);
  const index=items.findIndex(item=>item.path===path);
  if(index<0 || !messageId) return;
  const request=++imageViewerRequest, epoch=attachmentCacheEpoch;
  try {
    const src=await signedAttachmentUrl(path);
    if(request!==imageViewerRequest || epoch!==attachmentCacheEpoch || !button.isConnected) return;
    IMAGE_VIEWER={src,alt:items[index].alt,zoom:1,items,index,messageId,originPath:path,epoch,openAction:button.dataset.act};
    render();
    document.getElementById('img-lb-close')?.focus({preventScroll:true});
  } catch {
    if(request===imageViewerRequest && button.isConnected) toast('Não foi possível carregar esta imagem.');
  }
}
function closeImageViewer() {
  const viewer=IMAGE_VIEWER;
  imageViewerRequest++;
  viewer?.downloadController?.abort();
  IMAGE_VIEWER=null;
  render();
  if(viewer) imageViewerButtons(viewer.messageId).find(button=>button.dataset.attPath===viewer.originPath)?.focus({preventScroll:true});
}
function validateOpenImageViewer() {
  const viewer=IMAGE_VIEWER;
  if(!viewer) return;
  const item=viewer.items[viewer.index];
  if(viewer.epoch===attachmentCacheEpoch && imageViewerButtons(viewer.messageId).some(button=>button.dataset.attPath===item?.path && button.dataset.act===viewer.openAction)) return;
  viewer.downloadController?.abort();
  imageViewerRequest++;
  IMAGE_VIEWER=null;
  $root.querySelector('.img-lightbox')?.remove();
}
async function navigateImageViewer(delta) {
  const viewer=IMAGE_VIEWER;
  if(!viewer || viewer.busy) return;
  const index=viewer.index+delta, item=viewer.items[index];
  if(!item) return;
  const allowed=()=>imageViewerButtons(viewer.messageId).some(button=>button.dataset.act==='image-open' && button.dataset.attPath===item.path);
  if(!allowed()) { closeImageViewer(); return; }
  viewer.busy=true;
  viewer.downloadController?.abort();
  try {
    const src=await signedAttachmentUrl(item.path);
    if(IMAGE_VIEWER!==viewer || viewer.epoch!==attachmentCacheEpoch) return;
    if(!allowed()) { closeImageViewer(); return; }
    Object.assign(viewer,{src,alt:item.alt,index,zoom:1});
    render();
    if(!document.activeElement?.closest('.img-lightbox')) document.getElementById('img-lb-close')?.focus({preventScroll:true});
  } catch {
    if(IMAGE_VIEWER===viewer) toast('Não foi possível carregar esta imagem.');
  } finally { viewer.busy=false; }
}
async function downloadImageViewer() {
  const viewer=IMAGE_VIEWER, item=viewer?.items[viewer.index];
  if(!item || viewer.downloading) return;
  const allowed=()=>IMAGE_VIEWER===viewer && viewer.epoch===attachmentCacheEpoch && viewer.items[viewer.index]===item &&
    imageViewerButtons(viewer.messageId).some(button=>button.dataset.attPath===item.path && button.dataset.act===viewer.openAction);
  if(!allowed()) return;
  viewer.downloading=true;
  const control=document.getElementById('img-lb-download');
  if(control) control.disabled=true;
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),30000);
  viewer.downloadController=controller;
  try {
    const src=await signedAttachmentUrl(item.path);
    if(!allowed()) return;
    const url=new URL(src);
    if(url.origin!==new URL(C.SUPABASE_URL).origin || url.protocol!=='https:') throw new Error('invalid_attachment_origin');
    const response=await fetch(url.href,{credentials:'omit',redirect:'error',signal:controller.signal});
    const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
    const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(!response.ok || !Object.hasOwn(types,type) || Number(response.headers.get('content-length'))>15*1024*1024) throw new Error('invalid_attachment_download');
    const reader=response.body?.getReader();
    if(!reader) throw new Error('attachment_stream_unavailable');
    const chunks=[]; let size=0;
    try {
      for (;;) {
        const {done,value}=await reader.read();
        if(done) break;
        size+=value.byteLength;
        if(size>15*1024*1024 || !allowed()) { await reader.cancel(); throw new Error('attachment_download_cancelled'); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    if(!size || !allowed()) return;
    const blob=new Blob(chunks,{type});
    const objectUrl=URL.createObjectURL(blob), link=document.createElement('a');
    try {
      link.href=objectUrl; link.download='shiqi-imagem-'+String(viewer.messageId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64)+'-'+(viewer.index+1)+'.'+types[type];
      document.body.appendChild(link); link.click();
    } finally { link.remove(); setTimeout(()=>URL.revokeObjectURL(objectUrl),30000); }
  } catch {
    if(allowed() && !controller.signal.aborted) toast('Não foi possível baixar esta imagem. Tente novamente.');
    else if(allowed() && controller.signal.aborted && !viewer.busy) toast('Download interrompido. Tente novamente.');
  } finally {
    clearTimeout(timer); viewer.downloading=false; viewer.downloadController=null;
    if(IMAGE_VIEWER===viewer) { const button=document.getElementById('img-lb-download'); if(button) button.disabled=false; }
  }
}
async function signedAttachmentUrl(path) {
  if (!path || typeof path !== 'string' || !myId()) throw new Error('invalid_attachment_path');
  syncAttachmentCacheScope();
  const epoch = attachmentCacheEpoch, owner = myId();
  const cached = ATT_URL_CACHE.get(path);
  if (cached && cached.expiresAt > Date.now()) return cached.url;
  const pending = ATT_URL_PENDING.get(path);
  if (pending) return pending;
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  const request = (async () => {
    const result = await sb('/storage/v1/object/sign/attachments/' + encoded, { method:'POST',body:{expiresIn:3600} });
    if (epoch !== attachmentCacheEpoch || owner !== myId()) throw new Error('attachment_scope_changed');
    const signed = result && (result.signedURL || result.signedUrl);
    if (!signed || typeof signed !== 'string') throw new Error('attachment_signing_failed');
    const url = /^https:\/\//i.test(signed) ? signed : C.SUPABASE_URL.replace(/\/$/, '') + '/storage/v1' + (signed.startsWith('/') ? signed : '/' + signed);
    if (ATT_URL_CACHE.size >= 256 && !ATT_URL_CACHE.has(path)) ATT_URL_CACHE.delete(ATT_URL_CACHE.keys().next().value);
    ATT_URL_CACHE.set(path,{url,expiresAt:Date.now()+50*60*1000});
    return url;
  })();
  ATT_URL_PENDING.set(path,request);
  try { return await request; }
  finally { if (ATT_URL_PENDING.get(path) === request) ATT_URL_PENDING.delete(path); }
}
async function hydrateAttachmentImages(root = $root) {
  if (!root || !root.querySelectorAll) return;
  const nodes = Array.from(root.querySelectorAll('[data-att-path]'));
  for (const node of nodes) {
    const path = node.dataset.attPath;
    if (!path || node.dataset.attLoading === '1' || node.dataset.attReady === '1' || node.dataset.act === 'att-show') continue;
    node.dataset.attLoading = '1';
    signedAttachmentUrl(path).then((url) => {
      if (!node.isConnected) return;
      if (node.tagName === 'IMG') node.src = url;
      else if (node.tagName === 'A' || node.tagName === 'BUTTON') {
        node.dataset.src = url;
        const img = node.querySelector('img');
        if (img) img.src = url;
      }
      node.dataset.attReady = '1';
    }).catch(() => {
      if (!node.isConnected) return;
      node.dataset.attError = '1';
      if (node.tagName === 'IMG') node.alt = 'Não foi possível carregar esta imagem';
    }).finally(() => { if (node.isConnected) delete node.dataset.attLoading; });
  }
}
const mentionsMe = (text) => { const u = A && A.me && A.me.user; return !!u && new RegExp('(^|[^a-z0-9_])@' + u.replace(/[^a-z0-9_.]/gi, '') + '(?![a-z0-9_])', 'i').test(text || ''); };
/* Filtro local e conservador: vários links, encurtadores conhecidos ou isca promocional acompanhada de link. */
const SPAM_SHORTENER_RE = /(?:^|[\s(])(?:https?:\/\/)?(?:www\.)?(?:bit\.ly|tinyurl\.com|cutt\.ly|is\.gd|t\.co|lnkd\.in|ow\.ly|buff\.ly|rebrand\.ly|rb\.gy|tiny\.cc|shorturl\.at|soo\.gd|s\.id|short\.io)\//i;
const SPAM_BAIT_RE = /\b(?:ganhe|ganhar|pr[eê]mio|gr[aá]tis|clique\s+aqui|renda\s+garantida|dobr[ea]\s+seu\s+dinheiro|pix\s+gr[aá]tis|resgate\s+agora|confirme\s+sua\s+conta|verifique\s+sua\s+conta|senha\s+expirad[ao])\b/i;
function isSpam(m) {
  const lvl = window.SQ_SET ? window.SQ_SET.P('spam') : 'unknown';
  if (lvl === 'none' || !m || m.from === myId() || (A.spamOk && A.spamOk[m.id])) return false;
  if (lvl === 'unknown' && relOf(m.from) === 'friend') return false;
  const t = String(m.text || '');
  const links = t.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];
  return links.length >= 2 || SPAM_SHORTENER_RE.test(t) || (links.length === 1 && SPAM_BAIT_RE.test(t));
}
let inviteExpiryTimer = null, inviteExpiryAt = 0;
function scheduleInviteExpiry(expiresAt) {
  const at = Number(expiresAt);
  if (!Number.isFinite(at) || at <= Date.now() || inviteExpiryAt === at) return;
  clearTimeout(inviteExpiryTimer); inviteExpiryAt = at;
  inviteExpiryTimer = setTimeout(() => {
    inviteExpiryAt = 0;
    if (S.view === 'app' && A && A.channel) paintMsgs('keep');
  }, Math.min(2147483000, at - Date.now() + 100));
}
const MESSAGE_AGE = { userId: '', value: 'unknown', checked: false, pending: null };
function loadMessageAgeGroup() {
  const userId = myId();
  if (!userId) return Promise.resolve('unknown');
  if (MESSAGE_AGE.userId !== userId) {
    MESSAGE_AGE.userId = userId;
    MESSAGE_AGE.value = 'unknown';
    MESSAGE_AGE.checked = false;
    MESSAGE_AGE.pending = null;
  }
  if (MESSAGE_AGE.checked) return Promise.resolve(MESSAGE_AGE.value);
  if (!MESSAGE_AGE.pending) {
    MESSAGE_AGE.pending = rpc('my_age_group').then((value) => {
      if (MESSAGE_AGE.userId === userId) MESSAGE_AGE.value = ['adult', 'teen'].includes(String(value)) ? String(value) : 'unknown';
      return MESSAGE_AGE.userId === userId ? MESSAGE_AGE.value : 'unknown';
    }).catch(() => {
      if (MESSAGE_AGE.userId === userId) MESSAGE_AGE.value = 'unknown';
      return 'unknown';
    }).finally(() => {
      if (MESSAGE_AGE.userId === userId) {
        MESSAGE_AGE.checked = true;
        MESSAGE_AGE.pending = null;
        if (A && S.view === 'app' && A.channel) paintMsgs('keep');
      }
    });
  }
  return MESSAGE_AGE.pending;
}
function messageAgeGroup() {
  if (!MESSAGE_AGE.checked) void loadMessageAgeGroup();
  return MESSAGE_AGE.value;
}
function sensitiveImageMode(message) {
  const categories = String(message && message.sensitivity || 'none').split('+').filter(Boolean);
  if (!message || !message.img || !categories.some((value) => ['sexual', 'graphic'].includes(value))) return null;
  const ageRestricted = categories.includes('sexual') && messageAgeGroup() !== 'adult';
  if (ageRestricted) return { mode: 'block', ageRestricted: true, label: 'Conteúdo sexual adulto ocultado para esta conta' };

  const isServer = !!serverOfChan(curKey());
  const audience = isServer ? 'server' : relOf(message.from) === 'friend' ? 'dm_friends' : 'dm_others';
  const levels = [];
  const preference = (key) => window.SQ_SET ? window.SQ_SET.P(key) : 'block';
  if (categories.includes('sexual')) levels.push(preference('sx_' + audience) || 'block');
  if (categories.includes('graphic')) levels.push(preference('gr_' + audience) || 'block');
  const rank = { show: 0, blur: 1, block: 2 };
  const mode = levels.sort((left, right) => (rank[right] ?? 2) - (rank[left] ?? 2))[0] || 'show';
  return { mode: ['show', 'blur', 'block'].includes(mode) ? mode : 'block', ageRestricted: false,
    label: categories.includes('sexual') && categories.includes('graphic') ? 'Conteúdo sexual adulto e mídia gráfica' :
      categories.includes('sexual') ? 'Conteúdo sexual adulto' : 'Mídia gráfica' };
}
function safeGiphyUrl(value) {
  try {
    const url = new URL(String(value || ''));
    const hostAllowed = url.hostname === 'i.giphy.com' || /^media\d*\.giphy\.com$/i.test(url.hostname);
    return url.protocol === 'https:' && hostAllowed &&
      !url.username && !url.password && !url.port && url.pathname.startsWith('/media/') ? url.toString() : '';
  } catch (error) { return ''; }
}
function serverEmotes(s,force=false) {
  if(!s || !A) return [];
  const session=A;
  let cache=session.emoteCache;
  if(cache?.id!==s.id) cache=session.emoteCache={id:s.id,items:[]};
  if(force || (!cache.loading && (!cache.until || cache.until<Date.now()))){
    const request=cache.request=(cache.request||0)+1;
    cache.loading=true;
    rpc('list_server_emotes',{p_server:s.id}).then(items=>{
      if(request!==cache.request) return;
      cache.items=Array.isArray(items)?items:[];
      cache.failed=false;
    }).catch(()=>{
      if(request===cache.request){cache.items=[];cache.failed=true;}
    }).finally(()=>{
      if(request!==cache.request) return;
      cache.loading=false; cache.until=Date.now()+60000;
      if(A===session && A.emoteCache===cache && curServer()?.id===s.id) render();
    });
  }
  return cache.items;
}
function emoteImage(e,large=false){
  if(e.mime==='image/gif' && (SPV('play_gifs')===false || (e.kind==='sticker' && SPV('stickers')==='never'))) return ':'+esc(e.name)+':';
  return `<img class="server-emote${large?' large':''}" src="data:${esc(e.mime)};base64,${esc(e.data)}" alt=":${esc(e.name)}:" loading="lazy">`;
}
function emotePicker(kind){
  if(A.view!=='server') return '';
  return serverEmotes(curServer()).filter(e=>e.kind===kind).map(e=>
    `<button type="button" class="hov" data-act="${kind}" data-ch="${kind==='emoji'?':'+esc(e.name)+':':'custom-'+esc(e.id)}" aria-label="${esc(e.name)}">${emoteImage(e)}</button>`).join('');
}
function hookAvatar(h){
  return h.avatar?`<img class="hook-avatar" src="data:image/png;base64,${esc(h.avatar)}" alt="">`:esc(h.icon||'🔔');
}
async function prepareHookAvatar(input){
  const box=input.closest('.hook-config'),file=input.files[0];
  if(!file) return;
  const save=box.querySelector('[data-operation="configure"]');
  save.disabled=true;input.disabled=true;
  try{
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2097152) throw Error();
    const img=await createImageBitmap(file);
    const side=Math.min(img.width,img.height);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=64;
    canvas.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,64,64);
    img.close();
    box.dataset.avatar=canvas.toDataURL('image/png').split(',')[1];
    box.querySelector('.hook-preview').innerHTML=hookAvatar({avatar:box.dataset.avatar});
  }catch{toast('Use PNG, JPG ou WebP válido de até 2 MB.');}
  finally{input.disabled=false;save.disabled=false;input.value='';}
}
function chatHooks(key){
  const session=A;
  let cache=session.chatHooks;
  if(cache?.key!==key) cache=session.chatHooks={key,rows:[],next:0};
  if(Date.now()>=cache.next && !cache.loading && !document.hidden){
    cache.loading=true;
    rpc('channel_chat_hooks',{p_channel:key}).catch(()=>[]).then(result=>{
      cache.loading=false;cache.next=Date.now()+30000;
      if(A!==session||A.chatHooks!==cache||A.view!=='server'||A.channel!==key) return;
      const hooks=Array.isArray(result)?result:[];
      const signature=JSON.stringify(hooks);
      if(cache.signature===signature) return;
      cache.signature=signature;
      const had=cache.rows.length;
      cache.rows=hooks.flatMap(h=>h.events.map(e=>({hook:h,from:'hook-'+h.id,at:e.at,text:e.body})));
      if(had||cache.rows.length) paintMsgs();
    });
  }
  return cache.rows;
}
function showRules(s,voiceId=null,firstJoin=false) {
  if (!s?.policy?.pending && s?.verification?.pending) {
    A.modal={type:'verification',serverId:s.id,voiceId,firstJoin};
    render(); focusModal();
    return true;
  }
  if (!s?.policy?.pending) return false;
  A.modal={type:'rules',serverId:s.id,version:s.policy.version,voiceId,firstJoin};
  render(); focusModal();
  return true;
}
async function rulesAction(m,act) {
  const s=curServer();
  if (!s || m?.serverId!==s.id || m.busy) return;
  const accept=act==='rules-accept';
  if (accept ? m.type!=='rules' : m.section!=='guide' || !serverCan('manage_server',s)) return;
  const content=act==='rules-publish' ? $root.querySelector('[data-guide="policy"]').value.trim() : '';
  if (act==='rules-publish' && !content) return toast('Escreva as regras antes de publicar.');
  if (!accept && !window.confirm(content ? 'Publicar esta versão e exigir o aceite dos membros sujeitos às regras?' : 'Desativar a exigência de aceite para todos?')) return;
  m.busy=true; m.err='';
  try {
    const policy=await rpc(accept?'accept_server_rules':'publish_server_rules',accept ?
      {p_server:s.id,p_version:m.version} : {p_server:s.id,p_version:act==='rules-publish' && m.guideDraft?.policy!==undefined ? m.policyVersion : s.policy?.version || null,p_text:content});
    if (A?.modal!==m || curServer()?.id!==s.id) return;
    curServer().policy=policy;
    if (accept) {
      A.modal=null; render(); toast('Regras aceitas');
      if (m.voiceId && curServer().voice.some(c=>c.id===m.voiceId)) {
        A.vpage=m.voiceId; render(); await voiceJoin(m.voiceId);
      } else if (m.firstJoin && curServer().guide?.welcome) {
        A.modal={type:'welcome',serverId:s.id}; render(); focusModal();
      }
    } else {
      if (m.guideDraft) delete m.guideDraft.policy;
      toast(content?'Regras publicadas':'Aceite desativado');
    }
  } catch(e) {
    m.err=errText(e);
    if (String(e.message).includes('rules_changed')) await loadWorld(()=>{});
  } finally { m.busy=false; if (A?.modal===m) render(); }
}
const verificationLevels=['Desativado','Básico','Moderado','Alto'];
function verificationSettings(m,s) {
  const current=s.verification?.level ?? 0;
  return `<section class="community-guide rules-config">
    <h4>Verificação de novos membros · ${verificationLevels[current]}</h4>
    <p class="mnote">Aplica-se a quem entrar após a ativação. A leitura continua disponível. O envio de mensagens e a entrada em chamadas dependem dos requisitos do nível escolhido.</p>
    <label class="mf">Nível de verificação<select data-guide="verification">
      ${verificationLevels.map((label,i)=>`<option value="${i}" ${Number(m.guideDraft?.verification ?? current)===i?'selected':''}>${label}</option>`).join('')}
    </select></label>
    <ul class="verification-levels">
      <li><b>Básico</b> exige e-mail confirmado.</li>
      <li><b>Moderado</b> também exige uma conta criada há pelo menos 5 minutos.</li>
      <li><b>Alto</b> acrescenta 10 minutos de permanência no servidor.</li>
    </ul>
    <button type="button" class="mbtn" data-act="verification-save">Salvar verificação</button>
  </section>`;
}
async function verificationAction(m,save) {
  const s=curServer();
  if (!s || m?.serverId!==s.id || m.busy) return;
  if (save ? m.section!=='guide' || !serverCan('manage_server',s) : m.type!=='verification') return;
  const level=save ? Number($root.querySelector('[data-guide="verification"]').value) : null;
  m.busy=true; m.err='';
  try {
    const states=await rpc(save?'set_server_verification':'my_server_verification',save?{p_server:s.id,p_level:level}:{});
    if (A?.modal!==m || curServer()?.id!==s.id) return;
    const state=states[s.id] || null;
    curServer().verification=state;
    if (save) {
      if (m.guideDraft) delete m.guideDraft.verification;
      toast('Verificação atualizada');
    } else if (!state?.pending) {
      A.modal=null; render();
      if (showRules(curServer(),m.voiceId,m.firstJoin)) return;
      toast('Requisitos atendidos');
      if (m.voiceId && curServer().voice.some(c=>c.id===m.voiceId)) {
        A.vpage=m.voiceId; render(); await voiceJoin(m.voiceId);
      } else if (m.firstJoin && curServer().guide?.welcome) {
        A.modal={type:'welcome',serverId:s.id}; render(); focusModal();
      }
    }
  } catch(e) { m.err=errText(e); }
  finally { m.busy=false; if (A?.modal===m) render(); }
}
function welcomeSample(m,s) {
  const welcome=(m.guideDraft?.welcome ?? s.guide?.welcome ?? '').trim();
  if(!welcome) return '';
  const id=m.guideDraft?.start ?? s.guide?.start;
  const channel=s.text.find(c=>c.id===id);
  return `<small>Prévia de boas-vindas</small><b>${esc(s.name)}</b><p>${esc(welcome)}</p>
    ${channel?`<span>Comece por #${esc(channel.name)}</span>`:''}`;
}
function communityHTML(m,s) {
  if (!serverCan('manage_server',s)) return '';
  const active = !!s.guide;
  const picker = (key,label) => `<label class="mf">${label}
    <select data-guide="${key}"><option value="">Selecione um canal</option>
    ${s.text.map(c => `<option value="${esc(c.id)}" ${(m.guideDraft?.[key] ?? s.guide?.[key]) === c.id ? 'selected' : ''}># ${esc(c.name)}</option>`).join('')}</select></label>`;
  return `<h3>Comunidade</h3>
    <p class="mnote">Mostre os atalhos de regras e anúncios acima dos canais. Cada membro verá apenas os canais que pode acessar.</p>
    <section class="community-guide">
      <h4 role="status">${active ? 'Comunidade ativa' : 'Comunidade desativada'}</h4>
      <p class="mnote">A visibilidade do servidor e as permissões permanecem iguais. Você pode usar o mesmo canal para os dois atalhos.</p>
      <div class="srv-admin-filters">${picker('rules','Canal de regras')}${picker('news','Canal de anúncios')}</div>
      <label class="mf">Boas-vindas (opcional)
        <textarea data-guide="welcome" maxlength="500" rows="4" placeholder="Conte aos novos membros por onde começar.">${esc(m.guideDraft?.welcome ?? s.guide?.welcome ?? '')}</textarea>
      </label>
      ${picker('start','Canal recomendado (opcional)')}
      <aside class="welcome-sample">${welcomeSample(m,s)}</aside>
      <p class="mnote">Preencha a mensagem para exibir as boas-vindas na entrada. Convites de voz abrem a chamada diretamente.</p>
      <p class="mnote">${s.text.length ? 'Excluir um canal escolhido desativa os atalhos.' : 'Crie um canal de texto para começar.'}</p>
      <div class="guide-actions"><button type="button" class="mbtn" data-act="guide-save" ${m.busy || !s.text.length ? 'disabled' : ''}>${active ? 'Salvar comunidade' : 'Ativar comunidade'}</button>
      ${active ? '<button type="button" class="mbtn ghost" data-act="guide-off">Desativar comunidade</button>' : ''}</div>
    </section>
    <section class="community-guide rules-config">
      <h4>Aceite das regras · ${s.policy ? 'Ativo' : 'Desativado'}</h4>
      <p class="mnote">Quem entrar após a ativação poderá ler os canais disponíveis. Para enviar mensagens e entrar em chamadas, será necessário aceitar esta versão. Alterar o texto exige novo aceite desse grupo.</p>
      <label class="mf">Regras do servidor<textarea data-guide="policy" maxlength="2000" rows="5" placeholder="Descreva o que todos devem respeitar.">${esc(m.guideDraft?.policy ?? s.policy?.text ?? '')}</textarea></label>
      <p class="mnote">O aceite funciona independentemente dos atalhos da comunidade. Use o botão abaixo para publicar as regras.</p>
      <div class="guide-actions"><button type="button" class="mbtn" data-act="rules-publish">Publicar regras</button>
      ${s.policy ? '<button type="button" class="mbtn ghost" data-act="rules-off">Desativar aceite</button>' : ''}</div>
    </section>${verificationSettings(m,s)}`;
}
async function saveGuide(m,enable) {
  const s=curServer();
  if (!s || m?.section!=='guide' || m.serverId!==s.id || m.busy || !serverCan('manage_server',s)) return;
  const rules=$root.querySelector('[data-guide="rules"]').value;
  const news=$root.querySelector('[data-guide="news"]').value;
  if (enable && (!rules || !news)) return toast('Escolha os canais de regras e anúncios.');
  m.busy=true; m.err='';
  try {
    const welcome=$root.querySelector('[data-guide="welcome"]').value.trim();
    const start=$root.querySelector('[data-guide="start"]').value || null;
    const result=await rpc('save_community_welcome',{p_server:s.id,p_rules:enable?rules:null,p_news:enable?news:null,
      p_welcome:enable?welcome:'',p_start:enable?start:null});
    if (A?.modal!==m || curServer()?.id!==s.id) return;
    curServer().guide=result;
    if (m.guideDraft) {
      for (const key of ['rules','news','welcome','start']) delete m.guideDraft[key];
    }
    toast(enable?'Comunidade atualizada':'Comunidade desativada');
  } catch(e) { m.err=errText(e); }
  finally { m.busy=false; if (A?.modal===m) render(); }
}
function welcomeBody(s) {
  const seen=new Set();
  const links=[['rules','Regras'],['news','Anúncios'],['start','Comece aqui']].map(([key,label])=>{
    const channel=s.text.find(c=>c.id===s.guide[key]);
    if (!channel || seen.has(channel.id)) return '';
    seen.add(channel.id);
    return `<button type="button" data-act="welcome-channel" data-id="${esc(channel.id)}">
      <strong>${label}</strong><span># ${esc(channel.name)}</span></button>`;
  }).join('');
  return `<section class="welcome-card"><h3>${esc(s.name)}</h3>
    <p>${esc(s.guide.welcome || 'Conheça os canais da comunidade.')}</p>${links}</section>`;
}
function communityLinks(s) {
  if (!s.guide) return '';
  const welcome=s.guide.welcome || s.guide.start ?
    `<button type="button" class="cn" data-act="community-welcome">${ic(D.users,20)}<span>Boas-vindas</span></button>` : '';
  return welcome + [['rules','Regras',D.shield],['news','Anúncios',D.spark]].map(([key,label,icon])=>{
    const c=s.text.find(c=>c.id===s.guide[key]);
    return c ? `<button type="button" class="cn" data-act="chan" data-id="${esc(c.id)}" title="# ${esc(c.name)}">${ic(icon,20)}<span>${label}</span></button>` : '';
  }).join('');
}
const appCatalog = [
  {key:'welcome',name:'Guia da comunidade',group:'Comunidade',command:'!guia',icon:'users',
    desc:'Apresente os canais e as regras a quem acabou de chegar.',reply:'Boas-vindas! Veja as regras e os anúncios nos atalhos do servidor.'},
  {key:'help',name:'Central de ajuda',group:'Suporte',command:'!ajuda',icon:'shield',
    desc:'Explique onde pedir ajuda e como falar com a equipe.',reply:'Precisa de ajuda? Descreva sua dúvida para a equipe sem compartilhar dados pessoais.'},
  {key:'agenda',name:'Agenda do servidor',group:'Comunidade',command:'!agenda',icon:'calendar',
    desc:'Mostre até três próximos eventos em ordem de início, no horário de Brasília.',reply:'Abra Eventos na barra lateral para ver os próximos encontros e confirmar sua presença.'},
  {key:'team',name:'Encontro de jogadores',group:'Jogos',command:'!grupo',icon:'spark',
    desc:'Oriente quem procura companhia para jogar.',reply:'Procurando grupo? Informe o jogo, a plataforma e o horário em que você pode jogar.'}
];
function directoryHTML(m,s) {
  if (!serverCan('manage_server',s) || m.serverId!==s.id) return '';
  if (!m.installed) return m.busy ? '<p role="status">Consultando aplicativos…</p>' :
    '<button class="mbtn" type="button" data-act="directory-retry">Tentar novamente</button>';
  const fold=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const cards=appCatalog.map(a=>{
    const bot=m.installed[a.key];
    const label=bot ? (bot.enabled?'Ativo':'Suspenso') : a.group;
    const command=bot?.command || a.command;
    const channel=s.text.find(c=>c.id===bot?.channel);
    const open=m.appKey===a.key;
    return `<article class="directory-item" data-search="${esc(fold([a.name,a.group,command,bot?.name||''].join(' ')))}" data-group="${a.group}" data-installed="${!!bot}">
      <div class="directory-top"><span class="directory-icon">${ic(D[a.icon],22,'currentColor')}</span>
        <small>${label}</small></div>
      <h4>${a.name}</h4><p>${a.desc}</p>
      <button type="button" class="directory-more" data-act="directory-details" data-key="${a.key}" aria-expanded="${open}">
        <code>${esc(command)}</code>${open?'Fechar':bot?'Gerenciar':'Ver detalhes'} ${ic(open?D.down:D.chevR,14,'currentColor')}</button>
      ${open ? `<div class="directory-detail">
        ${bot ? `<b>${esc(bot.name)} · ${channel?'# '+esc(channel.name):'Canal indisponível'}</b><p>${esc(bot.reply)}</p>
          <button type="button" class="mbtn" data-act="directory-manage" data-section="bots">Editar em Bots</button>
          <button type="button" class="mbtn ghost" data-act="directory-remove" data-key="${a.key}">Remover app</button>` :
        `<label class="mf">Canal de texto<select data-directory-channel>
          <option value="">Escolha um canal</option>${s.text.map(c=>`<option value="${esc(c.id)}" ${m.appDraft?.channel===c.id?'selected':''}># ${esc(c.name)}</option>`).join('')}</select></label>
        <label class="mf">${a.key==='agenda'?'Mensagem antes da agenda':'Resposta ao comando'}<textarea rows="4" maxlength="500" data-directory-reply>${esc(m.appDraft?.reply ?? a.reply)}</textarea></label>
        <p><b>Permissões</b></p>
        <p>O bot identifica o comando exato e responde apenas no canal escolhido. Guarda as 10 respostas mais recentes e não envia dados a terceiros.</p>
        <p>Usa uma das 10 vagas de bots do servidor.</p>
        <button type="button" class="mbtn" data-act="directory-install" data-key="${a.key}" ${!s.text.length||m.busy?'disabled':''}>Autorizar e ativar</button>`}
      </div>` : ''}
    </article>`;
  }).join('');
  return `<section class="app-directory"><h3>Diretório de aplicativos</h3>
    <p class="mnote">Bots de comandos da Shiqi para ${esc(s.name)}. ${Object.keys(m.installed).length} de ${appCatalog.length} instalados.</p>
    <div class="directory-filters">
      <label class="mf">Buscar<input type="search" data-directory-query value="${esc(m.appQuery||'')}" placeholder="Nome ou comando"></label>
      <label class="mf">Categoria<select data-directory-filter>${['Todos','Instalados','Comunidade','Suporte','Jogos'].map(x=>`<option ${m.appGroup===x?'selected':''}>${x}</option>`).join('')}</select></label>
    </div>
    <div class="directory-grid">${cards}</div>
    <p role="status" data-directory-empty hidden>Nenhum aplicativo encontrado. Revise a busca ou a categoria.</p>
    <div class="guide-actions"><button type="button" class="mbtn ghost" data-act="directory-manage" data-section="bots">Gerenciar bots</button>
    <button type="button" class="mbtn ghost" data-act="directory-manage" data-section="hooks">Gerenciar webhooks</button></div></section>`;
}
function filterDirectory(m) {
  const query=(m.appQuery||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  let count=0;
  for(const card of $root.querySelectorAll('.directory-item')) {
    const match=!m.appGroup || m.appGroup==='Todos' || m.appGroup===card.dataset.group ||
      (m.appGroup==='Instalados' && card.dataset.installed==='true');
    card.hidden=!match || !card.dataset.search.includes(query);
    if(!card.hidden) count++;
  }
  const empty=$root.querySelector('[data-directory-empty]');
  if(empty) empty.hidden=count>0;
}
async function directoryAction(m,op,el) {
  const s=curServer();
  if (!s || m?.section!=='directory' || s.id!==m.serverId || m.busy || !serverCan('manage_server',s)) return;
  const args={p_server:s.id,p_action:op};
  if(op!=='list') {
    const app=appCatalog.find(a=>a.key===el.dataset.key);
    if(!app || m.appKey!==app.key) return;
    args.p_key=app.key;
    if(op==='install') {
      const box=el.closest('.directory-item');
      args.p_channel=box.querySelector('[data-directory-channel]').value;
      args.p_reply=box.querySelector('[data-directory-reply]').value.trim();
      if(!args.p_channel || !args.p_reply) return toast('Escolha o canal e preencha a resposta.');
    } else {
      args.p_id=m.installed[app.key]?.id;
      if(!args.p_id || !window.confirm('Remover '+app.name+' e suas respostas recentes deste servidor?')) return;
    }
  }
  m.busy=true; m.err=''; render();
  try {
    const items=await rpc('server_app_directory',args);
    if(A?.modal!==m) return;
    m.installed=items;
    if(op!=='list') {
      m.appDraft=null; m.appKey=null; A.chatHooks=null;
      toast(op==='install'?'Aplicativo ativado':'Aplicativo removido');
    }
  } catch(e) {m.err=errText(e);}
  finally {m.busy=false;if(A?.modal===m) render();}
}

const botActions={create:'Criar bot',edit:'Salvar e suspender',enable:'Ativar',pause:'Suspender',delete:'Excluir'};
function botsHTML(m,s){
  if(!serverCan('manage_server',s)||m.serverId!==s.id) return '';
  const button=(action,b)=>`<button type="button" class="mbtn ${b?'ghost':''}" data-act="bot-action" data-op="${action}" data-id="${esc(b?.id||'')}" ${m.busy?'disabled':''}>${botActions[action]}</button>`;
  const editor=b=>`<details class="hook-help bot-editor"><summary>${b?'Editar bot':'Adicionar bot'}</summary>
    <div class="srv-admin-filters">
    <label class="mf">Nome<input data-b-name maxlength="32" value="${esc(b?.name||'')}" placeholder="Guia"></label>
    <label class="mf">Comando<input data-b-command maxlength="25" value="${esc(b?.command||'')}" placeholder="!regras"></label>
    <label class="mf">Canal de texto<select data-b-channel><option value="">Selecione</option>${s.text.map(c=>`<option value="${esc(c.id)}" ${b?.channel===c.id?'selected':''}># ${esc(c.name)}</option>`).join('')}</select></label>
    </div><label class="mf">Resposta<textarea maxlength="500" data-b-reply rows="3">${esc(b?.reply||'')}</textarea></label>
    ${b?'<p>Salvar suspende o bot e limpa suas respostas anteriores.</p>':''}${button(b?'edit':'create',b)}</details>`;
  return `<h3>Bots de comandos</h3><p class="mnote">Cada bot responde apenas ao comando exato no canal escolhido. Até 10 bots por servidor, com intervalo de 10 segundos e 10 respostas recentes por bot.</p>
    ${m.bots?editor(null):'<p role="status">Carregando…</p>'}
    ${(m.bots||[]).map(b=>`<div class="srv-admin-row"><strong>🤖 ${esc(b.name)} · Bot<small>${b.enabled?'Ativo':'Suspenso'} · ${esc(b.command)} · # ${esc(s.text.find(c=>c.id===b.channel)?.name||'Indisponível')}</small></strong>
    ${button(b.enabled?'pause':'enable',b)}${button('delete',b)}${editor(b)}</div>`).join('')}`;
}
async function botAction(m,op,el){
  const s=curServer();
  if(!s||m?.section!=='bots'||s.id!==m.serverId||m.busy||!serverCan('manage_server',s)) return;
  const data={id:el?.dataset.id||null},box=el?.closest('.bot-editor');
  if(box){
    for(const k of ['name','channel','command','reply']) data[k]=box.querySelector('[data-b-'+k+']').value.trim();
    data.command=data.command.toLowerCase();
    if(!data.channel||!data.reply||data.name.length<2||!/^![a-z0-9_]{2,24}$/.test(data.command)) return toast('Preencha os campos e use um comando como !regras.');
    if(m.bots.some(b=>b.id!==data.id&&b.channel===data.channel&&b.command===data.command)) return toast('Comando já usado neste canal.');
    if(op==='create'&&m.bots.length>=10) return toast('Limite de 10 bots por servidor.');
  }
  if(op==='delete'&&!window.confirm('Excluir o bot e suas respostas recentes?')) return;
  m.busy=true;m.err='';
  try{
    const result=await rpc('command_bots_admin',{p_server:s.id,p_action:op,p_data:data});
    if(A?.modal===m){
      m.bots=result||[]; A.chatHooks=null;
      if(op==='create'||op==='edit') toast('Bot salvo. Ative para responder.');
    }
  }catch(e){m.err=errText(e);}
  finally{m.busy=false;if(A?.modal===m)render();}
}
const hookLabels={configure:'Salvar destino',create:'Criar webhook',pause:'Pausar',resume:'Reativar',rotate:'Trocar chave',delete:'Excluir',list:'Atualizar'};
function hooksHTML(m,s){
  if(!serverCan('manage_server',s)||m.serverId!==s.id) return '';
  const button=(action,id='')=>`<button type="button" class="mbtn ${action==='create'?'':'ghost'}" data-act="hook-action" data-operation="${action}" data-id="${esc(id)}" ${m.busy?'disabled':''}>${hookLabels[action]}</button>`;
  return `<h3>Integrações</h3><p class="mnote">Novos webhooks são privados. Escolha um canal para mostrar as próximas entregas aos leitores dele. Cada webhook mantém os 10 últimos eventos. Não envie dados sensíveis.</p>
    <details class="hook-help"><summary>Como enviar eventos</summary>
    <p>Envie um POST com Content-Type application/json e o cabeçalho apikey indicado abaixo. Use a chave secreta somente no corpo, em um serviço de confiança.</p>
    <code>${esc(C.SUPABASE_URL)}/rest/v1/rpc/receive_server_hook</code>
    <code>apikey: ${esc(C.SUPABASE_KEY)}</code>
    <code>{"p_token":"SUA_CHAVE_SECRETA","p_text":"Teste"}</code>
    <p>Até 1.000 caracteres por evento e um envio a cada 5 segundos. Clique em Atualizar para consultar as entregas.</p></details>
    ${m.hookSecret?`<div class="ch-warning"><b>Chave de ${esc(m.hookTitle)}</b><p>Guarde agora. Não será possível consultá-la novamente.</p>
    <code class="hook-secret">${esc(m.hookSecret)}</code><button type="button" class="mbtn" data-act="hook-hide">Já guardei</button></div>`:''}
    <div class="mf"><label for="hook-name">Nome do webhook</label><input id="hook-name" maxlength="40" placeholder="Ex.: Avisos de eventos" data-app-bind="m:hookName" value="${esc(m.hookName||'')}" ${m.busy?'disabled':''}></div>
    <div class="invite-tools">${button('create')}${button('list')}</div>
    ${m.busy?'<p role="status">Atualizando…</p>':''}
    ${(m.hooks||[]).map(h=>`<div class="srv-admin-row"><strong>${hookAvatar(h)} ${esc(h.name)}<small>${h.channel_id?'# '+esc(s.text.find(c=>c.id===h.channel_id)?.name||'Canal restrito'):'Só gestores'} · ${h.enabled?'Ativo':'Pausado'}</small></strong>
    ${button(h.enabled?'pause':'resume',h.id)}${button('rotate',h.id)}${button('delete',h.id)}
    <details class="hook-help hook-config"><summary>Nome, ícone e destino</summary>
      <div class="srv-admin-filters">
      <label class="mf">Nome<input maxlength="40" data-hook-name value="${esc(h.name)}"></label>
      <label class="mf">Ícone<select data-hook-icon>${['🔔','🎮','📢','🤖','📅','⚙️'].map(i=>`<option ${i===h.icon?'selected':''}>${i}</option>`).join('')}</select></label>
      <label class="mf">Destino<select data-hook-channel><option value="">Só gestores</option>
      ${s.text.map(c=>`<option value="${esc(c.id)}" ${c.id===h.channel_id?'selected':''}># ${esc(c.name)}</option>`).join('')}</select></label></div>
      <div class="hook-picture"><span class="hook-preview">${hookAvatar(h)}</span>
      <label>Avatar · PNG, JPG ou WebP até 2 MB<input type="file" data-hook-file accept="image/png,image/jpeg,image/webp"></label>
      <button type="button" class="mbtn ghost" data-act="hook-reset-avatar">Usar ícone</button></div>
      <label class="hook-opt"><input type="checkbox" data-hook-chat ${h.chat&&h.channel_id?'checked':''}> Mostrar entregas no chat</label>
      <p>Ao ativar, só novas entregas aparecem na conversa, até 10 por integração. Desativar remove esses itens do chat.</p>
      <p>Trocar de destino retira as entregas do canal anterior. Apenas novas entregas aparecem no novo canal.</p>
      ${button('configure',h.id)}</details>
    <details class="hook-help"><summary>Entregas recentes (${h.events.length})</summary>
    ${h.events.map(e=>`<p><small>${serverAuditDate(e.at)}</small>${esc(e.body)}</p>`).join('')||'Nenhuma entrega.'}</details></div>`).join('')||(!m.busy&&!m.err?'<p>Nenhum webhook criado.</p>':'')}`;
}
async function hookAction(m,action,id,el){
  const s=curServer();
  if(!s||m?.section!=='hooks'||m.serverId!==s.id||m.busy||!serverCan('manage_server',s)) return;
  const name=(m.hookName||'').trim(),item=m.hooks?.find(h=>h.id===id);
  if(action==='create' && (name.length<2||m.hooks?.some(h=>h.name===name))) return modalErr('Escolha um nome disponível com pelo menos 2 caracteres.');
  if(action==='create' && m.hooks?.length>=10) return modalErr('Limite de 10 webhooks por servidor.');
  if(['delete','rotate'].includes(action)&&(!item||!window.confirm(hookLabels[action]+' — '+item.name+'? A chave anterior deixará de funcionar.'+(action==='delete'?' O histórico será apagado.':'')))) return;
  let config;
  if(action==='configure'){
    const box=el.closest('.hook-config');
    config={p_server:s.id,p_id:id,p_avatar:box.dataset.avatar??null,p_chat:box.querySelector('[data-hook-chat]').checked,p_channel:box.querySelector('[data-hook-channel]').value||null,
      p_icon:box.querySelector('[data-hook-icon]').value,p_name:box.querySelector('[data-hook-name]').value.trim()};
    if(config.p_chat&&!config.p_channel) return toast('Selecione um canal de texto ou desative a exibição no chat.');
    if(config.p_name.length<2) return modalErr('Informe pelo menos dois caracteres.');
    if(config.p_channel && (config.p_channel!==item.channel_id || (config.p_chat&&!item.chat)) && !window.confirm('Compartilhar as próximas entregas com todos que leem este canal?')) return;
  }
  if(m.hookSecret && action!=='list' && !window.confirm('A chave exibida será ocultada. Continuar?')) return;
  m.busy=true;m.err='';render();
  try{
    if(config){
      await rpc('configure_server_hook',config);
      A.chatHooks=null; m.hookSecret=null; toast('Integração atualizada');
    } else if(action!=='list'){
      const result=await rpc('server_hooks_admin',{p_server:s.id,p_action:action,p_id:id||null,p_name:action==='create'?name:null});
      if(action==='delete') A.chatHooks=null;
      m.hookSecret=result.secret;m.hookTitle=item?.name||name;
      if(action==='create') m.hookName='';
      m.hooks=null;
    }
    m.hooks=await rpc('server_hooks_admin',{p_server:s.id,p_action:'list'});
  }catch(e){m.err=errText(e);}
  finally{m.busy=false;if(A?.modal===m)render();}
}
function emoteSettings(m,s){
  const items=serverEmotes(s);
  if(A.emoteCache.loading) return '<h3>Emojis e figurinhas</h3><p role="status">Carregando…</p>';
  return `<h3>Emojis e figurinhas</h3><p class="mnote">PNG, WebP ou GIF de até 128 KB. Use de 2 a 24 letras sem acentos, números ou sublinhados.</p>
    <div class="srv-admin-filters"><div class="mf"><label for="emote-name">Nome</label><input id="emote-name" maxlength="24" placeholder="Ex.: festa" data-app-bind="m:emoteName" value="${esc(m.emoteName||'')}"></div>
    <div class="mf"><label for="emote-kind">Tipo</label><select id="emote-kind" data-app-bind="m:emoteKind"><option value="emoji">Emoji</option><option value="sticker" ${m.emoteKind==='sticker'?'selected':''}>Figurinha</option></select></div></div>
    <label class="mbtn emote-upload">${m.busy?'Enviando…':'Enviar imagem'}<input type="file" id="emote-file" accept="image/png,image/gif,image/webp" ${m.busy?'disabled':''}></label>
    ${A.emoteCache.failed?'<p role="alert">Não foi possível carregar os itens. <button type="button" data-act="emote-retry">Tentar novamente</button></p>':['emoji','sticker'].map(kind=>{
      const rows=items.filter(e=>e.kind===kind);
      return `<h4>${kind==='emoji'?'Emojis':'Figurinhas'} · ${rows.length} / ${kind==='emoji'?20:10}</h4>
        ${rows.map(e=>`<div class="srv-admin-row emote-row">${emoteImage(e)}<strong>${esc(e.name)}</strong><button type="button" class="mbtn ghost" data-act="emote-delete" data-id="${esc(e.id)}" ${m.busy?'disabled':''}>Excluir</button></div>`).join('')||'<p class="mnote">Nenhum item adicionado.</p>'}`;
    }).join('')}`;
}
async function changeEmote(file,id){
  const m=A.modal,s=curServer();
  if(m?.section!=='emotes'||m.busy||s?.id!==m.serverId||!serverCan('manage_server',s)) return;
  let data={id};
  if(file){
    const name=(m.emoteName||'').trim().toLowerCase(),kind=m.emoteKind||'emoji';
    if(!/^[a-z0-9_]{2,24}$/.test(name)) return modalErr('Informe um nome válido antes de enviar.');
    if(!['image/png','image/webp','image/gif'].includes(file.type)||file.size>131072) return modalErr('Use PNG, WebP ou GIF de até 128 KB.');
    if(serverEmotes(s).some(e=>e.kind===kind&&e.name===name)) return modalErr('Este nome já está em uso.');
    data={name,kind,mime:file.type};
  }else{
    const item=serverEmotes(s).find(e=>e.id===id);
    if(!item||!window.confirm('Excluir “'+item.name+'” deste servidor?')) return;
  }
  m.busy=true;m.err='';render();
  try{
    if(file){
      const image=await createImageBitmap(file);
      image.close();
      data.data=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.onerror=reject;reader.readAsDataURL(file);
      });
    }
    await rpc('manage_server_emote',{p_server:s.id,p_action:file?'add':'delete',p_data:data});
    if(A.modal===m){m.emoteName='';serverEmotes(s,true);toast(file?'Imagem adicionada':'Item excluído');}
  }catch(e){m.err=e.name==='InvalidStateError'?'Não foi possível abrir a imagem.':errText(e);}
  finally{m.busy=false;if(A.modal===m)render();}
}
function msgBody(m) {
  if(!m.img && A?.view==='server' && /^::sticker::custom-/.test(m.text||'')){
    const item=serverEmotes(curServer()).find(e=>e.kind==='sticker' && '::sticker::custom-'+e.id===m.text);
    return item?emoteImage(item,true):'Figurinha indisponível';
  }
  if (!m.img && /^::gif::/.test(m.text || '')) {
    let gif = {};
    try { gif = JSON.parse(String(m.text).slice(7)); } catch (error) { return '<span class="spamn">GIF inválido.</span>'; }
    const animated = safeGiphyUrl(gif.url), still = safeGiphyUrl(gif.still_url) || animated;
    if (!animated) return '<span class="spamn">GIF indisponível.</span>';
    const src = SPV('play_gifs') === false ? still : animated;
    return `<a class="gif-message-link" href="${esc(animated)}" target="_blank" rel="noopener noreferrer nofollow"><img class="gif-message" src="${esc(src)}" alt="GIF enviado" loading="lazy" decoding="async"></a>`;
  }
  if (!m.img && /^::sticker::/.test(m.text || '')) { const st = SPV('stickers', 'always'); return `<span class="stk ${st === 'never' ? 'still' : st === 'hover' ? 'hv' : 'an'}" role="img" aria-label="Figurinha">${esc(m.text.slice(11))}</span>`; }
  if (isSpam(m)) return `<span class="spamn">Mensagem filtrada como possível spam. <button type="button" class="lnk" data-act="spam-show" data-id="${esc(String(m.id))}">Mostrar mesmo assim</button></span>`;
  const me = A && A.me && A.me.user ? A.me.user.toLowerCase() : '';
  if (!m.img && /^::server-invite::/.test(m.text || '')) {
    let invite = null; try { invite = JSON.parse(String(m.text).slice(17)); } catch (e) { return '<span class="spamn">Convite inválido.</span>'; }
    const expired = !!invite.expiresAt && Date.now() >= Number(invite.expiresAt);
    if (invite.expiresAt && !expired) scheduleInviteExpiry(invite.expiresAt);
    const server = SERVERS.find((x) => x.id === invite.serverId);
    return `<div class="server-invite-card">
      <a class="server-invite-url" href="${esc(inviteLink(invite.code))}" target="_blank" rel="noopener noreferrer">${esc(inviteLink(invite.code))}</a>
      <div class="server-invite-preview"><div class="server-invite-banner"></div><div class="server-invite-avatar">${esc((invite.serverName || 'S').slice(0,1).toUpperCase())}</div><div class="server-invite-details"><b>${esc(invite.serverName || 'Servidor')}</b><small>Convite de servidor Shiqi</small><span>${expired ? 'Convite expirado' : 'Convite válido'}</span></div><button type="button" class="server-invite-join" data-act="invite-join" data-code="${esc(invite.code)}" ${expired ? 'disabled' : ''}>${expired ? 'Convite expirado' : 'Juntar-se'}</button></div>
    </div>`;
  }
  let t = m.img && m.text === '📷 Imagem' ? '' : esc(m.text);
  const SPV2 = (k) => (window.SQ_SET ? window.SQ_SET.P(k) : undefined);
  // links clicáveis (só http/https) e, se ligado, um selo com o endereço do site
  t = t.replace(/(https?:\/\/[^\s<]+)/g, (u) => { let host = ''; try { host = new URL(u.replace(/&amp;/g, '&')).hostname.replace(/^www\./, ''); } catch (e) { return u; } return `<a class="lk" href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>${SPV2('msg_links') !== false && SPV2('msg_attach') !== false ? `<span class="lkchip" title="${esc(host)}">🔗 ${esc(host)}</span>` : ''}`; });
  // spoiler: ||texto|| — mostra ao clicar, ou sempre (ou se você é dono do servidor, no modo "Em servidores que modero")
  const spMode = SPV2('spoilers'), srvNow = curServer(), iMod = !!(srvNow && srvNow.owner === myId()) && spMode === 'mod';
  t = t.replace(/\|\|([^|]{1,500}?)\|\|/g, (x, a) => (spMode === 'always' || iMod ? `<span class="spoiler open">${a}</span>` : `<button type="button" class="spoiler" data-act="spoiler" aria-label="Spoiler: clique para mostrar">${a}</button>`));
  t = t.replace(/(^|[\s(])@([a-zA-Z0-9_]{2,30})/g, (x, a, u) => a + '<span class="mention' + (u.toLowerCase() === me ? ' me' : '') + '">@' + u + '</span>');
  let img = '';
  const original = m;
  const imageItems = m.img ? [{path:m.img,alt:m.alt},...(m.extra || [])].slice(0,5) : [];
  const imageParts = [];
  for (const item of imageItems) {
    const m = {...original,img:item.path,alt:item.alt};
    let img = '';
    const filter = sensitiveImageMode(m);
    const alreadyRevealed = !!(A && A.sensitiveOk && A.sensitiveOk[String(m.id)]);
    const canReveal = !!filter && !filter.ageRestricted && filter.mode === 'blur';
    if (filter && filter.mode === 'blur' && !alreadyRevealed) {
      const alt = SPV2('img_desc') && m.alt ? m.alt : 'Imagem enviada';
      const cached = ATT_URL_CACHE.get(m.img);
      const src = cached && cached.expiresAt > Date.now() ? ` src="${esc(cached.url)}"` : '';
      const size = ATT_IMAGE_SIZE.get(m.img);
      const dimensions = size ? ` width="${size.width}" height="${size.height}"` : '';
      img = `<button type="button" class="att sensitive-media-blur" data-act="sensitive-show" data-id="${esc(String(m.id))}" data-att-path="${esc(m.img)}" data-alt="${esc(alt)}" aria-label="Mostrar imagem borrada"><img class="sensitive-media-photo" alt="" loading="lazy"${src}${dimensions}><span class="sensitive-media-overlay"><b>${esc(filter.label)}</b><small>Imagem borrada conforme suas preferências.</small><strong>Mostrar imagem</strong></span></button>`;
    } else if (filter && filter.mode === 'block') {
      img = `<div class="sensitive-media blocked" role="group" aria-label="${esc(filter.label)}"><span class="sensitive-media-icon" aria-hidden="true">◉</span><span class="sensitive-media-label"><b>${esc(filter.label)}</b><small>${filter.ageRestricted ? 'Ocultado por proteção etária.' : 'Imagem ocultada conforme suas preferências.'}</small></span></div>`;
    } else {
      const alt = SPV2('img_desc') && m.alt ? m.alt : 'Imagem enviada';
      const gif = /\.gif(\?|$)/i.test(m.img), still = gif && SPV2('play_gifs') === false;
      const cached = ATT_URL_CACHE.get(m.img);
      const src = cached && cached.expiresAt > Date.now() ? ` src="${esc(cached.url)}"` : '';
      const size = ATT_IMAGE_SIZE.get(m.img);
      const dimensions = size ? ` width="${size.width}" height="${size.height}"` : '';

      img = SPV2('msg_upload') === false
        ? `<button type="button" class="lnk attshow" data-act="att-show" data-viewer-message="${esc(String(m.id))}" data-att-path="${esc(m.img)}" data-alt="${esc(alt)}">Mostrar imagem</button>`
        : `<button type="button" class="att${still ? ' gifstill' : ''}" data-act="image-open" data-viewer-message="${esc(String(m.id))}" data-att-path="${esc(m.img)}" data-alt="${esc(alt)}" aria-label="Abrir imagem"${still ? ' data-still="1"' : ''}><img alt="${esc(alt)}" loading="lazy"${src}${dimensions}${still ? ' data-still="1"' : ''}>${still ? '<span class="gifbadge">GIF</span>' : ''}</button>`;
      if (SPV2('img_desc') && m.alt) img += `<small class="altd">${esc(m.alt)}</small>`;
    }
    imageParts.push(img);
  }
  img = imageParts.length > 1 ? '<div class="chat-image-gallery">'+imageParts.map(part=>'<div class="chat-gallery-item">'+part+'</div>').join('')+'</div>' : (imageParts[0] || '');
  if(A?.view==='server' && /:[a-z0-9_]{2,24}:/.test(t)){
    const items=serverEmotes(curServer()).filter(e=>e.kind==='emoji');
    t=t.replace(/<[^>]*>|:([a-z0-9_]{2,24}):/g,(match,name)=>{
      const item=name&&items.find(e=>e.name===name);
      return item?emoteImage(item):match;
    });
  }
  return t + img;
}
const msgTime = (iso) => {
  const d = new Date(iso), t = new Date(), p2 = (n) => String(n).padStart(2, '0');
  const hm = window.SQ_SET ? window.SQ_SET.hm(d) : p2(d.getHours()) + ':' + p2(d.getMinutes());
  return d.toDateString() === t.toDateString() ? hm : p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' ' + hm;
};

function person(p, uid, role) {
  const me = uid === myId();
  const name = (p && (p.display_name || p.username)) || 'Membro';
  const pres = (p && p.presence) || 'online';
  const on = me || (!!(p && p.last_seen && Date.now() - Date.parse(p.last_seen) < ONLINE_MS) && pres !== 'invisible');
  const status = (p && p.status_text) || '';
  const av = (p && p.avatar_path) || '';
  return {
    id: uid, upd: (p && p.profile_updated_at) || '', plan: (p && p.plan) || 'free', name, user: (p && p.username) || '', bio: (p && p.bio) || '', status, accent: (p && p.accent) || '#9D8CCF',
    since: (p && p.created_at) || '', role: role || '', me, on, presence: me ? pres : (on ? pres : 'off'), st: on ? (pres === 'idle' ? 'Ausente' : pres === 'dnd' ? 'Não perturbe' : (status || 'Online')) : 'Offline',
    avatar: av, g: avBg(av, me ? G.lilac : gradFor(uid)), ini: av ? '' : name.charAt(0).toUpperCase()
  };
}

function initApp() {
  const uid = myId();
  if (A && A.owner === uid) { startLive(); openJoin(); return; }
  SERVERS = [];
  A = {
    owner: uid, world: 'loading', werr: '', me: null, server: null, channel: null, voice: null, vpage: null, vst: {}, vwatch: null, vfxOpen: false, muted: false, deafened: false,
    panel: null, showMembers: !window.matchMedia('(max-width:1100px)').matches, onlineOpen: true, offlineOpen: true, draft: '', search: '', emojiOpen: false, menu: false,
    view: 'friends', ftab: 'all', af: { user: '', note: '', busy: false }, pop: null, drawer: false, csec: { text: false, voice: false }, devs: null, plan: 'free', gq: '', entered: false,
    stickerOpen: false, gifOpen: false, gifQuery: '', gifResults: [], gifLoading: false, gifError: '',
    threads: {}, rx: {}, tc: {}, rxPick: null, loaded: {}, loading: {}, more: {}, terr: {}, modal: null, poll: null, beat: null, tt: null, typing: {}, pollN: 0, friends: [], incoming: [], outgoing: [], known: {}, dmByUser: {}, dmUser: {}, blocked: new Set(), unread: {}, vrost: {}
  };
  startLive(); loadWorld(); openJoin();
  if (window.SQ_SET) window.SQ_SET.boot(uid);
}
function openJoin() {
  if (S.joinCode && A) { A.modal = { type: 'srv', mode: 'join', name: '', code: S.joinCode, err: '', busy: false }; S.joinCode = null; }
}
function startLive() {
  stopAppTimers();
  A.poll = setInterval(pollTick, 3000);
  A.tempCleanupT = setInterval(() => { const server = curServer(); if (server) rpc('cleanup_stale_temporary_memberships', { p_server: server.id }).catch(() => {}); }, 60000);
  A.beat = setInterval(() => beat(false), 60000);
  A.tt = setInterval(updateTyping, 1500);
  A.rxT = setInterval(refreshChatDetails, 4000);
  rtStart();
  beat(true);
}
function stopAppTimers() { voiceLeave(true); if (A) { clearInterval(A.poll); clearInterval(A.beat); clearInterval(A.tt); clearInterval(A.rxT); clearInterval(A.tempCleanupT); A.poll = A.beat = A.tt = A.rxT = A.tempCleanupT = null; } rtStop(false); }

const srvIni = (n) => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return (w.length ? w.map((x) => Array.from(x)[0]).slice(0, 3).join('') : '?'); };
const favList = () => { try { return JSON.parse(localStorage.getItem('sq.favsrv.' + myId()) || '[]') || []; } catch (e) { return []; } };
const favSrv = (id) => favList().includes(id);
const railServers = () => (SPV('fav_servers', false) ? SERVERS.slice().sort((a, b) => Number(favSrv(b.id)) - Number(favSrv(a.id))) : SERVERS);
const curServer = () => SERVERS.find((s) => s.id === A.server) || SERVERS[0] || null;
const SERVER_ROLE_PERMISSION_OPTIONS = [
  ['administrator', 'Administrador'],
  ['manage_server', 'Gerenciar configurações do servidor'],
  ['manage_roles', 'Gerenciar cargos e membros'],
  ['manage_channels', 'Gerenciar canais e categorias'],
  ['manage_invites', 'Gerenciar convites'],
  ['moderate_members', 'Advertir e silenciar membros'],
  ['kick_members', 'Expulsar membros'],
  ['ban_members', 'Banir e desbanir membros'],
  ['manage_events', 'Gerenciar eventos'],
  ['view_audit_log', 'Ver registro de auditoria']
];
const CHANNEL_PERMISSION_OPTIONS = [
  ['view_channel', 'Ver canal'],
  ['send_messages', 'Enviar mensagens'],
  ['connect', 'Conectar'],
  ['speak', 'Falar']
];

const serverCan = (permission, server = curServer()) => {
  if (!server) return false;
  if (server.mine) return true;
  const me = server.byId && server.byId[myId()];
  return !!(me && Array.isArray(me.permissions) &&
    (me.permissions.includes(permission) || me.permissions.includes('administrator')));
};
const serverRoleVisualStyle = (role) => {
  const style = role && role.style || 'solid';
  const color = role && role.color || '#99AAB5';
  const a = role && role.gradient_start || color;
  const b = role && role.gradient_end || color;
  if (style === 'gradient') return 'background:linear-gradient(120deg,' + a + ',' + b + ');color:#fff;border:1px solid transparent';
  if (style === 'outline') return 'background:transparent;color:' + color + ';border:1px solid ' + color;
  if (style === 'soft') return 'background:' + color + '22;color:' + color + ';border:1px solid ' + color + '44';
  return 'background:' + color + ';color:#fff;border:1px solid transparent';
};
const serverRoleBadgeHTML = (role) => '<span class="mrole-badge ' + esc(role.style || 'solid') + '" style="' + esc(serverRoleVisualStyle(role)) + '">' +
  (role.icon ? '<i>' + esc(role.icon) + '</i>' : '') + esc(role.name) + '</span>';
const serverProfileSnapshot = (server) => ({
  name: server.name || '',
  description: server.description || '',
  isPublic: !!server.pub,
  iconPath: server.iconPath || '',
  bannerPath: server.bannerPath || '',
  accentColor: server.accentColor || '#6E5BE0',
  gradientStart: server.gradientStart || '#D9CDF2',
  gradientEnd: server.gradientEnd || '#9D8CCF',
  tags: (server.tags || []).slice(),
  games: (server.games || []).slice()
});
const cloneServerProfile = (snapshot) => JSON.parse(JSON.stringify(snapshot));
const serverSettingsDraftFrom = (snapshot) => Object.assign(cloneServerProfile(snapshot), {
  tagsText: (snapshot.tags || []).join(', '),
  gamesText: (snapshot.games || []).join(', ')
});
const serverRoleSnapshot = (source) => ({
  name: source.name || '',
  color: source.color || '#99AAB5',
  position: Number(source.position) || 1,
  permissions: (source.permissions || []).slice(),
  style: source.style || 'solid',
  icon: source.icon || '',
  gradientStart: source.gradientStart || source.gradient_start || '#D9CDF2',
  gradientEnd: source.gradientEnd || source.gradient_end || '#9D8CCF'
});
const cloneServerRole = (snapshot) => JSON.parse(JSON.stringify(snapshot));
const serverSettingsDraftValues = (modal) => Object.assign({}, modal.draft, {
  tags: parseServerList(modal.draft.tagsText),
  games: parseServerList(modal.draft.gamesText)
});
function serverSettingsPreviewHTML(modal) {
  const d = serverSettingsDraftValues(modal);
  const icon = modal.iconPreviewUrl || serverAssetUrl(d.iconPath);
  const banner = modal.bannerPreviewUrl || serverAssetUrl(d.bannerPath);
  const bannerStyle = banner
    ? "background-image:linear-gradient(90deg,rgba(20,18,30,.22),rgba(20,18,30,.08)),url('" + esc(banner) + "')"
    : "background-image:linear-gradient(120deg," + esc(d.gradientStart) + "," + esc(d.gradientEnd) + ")";
  return '<aside class="server-settings-preview" data-scroll-key="server-settings-preview">' +
    '<span class="server-preview-kicker">Prévia do servidor</span>' +
    '<div class="server-preview-card" style="--preview-accent:' + esc(d.accentColor) + '">' +
      '<div class="server-preview-banner" style="' + bannerStyle + '"></div>' +
      '<div class="server-profile-preview-gradient" aria-label="Prévia do gradiente" style="background:linear-gradient(120deg,' + esc(d.gradientStart) + ',' + esc(d.gradientEnd) + ')"></div>' +
      '<div class="server-preview-identity"><span class="server-preview-icon">' +
        (icon ? '<img src="' + esc(icon) + '" alt="Ícone do servidor">' : esc((d.name || '?').slice(0,1).toUpperCase())) +
      '</span><div><b>' + esc(d.name || 'Nome do servidor') + '</b><small>' + (d.isPublic ? 'Público' : 'Privado') + '</small></div></div>' +
      '<p class="server-preview-description">' + esc(d.description || 'A descrição do servidor aparecerá aqui.') + '</p>' +
      '<div class="server-preview-tags">' + (d.tags.length ? d.tags.slice(0, 12).map((x) => '<span>' + esc(x) + '</span>').join('') : '<small>Características do servidor</small>') + '</div>' +
      '<div class="server-preview-games"><b>Jogos</b><div>' + (d.games.length ? d.games.slice(0, 20).map((x) => '<span>' + esc(x) + '</span>').join('') : '<small>Nenhum jogo selecionado</small>') + '</div></div>' +
      '<div class="server-preview-accent" style="background:' + esc(d.accentColor) + '"></div>' +
      '<div class="server-preview-gradient" style="background:linear-gradient(120deg,' + esc(d.gradientStart) + ',' + esc(d.gradientEnd) + ')"></div>' +
    '</div><p class="server-preview-note">Só você vê as alterações até salvar.</p></aside>';
}
function rolePreviewHTML(modal) {
  const role = {
    name: modal.name || 'Novo cargo',
    color: modal.color || '#99AAB5',
    style: modal.style || 'solid',
    icon: modal.icon || '',
    gradient_start: modal.gradientStart || '#D9CDF2',
    gradient_end: modal.gradientEnd || '#9D8CCF'
  };
  return '<div class="server-role-preview" data-scroll-key="role-preview">' +
    '<span class="server-preview-kicker">PRÉ-VISUALIZAÇÃO DO CARGO</span>' +
    '<div class="server-role-preview-message"><span class="server-role-preview-avatar">S</span><div><div class="server-role-preview-user">Shiqi <small>agora</small></div>' +
    serverRoleBadgeHTML(role) +
    '<p>Olá, pessoal! Bem-vindos ao servidor. Vamos começar por aqui.</p></div></div></div>';
}
function guideHasChanges(m) {
  return !!m?.guideDraft && Object.keys(m.guideDraft).length > 0;
}
function trackGuideField(t) {
  const m=A?.modal, key=t.dataset.guide, s=curServer();
  if (!key || !s || m?.section!=='guide' || m.serverId!==s.id) return;
  const saved=key==='policy' ? s.policy?.text : key==='verification' ? String(s.verification?.level ?? 0) : s.guide?.[key];
  m.guideDraft ||= {};
  if (key==='policy' && m.guideDraft.policy===undefined) m.policyVersion=s.policy?.version || null;
  if (t.value===(saved ?? '')) delete m.guideDraft[key];
  else m.guideDraft[key]=t.value;
  const sample=$root.querySelector('.welcome-sample');
  if(sample && (key==='welcome'||key==='start')) sample.innerHTML=welcomeSample(m,s);
  const status=$root.querySelector('.server-draft-status');
  if (status) status.hidden=!serverHasChanges(m);
}
function serverHasChanges(m) {
  return guideHasChanges(m) || serverProfileHasChanges(m);
}
function serverProfileHasChanges(m) {
  if (!m || m.type !== 'server-settings' || !m.draft || !m.original) return false;
  if (Object.values(m.assetErrors || {}).some(Boolean)) return true;
  const initial = serverSettingsDraftFrom(m.original);
  return Object.keys(initial).some(key => {
    if (key === 'tags' || key === 'games') return false; // Comparar os campos digitados.
    if (['accentColor', 'gradientStart', 'gradientEnd'].includes(key)) {
      return m.draft[key].toLowerCase() !== initial[key].toLowerCase();
    }
    return m.draft[key] !== initial[key];
  });
}

function confirmServerExit(modal) {
  if (document.querySelector('.server-exit-dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'server-exit-dialog';
  dialog.setAttribute('aria-labelledby', 'server-exit-title');
  dialog.setAttribute('aria-describedby', 'server-exit-note');
  dialog.innerHTML = `<form method="dialog">
    <h2 id="server-exit-title">Descartar alterações?</h2>
    <p id="server-exit-note">Se você sair agora, as alterações feitas nas configurações deste servidor serão perdidas.</p>
    <div><button type="submit" value="keep" autofocus>Continuar editando</button>
    <button type="submit" value="discard">Descartar e sair</button></div>
  </form>`;
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue === 'discard' && A.modal === modal) closeModal(true);
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

window.addEventListener('beforeunload', event => {
  if (serverHasChanges(A?.settingsParent || A?.modal)) {
    event.preventDefault();
    event.returnValue = true;
  }
});

function syncProfileFooter(m) {
  const footer=$root.querySelector('.server-settings-page-foot[data-profile-actions]');
  if (!footer) return;
  footer.hidden=!serverProfileHasChanges(m);
  const status=footer.querySelector('.server-draft-status');
  if (status) status.textContent=profileStatus(m);
}
function profileStatus(m) {
  return Object.values(m.assetErrors || {}).includes(true) ? 'Enviando imagem…' : 'Alterações não salvas';
}
function updateServerSettingsPreview(modal) {
  syncProfileFooter(modal);
  const status = $root.querySelector('.server-draft-status');
  if (status) status.hidden = !serverHasChanges(modal);
  const root = $root.querySelector('.server-settings-preview');
  if (!root) return;
  const next = document.createElement('div');
  next.innerHTML = serverSettingsPreviewHTML(modal);
  const preview = next.firstElementChild;
  if (preview) root.innerHTML = preview.innerHTML;
}
function updateServerRolePreview(modal) {
  const root = $root.querySelector('.server-role-preview');
  if (!root) return;
  const next = document.createElement('div');
  next.innerHTML = rolePreviewHTML(modal);
  const preview = next.firstElementChild;
  if (preview) root.innerHTML = preview.innerHTML;
}

const parseServerList = (value) => Array.from(new Set(
  String(value || '').split(',').map((x) => x.trim()).filter(Boolean)
));
const serverAssetUrl = (path) => path ? C.SUPABASE_URL + '/storage/v1/object/public/server-assets/' + path.split('/').map(encodeURIComponent).join('/') : '';
const serverMemberRank = (server, userId) => {
  if (!server || !userId) return 0;
  if (server.owner === userId) return 1000000;
  const p = server.byId && server.byId[userId];
  return p && p.serverRoles && p.serverRoles.length ? Math.max(...p.serverRoles.map((r) => Number(r.position) || 0)) : 0;
};
const serverCanManageMember = (server, userId) => !!server && !!userId && serverCan('manage_roles', server) &&
  (server.mine || serverMemberRank(server, userId) < serverMemberRank(server, myId()));
const serverCanManageRole = (server, role) => {
  if (!server || !role || role.is_default || !serverCan('manage_roles', server)) return false;
  if (server.mine) return true;
  const actorRank = serverMemberRank(server, myId());
  if (Number(role.position) >= actorRank) return false;
  const protectedHolder = Object.values(server.byId || {}).some((member) =>
    (member.roleIds || []).includes(role.id) && serverMemberRank(server, member.id) >= actorRank
  );
  return !protectedHolder;
};
const serverRoleLabel = (permission) => (SERVER_ROLE_PERMISSION_OPTIONS.find((x) => x[0] === permission) || [permission, permission])[1];
const channelPermissionLabel = (permission) => (CHANNEL_PERMISSION_OPTIONS.find((x) => x[0] === permission) || [permission, permission])[1];
function roleAccessHTML(server, id) {
  if (!id) return '';
  const base = server.roles.find(r => r.is_default);
  const role = server.roles.find(r => r.id === id);
  if (!role || !base || !server.rulesLoaded || !serverCan('manage_channels', server) || !serverCan('manage_roles', server))
    return '<p class="mnote">Não foi possível consultar as regras dos canais.</p>';
  const permissions = new Set([...base.permissions, ...role.permissions]);
  const rules = new Map();
  for (const row of server.overrides) {
    if (row.target_type === 'everyone' || (!role.is_default && row.target_type === 'role' && row.target_id === id))
      rules.set([row.scope_type,row.scope_id,row.target_type].join('/'), row);
  }
  const categories = new Map(server.categories.map(c => [c.id,c.name]));
  const channels = [...server.text, ...server.voice];
  const visible = [];
  for (const channel of channels) {
    const allowed = key => {
      if (permissions.has('administrator') || (key === 'view_channel' && permissions.has('manage_channels'))) return true;
      let value = true;
      for (const scope of ['category/'+channel.category_id, 'channel/'+channel.id]) {
        for (const target of ['everyone','role']) {
          const rule = rules.get(scope+'/'+target);
          if (rule?.deny_permissions?.includes(key)) value = false;
          if (rule?.allow_permissions?.includes(key)) value = true;
        }
      }
      return value;
    };
    if (!allowed('view_channel')) continue;
    const access = channel.kind === 'text'
      ? (allowed('send_messages') ? 'Pode enviar' : 'Só leitura')
      : (!allowed('connect') ? 'Sem entrada' : allowed('speak') ? 'Pode falar' : 'Só ouvir');
    const category = categories.get(channel.category_id);
    visible.push(`<li><span>${category ? esc(category)+' / ' : ''}${channel.kind === 'text' ? '#' : 'Voz · '}${esc(channel.name)}</span><strong>${access}</strong></li>`);
  }
  return `<p class="mnote">${visible.length} de ${channels.length} canais visíveis · Cargo selecionado e @everyone, sem exceções pessoais ou silenciamentos.</p><ul>${visible.join('')}</ul>`;
}
function hydrateChannelPermissionEditor(m, server = curServer()) {
  if (!m || !server) return;
  const row = (server.overrides || []).find((o) =>
    o.scope_type === m.scopeType && o.scope_id === m.scopeId &&
    o.target_type === m.targetType &&
    (m.targetType === 'everyone' ? !o.target_id : o.target_id === m.targetId)
  );
  m.allow = (row && row.allow_permissions ? row.allow_permissions : []).slice();
  m.deny = (row && row.deny_permissions ? row.deny_permissions : []).slice();
}
function openChannelPermissionEditor(scopeType, scopeId) {
  const server = curServer();
  if (!server || !serverCan('manage_channels', server)) {
    toast('Você não tem permissão para gerenciar as permissões deste canal.');
    return;
  }
  const scope = scopeType === 'category'
    ? (server.categories || []).find((x) => x.id === scopeId)
    : (server.text || []).concat(server.voice || []).find((x) => x.id === scopeId);
  if (!scope) return toast('Este canal ou categoria não está disponível.');
  A.pop = null;
  A.modal = {
    type: 'channel-permissions', tab:'save', serverId:server.id,
    name:scope.name, icon:scope.icon || '', description:scope.description || '', kind:scope.kind,
    originalCategory:scope.category_id || '', category:scope.category_id || '', slow:scope.slow_seconds || 0,
    capacity:scope.voice_limit || 10, confirmation:'', copyName:('Cópia de '+scope.name).slice(0,30),
    scopeType,
    scopeId,
    scopeName: scope.name,
    targetType: 'everyone',
    targetId: '',
    allow: [],
    deny: [],
    err: '',
    busy: false
  };
  hydrateChannelPermissionEditor(A.modal, server);
  A.modal.initialPrivate = A.modal.restricted = A.modal.deny.includes('view_channel');
  render();
  focusModal();
}

const serverOfChan = (cid) => SERVERS.find((s) => s.text.some((c) => c.id === cid)) || null;
const curKey = () => ((A.view === 'dm' || A.view === 'server') ? (A.channel || '') : '');
const findPerson = (id) => { if (A.me && id === A.me.id) return A.me; for (const s of SERVERS) if (s.byId[id]) return s.byId[id]; return (A.known && A.known[id]) || null; };
const relOf = (id) => (A.blocked.has(id) ? 'blocked' : A.friends.some((f) => f.id === id) ? 'friend' : A.incoming.some((f) => f.id === id) ? 'incoming' : A.outgoing.some((f) => f.id === id) ? 'outgoing' : 'none');
const rk = (ch) => 'sq.read.' + myId() + '.' + ch;
const anyUnread = () => Object.keys(A.unread).some((k) => A.unread[k]);
const udot = (ch) => (A.unread[ch] ? '<i class="udot" title="Mensagens não lidas"></i>' : '');
function markCur() {
  const k = curKey();
  if (!A || !A.dmUser[k] || !A.threads[k] || !A.threads[k].length || document.hidden) return;
  const last = A.threads[k][A.threads[k].length - 1];
  if (typeof last.id === 'number' || /^\d+$/.test(String(last.id))) store.set(rk(k), Number(last.id));
  if (A.unread[k]) delete A.unread[k];
}
const dmPeer = (key) => A.friends.find((f) => f.dm === key) || (A.dmUser[key] && A.known[A.dmUser[key]]) || null;

async function loadWorld(paint) {
  const w = A;
  try {
    const [srv, chs, mem, cats, fr, dmc, dmm, blk, roleRows, memberRoleRows, overrideRows, guides, policies, verification] = await Promise.all([
      sb('/rest/v1/servers?select=id,name,description,owner_id,created_at,updated_at,is_public,icon_path,banner_path,accent_color,gradient_start,gradient_end,tags,games&order=created_at.asc')
        .catch(() => sb('/rest/v1/servers?select=id,name,description,owner_id,created_at,updated_at,is_public&order=created_at.asc')
          .catch(() => sb('/rest/v1/servers?select=id,name,owner_id,created_at,is_public&order=created_at.asc'))),
      sb('/rest/v1/channels?select=id,server_id,name,kind,position,category_id,icon,description,slow_seconds,voice_limit&server_id=not.is.null&order=position.asc,id.asc'),
      sb('/rest/v1/server_members?select=server_id,user_id,role,temporary_membership,joined_at,nickname'),
      sb('/rest/v1/server_categories?select=id,server_id,name,position,icon,description&order=position.asc,id.asc'),
      sb('/rest/v1/friendships?select=user_a,user_b,requester,status,note,created_at'),
      sb('/rest/v1/channels?select=id&kind=eq.dm'),
      sb('/rest/v1/dm_members?select=channel_id,user_id,state'),
      sb('/rest/v1/blocks?select=blocked'),
      sb('/rest/v1/server_roles?select=id,server_id,name,color,position,permissions,is_default,style,icon,gradient_start,gradient_end,created_at&order=position.desc')
        .catch(() => sb('/rest/v1/server_roles?select=id,server_id,name,color,position,permissions,is_default,created_at&order=position.desc').catch(() => [])),
      sb('/rest/v1/server_member_roles?select=server_id,user_id,role_id').catch(() => []),
      sb('/rest/v1/server_permission_overrides?select=server_id,scope_type,scope_id,target_type,target_id,allow_permissions,deny_permissions').catch(() => null),
      rpc('community_guides',{}).catch(()=>null),
      rpc('my_server_rules',{}).catch(()=>null),
      rpc('my_server_verification',{}).catch(()=>null)
    ]);
    const other = (f) => (f.user_a === myId() ? f.user_b : f.user_a);
    const ids = Array.from(new Set(mem.map((m) => m.user_id).concat(fr.map(other), blk.map((b) => b.blocked), dmm.map((m) => m.user_id), [myId()])));
    const [profsBase, profsFull] = await Promise.all([
      sb('/rest/v1/profiles?select=id,username,display_name,avatar_path,last_seen,presence,deactivated_at,profile_updated_at,plan&id=in.(' + ids.join(',') + ')'),
      sb('/rest/v1/rpc/profiles_full', { method: 'POST', body: { p_ids: ids.slice(0, 200) } }).catch(() => [])
    ]);
    const fullBy = {}; (profsFull || []).forEach((x) => { fullBy[x.id] = x; });
    const profs = profsBase.map((p) => Object.assign({ bio: '', status_text: '', accent: '#9D8CCF', created_at: null }, p, fullBy[p.id] || {}));
    if (A !== w) return;
    const P = {}; profs.forEach((p) => { P[p.id] = p; });
    w.me = person(P[myId()] || { display_name: displayName(), username: S.profile && S.profile.username, plan: 'free' }, myId(), '');
    w.plan = w.me.plan || 'free';
    const dmByUser = {}, dmUser = {};
    dmc.forEach((c) => { const o = dmm.find((x) => x.channel_id === c.id && x.user_id !== myId()); if (o) { dmByUser[o.user_id] = c.id; dmUser[c.id] = o.user_id; } });
    const known = {};
    ids.forEach((id) => { if (id !== myId() && P[id]) known[id] = person(P[id], id, ''); });
    const byName = (a, b) => (a.on === b.on ? a.name.localeCompare(b.name) : (a.on ? -1 : 1));
    w.known = known; w.dmByUser = dmByUser; w.dmUser = dmUser; w.blocked = new Set(blk.map((b) => b.blocked));
    const unread = {};
    await Promise.all(dmc.map(async (c) => {
      try {
        const last = (await sb('/rest/v1/messages?select=id,author_id&channel_id=eq.' + c.id + '&order=id.desc&limit=1'))[0];
        if (!last) return;
        const mark = Number(store.get(rk(c.id)) || 0);
        if (last.author_id !== myId() && last.id > mark && !(w.view === 'dm' && w.channel === c.id)) unread[c.id] = 1;
      } catch (e) { /* sem aviso de não lida */ }
    }));
    w.unread = unread;
    loadVoice();
    const fsince = {}; fr.forEach((f) => { fsince[other(f)] = f.created_at || ''; });
    w.friends = fr.filter((f) => f.status === 'accepted').map((f) => known[other(f)]).filter(Boolean).map((p) => Object.assign({}, p, { dm: dmByUser[p.id] || '', fsince: fsince[p.id] || '' })).sort(byName);
    const isFr = new Set(w.friends.map((f) => f.id));
    w.dmReq = []; w.dmOther = [];
    dmc.forEach((c) => {
      const mine = dmm.find((x) => x.channel_id === c.id && x.user_id === myId()), o = dmUser[c.id], pp = o && known[o];
      if (!mine || !pp || isFr.has(o)) return;
      if (mine.state === 'request') w.dmReq.push(Object.assign({}, pp, { dm: c.id })); else w.dmOther.push(Object.assign({}, pp, { dm: c.id }));
    });
    w.incoming = fr.filter((f) => f.status === 'pending' && f.requester !== myId() && known[other(f)]).map((f) => Object.assign({}, known[other(f)], { note: f.note || '' }));
    w.outgoing = fr.filter((f) => f.status === 'pending' && f.requester === myId()).map((f) => known[other(f)]).filter(Boolean);
    SERVERS = srv.map((s) => {
      const roles = roleRows.filter((r) => r.server_id === s.id).slice().sort((a, b) => b.position - a.position)
        .map((r) => Object.assign({ style: 'solid', icon: '', gradient_start: r.color || '#99AAB5', gradient_end: r.color || '#99AAB5' }, r));
      const assignments = memberRoleRows.filter((r) => r.server_id === s.id);
      const overrides = (overrideRows || []).filter((r) => r.server_id === s.id);
      const people = mem.filter((m) => m.server_id === s.id).map((m) => {
        const roleIds = assignments.filter((a) => a.user_id === m.user_id).map((a) => a.role_id);
        const assignedRoles = roles.filter((r) => !r.is_default && roleIds.includes(r.id));
        const inherited = roles.filter((r) => r.is_default);
        const p = person(P[m.user_id], m.user_id, m.role);
        return Object.assign(p, {
          roleIds, nickname:m.nickname || '', joinedAt: Date.parse(m.joined_at), temporary: !!m.temporary_membership,
          serverRoles: assignedRoles,
          roleNames: assignedRoles.map((r) => r.name),
          roleBadges: assignedRoles.map((r) => ({ name: r.name, color: r.color, style: r.style, icon: r.icon, gradient_start: r.gradient_start, gradient_end: r.gradient_end })),
          permissions: Array.from(new Set(inherited.concat(assignedRoles).flatMap((r) => r.permissions || [])))
        });
      });
      const byId = {}; people.forEach((p) => { byId[p.id] = p; });
      const by = (a, b) => a.name.localeCompare(b.name);
      const chan = (k) => chs.filter((c) => c.server_id === s.id && c.kind === k).map((c) => ({ ...c, category_id: c.category_id || null }));
      const categories = cats.filter((c) => c.server_id === s.id);
      return {
        id: s.id, name: s.name, description: s.description || '', updatedAt: s.updated_at || null,
        iconPath: s.icon_path || '', bannerPath: s.banner_path || '',
        accentColor: s.accent_color || '#6E5BE0', gradientStart: s.gradient_start || '#D9CDF2', gradientEnd: s.gradient_end || '#9D8CCF',
        verification: verification?.[s.id] || null,
        policy: policies?.[s.id] || null,
        guide: guides?.[s.id] || null,
        tags: Array.isArray(s.tags) ? s.tags : [], games: Array.isArray(s.games) ? s.games : [],
        owner: s.owner_id, pub: !!s.is_public, mine: s.owner_id === myId(), users: people.length,
        ini: srvIni(s.name), tile: s.icon_path ? 'url(' + JSON.stringify(serverAssetUrl(s.icon_path)) + ') center/cover no-repeat' : 'linear-gradient(135deg,' + (s.gradient_start || '#D9CDF2') + ',' + (s.gradient_end || '#9D8CCF') + ')',
        text: chan('text'), voice: chan('voice'), categories, roles, roleAssignments: assignments, overrides, rulesLoaded: Array.isArray(overrideRows), byId, online: people.filter((p) => p.on).sort(by), offline: people.filter((p) => !p.on).sort(by)
      };
    });
    w.world = 'ready'; w.werr = '';
    S.profile = Object.assign({}, S.profile, { display_name: w.me.name, username: w.me.user || (S.profile && S.profile.username) });
    // Processa o retorno OAuth após a sessão e a identidade Shiqi estarem carregadas,
    // sem depender de o usuário abrir Configurações > Apps conectados.
    if (window.SQ_SET && typeof window.SQ_SET.handleExternalOAuthCallback === 'function') window.SQ_SET.handleExternalOAuthCallback();
    store.set('sq.profile', S.profile);
    fixSelection();
    presenceExpire();
  } catch (e) {
    if (A !== w) return;
    if (w.world === 'ready') return;
    w.world = 'error'; w.werr = errText(e);
  }
  (paint || render)();
}
const NAV_OK = ['friends', 'dm', 'server', 'official', 'plus', 'quests', 'shop'];
function saveNav() {
  if (!A || !A.owner || A.world !== 'ready' || !A.restored) return;
  store.set('sq.nav.' + A.owner, { view: A.view, server: A.server, channel: A.channel });
}
function fixSelection() {
  if (!A.restored) {
    A.restored = true;
    const n = store.get('sq.nav.' + A.owner);
    if (n && NAV_OK.includes(n.view)) { A.view = n.view; A.server = n.server || null; A.channel = n.channel || null; }
  }
  if (A.view === 'dm' && !A.friends.some((f) => f.dm && f.dm === A.channel)) { A.view = 'friends'; A.channel = null; }
  if (A.view === 'server') {
    const s = SERVERS.find((x) => x.id === A.server);
    if (!s) { A.view = 'friends'; A.server = null; A.channel = null; }
    else if (!s.text.some((c) => c.id === A.channel)) A.channel = s.text[0] ? s.text[0].id : null;
  }
}
const noticeLabels={
 report:'Nova denúncia para analisar',warn:'Você recebeu uma advertência',
 mute:'Você foi silenciado',unmute:'Silenciamento removido',ban:'Você foi banido',
 accepted:'Recurso aceito',denied:'Recurso negado'
};
function unreadCount(){return A?.notices?.filter(row=>row.unread).length||0;}
function inboxHTML(){
  if(!A.notices) return '<p role="status">Carregando avisos…</p>';
  return `<div class="report-list mod-panel" data-scroll-key="mod-inbox">
  ${A.notices.map((n,i)=>`<article>
    <small>${esc(n.server)} · ${new Date(n.happened).toLocaleString('pt-BR')}</small>
    <h3>${n.unread?'<span class="notice-new">Novo</span> ':''}${esc(noticeLabels[n.kind])}</h3>
    <button type="button" class="mbtn ghost" data-act="notice-open" data-index="${i}">${n.kind==='report'?'Ver denúncias':(['accepted','denied'].includes(n.kind)?'Ver meus pedidos':'Ver medidas')}</button>
  </article>`).join('')||'<p role="status">Nenhum aviso de moderação.</p>'}</div>`;
}
async function checkMemberNotice(read=null){
  const w=A;
  if(!w||S.view!=='app'||(document.hidden&&!read)) return;
  const ticket=w.noticeTicket=(w.noticeTicket||0)+1;
  try{
    const rows=await rpc('moderation_inbox',{p_read:read});
    if(A!==w || ticket!==w.noticeTicket || !Array.isArray(rows)) return;
    const seen=w.seenNotices ||= new Set();
    const fresh=rows.filter(n=>n.unread&&!seen.has(n.id));
    w.notices=rows;
    if(!document.hidden){
      rows.forEach(n=>seen.add(n.id));
      if(fresh.length && w.modal?.type!=='mod-inbox' && w.me?.presence!=='dnd'){
        toast(fresh.length===1?fresh[0].server+' · '+noticeLabels[fresh[0].kind]:fresh.length+' novos avisos de moderação no seu perfil');
      }
    }
    if(w.modal?.type==='mod-inbox'){
      w.modal.err=''; render();
    } else {
      $root.querySelectorAll('.notice-count').forEach(el=>{el.textContent=unreadCount()||'';});
    }
  }catch(e){
    if(A===w && ticket===w.noticeTicket && w.modal?.type==='mod-inbox'){
      w.modal.err=errText(e);render();
    }
  }
}
function refreshChatDetails() {
  if (document.hidden || !A || S.view!=='app' || A.world!=='ready') return;
  const key=curKey();
  loadRx(key);
  loadTc(key);
}
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden) { checkMemberNotice(); refreshChatDetails(); }
});
function selectServer(id) {
  const s = SERVERS.find((x) => x.id === id); if (!s) return;
  A.server = s.id; A.channel = s.text[0] ? s.text[0].id : null; A.view = 'server'; A.panel = null; A.search = ''; A.vpage = null; rpc('cleanup_stale_temporary_memberships', { p_server: s.id }).catch(() => {});
  checkMemberNotice();
}
function friendNotes(prev) {
  if (!A || !A.friends || (A.me && A.me.presence === 'dnd')) return;
  const note = (msg) => { toast(msg); if (window.SQ_SET) window.SQ_SET.notify('friend', msg, ''); };
  A.friends.forEach((f) => {
    const p = prev[f.id]; if (!p) return;
    if (!p.on && f.on && SPV('n_friend_online', true)) note(f.name + ' ficou online');
    if (f.upd && f.upd !== p.upd && SPV('n_friend_profile', true)) note(f.name + ' atualizou o perfil');
  });
  if (SPV('n_anniv', true)) {
    const today = new Date(), key = 'sq.anniv.' + myId(), day = today.toISOString().slice(0, 10);
    if (store.get(key) === day) return;
    const hit = A.friends.filter((f) => { const d = f.fsince && new Date(f.fsince); return d && !isNaN(d) && d.getMonth() === today.getMonth() && d.getDate() === today.getDate() && d.getFullYear() < today.getFullYear(); });
    if (hit.length) { store.set(key, day); const y = today.getFullYear() - new Date(hit[0].fsince).getFullYear(); note('Você e ' + hit[0].name + ' fazem ' + y + (y === 1 ? ' ano' : ' anos') + ' de amizade hoje!'); }
  }
}
function eventNoticeText(n) {
  const date = new Date(n.starts_at).toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short'});
  return (n.cancelled ? 'Evento cancelado' : 'Evento atualizado') + ' · ' + n.title + ' · ' + date + (n.place ? ' · ' + n.place : '');
}
function eventNoticeHTML(m) {
  if (!m.notices?.length) return '';
  return `<section class="ev-notices"><h4>Avisos de eventos</h4>
    <ul aria-label="Avisos pendentes" tabindex="0">${m.notices.map(n => `<li>${esc(eventNoticeText(n))}</li>`).join('')}</ul>
    <button type="button" class="mbtn ghost" data-act="event-read">Marcar como lidos</button></section>`;
}
async function pollEventChanges(w) {
  if (w.checkingEvents || w.world !== 'ready') return;
  w.checkingEvents = true;
  try {
    const notices = await rpc('event_notices', {});
    if (A !== w || w.owner !== myId() || !Array.isArray(notices)) return;
    const seen = w.seenEvents || new Set();
    const muted = SPV('server_notifications', {});
    const fresh = notices.filter(n => !seen.has(n.id) && muted[n.server_id]?.level !== 'none');
    w.seenEvents = new Set(notices.map(n => n.id));
    if (!fresh.length || !SPV('n_event', true) || w.me?.presence === 'dnd' ||
        (SPV('streamer', false) && SPV('s_mute_notif', true))) return;
    const msg = fresh.length === 1 ? eventNoticeText(fresh[0]) : fresh.length + ' avisos novos em Eventos';
    if (!document.hidden) toast(msg);
    window.SQ_SET?.notify('event', msg, '');
  } catch (e) { /* tenta no próximo ciclo */ }
  finally { w.checkingEvents = false; }
}
async function eventNotes() {
  const w=A;
  const enabled=()=>A===w && w.owner===myId() && w.world==='ready' && S.view==='app' &&
    !document.hidden && SPV('n_event',true) && w.me?.presence!=='dnd' &&
    !(SPV('streamer',false) && SPV('s_mute_notif',true));
  if(!w || w.reminderBusy || !enabled()) return;
  w.reminderBusy=true;
  try {
    const events=await rpc('my_event_reminders',{});
    if(!enabled() || !Array.isArray(events)) return;
    const muted=SPV('server_notifications',{});
    const seen=w.reminders ||= new Map();
    const now=Date.now();
    for(const [key,expires] of seen) if(expires<now) seen.delete(key);
    for(const e of events) {
      const key=e.id+':'+e.starts_at;
      if(seen.has(key) || muted[e.server_id]?.level==='none') continue;
      seen.set(key,now+20*60000);
      const msg='O evento "'+e.title+'" começa em breve';
      toast(msg);
      window.SQ_SET?.notify('event',msg,'');
    }
  } catch (e) { /* tenta no próximo ciclo */ }
  finally { w.reminderBusy=false; }
}
async function pollFriendProfileNotes() {
  const w = A;
  if (!w || w.world !== 'ready' || w.profileNotePolling || !w.friends || !w.friends.length ||
      (w.me && w.me.presence === 'dnd') || !SPV('n_friend_profile', true)) return;
  w.profileNotePolling = true;
  const prev = {};
  w.friends.forEach((f) => { prev[f.id] = { on: f.on, upd: f.upd }; });
  try {
    // Usa a mesma RPC que aplica profile_share; não revela atualizações de perfis limitados.
    const rows = await sb('/rest/v1/rpc/profiles_full', {
      method: 'POST', body: { p_ids: w.friends.map((f) => f.id).slice(0, 200) }
    });
    if (A !== w || !Array.isArray(rows)) return;
    const updated = {};
    rows.forEach((p) => { updated[p.id] = p.profile_updated_at || ''; });
    w.friends = w.friends.map((f) => Object.assign({}, f, {
      upd: Object.prototype.hasOwnProperty.call(updated, f.id) ? updated[f.id] : ''
    }));
    friendNotes(prev);
  } catch (e) {
    // Uma falha temporária não deve interromper o heartbeat; tenta novamente no próximo ciclo.
  } finally {
    if (A === w) w.profileNotePolling = false;
  }
}
async function beat(first) {
  checkMemberNotice();
  if (S.view !== 'app' || !A) return;
  if (!first) pollEventChanges(A);
  // O heartbeat de presença continua pausado em segundo plano, mas notificações de perfil não.
  if (document.hidden) {
    if (!first) await pollFriendProfileNotes();
    return;
  }
  const w = A;
  try {
    await sb('/rest/v1/profiles?id=eq.' + myId(), { method: 'PATCH', body: { last_seen: new Date().toISOString() } });
    presenceExpire();
    if (!first && A === w && w.world === 'ready') {
      const prev = {}; (w.friends || []).forEach((f) => { prev[f.id] = { on: f.on, upd: f.upd }; });
      await loadWorld(refilter);
      if (A === w) { friendNotes(prev); eventNotes(); }
    }
  } catch (e) { /* tenta de novo no próximo ciclo */ }
}

/* ------------------------------------------------------------ mensagens */
async function ensureThread(key) {
  if (!key || A.loaded[key] || A.loading[key] || A.terr[key]) return;
  const w = A; A.loading[key] = 1;
  try {
    const rows = await sb(`/rest/v1/messages?select=${FIELDS}&channel_id=eq.${key}&thread_of=is.null&order=id.desc&limit=50`);
    if (A !== w) return;
    w.more[key] = rows.length === 50;
    w.threads[key] = rows.reverse().map(mapMsg);
    w.loaded[key] = 1;
  } catch (e) { if (A === w) w.terr[key] = 1; }
  finally { if (A === w) w.loading[key] = 0; }
  if (A === w && S.view === 'app' && curKey() === key) { const had = A.unread[key]; paintMsgs(true); markCur(); if (had && !A.unread[key]) render(); }
}
/* "Reproduzir GIFs" desligado: mostra só o primeiro quadro (o clique abre o GIF) */
function freezeGifs(root) {
  root.querySelectorAll('img[data-still]').forEach((im) => {
    const go = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); c.className = im.className; c.setAttribute('role', 'img'); c.setAttribute('aria-label', im.alt || 'GIF'); im.replaceWith(c); } catch (e) { /* mantém animado */ } };
    if (im.complete && im.naturalWidth) go(); else im.addEventListener('load', go, { once: true });
  });
}
/* ----- reações ----- */
async function loadRx(key) {
  if (!A || !key || !A.loaded[key] || A.rxBusy || !SPV('msg_react', true)) return;
  const ids = (A.threads[key] || []).slice(-100).map((m) => m.id); if (!ids.length) return;
  const w = A; A.rxBusy = true;
  try {
    const rows = await sb('/rest/v1/message_reactions?select=message_id,user_id,emoji&message_id=in.(' + ids.join(',') + ')');
    if (A !== w) return;
    const by = {}; rows.forEach((r) => { ((by[r.message_id] = by[r.message_id] || {})[r.emoji] = (by[r.message_id][r.emoji] || [])).push(r.user_id); });
    const before = JSON.stringify(ids.map((i) => w.rx[i] || null));
    ids.forEach((i) => { if (by[i]) w.rx[i] = by[i]; else delete w.rx[i]; });
    if (before !== JSON.stringify(ids.map((i) => w.rx[i] || null)) && curKey() === key) paintMsgs('keep');
  } catch (e) { /* tenta de novo */ }
  finally { if (A === w) w.rxBusy = false; }
}
function rxHTML(m) {
  if (!SPV('msg_react', true)) return '';
  const r = A.rx[m.id] || {}, me = myId();
  const chips = Object.keys(r).map((e) => { const on = r[e].includes(me); return `<button type="button" class="rxc${on ? ' on' : ''}" data-act="rx" data-id="${m.id}" data-e="${esc(e)}" aria-pressed="${on}" aria-label="${esc(e)} ${r[e].length} ${r[e].length === 1 ? 'reação' : 'reações'}">${esc(e)} <b>${r[e].length}</b></button>`; }).join('');
  const pick = A.rxPick === m.id ? `<span class="rxp" role="group" aria-label="Escolher reação">${EMOJIS.map((e) => `<button type="button" class="hov" data-act="rx" data-id="${m.id}" data-e="${e[0]}" aria-label="Reagir com ${e[1]}">${e[0]}</button>`).join('')}</span>` : '';
  return (chips ? `<div class="rxs">${chips}</div>` : '') + pick;
}
async function toggleRx(id, emoji) {
  const key = curKey(), w = A;
  A.rxPick = null;
  const cur = A.rx[id] = A.rx[id] || {}, me = myId(), list = cur[emoji] || [];
  const was = list.includes(me);
  if (was) { cur[emoji] = list.filter((u) => u !== me); if (!cur[emoji].length) delete cur[emoji]; } else cur[emoji] = list.concat(me);
  if (!Object.keys(cur).length) delete A.rx[id];
  paintMsgs('keep');
  try { await rpc('toggle_reaction', { p_message: Number(id), p_emoji: emoji }); }
  catch (e) { if (A === w) { toast(errText(e)); } }
  if (A === w) loadRx(key);
}
/* ----- tópicos (respostas em fio) ----- */
async function loadTc(key) {
  if (!A || !key || !A.loaded[key] || A.tcBusy) return;
  const ids = (A.threads[key] || []).slice(-100).map((m) => m.id); if (!ids.length) return;
  const w = A; A.tcBusy = true;
  try {
    const rows = await sb('/rest/v1/messages?select=thread_of&thread_of=in.(' + ids.join(',') + ')&limit=1000');
    if (A !== w) return;
    const cnt = {}; rows.forEach((r) => { cnt[r.thread_of] = (cnt[r.thread_of] || 0) + 1; });
    const before = JSON.stringify(ids.map((i) => w.tc[i] || 0)); ids.forEach((i) => { if (cnt[i]) w.tc[i] = cnt[i]; else delete w.tc[i]; });
    if (before !== JSON.stringify(ids.map((i) => w.tc[i] || 0)) && curKey() === key) paintMsgs('keep');
  } catch (e) { /* tenta de novo */ }
  finally { if (A === w) w.tcBusy = false; }
}
function threadListHTML(m) {
  if (m.items == null) return skWrap(skRows(2, 40), 'Carregando');
  if (!m.items.length) return '<p class="mnote">Ainda não há respostas. Escreva a primeira.</p>';
  const srv = curServer(), key = m.key;
  return m.items.filter((x) => !A.blocked.has(x.from)).map((x) => {
    const p = x.from === myId() ? null : srv ? srv.byId[x.from] : dmPeer(key), nm = x.from === myId() ? 'Você' : p ? p.name : 'Ex-membro';
    return `<div class="thr"><b>${esc(nm)}</b> <small>${esc(msgTime(x.at))}</small><div>${msgBody(x)}</div></div>`;
  }).join('');
}
async function loadReplies(m) {
  try {
    const rows = await sb('/rest/v1/messages?select=' + FIELDS + '&thread_of=eq.' + m.parent.id + '&order=id.asc&limit=200');
    if (A.modal !== m) return;
    const old = m.items ? m.items.length : -1; m.items = rows.map(mapMsg);
    const l = document.getElementById('thlist');
    if (l && old !== -1) { const down = l.scrollHeight - l.scrollTop - l.clientHeight < 40; l.innerHTML = threadListHTML(m); if (down) l.scrollTop = l.scrollHeight; } else render();
  } catch (e) { if (A.modal === m && m.items == null) { m.items = []; m.err = errText(e); render(); } }
}
function openThread(id) {
  const key = curKey(), par = (A.threads[key] || []).find((x) => String(x.id) === String(id)); if (!par) return;
  const m = A.modal = { type: 'thread', key, parent: par, items: null, reply: '', err: '', busy: false };
  render(); loadReplies(m);
  const iv = setInterval(() => { if (A.modal !== m) return clearInterval(iv); if (!document.hidden) loadReplies(m); }, 3000);
}
function paintMsgs(stick) {
  const el = document.getElementById('msgs'); if (!el) return;
  const top = el.scrollTop;
  const near = el.scrollHeight - top - el.clientHeight < 24;
  el.innerHTML = serverMsgsHTML();
  validateOpenImageViewer();
  freezeGifs(el);
  hydrateAttachmentImages(el);
  el.scrollTop = stick === true || (stick !== 'keep' && near) ? el.scrollHeight : top;
}
async function pollTick(force) {
  if (S.view !== 'app' || !A || document.hidden || A.world !== 'ready' || A.polling) return;
  if(A.modal?.type==='moderation-center' && A.modal.nextExpiry<=Date.now()) updateCenter(A.modal,true);
  if(A.view==='server' && A.channel && A.loaded[A.channel] && !A.vpage) chatHooks(A.channel);
  if (RT.ok && force !== true && ++A.pollN % 10 !== 0) return;
  const key = curKey(); if (!key || !A.loaded[key]) return;
  const th = A.threads[key], last = th.length ? th[th.length - 1].id : 0;
  const w = A; A.polling = true;
  try {
    const rows = await sb(`/rest/v1/messages?select=${FIELDS}&channel_id=eq.${key}&thread_of=is.null&id=gt.${last}&order=id.asc&limit=100`);
    if (A !== w) return;
    const cur = w.threads[key];
    const add = rows.map(mapMsg).filter((m) => !cur.some((x) => x.id === m.id));
    if (add.length) { w.threads[key] = cur.concat(add); if (curKey() === key) paintMsgs(false); }
  } catch (e) { /* tenta de novo */ }
  finally { if (A === w) w.polling = false; }
}
async function loadOlder() {
  const key = curKey(), th = A.threads[key];
  if (!th || !th.length || A.older) return;
  A.older = true;
  try {
    const rows = await sb(`/rest/v1/messages?select=${FIELDS}&channel_id=eq.${key}&thread_of=is.null&id=lt.${th[0].id}&order=id.desc&limit=50`);
    A.more[key] = rows.length === 50;
    A.threads[key] = rows.reverse().map(mapMsg).concat(A.threads[key]);
    const el = document.getElementById('msgs'), h = el ? el.scrollHeight : 0;
    paintMsgs('keep');
    if (el) el.scrollTop += el.scrollHeight - h;
  } catch (e) { toast(errText(e)); }
  finally { A.older = false; }
}

/* ------------------------------------------------ tempo real (WebSocket do Supabase, sem biblioteca) */
const RT = { ws: null, ok: false, ref: 0, hb: null, tok: null, retry: 0, wait: null, last: 0 };
const rtSend = (topic, event, payload) => { if (RT.ws && RT.ws.readyState === 1) RT.ws.send(JSON.stringify({ topic, event, payload, ref: String(++RT.ref) })); };
async function rtStart() {
  if (RT.ws || !A || S.view !== 'app') return;
  const w = A;
  let ws;
  try { ws = new WebSocket(C.SUPABASE_URL.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(C.SUPABASE_KEY) + '&vsn=1.0.0'); }
  catch (e) { return rtRetry(); }
  RT.ws = ws;
  ws.onopen = async () => {
    const t = await freshToken().catch(() => null);
    if (RT.ws !== ws || !t) { try { ws.close(); } catch (e) { /* já fechado */ } return; }
    rtSend('realtime:sq', 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'moderation_signals' }, { event: '*', schema: 'public', table: 'messages' }, { event: '*', schema: 'public', table: 'friendships' }, { event: '*', schema: 'public', table: 'voice_members' }, { event: '*', schema: 'public', table: 'voice_media_viewers' }], private: false }, access_token: t });
    RT.hb = setInterval(async () => {
      rtSend('phoenix', 'heartbeat', {});
      const n = await freshToken().catch(() => null);
      if (n && n !== RT.tok) { RT.tok = n; rtSend('realtime:sq', 'access_token', { access_token: n }); if (VC) rtSend(VTOP(VC.ch), 'access_token', { access_token: n }); }
    }, 25000);
    RT.tok = t;
    if (VC) voiceRtJoin(t);
  };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (A !== w) return;
    if (VC && m.topic === VTOP(VC.ch)) {
      if (m.event === 'phx_reply') { if (m.payload && m.payload.status === 'ok') voiceHello(); else { toast('Não foi possível entrar na sala de voz.'); voiceLeave(); } }
      else if (m.event === 'broadcast' && m.payload) voiceSignal(m.payload.event, m.payload.payload || {});
      return;
    }
    if (m.event === 'phx_reply' && m.topic === 'realtime:sq') {
      if (m.payload && m.payload.status === 'ok') { RT.ok = true; RT.retry = 0; checkMemberNotice(); if (S.view === 'app') pollTick(true); }
      else { RT.ok = false; try { ws.close(); } catch (e) { /* já fechado */ } }
    } else if (m.event === 'postgres_changes') rtChange(m.payload && m.payload.data);
    else if (m.event === 'broadcast' && m.payload && m.payload.event === 'typing') rtTyping(m.payload.payload);
  };
  ws.onclose = () => { if (RT.ws === ws) { rtStop(true); } };
  ws.onerror = () => { try { ws.close(); } catch (e) { /* já fechado */ } };
}
function rtStop(retry) {
  clearInterval(RT.hb); RT.hb = null; RT.ok = false;
  const ws = RT.ws; RT.ws = null;
  if (ws) { ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch (e) { /* já fechado */ } }
  if (retry) rtRetry(); else { clearTimeout(RT.wait); RT.wait = null; RT.retry = 0; }
}
function rtRetry() {
  clearTimeout(RT.wait);
  if (!A || S.view !== 'app') return;
  RT.retry = Math.min(RT.retry + 1, 6);
  RT.wait = setTimeout(rtStart, Math.min(30000, 1000 * 2 ** RT.retry));
}
/* ----------------------------------------------------------- voz (WebRTC) */
const VTOP = (ch) => 'realtime:voice:' + ch;
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }], bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' };
async function loadVoiceIceServers(token) {
  if (!token || !C || !C.CORE_API_URL || !/^https:\/\//i.test(C.CORE_API_URL)) return false;
  try {
    const response = await fetch(C.CORE_API_URL + '/v1/voice/ice-servers', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: '{}'
    });
    if (!response.ok) throw new Error('TURN unavailable');
    const data = await response.json();
    if (!Array.isArray(data.iceServers) || !data.iceServers.length) throw new Error('Invalid ICE configuration');
    ICE.iceServers = data.iceServers;
    return true;
  } catch (e) {
    ICE.iceServers = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
    return false;
  }
}
async function sfuApi(path, body, token) {
  if (!C || !C.CORE_API_URL || !/^https:\/\//i.test(C.CORE_API_URL)) throw new Error('SFU API indisponível');
  const bearer = token || await freshToken();
  if (!bearer) throw new Error('Sessão expirada');
  const response = await fetch(C.CORE_API_URL + path, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Falha na operação SFU'), { status: response.status, data });
  return data;
}
function waitIceGathering(pc, timeout) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => { if (pc.iceGatheringState === 'complete') finish(); };
    const timer = setTimeout(finish, timeout || 8000);
    pc.addEventListener('icegatheringstatechange', check);
    check();
  });
}
function waitPeerConnected(pc, timeout) {
  if (pc.connectionState === 'connected') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timer);
      pc.removeEventListener('connectionstatechange', check);
      if (error) reject(error); else resolve();
    };
    const check = () => {
      if (pc.connectionState === 'connected') finish();
      else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') finish(new Error('Conexão SFU não estabelecida'));
    };
    const timer = setTimeout(() => finish(new Error('Tempo esgotado ao conectar ao SFU')), timeout || 15000);
    pc.addEventListener('connectionstatechange', check);
    check();
  });
}
function sfuEnqueue(sfu, operation) {
  const next = sfu.queue.then(() => {
    if (sfu.closed || !VC || VC.sfu !== sfu) return;
    return operation();
  });
  sfu.queue = next.catch(() => {});
  return next;
}
function sfuPeer(uid) {
  if (!VC || !VC.sfu) return null;
  if (!VC.peers[uid]) VC.peers[uid] = { audio: null, vstream: null, an: null, buf: null, tracks: [] };
  return VC.peers[uid];
}
function sfuOnTrack(event) {
  const sfu = VC && VC.sfu;
  if (!sfu) return;
  const uid = sfu.midUsers[event.transceiver && event.transceiver.mid];
  if (!uid || uid === myId()) return;
  const peer = sfuPeer(uid);
  if (!peer) return;
  const stream = event.streams && event.streams[0] ? event.streams[0] : new MediaStream([event.track]);
  peer.tracks.push(event.track);
  if (event.track.kind === 'video') {
    peer.vstream = stream;
    event.track.onunmute = () => { if (VC && VC.sfu === sfu) { attachVideos(); if (S.view === 'app') render(); } };
    attachVideos();
    return;
  }
  try {
    if (VC.ctx) {
      const source = VC.ctx.createMediaStreamSource(stream), analyser = VC.ctx.createAnalyser();
      analyser.fftSize = 512; source.connect(analyser); peer.an = analyser; peer.buf = new Uint8Array(512);
    }
  } catch (e) { /* detecção de fala indisponível */ }
  if (!peer.audio) {
    peer.audio = document.createElement('audio');
    peer.audio.autoplay = true; peer.audio.setAttribute('playsinline', '');
    peer.audio.style.display = 'none'; document.body.appendChild(peer.audio);
  }
  peer.audio.srcObject = stream;
  peer.audio.muted = !!(A && A.deafened);
  if (window.SQ_SET) {
    peer.audio.volume = window.SQ_SET.outputVolume();
    const device = window.SQ_SET.outputDevice();
    if (device !== 'default' && peer.audio.setSinkId) peer.audio.setSinkId(device).catch(() => {});
  }
  const play = peer.audio.play(); if (play && play.catch) play.catch(() => {});
}
function sfuDropPeer(uid) {
  const peer = VC && VC.peers[uid];
  if (!peer) return;
  delete VC.peers[uid];
  if (peer.audio) { peer.audio.srcObject = null; peer.audio.remove(); }
  (peer.tracks || []).forEach((track) => { try { track.stop(); } catch (e) { /* já encerrada */ } });
}
async function voiceSfuStart(token) {
  if (!VC || !C || !C.CORE_API_URL || !/^https:\/\//i.test(C.CORE_API_URL)) return false;
  const audioTrack = VC.stream.getAudioTracks()[0];
  if (!audioTrack) throw new Error('Faixa de áudio local ausente');
  const pc = new RTCPeerConnection(ICE);
  const sfu = {
    pc, sessionId: null, queue: Promise.resolve(), closed: false,
    subscribed: new Set(), midUsers: Object.create(null), localMids: [],
    refreshTimer: null, videoSender: null
  };
  VC.sfu = sfu;
  Object.keys(VC.peers).forEach((uid) => voiceDrop(uid));
  pc.ontrack = sfuOnTrack;
  pc.onconnectionstatechange = () => {
    if (!VC || VC.sfu !== sfu) return;
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      toast('A conexão de voz SFU foi interrompida.');
    }
  };
  const audioTx = pc.addTransceiver(audioTrack, { direction: 'sendonly' });
  const videoTx = pc.addTransceiver('video', { direction: 'sendonly' });
  sfu.videoSender = videoTx.sender;
  const created = await sfuApi('/v1/voice/sfu/session', { channelId: VC.ch, trackNames: ['audio', 'video'] }, token);
  if (!created.sessionId) throw new Error('O servidor não retornou uma sessão SFU');
  sfu.sessionId = created.sessionId;
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitIceGathering(pc);
  const localTracks = [
    { location: 'local', mid: audioTx.mid, trackName: 'audio' },
    { location: 'local', mid: videoTx.mid, trackName: 'video' }
  ];
  if (localTracks.some((track) => !track.mid)) throw new Error('Transceiver SFU sem MID');
  const published = await sfuApi('/v1/voice/sfu/publish', {
    channelId: VC.ch, sessionDescription: pc.localDescription, tracks: localTracks
  }, token);
  if (!published.sessionDescription || published.sessionDescription.type !== 'answer') throw new Error('Resposta SDP inválida ao publicar áudio');
  await pc.setRemoteDescription(published.sessionDescription);
  await waitPeerConnected(pc, 15000);
  sfu.localMids = localTracks.map((track) => track.mid);
  sfu.refreshTimer = setInterval(() => voiceSfuRefresh().catch(() => {}), 12000);
  vsend('sfu', {});
  return true;
}
async function maybeStartVoiceSfu() {
  if (!VC || VC.sfu || VC.sfuStarting || voiceRoster(VC.ch).length < 3) return false;
  VC.sfuStarting = true;
  const channel = VC.ch, token = await freshToken().catch(() => null);
  if (!token || !VC || VC.ch !== channel) { if (VC && VC.ch === channel) VC.sfuStarting = false; return false; }
  try {
    await loadVoiceIceServers(token);
    const started = await voiceSfuStart(token);
    if (started) return true;
    return false;
  } catch (error) {
    const failedSfu = VC && VC.ch === channel ? VC.sfu : null;
    if (failedSfu) { failedSfu.channelId = channel; await voiceSfuCleanup(failedSfu, token); if (VC && VC.ch === channel) VC.sfu = null; }
    if (VC && VC.ch === channel) vsend('hello', {});
    toast('SFU indisponível; mantendo P2P nesta chamada.');
    return false;
  } finally {
    if (VC && VC.ch === channel) VC.sfuStarting = false;
  }
}
async function voiceSfuRefresh() {
  const sfu = VC && VC.sfu;
  if (!sfu || sfu.closed) return;
  return sfuEnqueue(sfu, async () => {
    const data = await sfuApi('/v1/voice/sfu/discover', { channelId: VC.ch });
    const publications = Array.isArray(data.publications) ? data.publications : [];
    const activeUsers = new Set(publications.map((publication) => publication.user_id));
    Object.keys(VC.peers).forEach((uid) => { if (!activeUsers.has(uid)) sfuDropPeer(uid); });
    const wanted = [];
    const owners = new Map();
    publications.forEach((publication) => {
      (publication.track_names || []).forEach((trackName) => {
        if (trackName !== 'audio' && trackName !== 'video') return;
        const key = publication.session_id + ':' + trackName;
        owners.set(key, publication.user_id);
        if (!sfu.subscribed.has(key)) wanted.push({ location: 'remote', sessionId: publication.session_id, trackName });
      });
    });
    if (!wanted.length) return;
    const response = await sfuApi('/v1/voice/sfu/subscribe', { channelId: VC.ch, tracks: wanted });
    const results = Array.isArray(response.tracks) ? response.tracks : [];
    const successful = [];
    results.forEach((result, index) => {
      const requested = wanted[index];
      if (!requested || !result || result.errorCode || result.errorDescription || result.status === 'failed') return;
      const key = requested.sessionId + ':' + requested.trackName;
      if (result.mid != null && owners.has(key)) sfu.midUsers[String(result.mid)] = owners.get(key);
      successful.push(key);
    });
    if (!response.sessionDescription || response.sessionDescription.type !== 'offer') {
      if (wanted.length && successful.length !== wanted.length) throw new Error('Uma ou mais assinaturas SFU falharam');
      successful.forEach((key) => sfu.subscribed.add(key));
      return;
    }
    await sfu.pc.setRemoteDescription(response.sessionDescription);
    const answer = await sfu.pc.createAnswer();
    await sfu.pc.setLocalDescription(answer);
    await waitIceGathering(sfu.pc);
    await sfuApi('/v1/voice/sfu/renegotiate', { channelId: VC.ch, sessionDescription: sfu.pc.localDescription });
    successful.forEach((key) => sfu.subscribed.add(key));
    sfu.localMids = sfu.pc.getTransceivers().map((transceiver) => transceiver.mid).filter(Boolean);
  });
}
async function voiceSfuCleanup(sfu, token) {
  if (!sfu) return;
  sfu.closed = true;
  clearInterval(sfu.refreshTimer);
  const mids = sfu.pc ? sfu.pc.getTransceivers().map((transceiver) => transceiver.mid).filter(Boolean) : sfu.localMids || [];
  if (sfu.pc) { sfu.pc.ontrack = null; try { sfu.pc.close(); } catch (e) { /* já fechada */ } }
  if (sfu.sessionId) {
    sfuApi('/v1/voice/sfu/leave', { channelId: VC ? VC.ch : sfu.channelId, mids }, token).catch(() => {});
  }
}
const isDesk = () => window.matchMedia('(min-width:901px)').matches;
const vclock = () => { const t = VC && VC.t0 ? Math.floor((Date.now() - VC.t0) / 1000) : 0; return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
let VC = null; // { ch, stream, peers: { uid: { pc, audio, queue } }, ping }
const vsend = (event, payload) => { if (VC) rtSend(VTOP(VC.ch), 'broadcast', { type: 'broadcast', event, payload: Object.assign({ from: myId() }, payload) }); };
const voiceRoster = (ch) => {
  const ids = Array.from(new Set(((A && A.vrost[ch]) || []).filter(Boolean)));
  if (VC && VC.ch === ch && myId() && !ids.includes(myId())) ids.unshift(myId());
  return ids.slice(0, 10);
};
async function loadVoice() {
  const w = A; if (!w) return;
  try {
    const rows = await sb('/rest/v1/voice_members?select=channel_id,user_id,session_id,seen_at,muted,deafened,video,screen');
    if (A !== w) return;
    const lim = Date.now() - 45000, r = {}, st = {};
    rows.forEach((x) => {
      if (x.user_id && new Date(x.seen_at).getTime() >= lim) {
        (r[x.channel_id] = r[x.channel_id] || []).push(x.user_id);
        st[x.user_id] = { m: !!x.muted || !!x.deafened, d: !!x.deafened, v: !!x.video, s: !!x.screen };
      }
    });
    let viewerRows = [];
    try { viewerRows = await sb('/rest/v1/voice_media_viewers?select=channel_id,viewer_user_id,viewer_session_id,target_user_id,media_kind,seen_at&seen_at=gte.' + encodeURIComponent(new Date(lim).toISOString())); } catch (e) { viewerRows = []; }
    const activeSessions = new Set(rows.filter((x) => x.session_id && new Date(x.seen_at).getTime() >= lim).map((x) => x.channel_id + ':' + x.user_id + ':' + x.session_id));
    const counts = {};
    viewerRows.forEach((x) => { const target = st[x.target_user_id], sessionKey = x.channel_id + ':' + x.viewer_user_id + ':' + x.viewer_session_id; if (!target || !target.v || (x.media_kind === 'screen' ? !target.s : target.s) || !activeSessions.has(sessionKey) || x.viewer_user_id === x.target_user_id) return; const key = x.target_user_id + ':' + x.media_kind; (counts[key] = counts[key] || new Set()).add(x.viewer_user_id); });
    A.vwatchCounts = {}; Object.keys(counts).forEach((key) => { A.vwatchCounts[key] = counts[key].size; });
    A.vrost = r; A.vst = st;
    // A lista de voz pode conter um membro cuja entrada de perfil ainda não foi carregada no cache do servidor.
    const missing = Array.from(new Set(Object.keys(r).flatMap((channelId) => r[channelId])))
      .filter((uid) => { const cached = findPerson(uid); return uid !== myId() && (!cached || !cached.avatar); });
    if (missing.length) {
      try {
        const profiles = await sb('/rest/v1/profiles?select=id,username,display_name,avatar_path,last_seen,presence,deactivated_at,profile_updated_at,plan&id=in.(' + missing.join(',') + ')');
        const full = await sb('/rest/v1/rpc/profiles_full', { method: 'POST', body: { p_ids: missing.slice(0, 200) } }).catch(() => []);
        const fullBy = {}; (full || []).forEach((p) => { fullBy[p.id] = p; });
        profiles.forEach((p) => {
          const profile = person(Object.assign({ bio: '', status_text: '', accent: '#9D8CCF', created_at: null }, p, fullBy[p.id] || {}), p.id, '');
          A.known[p.id] = profile;
          SERVERS.forEach((server) => {
            if (server.voice.some((channel) => (r[channel.id] || []).includes(p.id))) server.byId[p.id] = profile;
          });
        });
      } catch (e) { /* a chamada ainda mostra o participante com avatar genérico */ }
    }
    if (VC && (r[VC.ch] || []).length >= 3) maybeStartVoiceSfu().catch(() => {});
    if (A.vwatch && !(st[A.vwatch] && st[A.vwatch].v)) voiceStopWatching(); else if (A.vwatch && VC && VC.viewerKind !== (st[A.vwatch].s ? 'screen' : 'camera')) voiceStartWatching(A.vwatch);
    if (S.view === 'app' && A.world === 'ready') render();
  } catch (e) { /* sem lista de voz */ }
}
function liveViewerCount(uid, st) { const state = st || A.vst[uid] || {}; return Number(A.vwatchCounts && A.vwatchCounts[uid + ':' + (state.s ? 'screen' : 'camera')]) || 0; }
function liveBadgeHTML(count) { return '<span class="voice-live-badge" title="Ao vivo · ' + count + ' ' + (count === 1 ? 'pessoa assistindo' : 'pessoas assistindo') + '"><b>AO VIVO</b><span class="voice-live-eye" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></svg></span><strong>' + count + '</strong></span>'; }
async function voiceStartWatching(uid) { if (!VC || !uid || uid === myId()) return; const st = A.vst[uid] || {}, kind = st.s ? 'screen' : 'camera'; if (!st.v) return; if (A.vwatch === uid && VC.viewerKind === kind) { voiceStopWatching(); return; } if (VC.viewerKind) await rpc('voice_media_viewer_end', { p_session: VC.sessionId }).catch(() => {}); clearInterval(VC.watchPing); A.vwatch = uid; VC.viewerKind = kind; try { await rpc('voice_media_viewer_start', { p_channel: VC.ch, p_target_user: uid, p_session: VC.sessionId, p_kind: kind }); } catch (e) { A.vwatch = null; VC.viewerKind = null; toast('Não foi possível iniciar a visualização.'); render(); return; } VC.watchPing = setInterval(() => { if (VC && VC.viewerKind) rpc('voice_media_viewer_ping', { p_session: VC.sessionId }).catch(() => {}); }, 12000); loadVoice(); render(); }
function voiceStopWatching() { if (!VC) { A.vwatch = null; return; } const session = VC.sessionId; clearInterval(VC.watchPing); VC.watchPing = null; VC.viewerKind = null; A.vwatch = null; rpc('voice_media_viewer_end', { p_session: session }).catch(() => {}); loadVoice(); render(); }
function voiceApply() {
  if (!VC) return;
  const off = A.muted || A.deafened || VC.canSpeak === false;
  const ptt = !!(window.SQ_SET && window.SQ_SET.P('ptt'));
  VC.stream.getAudioTracks().forEach((t) => { t.enabled = !off && (!ptt || !!A.pttDown); });
  Object.keys(VC.peers).forEach((u) => { if (VC.peers[u].audio) VC.peers[u].audio.muted = !!A.deafened; });
}
/* sensibilidade do microfone: só transmite quando o volume passa do limite (Personalizado = controle seu; Isolamento = limite fixo; Estúdio = sempre aberto) */
let VCG = null;
function vadTick() {
  if (!VCG || !VC) return;
  const prof = SPV('input_profile', 'custom'); let thr = 0;
  if (prof === 'custom') thr = 0.003 + ((100 - Number(SPV('sens', 40))) / 100) * 0.018; else if (prof === 'isolation') thr = 0.009;
  VCG.an.getByteTimeDomainData(VCG.buf);
  let sum = 0; for (let i = 0; i < VCG.buf.length; i++) { const v = (VCG.buf[i] - 128) / 128; sum += v * v; }
  const rms = Math.sqrt(sum / VCG.buf.length), now = Date.now(), hold = SPV('adv_vad', true) ? 650 : 400;
  if (!thr || rms >= thr) VCG.hold = now + hold;
  VCG.gate.gain.value = now <= VCG.hold ? 1 : 0;
}
function voiceSessionId() { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20); }
function voiceSessionReplaced() { if (!VC) return; voiceLeave(true, true); loadVoice(); toast('Sua chamada foi transferida para outro dispositivo. Este dispositivo foi desconectado.'); }
function voicePermissionRevoked() { if (!VC) return; voiceLeave(true, true); loadVoice(); toast('Seu acesso a este canal de voz foi removido. Você foi desconectado.'); }
async function voiceJoin(ch) {
  if (VC && VC.ch === ch) return;
  const voiceServer = SERVERS.find((server) => server.voice.some((channel) => channel.id === ch));
  if (voiceServer && showRules(voiceServer,ch)) return;
  if (voiceServer) await rpc('cleanup_stale_temporary_memberships', { p_server: voiceServer.id }).catch(() => {});
  if (VC && SPV('warn_switch', true) && !window.confirm('Você já está em um canal de voz. Sair dele e entrar neste?')) return;
  if (VC) {
    const currentVoiceServer = SERVERS.find((server) => server.voice.some((channel) => channel.id === VC.ch));
    voiceLeave(true, !!(voiceServer && currentVoiceServer && voiceServer.id === currentVoiceServer.id));
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof RTCPeerConnection === 'undefined') return toast('Este navegador não permite chamadas de voz.');
  let stream;
  const wantAudio = window.SQ_SET ? window.SQ_SET.audioConstraints() : { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: wantAudio }); }
  catch (e0) { try { delete wantAudio.deviceId; stream = await navigator.mediaDevices.getUserMedia({ audio: wantAudio }); } catch (e) { stream = null; } }
  if (!stream) return toast('Não consegui usar o microfone. Libere o microfone para este site no navegador e tente de novo.');
  const sessionId = voiceSessionId();
  try { await rpc('voice_join_session', { p_channel: ch, p_session: sessionId }); }
  catch (e) { stream.getTracks().forEach((t) => t.stop()); return toast(errText(e)); }
  let canSpeak = true;
  try { canSpeak = (await rpc('can_speak_in_channel', { p_channel: ch })) !== false; } catch (e) { /* compatibilidade durante a implantação da migration */ }
  if (!canSpeak) A.muted = true;
  let raw = stream, gain = null, ctx = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC({ latencyHint: 'interactive' }); if (ctx.resume) await ctx.resume().catch(() => {});
    const src = ctx.createMediaStreamSource(raw); gain = ctx.createGain(); gain.gain.value = SPV('in_vol', 100) / 100;
    const dest = ctx.createMediaStreamDestination(), gate = ctx.createGain(), an = ctx.createAnalyser(); an.fftSize = 512;
    src.connect(gain); gain.connect(gate); gate.connect(dest); gain.connect(an); stream = dest.stream; VCG = { gate, an, buf: new Uint8Array(an.fftSize), hold: 0 };
  } catch (e) { try { if (ctx) ctx.close(); } catch (e2) { /* ok */ } ctx = null; gain = null; stream = raw; }
  const voiceToken = await freshToken().catch(() => null);
  VC = { ch, sessionId, t0: Date.now(), stream, raw, ctx, gain, canSpeak, vad: VCG ? setInterval(vadTick, 80) : 0, peers: {}, tlast: {}, talkT: setInterval(talkTick, 120), ping: setInterval(() => { const active = VC; if (!active || active.sessionId !== sessionId) return; rpc('voice_ping_session', { p_channel: ch, p_session: sessionId }).then(async () => { let allowed; try { allowed = await rpc('can_speak_in_channel', { p_channel: ch }); } catch (e) { return; } if (VC && VC.sessionId === sessionId && typeof allowed === 'boolean' && VC.canSpeak !== allowed) { VC.canSpeak = allowed; if (!allowed) A.muted = true; voiceApply(); voiceState(); toast(allowed ? 'Sua permissão para falar foi restaurada. Você pode ativar o microfone.' : 'Você pode ouvir, mas não tem permissão para falar nesta sala.'); } }).catch((e) => { const message = errText(e); if (/missing_channel_permission/i.test(message)) voicePermissionRevoked(); else if (/voice_session_replaced|voice_session_missing|not_in_voice/i.test(message)) voiceSessionReplaced(); }); }, 10000) };
  voiceApply();
  if (window.SQ_SET) { window.SQ_SET.fx('join'); window.SQ_SET.entrySound((SERVERS.find((x) => (x.voice || []).some((c) => c.id === ch)) || {}).id); }
  A.voice = ch;
  voiceState();
  await loadVoice();
  await maybeStartVoiceSfu();
  if (voiceToken) voiceRtJoin(voiceToken);
  render();
}
function voiceRtJoin(t) {
  if (!VC) return;
  rtSend(VTOP(VC.ch), 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: true }, access_token: t });
}
function voiceHello() {
  if (VC && VC.sfu) {
    voiceSfuRefresh().catch(() => {});
    vsend('hello', {});
    return;
  }
  vsend('hello', {});
}
function voicePeer(uid) {
  if (VC.peers[uid]) return VC.peers[uid];
  const pc = new RTCPeerConnection(ICE), peer = { pc, audio: null, queue: [], neg: false, making: false, polite: myId() > uid, vstream: null, vsender: null, an: null, buf: null, reconnectTimer: null, restartCount: 0 };
  VC.peers[uid] = peer;
  VC.stream.getAudioTracks().forEach((tr) => pc.addTrack(tr, VC.stream));
  try { peer.vsender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender; } catch (e) { peer.vsender = null; }
  if (VC.vstream) addVideoTrack(peer);
  pc.onicecandidate = (e) => { if (e.candidate) vsend('ice', { to: uid, cand: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
  pc.onnegotiationneeded = async () => {
    if (!peer.neg || !VC) return;
    try { peer.making = true; const o = await pc.createOffer(); if (pc.signalingState !== 'stable') return; await pc.setLocalDescription(o); vsend('offer', { to: uid, sdp: pc.localDescription.sdp }); }
    catch (e) { /* tenta de novo na próxima mudança */ }
    finally { peer.making = false; }
  };
  pc.ontrack = (e) => {
    if (e.track.kind === 'video') {
      peer.vstream = e.streams && e.streams[0] ? e.streams[0] : (peer.vstream || new MediaStream());
      if (!peer.vstream.getTracks().includes(e.track)) peer.vstream.addTrack(e.track);
      e.track.onunmute = () => { if (VC && VC.peers[uid] === peer) { attachVideos(); if (S.view === 'app') render(); } };
      attachVideos(); return;
    }
    try { if (VC && VC.ctx) { const src = VC.ctx.createMediaStreamSource(e.streams[0]), an = VC.ctx.createAnalyser(); an.fftSize = 512; src.connect(an); peer.an = an; peer.buf = new Uint8Array(512); } } catch (e2) { /* sem detecção de fala */ }
    if (!peer.audio) { const a = document.createElement('audio'); a.autoplay = true; a.setAttribute('playsinline', ''); a.style.display = 'none'; document.body.appendChild(a); peer.audio = a; }
    peer.audio.srcObject = e.streams[0]; peer.audio.muted = !!(A && A.deafened);
    if (window.SQ_SET) { peer.audio.volume = window.SQ_SET.outputVolume(); const od = window.SQ_SET.outputDevice(); if (od !== 'default' && peer.audio.setSinkId) peer.audio.setSinkId(od).catch(() => {}); }
    const pr = peer.audio.play(); if (pr && pr.catch) pr.catch(() => {});
  };
  pc.oniceconnectionstatechange = () => {
    if (!VC || VC.peers[uid] !== peer) return;
    if (pc.iceConnectionState === 'failed') { try { pc.restartIce(); peer.restartCount++; } catch (e) { /* ICE restart indisponível */ } }
    else if (pc.iceConnectionState === 'disconnected') {
      clearTimeout(peer.reconnectTimer);
      peer.reconnectTimer = setTimeout(() => { if (VC && VC.peers[uid] === peer && pc.iceConnectionState === 'disconnected') { try { pc.restartIce(); peer.restartCount++; } catch (e) { /* reconexão indisponível */ } } }, 2500);
    } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') { clearTimeout(peer.reconnectTimer); peer.reconnectTimer = null; }
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'closed') voiceDrop(uid); else if (pc.connectionState === 'failed' && pc.iceConnectionState !== 'failed') { try { pc.restartIce(); peer.restartCount++; } catch (e) { voiceDrop(uid); } } };
  return peer;
}
function voiceDrop(uid) {
  if (!VC || !VC.peers[uid]) return;
  const p = VC.peers[uid]; delete VC.peers[uid]; clearTimeout(p.reconnectTimer);
  try { p.pc.close(); } catch (e) { /* já fechado */ }
  if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
}
async function voiceOffer(uid) {
  if (!VC || VC.peers[uid]) return;
  const peer = voicePeer(uid);
  try { const o = await peer.pc.createOffer(); await peer.pc.setLocalDescription(o); vsend('offer', { to: uid, sdp: peer.pc.localDescription.sdp }); }
  catch (e) { voiceDrop(uid); }
}
async function voiceSignal(ev, d) {
  if (!VC || !d.from || d.from === myId() || (d.to && d.to !== myId())) return;
  const uid = d.from;
  if (VC.sfu) {
    if (ev === 'hello' || ev === 'hi' || ev === 'bye' || ev === 'sfu') voiceSfuRefresh().catch(() => {});
    else if (ev === 'sfx' && typeof d.id === 'string' && Object.prototype.hasOwnProperty.call(SFX, d.id)) { sfxPlay(d.id); showFx(uid, d.id); }
    return;
  }
  if (ev === 'sfu') { maybeStartVoiceSfu().catch(() => {}); return; }
  try {
    if (ev === 'hello') { voiceDrop(uid); vsend('hi', { to: uid }); if (myId() < uid) voiceOffer(uid); }
    else if (ev === 'hi') { if (myId() < uid) voiceOffer(uid); }
    else if (ev === 'offer') {
      const peer = VC.peers[uid] || voicePeer(uid);
      const collision = peer.making || peer.pc.signalingState !== 'stable';
      if (collision && !peer.polite) return;
      if (collision) await peer.pc.setLocalDescription({ type: 'rollback' });
      await peer.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
      const an = await peer.pc.createAnswer(); await peer.pc.setLocalDescription(an);
      vsend('answer', { to: uid, sdp: peer.pc.localDescription.sdp });
      peer.neg = true;
      peer.queue.splice(0).forEach((c) => peer.pc.addIceCandidate(c).catch(() => {}));
    } else if (ev === 'answer') {
      const peer = VC.peers[uid]; if (!peer) return;
      await peer.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
      peer.neg = true;
      peer.queue.splice(0).forEach((c) => peer.pc.addIceCandidate(c).catch(() => {}));
    } else if (ev === 'ice') {
      const peer = VC.peers[uid]; if (!peer || !d.cand) return;
      if (peer.pc.remoteDescription) peer.pc.addIceCandidate(d.cand).catch(() => {}); else peer.queue.push(d.cand);
    } else if (ev === 'sfx') { if (typeof d.id === 'string' && Object.prototype.hasOwnProperty.call(SFX, d.id)) { sfxPlay(d.id); showFx(uid, d.id); } }
    else if (ev === 'bye') voiceDrop(uid);
  } catch (e) { const p = VC && VC.peers[uid]; if (!p || !p.neg) voiceDrop(uid); }
}
/* ---- estado, câmera, tela, quem fala, efeitos ---- */
function voiceState() {
  if (!VC) return;
  rpc('voice_set_state_session', { p_session: VC.sessionId, p_muted: !!A.muted || VC.canSpeak === false, p_deafened: !!A.deafened, p_video: !!VC.cam, p_screen: !!VC.scr }).catch((e) => { if (/voice_session_replaced|voice_session_missing|not_in_voice/i.test(errText(e))) voiceSessionReplaced(); });
}
function addVideoTrack(peer) {
  const tr = VC && VC.vstream && VC.vstream.getVideoTracks()[0]; if (!tr || !peer.vsender) return;
  peer.vsender.replaceTrack(tr).catch(() => {});
}
function voiceStopVideo(quiet) {
  if (!VC || !VC.vstream) return;
  VC.vstream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  if (VC.sfu && VC.sfu.videoSender) VC.sfu.videoSender.replaceTrack(null).catch(() => {});
  else Object.keys(VC.peers).forEach((u) => { const p = VC.peers[u]; if (p.vsender) p.vsender.replaceTrack(null).catch(() => {}); });
  VC.vstream = null; VC.cam = false; VC.scr = false;
  if (!quiet) { voiceState(); if (S.view === 'app') render(); }
}
function voiceSetVideo(st, kind) {
  voiceStopVideo(true);
  VC.vstream = st; VC.cam = kind === 'cam'; VC.scr = kind === 'scr';
  const tr = st.getVideoTracks()[0]; if (tr) tr.onended = () => { if (VC && VC.vstream === st) voiceStopVideo(); };
  if (VC.sfu && VC.sfu.videoSender) VC.sfu.videoSender.replaceTrack(tr).catch(() => {});
  else Object.keys(VC.peers).forEach((u) => addVideoTrack(VC.peers[u]));
  voiceState(); render();
}
async function voiceCam() {
  if (!VC) return;
  if (VC.cam) return voiceStopVideo();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('Este navegador não permite usar a câmera.');
  try { voiceSetVideo(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } }), 'cam'); }
  catch (e) { toast('Não consegui usar a câmera. Libere a câmera para este site no navegador e tente de novo.'); }
}
async function voiceScreen() {
  if (!VC) return;
  if (VC.scr) return voiceStopVideo();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return toast('Este aparelho não permite compartilhar a tela.');
  try { voiceSetVideo(await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 20, max: 30 }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }), 'scr'); }
  catch (e) { /* a pessoa cancelou */ }
}
function attachVideos() {
  if (!VC) return;
  document.querySelectorAll('video[data-vs]').forEach((v) => {
    const u = v.dataset.vs, st = u === myId() ? VC.vstream : (VC.peers[u] && VC.peers[u].vstream);
    if (st && v.srcObject !== st) { v.srcObject = st; const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); }
  });
}
const rmsOf = (an, buf) => { an.getByteTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; } return Math.sqrt(sum / buf.length); };
function talkTick() {
  if (!VC) return;
  const now = Date.now(), me = myId();
  if (VCG && VC.canSpeak !== false && !(A.muted || A.deafened) && VCG.gate.gain.value > 0 && rmsOf(VCG.an, VCG.buf) > 0.02) VC.tlast[me] = now;
  Object.keys(VC.peers).forEach((u) => { const p = VC.peers[u]; if (p.an && rmsOf(p.an, p.buf) > 0.015) VC.tlast[u] = now; });
  document.querySelectorAll('.vt[data-vt]').forEach((el) => el.classList.toggle('talk', now - (VC.tlast[el.dataset.vt] || 0) < 350));
  const tm = document.getElementById('vtm'); if (tm) { const c = vclock(); if (tm.textContent !== c) tm.textContent = c; }
}
const fxMenuHTML = (cls) => `<div class="vfxp${cls ? ' ' + cls : ''}" role="menu" aria-label="Efeitos sonoros">${Object.keys(SFX).map((k) => `<button type="button" class="hov" role="menuitem" data-act="vsfx" data-id="${k}"><span>${SFX[k][1]}</span><small>${SFX[k][0]}</small></button>`).join('')}</div>`;
const SFX = { bell: ['Sino', '🔔'], horn: ['Buzina', '📣'], clap: ['Aplausos', '👏'], drum: ['Tambor', '🥁'], coin: ['Moeda', '🪙'], sad: ['Trombone triste', '😢'], siren: ['Sirene', '🚨'], pop: ['Plim', '✨'] };
function sfxPlay(id) {
  if (!VC || A.deafened || !Object.prototype.hasOwnProperty.call(SFX, id)) return;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let ctx = VC.ctx || VC.sfx; if (!ctx) { try { ctx = VC.sfx = new AC(); } catch (e) { return; } }
  if (ctx.resume) ctx.resume().catch(() => {});
  const t0 = ctx.currentTime, vol = 0.18 * (window.SQ_SET ? window.SQ_SET.outputVolume() : 1);
  const tone = (f, at, dur, type, to) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0 + at); if (to) o.frequency.linearRampToValueAtTime(to, t0 + at + dur); g.gain.setValueAtTime(vol, t0 + at); g.gain.exponentialRampToValueAtTime(0.001, t0 + at + dur); o.connect(g); g.connect(ctx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.02); };
  const noise = (at, dur) => { const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), dd = b.getChannelData(0); for (let i = 0; i < n; i++) dd[i] = (Math.random() * 2 - 1) * (1 - i / n); const sr = ctx.createBufferSource(), g = ctx.createGain(); sr.buffer = b; g.gain.value = vol * 1.6; sr.connect(g); g.connect(ctx.destination); sr.start(t0 + at); };
  if (id === 'bell') { tone(880, 0, 1.2); tone(1320, 0, 1); }
  else if (id === 'horn') tone(220, 0, 0.8, 'sawtooth');
  else if (id === 'clap') for (let i = 0; i < 7; i++) noise(i * 0.09, 0.08);
  else if (id === 'drum') { tone(150, 0, 0.3, 'sine', 50); tone(150, 0.35, 0.3, 'sine', 50); }
  else if (id === 'coin') { tone(988, 0, 0.12, 'square'); tone(1319, 0.1, 0.5, 'square'); }
  else if (id === 'sad') { tone(392, 0, 0.35, 'sawtooth'); tone(370, 0.35, 0.35, 'sawtooth'); tone(349, 0.7, 0.35, 'sawtooth'); tone(330, 1.05, 0.9, 'sawtooth', 290); }
  else if (id === 'siren') { tone(600, 0, 0.5, 'sine', 900); tone(900, 0.5, 0.5, 'sine', 600); }
  else { tone(660, 0, 0.08, 'triangle'); tone(990, 0.08, 0.18, 'triangle'); }
}
function showFx(uid, id) {
  const el = document.querySelector('.vt[data-vt="' + uid + '"]'); if (!el) return;
  const sp = document.createElement('span'); sp.className = 'vfx'; sp.textContent = SFX[id][1]; el.appendChild(sp); setTimeout(() => sp.remove(), 1700);
}
function voiceSfx(id) {
  if (!VC || !Object.prototype.hasOwnProperty.call(SFX, id) || Date.now() - (VC.sfxAt || 0) < 1500) return;
  VC.sfxAt = Date.now(); A.vfxOpen = false;
  sfxPlay(id); vsend('sfx', { id }); showFx(myId(), id); render();
}
function voiceLeave(quiet, preserveTemporary) {
  if (!VC) return;
  if (window.SQ_SET && !quiet) window.SQ_SET.fx('leave');
  const v = VC; if (v.viewerKind) { clearInterval(v.watchPing); rpc('voice_media_viewer_end', { p_session: v.sessionId }).catch(() => {}); A.vwatch = null; } vsend('bye', {});
  VC = null;
  if (v.sfu) {
    v.sfu.channelId = v.ch;
    voiceSfuCleanup(v.sfu, null);
  }
  clearInterval(v.ping); clearInterval(v.vad); clearInterval(v.talkT); VCG = null;
  if (v.vstream) v.vstream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  if (v.sfx) { try { v.sfx.close(); } catch (e) { /* ok */ } }
  Object.keys(v.peers).forEach((u) => { const p = v.peers[u]; clearTimeout(p.reconnectTimer); try { p.pc.close(); } catch (e) { /* já fechado */ } if (p.audio) { p.audio.srcObject = null; p.audio.remove(); } });
  v.stream.getTracks().forEach((t) => t.stop());
  if (v.raw && v.raw !== v.stream) v.raw.getTracks().forEach((t) => t.stop());
  if (v.ctx) { try { v.ctx.close(); } catch (e) { /* ok */ } }
  rtSend(VTOP(v.ch), 'phx_leave', {});
  if (A) A.voice = null;
  if (v.sessionId) rpc('voice_leave_session', { p_session: v.sessionId, p_remove_temporary: !preserveTemporary }).catch(() => {});
  if (A && A.vrost) { A.vrost[v.ch] = (A.vrost[v.ch] || []).filter((u) => u !== myId()); }
  if (!quiet && S.view === 'app') render();
}
let wrTimer = null;
function reloadSoon() { clearTimeout(wrTimer); const w = A; wrTimer = setTimeout(() => { if (A === w && S.view === 'app') loadWorld(); }, 400); }
function rtChange(d) {
  if (!d || !A) return;
  if(d.table==='moderation_signals'){
    clearTimeout(A.noticeTimer);
    A.noticeTimer=setTimeout(()=>checkMemberNotice(),180);
    return;
  }
  if (d.table === 'voice_media_viewers') { loadVoice(); return; }
   if (d.table === 'voice_members') { const row = (d.type === 'DELETE' ? d.old_record : d.record) || {}; if (VC && row.user_id === myId() && row.channel_id === VC.ch && ((d.type === 'DELETE' && row.session_id === VC.sessionId) || (d.type !== 'DELETE' && row.session_id && row.session_id !== VC.sessionId))) voiceSessionReplaced(); loadVoice(); return; }
  const r = d.record || {}, old = d.old_record || {};
  if (d.table === 'friendships') {
    if (d.type === 'INSERT' && r.requester && r.requester !== myId()) toast('Novo pedido de amizade');
    else if (d.type === 'UPDATE' && r.status === 'accepted' && r.requester === myId()) toast('Seu pedido de amizade foi aceito');
    reloadSoon(); return;
  }
  if (d.type === 'INSERT') {
    const ch = r.channel_id, th = A.threads[ch];
    if (r.thread_of) { if (r.author_id !== myId()) { loadTc(ch); const tm = A.modal; if (tm && tm.type === 'thread' && String(tm.parent.id) === String(r.thread_of)) loadReplies(tm); } return; }
    if (r.author_id !== myId() && !serverOfChan(ch) && !A.dmUser[ch]) { reloadSoon(); return; }
    if (r.author_id !== myId() && A.dmUser[ch] && !A.blocked.has(r.author_id) && (curKey() !== ch || document.hidden) && !(A.me && A.me.presence === 'dnd')) { const f = dmPeer(ch); toast('Nova mensagem de ' + (f ? f.name : 'um amigo')); if (window.SQ_SET) window.SQ_SET.notify('message', 'Nova mensagem de ' + (f ? f.name : 'um amigo'), String(r.content || '').slice(0, 120)); A.unread[ch] = 1; if (!th) reloadSoon(); else render(); }
    if (r.author_id !== myId() && serverOfChan(ch) && !A.blocked.has(r.author_id) && !(A.me && A.me.presence === 'dnd')) { const srv = serverOfChan(ch), f = findPerson(r.author_id), content = String(r.content || ''), everyone = /@(everyone|here)\b/i.test(content), memberRoles = (srv.byId[myId()] && srv.byId[myId()].roleIds) || [], role = memberRoles.some((id) => content.includes('<@&' + id + '>')), mention = mentionsMe(content) || everyone || role; if (mention) toast((f ? f.name : 'Alguém') + ' mencionou você'); if (window.SQ_SET && (curKey() !== ch || document.hidden)) window.SQ_SET.notify('server_message', (f ? f.name : 'Alguém') + (mention ? ' mencionou você' : ' enviou uma mensagem'), content.slice(0, 120), { serverId: srv.id, mention, everyone, role }); }
    if (!th || th.some((x) => x.id === r.id)) return;
    th.push(mapMsg(r));
    if (A.typing) delete A.typing[ch + '|' + r.author_id];
    if (curKey() === ch) { paintMsgs(false); updateTyping(); markCur(); }
  } else if (d.type === 'UPDATE') {
    const th = A.threads[r.channel_id], x = th && th.find((y) => y.id === r.id);
    if (x) { x.text = r.content; x.edited = !!r.edited_at; x.sensitivity = r.attachment_sensitivity || 'none'; if (curKey() === r.channel_id) paintMsgs('keep'); }
  } else if (d.type === 'DELETE') {
    const id = old.id; let hit = null;
    Object.keys(A.threads).forEach((k) => { const th = A.threads[k]; if (th.some((y) => y.id === id)) { A.threads[k] = th.filter((y) => y.id !== id); hit = k; } });
    if (hit && curKey() === hit) paintMsgs('keep');
  }
}
function rtTyping(p) {
  if (!p || !A || p.uid === myId() || !p.ch) return;
  if (A.blocked.has(p.uid)) return;
  A.typing[p.ch + '|' + p.uid] = { name: String(p.name || 'Alguém').slice(0, 40), t: Date.now() };
  updateTyping();
}
function sendTyping() {
  const key = curKey(); if (!key || !RT.ok || Date.now() - RT.last < 3000) return;
  RT.last = Date.now();
  rtSend('realtime:sq', 'broadcast', { type: 'broadcast', event: 'typing', payload: { ch: key, uid: myId(), name: (A.me && A.me.name) || displayName() } });
}
function updateTyping() {
  const el = document.getElementById('typing'); if (!el || !A) return;
  const key = curKey(), now = Date.now();
  const names = Object.keys(A.typing).filter((k) => k.startsWith(key + '|') && now - A.typing[k].t < 5000).map((k) => A.typing[k].name);
  el.textContent = !names.length ? '' : names.length === 1 ? names[0] + ' está digitando…' : names.length === 2 ? names[0] + ' e ' + names[1] + ' estão digitando…' : 'Várias pessoas estão digitando…';
}
async function sendTo(key, text, img, alt, sensitivity = 'none', extra = [], sendId = null) {
  const sessionState = A, sessionOwner = myId();
  if (serverOfChan(key)?.verification?.pending) throw new Error('verification_required');
  if (serverOfChan(key)?.policy?.pending) throw new Error('rules_required');
  const body = { channel_id: key, content: text };
  if (img) {
    body.attachment_path = img;
    body.attachment_sensitivity = ['none', 'sexual', 'graphic', 'sexual+graphic'].includes(sensitivity) ? sensitivity : 'none';
  }
  if (img && alt) body.attachment_alt = alt;
  if (extra.length) body.extra_attachments = extra;
  if (sendId) body.attachment_send_id = sendId;
  const lookup = async () => {
    if (A !== sessionState || myId() !== sessionOwner) throw new Error('not_authenticated');
    const rows = await sb('/rest/v1/messages?select=' + FIELDS + '&author_id=eq.' + encodeURIComponent(sessionOwner) + '&channel_id=eq.' + encodeURIComponent(key) + '&attachment_send_id=eq.' + encodeURIComponent(sendId) + '&limit=1');
    return rows?.[0] || null;
  };
  let rows, recovered = false;
  if (sendId) {
    const existing = await lookup();
    if (existing) { rows = [existing]; recovered = true; }
  }
  if (!rows) {
    if (A !== sessionState || myId() !== sessionOwner) throw new Error('not_authenticated');
    try {
      rows = await sb('/rest/v1/messages?select=' + FIELDS, { method: 'POST', body, prefer: 'return=representation' });
      if (!rows?.length) throw new Error('automod_block');
    } catch (error) {
      if (!sendId) throw error;
      let existing;
      try { existing = await lookup(); } catch { throw error; }
      if (!existing) {
        if (error?.message === 'upload_reservation_expired') throw Object.assign(new Error('upload_reservation_expired'),{status:error.status,confirmedLookup:true});
        throw error;
      }
      rows = [existing]; recovered = true;
    }
  }
  if (A !== sessionState || myId() !== sessionOwner) return;
  const m = mapMsg(rows[0]), th = A.threads[key];
  if (th && !th.some((x) => x.id === m.id)) th.push(m);
  if (!recovered && window.SQ_PUSH && typeof window.SQ_PUSH.dispatch === 'function') {
    void window.SQ_PUSH.dispatch(m.id).catch((error) => console.warn('Push dispatch failed:', error?.message || error));
  }
}
function syncSend() {
  const b = document.getElementById('send-btn');
  if (b && A) {
    const documents = documentDraft?.snapshot().length || 0;
    b.hidden = !imageDraft.snapshot().length && !documents && !A.draft.trim() && !SPV('send_btn', false);
    b.disabled = imageDraft.busy || A.sending || !!documentDraft?.busy || (documents>0 && !documentSendEnabled);
  }
}
async function shrinkMax(file, max) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  try { c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); } finally { bmp.close?.(); }
  const encode = quality => new Promise((res, rej) => c.toBlob((b) => (b && b.type === 'image/jpeg' ? res(b) : rej(new Error('img'))), 'image/jpeg', quality));
  let blob = await encode(0.82);
  if (blob.size > 512*1024) { const smaller = await encode(0.74); if (smaller.size < blob.size) blob = smaller; }
  c.width = c.height = 1;
  return blob;
}
function clearImageDraft() {
  draftGeneration++;
  imageDraft.clear();
  documentDraft?.clear(); documentSender?.clear(); documentProgress='';
  uploadedDraftImages.clear();
  pendingImagePublication = null; imageRetrySendId = null;
  imageProgress = '';
}
function syncDraftScope() {
  const owner = myId(), key = A ? curKey() : '';
  if (draftScopeState !== A || draftScopeOwner !== owner || draftScopeKey !== key) {
    clearImageDraft();
    draftScopeState = A; draftScopeOwner = owner; draftScopeKey = key;
  }
  imageDraft.setScope(owner, key);
  documentDraft?.setScope(owner,key);
}
function documentDraftHTML() {
  if(!documentDraftEnabled || !documentDraft)return '';
  const html=window.SQ_DOCUMENT_DRAFT.renderDocumentDraft(documentDraft.snapshot(),documentDraft.busy||!!documentSender?.busy||!!documentSender?.pending)
    .replaceAll('data-remove-document=','data-act="remove-document" data-id=');
  return html+(documentProgress?'<p class="doc-draft-status" role="status">'+esc(documentProgress)+'</p>':'');
}
function syncDocumentDraft(){
  const slot=document.getElementById('document-draft');
  if(slot)slot.innerHTML=documentDraftHTML();
  syncSend();
}
async function addDraftDocuments(files){
  if(!documentDraftEnabled||!A||!curKey()||A.sending||documentDraft.busy||documentSender?.pending||!document.getElementById('msg')||document.getElementById('msg').disabled||showRules(serverOfChan(curKey())))return;
  if(imageDraft.busy||imageDraft.snapshot().length||pendingImagePublication)return toast('Envie ou remova as imagens antes de anexar documentos.');
  syncDraftScope();
  const state=A,key=curKey(),owner=myId(),generation=draftGeneration;
  const pending=documentDraft.add(files);syncDocumentDraft();
  const result=await pending;
  if(A!==state||myId()!==owner||curKey()!==key||generation!==draftGeneration)return;
  const reasons={limit:'Até cinco documentos por mensagem.',type:'Use PDF, DOCX, XLSX, PPTX ou ZIP.',size:'Limite de 15 MiB por documento.',name:'Nome de arquivo inválido.',signature:'O conteúdo não corresponde ao formato.',read:'Não foi possível ler o arquivo.'};
  if(result.rejected.length)toast(reasons[result.rejected[0]]||'Não foi possível anexar o documento.');
  syncDocumentDraft();document.getElementById('msg')?.focus({preventScroll:true});
}
function pickDocument(){
  if(!documentDraftEnabled||!A||!curKey()||A.sending||documentDraft.busy||documentSender?.pending||!document.getElementById('msg')||document.getElementById('msg').disabled)return;
  if(imageDraft.busy||imageDraft.snapshot().length||pendingImagePublication)return toast('Envie ou remova as imagens antes de anexar documentos.');
  if(documentDraft.snapshot().length>=5)return toast('Até cinco documentos por mensagem.');
  syncDraftScope();
  const state=A,key=curKey(),owner=myId(),generation=draftGeneration;
  const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='.pdf,.docx,.xlsx,.pptx,.zip';
  input.addEventListener('change',()=>{if(A===state&&myId()===owner&&curKey()===key&&draftGeneration===generation&&input.files?.length)void addDraftDocuments(input.files);});
  input.click();
}
async function sendDocuments(){
  if(!documentSendEnabled||!documentSender)return toast('Prévia de documentos: o envio ainda não foi liberado.');
  if(!A||A.sending||!curKey()||documentDraft.busy||showRules(serverOfChan(curKey())))return;
  const state=A,key=curKey(),owner=myId(),generation=draftGeneration,caption=A.draft;
  const current=()=>A===state&&myId()===owner&&curKey()===key&&draftGeneration===generation;
  state.sending=true;syncDocumentDraft();
  try{
    const result=await documentSender.send({channel:key,items:documentDraft.snapshot(),caption,current,onProgress:message=>{if(current()){documentProgress=message;syncDocumentDraft();}}});
    if(!current())return;
    documentDraft.clear();
    if(A.draft.trim()===result.caption){A.draft='';const input=document.getElementById('msg');if(input)input.value='';}
    const rows=await sb('/rest/v1/messages?select='+FIELDS+'&channel_id=eq.'+encodeURIComponent(key)+'&id=eq.'+encodeURIComponent(result.id)+'&limit=1');
    if(current()&&rows?.[0]&&A.threads[key]&&!A.threads[key].some(x=>String(x.id)===result.id))A.threads[key].push(mapMsg(rows[0]));
  }catch(e){if(current())toast(documentSender.pending?'Envio não confirmado. Tente novamente sem duplicar a mensagem.':'Não foi possível concluir o envio dos documentos.');}
  finally{state.sending=false;if(current()){documentProgress='';syncDocumentDraft();paintMsgs(true);}else if(A===state&&myId()===owner)syncSend();}
}
function imageDraftHTML() {
  const items = imageDraft.snapshot();
  if (!items.length && !imageProgress) return '';
  return `<div class="draft-header"><b>Anexos · ${items.length}/5</b><small>${esc(imageProgress || (pendingImagePublication ? 'Envio não confirmado. Envie novamente para conferir.' : 'Imagens prontas para enviar'))}</small></div>
    <div class="draft-images">${items.map(item => `<div class="draft-image">
      <img src="${esc(item.url)}" alt="Prévia da imagem anexada">
      <b dir="auto" title="${esc(item.file.name)}">${esc(item.file.name)}</b>
      <button type="button" data-act="remove-image" data-id="${item.id}" aria-label="Remover imagem ${esc(item.file.name)}" ${imageDraft.busy || pendingImagePublication?'disabled':''}>×</button>
    </div>`).join('')}</div>`;
}
function syncImageDraft() {
  const slot = document.getElementById('image-draft');
  if (slot) slot.innerHTML = imageDraftHTML();
  syncSend();
}
async function addDraftImages(files) {
  if (!A || !curKey() || A.sending || !document.getElementById('msg') || document.getElementById('msg').disabled || showRules(serverOfChan(curKey()))) return;
  syncDraftScope();
  const state = A, key = curKey(), owner = myId(), generation = draftGeneration;
  if (imageDraft.busy) return;
  if (documentDraft?.busy || documentDraft?.snapshot().length || documentSender?.pending) return toast('Remova ou envie os documentos antes de anexar imagens.');
  if (pendingImagePublication) return toast('Confirme o envio anterior antes de adicionar imagens.');
  imageProgress = 'Preparando imagens…';
  const adding = imageDraft.add(files);
  syncImageDraft();
  const result = await adding;
  if (A !== state || curKey() !== key || myId() !== owner || generation !== draftGeneration) return;
  imageProgress = '';
  if (result.rejected.includes('limit')) toast('Você pode anexar até 5 imagens por mensagem.');
  else if (result.rejected.includes('type')) toast('Use uma imagem JPG, PNG, WebP ou GIF.');
  else if (result.rejected.includes('size')) toast('Imagem muito grande (máximo 15 MB; GIF 3 MB).');
  else if (result.rejected.includes('decode')) toast('Não foi possível abrir uma das imagens.');
  const members = $root.querySelector('.x-mem');
  if (result.accepted && members && getComputedStyle(members).position === 'absolute') {
    A.showMembers = false; render();
  } else syncImageDraft();
  document.getElementById('msg')?.focus({preventScroll:true});
}
function pickImage() {
  if (!A || !curKey() || A.sending || imageDraft.busy || showRules(serverOfChan(curKey()))) return;
  if(documentDraft?.busy || documentDraft?.snapshot().length || documentSender?.pending)return toast('Remova ou envie os documentos antes de anexar imagens.');
  if (pendingImagePublication) return toast('Confirme o envio anterior antes de adicionar imagens.');
  if (imageDraft.snapshot().length >= imageDraft.limit) return toast('Você pode anexar até 5 imagens por mensagem.');
  const key = curKey(), state = A, owner = myId(), generation = draftGeneration;
  const f = document.createElement('input'); f.type = 'file'; f.multiple = true;
  f.accept = 'image/jpeg,image/png,image/webp,image/gif';
  f.addEventListener('change', () => {
    if (A === state && myId() === owner && curKey() === key && generation === draftGeneration && f.files?.length) void addDraftImages(f.files);
  });
  f.click();
}
async function chooseImageSensitivity(fileName = '') {
  const age = await loadMessageAgeGroup();
  const options = age === 'adult'
    ? '0 — Sem aviso\n1 — Conteúdo sexual adulto (18+)\n2 — Mídia gráfica\n3 — Ambos'
    : '0 — Sem aviso\n2 — Mídia gráfica';
  const answer = window.prompt(
    'Classifique esta imagem' + (fileName ? ' (' + fileName + ')' : '') + ' para que os filtros de conteúdo funcionem. A Shiqi não analisa imagens automaticamente.\n\n' + options + '\n\nDigite uma das opções:',
    '0'
  );
  if (answer === null) return null;
  const value = String(answer).trim();
  if (value === '0') return 'none';
  if (value === '1' && age === 'adult') return 'sexual';
  if (value === '2') return 'graphic';
  if (value === '3' && age === 'adult') return 'sexual+graphic';
  toast('Escolha 0' + (age === 'adult' ? ', 1, 2 ou 3.' : ' ou 2.'));
  return null;
}
async function cleanupExpiredChatUploads(owner) {
  if (owner !== myId() || !owner) return;
  if (uploadCleanupOwner === owner && Date.now()-uploadCleanupAt < 10*60*1000) return;
  uploadCleanupOwner = owner; uploadCleanupAt = Date.now();
  try {
    const token = await freshToken();
    if (!token || owner !== myId()) return;
    await fetch(C.SUPABASE_URL+'/functions/v1/chat-upload-cleanup',{
      method:'POST',headers:{apikey:C.SUPABASE_KEY,authorization:'Bearer '+token,'content-type':'application/json'},
      body:'{}',signal:AbortSignal.timeout(45000)
    });
  } catch { /* Optional maintenance must never prevent sending. */ }
}
async function sendImages() {
  if (!A || A.sending || !curKey() || showRules(serverOfChan(curKey()))) return;
  syncDraftScope();
  const state = A, key = curKey(), owner = myId(), draft = A.draft, generation = draftGeneration;
  const batch = imageDraft.begin();
  if (!batch) return;
  const current = () => A === state && owner === myId() && curKey() === key && draftGeneration === generation && imageDraft.snapshot()[0]?.id === batch.items[0].id;
  state.sending = true;
  imageProgress = 'Preparando envio…'; syncImageDraft();
  const retryingPublication = !!pendingImagePublication;
  void cleanupExpiredChatUploads(owner);
  try {
    if (!pendingImagePublication) {
    const classified = [];
    for (const item of batch.items) {
      const cached = uploadedDraftImages.get(item.id);
      if (cached) { classified.push({item, ...cached}); continue; }
      const sensitivity = await chooseImageSensitivity(item.file.name);
      if (sensitivity === null || !current()) return;
      let alt = '';
      if (SPV('img_desc', false)) {
        try { alt = (window.prompt('Descreva a imagem ' + item.file.name + ' (opcional):', '') || '').trim().slice(0, 300); } catch {}
      }
      classified.push({item,sensitivity,alt});
    }
    const attachments = [];
    const categories = new Set();
    for (const [i, entry] of classified.entries()) {
      if (!current()) return;
      const {item,sensitivity,alt} = entry;
      imageProgress = 'Enviando imagem ' + (i+1) + ' de ' + classified.length + '…'; syncImageDraft();
      let path = entry.path;
      if (!path) {
        const file = item.file, isGif = file.type === 'image/gif';
        const blob = isGif ? file : await shrinkMax(file, 1280);
        if (!current()) return;
        path = await rpc('reserve_chat_upload',{p_extension:isGif?'gif':'jpg'});
        if (!current()) return;
        if (typeof path !== 'string' || !path.startsWith(owner+'/draft-') || !/^draft-[0-9a-f-]{36}\.(jpg|gif)$/i.test(path.slice(owner.length+1))) throw new Error('invalid_upload_reservation');
        const contentType = isGif ? 'image/gif' : 'image/jpeg';
        if (window.SQ_CORE && window.SQ_CORE.attachmentsEnabled()) {
          const token = await freshToken();
          if (!token) throw { message: 'not_authenticated', status: 401 };
          if (!current()) return;
          await window.SQ_CORE.uploadAttachment({apiUrl:C.CORE_API_URL,token,path,blob,contentType});
        } else {
          await storageCall('POST', path, blob, contentType, 'attachments');
        }
        if (!current()) return;
        uploadedDraftImages.set(item.id,{path,sensitivity,alt});
      }
      sensitivity.split('+').filter(x => x !== 'none').forEach(x => categories.add(x));
      attachments.push({path,alt});
    }
    if (!current()) return;
    const sensitivity = ['sexual','graphic'].filter(x => categories.has(x)).join('+') || 'none';
    const [first,...extra] = attachments;
    pendingImagePublication = {id:imageRetrySendId || crypto.randomUUID(), draft, text:draft.trim() || '📷 Imagem', first, extra, sensitivity};
    }
    const publication = pendingImagePublication;
    imageProgress = 'Publicando mensagem…'; syncImageDraft();
    await sendTo(key, publication.text, publication.first.path, publication.first.alt, publication.sensitivity, publication.extra, publication.id);
    if (!current()) return;
    imageDraft.finish(batch,true); uploadedDraftImages.clear(); pendingImagePublication = null; imageRetrySendId = null;
    if (A.draft === publication.draft) { A.draft = ''; const input = document.getElementById('msg'); if (input) input.value = ''; }
  } catch (e) {
    if (current()) {
      if (e?.message === 'upload_reservation_expired' && e.confirmedLookup && pendingImagePublication) {
        imageRetrySendId = pendingImagePublication.id;
        pendingImagePublication = null; uploadedDraftImages.clear();
        toast('O envio anterior expirou. Envie novamente para carregar as imagens.');
      } else {
      // An explicit 4xx rejection (except a uniqueness conflict or timeout) is not an ambiguous publish.
      if (!retryingPublication && pendingImagePublication && ((e?.status >= 400 && e?.status < 500 && ![408,409,425,429].includes(e.status)) || e?.message === 'automod_block')) pendingImagePublication = null;
      toast(pendingImagePublication ? 'Não foi possível confirmar o envio. Tente novamente sem duplicar a mensagem.' : e?.message === 'upload_failed' ? 'Não foi possível enviar as imagens. Tente novamente.' : e?.message === 'upload_reservation_limit' ? 'Muitos envios pendentes. Tente novamente mais tarde.' : errText(e));
      }
    }
  } finally {
    state.sending = false;
    if (A === state && owner === myId() && curKey() === key && draftGeneration === generation) {
      imageDraft.finish(batch,false);
      imageProgress = ''; syncImageDraft(); paintMsgs(true);
    } else if (A === state && owner === myId()) syncSend();
  }
}
async function doSend() {
  if (imageDraft.busy || documentDraft?.busy) return;
  if (documentDraft?.snapshot().length) return sendDocuments();
  if (imageDraft.snapshot().length) return sendImages();
  const key = A.channel;
  const text = A.draft.trim();
  if (!text || !key || A.sending || showRules(serverOfChan(key))) return;
  A.sending = true;
  A.draft = ''; A.emojiOpen = false;
  const input = document.getElementById('msg'); if (input) { input.value = ''; input.focus({ preventScroll: true }); }
  syncSend();
  try { await sendTo(key, text); if(A?.view==='server' && /^![a-z0-9_]{2,24}$/i.test(text)) A.chatHooks=null; }
  catch (e) {
    if (!A.draft) { A.draft = text; const i2 = document.getElementById('msg'); if (i2) i2.value = text; syncSend(); }
    toast(errText(e));
  }
  A.sending = false;
  syncSend();
  if (curKey() === key) paintMsgs(false);
}

function refilter() {
  const f = document.getElementById('flist'); if (f) f.innerHTML = flistHTML();
  const l = document.getElementById('mlist'); if (l) l.innerHTML = membersListHTML();
}

function loadExplore() {
  const m = A.modal; if (!m || m.type !== 'srv') return;
  m.list = null;
  rpc('list_public_servers').then((rows) => { if (A.modal === m) { m.list = rows || []; render(); } })
    .catch((e) => { if (A.modal === m) { m.list = []; m.err = errText(e); render(); } });
}
async function enterCommunity(id,result={}) {
  const w=A, joined=SERVERS.some(s=>s.id===id);
  await loadWorld(() => {});
  if (A!==w) return;
  afterJoin(id,'Você entrou no servidor');
  if ((curServer()?.policy?.pending || curServer()?.verification?.pending) && curServer().id===id && showRules(curServer(),result.voice_channel_id,!joined)) return;
  if (result.voice_channel_id) {
    const target = result.voice_channel_id;
    A.vpage = target; render(); await voiceJoin(target);
  } else if (!joined && curServer()?.id===id && curServer().guide?.welcome && !A.modal) {
    A.modal={type:'welcome',serverId:id};
    render(); focusModal();
  }
}
function afterJoin(id, msg) {
  if (location.pathname === '/explorar') setAppPath('friends', true);
  A.modal = null; selectServer(id);
  render({ scroll: true }); toast(msg);
}

/* ------------------------------------------------------- tela do servidor */
function membersListHTML() {
  const srv = curServer(); if (!srv) return '';
  const q = (A.search || '').trim().toLowerCase();
  const match = (p) => !q || [p.name,p.nickname].some(n=>n?.toLowerCase().includes(q));
  const on = srv.online.filter(match), off = srv.offline.filter(match);
  const plural = (n) => (n === 1 ? ' membro' : ' membros');
  const row = (p, offline) => `<div class="mrow${offline ? ' off' : ''}"><button type="button" class="pf" data-act="profile" data-id="${p.id}" aria-label="Ver perfil de ${esc(p.name)}" style="background:${p.g}">${esc(p.ini)}</button>
    <div class="tx" data-act="profile" data-id="${p.id}"><b>${esc(p.nickname || p.name)}${p.role === 'owner' ? ' 👑' : ''}</b><span>${esc(p.st)}</span>
    ${p.roleBadges && p.roleBadges.length ? `<span class="mrole-tags">${p.roleBadges.slice(0, 2).map((role) => serverRoleBadgeHTML(role)).join('')}${p.roleBadges.length > 2 ? `<i>+${p.roleBadges.length - 2}</i>` : ''}</span>` : ''}</div>
    ${p.me ? '' : `<button type="button" class="hov dm" data-act="dm" data-id="${p.id}" aria-label="Enviar mensagem para ${esc(p.name)}">${ic(D.dm, 19, '#55555F', 1.6)}</button>`}</div>`;
  const grp = (open, key, label) => `<button type="button" class="hov mg" data-act="${key}" aria-expanded="${open}"><span>${label}</span>${ic(open ? D.up : D.down, 18)}</button>`;
  return `${grp(A.onlineOpen, 'otoggle', 'Online (' + on.length + plural(on.length) + ')')}
  ${A.onlineOpen ? `<div style="display:flex;flex-direction:column;gap:4px">${on.map((p) => row(p, false)).join('')}</div>` : ''}
  <div style="height:1px;margin:8px 0;background:rgba(128,128,128,.22)"></div>
  ${grp(A.offlineOpen, 'ftoggle', 'Offline (' + off.length + plural(off.length) + ')')}
  ${A.offlineOpen ? `<div style="display:flex;flex-direction:column;gap:4px">${off.map((p) => row(p, true)).join('')}</div>` : ''}
  ${on.length + off.length === 0 ? '<div style="padding:12px 4px;font-size:13px;color:#55555F">Nenhum membro encontrado para essa busca.</div>' : ''}`;
}

function serverMsgsHTML() {
  const dm = A.view === 'dm', srv = dm ? null : curServer(), key = A.channel, me = myId();
  if ((!srv && !dm) || !key) return '<div class="fill"></div><div class="empty">Este servidor ainda não tem canais de texto.</div>';
  if (!A.loaded[key]) return A.terr[key] ? '<div class="fill"></div><div class="empty">Não foi possível carregar as mensagens. <button type="button" class="lnk" data-act="retry-thread">Tentar de novo</button></div>' : `<div class="skbox skfill" role="status" aria-busy="true" aria-label="Carregando mensagens">${skMsgs(6)}</div>`;
  const th = (A.threads[key] || []).filter((m) => !A.blocked.has(m.from));
  if(srv && srv.text.some(c=>c.id===key)){
    const deliveries=chatHooks(key);
    if(deliveries.length){
      const earliest=A.more[key]&&th.length?Date.parse(th[0].at):0;
      th.push(...deliveries.filter(e=>Date.parse(e.at)>=earliest));
      th.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
    }
  }
  const intro = A.more[key] ? '' : (srv ? welcomeHTML(srv, srv.text.find((c) => c.id === key)) : dmIntroHTML(dmPeer(key)));
  const dateLabel = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });
  const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const quickActions = (message, own) => {
    const id = esc(String(message.id));
    const button = (act, label, icon) => `<button type="button" data-act="${act}" data-id="${id}" aria-label="${label}" title="${label}">${icon}</button>`;
    const reactions = SPV('msg_react', true) ? ['❤️', '👍', '💯'].map((emoji) =>
      `<button type="button" data-act="rx" data-id="${id}" data-e="${emoji}" aria-label="Reagir com ${emoji}">${emoji}</button>`).join('') +
      button('rx-pick', 'Adicionar reação', ic(D.smile, 16, 'currentColor')) : '';
    return `<div class="msg-quick" role="group" aria-label="Atalhos da mensagem">${reactions}${button('msg-speak', 'Ler mensagem em voz alta', ic(D.volume, 16, 'currentColor'))}${button('thread-open', 'Responder em tópico', ic(D.dm, 15, 'currentColor'))}${own ? button('msg-edit', 'Editar mensagem', ic(D.edit, 15, 'currentColor')) : ''}<button type="button" class="msg-menu-trigger" data-act="message-menu" aria-label="Ações da mensagem" aria-haspopup="true">…</button></div>`;
  };
  const tcb = (m) => { const n = A.tc[m.id]; return n ? `<button type="button" class="tcb" data-act="thread-open" data-id="${m.id}">${n} ${n === 1 ? 'resposta' : 'respostas'} em tópico</button>` : ''; };
  let previous = null, groupStart = null;
  return '<div class="fill"></div>'
    + (A.more[key] ? '<button type="button" class="lnk older" data-act="older">Ver mensagens mais antigas</button>' : '')
    + intro
    + (th.length || intro ? '' : '<div class="empty">Nenhuma mensagem ainda. Seja o primeiro a escrever.</div>')
    + th.map((m) => {
      const date = new Date(m.at);
      const previousDate = previous && new Date(previous.at);
      const valid = Number.isFinite(+date);
      const newDay = valid && (!previousDate || date.toDateString() !== previousDate.toDateString());
      const longPause = valid && previousDate && date - previousDate >= 10 * 60_000;
      const startsGroup = newDay || longPause || !previous || m.from !== previous.from ||
        (valid && Number.isFinite(groupStart) && +date - groupStart >= 5 * 60_000);
      if (startsGroup) groupStart = +date;
      previous = m;

      const own = m.from === me;
      const person = own ? A.me : srv ? srv.byId[m.from] : dmPeer(key);
      const name = srv?.byId[m.from]?.nickname || (own ? (person?.name || 'Você') : (person?.name || 'Ex-membro'));
      const time = !valid ? '' : window.SQ_SET ? window.SQ_SET.hm(date) : clock.format(date);
      const divider = newDay || longPause
        ? `<div class="msg-divider" role="separator" aria-label="${newDay ? 'Data' : 'Retomada da conversa'}"><time datetime="${esc(m.at)}">${esc(newDay ? dateLabel.format(date) : time)}</time></div>`
        : '';
      const stamp = time ? `<time class="msg-clock" datetime="${esc(m.at)}" aria-label="Enviada às ${esc(time)}">${esc(time)}</time>` : '';
      if(m.hook) return `${divider}<article class="hook-message"><div>${hookAvatar(m.hook)}</div>
        <div><b>${esc(m.hook.name)}</b> <span>${m.hook.bot?'Bot':'Integração'}</span> ${stamp}<p>${esc(m.text)}</p></div></article>`;
      const profile = `<button type="button" class="an" data-act="profile" data-id="${esc(m.from)}">${esc(name)}</button>`;
      const avatar = startsGroup ? `<div class="col"><button type="button" class="av40" data-act="profile" data-id="${esc(m.from)}" aria-label="Ver perfil de ${esc(name)}" style="background:${person?.g || G.slate}">${esc(person?.ini || '')}</button></div>` : '';
      const edited = m.edited ? ' <small class="ed">(editada)</small>' : '';
      const imageOnly = m.img && (!m.text?.trim() || m.text === '📷 Imagem') && !isSpam(m);
      const bubble = imageOnly ? 'bub image-only' : 'bub';
      const reactions = rxHTML(m);
      return `${divider}<div class="${own ? 'mout' : 'min'} msg-row ${startsGroup ? 'msg-start' : 'msg-follow'}" data-message-id="${esc(String(m.id))}">${avatar}
        <div class="msg-content">
          ${startsGroup ? `<div class="msg-meta">${profile}${stamp}</div>` : stamp}
          <div class="${bubble}">${own ? '<span class="sr">Você: </span>' : ''}${msgBody(m)}${edited}${tcb(m)}</div>${reactions ? `<div class="${imageOnly ? 'image-reactions' : 'message-reactions'}">${reactions}</div>` : ''}
        </div>${quickActions(m, own)}</div>`;
    }).join('');
}

function gifPickerHTML() {
  const results = Array.isArray(A.gifResults) ? A.gifResults : [];
  const cards = results.map((gif) => {
    const url = safeGiphyUrl(gif.url), still = safeGiphyUrl(gif.still_url);
    if (!url) return '';
    return '<button type="button" class="gif-result" data-act="gif-send" data-url="' + esc(url) + '" data-still="' + esc(still || url) + '" aria-label="Enviar GIF: ' + esc(gif.title || 'GIF') + '"><img src="' + esc(still || url) + '" alt="" loading="lazy" decoding="async"></button>';
  }).join('');
  return '<section class="gif-picker" role="dialog" aria-label="Escolher GIF">' +
    '<header class="gif-picker-head"><b>Escolher GIF</b><button type="button" class="hov sq" data-act="gif-close" aria-label="Fechar seletor de GIF">×</button></header>' +
    '<form class="gif-search" data-gif-search><input id="gif-query" type="search" maxlength="80" value="' + esc(A.gifQuery || '') + '" placeholder="Buscar GIFs" aria-label="Buscar GIFs"><button type="button" class="mbtn sm" data-act="gif-search">Buscar</button></form>' +
    (A.gifLoading ? '<p class="gif-picker-state" role="status">Buscando GIFs…</p>' : '') +
    (A.gifError ? '<p class="gif-picker-state" role="alert">' + esc(A.gifError) + '</p>' : '') +
    (!A.gifLoading && !A.gifError && !results.length ? '<p class="gif-picker-state">Nenhum GIF encontrado. Tente outra busca.</p>' : '') +
    '<div class="gif-results">' + cards + '</div><small class="gif-attribution">GIFs fornecidos por GIPHY</small></section>';
}
async function loadGifSearch(query) {
  if (!A || !A.channel || A.gifLoading) return;
  const owner = A.owner, channel = A.channel;
  A.gifQuery = String(query || '').trim().slice(0, 80);
  A.gifLoading = true; A.gifError = ''; A.gifResults = [];
  render();
  try {
    if (!window.SQ_API || !window.SQ_API.authFetch) throw new Error('Entre na sua conta para buscar GIFs.');
    const response = await window.SQ_API.authFetch('/functions/v1/gif-search', {
      method: 'POST', body: { query: A.gifQuery },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || (data.error === 'gif_provider_not_configured' ? 'O catálogo de GIFs ainda não foi configurado.' : 'Não foi possível buscar GIFs.'));
    if (!Array.isArray(data.gifs)) throw new Error('Resposta inválida do catálogo de GIFs.');
    if (!A || A.owner !== owner || A.channel !== channel) return;
    A.gifResults = data.gifs.filter((gif) => safeGiphyUrl(gif.url)).slice(0, 24);
  } catch (error) {
    if (A && A.owner === owner && A.channel === channel) A.gifError = error.message || 'Não foi possível buscar GIFs.';
  } finally {
    if (A && A.owner === owner) {
      A.gifLoading = false;
      if (A.channel === channel && A.gifOpen) {
        render();
        const input = document.getElementById('gif-query');
        if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
      }
    }
  }
}
function composerHTML(ok, ph) {
  return `      <div class="comp">
        ${A.stickerOpen ? `<div class="emoji stkp" role="group" aria-label="Escolher figurinha">${emotePicker('sticker')}${STICKERS.map((e) => `<button type="button" class="hov" data-act="sticker" data-ch="${e[0]}" aria-label="Enviar figurinha ${e[1]}">${e[0]}</button>`).join('')}</div>` : ''}
        ${A.emojiOpen ? `<div class="emoji" role="group" aria-label="Escolher emoji">${emotePicker('emoji')}${EMOJIS.map((e) => `<button type="button" class="hov" data-act="emoji" data-ch="${e[0]}" aria-label="Inserir emoji ${e[1]}">${e[0]}</button>`).join('')}</div>` : ''}
        ${A.gifOpen ? gifPickerHTML() : ''}
        <div class="typing" id="typing" aria-live="polite"></div>
        <div id="image-draft" role="status" aria-live="polite">${imageDraftHTML()}</div>
        ${documentDraftEnabled ? `<div class="doc-compose-tools"><button type="button" class="doc-pick" data-act="attach-document" ${ok?'':'disabled'}>📎 Anexar documentos</button>${documentSendEnabled?'':'<small>Prévia · envio ainda indisponível</small>'}</div><div id="document-draft">${documentDraftHTML()}</div>`:''}
        <div class="cbar${SPV('plain_input', false) ? ' plain' : ''}">
          <button type="button" class="hov plus" data-act="attach" aria-label="Anexar imagem">${ic(D.plus, 19)}</button>
          <input id="msg" type="text" placeholder="${ph}" maxlength="2000" value="${esc(A.draft)}" data-app-bind="draft" autocomplete="off" aria-label="Escreva uma mensagem"${ok ? '' : ' disabled'}>
          <button type="button" class="hov ib" data-act="toast-gift" aria-label="Enviar presente">${ic(D.gift, 19, '#55555F', 1.6)}</button>
          <button type="button" class="hov ib" data-act="gif-open" aria-label="Escolher GIF" aria-expanded="${!!A.gifOpen}"><span class="gif">GIF</span></button>
          <button type="button" class="hov ib" data-act="sticker-toggle" aria-label="Escolher figurinha" aria-expanded="${!!A.stickerOpen}">${ic(D.sticker, 19, '#55555F', 1.6)}</button>
          <button type="button" class="hov ib" data-act="emoji-toggle" aria-label="Escolher emoji" aria-expanded="${A.emojiOpen}">${ic(D.smile, 19, '#55555F', 1.6)}</button>
          <button type="button" class="hov ib" data-act="toast-soon" data-msg="Os apps chegam em breve" aria-label="Apps">${ic(D.apps, 19, '#55555F', 1.6)}</button>
          <button type="button" class="go" id="send-btn" data-act="send" aria-label="Enviar mensagem"${imageDraft.snapshot().length || documentDraft?.snapshot().length || A.draft.trim() || SPV('send_btn', false) ? '' : ' hidden'}${imageDraft.busy || documentDraft?.busy || A.sending || (documentDraft?.snapshot().length && !documentSendEnabled) ? ' disabled' : ''}>${ic(D.send, 18, '#FFFFFF', 1.8)}</button>
        </div>
      </div>`;
}
function voiceBarHTML() {
  if (!A.voice) return '';
  const s = SERVERS.find((x) => x.voice.some((g) => g.id === A.voice)), g = s && s.voice.find((x) => x.id === A.voice);
  const cam = !!(VC && VC.cam), scr = !!(VC && VC.scr);
  const b = (act, icon, label, on, extra = '') => `<button type="button" class="vbb${on ? ' sel' : ''}" data-act="${act}" ${extra} aria-label="${label}" title="${label}">${ic(icon, 20, on ? '#fff' : '#33333A', 1.8)}</button>`;
  return `<div class="vbar" role="status"><div class="vbt"><span class="vsig">${ic(D.signal, 18, '#1F9D63', 2.2)}</span><button type="button" class="vtt" data-act="vopen" aria-label="Abrir a chamada"><b>Voz conectada</b><small>${esc(g ? g.name : 'Sala')}${s ? ' / ' + esc(s.name) : ''}</small></button><button type="button" class="hov sq" data-act="vleave" aria-label="Desconectar da chamada" title="Desconectar">${ic(D.hangup, 20, '#33333A', 1.9)}</button></div>
  <div class="vbbs">${b('vcam', cam ? D.camera : D.camOff, cam ? 'Desligar câmera' : 'Ligar câmera', cam, `aria-pressed="${cam}"`)}${b('vscr', D.screen, scr ? 'Parar de compartilhar a tela' : 'Compartilhar tela', scr, `aria-pressed="${scr}"`)}${b('toast-soon', D.apps, 'Atividades', false, 'data-msg="As atividades chegam em breve"')}${b('vfx', D.party, 'Efeitos sonoros', !!A.vfxOpen, `aria-expanded="${!!A.vfxOpen}"`)}</div>${A.vfxOpen && !A.vpage ? fxMenuHTML('side') : ''}</div>`;
}
/* ------------------------------------------------------------- janelas */
const inviteCode = (v) => { const s = String(v || '').trim(); const path = s.match(/(?:https?:\/\/)?(?:www\.)?shiqi\.gg\/([A-Za-z0-9]{9})\/?$/i); const query = s.match(/[?&]c=([A-Za-z0-9]{9})(?:&|$)/); const raw = path ? path[1] : query ? query[1] : s; return (/^[A-Za-z0-9]{9}$/.test(raw) || /^[0-9a-f]{10}$/.test(raw)) ? raw : ''; };
const inviteLink = (code) => 'https://shiqi.gg/' + encodeURIComponent(code);
const mField = (id, label, field, value, o = {}) => `<div class="mf"><label for="${id}">${label}</label>${o.area
  ? `<textarea id="${id}" data-mf data-app-bind="m:${field}" maxlength="${o.max || 190}" rows="3" placeholder="${esc(o.ph || '')}">${esc(value)}</textarea>`
  : `<input id="${id}" data-mf type="text" data-app-bind="m:${field}" maxlength="${o.max || 60}" value="${esc(value)}" placeholder="${esc(o.ph || '')}" autocomplete="off" spellcheck="false">`}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</div>`;

function inviteFriendsHTML(m) {
  if (!m.code) return '<p class="mnote">Gere o link primeiro para convidar amigos diretamente.</p>';
  const q = String(m.friendQuery || '').trim().toLowerCase();
  const friends = (A.friends || []).filter((f) => f.dm && (!q || f.name.toLowerCase().includes(q) || String(f.user || '').toLowerCase().includes(q))).slice(0, 12);
  if (!friends.length) return '<p class="mnote">Nenhum amigo com conversa disponível foi encontrado.</p>';
  return friends.map((f) => `<div class="exrow"><span class="tx"><b>${esc(f.name)}</b><small>@${esc(f.user || '')}</small></span><button type="button" class="mbtn sm" data-act="invite-friend" data-id="${esc(f.id)}">Convidar</button></div>`).join('');
}
function serverAuditActionLabel(action) {
  const labels = {
    'server.created':'Servidor criado','server.updated':'Configurações do servidor alteradas',
    'server.deleted':'Servidor excluído',
    'channel.created':'Canal criado','channel.updated':'Canal atualizado','channel.deleted':'Canal excluído',
    'category.created':'Categoria criada','category.updated':'Categoria atualizada','category.deleted':'Categoria excluída',
    'role.created':'Cargo criado','role.updated':'Cargo atualizado','role.deleted':'Cargo excluído',
    'member.nickname':'Apelido do membro alterado','member.warn':'Advertência registrada','member.mute':'Membro silenciado','member.unmute':'Silenciamento removido',
    'member.joined':'Membro entrou no servidor','member.removed':'Membro removido do servidor','member.banned':'Membro banido','member.unbanned':'Banimento removido',
    'member.role_assigned':'Cargo atribuído a um membro','member.role_removed':'Cargo removido de um membro',
    'invite.created':'Convite criado','invite.revoked':'Convite revogado','event.created':'Evento criado','event.updated':'Evento atualizado','event.deleted':'Evento excluído','permissions.updated':'Permissões de canal alteradas'
  };
  return labels[action] || 'Atividade do servidor';
}
function serverAuditDetail(row) {
  const d = row && row.details || {}, action = row && row.action || '';
  if(d.automod===true) return 'AutoMod · reincidência';
  if (action === 'server.updated') {
    if(d.verification!=null) return 'Verificação · '+verificationLevels[d.verification];
    if(d.rules) return ({accept:'Regras aceitas',publish:'Regras publicadas',off:'Aceite desativado'}[d.rules] || 'Regras') + ' · ' + String(d.version).slice(0,8);
    if(d.community) return d.community==='off'?'Comunidade desativada':'Atalhos da comunidade configurados';
    if(d.directory) return (d.directory==='install'?'Aplicativo instalado · ':'Aplicativo removido · ')+d.app;
    if(d.bot) return 'Bot · '+({create:'Criado',enable:'Ativado',pause:'Suspenso',edit:'Editado',delete:'Excluído'}[d.bot]||'Atualizado');
    if(d.hook) return 'Webhook · '+({configure:'Destino ou identidade atualizado',create:'Criado',pause:'Pausado',resume:'Reativado',rotate:'Chave substituída',delete:'Excluído'}[d.hook]||'Atualizado');
    if(d.emote) return (d.kind==='emoji'?'Emoji':'Figurinha')+' · '+(d.emote==='add'?'Adição':'Exclusão');
    if(d.mute_at!=null) return 'Punições progressivas · '+d.days+' dias · Silenciar: '+(d.mute_at?d.mute_at+' avisos por '+d.minutes+' min':'desativado')+' · Banir: '+(d.ban_at||'desativado')+' · AutoMod: '+(d.auto_every?d.auto_every+' bloqueios em 24 h':'desativado');
    if(d.automod) return 'AutoMod · '+({create:'Regra criada',update:'Regra alterada',delete:'Regra excluída'}[d.automod]||'Regras atualizadas');
    if(d.guard) return [...guardRules,['pause','Pausa de entradas']].filter(([id])=>id in d.guard)
      .map(([id,label])=>label+(d.guard[id]?' · ativado':' · desativado')).join(' / ');
    const names = { owner_id:'propriedade', name:'nome', description:'descrição', is_public:'visibilidade', icon_path:'ícone', banner_path:'banner', accent_color:'cor principal', gradient_start:'início do gradiente', gradient_end:'fim do gradiente', tags:'características', games:'jogos' };
    const fields = Array.isArray(d.changed_fields) ? d.changed_fields.map((x) => names[x] || x) : [];
    return fields.length ? 'Alterações: ' + fields.join(', ') : 'Dados do servidor atualizados';
  }
  if (action.startsWith('role.')) return Array.isArray(d.permissions) ? d.permissions.length + ' permissões' : 'Configuração de cargo';
  if (action === 'member.nickname') return d.removed ? 'Apelido removido' : 'Apelido definido';
  if (action.startsWith('member.role_')) return d.role_name || 'Cargo atualizado';
  if (action === 'channel.created' || action === 'channel.updated') return d.kind === 'voice' ? 'Canal de voz' : d.kind === 'text' ? 'Canal de texto' : 'Canal';
  if (action === 'invite.created') return 'Convite configurado' + (d.max_uses ? ' · limite de ' + d.max_uses + ' usos' : ' · usos ilimitados');
  if (action.startsWith('event.')) return d.place || 'Evento do servidor';
  if (action === 'permissions.updated') return d.scope_type === 'category' ? 'Permissões da categoria' : 'Permissões do canal';
  if (action === 'member.joined') return d.temporary ? 'Entrada temporária' : 'Entrada pelo servidor';
  return '';
}
function auditAdvancedHTML(m,s) {
  const disabled=m.loading?'disabled':'';
  const people=Object.values(s?.byId||{}).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const active=!!(m.auditActor||m.auditFrom||m.auditUntil);
  const date=(key,label)=>`<label><span>${label}</span><input type="date" data-app-bind="m:${key}" value="${esc(m[key]||'')}" ${disabled}></label>`;
  return `<details class="audit-advanced" ${active?'open':''}>
    <summary>Responsável e período</summary>
    <div class="server-audit-controls">
      <label><span>Responsável</span><select data-app-bind="m:auditActor" ${disabled}>
        <option value="">Todos</option>
        ${m.auditActor&&!s?.byId[m.auditActor]?`<option selected value="${esc(m.auditActor)}">Ex-membro</option>`:''}
        ${people.map(p=>`<option value="${esc(p.id)}" ${m.auditActor===p.id?'selected':''}>${esc(p.name)}${p.user?' · @'+esc(p.user):''}</option>`).join('')}
      </select></label>
      ${date('auditFrom','De')}${date('auditUntil','Até')}
    </div>
  </details>`;
}
function auditComparison(row,s) {
  const labels={name:'Nome',title:'Título',position:'Posição',category_id:'Categoria',slow_seconds:'Modo lento',
    voice_limit:'Limite de voz',is_public:'Servidor público',color:'Cor',accent_color:'Cor de destaque',
    gradient_start:'Início do gradiente',gradient_end:'Fim do gradiente',style:'Estilo',permissions:'Permissões',
    allow_permissions:'Permitidas',deny_permissions:'Negadas',starts_at:'Início'};
  const changes=Object.entries(row.details?.changes||{}).filter(([k,v])=>Object.hasOwn(labels,k)&&Array.isArray(v)&&v.length===2);
  if(!changes.length) return '';
  function display(key,value) {
    if(key==='category_id') return value ? s?.categories?.find(c=>c.id===value)?.name || value : 'Sem categoria';
    if(value==null || value==='') return 'Sem valor';
    if(Array.isArray(value)) return value.map(key==='permissions'?serverRoleLabel:channelPermissionLabel).join(', ') || 'Nenhuma';
    if(key==='slow_seconds') return value ? value+' s' : 'Desativado';
    if(key==='is_public') return value?'Sim':'Não';
    if(key==='starts_at') return serverAuditDate(value);
    return String(value);
  }
  return `<details class="audit-diff"><summary>Comparar alterações (${changes.length})</summary>
    ${changes.map(([key,[before,after]])=>`<section><b>${labels[key]}</b>
      <div><span>Antes</span>${esc(display(key,before))}</div>
      <div><span>Depois</span>${esc(display(key,after))}</div></section>`).join('')}</details>`;
}
function auditBoundary(day,exclusive=false) {
  if(!day) return null;
  const date=new Date(day+'T00:00:00');
  if(exclusive) date.setDate(date.getDate()+1);
  return date.toISOString();
}
function serverAuditDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('pt-BR', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
}
async function loadProfileExternalConnections(modal) {
  try {
    const rows = await sb('/rest/v1/rpc/external_profiles', {
      method: 'POST',
      body: { p_ids: [modal.id] }
    });
    if (A && A.modal === modal) modal.connections = Array.isArray(rows) ? rows : [];
  } catch {
    if (A && A.modal === modal) modal.connectionsError = true;
  } finally {
    if (A && A.modal === modal) {
      modal.connectionsLoading = false;
      render();
    }
  }
}

function profileBioHTML(value) {
  const parts = String(value || '').split(/(https:\/\/[^\s<]+)/gi);
  return parts.map((part) => {
    if (!/^https:\/\//i.test(part)) return esc(part);
    const trailing = (part.match(/[),.!?;:]+$/) || [''])[0];
    const candidate = trailing ? part.slice(0, -trailing.length) : part;
    try {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && !url.username && !url.password) return '<a href="' + esc(url.toString()) + '" target="_blank" rel="noopener noreferrer">' + esc(candidate) + '</a>' + esc(trailing);
    } catch {}
    return esc(part);
  }).join('');
}
function profileExternalConnectionsHTML(modal) {
  const rows = (modal.connections || []).filter((x) =>
    ['steam', 'twitch', 'spotify', 'youtube'].includes(x.provider) &&
    typeof x.display_name === 'string' && typeof x.profile_url === 'string'
  );
  if (modal.connectionsLoading) return '<section class="psection"><h4>Aplicativos conectados</h4><div class="pconnections-loading" role="status">Carregando contas conectadas…</div></section>';
  if (!rows.length) return modal.id === myId() ? '<section class="psection"><h4>Aplicativos conectados</h4><p class="pempty">Nenhum aplicativo conectado foi encontrado.</p></section>' : '';
  return '<section class="psection"><h4>Aplicativos conectados</h4><div class="pconnections" aria-label="Contas conectadas">' + rows.map((x) => {
    let href = '';
    try {
      const u = new URL(x.profile_url);
      if (u.protocol === 'https:' && (
        (x.provider === 'steam' && u.hostname === 'steamcommunity.com') ||
        (x.provider === 'twitch' && u.hostname === 'www.twitch.tv') ||
        (x.provider === 'spotify' && u.hostname === 'open.spotify.com') ||
        (x.provider === 'youtube' && (u.hostname === 'www.youtube.com' || u.hostname === 'youtube.com'))
      )) href = u.toString();
    } catch {}
    if (!href) return '';
    const label = x.provider.charAt(0).toUpperCase() + x.provider.slice(1);
    const expanded = modal.expandedConnectionProvider === x.provider;
    const shortName = Array.from(x.display_name).slice(0, 5).join('');
    return '<div class="pconnection' + (expanded ? ' expanded' : '') + '">' +
      '<button type="button" class="pconnection-icon provider-' + esc(x.provider) + '" data-act="profile-connection-toggle" data-provider="' + esc(x.provider) + '" aria-expanded="' + expanded + '" aria-label="' + esc((expanded ? 'Ocultar' : 'Mostrar') + ' nome da conta ' + label) + '">' +
      '<img src="/assets/apps/' + (x.provider === 'steam' ? 'steam-square.svg' : esc(x.provider) + '.webp') + '" alt="" loading="lazy" decoding="async"></button>' +
      (expanded ? '<a class="pconnection-name" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" title="' + esc(x.display_name) + '" aria-label="' + esc(label + ': ' + x.display_name + ' — abrir perfil externo') + '">' + esc(shortName) + '<span class="pconnection-external" aria-hidden="true">↗</span></a>' : '') +
      '</div>';
  }).join('') + '</div></section>';
}

const settingsIcons = () => ({
  overview: D.grid, directory:D.apps, guide:D.users, bots:D.shield, hooks:D.gear, emotes:D.spark, appearance: D.spark, community: D.hash, members: D.users, permissions: D.shield,
  'moderation-center':D.shield, progression:D.shield,automod:D.shield,guard:D.shield, invites: D.mail, 'server-roles': D.badge, 'audit-log': D.threads, bans: D.leave,
  ownership: D.userPlus, danger: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'
});
const settingIcon = key => ic(settingsIcons()[key] || D.gear, 17, 'currentColor');
const inviteLabels={active:'Ativo', expired:'Expirado', exhausted:'Limite atingido'};
function inviteAdminHTML(m, s) {
  const labels=inviteLabels;
  const selected=m.inviteCodes||[];
  return `<h3>Convites</h3><p class="mnote">Revogar um convite impede novas entradas por ele. Alterar filtros limpa a seleção.</p>
    <div class="srv-admin-filters">
      <div class="mf"><label for="invite-search">Buscar convite</label><input type="search" id="invite-search" placeholder="Código, criador ou canal" value="${esc(m.inviteSearch||'')}"></div>
      <div class="mf"><label for="invite-state">Estado</label><select id="invite-state"><option value="">Todos</option>${Object.entries(labels).map(([k,v])=>`<option value="${k}" ${m.inviteState===k?'selected':''}>${v}</option>`).join('')}</select></div>
    </div>
    <div class="invite-tools"><button class="mbtn ghost" type="button" data-act="invites-refresh" ${m.busy?'disabled':''}>Atualizar lista</button>
    <button class="mbtn danger" type="button" data-act="invite-batch" ${m.busy||!selected.length?'disabled':''}>Revogar seleção (${selected.length})</button></div>
    <section id="invite-results">${inviteResults(m,s,labels)}</section>`;
}
function inviteResults(m,s,labels) {
  if(!m.links) return '<p role="status">'+(m.err?'Lista indisponível.':'Carregando…')+'</p>';
  const query=memberText(m.inviteSearch).trim();
  const rows=m.links.map(link=>{
    const author=s.byId?.[link.created_by];
    const creator=author?author.name+(author.user?' · @'+author.user:''):'Criador indisponível';
    const channel=link.voice_channel_id?(s.voice.find(c=>c.id===link.voice_channel_id)?.name||'Canal de voz'):'Servidor';
    if((m.inviteState && m.inviteState!==link.state)||!memberText([link.code,creator,channel].join(' ')).includes(query)) return '';
    const confirming=m.revokeCode===link.code;
    return `<div class="srv-admin-row">
      <label class="invite-pick"><input type="checkbox" data-invite-pick="${esc(link.code)}" aria-label="Selecionar ${esc(link.code)}" ${m.inviteCodes?.includes(link.code)?'checked':''} ${m.busy?'disabled':''}></label>
      <strong>shiqi.gg/${esc(link.code)}
      <small>${esc(labels[link.state])} · Usos ${Number(link.uses)} / ${link.max_uses||'∞'} · ${link.expires_at?'Vencimento '+serverAuditDate(link.expires_at):'Sem vencimento'}</small>
      <small>${esc(creator)}${link.created_at?' · '+serverAuditDate(link.created_at):''}</small>
      <small>${esc(channel)}${link.temporary?' · Associação temporária':''}</small>
      ${link.uses?`<details><summary>Usos recentes</summary>${link.recent?.length?link.recent.map(t=>`<small>${serverAuditDate(t)}</small>`).join(''):'Sem horários registrados.'}<small>Até 10 entradas desde a ativação do histórico.</small></details>`:''}</strong>
      ${confirming?'<button type="button" class="mbtn ghost" data-act="invite-cancel-revoke">Cancelar</button>':''}
      <button type="button" class="mbtn ${confirming?'danger':'ghost'}" data-act="invite-revoke" data-code="${esc(link.code)}" ${m.busy?'disabled':''}>${confirming?'Confirmar revogação':'Revogar'}</button></div>`;
  }).join('');
  return rows||'<p class="mnote" role="status">Nenhum convite encontrado.</p>';
}
async function refreshInvites(m) {
  const request = m.inviteRequest = (m.inviteRequest || 0) + 1;
  m.inviteCodes=[]; m.revokeCode = ''; m.links = null; m.err = ''; render();
  try {
    const rows = await rpc('list_server_invites', {p_server:m.serverId});
    if (request === m.inviteRequest) m.links = rows || [];
  } catch (error) { if (request === m.inviteRequest && m.section === 'invites') m.err = errText(error); }
  if (A.modal === m && m.section === 'invites') render();
}
function updateServerConfirmation(m, field, value) {
  if (field === 'confirmName') { m.confirmName = value; return true; }
  if (field !== 'recipient') return false;
  if (m.recipient !== value) {
    m.recipient = value; m.confirmName = '';
    const input = document.getElementById('owner-confirm');
    if (input) input.value = '';
  }
  return true;
}
function ownershipHTML(m, s) {
  const eligible = Object.values(s.byId).filter(p => p.id !== s.owner && !p.temporary);
  return `<h3>Transferir propriedade</h3>
    <p class="mnote">O novo proprietário terá controle total do servidor, inclusive para excluí-lo. Você continuará como membro e poderá perder acesso às configurações.</p>
    <div class="mf"><label for="owner-target">Novo proprietário</label>
      <select id="owner-target" data-app-bind="m:recipient"><option value="">Escolha um membro permanente</option>
      ${eligible.map(p => `<option value="${esc(p.id)}" ${p.id === m.recipient ? 'selected' : ''}>${esc(p.name)} · @${esc(p.user || p.id)}</option>`).join('')}</select></div>
    <p class="mnote">Para confirmar, digite o nome exato do servidor <b>${esc(s.name)}</b>.</p>
    ${mField('owner-confirm','Nome do servidor','confirmName',m.confirmName || '',{max:40})}
    <button type="button" class="mbtn danger" data-act="transfer-owner" ${m.busy || !eligible.length ? 'disabled' : ''}>Transferir propriedade</button>`;
}

const guardRules = [
  ['repeats','Mensagens repetidas','Bloquear a terceira cópia do mesmo texto em 30 segundos, mesmo em outro canal.'],
  ['mentions','Menções em massa','Bloquear mensagens com seis ou mais menções com @.'],
  ['links','Links de recém-chegados','Nos primeiros 10 minutos, permitir até duas mensagens com links por minuto.'],
  ['surge','Picos de entrada','Permitir até 10 novas entradas a cada 30 segundos.']
];
document.addEventListener('change',e=>{
  const input=e.target,key=input.dataset?.am,m=A?.modal;
  if(!key||m?.type!=='automod'||!m.edit||m.busy) return;
  const ids=new Set(m.edit[key]);
  if(input.checked) ids.add(input.value); else ids.delete(input.value);
  m.edit[key]=Array.from(ids);
  input.closest('details').querySelector('summary span').textContent=ids.size;
});
function automodHTML(m){
  const s=curServer();
  if(!s||m.serverId!==s.id||!serverCan('manage_server',s)) return '';
  if(!m.rules) return m.err?'':'<p role="status">Carregando regras…</p>';
  if(!m.edit) return `<section class="mod-panel">
    <p class="mod-status">O AutoMod bloqueia mensagens e edições antes da publicação. O proprietário pode ativar advertências por reincidência em Punições progressivas.</p>
    <h3>Regras · ${m.rules.length} de 10</h3>
    ${m.rules.map((r,i)=>`<article class="am-row"><div><strong>${esc(r.name)}</strong><small>${r.enabled?'Ativa':'Pausada'} · ${r.terms.length} termos · ${r.links==='off'?'Sem filtro de links':r.links==='allow'?'Só domínios permitidos':'Domínios bloqueados'}</small></div>
      <div><button class="mbtn ghost" data-act="am-edit" data-index="${i}">Editar</button>
      <button class="mbtn ghost" data-act="am-toggle" data-index="${i}">${r.enabled?'Pausar':'Ativar'}</button>
      <button class="mbtn ghost" data-act="am-delete" data-index="${i}">Excluir</button></div></article>`).join('')||'<p>Nenhuma regra criada. A proteção automática continua independente.</p>'}
    </section>`;
  const groups=[['channels','Canais incluídos',s.text],['roles','Cargos incluídos',s.roles.filter(r=>!r.is_default)],
    ['skip_channels','Canais isentos',s.text],['skip_roles','Cargos isentos',s.roles.filter(r=>!r.is_default)]];
  return `<section class="mod-panel">
    ${mField('am-name','Nome da regra','amName',m.amName,{max:48,ph:'Ex.: Links de divulgação'})}
    ${mField('am-terms','Termos proibidos · um por linha','amTerms',m.amTerms,{area:true,max:4100,ph:'Até 50 termos de 80 caracteres'})}
    <small>Bloqueia trechos mesmo dentro de palavras, sem diferenciar maiúsculas e minúsculas.</small>
    <div class="mf"><label for="am-links">Links HTTP, HTTPS e www</label><select id="am-links" data-app-bind="m:amLinks">
    ${[['off','Sem filtro de links'],['allow','Permitir apenas os domínios listados'],['deny','Bloquear os domínios listados']].map(([k,v])=>`<option value="${k}" ${m.amLinks===k?'selected':''}>${v}</option>`).join('')}</select></div>
    <div id="am-domain-box" ${m.amLinks==='off'?'hidden':''}>
      ${mField('am-domains','Domínios · um por linha','amDomains',m.amDomains,{area:true,max:12700,ph:'exemplo.com.br'})}
      <small>Inclui subdomínios. Uma lista de permitidos vazia bloqueia todos os links reconhecidos.</small>
    </div>
    <h3>Aplicação e exceções</h3>
    <small>Sem seleção, vale para todos os canais de texto e cargos. Se escolher ambos, as duas condições devem coincidir. Isenções prevalecem apenas nesta regra.</small>
    ${groups.map(([key,title,items])=>{
      const choices=items.concat(m.edit[key].filter(id=>!items.some(x=>x.id===id)).map(id=>({id,name:'Indisponível · desmarque para salvar'})));
      return `<details class="am-group"><summary>${title} · <span>${m.edit[key].length}</span></summary><div>
        ${choices.map(x=>`<label><input type="checkbox" data-am="${key}" value="${esc(x.id)}" ${m.edit[key].includes(x.id)?'checked':''}>${esc(x.name)}</label>`).join('')||'<small>Nenhuma opção disponível.</small>'}
        </div></details>`;
    }).join('')}
    <small>${m.edit.enabled?'A regra ficará ativa ao salvar.':'A regra continuará pausada.'}</small>
    </section>`;
}
async function saveAutomod(m,rule,remove=false){
  if(m.busy||m.serverId!==curServer()?.id) return;
  m.busy=true; m.err=''; render();
  try{
    m.rules=await rpc('automod_settings',{p_server:m.serverId,p_rule:rule,p_delete:remove});
    m.edit=null;
    if(A?.modal===m) toast(remove?'Regra excluída':'Regra salva');
  } catch(e){ m.err=errText(e); }
  finally{
    m.busy=false;
    if(A?.modal===m){render();$root.querySelector('.am-modal .mbody')?.scrollTo(0,0);}
  }
}
function guardHTML(m) {
  if(!m.rules) return m.err?'':'<p role="status">Carregando proteções…</p>';
  const until=m.rules.pause_until;
  const paused=Date.parse(until)>Date.now();
  return `<div class="guard-panel">
    <p>As regras valem para este servidor. Nenhuma delas expulsa ou bane membros.</p>
    ${guardRules.map(([id,label,hint])=>`<button type="button" role="switch" data-act="guard-switch" data-rule="${id}"
      aria-checked="${!!m.rules[id]}" ${m.busy?'disabled':''}>
      <span><strong>${label}</strong><small>${hint}</small></span><i aria-hidden="true"></i></button>`).join('')}
    <section><strong>${paused?'Entradas pausadas até '+new Date(until).toLocaleTimeString('pt-BR'):'Novas entradas'}</strong>
      <small>Os membros atuais continuam com acesso. O ajuste entra em vigor ao salvar.</small>
      <button type="button" class="mbtn ghost" data-act="guard-switch" data-rule="pause" aria-pressed="${m.pause!==null}" ${m.busy?'disabled':''}>
        ${m.pause!==null?'Desfazer · '+(m.pause?'pausa de 15 min':'retomada'):paused?'Retomar entradas':'Pausar por 15 minutos'}</button>
    </section></div>`;
}
// Keep the active tab in view when the sidebar becomes a horizontal strip.
window.addEventListener('resize',()=>{
  const nav=$root.querySelector('.server-settings-nav');
  const tab=nav?.querySelector('.server-settings-tab.active');
  if(!tab) return;
  const area=nav.getBoundingClientRect(), box=tab.getBoundingClientRect();
  if(box.right>area.right || box.left<area.left || box.top<area.top || box.bottom>area.bottom)
    tab.scrollIntoView({block:'nearest',inline:'nearest'});
});
function adminHeadingIcon(type) {
  const key={
    'server-role-edit':'server-roles','server-role-delete':'server-roles',
    'server-member-roles':'server-roles','channel-permissions':'permissions',
    moderation:'moderation-center',reports:'moderation-center',appeals:'moderation-center',
    incidents:'moderation-center','mod-stats':'moderation-center'
  }[type] || type;
  if(key!=='permissions' && !settingsTools.some(([id])=>id===key)) return '';
  return `<span class="admin-heading-icon" aria-hidden="true">${settingIcon(key)}</span>`;
}
const settingsTools = [
  ['moderation-center','Central de moderação','moderate_members'],
  ['progression','Punições progressivas','manage_server'],
  ['guard','Proteção automática','manage_server'],
  ['automod','AutoMod avançado','manage_server'],
  ['server-roles', 'Cargos', 'manage_roles'],
  ['audit-log', 'Registro de auditoria', 'view_audit_log'],
  ['bans', 'Banimentos', 'ban_members']
];
const moderationLabels = {warn:'Advertência',mute:'Silenciamento',unmute:'Silenciamento removido'};
const warningDurations=[[5,'5 minutos'],[15,'15 minutos'],[60,'1 hora'],[360,'6 horas'],[1440,'1 dia'],[10080,'7 dias']];
function warningRulesHTML(m){
  if(!m.ready) return m.err?'':'<p role="status">Carregando regras…</p>';
  const thresholds=max=>Array.from({length:max+1},(_,i)=>[i,i?i+(i===1?' advertência':' advertências'):'Desativado']);
  const field=(key,label,values)=>`<div class="mf"><label for="rule-${key}">${label}</label>
    <select id="rule-${key}" data-app-bind="m:${key}" ${m.busy?'disabled':''}>
    ${values.map(([id,name])=>`<option value="${id}" ${Number(m[key])===id?'selected':''}>${name}</option>`).join('')}</select></div>`;
  return `<section class="mod-panel">
    <p class="mod-status">Só contam advertências da participação atual, emitidas depois da última mudança nas regras.</p>
    <section class="am-escalation">
      ${field('auto_every','AutoMod · advertir a cada',[[0,'Desativado'],...[2,3,5,10].map(n=>[n,n+' bloqueios em 24 horas'])])}
      <small>Somam-se os bloqueios das regras do AutoMod por pessoa. Reenvios em 10 segundos contam uma vez. A contagem recomeça após cada advertência.</small>
      <small>Advertências automáticas e manuais contam para o silenciamento. O AutoMod nunca bane.</small>
    </section>
    ${field('days','Período de contagem',[7,30,90].map(n=>[n,n+' dias']))}
    ${field('mute_at','Silenciar ao atingir',thresholds(10))}
    ${field('minutes','Duração do silenciamento',warningDurations)}
    ${field('ban_at','Banir a partir de',thresholds(15))}
    <small>Alterar as regras reinicia a contagem e preserva o histórico. O banimento exige confirmação e permissão para banir. Silenciamentos ativos não são prolongados.</small>
  </section>`;
}
async function registerWarning(m,s){
  const args={p_server:s.id,p_user:m.id,p_reason:m.reason.trim()};
  const plan=await rpc('progressive_warning',{...args,p_expected:null});
  if(A?.modal!==m || curServer()?.id!==s.id) return;
  const effect=plan.effect==='ban'?'BANIR do servidor':plan.effect==='mute'?
    'Silenciar por '+warningDurations.find(([id])=>id===plan.minutes)[1]:'Somente advertir';
  const count=plan.count?'\nAdvertências com esta medida em '+plan.days+' dias — '+plan.count:'';
  if(!window.confirm('Advertir '+m.name+'?'+count+'\n'+effect)){
    m.busy=false;render();return;
  }
  await rpc('progressive_warning',{...args,p_expected:plan});
  if(A?.modal!==m) return;
  if(plan.effect==='ban'){
    await loadWorld(()=>{});
    if(A?.modal===m){ m.busy=false; closeModal(); }
    toast('Advertência registrada e membro banido');
  } else {
    await openModeration(m.id,m.center);
    toast(plan.effect==='mute'?'Advertência e silenciamento registrados':'Advertência registrada');
  }
}
function moderationHTML(m) {
  if (!m.history) return m.err ? '' : '<p role="status">Carregando histórico…</p>';
  const until = m.history.until;
  const active = Date.parse(until)>Date.now();
  const date = value => new Date(value).toLocaleString('pt-BR');
  const expired=m.measure==='unmute' && !active;
  const items=m.history.items;
  if(m.busy) return '<p role="status">Registrando medida…</p>';
  return `<section class="mod-panel">
    <p class="mod-status">${active?'Silenciado até '+date(until):'Sem silenciamento ativo'}</p>
    ${m.self?'':`<div class="mf"><label for="mod-kind">Ação</label><select id="mod-kind" data-app-bind="m:measure">
      <option value="warn">Advertir</option>
      ${expired?'<option value="unmute" selected disabled>Silenciamento expirado — escolha outra ação</option>':''}
      <option value="${active?'unmute':'mute'}" ${m.measure==='mute'||(m.measure==='unmute' && active)?'selected':''}>${active?'Remover silenciamento':'Silenciar temporariamente'}</option>
    </select></div>
    <div class="mf" id="mod-period" ${m.measure==='mute'?'':'hidden'}><label for="mod-duration">Duração</label><select id="mod-duration" data-app-bind="m:minutes">
      ${[[5,'5 minutos'],[15,'15 minutos'],[60,'1 hora'],[360,'6 horas'],[1440,'1 dia'],[10080,'7 dias']].map(([n,t])=>`<option value="${n}" ${Number(m.minutes)===n?'selected':''}>${t}</option>`).join('')}
    </select><small>A pessoa poderá ler e ouvir, mas não enviar mensagens ou falar neste servidor.</small></div>
    ${mField('mod-reason','Motivo visível para a pessoa','reason',m.reason,{area:true,max:300,ph:'Explique o que aconteceu.'})}`}
    <h3>Histórico recente</h3>
    ${items.map(item=>`<article><b>${esc(moderationLabels[item.action])}${item.revoked_at?' · Revogada por recurso':''}</b><small>${date(item.created_at)}${item.expires_at?' · até '+date(item.expires_at):''}</small><p>${esc(item.reason)}</p></article>`).join('') || '<small>Nenhuma medida registrada.</small>'}
  </section>`;
}
async function loadAppeals(parent=null,closed=false,offset=0){
  const m=A.modal={type:'appeals',parent,serverId:parent?.serverId||null,closed,offset};
  render();
  try { m.rows=await rpc('list_appeals',{p_server:m.serverId,p_closed:closed,p_offset:offset}); }
  catch(e){ m.err=errText(e); }
  if(A?.modal!==m) return;
  render();
  $root.querySelector('.appeals-modal .report-list')?.scrollTo(0,0);
  $root.querySelector('.appeals-modal [aria-pressed=true]')?.focus();
}
function appealsHTML(m){
  const staff=!!m.parent;
  if(staff && (curServer()?.id!==m.serverId || !serverCan('moderate_members',curServer()))) return 'Acesso indisponível.';
  const tabs=staff?['Pendentes','Analisados']:['Medidas','Meus pedidos'];
  const date=v=>new Date(v).toLocaleString('pt-BR');
  const card=(row,i)=>{
    const status=row.accepted===true?'Aceito':row.accepted===false?'Negado':row.request?'Aguardando análise':'';
    return `<article>
      <small>${esc(staff?row.name:row.server)} · ${date(row.issued)}</small>
      <h3>${row.kind==='ban'?'Banimento':esc(moderationLabels[row.kind])}</h3>
      ${row.reason?`<p>${esc(row.reason)}</p>`:''}
      ${row.request?`<b>Pedido de revisão</b><blockquote>${esc(row.request)}</blockquote>`:''}
      ${status?`<p class="mod-status">${status}</p>`:''}
      ${row.response?`<p>${esc(row.response)}</p><small>${date(row.reviewed)}</small>`:''}
      ${!m.closed&&!m.item?`<button type="button" class="mbtn" data-act="appeal-open" data-index="${i}">${staff?'Analisar':'Recorrer'}</button>`:''}
    </article>`;
  };
  if(m.item) return `<section class="mod-panel">${card(m.item,0)}
    ${staff?`<div class="mf"><label for="appeal-choice">Decisão</label><select id="appeal-choice" data-app-bind="m:choice">
      <option value="">Escolher decisão</option><option value="accept" ${m.choice==='accept'?'selected':''}>Aceitar recurso</option>
      <option value="deny" ${m.choice==='deny'?'selected':''}>Negar recurso</option></select></div>
      <small>Aceitar revoga apenas esta medida. Outras penalidades continuam válidas.</small>`:
      '<small>Você pode enviar um pedido por medida. A equipe do servidor verá sua justificativa.</small>'}
    ${mField('appeal-note',staff?'Resposta para a pessoa':'Por que devemos rever a medida?','note',m.note,{area:true,max:500})}</section>`;
  return `<div class="report-tabs">${tabs.map((t,i)=>`<button class="mbtn ghost" type="button" aria-pressed="${m.closed===!!i}" data-act="appeal-tab" data-index="${i}">${t}</button>`).join('')}</div>
    <div class="report-list mod-panel" data-scroll-key="appeals">
    ${!m.rows?(m.err?'':'<p role="status">Carregando…</p>'):m.rows.map(card).join('')||'<p role="status">Nenhum registro nesta lista.</p>'}
    ${m.offset?'<button class="mbtn ghost" data-act="appeal-prev">Anterior</button>':''}
    ${m.rows?.length===30?'<button class="mbtn ghost" data-act="appeal-next">Próxima</button>':''}</div>`;
}
async function loadReports(parent,closed=false,pages=[]){
  const before=pages.at(-1)??null;
  const m=A.modal={type:'reports',parent,closed,serverId:parent.serverId,pages};
  render();
  try { m.rows=await rpc('server_report_queue',{p_server:m.serverId,p_closed:closed,p_before:before}); }
  catch(e){ m.err=errText(e); }
  if(A?.modal===m){
    render();
    $root.querySelector('.report-list')?.scrollTo(0,0);
    $root.querySelector('.report-tabs [aria-pressed=true]')?.focus();
  }
}
function reportsHTML(m){
  const s=curServer();
  if(!s || s.id!==m.serverId || !serverCan('moderate_members',s)) return 'Acesso indisponível.';
  const date=t=>new Date(t).toLocaleString('pt-BR');
  return `<div class="report-tabs">${['Pendentes','Concluídas'].map((name,i)=>`<button type="button" class="mbtn ghost" data-act="report-tab" data-mode="${i}" aria-pressed="${m.closed===!!i}">${name}</button>`).join('')}</div>
    <div class="report-list mod-panel" data-scroll-key="report-list">
    ${!m.rows?(m.err?'':'<p role="status">Carregando denúncias…</p>'):m.rows.map(r=>`<article>
      <small>#${r.id} · Denúncia em ${date(r.created_at)}</small>
      <h3>${esc(s.byId[r.author_id]?.name||'Ex-membro')} · #${esc(r.channel)}</h3>
      <small>Mensagem de ${date(r.sent_at)}</small>
      <blockquote>${esc(r.evidence)}</blockquote>
      <b>Motivo</b><p>${esc(r.reason)}</p>
      ${r.decision?`<b>${r.decision==='resolved'?'Resolvida':'Arquivada'}</b><p>${esc(r.note)}</p><small>${esc(s.byId[r.reviewer]?.name||'Moderação')} · ${date(r.reviewed_at)}</small>`:
        `<div class="report-actions">${memberActions(s,r.author_id).some(([k])=>k==='moderation')?`<button type="button" class="mbtn ghost" data-act="report-member" data-id="${r.author_id}">Moderar</button>`:''}
        <button type="button" class="mbtn" data-act="report-review" data-id="${r.id}">Analisar</button></div>`}
    </article>`).join('')||'<p role="status">Nenhuma denúncia nesta fila.</p>'}
    ${m.pages.length?'<button type="button" class="mbtn ghost" data-act="report-prev">Denúncias anteriores</button>':''}
    ${m.rows?.length===30?'<button type="button" class="mbtn ghost" data-act="report-next">Próximas denúncias</button>':''}</div>`;
}
function centerContent(m) {
  const s=curServer();
  if(!s || s.id!==m.serverId || !serverCan('moderate_members',s))
    return '<p role="alert">Acesso indisponível.</p>';
  if(!m.items) return m.err?'':'<p role="status">Carregando medidas…</p>';
  const now=Date.now();
  const people=Object.values(s.byId).filter(p=>memberActions(s,p.id).some(([key])=>key==='moderation'));
  const recent=new Map(m.items.map(item=>[item.id,item]));
  const rows=people.map(p=>{
    const item=recent.get(p.id);
    return {p,item,active:Date.parse(item?.until)>now};
  }).sort((a,b)=>Number(b.active)-Number(a.active) ||
    (Date.parse(b.item?.created_at)||0)-(Date.parse(a.item?.created_at)||0) || a.p.name.localeCompare(b.p.name));
  m.nextExpiry=rows.reduce((next,row)=>row.active?Math.min(next,Date.parse(row.item.until)):next,Infinity);
  const filters=[
    ['all','Membros',()=>true],
    ['active','Silenciados',row=>row.active],
    ['warn','Advertidos',row=>row.item?.warnings>0]
  ];
  const visible=rows.filter(filters.find(([key])=>key===m.filter)[2]).filter(row=>matchesMember(row.p,m));
  const date=value=>new Date(value).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  return `<div class="mc-filters" role="group" aria-label="Filtrar membros">
    ${filters.map(([key,label,test])=>`<button type="button" id="mc-${key}" data-act="center-filter" data-filter="${key}" aria-pressed="${key===m.filter}"><b>${rows.filter(test).length}</b>${label}</button>`).join('')}
    </div><div class="mc-list" data-scroll-key="center-list">
    ${visible.slice(0,m.limit).map(({p,item,active})=>{
      const count=item?.warnings||0;
      const status=active?'Silenciado até '+date(item.until):item?
        (item.action==='mute'?'Silenciamento encerrado':moderationLabels[item.action])+' · '+date(item.created_at):'Sem medidas registradas';
      return `<article>
        <div><strong>${esc(p.name)}</strong>
        ${p.user?`<small>@${esc(p.user)}</small>`:''}
        ${count?`<span>${count} ${count===1?'advertência':'advertências'}</span>`:''}
        <small class="${active?'mc-active':''}">${esc(status)}</small></div>
        <button type="button" class="mbtn ghost" data-act="center-member" data-id="${esc(p.id)}" aria-label="Moderar ${esc(p.name)}">Moderar</button>
      </article>`;
    }).join('')||'<p class="mnote" role="status">Nenhum membro encontrado com esses filtros.</p>'}
    ${visible.length>m.limit?'<button type="button" class="mbtn ghost" data-act="center-more">Mostrar mais</button>':''}
    </div>`;
}
function updateCenter(m,keepScroll=false) {
  const target=document.getElementById('mc-content');
  if(!target || A.modal!==m) return;
  const scroll=target.querySelector('.mc-list')?.scrollTop||0;
  const focus=document.activeElement;
  target.innerHTML=centerContent(m);
  const list=target.querySelector('.mc-list');
  if(list && keepScroll) list.scrollTop=scroll;
  if(focus?.id?.startsWith('mc-')) document.getElementById(focus.id)?.focus({preventScroll:true});
}
const statMetrics={reports:'Denúncias',measures:'Punições',appeals:'Recursos',reviews:'Decisões'};
function canSeeStats(s){
  return s && serverCan('moderate_members',s) && serverCan('view_audit_log',s);
}
async function openStats(parent,period=30,metric='reports'){
  const m=A.modal={type:'mod-stats',serverId:parent.serverId,parent,period,metric};
  render();
  try{ m.stats=await rpc('moderation_stats',{p_server:m.serverId,p_days:period}); }
  catch(e){m.err=errText(e);}
  if(A?.modal===m){
    render();
    document.getElementById('period-'+period)?.focus({preventScroll:true});
  }
}
function statsHTML(m){
  const s=curServer();
  if(!canSeeStats(s)||s.id!==m.serverId) return '<p>Acesso indisponível.</p>';
  const top=`<div class="stats-top"><b>${esc(s.name)}</b><div role="group" aria-label="Período">
    ${[7,30,90].map(n=>`<button type="button" id="period-${n}" data-act="stats-period" data-days="${n}" aria-pressed="${m.period===n}">${n} dias</button>`).join('')}</div></div>`;
  if(!m.stats) return top+(m.err?'':'<p role="status">Carregando estatísticas…</p>');
  const days=m.stats.days.map(d=>({...d,measures:d.warnings+d.mutes+d.bans}));
  const sum=k=>days.reduce((n,d)=>n+d[k],0);
  const date=d=>d.day.slice(5).split('-').reverse().join('/');
  const k=m.metric, max=Math.max(...days.map(d=>d[k]));
  const people=m.stats.staff;
  const peak=Math.max(1,...people.map(p=>p.measures+p.reviews));
  return top+`<div class="stats-grid" role="group" aria-label="Indicador do gráfico">
    ${Object.entries(statMetrics).map(([key,label])=>`<button type="button" id="metric-${key}" data-act="stats-metric" data-key="${key}" aria-pressed="${key===k}">${label}<strong>${sum(key)}</strong></button>`).join('')}</div>
    <section class="stats-chart"><h3>${statMetrics[k]} por dia</h3>
    ${max?`<div class="stats-bars" aria-hidden="true">${days.map(d=>`<i title="${date(d)} · ${d[k]}" style="height:${100*d[k]/max}%"></i>`).join('')}</div>
    <div class="stats-axis"><span>${date(days[0])}</span><span>Pico diário · ${max}</span><span>${date(days.at(-1))}</span></div>`:'<p role="status">Nenhum registro neste período.</p>'}
    ${k==='measures'?`<p>Advertências · ${sum('warnings')} &nbsp; Silenciamentos · ${sum('mutes')} &nbsp; Banimentos · ${sum('bans')}</p>`:''}
    <details><summary>Consultar valores diários</summary><div tabindex="0"><table><thead><tr><th>Data</th><th>${statMetrics[k]}</th></tr></thead><tbody>${days.slice().reverse().map(d=>`<tr><td>${date(d)}</td><td>${d[k]}</td></tr>`).join('')}</tbody></table></div></details></section>
    <h3>Atividade da equipe</h3>
    ${people.map(p=>`<article><b>${esc(p.name)}</b><small>${p.measures} punições · ${p.reviews} decisões</small>
      <div aria-hidden="true"><i style="width:${100*(p.measures+p.reviews)/peak}%"></i></div></article>`).join('')||'<p>Sem ações da equipe neste período.</p>'}
    <p>Inclui hoje, no horário de Brasília. Decisões são análises concluídas de denúncias e recursos. Punições incluem medidas posteriormente revogadas.</p>`;
}
async function openIncidents(parent,search='',kind='all',pages=[null]){
  const m=A.modal={type:'incidents',parent,serverId:parent.serverId,search,kind,pages};
  render();
  try{
    m.rows=await rpc('automod_history',{p_server:m.serverId,p_before:pages.at(-1),p_search:search,p_kind:kind});
  }catch(e){m.err=errText(e);}
  if(A?.modal!==m) return;
  render();
  $root.querySelector('.incident-modal .mbody')?.scrollTo(0,0);
  $root.querySelector('#incident-search')?.focus({preventScroll:true});
}
function incidentsHTML(m){
  const s=curServer();
  if(!s||s.id!==m.serverId||!serverCan('moderate_members',s)) return 'Acesso indisponível.';
  const kinds={all:'Todos',term:'Termos',link:'Links',penalty:'Com punição'};
  const causes={term:'Termo',link:'Link',both:'Termo e link'};
  const labels={blocked:'Bloqueada',counted:'Contabilizada',repeat:'Reenvio ignorado',warn:'Advertência',mute:'Advertência e silenciamento'};
  const loading=!m.rows&&!m.err;
  return `<p class="incident-help">Últimos 30 dias · A contagem inclui reenvios nos canais que você pode consultar. Nem toda tentativa gera punição.</p>
    <div class="incident-search">
      <input type="search" maxlength="80" aria-label="Buscar membro, canal ou regra" placeholder="Membro, canal ou regra" id="incident-search" value="${esc(m.search)}" ${loading?'disabled':''}>
      <select aria-label="Filtrar infrações" id="incident-kind" ${loading?'disabled':''}>${Object.entries(kinds).map(([key,name])=>`<option value="${key}" ${m.kind===key?'selected':''}>${name}</option>`).join('')}</select>
      <button type="button" class="mbtn" data-act="incident-search" ${loading?'disabled':''}>Buscar</button>
    </div>
    <section class="report-list mod-panel" data-scroll-key="incidents">
      ${loading?'<p role="status">Consultando bloqueios…</p>':m.err?'':m.rows.slice(0,20).map(row=>`<article>
        <small>#${esc(row.channel)} · ${new Date(row.happened).toLocaleString('pt-BR')} · ${row.edited?'Edição':'Envio'}</small>
        <h3>${esc(row.name)} ${row.username?'@'+esc(row.username):''}</h3>
        <div class="incident-tags">${row.matches.map(x=>`<span>${causes[x.kind]} · ${esc(x.name)}</span>`).join('')}</div>
        <p><b>${labels[row.outcome]}</b> · ${row.attempts} ${row.attempts===1?'tentativa':'tentativas'} em 24 h</p>
        <details><summary>Ver mensagem bloqueada</summary><blockquote dir="auto">${esc(row.evidence)}</blockquote>${row.shortened?'<small>Exibindo os primeiros 4.000 caracteres.</small>':''}</details>
      </article>`).join('')||'<p role="status">Nenhuma infração encontrada.</p>'}
    </section>`;
}
async function loadCenter(m,returnId) {
  m.items=null; m.err=''; A.modal=m; render();
  document.getElementById('center-query')?.focus();
  try { m.items=await rpc('server_moderation_center',{p_server:m.serverId}); }
  catch(e){ m.err=errText(e); }
  if(A?.modal!==m) return;
  render();
  const list=$root.querySelector('.mc-list');
  if(list && returnId){
    list.scrollTop=m.scroll||0;
    Array.from(list.querySelectorAll('[data-id]')).find(btn=>btn.dataset.id===returnId)?.focus();
  }
}
async function openModeration(id,center=null) {
  const s=curServer(), self=id===myId();
  if(!s || (!self && !memberActions(s,id).some(([key])=>key==='moderation'))) return;
  const m=A.modal={type:'moderation',center,id,self,serverId:s.id,name:s.byId[id]?.name || 'Membro',reason:'',measure:'warn',minutes:5};
  render();
  try { m.history=await rpc('member_moderation_history',{p_server:s.id,p_user:id}); }
  catch(e){ m.err=errText(e); }
  if(A?.modal===m){
    render();
    if(center) document.getElementById('mod-kind')?.focus();
  }
}
function memberActions(s, id) {
  if (!id || id === myId() || id === s.owner || !s.byId[id] ||
      (!s.mine && serverMemberRank(s, id) >= serverMemberRank(s, myId()))) return [];
  return [
    ['server-member-roles', '', 'Cargos', 'manage_roles'],
    ['moderation', '', 'Moderar', 'moderate_members'],
    ['mod', 'kick', 'Expulsar', 'kick_members'],
    ['mod', 'ban', 'Banir', 'ban_members']
  ].filter(([, , , permission]) => serverCan(permission, s));
}
function channelRulesLabel(server,channel,counts) {
  if (!server.rulesLoaded) return 'Permissões indisponíveis';
  const n = counts.get(channel.id) || 0;
  if (n) return n === 1 ? '1 exceção local' : n+' exceções locais';
  return channel.category_id ? 'Sincronizado com a categoria' : 'Sem exceções locais';
}
function channelRuleCounts(server) {
  const counts = new Map();
  for(const rule of server.overrides || []) {
    if(rule.scope_type==='channel') counts.set(rule.scope_id,(counts.get(rule.scope_id)||0)+1);
  }
  return counts;
}
function channelListHTML(s) {
  const counts=channelRuleCounts(s);
  const group = (items, label, scope) => !items.length ? '' : `<section class="channel-group"><h4>${esc(label)}</h4>
    ${items.map((item,i) => `<div class="srv-admin-row" draggable="true" data-sort-scope="${scope}" data-sort-id="${esc(item.id)}">
      <span aria-hidden="true" class="sort-grip">⠿</span>
      <strong>${esc(item.icon || '')} ${esc(item.name)}<small>${esc([item.description,scope==='channel'?channelRulesLabel(s,item,counts):''].filter(Boolean).join(' · '))}</small></strong>
      <div class="sort-actions">${[-1,1].map(n => `<button type="button" aria-label="${n<0?'Subir':'Descer'} ${esc(item.name)}" data-act="channel-move" data-target="${esc(items[i+n]?.id || '')}" ${items[i+n]?'':'disabled'}>${n<0?'↑':'↓'}</button>`).join('')}</div>
      <button type="button" class="mbtn ghost" data-act="settings-tool" data-tool="channel-permissions" data-scope="${scope}" data-id="${esc(item.id)}">Configurar</button></div>`).join('')}</section>`;
  return '<h3>Canais e permissões</h3><p class="mnote">Arraste os itens do mesmo grupo ou use as setas. Para trocar de categoria, abra Configurar.</p>' +
    group(s.categories, 'Categorias','category') + [{id:null,name:'Sem categoria'},...s.categories].map(cat =>
      group(s.text.filter(c=>c.category_id===cat.id),cat.name+' · Texto','channel') +
      group(s.voice.filter(c=>c.category_id===cat.id),cat.name+' · Voz','channel')).join('');
}
async function moveChannel(row, target) {
  const m=A.modal, s=curServer();
  if (!row || !target || row===target || target.parentElement!==row.parentElement || m?.section!=='permissions' ||
      m.busy || !s || m.serverId!==s.id || !serverCan('manage_channels',s)) return;
  m.busy=true; m.err=''; render();
  try {
    await rpc('manage_channel_settings',{p_server:s.id,p_scope:row.dataset.sortScope,p_id:row.dataset.sortId,p_action:'move',p_data:{target:target.dataset.sortId}});
    await loadWorld(()=>{});
  } catch(e) { m.err=errText(e); }
  finally { m.busy=false; render(); }
}
function channelConfigHTML(m,s) {
  const category=m.scopeType==='category', noun=category?'categoria':'canal';
  const select=(key,label,options)=>`<div class="mf"><label for="ch-${key}">${label}</label><select id="ch-${key}" data-app-bind="m:${key}">${options.map(([id,text])=>`<option value="${esc(String(id))}" ${String(m[key])===String(id)?'selected':''}>${esc(String(text))}</option>`).join('')}</select></div>`;
  if(m.tab==='duplicate') {
    const children=category?[...s.text,...s.voice].filter(c=>c.category_id===m.scopeId):[];
    if (m.copyChildren && (children.length!==m.copyIds.length || children.some(c=>!m.copyIds.includes(c.id)))) {
      return '<p class="ch-warning">A lista de canais mudou. Reabra a categoria para revisar a cópia.</p>';
    }
    const text=children.filter(c=>c.kind==='text').length;
    const options=children.length ? `<div class="ch-access">
      <div><strong>Incluir canais</strong><small>${text} de texto · ${children.length-text} de voz</small></div>
      <button type="button" class="mtog${m.copyChildren?' on':''}" data-act="ch-children" aria-pressed="${!!m.copyChildren}" aria-label="Incluir canais"><i></i></button></div>
      ${m.copyChildren?`<ul class="ch-copy-list" aria-label="Canais incluídos">${children.map(c=>`<li>${c.kind==='voice'?'Voz · ':'# '}${esc(c.name)}</li>`).join('')}</ul>`:''}`:'';
    return `${mField('ch-copy','Nome da cópia','copyName',m.copyName,{max:30})}${options}
      <p class="mnote">${category&&!m.copyChildren?'A nova categoria ficará vazia, com as configurações e permissões da original.':'A cópia mantém as configurações e permissões, sem mensagens, convites ou participantes.'}</p>`;
  }
  if(m.tab==='delete') return `<div class="ch-warning"><b>Exclusão permanente</b><p>${category?'Mova os canais para outra categoria antes de excluir.':'O histórico e os convites de voz deste canal serão removidos.'}</p>Digite <b>${esc(m.scopeName)}</b> para confirmar.</div>${mField('ch-confirm','Confirmar nome','confirmation',m.confirmation,{max:30})}`;
  return `<div class="ch-name">${mField('ch-icon','Ícone','icon',m.icon,{max:12,ph:'🌙'})}${mField('ch-name','Nome','name',m.name,{max:30})}</div>
    ${mField('ch-description','Descrição','description',m.description,{area:true,max:300,ph:'Para que serve este espaço?'})}
    ${category?'':select('category','Categoria',[['','Sem categoria'],...s.categories.map(c=>[c.id,c.name])])}
    ${m.kind==='text'?select('slow','Modo lento',[[0,'Desativado'],[5,'5 segundos'],[10,'10 segundos'],[30,'30 segundos'],[60,'1 minuto'],[300,'5 minutos'],[900,'15 minutos'],[3600,'1 hora'],[21600,'6 horas']]):''}
    ${m.kind==='voice'?select('capacity','Limite de participantes',Array.from({length:10},(_,i)=>[i+1,i+1])):''}
    <div class="ch-access"><div><strong>${category?'Categoria privada':'Canal privado'}</strong><small>Restringe a visualização geral. Exceções por cargo ou membro e acesso de gestores continuam válidos. Desativar restaura a herança.</small></div>
    <button type="button" data-act="ch-private" aria-label="Restringir ${noun}" aria-pressed="${m.restricted}" class="mtog${m.restricted?' on':''}"><i></i></button></div>`;
}
function settingsAdminHTML(s, m) {
  if (m.section === 'permissions') return channelListHTML(s);
  const roles = (s.roles || []).filter(r => !r.is_default);
  if (m.memberRole !== 'none' && !roles.some(r => r.id === m.memberRole)) m.memberRole = '';
  const members = orderedMembers(s, m.memberSort);
  return `<h3>Membros</h3>
    <div class="srv-admin-filters">
      <div class="mf"><label for="member-query">Buscar membro</label><input id="member-query" type="search" value="${esc(m.memberQuery || '')}" placeholder="Nome ou usuário"></div>
      <div class="mf"><label for="member-role">Cargo</label><select id="member-role"><option value="">Todos os cargos</option><option value="none" ${m.memberRole === 'none' ? 'selected' : ''}>Sem cargo adicional</option>${roles.map(r => `<option value="${esc(r.id)}" ${r.id === m.memberRole ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
      <div class="mf"><label for="member-sort">Ordenar por</label><select id="member-sort">${[['name','Nome (A–Z)'],['recent','Entrada mais recente'],['old','Entrada mais antiga'],['rank','Maior cargo']].map(([id,label]) => `<option value="${id}" ${m.memberSort === id ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
    </div>
    ${memberBatchHTML(m,roles.filter(r=>serverCanManageRole(s,r)))}
    <p class="mnote" id="member-count" role="status">${members.filter(p => matchesMember(p,m)).length} de ${members.length} membros</p>
    ${members.map(p => {
      const names = (p.serverRoles || []).map(r => r.name);
      if (p.id === s.owner) names.unshift('Proprietário');
      return `<div class="srv-admin-row" data-member="${esc(p.id)}" ${matchesMember(p, m) ? '' : 'hidden'}>
        <strong>${esc(p.nickname || p.name)}<small>${p.nickname?esc(p.name)+' · ':''}${esc(names.join(' · ') || 'Sem cargo adicional')}${Number.isFinite(p.joinedAt) ? ' · Entrou em '+new Date(p.joinedAt).toLocaleDateString('pt-BR') : ''}</small></strong>
        ${memberButtons(m,s,p)}
        ${m.picked || m.nickId===p.id ? '' : memberActions(s, p.id).map(([tool, k, label]) => `<button type="button" class="mbtn ghost" data-act="settings-tool" data-tool="${tool}" data-k="${k}" data-id="${esc(p.id)}">${label}</button>`).join('')}
      </div>`;
    }).join('')}
    <p class="mnote srv-admin-empty" role="status">Nenhum membro encontrado.</p>`;
}
function canNickname(s,id) {
  return id !== s.owner && id !== myId() && !!s.byId[id] && serverCan('manage_server',s) &&
    (s.mine || serverMemberRank(s,id)<serverMemberRank(s,myId()));
}
function selectableMember(s,p) {
  return p.id!==s.owner && p.id!==myId() && serverCanManageMember(s,p.id);
}
function memberBatchHTML(m,roles) {
  if (!roles.length) return '';
  if (!m.picked) return '<button type="button" class="mbtn ghost" data-act="members-start">Alterar cargos em lote</button>';
  return `<div class="member-batch mf">
    <label for="batch-role">Cargo · <span id="batch-total" role="status">${m.picked.length} de 50 selecionados</span></label>
    <select id="batch-role"><option value="">Escolha um cargo</option>${roles.map(r=>`<option value="${esc(r.id)}" ${m.batchRole===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select>
    <div><button type="button" class="mbtn" data-act="members-add">Atribuir</button>
    <button type="button" class="mbtn ghost" data-act="members-remove">Remover</button>
    <button type="button" class="mbtn ghost" data-act="members-cancel">Cancelar</button></div>
    <small>Alterar a busca ou o filtro limpa a seleção.</small></div>`;
}
function memberButtons(m,s,p) {
  if (m.picked) return selectableMember(s,p) ? `<label class="batch-pick"><input type="checkbox" data-pick="${esc(p.id)}" ${m.picked.includes(p.id)?'checked':''} aria-label="Selecionar ${esc(p.name)}"> Selecionar</label>` : '';
  if (!canNickname(s,p.id)) return '';
  if (m.nickId!==p.id) return `<button type="button" class="mbtn ghost" data-act="members-nick" data-id="${esc(p.id)}">Apelido</button>`;
  return `<div class="member-batch mf"><label for="member-nick">Apelido neste servidor</label>
    <input id="member-nick" maxlength="32" value="${esc(m.nickDraft)}" placeholder="Deixe vazio para remover">
    <div><button type="button" class="mbtn" data-act="members-save">Salvar apelido</button>
    <button type="button" class="mbtn ghost" data-act="members-cancel">Cancelar</button></div></div>`;
}
async function memberOperation(act,el) {
  const m=A.modal,s=curServer();
  if(m?.type!=='server-settings'||m.section!=='members'||!s||s.id!==m.serverId||m.busy) return;
  const id=el.dataset.id;
  if(act==='members-start'||act==='members-cancel'||act==='members-nick'){
    m.picked=act==='members-start'?[]:null;
    m.batchRole=''; m.nickId=''; m.err='';
    if(act==='members-nick' && canNickname(s,id)){
      m.nickId=id; m.nickDraft=s.byId[id].nickname || '';
    }
    render();
    document.getElementById(m.nickId?'member-nick':'batch-role')?.focus();
    return;
  }
  let request,params,notice;
  if(act==='members-save'){
    if(!canNickname(s,m.nickId)) return;
    const name=m.nickDraft.trim();
    if(/[\x00-\x1f\x7f]/.test(name)||name.length>32) return toast('Revise o apelido.');
    request='set_member_nickname';
    params={p_server:s.id,p_user:m.nickId,p_name:name};
    notice=name?'Apelido salvo':'Apelido removido';
  } else {
    const role=s.roles.find(r=>r.id===m.batchRole), assign=act==='members-add';
    if(!role||!serverCanManageRole(s,role)) return toast('Escolha um cargo disponível.');
    if(!m.picked?.length) return toast('Selecione pelo menos um membro.');
    const people=m.picked.map(uid=>s.byId[uid]);
    if(people.some(p=>!p||!selectableMember(s,p)||!matchesMember(p,m))) return toast('Revise a seleção de membros.');
    const changed=people.filter(p=>p.roleIds.includes(role.id)!==assign);
    if(!changed.length) return toast('Nenhuma mudança necessária.');
    const names=changed.map(p=>p.name+' (@'+p.user+')').join(', ');
    if(!window.confirm((assign?'Atribuir':'Remover')+' o cargo “'+role.name+'”?\n'+changed.length+(changed.length===1?' membro: ':' membros: ')+names)) return;
    request='assign_server_role_batch';
    params={p_server:s.id,p_users:changed.map(p=>p.id),p_role:role.id,p_assign:assign};
    notice=assign?'Cargo atribuído':'Cargo removido';
  }
  m.busy=true; m.err=''; render();
  try {
    await rpc(request,params);
    m.picked=null; m.nickId=''; m.batchRole='';
    await loadWorld(()=>{});
    if(A.modal===m) toast(notice);
  } catch(e){ m.err=errText(e); }
  finally { m.busy=false; if(A.modal===m) render(); }
}

function orderedMembers(server, order) {
  const collator = new Intl.Collator('pt-BR', {sensitivity:'base', numeric:true});
  return Object.values(server.byId || {}).sort((a,b) => {
    if (order === 'rank') {
      const diff = serverMemberRank(server,b.id) - serverMemberRank(server,a.id);
      if (diff) return diff;
    }
    if (order === 'recent' || order === 'old') {
      const missing = Number.isFinite(b.joinedAt) - Number.isFinite(a.joinedAt);
      if (missing) return missing;
      const diff = a.joinedAt - b.joinedAt;
      if (diff) return order === 'recent' ? -diff : diff;
    }
    return collator.compare(a.name,b.name) || a.id.localeCompare(b.id);
  });
}
function memberText(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
}
function matchesMember(p, m) {
  if (!p) return false;
  const ids = p.roleIds || [];
  if (m.memberRole === 'none' ? ids.length : m.memberRole && !ids.includes(m.memberRole)) return false;
  const query = memberText(m.memberQuery).trim().replace(/^@/, '');
  return [p.name,p.nickname,p.username,p.user].some(v => memberText(v).includes(query));
}

function modalHTML(m = A.modal) {
  if (!m) return '';
  if (m.type === 'qs') return qsHTML();
  if (m.type === 'srvnew') return srvNewHTML(m);
  let title = '', body = '', foot = '', label = 'Salvar';
  const tabs = (items) => `<div class="mtabs" role="tablist">${items.map((t) => `<button type="button" role="tab" class="mtab${t.on ? ' on' : ''}" data-act="${t.act}" data-mode="${t.mode}" aria-selected="${t.on}">${t.l}</button>`).join('')}</div>`;
  if (m.type === 'srv') {
    const md = m.mode === 'join' ? 'join' : m.mode === 'explore' ? 'explore' : 'create';
    title = md === 'join' ? 'Entrar com convite' : md === 'explore' ? 'Explorar servidores' : 'Criar um servidor';
    label = md === 'join' ? 'Entrar' : 'Criar servidor';
    const head = '';
    if (md === 'join') title = 'Entrar em um servidor';
    if (md === 'join') body = head + mField('mf-code', 'Código ou link do convite', 'code', m.code, { ph: 'Cole aqui o código', max: 200 });
    else if (md === 'explore') {
      body = head + (m.list == null ? skWrap(skRows(4, 40), 'Carregando servidores') : m.list.length ? `<div class="mus-list">${m.list.map((x) => `<div class="exrow"><span class="stl sm" style="background:${tileFor(x.id)}">${esc(String(x.name).charAt(0).toUpperCase())}</span><span class="tx"><b>${esc(x.name)}</b><small>${x.members} ${x.members === 1 ? 'membro' : 'membros'}</small></span>${x.joined ? '<small class="exin">Você já está</small>' : `<button type="button" class="mbtn sm" data-act="explore-join" data-id="${esc(x.id)}"${m.busy ? ' disabled' : ''}>Entrar</button>`}</div>`).join('')}</div>` : '<p class="mnote">Ainda não há servidores públicos. Crie o primeiro: marque "Servidor público" ao criar.</p>');
    } else {
      body = head + mField('mf-name', 'Nome do servidor', 'name', m.name, { ph: 'Ex.: Meus amigos', max: 40, hint: 'Você será o dono. Já vem com os canais Geral e Sala principal.' })
        + `<div class="mf"><button type="button" class="mtog${m.pub ? ' on' : ''}" data-act="m-pub" aria-pressed="${!!m.pub}"><i></i><span>Servidor público (aparece em Explorar)</span></button><small>Qualquer pessoa logada poderá entrar. Por enquanto só dá para escolher isso ao criar.</small></div>`;
    }
  } else if (m.type === 'chan') {
    title = 'Criar canal'; label = 'Criar canal';
    body = tabs([{ act: 'modal-mode', mode: 'text', l: 'Texto', on: m.kind !== 'voice' }, { act: 'modal-mode', mode: 'voice', l: 'Voz', on: m.kind === 'voice' }])
      + mField('mf-name', 'Nome do canal', 'name', m.name, { ph: m.kind === 'voice' ? 'Ex.: Sala de jogos' : 'Ex.: Avisos', max: 30 })
      + `<div class="mf"><label for="mf-category">Categoria</label><select id="mf-category" data-app-bind="m:categoryId"><option value="">Sem categoria</option>${(curServer()?.categories || []).map((c) => `<option value="${esc(c.id)}" ${m.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>`
      + (m.kind === 'voice' ? '<p class="mnote">Até 10 pessoas por sala. O áudio vai direto entre os participantes.</p>' : '');
  } else if (m.type === 'category') {
    title = 'Criar categoria'; label = 'Criar categoria';
    body = mField('mf-name', 'Nome da categoria', 'name', m.name, { ph: 'Ex.: Backups', max: 30 });
  } else if (m.type === 'server-settings') {
    const s = curServer();
    const d = m.draft || {};
    const section = m.section || 'overview';
    const nav = m.invitesOnly ? [['invites','Convites']] : [
      ['overview', 'Visão geral'],
      ['appearance', 'Aparência'],
      ['community', 'Características'],
      ...(serverCan('manage_server',s)?[['guide','Comunidade'],['directory','Diretório de apps'],['emotes','Emojis e figurinhas'],['hooks','Integrações'],['bots','Bots']]:[]),
      ['members', 'Membros'],
      ...(serverCan('manage_invites', s) ? [['invites','Convites']] : []),
      ...(serverCan('manage_channels', s) ? [['permissions', 'Canais e permissões']] : [])
    ];
    title = 'Configurações do servidor';
    label = section === 'danger' ? 'Excluir servidor' : 'Salvar alterações';
    const admin = ['directory','guide','bots','hooks','emotes','members', 'permissions','invites','ownership'].includes(section);
    body = `<div class="server-settings-layout${admin || section === 'danger' ? ' no-preview' : ''}">
      <nav class="server-settings-nav" data-scroll-key="server-settings-nav" aria-label="Seções das configurações">
        <span class="server-settings-nav-title">${m.invitesOnly ? 'Administração' : 'Identidade'}</span>
        ${nav.map(([id, text]) => `${id==='directory'?'<span class="server-settings-nav-title">Aplicativos e mídia</span>':id==='members'?'<span class="server-settings-nav-title">Administração</span>':''}<button type="button" class="server-settings-tab${section === id ? ' active' : ''}" data-act="server-settings-tab" data-section="${id}" aria-current="${section === id ? 'page' : 'false'}">${settingIcon(id)}${text}</button>`).join('')}
        ${settingsTools.filter(([key, , perm]) => (key!=='progression'||s.mine) && serverCan(perm, s)).map(([tool, text]) =>
          `<button type="button" class="server-settings-tab" data-act="settings-tool" data-tool="${tool}" aria-haspopup="dialog">${settingIcon(tool)}${text}</button>`).join('')}
        ${s?.mine ? `<span class="server-settings-nav-title">Propriedade</span>
          <button type="button" class="server-settings-tab${section === 'ownership' ? ' active' : ''}" data-act="server-settings-tab" data-section="ownership">${settingIcon('ownership')}Transferir servidor</button>
          <button type="button" class="server-settings-tab${section === 'danger' ? ' active' : ''}" data-act="server-settings-tab" data-section="danger">${settingIcon('danger')}Zona de perigo</button>` : ''}
      </nav>
      <section class="server-settings-content" data-scroll-key="server-settings-content" data-current="${section}">
        <div class="settings-context" aria-hidden="true">${settingIcon(section)}<span>${['danger','ownership'].includes(section)?'Propriedade':['directory','emotes','hooks','bots'].includes(section)?'Aplicativos e mídia':['permissions','invites','members'].includes(section)?'Administração':'Identidade'}</span></div>
        ${section === 'overview' ? `
          <h3>Visão geral</h3>
          <p class="mnote">Defina a identidade e a descrição que os membros verão no servidor.</p>
          ${mField('mf-name', 'Nome do servidor', 'name', d.name, { ph: 'Nome do servidor', max: 40 })}
          ${mField('mf-description', 'Descrição', 'description', d.description, { ph: 'Conte às pessoas sobre sua comunidade', max: 500, area: true })}
          <div class="server-settings-visibility">
            <div><b>Visibilidade do servidor</b><small>${d.isPublic ? 'Público · Pode aparecer em Explorar.' : 'Privado · A entrada é por convite.'}</small></div>
            <button type="button" class="mtog${d.isPublic ? ' on' : ''}" data-act="server-settings-public" aria-label="Servidor público" aria-pressed="${!!d.isPublic}"><i></i></button>
          </div>
        ` : section === 'appearance' ? `
          <h3>Aparência</h3><p class="mnote">Personalize o ícone, o banner e as cores da comunidade.</p>
          <div class="server-settings-upload-grid">
            <div class="mf"><label>Ícone do servidor</label><div class="server-asset-control"><span class="server-asset-thumb">${(m.iconPreviewUrl || d.iconPath) ? '<img src="' + esc(m.iconPreviewUrl || serverAssetUrl(d.iconPath)) + '" alt="Prévia do ícone">' : esc((d.name || '?').slice(0,1).toUpperCase())}</span><div><label class="srv-pick">Escolher ícone<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-server-asset="icon" aria-label="Enviar ícone do servidor"></label><small>PNG, JPG, WebP ou GIF · até 8 MB</small><button type="button" class="blink" data-act="server-asset-clear" data-kind="icon">Remover ícone</button></div></div></div>
            <div class="mf"><label>Banner do servidor</label><div class="server-asset-control banner"><span class="server-asset-thumb">${(m.bannerPreviewUrl || d.bannerPath) ? '<img src="' + esc(m.bannerPreviewUrl || serverAssetUrl(d.bannerPath)) + '" alt="Prévia do banner">' : '<i>Banner</i>'}</span><div><label class="srv-pick">Escolher banner<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-server-asset="banner" aria-label="Enviar banner do servidor"></label><small>Imagem horizontal · até 8 MB</small><button type="button" class="blink" data-act="server-asset-clear" data-kind="banner">Remover banner</button></div></div></div>
          </div>
          <div class="server-settings-color-grid">
            <div class="mf"><label for="mf-server-accent">Cor de destaque</label><div class="server-color-input"><input id="mf-server-accent" type="color" data-app-bind="m:accentColor" value="${esc(d.accentColor)}"><span>${esc(d.accentColor.toUpperCase())}</span></div></div>
            <div class="mf"><label for="mf-server-gradient-start">Gradiente · início</label><input id="mf-server-gradient-start" type="color" data-app-bind="m:gradientStart" value="${esc(d.gradientStart)}"></div>
            <div class="mf"><label for="mf-server-gradient-end">Gradiente · fim</label><input id="mf-server-gradient-end" type="color" data-app-bind="m:gradientEnd" value="${esc(d.gradientEnd)}"></div>
          </div>
        ` : section === 'community' ? `
          <h3>Características e jogos</h3><p class="mnote">Adicione características para descrever sua comunidade e os jogos que vocês jogam.</p>
          <div class="mf"><label for="mf-server-tags">Características (separadas por vírgula)</label><input id="mf-server-tags" data-app-bind="m:tagsText" value="${esc(d.tagsText || '')}" placeholder="Ex.: Amizade, Competitivo, Casual" aria-describedby="help-tags"><small id="help-tags">Até 12 características, com no máximo 32 caracteres cada.</small></div>
          <div class="mf"><label for="mf-server-games">Jogos (separados por vírgula)</label><input id="mf-server-games" data-app-bind="m:gamesText" value="${esc(d.gamesText || '')}" placeholder="Ex.: Minecraft, Valorant, Stardew Valley" aria-describedby="help-games"><small id="help-games">Até 20 jogos, com no máximo 48 caracteres cada.</small></div>
          <div class="server-settings-visibility">
            <div><b>Servidor público</b><small>${d.isPublic ? 'Pode aparecer em Explorar.' : 'Fica fora de Explorar.'}</small></div>
            <button type="button" class="mtog${d.isPublic ? ' on' : ''}" data-act="server-settings-public" aria-label="Servidor público" aria-pressed="${!!d.isPublic}"><i></i></button>
          </div>
        ` : section === 'directory' ? directoryHTML(m,s) : section === 'guide' ? communityHTML(m,s) : section === 'bots' ? botsHTML(m,s) : section === 'hooks' ? hooksHTML(m,s) : section === 'emotes' ? emoteSettings(m,s) : section === 'invites' ? inviteAdminHTML(m, s)
          : section === 'ownership' && s.mine ? ownershipHTML(m, s)
          : admin ? settingsAdminHTML(s, m) : `
          <div class="server-settings-danger">
            <h3>Excluir servidor</h3>
            <p>Essa ação é permanente. O servidor, os canais, as categorias, os convites e as associações dos membros serão removidos.</p>
            <p>Para confirmar, digite exatamente o nome <b>${esc(s ? s.name : '')}</b>.</p>
            ${mField('mf-confirm-server', 'Confirmar nome do servidor', 'confirmName', m.confirmName || '', { ph: s ? s.name : '', max: 40 })}
          </div>
        `}
      </section>
      ${admin || section === 'danger' ? '' : serverSettingsPreviewHTML(m)}
    </div>`;
  }
  else if (m.type === 'server-roles') {
    const srv = curServer(), canManage = serverCan('manage_roles', srv);
    const roles = (srv && srv.roles ? srv.roles : []).slice().sort((a, b) => Number(b.position) - Number(a.position));
    const movable = roles.filter((r) => serverCanManageRole(srv, r));
    const order = Array.isArray(m.roleOrder) ? m.roleOrder.filter((id) => movable.some((r) => r.id === id)) : movable.map((r) => r.id);
    movable.forEach((r) => { if (!order.includes(r.id)) order.push(r.id); });
    const movableById = Object.fromEntries(movable.map((r) => [r.id, r]));
    const defaultRole = roles.find((r) => r.is_default);
    let movableIndex = 0;
    const displayRoles = roles.filter((r) => !r.is_default).map((r) =>
      serverCanManageRole(srv, r) ? movableById[order[movableIndex++]] : r
    ).concat(defaultRole ? [defaultRole] : []);
    title = 'Cargos e permissões';
    body = `<div class="server-roles-list">
      <p class="mnote">Os cargos mais altos têm prioridade. Arraste os cargos que você pode gerenciar para reorganizar. O proprietário e cargos acima do seu nível não podem ser movidos.</p>
      <label class="server-roles-search"><span>Buscar cargo</span><input type="search" data-app-bind="m:roleQuery" value="${esc(m.roleQuery || '')}" placeholder="Nome ou permissão"></label>
      <div class="server-roles-items" data-scroll-key="server-roles-items">
      ${canManage && serverCan('manage_channels', srv) ? `<section class="role-access mf">
        <label for="role-access-select">Ver canais como cargo</label>
        <select id="role-access-select"><option value="">Selecionar cargo</option>${displayRoles.map(r => `<option value="${esc(r.id)}" ${m.accessRole === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
        <div id="role-access-result" aria-live="polite">${roleAccessHTML(srv, m.accessRole)}</div>
      </section>` : ''}
      ${displayRoles.length ? displayRoles.map((r) => {
        const editable = serverCanManageRole(srv, r);
        const summary = (r.permissions || []).map(serverRoleLabel).join(' · ');
        const searchable = (r.name + ' ' + summary + ' ' + (r.permissions || []).join(' ')).toLowerCase();
        return `<article class="server-role-row${editable ? ' draggable' : ' locked'}" data-role-row="${esc(r.id)}" data-role-search="${esc(searchable)}" ${m.roleQuery && !searchable.includes(String(m.roleQuery).toLowerCase()) ? 'hidden' : ''} ${editable ? 'draggable="true" data-role-drag="' + esc(r.id) + '"' : ''}>
          ${editable ? '<span class="server-role-drag" aria-hidden="true">⠿</span>' : '<span class="server-role-drag locked" aria-hidden="true">⌑</span>'}
          <span class="server-role-swatch" style="${esc(serverRoleVisualStyle(r))}"></span>
          <div class="server-role-info"><b>${esc(r.name)}</b><small>${r.is_default ? 'Cargo base de todos os membros' : summary || 'Sem permissões administrativas'}</small></div>
          <strong class="server-role-rank">${r.is_default ? 'Base' : '#'+r.position}</strong>
          ${editable ? `<span class="server-role-order-controls"><button type="button" data-act="server-role-move" data-role="${esc(r.id)}" data-direction="up" aria-label="Mover cargo para cima">↑</button><button type="button" data-act="server-role-move" data-role="${esc(r.id)}" data-direction="down" aria-label="Mover cargo para baixo">↓</button></span><button type="button" class="mbtn sm ghost" data-act="server-role-edit-open" data-role="${r.id}">Editar</button><button type="button" class="blink" data-act="server-role-delete-open" data-role="${r.id}">Excluir</button>` : ''}
        </article>`;
      }).join('') : '<p class="mnote">Nenhum cargo foi carregado. Atualize o servidor ou tente novamente.</p>'}
      </div>
      <p class="server-role-order-status" aria-live="polite">${m.reordering ? 'Salvando nova hierarquia…' : 'As alterações na ordem são salvas automaticamente.'}</p>
    </div>`;
    foot = `<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>${canManage ? '<button type="button" class="mbtn" data-act="server-role-new">Criar cargo</button>' : ''}`;
  } else if (m.type === 'server-role-edit') {
    const srv = curServer();
    title = m.roleId ? 'Editar cargo' : 'Criar cargo';
    label = m.roleId ? 'Salvar cargo' : 'Criar cargo';
    const assigned=Object.values(srv.byId).filter(p=>p.roleIds.includes(m.roleId));
    body = `<div class="server-role-editor" data-scroll-key="server-role-editor">
      ${m.roleId?`<div class="role-summary"><details><summary>Posição ${m.position} · Membros (${assigned.length})</summary>${assigned.map(p=>esc(p.name)).join(', ') || 'Nenhum membro atribuído.'}</details>
      <button type="button" class="mbtn ghost" data-act="role-copy">Duplicar cargo</button></div>`:''}
      <div class="role-palette" aria-label="Paletas de cores">${[['Violeta','#6844CB','#AD87FF'],['Oceano','#146590','#48CABC'],['Rosa','#B6316E','#FFAF91']].map(([name,start,end])=>`<button type="button" data-act="role-palette" data-start="${start}" data-end="${end}"><i style="background:linear-gradient(120deg,${start},${end})"></i>${name}</button>`).join('')}</div>
      ${mField('mf-role-name', 'Nome do cargo', 'name', m.name || '', { ph: 'Ex.: Moderador', max: 32 })}
      <div class="mf"><label for="mf-role-color">Cor principal</label><div class="server-role-color"><input id="mf-role-color" type="color" data-app-bind="m:color" value="${esc(m.color || '#99AAB5')}"><span>${esc((m.color || '#99AAB5').toUpperCase())}</span></div></div>
      <div class="mf"><label for="mf-role-style">Estilo</label><select id="mf-role-style" data-app-bind="m:style"><option value="solid" ${(m.style || 'solid') === 'solid' ? 'selected' : ''}>Sólido</option><option value="gradient" ${m.style === 'gradient' ? 'selected' : ''}>Gradiente</option><option value="outline" ${m.style === 'outline' ? 'selected' : ''}>Contorno</option><option value="soft" ${m.style === 'soft' ? 'selected' : ''}>Suave</option></select></div>
      <div class="mf"><label for="mf-role-icon">Ícone / emoji</label><input id="mf-role-icon" data-app-bind="m:icon" value="${esc(m.icon || '')}" maxlength="12" placeholder="Ex.: ⭐"><small>Até 12 caracteres. O ícone aparece junto ao nome do cargo.</small></div>
      <div class="server-role-gradient-grid">
        <div class="mf"><label for="mf-role-gradient-start">Gradiente · início</label><input id="mf-role-gradient-start" type="color" data-app-bind="m:gradientStart" value="${esc(m.gradientStart || '#D9CDF2')}"></div>
        <div class="mf"><label for="mf-role-gradient-end">Gradiente · fim</label><input id="mf-role-gradient-end" type="color" data-app-bind="m:gradientEnd" value="${esc(m.gradientEnd || '#9D8CCF')}"></div>
      </div>
      ${rolePreviewHTML(m)}
      <div class="mf"><label>Permissões</label><p class="mnote">As permissões são verificadas pelo banco em cada operação. Administrador concede o conjunto completo, inclusive futuras permissões, e só pode ser concedido por quem já é administrador ou proprietário.</p>
        <input class="server-permission-search" type="search" data-app-bind="m:permissionQuery" value="${esc(m.permissionQuery || '')}" placeholder="Buscar permissões">
        <div class="server-role-permissions">${SERVER_ROLE_PERMISSION_OPTIONS.map(([key, label]) => {
          const administratorSelected = (m.permissions || []).includes('administrator');
          const selected = administratorSelected || (m.permissions || []).includes(key);
          const canGrant = serverCan(key, srv) && (!administratorSelected || key === 'administrator');
          const searchable = (key + ' ' + label).toLowerCase();
          return `<button type="button" class="server-role-permission${selected ? ' selected' : ''}" data-act="server-role-permission" data-permission="${key}" data-permission-search="${esc(searchable)}" aria-pressed="${selected}" ${m.permissionQuery && !searchable.includes(String(m.permissionQuery).toLowerCase()) ? 'hidden' : ''} ${!canGrant || m.busy ? 'disabled' : ''}><i></i><span>${label}</span></button>`;
        }).join('')}</div>
        <small class="server-role-permission-note">A permissão de auditoria libera a consulta do histórico do servidor. Ela só pode ser concedida por quem já possui essa permissão ou autoridade administrativa equivalente.</small>
      </div>
      ${m.roleId ? `<div class="mf"><label for="mf-role-position">Prioridade na hierarquia</label><input id="mf-role-position" type="number" min="0" max="999999" data-app-bind="m:position" value="${esc(String(m.position ?? 1))}"><small>O proprietário fica sempre acima. O backend impede mover cargos acima de quem está salvando.</small></div>` : ''}
    </div>`;
  } else if (m.type === 'server-notification-settings') {
    const level = m.level || 'mentions';
    title = 'Notificações do servidor';
    foot = '<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
    body = `<div class="server-quick-settings">
      <p class="mnote">Estas preferências valem apenas para sua conta neste servidor e são sincronizadas com suas configurações.</p>
      <h3>Receber notificações</h3>
      <div class="server-setting-choice">${[['all','Todas as mensagens','Receba um aviso sempre que alguém enviar uma mensagem.'],['mentions','Somente menções','Receba avisos quando alguém mencionar você.'],['none','Nada','Não receba notificações deste servidor.']].map(([value,label,desc]) => `<button type="button" class="server-setting-option${level===value?' active':''}" data-act="server-notif-level" data-level="${value}" aria-pressed="${level===value}"><span><b>${label}</b><small>${desc}</small></span><i>${level===value?'●':'○'}</i></button>`).join('')}</div>
      <h3>Ignorar notificações</h3>
      ${[['suppressEveryone','@everyone e @here'],['suppressRoles','Menções a cargos']].map(([key,label]) => `<button type="button" class="server-setting-toggle" data-act="server-notif-toggle" data-key="${key}" aria-pressed="${!!m[key]}"><span>${label}</span><i class="mtog ${m[key]?'on':''}"><b></b></i></button>`).join('')}
    </div>`;
  } else if (m.type === 'server-privacy-settings') {
    title = 'Privacidade neste servidor';
    foot = '<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
    body = `<div class="server-quick-settings">
      <p class="mnote">Controles pessoais. Eles não alteram as preferências dos outros membros.</p>
      ${[['allow','Permitir mensagens diretas','Membros deste servidor podem iniciar uma conversa direta com você.'],['req','Filtrar como solicitação','Mensagens de membros que você talvez não conheça chegam como solicitações.']].map(([key,label,desc]) => `<button type="button" class="server-setting-toggle" data-act="server-privacy-toggle" data-key="${key}" aria-pressed="${!!m[key]}"><span><b>${label}</b><small>${desc}</small></span><i class="mtog ${m[key]?'on':''}"><b></b></i></button>`).join('')}
      <p class="mnote">A permissão de mensagens diretas também respeita suas configurações globais de privacidade.</p>
    </div>`;
  } else if (m.type === 'server-member-roles') {
    const srv = curServer(), p = srv && srv.byId[m.userId];
    const roles = (srv && srv.roles ? srv.roles : []).filter((r) => !r.is_default).slice().sort((a, b) => Number(b.position) - Number(a.position));
    title = 'Cargos de ' + (p ? p.name : (m.name || 'membro'));
    body = `<div class="server-member-role-list"><p class="mnote">Selecione os cargos atribuídos a esta pessoa. A hierarquia impede alterações em membros de nível igual ou superior ao seu.</p>${roles.map((r) => { const on = (m.roleIds || []).includes(r.id); return `<button type="button" class="server-member-role${on ? ' active' : ''}" data-act="server-member-role-toggle" data-role="${r.id}" aria-pressed="${on}" ${m.busy || !serverCanManageRole(srv, r) ? 'disabled' : ''}><span class="server-role-swatch" style="${esc(serverRoleVisualStyle(r))}">${esc(r.icon || '')}</span><span><b>${esc(r.name)}</b><small>${(r.permissions || []).length ? (r.permissions || []).map(serverRoleLabel).join(' · ') : 'Sem permissões administrativas'}</small></span><i>${on ? '✓' : '+'}</i></button>`; }).join('') || '<p class="mnote">Este servidor ainda não tem cargos personalizados.</p>'}</div>`;
    foot = '<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
  } else if (m.type === 'channel-permissions') {
    const srv = curServer();
    const roles = (srv && srv.roles ? srv.roles : []).filter((r) => !r.is_default).slice().sort((a, b) => Number(b.position) - Number(a.position));
    const members = srv && srv.byId ? Object.values(srv.byId).slice().sort((a, b) => a.name.localeCompare(b.name)) : [];
    const isEveryone = m.targetType === 'everyone';
    const choices = m.targetType === 'role' ? roles : members;
    const targetOptions = m.targetType === 'role'
      ? roles.map((r) => `<option value="${esc(r.id)}" ${m.targetId === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')
      : members.map((p) => `<option value="${esc(p.id)}" ${m.targetId === p.id ? 'selected' : ''}>${esc(p.name)} · @${esc(p.user || p.id.slice(0, 8))}</option>`).join('');
    title = (m.scopeType === 'category' ? 'Categoria' : m.kind==='voice'?'Voz':'Texto')+' · '+m.scopeName;
    label = {save:'Salvar alterações',permissions:'Salvar permissões',duplicate:'Criar cópia',delete:'Excluir definitivamente'}[m.tab];
    body = `<div class="channel-permission-editor" data-scroll-key="channel-permission-editor">
      <p class="mnote"><b>${esc(m.scopeName)}</b> · ${m.scopeType === 'category' ? 'As regras serão herdadas pelos canais da categoria. Canais podem sobrescrever estas regras.' : 'Estas regras substituem as permissões herdadas da categoria.'}</p>
      <div class="mf"><label for="mf-permission-target-type">Aplicar a</label><select id="mf-permission-target-type" data-app-bind="m:targetType">
        <option value="everyone" ${isEveryone ? 'selected' : ''}>@everyone · todos os membros</option>
        <option value="role" ${m.targetType === 'role' ? 'selected' : ''}>Cargo</option>
        <option value="member" ${m.targetType === 'member' ? 'selected' : ''}>Membro específico</option>
      </select></div>
      ${!isEveryone ? `<div class="mf"><label for="mf-permission-target">${m.targetType === 'role' ? 'Cargo' : 'Membro'}</label><select id="mf-permission-target" data-app-bind="m:targetId" ${!choices.length ? 'disabled' : ''}>${targetOptions || '<option value="">Nenhuma opção disponível</option>'}</select></div>` : ''}
      <div class="mf"><label>Permissões</label><p class="mnote">Cada opção alterna entre Herdar, Permitir e Negar. Em conflitos, as regras mais específicas prevalecem.</p>
        <div class="channel-permission-options">${CHANNEL_PERMISSION_OPTIONS.map(([key, text]) => {
          const state = (m.deny || []).includes(key) ? 'deny' : (m.allow || []).includes(key) ? 'allow' : 'inherit';
          const stateLabel = state === 'allow' ? 'Permitir' : state === 'deny' ? 'Negar' : 'Herdar';
          return `<button type="button" class="channel-permission-option ${state}" data-act="channel-permission-cycle" data-permission="${key}" data-state="${state}" aria-label="${text}: ${stateLabel}" aria-pressed="${state !== 'inherit'}" ${m.busy ? 'disabled' : ''}><span>${text}</span><b>${stateLabel}</b></button>`;
        }).join('')}</div>
      </div>
      <p class="channel-permission-note">As permissões são verificadas novamente pelo banco. Ocultar um canal também bloqueia a leitura de mensagens e a entrada na sala de voz.</p>
    </div>`;
    const tabs = [['save','Geral'],['permissions','Permissões'],['duplicate','Duplicar'],['delete','Excluir']];
    const counts=channelRuleCounts(srv);
    const sync = m.originalCategory && srv.rulesLoaded && counts.has(m.scopeId)
      ? '<button type="button" class="mbtn ghost" data-act="ch-sync">Sincronizar com a categoria</button>' : '';
    if(m.scopeType==='channel') body=`<p class="mnote" role="status">${esc(channelRulesLabel(srv,{id:m.scopeId,category_id:m.originalCategory},counts))}</p>`+body;
    body = `<nav class="ch-tabs" aria-label="Configurações">${tabs.map(([id,text])=>
      `<button type="button" data-act="ch-tab" data-tab="${id}" aria-pressed="${m.tab===id}">${text}</button>`).join('')}</nav>
      <section class="ch-panel">${m.tab==='permissions'?body+sync:channelConfigHTML(m,srv)}</section>`;
  } else if (m.type === 'server-role-delete') {
    title = 'Excluir cargo'; label = 'Excluir cargo';
    body = `<p class="mnote">Excluir o cargo <b>${esc(m.name)}</b>? Os membros deixarão de receber suas permissões. Essa ação não pode ser desfeita.</p>`;
  }
  else if (m.type === 'invite') {
    const s = SERVERS.find((x) => x.id === m.serverId) || curServer();
    const destination = m.voiceChannel ? (s?.voice || []).find((x) => x.id === m.voiceChannel) : null;
    const channel = m.voiceChannel ? (destination ? destination.name : 'sala de voz') : (s?.text || [])[0]?.name || 'geral';
    const q = String(m.friendQuery || '').trim().toLowerCase();
    const friends = (A.friends || []).filter((f) => f.dm && (!q || f.name.toLowerCase().includes(q) || String(f.user || '').toLowerCase().includes(q))).slice(0, 12);
    title = `Convidar amigos para ${s ? s.name : 'servidor'}`;
    body = `<div class="invite-main">
      <p class="invite-destination">Os destinatários chegarão em ${m.voiceChannel ? '🔊' : '#'} <b>${esc(channel)}</b></p>
      <label class="invite-search">${ic(D.search,18)}<input type="search" placeholder="Buscar amigos" value="${esc(m.friendQuery || '')}" data-app-bind="m:friendQuery" autocomplete="off"></label>
      ${s && !m.voiceChannel ? '<div class="invite-private-note"><span>ⓘ</span> Este canal é privado, somente membros e cargos selecionados poderão visualizar esse canal.</div>' : ''}
      <div class="invite-friends-list" data-scroll-key="invite-friends-list">${friends.length ? friends.map((f) => `<div class="invite-friend-row">${xAv(f,'sm')}<span class="invite-friend-name"><b>${esc(f.name)}</b><small>${esc(f.user || '')}</small></span><button type="button" class="mbtn sm" data-act="invite-friend" data-id="${esc(f.id)}" ${m.busy ? 'disabled' : ''}>Convidar</button></div>`).join('') : '<p class="mnote">Nenhum amigo encontrado.</p>'}</div>
      <div class="invite-link-footer">
        <p>Ou, envie um convite do servidor a um amigo</p>
        <div class="invite-link-copy"><input id="mf-link" type="text" readonly value="${m.code ? esc(inviteLink(m.code)) : 'Gerando link…'}"><button type="button" class="mbtn" data-act="modal-copy" ${m.busy || !m.code ? 'disabled' : ''}>Copiar</button></div>
        <small>Seu link de convite expira em ${m.expiration === 'never' ? 'nunca' : Number(m.expiration) === 720 ? '30 dias' : Number(m.expiration) === 168 ? '7 dias' : Number(m.expiration) === 24 ? '1 dia' : Number(m.expiration) === 12 ? '12 horas' : Number(m.expiration) === 6 ? '6 horas' : '1 hora'}. <button type="button" class="invite-edit-link" data-act="invite-edit">Editar link de convite.</button></small>
      </div>
    </div>`;
    foot = '';
  } else if (m.type === 'invite-settings') {
    const voiceOptions = curServer() ? curServer().voice : [];
    title = 'Configurações de convite do servidor';
    body = `<div class="invite-settings">
      <div class="mf"><label for="invite-exp">Expira após</label><select id="invite-exp" data-app-bind="m:expiration"><option value="6" ${m.expiration === '6' ? 'selected' : ''}>6 horas</option><option value="12" ${m.expiration === '12' ? 'selected' : ''}>12 horas</option><option value="24" ${m.expiration === '24' ? 'selected' : ''}>1 dia</option><option value="168" ${m.expiration === '168' ? 'selected' : ''}>7 dias</option><option value="720" ${m.expiration === '720' ? 'selected' : ''}>30 dias</option><option value="never" ${m.expiration === 'never' ? 'selected' : ''}>Nunca</option></select></div>
      <div class="mf"><label for="invite-uses">Número máximo de usos</label><select id="invite-uses" data-app-bind="m:maxUses"><option value="1" ${m.maxUses === '1' ? 'selected' : ''}>1 uso</option><option value="20" ${m.maxUses === '20' ? 'selected' : ''}>20 usos</option><option value="50" ${m.maxUses === '50' ? 'selected' : ''}>50 usos</option><option value="100" ${m.maxUses === '100' ? 'selected' : ''}>100 usos</option><option value="unlimited" ${m.maxUses === 'unlimited' ? 'selected' : ''}>Ilimitado</option></select></div>
      <div class="mf"><button type="button" class="mtog${m.temporary ? ' on' : ''}" data-act="invite-temporary" aria-pressed="${!!m.temporary}"><i></i><span>Permitir associação temporária</span></button><small>Os membros temporários são expulsos automaticamente quando se desconectam, a menos que um cargo seja atribuído a eles.</small></div>
      ${m.err ? `<div class="merr">${esc(m.err)}</div>` : ''}
      <div class="invite-settings-actions"><button type="button" class="mbtn ghost" data-act="modal-close">Cancelar</button><button type="button" class="mbtn" data-act="invite-save-settings" ${m.busy ? 'disabled' : ''}>${m.busy ? 'Gerando…' : 'Gerar um novo link'}</button></div>
    </div>`;
    foot = '';
  } else if (m.type === 'edit') {
    title = 'Editar mensagem'; label = 'Salvar';
    body = mField('mf-text', 'Mensagem', 'text', m.text, { max: 2000 });
  } else if (m.type === 'del') {
    title = 'Apagar mensagem'; label = 'Apagar';
    body = '<p class="mnote">Tem certeza? Isso não pode ser desfeito.</p>';
  } else if (m.type === 'profile') {
    const p = findPerson(m.id);
    title = 'Perfil';
    if (!p) body = '<p class="mnote">Não foi possível encontrar este perfil.</p>';
    else {
      const since = p.since ? new Date(p.since).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : '—';
      body = `<div class="pcard"><div class="pban" style="background:${esc(p.accent)}"></div><div class="pcb">
        <span class="pavl" style="background:${p.g}" aria-hidden="true">${esc(p.ini)}</span>
        <h3>${esc(p.name)}${p.on ? '<i class="pon" title="Online"></i>' : ''}</h3>
        <div class="pu">${p.user ? '@' + esc(p.user) : ''}</div>
        ${p.status ? `<div class="pst">${esc(p.status)}</div>` : ''}
        <section class="psection pabout"><h4>Sobre mim</h4><p class="pbio${p.bio ? '' : ' none'}">${p.bio ? profileBioHTML(p.bio) : 'Esta pessoa ainda não escreveu uma bio.'}</p></section>
        ${profileExternalConnectionsHTML(m)}
        <section class="psection"><h4>Insígnias</h4><div class="pempty">As insígnias conquistadas aparecerão aqui.</div></section>
        <dl class="pmeta"><div><dt>Membro desde</dt><dd>${esc(since)}</dd></div></dl>
        ${SPV('dev_mode', false) ? `<button type="button" class="lnk" data-act="copy-id" data-id="${esc(p.id)}">Copiar ID do usuário</button>` : ''}
      </div></div>`;
      const rel = p.me ? 'me' : relOf(p.id), dis = m.busy ? ' disabled' : '';
      foot = rel === 'me' ? '<button type="button" class="mbtn" data-act="edit-profile">Editar perfil</button>'
        : rel === 'friend' ? `<button type="button" class="mbtn ghost" data-act="fr-remove" data-id="${p.id}"${dis}>Remover amigo</button><button type="button" class="mbtn" data-act="dm" data-id="${p.id}"${dis}>Enviar mensagem</button>`
        : rel === 'incoming' ? `<button type="button" class="mbtn ghost" data-act="fr-decline" data-id="${p.id}"${dis}>Recusar</button><button type="button" class="mbtn" data-act="fr-accept" data-id="${p.id}"${dis}>Aceitar pedido</button>`
        : rel === 'blocked' ? `<button type="button" class="mbtn" data-act="fr-unblock" data-id="${p.id}"${dis}>Desbloquear</button>`
        : rel === 'outgoing' ? `<button type="button" class="mbtn ghost" data-act="fr-remove" data-id="${p.id}"${dis}>Cancelar pedido</button><button type="button" class="mbtn" data-act="dm" data-id="${p.id}"${dis}>Enviar mensagem</button>`
        : `<button type="button" class="mbtn ghost" data-act="dm" data-id="${p.id}"${dis}>Enviar mensagem</button><button type="button" class="mbtn" data-act="fr-add" data-user="${esc(p.user)}"${dis}>Adicionar amigo</button>`;
      const sv = A.view === 'server' ? curServer() : null;
      if (sv && !p.me && sv.byId[p.id]) {
        const adminActions = [];
        if(memberActions(sv,p.id).some(([key])=>key==='moderation')) adminActions.push(`<button type="button" class="blink" data-act="moderation" data-id="${esc(p.id)}">Moderar</button>`);
        if (serverCanManageMember(sv, p.id)) adminActions.push(`<button type="button" class="blink" data-act="server-member-roles" data-id="${p.id}"${dis}>Cargos</button>`);
        if (serverCan('kick_members', sv) && (sv.mine || serverMemberRank(sv, p.id) < serverMemberRank(sv, myId()))) adminActions.push(`<button type="button" class="blink" data-act="mod" data-k="kick" data-id="${p.id}"${dis}>Expulsar</button>`);
        if (serverCan('ban_members', sv) && (sv.mine || serverMemberRank(sv, p.id) < serverMemberRank(sv, myId()))) adminActions.push(`<button type="button" class="blink" data-act="mod" data-k="ban" data-id="${p.id}"${dis}>Banir</button>`);
        if (adminActions.length) foot = adminActions.join('') + foot;
      }
      if (rel !== 'me' && rel !== 'blocked') foot = `<button type="button" class="blink" data-act="fr-block" data-id="${p.id}"${dis}>Bloquear</button>` + foot;
    }
  } else if(m.type==='report-message' || m.type==='report-review'){
    const review=m.type==='report-review';
    title=review?'Analisar denúncia #'+m.id:'Denunciar mensagem';
    label=review?'Registrar decisão':'Enviar denúncia';
    body=`<section class="mod-panel"><blockquote>${esc(m.text||'[Anexo]')}</blockquote>
      ${review?`<p>${esc(m.reason)}</p><div class="mf"><label for="decision">Decisão</label><select id="decision" data-app-bind="m:decision">
      <option value="resolved">Resolver</option><option value="dismissed" ${m.decision==='dismissed'?'selected':''}>Arquivar</option></select></div>
      <small>A decisão não aplica penalidades automaticamente.</small>`:'<small>A moderação receberá o texto e o motivo, sem seu nome. Anexos não são copiados.</small>'}
      ${mField('report-note',review?'Justificativa da decisão':'Motivo da denúncia','note',m.note,{area:true,max:500})}</section>`;
  } else if(m.type==='mod-inbox'){
    title='Avisos de moderação';
    body=m.err?'':inboxHTML();
    foot=m.err?'<button class="mbtn" data-act="notice-retry">Tentar novamente</button>':
      '<button class="mbtn ghost" data-act="modal-close">Fechar</button>'+(unreadCount()?'<button class="mbtn" data-act="notice-read">Marcar como lidos</button>':'');
  } else if(m.type==='appeals'){
    title=m.parent?(m.item?'Analisar recurso':'Recursos'):(m.item?'Pedir revisão':'Minhas penalidades');
    body=appealsHTML(m);
    label=m.parent?'Registrar decisão':'Enviar recurso';
    foot=`<button type="button" class="mbtn ghost" data-act="modal-close">${m.parent?'Voltar à central':'Fechar'}</button>`;
  } else if(m.type==='reports'){
    title='Denúncias';
    body=reportsHTML(m);
    foot='<button type="button" class="mbtn ghost" data-act="modal-close">Voltar à central</button>';
  } else if(m.type==='hook-feed'){
    title='Integrações do canal';
    body='<div class="hook-help hook-feed">'+(m.loading?'Carregando…':m.err?'':m.rows.map(e=>
      `<article><b>${esc(e.icon)} ${esc(e.name)} · Integração</b><small>${serverAuditDate(e.at)}</small><p>${esc(e.body)}</p></article>`).join('')||'Nenhuma entrega neste canal.')+'</div>';
    foot='<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button><button type="button" class="mbtn" data-act="hook-feed">Atualizar</button>';
  } else if(m.type==='incidents'){
    title='Infrações do AutoMod';
    body=incidentsHTML(m);
    foot=(m.pages.length>1?'<button class="mbtn ghost" data-act="incident-prev">Anterior</button>':'')+
      (m.rows?.length>20?'<button class="mbtn" data-act="incident-next">Próxima</button>':'')+
      '<button class="mbtn ghost" data-act="modal-close">Voltar à central</button>';
  } else if(m.type==='mod-stats'){
    title='Estatísticas de moderação';
    body=statsHTML(m);
    foot='<button class="mbtn ghost" data-act="modal-close">Voltar à central</button>';
  } else if (m.type === 'moderation-center') {
    title='Central de moderação';
    body=`<div class="mc-toolbar"><input id="center-query" type="search" aria-label="Buscar membro" placeholder="Nome ou usuário" value="${esc(m.memberQuery)}">
      <button type="button" class="mbtn ghost" data-act="center-refresh" ${!m.items&&!m.err?'disabled':''}>Atualizar</button></div>
      <button type="button" class="stats-entry" data-act="incident-open">Infrações do AutoMod <span aria-hidden="true">→</span></button>
      ${canSeeStats(curServer())?'<button type="button" class="stats-entry" data-act="stats-open">Estatísticas de moderação <span aria-hidden="true">→</span></button>':''}
      <div id="mc-content">${centerContent(m)}</div>`;
    foot='<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
    foot='<button type="button" class="mbtn" data-act="reports">Denúncias</button><button type="button" class="mbtn ghost" data-act="appeal-queue">Recursos</button>'+foot;
  } else if(m.type==='progression'){
    title='Punições progressivas'; label='Salvar regras'; body=warningRulesHTML(m);
    foot='<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
  } else if(m.type==='automod'){
    title=m.edit?(m.edit.id?'Editar regra':'Nova regra'):'AutoMod avançado';
    body=automodHTML(m);
    label='Salvar regra';
    foot='<button class="mbtn ghost" data-act="modal-close">Fechar</button>'+(m.rules?.length<10?'<button class="mbtn" data-act="am-new">Nova regra</button>':'');
  } else if (m.type === 'guard') {
    title='Proteção automática'; label='Salvar proteção'; body=guardHTML(m);
    foot='<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
  } else if (m.type === 'moderation') {
    title=m.self?'Meus avisos':'Moderar · '+m.name;
    body=moderationHTML(m);
    label='Confirmar medida';
    foot='<button class="mbtn ghost" type="button" data-act="modal-close">Fechar</button>';
  } else if (m.type === 'mod') {
    title = m.k === 'ban' ? 'Banir do servidor' : 'Expulsar do servidor'; label = m.k === 'ban' ? 'Banir' : 'Expulsar';
    body = `<p class="mnote">${m.k === 'ban' ? 'Banir' : 'Expulsar'} ${esc(m.name)}? ${m.k === 'ban' ? 'A pessoa sai do servidor e não consegue voltar por convite, até você desbanir.' : 'A pessoa sai do servidor, mas pode voltar com um novo convite.'}</p>`;
  } else if (m.type === 'bans') {
    title = 'Pessoas banidas';
    body = m.items == null ? skWrap(skRows(3, 34), 'Carregando') : m.items.length ? `
      <div class="mf"><label for="ban-query">Buscar pessoa banida</label><input type="search" id="ban-query" value="${esc(m.query || '')}"></div>
      <div class="banlist">${m.items.map(b => {
        const name = (b.display_name || 'Pessoa') + (b.username ? ' @' + b.username : '');
        return `<div class="banrow" data-ban-name="${esc(name)}" ${name.toLowerCase().includes((m.query || '').trim().toLowerCase()) ? '' : 'hidden'}>
          <span>${esc(name)}</span>
          ${m.confirmUnban === b.user_id ? `<button type="button" class="mbtn sm ghost" data-act="cancel-unban" ${m.busy ? 'disabled' : ''}>Cancelar</button>` : ''}
          <button type="button" class="mbtn sm ghost" data-act="unban" data-id="${esc(b.user_id)}" ${m.busy ? 'disabled' : ''}>${m.confirmUnban === b.user_id ? 'Confirmar desbanimento' : 'Desbanir'}</button>
        </div>`;
      }).join('')}<p class="mnote ban-empty" role="status">Nenhuma pessoa encontrada.</p></div>` : '<p class="mnote">Ninguém foi banido deste servidor.</p>';
    foot = '<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
  } else if (m.type === 'audit-log') {
    title = 'Registro de auditoria';
    const filters = [['','Todas as atividades'],['server','Servidor'],['channel','Canais'],['category','Categorias'],['role','Cargos'],['member','Membros'],['invite','Convites'],['event','Eventos'],['permissions','Permissões']];
    const rows = Array.isArray(m.items) ? m.items : [];
    body = '<div class="server-audit-log">' +
      auditAdvancedHTML(m,curServer()) +
      '<div class="server-audit-controls">' +
        '<label><span>Tipo de atividade</span><select data-audit-filter ' + (m.loading ? 'disabled' : '') + '>' +
          filters.map(([value, text]) => '<option value="' + esc(value) + '" ' + (m.auditAction === value ? 'selected' : '') + '>' + esc(text) + '</option>').join('') +
        '</select></label>' +
        '<label class="server-audit-search"><span>Pesquisar</span><input type="search" class="server-audit-search-input" data-app-bind="m:auditSearch" value="' + esc(m.auditSearch || '') + '" maxlength="80" placeholder="Pessoa, canal, cargo ou ação" ' + (m.loading ? 'disabled' : '') + '></label>' +
        '<button type="button" class="mbtn" data-act="audit-apply" ' + (m.loading ? 'disabled' : '') + '>Filtrar</button>' +
      '</div>' +
      '<div class="server-audit-feed" data-scroll-key="server-audit-feed" aria-live="polite">' +
        (m.items == null && m.loading ? skWrap(skRows(5, 48), 'Carregando registros') : rows.length ? rows.map((r) => {
          const actor = r.actor_display_name || r.actor_username || 'Sistema';
          const target = r.target_display_name || r.target_label || (r.target_id ? 'Registro do servidor' : 'Servidor');
          const detail = serverAuditDetail(r);
          const icon = r.action.startsWith('member.') ? ic(D.users,16) : r.action.startsWith('role.') ? ic(D.shield,16) : r.action.startsWith('event.') ? ic(D.calendar,16) : r.action.startsWith('invite.') ? ic(D.userPlus,16) : (r.action.startsWith('channel.') || r.action.startsWith('category.')) ? ic(D.hash,16) : ic(D.gear,16);
          return '<article class="server-audit-entry"><span class="server-audit-mark" aria-hidden="true">' + icon + '</span>' +
            '<div class="server-audit-entry-main"><div class="server-audit-entry-heading"><b>' + esc(serverAuditActionLabel(r.action)) + '</b><time datetime="' + esc(r.created_at) + '">' + esc(serverAuditDate(r.created_at)) + '</time></div>' +
            '<p><strong>' + esc(actor) + (r.actor_username?' @'+esc(r.actor_username):'') + '</strong> <span>·</span> ' + esc(target) + '</p>' +
            (detail ? '<small>' + esc(detail) + '</small>' : '') + auditComparison(r,curServer()) + '</div></article>';
        }).join('') : '<p class="server-audit-empty">Nenhuma atividade encontrada para este filtro.</p>') +
        (m.loading && rows.length ? '<p class="server-audit-loading">Carregando mais registros…</p>' : '') +
      '</div>' +
      (m.hasMore ? '<button type="button" class="mbtn ghost server-audit-more" data-act="audit-more" ' + (m.loading ? 'disabled' : '') + '>' + (m.loading ? 'Carregando…' : 'Carregar registros anteriores') + '</button>' : '') +
    '</div>';
    foot = '<button type="button" class="mbtn ghost" data-act="audit-clear" '+(m.loading?'disabled':'')+'>Limpar filtros</button><button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';

  } else if (m.type === 'verification') {
    const v=curServer()?.verification;
    title='Verificação de participação';
    body=v?.pending ? `<p class="mnote">Você pode ler os canais disponíveis. Para enviar mensagens e entrar em chamadas, conclua os requisitos abaixo.</p>
      <ul class="verification-levels">
        ${v.email?'<li>Confirme o e-mail da conta.</li>':''}
        ${v.account?'<li>Aguarde a conta completar 5 minutos.</li>':''}
        ${v.membership?'<li>Aguarde 10 minutos desde a entrada no servidor.</li>':''}
      </ul>` : '<p class="mnote">Requisitos atendidos. Confira para continuar.</p>';
    foot='<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button><button type="button" class="mbtn" data-mf data-act="verification-check">Verificar agora</button>';
  } else if (m.type === 'rules') {
    const srv=curServer(), policy=srv?.id===m.serverId && srv.policy;
    title='Regras do servidor';
    const current=policy && policy.version===m.version;
    body=current ? `<section class="welcome-card"><h3>${esc(srv.name)}</h3><p class="rule-text" tabindex="0">${esc(policy.text)}</p></section>
      ${policy.pending?'<p class="mnote">Aceite para enviar mensagens e entrar em chamadas.</p>':''}` : '<p class="mnote">Esta versão não está mais disponível.</p>';
    foot='<button type="button" data-mf class="mbtn ghost" data-act="modal-close">Fechar</button>' +
      (current && policy.pending ? `<button type="button" class="mbtn" data-act="rules-accept" ${m.busy?'disabled':''}>Li e aceito</button>` : '');
  } else if (m.type === 'welcome') {
    const srv=curServer();
    title='Boas-vindas';
    body=srv?.id===m.serverId && srv.guide ? welcomeBody(srv) : '<p class="mnote">Guia indisponível.</p>';
    foot='<button type="button" data-mf class="mbtn" data-act="modal-close">Continuar</button>';
  } else if (m.type === 'events') {
    const srv = curServer();
    if (m.view === 'new') {
      title = m.editEvent ? 'Editar evento' : 'Criar evento'; label = m.editEvent ? 'Salvar alterações' : 'Criar evento';
      body = mField('ev-t', 'Nome do evento', 'evTitle', m.evTitle, { ph: 'Ex.: Noite de jogos', max: 80 }) + eventRoomField(m,srv) + `<div class="mf"><label for="ev-d">Data e hora (horário local)</label><input id="ev-d" data-mf type="datetime-local" data-app-bind="m:evWhen" value="${esc(m.evWhen)}"></div>` + mField('ev-x', 'Descrição (opcional)', 'evDesc', m.evDesc, { area: true, max: 500 });
    } else {
      title = 'Eventos do servidor';
      const fmt = (d) => new Date(d).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      body = m.items == null ? skWrap(skRows(3, 44), 'Carregando') : m.items.length ? `<div class="evlist">${m.items.map((e) => `<div class="evrow"><div class="evtx"><b>${esc(e.title)}</b><small>${esc(fmt(e.starts_at))}${e.place ? ' · ' + esc(e.place) : ''}</small>${e.description ? `<p>${esc(e.description)}</p>` : ''}<small>${e.n} ${e.n === 1 ? 'pessoa interessada' : 'pessoas interessadas'}</small>${eventAttendance(e, srv)}</div><div class="evb">
        ${e.roomId ? `<button type="button" class="mbtn" data-act="event-room" data-id="${e.id}">Abrir sala de voz</button>` : ''}
        ${e.going || Date.parse(e.starts_at) > Date.now() ? `<button type="button" class="mbtn${e.going ? ' ghost' : ''}" data-act="event-attend" data-id="${e.id}" aria-pressed="${e.going}">${e.going ? 'Cancelar presença' : 'Confirmar presença'}</button>` : ''}
        <button type="button" class="mbtn${e.mine ? ' ghost' : ''}" data-act="event-int" data-id="${e.id}" aria-pressed="${e.mine}">${e.mine ? 'Tenho interesse ✓' : 'Tenho interesse'}</button><button type="button" class="mbtn ghost" data-act="event-calendar" data-id="${e.id}">Salvar no calendário</button>${srv && serverCan('manage_events', srv) ? `${Date.parse(e.starts_at) > Date.now() ? `<button type="button" class="mbtn ghost" data-act="event-edit" data-id="${e.id}">Editar</button>` : ''}<button type="button" class="mbtn ghost" data-act="event-del" data-id="${e.id}">Excluir</button>` : ''}</div></div>`).join('')}</div>` : '<p class="mnote">Nenhum evento marcado por enquanto.</p>';
      body = eventNoticeHTML(m) + body;
      foot = `<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>${srv && serverCan('manage_events', srv) ? '<button type="button" class="mbtn" data-act="event-new">Criar evento</button>' : ''}`;
    }
  } else if (m.type === 'thread') {
    title = 'Tópico'; label = 'Responder';
    const srv = curServer(), pp = m.parent.from === myId() ? null : srv ? srv.byId[m.parent.from] : dmPeer(m.key);
    body = `<div class="thp"><b>${esc(m.parent.from === myId() ? 'Você' : pp ? pp.name : 'Ex-membro')}</b><div>${msgBody(m.parent)}</div></div><div id="thlist" class="thlist" aria-live="polite">${threadListHTML(m)}</div>` + mField('th-r', 'Sua resposta', 'reply', m.reply, { ph: 'Responder neste tópico', max: 2000 });
  } else if (m.type === 'vinvite') {
    title = 'Adicionar pessoas'; foot = '<button type="button" class="mbtn ghost" data-act="modal-close">Fechar</button>';
    const inviteServer = curServer();
    body = '<p class="mnote">Avise o grupo que você está na chamada de voz ou convide quem ainda não está no servidor.</p><div class="vinvb"><button type="button" class="mbtn" data-act="v-notify">Avisar no canal de texto</button>' + (inviteServer && serverCan('manage_invites', inviteServer) ? '<button type="button" class="mbtn ghost" data-act="nav" data-k="invite">Criar convite do servidor</button>' : '') + '</div>';
  } else if (m.type === 'block') {
    title = 'Bloquear pessoa'; label = 'Bloquear';
    body = `<p class="mnote">Bloquear ${esc(m.name)}? Vocês deixam de ser amigos e você não verá as mensagens dela nos servidores. Você pode desbloquear depois, no perfil dela.</p>`;
  }
  const showSubmit = !(m.type==='verification'||m.type==='rules'||m.type==='welcome'||m.type==='hook-feed'||m.type==='incidents'||(m.type==='automod'&&!m.edit)||m.type==='mod-stats'||m.type==='mod-inbox'||(m.type==='appeals'&&!m.item) || (m.type==='progression'&&!m.ready) || m.type==='reports' || m.type==='moderation-center' || (m.type==='guard' && !m.rules) || (m.type==='moderation' && (m.self || !m.history)) || (m.type === 'events' && m.view !== 'new') || m.type === 'invite' || m.type === 'invite-settings' || m.type === 'profile' || m.type === 'bans' || m.type === 'vinvite' || m.type === 'server-notification-settings' || m.type === 'server-privacy-settings' || m.type === 'server-roles' || m.type === 'server-member-roles' || m.type === 'audit-log' || (m.type === 'srv' && m.mode === 'explore'));
  const settingsFooter = m.type === 'server-settings' && m.section !== 'danger'
    ? `<button type="button" class="mbtn ghost" data-act="server-settings-reset"${m.busy ? ' disabled' : ''}>Redefinir</button><span class="server-settings-footer-spacer"></span><button type="button" class="mbtn ghost" data-act="modal-close">Cancelar</button><button type="button" class="mbtn" data-act="modal-submit"${m.busy ? ' disabled' : ''}>${m.busy ? 'Salvando…' : 'Salvar alterações'}</button>`
    : null;
  const roleEditorFooter = m.type === 'server-role-edit'
    ? `<button type="button" class="mbtn ghost" data-act="server-role-reset"${m.busy ? ' disabled' : ''}>Redefinir</button><span class="server-settings-footer-spacer"></span><button type="button" class="mbtn ghost" data-act="modal-close">Cancelar</button><button type="button" class="mbtn" data-act="modal-submit"${m.busy ? ' disabled' : ''}>${m.busy ? 'Salvando…' : 'Salvar cargo'}</button>`
    : null;
  if (m.type === 'server-settings') {
    const server = curServer();
    const badge = server && server.iconPath
      ? '<img src="' + esc(serverAssetUrl(server.iconPath)) + '" alt="">'
      : '<span>' + esc((server && server.name || 'S').slice(0, 1).toUpperCase()) + '</span>';
    const actions = ['directory','guide','bots','hooks','emotes','ownership','members','permissions','invites'].includes(m.section) && !serverProfileHasChanges(m)
      ? '<span class="server-settings-footer-spacer"></span><button type="button" class="mbtn" data-act="modal-close">Concluir</button>'
      : settingsFooter || (showSubmit
      ? `<button type="button" class="mbtn ghost" data-act="modal-close">Cancelar</button><button type="button" class="mbtn${m.section === 'danger' ? ' danger' : ''}" data-act="modal-submit"${m.busy ? ' disabled' : ''}>${m.busy ? 'Aguarde…' : label}</button>`
      : foot);
    return `<main class="server-settings-page" role="dialog" aria-modal="true" aria-label="Configurações do servidor">
      <header class="server-settings-page-head">
        <button type="button" class="server-settings-back" data-act="modal-close"><span aria-hidden="true">←</span> Voltar ao servidor</button>
        <div class="server-settings-page-brand"><span class="server-settings-page-icon">${badge}</span><div><h1>Configurações do servidor</h1><p>${esc(server ? server.name : '')}</p></div></div>
        <span class="server-settings-page-mark">${ic(D.users,16,'currentColor')}${server.users} ${server.users === 1 ? 'membro' : 'membros'}</span>
      </header>
      <section class="server-settings-page-main"${m.waitingForImages?' inert':''}>${body}${m.err ? `<div class="merr" role="alert">${esc(m.err)}</div>` : ''}</section>
      <footer class="server-settings-page-foot"${actions===settingsFooter ? ' data-profile-actions'+(serverProfileHasChanges(m)?'':' hidden') : ''}><span class="server-draft-status" role="status"${serverHasChanges(m) ? '' : ' hidden'}>${profileStatus(m)}</span>${actions}</footer>
    </main>`;
  }
  return `<div class="mback" data-act="modal-bg"><div class="modal${m.type === 'profile' ? ' profile-modal' : ''}${m.type === 'invite' ? ' invite-main-modal' : m.type === 'invite-settings' ? ' invite-settings-modal' : m.type === 'server-settings' ? ' server-settings-modal' : ['server-notification-settings','server-privacy-settings'].includes(m.type) ? ' server-quick-settings-modal' : ['server-roles','server-role-edit','server-member-roles','server-role-delete'].includes(m.type) ? ' server-roles-modal' : m.type === 'audit-log' ? ' server-audit-modal' : m.type === 'channel-permissions' ? ' channel-permissions-modal' : m.type==='incidents' ? ' moderation-modal reports-modal incident-modal' : m.type==='mod-stats' ? ' moderation-modal stats-modal' : m.type==='mod-inbox' ? ' moderation-modal reports-modal inbox-modal' : m.type==='appeals' ? ' moderation-modal appeals-modal '+(m.item?'report-form':'reports-modal') : m.type === 'reports' ? ' moderation-modal reports-modal' : ['report-message','report-review'].includes(m.type) ? ' moderation-modal report-form' : m.type === 'moderation-center' ? ' moderation-modal mc-modal' : m.type === 'progression' ? ' moderation-modal progression-modal' : m.type==='automod' ? ' moderation-modal am-modal' : m.type === 'guard' ? ' moderation-modal guard-modal' : m.type === 'moderation' ? ' moderation-modal' : m.type === 'bans' ? ' bans-modal' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header class="mhead">${adminHeadingIcon(m.type)}<h2>${esc(title)}</h2><button type="button" class="hov sq" data-act="modal-close" aria-label="Fechar">${ic(D.close, 16, '#55555F', 1.8)}</button></header>
    <div class="mbody" data-scroll-key="modal-${m.type}-body">${body}${m.err ? `<div class="merr" role="alert">${esc(m.err)}</div>` : ''}</div>
    <footer class="mfoot">${settingsFooter || roleEditorFooter || (showSubmit ? `<button type="button" class="mbtn ghost" data-act="modal-close">Cancelar</button><button type="button" class="mbtn${m.type === 'del' || m.type === 'block' || m.type === 'mod' || (m.type === 'server-settings' && m.section === 'danger') || m.type === 'server-role-delete' || (m.type === 'channel-permissions' && m.tab === 'delete') ? ' danger' : ''}" data-act="modal-submit"${m.busy ? ' disabled' : ''}>${m.busy ? 'Aguarde…' : label}</button>` : foot)}</footer>
  </div></div>`;
}
async function loadServerAuditLog(m, reset) {
  const s = curServer();
  if (!s || s.id!==m.serverId || !serverCan('view_audit_log', s)) {
    if (A.modal === m) { m.items=[]; m.hasMore=false; m.loading = false; m.err = 'Você não tem permissão para consultar estes registros.'; render(); }
    return;
  }
  if(reset){
    if(m.auditFrom && m.auditUntil && m.auditFrom>m.auditUntil){
      m.err='A data inicial deve ser anterior ou igual à data final.';
      render(); return;
    }
    m.applied={p_action:m.auditAction||null,p_query:String(m.auditSearch||'').trim()||null,
      p_actor:m.auditActor||null,p_from:auditBoundary(m.auditFrom),p_until:auditBoundary(m.auditUntil,true)};
  }
  const cursor = reset ? null : m.cursor;
  m.loading = true; m.err = '';
  if (reset) { m.items = null; m.cursor = null; m.hasMore = false; }
  render();
  try {
    const page = await rpc('list_server_audit_log', {
      p_server: s.id, ...m.applied,
      p_before: cursor ? cursor.created_at : null, p_before_id: cursor ? cursor.id : null, p_limit: 51
    });
    if (A.modal !== m) return;
    if(curServer()?.id!==m.serverId || !serverCan('view_audit_log',curServer())){
      m.items=[]; m.hasMore=false; m.loading=false; m.err='Acesso indisponível.'; render(); return;
    }
    const rows = Array.isArray(page) ? page : [];
    const visible = rows.slice(0, 50);
    m.items = reset ? visible : (m.items || []).concat(visible);
    m.hasMore = rows.length > 50;
    m.cursor = visible.length ? visible[visible.length - 1] : cursor;
    m.loading = false;
  } catch (error) {
    if (A.modal !== m) return;
    m.loading = false; m.err = errText(error);
    if (m.items == null) m.items = [];
  }
  render();
}
function eventRoomField(m,s) {
  const rooms=s?.voice||[];
  return `<div class="mf"><label for="ev-room">Sala de voz</label>
    <select id="ev-room" data-mf>
      <option value="">Sem vínculo com sala</option>
      ${m.evRoom==='missing'?'<option value="missing" selected disabled>Sala indisponível</option>':''}
      ${rooms.map(c=>`<option value="${esc(c.id)}" ${m.evRoom===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}
    </select></div>` + (m.evRoom ? '<p class="mnote">Só quem tem acesso à sala poderá abri-la pelo evento.</p>' :
      mField('ev-p','Local (opcional)','evPlace',m.evPlace,{ph:'Ex.: Auditório',max:80}));
}
function downloadEvent(e) {
  const stamp = date => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const field = value => String(value || '').replace(/([\\;,])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');
  const encoder = new TextEncoder();
  function fold(line) {
    let result = '', bytes = 0;
    for (const ch of line) {
      const size = encoder.encode(ch).length;
      if (bytes + size > 75) { result += '\r\n '; bytes = 1; }
      result += ch;
      bytes += size;
    }
    return result;
  }
  const calendar = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Shiqi//Eventos//PT-BR',
    'BEGIN:VEVENT', 'UID:' + e.id + '@shiqi.com.br', 'DTSTAMP:' + stamp(new Date()),
    'DTSTART:' + stamp(new Date(e.starts_at)), 'SUMMARY:' + field(e.title),
    'LOCATION:' + field(e.place), 'DESCRIPTION:' + field(e.description),
    'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([calendar], { type: 'text/calendar;charset=utf-8' }));
  link.download = 'shiqi-evento.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
function eventAttendance(e, srv) {
  const count = e.guests.length;
  const label = count === 1 ? '1 presença confirmada' : count + ' presenças confirmadas';
  if (!count) return `<small>${label}</small>`;
  return `<details class="ev-guests"><summary>${label}</summary>
    <ul tabindex="0" aria-label="Participantes confirmados">${e.guests.map(id => {
      const p = srv?.byId[id] || findPerson(id);
      return `<li><span aria-hidden="true" style="background:${p?.g || G.slate}">${esc(p?.ini ?? '?')}</span>
        ${esc(p?.name || 'Membro')}${id === myId() ? ' (você)' : ''}</li>`;
    }).join('')}</ul></details>`;
}
async function loadEvents(m) {
  const s = curServer(); if (!s) return;
  try {
    const [rooms, notices, evs] = await Promise.all([
      rpc('event_rooms',{p_server:s.id}),
      rpc('event_notices', {p_server:s.id}).catch(() => null),
      sb('/rest/v1/server_events?select=id,title,description,place,starts_at,revision&server_id=eq.' + s.id + '&starts_at=gte.' + encodeURIComponent(new Date(Date.now() - 3600000).toISOString()) + '&order=starts_at.asc&limit=25')
    ]);
    const ids = evs.map(e => e.id);
    const [ints, attendance] = ids.length ? await Promise.all([
      sb('/rest/v1/event_interest?select=event_id,user_id&event_id=in.(' + ids.join(',') + ')'),
      rpc('event_attendees', {p_events: ids, p_self: false})
    ]) : [[], {}];
    if (A.modal !== m) return;
    if (notices) {
      m.notices = notices;
      A.seenEvents ||= new Set();
      notices.forEach(n => A.seenEvents.add(n.id));
    } else m.err = 'Não foi possível carregar os avisos.';
    m.items = evs.map(e => {
      const interested = ints.filter(i => i.event_id === e.id), guests = attendance[e.id] || [];
      const linked=Object.hasOwn(rooms,e.id);
      const room=linked && s.voice.find(c=>c.id===rooms[e.id]);
      return {...e, linked, roomId:room?.id, place:linked?(room?'Sala de voz · '+room.name:'Sala indisponível'):e.place, n: interested.length, mine: interested.some(i => i.user_id === myId()), guests, going: guests.includes(myId())};
    });
  } catch (e) { if (A.modal !== m) return; m.items = []; m.err = errText(e); }
  render();
}
const serverImageTypes = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/gif':'gif' };
function serverImageError(file) {
  if (!Object.hasOwn(serverImageTypes,file.type) || !file.size || file.size > 8 * 1024 * 1024)
    return 'Use uma imagem JPG, PNG, WebP ou GIF de até 8 MB.';
  return '';
}
function serverImagePath(id,kind,file,token) {
  return id + '/' + myId() + '/' + token + '-' + kind + '.' + serverImageTypes[file.type];
}
function uploadError(e) {
  if (e.status===401) return 'Sessão expirada. Entre novamente.';
  if (e.status===403 || e.denied) return 'Envio não autorizado. Confira a permissão de gerenciar o servidor e a verificação em duas etapas.';
  if (e.status===413) return 'A imagem ultrapassa o limite de 8 MB.';
  return 'Não foi possível enviar a imagem. Selecione o arquivo novamente para tentar de novo.';
}
function selectCreationIcon(m,file) {
  if (m?.type!=='srvnew' || m.busy) return;
  m.err=file ? serverImageError(file) : '';
  if (!m.err) {
    if (m.iconUrl) URL.revokeObjectURL(m.iconUrl);
    m.iconFile=file;
    m.iconUrl=file ? URL.createObjectURL(file) : '';
  }
  render();
}
function uploadServerAsset(input) {
  const m=A.modal, kind=input.dataset.serverAsset, file=input.files?.[0];
  if (!file || m?.type!=='server-settings' || m.busy || !['icon','banner'].includes(kind)) return;
  const error=serverImageError(file);
  if (error) { m.err=error; render(); return; }
  m.assetJobs ||= {};
  const job=sendServerAsset(input);
  m.assetJobs[kind]=job;
  job.finally(()=>{ if (m.assetJobs[kind]===job) delete m.assetJobs[kind]; });
}
async function sendServerAsset(input) {
  const m = A.modal, kind = input.dataset.serverAsset, file = input.files && input.files[0], s = curServer();
  if (!m || m.busy || m.type !== 'server-settings' || !file || !s || m.serverId!==s.id) return;
  const key = kind === 'icon' ? 'iconPath' : kind === 'banner' ? 'bannerPath' : '';
  const previewKey = kind === 'icon' ? 'iconPreviewUrl' : kind === 'banner' ? 'bannerPreviewUrl' : '';
  if (!key) return;
  input.value='';
  $root.querySelector('.server-settings-page-main > .merr')?.remove();
  if (m[previewKey] && m[previewKey].startsWith('blob:')) URL.revokeObjectURL(m[previewKey]);
  m[previewKey] = URL.createObjectURL(file);
  m.assetErrors = Object.assign({}, m.assetErrors, { [kind]: true });
  m.err = '';
  updateServerSettingsPreview(m);
  const thumb = input.closest('.mf') && input.closest('.mf').querySelector('.server-asset-thumb');
  if (thumb) thumb.innerHTML = '<img src="' + esc(m[previewKey]) + '" alt="Prévia local">';
  const token = crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const objectPath = serverImagePath(s.id,kind,file,token);
  m.assetUploadTokens = Object.assign({}, m.assetUploadTokens, { [kind]: token });
  try {
    await storageCall('POST', objectPath, file, file.type, 'server-assets');
    if (A.modal !== m || !m.assetUploadTokens || m.assetUploadTokens[kind] !== token) {
      storageCall('DELETE', objectPath, undefined, undefined, 'server-assets').catch(() => {});
      return;
    }
    m.draft[key] = objectPath;
    m.uploadedPaths = Array.from(new Set([...(m.uploadedPaths || []), objectPath]));
    m.assetErrors[kind] = false;
    if (!Object.values(m.assetErrors).includes('failed')) m.err = '';
    updateServerSettingsPreview(m);
    if (!m.busy) toast(kind === 'icon' ? 'Ícone enviado. Salve para aplicar.' : 'Banner enviado. Salve para aplicar.');
  } catch (error) {
    if (A.modal !== m || !m.assetUploadTokens || m.assetUploadTokens[kind] !== token) return;
    m.err = uploadError(error);
    m.assetErrors[kind]='failed';
    render();
  }
}
function focusModal() {
  // render() is synchronous. A deferred focus can steal the next keystroke.
  $root.querySelector('.modal:not([inert] *) [data-mf]')?.focus();
}
async function storageCall(method, path, body, type, bucket) {
  const t = await freshToken(); if (!t) throw { message: 'not_authenticated', status: 401 };
  const h = { apikey: C.SUPABASE_KEY, authorization: 'Bearer ' + t };
  if (type) h['content-type'] = type;
  const controller = new AbortController();
  const timeout = ['server-assets','attachments'].includes(bucket) ? setTimeout(()=>controller.abort(),90000) : null;
  let r;
  try { r = await fetch(C.SUPABASE_URL + '/storage/v1/object/' + (bucket || 'avatars') + '/' + path, { method, headers: h, body, signal:controller.signal }); }
  catch (e) { throw { message: 'network', status: 0 }; }
  finally { clearTimeout(timeout); }
  if (!r.ok) {
    const detail=await r.json().catch(()=>null);
    throw {message:'upload_failed',status:Number(detail?.statusCode)||r.status,denied:/row.level security|unauthorized|permission denied/i.test(detail?.message||'')};
  }
}
async function persistServerRoleOrder(nextOrder) {
  const m = A.modal, s = curServer();
  if (!m || m.type !== 'server-roles' || m.reordering || !s || !serverCan('manage_roles', s)) return;
  const valid = (s.roles || []).filter((r) => serverCanManageRole(s, r)).map((r) => r.id);
  const order = Array.isArray(nextOrder) ? nextOrder.filter((id) => valid.includes(id)) : [];
  valid.forEach((id) => { if (!order.includes(id)) order.push(id); });
  if (order.length !== valid.length) return;
  m.roleOrder = order.slice();
  m.reordering = true;
  m.err = '';
  render();
  try {
    await rpc('reorder_server_roles', { p_server: s.id, p_role_ids: order });
    await loadWorld(() => {});
    if (A.modal === m) {
      m.reordering = false;
      m.roleOrder = null;
      render();
      toast('Hierarquia dos cargos atualizada');
    }
  } catch (error) {
    if (A.modal === m) {
      m.reordering = false;
      m.roleOrder = null;
      m.err = errText(error);
      await loadWorld(() => {});
      render();
      toast('Não foi possível reordenar os cargos: ' + errText(error));
    }
  }
}
function cleanupServerSettingsUploads(modal, keepPaths) {
  if (!modal || modal.type !== 'server-settings') return;
  const keep = new Set(keepPaths || []);
  [modal.iconPreviewUrl, modal.bannerPreviewUrl].forEach((url) => {
    if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
  });
  (modal.uploadedPaths || []).forEach((path) => {
    if (!keep.has(path)) storageCall('DELETE', path, undefined, undefined, 'server-assets').catch(() => {});
  });
  modal.uploadedPaths = [];
  modal.assetUploadTokens = {};
  modal.assetJobs = {};
  modal.iconPreviewUrl = '';
  modal.bannerPreviewUrl = '';
}
function captureAppReturnState() {
  const scroll = {};
  ['msgs', 'sscroll', 'mlist', 'flist', 'lj'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) scroll[id] = { top: el.scrollTop, left: el.scrollLeft };
  });
  $root.querySelectorAll('[data-scroll-key]').forEach((el) => {
    const key = el.getAttribute('data-scroll-key');
    if (key) scroll['key:' + key] = { top: el.scrollTop, left: el.scrollLeft };
  });
  const active = document.activeElement;
  return { scroll, focusId: active && active.id && $root.contains(active) ? active.id : null };
}
function closeModal(discard = false) {
  const modal = A.modal;
  if (modal?.type==='srvnew') {
    if (modal.busy) return;
    if (modal.iconUrl) URL.revokeObjectURL(modal.iconUrl);
    if (modal.createdId) { afterJoin(modal.createdId,'Servidor criado. Você pode alterar o ícone em Aparência.'); return; }
  }
  if ((A.settingsParent || ['channel-permissions','moderation'].includes(modal?.type)) && modal?.busy) return;
  if(modal?.type==='automod' && modal.edit){
    modal.edit=null; modal.err=''; render();
    $root.querySelector('.am-modal [data-act="am-new"]')?.focus(); return;
  }
  if(modal?.busy && modal.type.startsWith('report')) return;
  if(modal?.type==='appeals'){
    if(modal.busy) return;
    if(modal.item){
      modal.item=null; modal.err=''; render();
      const list=$root.querySelector('.appeals-modal .report-list');
      if(list) list.scrollTop=modal.scroll;
      $root.querySelectorAll('[data-act="appeal-open"]')[modal.index]?.focus();
      return;
    }
    if(modal.parent){ loadCenter(modal.parent); return; }
  }
  if(modal?.type==='incidents'){
    A.modal=modal.parent; render();
    $root.querySelector('[data-act="incident-open"]')?.focus(); return;
  }
  if(modal?.type==='mod-stats'){
    A.modal=modal.parent; render();
    $root.querySelector('[data-act="stats-open"]')?.focus(); return;
  }
  if(modal?.type==='reports'){ loadCenter(modal.parent); return; }
  if(modal?.type==='report-review' || modal?.center?.type==='reports'){
    const queue=modal.parent||modal.center;
    A.modal=queue; render();
    const list=$root.querySelector('.report-list');
    if(list) list.scrollTop=queue.scroll||0;
    return;
  }
  if(modal?.center && modal.serverId===curServer()?.id && serverCan('moderate_members',curServer())){
    loadCenter(modal.center,modal.id); return;
  }
  const wasExplore = modal && modal.type === 'srv' && modal.mode === 'explore';
  if (modal && modal.type === 'server-settings') {
    if (modal.busy) return;
    if (!discard && serverHasChanges(modal)) return confirmServerExit(modal);
    const saved = modal.persisted || modal.original || {};
    cleanupServerSettingsUploads(modal, [saved.iconPath, saved.bannerPath]);
    pendingAppReturn = modal.returnState || null;
  }
  A.modal = null;
  if (wasExplore && location.pathname === '/explorar') setAppPath('friends');
  render();
}

async function openInvite(channelId) {
  const s = curServer(); if (!s) return;
  if (!serverCan('manage_invites', s)) {
    toast('Você não tem permissão para criar convites neste servidor.');
    return;
  }
  const voiceChannel = channelId || (A.voice && s.voice.some((v) => v.id === A.voice) ? A.voice : null);
  A.modal = { type: 'invite', mode: 'main', serverId: s.id, voiceChannel, expiration: '1', maxUses: 'unlimited', temporary: false, code: '', err: '', busy: false, friendQuery: '', createdAt: Date.now(), expiresAt: Date.now() + 3600000 };
  render(); generateInvite();
}
async function generateInvite() {
  const m = A.modal; if (!m || !['invite', 'invite-settings'].includes(m.type) || m.busy) return;
  const server = SERVERS.find((item) => item.id === m.serverId);
  if (!server || !serverCan('manage_invites', server)) {
    m.err = 'Você não tem permissão para criar convites neste servidor.';
    render();
    return;
  }
  m.busy = true; m.err = ''; render();
  try {
    const code = await rpc('create_invite', {
      p_server: m.serverId,
      p_voice_channel: m.voiceChannel || null,
      p_expiration_hours: m.expiration === 'never' ? null : Number(m.expiration),
      p_max_uses: m.maxUses === 'unlimited' ? null : Number(m.maxUses),
      p_temporary: !!m.temporary
    });
    if (A.modal === m) { m.code = code; m.busy = false; render(); }
  } catch (e) { if (A.modal === m) { m.busy = false; m.err = errText(e); render(); } }
}
function modalErr(msg) { A.modal.err = msg; render(); focusModal(); }
async function modalSubmit() {
  const m = A.modal; if (!m || m.busy) return;
  m.err = '';
  const run = async (fn) => {
    m.busy = true; render();
    try { await fn(); }
    catch (e) { if (A?.modal === m) { m.busy = false; m.err = errText(e); render(); } }
  };
  if (m.type === 'srv' && m.mode === 'explore') return;
  if (m.type === 'srvnew') {
    if (m.step !== 'name') return;
    const name = m.name.trim();
    if (name.length < 2) return modalErr('O nome precisa ter de 2 a 40 caracteres.');
    return run(async () => {
      if (!m.createdId) {
        m.createdId=await rpc('create_server',{p_name:name});
        m.createdMessage='Servidor criado';
        if (m.pub) {
          try { await rpc('set_server_public',{p_server:m.createdId,p_public:true}); }
          catch { m.createdMessage='Servidor criado, mas não foi possível torná-lo público.'; }
        }
      }
      const id=m.createdId;
      if (m.iconFile) {
        try {
          if (!m.iconUploaded) {
            const path=serverImagePath(id,'icon',m.iconFile,crypto.randomUUID());
            await storageCall('POST',path,m.iconFile,m.iconFile.type,'server-assets');
            m.iconUploaded=path;
          }
          await rpc('set_initial_server_icon',{p_server:id,p_path:m.iconUploaded});
        } catch(e) {
          await loadWorld(()=>{});
          if (A?.modal===m) {
            m.busy=false;
            m.err='Servidor criado. '+(m.iconUploaded?'Não foi possível salvar o ícone. Tente novamente.':uploadError(e));
            render();
          }
          return;
        }
      }
      if (m.iconUrl) URL.revokeObjectURL(m.iconUrl);
      await loadWorld(() => {}); afterJoin(id,m.createdMessage);
    });
  }
  if (m.type === 'srv' && m.mode !== 'join') {
    const name = m.name.trim();
    if (name.length < 2) return modalErr('O nome precisa ter de 2 a 40 caracteres.');
    return run(async () => {
      const id = await rpc('create_server', { p_name: name }); let msg = 'Servidor criado';
      if (m.pub) { try { await rpc('set_server_public', { p_server: id, p_public: true }); } catch (e) { msg = 'Servidor criado, mas não foi possível torná-lo público.'; } }
      await loadWorld(() => {}); afterJoin(id, msg);
    });
  }
  if (m.type === 'srv') {
    const code = inviteCode(m.code);
    if (code.length < 4) return modalErr('Cole o código ou o link do convite.');
    return run(async () => { const result = await rpc('join_server_with_invite', { p_code: code }); const id = result && result.server_id; if (!id) throw new Error('invalid_invite'); await enterCommunity(id,result); });
  }
  if (m.type === 'chan') {
    const name = m.name.trim(), s = curServer();
    if (!name) return modalErr('Dê um nome ao canal.');
    return run(async () => { const id = await rpc('create_channel', { p_server: s.id, p_name: name, p_kind: m.kind === 'voice' ? 'voice' : 'text', p_category: m.categoryId || null }); await loadWorld(() => {}); if (m.kind !== 'voice') A.channel = id; A.modal = null; render({ scroll: true }); toast('Canal criado'); });
  }
  if (m.type === 'category') {
    const name = m.name.trim(), s = curServer();
    if (!s || !serverCan('manage_channels', s)) return modalErr('Você não tem permissão para gerenciar categorias.');
    if (!name) return modalErr('Dê um nome à categoria.');
    return run(async () => { await rpc('create_server_category', { p_server: s.id, p_name: name }); await loadWorld(() => {}); A.modal = null; A.pop = null; render(); toast('Categoria criada'); });
  }
  if (m.type === 'channel-permissions') {
    const s = curServer();
    if (!s || !serverCan('manage_channels', s)) return modalErr('Você não tem permissão para gerenciar estas permissões.');
    if (s.id !== m.serverId) return modalErr('O servidor mudou. Abra novamente.');
    if (m.tab !== 'permissions') {
      const data = {name:(m.tab==='duplicate'?m.copyName:m.name).trim(),description:m.description.trim(),
        icon:m.icon.trim(),category:m.category,slow:Number(m.slow),capacity:Number(m.capacity),confirm:m.confirmation};
      if (m.tab!=='delete' && !data.name) return modalErr('Informe o nome.');
      if (m.tab==='delete' && m.confirmation!==m.scopeName) return modalErr('Digite o nome exato para confirmar.');
      if (m.tab==='save' && m.restricted!==m.initialPrivate) {
        if (!s.rulesLoaded) return modalErr('Atualize o servidor para carregar as permissões antes de alterar o acesso.');
        data.restricted=m.restricted;
      }
      if (m.tab==='save' && m.originalCategory!==m.category && !window.confirm('Mudar a categoria altera as permissões herdadas e pode ampliar o acesso. Continuar?')) return;
      return run(async()=>{
        if(m.tab==='duplicate' && m.scopeType==='category' && m.copyChildren){
          await rpc('duplicate_category_channels',{p_server:s.id,p_category:m.scopeId,p_name:data.name,p_expected:m.copyIds});
        } else await rpc('manage_channel_settings',{p_server:s.id,p_scope:m.scopeType,p_id:m.scopeId,p_action:m.tab,p_data:data});
        await loadWorld(()=>{});
        if (A.modal===m) { A.modal=null; render(); toast({save:'Alterações salvas',delete:'Exclusão concluída',duplicate:'Cópia criada'}[m.tab]); }
      });
    }
    if (!s.rulesLoaded) return modalErr('Atualize o servidor para carregar as permissões antes de salvar.');
    if (m.targetType !== 'everyone' && !m.targetId) return modalErr('Selecione o cargo ou membro que receberá esta regra.');
    if ((m.allow || []).some((key) => (m.deny || []).includes(key))) return modalErr('Uma permissão não pode ser permitida e negada ao mesmo tempo.');
    return run(async () => {
      await rpc('set_channel_permission_override', {
        p_server: s.id,
        p_scope_type: m.scopeType,
        p_scope_id: m.scopeId,
        p_target_type: m.targetType,
        p_target_id: m.targetType === 'everyone' ? null : m.targetId,
        p_allow: m.allow || [],
        p_deny: m.deny || []
      });
      await loadWorld(() => {});
      if (A.modal === m) {
        hydrateChannelPermissionEditor(m, curServer());
        if (m.targetType==='everyone') m.initialPrivate=m.restricted=m.deny.includes('view_channel');
        m.busy = false;
        render();
        toast('Permissões salvas');
      }
    });
  }
  if (m.type === 'server-role-edit') {
    const s = curServer(), name = String(m.name || '').trim(), color = String(m.color || '#99AAB5');
    const permissions = Array.from(new Set(m.permissions || []));
    const style = m.style || 'solid', icon = String(m.icon || '').trim();
    const gradientStart = m.gradientStart || '#D9CDF2', gradientEnd = m.gradientEnd || '#9D8CCF';
    if (!s || !serverCan('manage_roles', s)) return modalErr('Você não tem permissão para gerenciar cargos.');
    if (name.length < 1 || name.length > 32) return modalErr('O nome do cargo precisa ter de 1 a 32 caracteres.');
    if (!/^#[0-9A-Fa-f]{6}$/.test(color) || !/^#[0-9A-Fa-f]{6}$/.test(gradientStart) || !/^#[0-9A-Fa-f]{6}$/.test(gradientEnd)) return modalErr('Escolha cores válidas para o cargo.');
    if (!['solid','gradient','outline','soft'].includes(style) || icon.length > 12) return modalErr('Revise o estilo e o ícone do cargo.');
    if (permissions.some((key) => !serverCan(key, s))) return modalErr('Você não pode conceder uma permissão que não possui.');
    return run(async () => {
      if (m.roleId) {
        const position = Number(m.position);
        if (!Number.isInteger(position) || position < 0 || position > 999999) throw new Error('invalid_role_position');
        await rpc('update_server_role_full', {
          p_server: s.id, p_role: m.roleId, p_name: name, p_color: color,
          p_position: position, p_permissions: permissions, p_style: style,
          p_icon: icon, p_gradient_start: gradientStart, p_gradient_end: gradientEnd
        });
      } else {
        m.savedRoleId = await rpc('create_server_role_full', {
          p_server: s.id, p_name: name, p_color: color, p_permissions: permissions,
          p_style: style, p_icon: icon, p_gradient_start: gradientStart, p_gradient_end: gradientEnd
        });
      }
      await loadWorld(() => {});
      const persistedRow = (curServer() && curServer().roles || []).find((r) => r.id === (m.roleId || m.savedRoleId));
      const savedRole = serverRoleSnapshot(persistedRow || { name, color, position: m.roleId ? Number(m.position) : 1,
        permissions, style, icon, gradientStart, gradientEnd });
      m.persisted = cloneServerRole(savedRole);
      m.original = cloneServerRole(savedRole);
      m.draft = cloneServerRole(savedRole);
      A.modal = { type: 'server-roles', roleOrder: null, roleQuery: '', reordering: false };
      render(); toast(m.roleId ? 'Cargo atualizado' : 'Cargo criado');
    });
  }
  if (m.type === 'server-role-delete') {
    const s = curServer();
    if (!s || !serverCan('manage_roles', s)) return modalErr('Você não tem permissão para excluir cargos.');
    return run(async () => { await rpc('delete_server_role', { p_server: s.id, p_role: m.roleId }); await loadWorld(() => {}); A.modal = { type: 'server-roles' }; render(); toast('Cargo excluído'); });
  }
  if (m.type === 'server-settings') {
    const s = curServer();
    if (!s || m.serverId !== s.id || !serverCan('manage_server', s)) return modalErr('Você não tem permissão para gerenciar este servidor.');
    if (m.section === 'danger') {
      if (!s.mine) return modalErr('Somente o proprietário pode excluir o servidor.');
      if (m.confirmName !== s.name) return modalErr('O nome digitado não corresponde ao nome do servidor.');
      return run(async () => {
        await rpc('delete_server', { p_server: s.id, p_confirm_name: m.confirmName });
        cleanupServerSettingsUploads(m, []);
        A.modal = null; A.pop = null; A.server = null; A.channel = null; A.view = 'friends'; A.vpage = null;
        await loadWorld(() => {}); render(); toast('Servidor excluído');
      });
    }
    if (!serverProfileHasChanges(m)) return;
    const uploads=Object.values(m.assetJobs || {});
    if (uploads.length) {
      m.busy=true;
      m.waitingForImages=true;
      render();
      try { await Promise.all(uploads); }
      finally { m.busy=false; m.waitingForImages=false; }
      if (A?.modal!==m) return;
      if (curServer()?.id!==m.serverId || !serverCan('manage_server',curServer())) return modalErr('Verifique sua permissão para salvar este servidor.');
    }
    if (Object.values(m.assetErrors || {}).some(Boolean)) return modalErr(m.err || 'Selecione novamente a imagem que falhou ou remova-a antes de salvar.');
    const d = serverSettingsDraftValues(m);
    d.name = String(d.name || '').trim();
    d.description = String(d.description || '').trim();
    if (d.name.length < 2 || d.name.length > 40) return modalErr('O nome precisa ter de 2 a 40 caracteres.');
    if (d.description.length > 500) return modalErr('A descrição pode ter no máximo 500 caracteres.');
    for (const [key, items, limit, size, label] of [
      ['tags', d.tags, 12, 32, 'características'], ['games', d.games, 20, 48, 'jogos']
    ]) {
      if (items.length > limit || items.some(item => Array.from(item).length > size)) {
        m.section = 'community';
        modalErr(`Use até ${limit} ${label} com no máximo ${size} caracteres por item.`);
        document.getElementById('mf-server-' + key)?.focus();
        return;
      }
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(d.accentColor) || !/^#[0-9A-Fa-f]{6}$/.test(d.gradientStart) || !/^#[0-9A-Fa-f]{6}$/.test(d.gradientEnd)) return modalErr('Escolha cores válidas para o servidor.');
    return run(async () => {
      const original = cloneServerProfile(m.original || serverProfileSnapshot(s));
      await rpc('update_server_profile', {
        p_server: s.id, p_name: d.name, p_description: d.description, p_is_public: !!d.isPublic,
        p_icon_path: d.iconPath || null, p_banner_path: d.bannerPath || null,
        p_accent_color: d.accentColor, p_gradient_start: d.gradientStart, p_gradient_end: d.gradientEnd,
        p_tags: d.tags, p_games: d.games
      });
      m.persisted = cloneServerProfile(d);
      m.original = cloneServerProfile(d);
      m.draft = serverSettingsDraftFrom(d);
      cleanupServerSettingsUploads(m, [d.iconPath, d.bannerPath]);
      Object.assign(s, {
        name: d.name, description: d.description, pub: !!d.isPublic, iconPath: d.iconPath || '',
        bannerPath: d.bannerPath || '', accentColor: d.accentColor, gradientStart: d.gradientStart,
        gradientEnd: d.gradientEnd, tags: d.tags.slice(), games: d.games.slice()
      });
      await loadWorld(() => {});
      if (original.iconPath && original.iconPath !== d.iconPath) storageCall('DELETE', original.iconPath, undefined, undefined, 'server-assets').catch(() => {});
      if (original.bannerPath && original.bannerPath !== d.bannerPath && original.bannerPath !== original.iconPath) storageCall('DELETE', original.bannerPath, undefined, undefined, 'server-assets').catch(() => {});
      if (A.modal === m && guideHasChanges(m)) {
        m.busy=false;
        m.section='guide';
        render();
        toast('Perfil salvo. Revise as alterações pendentes em Comunidade.');
        return;
      }
      if (A.modal === m) {
        pendingAppReturn = m.returnState || null;
        A.modal = null;
      }
      render(); toast('Configurações do servidor salvas');
    });
  }
  if (m.type === 'edit') {
    const text = m.text.trim();
    if (!text) return modalErr('A mensagem não pode ficar vazia.');
    return run(async () => {
      const edited=await sb('/rest/v1/messages?id=eq.' + m.id+'&select=id', { method: 'PATCH', body: { content: text },prefer:'return=representation' });
      if(!edited?.length) throw new Error('automod_block');
      const x = (A.threads[m.key] || []).find((y) => String(y.id) === String(m.id)); if (x) { x.text = text; x.edited = true; }
      A.modal = null; render();
    });
  }
  if (m.type === 'del') {
    return run(async () => {
      await sb('/rest/v1/messages?id=eq.' + m.id, { method: 'DELETE' });
      A.threads[m.key] = (A.threads[m.key] || []).filter((y) => String(y.id) !== String(m.id));
      A.modal = null; render();
    });
  }
  if(m.type==='progression'){
    if(!m.ready||!curServer()?.mine||curServer().id!==m.serverId) return;
    const rules={auto_every:Number(m.auto_every||0),days:+m.days,minutes:+m.minutes,mute_at:+m.mute_at,ban_at:+m.ban_at};
    if(rules.ban_at && rules.ban_at<=rules.mute_at) return modalErr('O limite de banimento deve ser maior que o de silenciamento.');
    if(rules.ban_at && !window.confirm('Ativar banimento a partir de '+rules.ban_at+' advertência(s) em '+rules.days+' dias?')) return;
    return run(async()=>{
      await rpc('warning_settings',{p_server:m.serverId,p_rules:rules});
      if(A?.modal===m){ m.busy=false; closeModal(); toast('Regras salvas'); }
    });
  }
  if(m.type==='automod'){
    if(!m.edit) return;
    const lines=v=>Array.from(new Set(v.split('\n').map(x=>x.trim().toLowerCase()).filter(Boolean)));
    const rule={...m.edit,name:m.amName.trim(),terms:lines(m.amTerms),links:m.amLinks,domains:m.amLinks==='off'?[]:lines(m.amDomains)};
    if(!rule.name) return modalErr('Informe o nome da regra.');
    if(!rule.terms.length&&rule.links==='off') return modalErr('Adicione um termo ou selecione um filtro de links.');
    if(rule.terms.length>50||rule.terms.some(x=>x.length>80)) return modalErr('Use até 50 termos de no máximo 80 caracteres.');
    if(rule.links==='deny'&&!rule.domains.length) return modalErr('Informe os domínios a bloquear.');
    if(rule.domains.length>50||rule.domains.some(x=>x.length>253||!/^([a-z0-9-]+[.])+[a-z0-9-]+$/.test(x))) return modalErr('Use até 50 domínios sem protocolo ou caminho, como exemplo.com.');
    if(['roles','channels'].some(k=>rule[k].some(id=>rule['skip_'+k].includes(id)))) return modalErr('Remova opções marcadas ao mesmo tempo como incluídas e isentas.');
    if(rule.links==='allow'&&!rule.domains.length&&!window.confirm('Bloquear todos os links HTTP, HTTPS e www no escopo desta regra?')) return;
    return saveAutomod(m,rule);
  }
  if (m.type==='guard') {
    if (!m.rules || m.serverId!==curServer()?.id) return;
    const changes={...m.changes};
    if(m.pause!==null) changes.pause=m.pause;
    return run(async()=>{
      if(Object.keys(changes).length) await rpc('server_guard_settings',{p_server:m.serverId,p_changes:changes});
      m.busy=false; closeModal(); toast('Proteção atualizada');
    });
  }
  if(m.type==='appeals'){
    const row=m.item;
    if(!row) return;
    if(!m.note.trim() || (m.parent&&!m.choice)) return modalErr('Preencha todos os campos.');
    if(m.parent && m.serverId!==curServer()?.id) return;
    if(m.parent&&!window.confirm(m.choice==='accept'?'Aceitar o recurso e revogar esta medida?':'Negar este recurso?')) return;
    return run(async()=>{
      if(m.parent) await rpc('decide_appeal',{p_server:m.serverId,p_id:row.id,p_accept:m.choice==='accept',p_response:m.note.trim()});
      else await rpc('submit_appeal',{p_server:row.server_id,p_kind:row.kind,p_key:row.key,p_request:m.note.trim()});
      if(A?.modal===m){
        loadAppeals(m.parent,true);
        toast(m.parent?'Decisão registrada':'Recurso enviado');
      }
    });
  }
  if(m.type==='report-message'||m.type==='report-review'){
    const review=m.type==='report-review';
    if(!m.note.trim()) return modalErr('Preencha o motivo.');
    if(m.serverId!==curServer()?.id) return;
    return run(async()=>{
      if(review) await rpc('review_server_report',{p_server:m.serverId,p_id:m.id,p_decision:m.decision,p_note:m.note.trim()});
      else await rpc('report_server_message',{p_server:m.serverId,p_message:m.id,p_reason:m.note.trim()});
      if(A?.modal!==m) return;
      if(review) loadReports(m.parent.parent,false,m.parent.pages);
      else { A.modal=null; render(); }
      toast(review?'Decisão registrada':'Denúncia enviada à moderação');
    });
  }
  if (m.type==='moderation') {
    const s=curServer();
    if(m.self || !m.history || !s || s.id!==m.serverId) return;
    if(m.measure==='unmute' && !(Date.parse(m.history.until)>Date.now())) return modalErr('O silenciamento expirou. Revise a ação.');
    if(!m.reason.trim()) return toast('Informe o motivo da medida.');
    if(m.measure==='warn') return run(()=>registerWarning(m,s));
    if(!window.confirm(moderationLabels[m.measure]+' para '+m.name+(m.measure==='mute'?' por '+m.minutes+' minutos':'')+'?')) return;
    return run(async()=>{
      await rpc('moderate_server_member',{p_server:s.id,p_user:m.id,p_action:m.measure,p_reason:m.reason.trim(),p_minutes:m.measure==='mute'?Number(m.minutes):null});
      if(A?.modal===m){ await openModeration(m.id,m.center); toast('Medida registrada'); }
    });
  }
  if (m.type === 'mod') {
    const s = curServer();
    return run(async () => { await rpc(m.k === 'ban' ? 'ban_member' : 'kick_member', { p_server: s.id, p_user: m.id }); await loadWorld(() => {}); A.modal = null; render(); toast(m.k === 'ban' ? 'Pessoa banida' : 'Pessoa expulsa'); });
  }
  if (m.type === 'thread') {
    const text = m.reply.trim();
    if (!text) return modalErr('Escreva a resposta.');
    return run(async () => {
      const rows = await sb('/rest/v1/messages?select=' + FIELDS, { method: 'POST', body: { channel_id: m.key, content: text, thread_of: m.parent.id }, prefer: 'return=representation' });
      if(!rows?.length) throw new Error('automod_block');
      if (A.modal === m) { m.items = (m.items || []).concat(mapMsg(rows[0])); m.reply = ''; m.busy = false; render(); focusModal(); const l = document.getElementById('thlist'); if (l) l.scrollTop = l.scrollHeight; loadTc(m.key); }
    });
  }
  if (m.type === 'events') {
    const s = curServer(); if (!s) return;
    const when = m.evWhen ? new Date(m.evWhen) : null;
    if (m.evTitle.trim().length < 2) return modalErr('Dê um nome ao evento (de 2 a 80 letras).');
    if (!when || isNaN(when)) return modalErr('Escolha a data e a hora do evento.');
    if (when.getTime() <= Date.now()) return modalErr('A data do evento precisa ser no futuro.');
    const item = m.editEvent;
    const params = { p_title: m.evTitle.trim(), p_description: m.evDesc.trim(), p_place: m.evPlace.trim(),
      p_starts: item && m.originalWhen === m.evWhen ? item.starts_at : when.toISOString() };
    return run(async () => {
      if(m.evRoom==='missing') throw new Error('invalid_event_room');
      if(m.evRoom || item?.linked) await rpc('save_room_event',{...params,p_server:s.id,
        p_event:item?.id||null,p_revision:item?.revision??null,p_channel:m.evRoom||null});
      else if (item) await rpc('update_event', { ...params, p_event: item.id, p_revision: item.revision });
      else await rpc('create_event', { ...params, p_server: s.id });
      if (A.modal !== m) return;
      Object.assign(m, {view: 'list', busy: false, items: null, editEvent: null});
      render(); loadEvents(m); toast(item ? 'Evento atualizado' : 'Evento criado');
    });
  }
  if (m.type === 'block') {
    return run(async () => { await rpc('block_user', { p_other: m.id }); await loadWorld(() => {}); A.modal = null; render(); toast('Pessoa bloqueada'); });
  }
}
/* ---- amigos e conversas privadas ---- */
const FR_MSG = { pending: 'Pedido de amizade enviado', accepted: 'Agora vocês são amigos!', friends: 'Vocês já são amigos' };
async function friendAct(kind, id, user, full) {
  const m = A.modal; if (m && m.busy) return;
  if (m) { m.busy = true; m.err = ''; render(); }
  const w = A;
  try {
    let msg = '';
    if (kind === 'add') msg = FR_MSG[await rpc('send_friend_request', { p_username: user })] || 'Pronto';
    else if (kind === 'accept') { await rpc('respond_friend_request', { p_other: id, p_accept: true }); msg = 'Agora vocês são amigos!'; }
    else if (kind === 'decline') { await rpc('respond_friend_request', { p_other: id, p_accept: false }); msg = 'Pedido recusado'; }
    else if (kind === 'unblock') { await rpc('unblock_user', { p_other: id }); msg = 'Pessoa desbloqueada'; }
    else if (kind === 'remove') { await rpc('remove_friend', { p_other: id }); msg = 'Pronto'; }
    else if (kind === 'dm') {
      const ch = await rpc('open_dm', { p_other: id });
      await loadWorld(() => {});
      if (A !== w) return;
      A.channel = ch; A.view = 'dm'; A.pop = null;
      A.panel = null; A.modal = null;
      render({ scroll: true }); return;
    }
    await loadWorld(() => {});
    if (A !== w) return;
    A.modal = null; render(); toast(msg);
  } catch (e) {
    if (A === w) { if (A.modal) { A.modal.busy = false; A.modal.err = errText(e); render(); } else toast(errText(e)); }
  }
}
function openMsgModal(type, el) {
  const key = curKey(), m = (A.threads[key] || []).find((y) => String(y.id) === String(el.dataset.id));
  if (!m) return;
  A.modal = { type, id: m.id, key, text: m.text, err: '', busy: false };
  render(); focusModal();
}
/* ações das janelas; devolve true quando tratou */
function modalAct(act, el, ev) {
  switch (act) {
    case 'modal-bg': if (ev && ev.target === el) closeModal(); return true;
    case 'modal-close': closeModal(); return true;
    case 'audit-log': {
      const s = curServer();
      if (!s || !serverCan('view_audit_log', s)) { toast('Você não tem permissão para consultar o registro de auditoria.'); return true; }
      A.pop = null;
      A.modal = { type:'audit-log', serverId:s.id, items:null, auditAction:'', auditSearch:'', cursor:null, hasMore:false, loading:false, err:'' };
      render(); loadServerAuditLog(A.modal, true); return true;
    }
    case 'audit-clear': {
      const m=A.modal;
      if(m?.type==='audit-log'&&!m.loading){
        Object.assign(m,{auditAction:'',auditSearch:'',auditActor:'',auditFrom:'',auditUntil:''});
        loadServerAuditLog(m,true);
      }
      return true;
    }
    case 'audit-apply': { const m = A.modal; if (m && m.type === 'audit-log' && !m.loading) loadServerAuditLog(m, true); return true; }
    case 'audit-refresh': { const m = A.modal; if (m && m.type === 'audit-log' && !m.loading) loadServerAuditLog(m, true); return true; }
    case 'audit-more': { const m = A.modal; if (m && m.type === 'audit-log' && !m.loading && m.hasMore) loadServerAuditLog(m, false); return true; }
    case 'members-start': case 'members-cancel': case 'members-add': case 'members-remove':
    case 'members-nick': case 'members-save': memberOperation(act,el); return true;
    case 'hook-feed': {
      const channel=A.channel;
      if(A.view!=='server'||!curServer()?.text.some(c=>c.id===channel)) return true;
      const m=A.modal={type:'hook-feed',loading:true,rows:[]};
      render();
      rpc('channel_hook_events',{p_channel:channel}).then(rows=>{
        if(A?.modal===m && A.channel===channel) m.rows=rows||[];
      }).catch(e=>{m.err=errText(e);}).finally(()=>{if(A?.modal===m){m.loading=false;render();}});
      return true;
    }
    case 'hook-reset-avatar': {
      const box=el.closest('.hook-config');
      box.dataset.avatar='';
      box.querySelector('.hook-preview').textContent=box.querySelector('[data-hook-icon]').value;
      return true;
    }
    case 'verification-open': showRules(curServer()); return true;
    case 'verification-save':
    case 'verification-check': verificationAction(A.modal,act==='verification-save'); return true;
    case 'rules-open': {
      const s=curServer();
      if (s?.policy) { A.modal={type:'rules',serverId:s.id,version:s.policy.version}; render(); focusModal(); }
      return true;
    }
    case 'rules-publish':
    case 'rules-off':
    case 'rules-accept': rulesAction(A.modal,act); return true;
    case 'community-welcome': {
      const s=curServer();
      if (s?.guide) { A.modal={type:'welcome',serverId:s.id}; render(); focusModal(); }
      return true;
    }
    case 'welcome-channel': {
      const s=curServer(), id=el.dataset.id;
      if (A.modal?.type==='welcome' && s?.id===A.modal.serverId && s.text.some(c=>c.id===id) &&
          [s.guide?.rules,s.guide?.news,s.guide?.start].includes(id)) {
        A.modal=null;
        appAction('chan',el,ev);
      }
      return true;
    }
    case 'guide-save':
    case 'guide-off': saveGuide(A.modal,act==='guide-save'); return true;
    case 'directory-details': {
      const m=A.modal;
      if(!m || m.busy) return true;
      m.appKey=m.appKey===el.dataset.key?null:el.dataset.key;
      m.appDraft=null; m.err=''; render();
      $root.querySelector('.directory-more[aria-expanded="true"]')?.scrollIntoView({block:'nearest'});
      return true;
    }
    case 'directory-manage': return modalAct('server-settings-tab',el,ev);
    case 'directory-retry': directoryAction(A.modal,'list'); return true;
    case 'directory-install': case 'directory-remove': directoryAction(A.modal,act.slice(10),el); return true;
    case 'bot-action': botAction(A.modal,el.dataset.op,el); return true;
    case 'hook-action': hookAction(A.modal,el.dataset.operation,el.dataset.id,el); return true;
    case 'hook-hide': A.modal.hookSecret=null; render(); return true;
    case 'emote-delete': changeEmote(null,el.dataset.id); return true;
    case 'emote-retry': serverEmotes(curServer(),true); return true;
    case 'server-settings-tab': {
      const m = A.modal, section = el.dataset.section, s = curServer();
      if (m?.type !== 'server-settings' || m.busy || !s || m.serverId !== s.id) return true;
      if (m.invitesOnly && section !== 'invites') return true;
      if (['overview','appearance','community','members'].includes(section) ||
          (['directory','guide','bots','hooks','emotes'].includes(section) && serverCan('manage_server',s)) || (section === 'invites' && serverCan('manage_invites', s)) || (section === 'ownership' && s.mine) ||
          (section === 'permissions' && serverCan('manage_channels', s)) || (section === 'danger' && s.mine)) {
        m.nickId=''; m.picked=null; m.batchRole=''; m.section = section; m.err = ''; m.confirmName = ''; m.recipient = ''; m.revokeCode = '';
        m.hookSecret=null; m.hooks=null;
        if(section==='directory'){ m.installed=null; m.appKey=null; m.appDraft=null; directoryAction(m,'list'); }
        else if(section==='bots'){m.bots=null;render();botAction(m,'list');}
        else if(section==='hooks') hookAction(m,'list');
        else if (section === 'invites') refreshInvites(m); else render();
        $root.querySelector('.server-settings-tab.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
        const content = $root.querySelector('.server-settings-content');
        if (content) content.scrollTop = 0;
      }
      return true;
    }
    case 'invite-batch':
    case 'invites-refresh':
    case 'invite-cancel-revoke':
    case 'invite-revoke': {
      const m = A.modal, s = curServer(), code = el.dataset.code;
      if (m?.type !== 'server-settings' || m.busy || m.section !== 'invites' || m.serverId !== s?.id || !serverCan('manage_invites',s)) return true;
      if(act==='invite-batch'){
        const codes=m.inviteCodes?.slice()||[];
        if(!codes.length||codes.length>50||!codes.every(c=>m.links?.some(l=>l.code===c))) return true;
        if(!window.confirm('Revogar '+codes.length+' convite(s)? Esta ação é permanente.\n'+codes.join(', '))) return true;
        m.busy=true; m.err=''; render();
        rpc('revoke_server_invites_batch',{p_server:s.id,p_codes:codes}).then(()=>{
          m.busy=false;
          if(A.modal===m){ refreshInvites(m); toast('Convites revogados'); }
        }).catch(e=>{m.busy=false;if(A.modal===m) modalErr(errText(e));});
      } else if (act === 'invites-refresh') refreshInvites(m);
      else if (act === 'invite-cancel-revoke') { m.revokeCode = ''; render(); }
      else if (m.links?.some(link => link.code === code)) {
        if (m.revokeCode !== code) { m.revokeCode = code; render(); return true; }
        m.busy = true; m.revokeCode = ''; render();
        rpc('revoke_server_invite',{p_server:s.id,p_code:code}).then(() => {
          m.busy = false; if (A.modal === m) { refreshInvites(m); toast('Convite revogado'); }
        }).catch(e => { m.busy = false; if (A.modal === m) modalErr(errText(e)); });
      }
      return true;
    }
    case 'transfer-owner': {
      const m = A.modal, s = curServer();
      if (m?.type !== 'server-settings' || m.busy || m.section !== 'ownership' || !s?.mine || m.serverId !== s.id) return true;
      const target = s.byId[m.recipient];
      if (serverHasChanges(m)) { modalErr('Salve ou redefina as alterações antes de transferir.'); return true; }
      if (!target || target.temporary || target.id === s.owner || m.confirmName !== s.name) {
        modalErr('Escolha um membro permanente e digite o nome exato do servidor.'); return true;
      }
      if (!window.confirm(`Transferir o controle de ${s.name} para ${target.name} (@${target.user || target.id})? Você deixará de ser proprietário.`)) return true;
      m.busy = true; render();
      rpc('transfer_server_ownership',{p_server:s.id,p_member:target.id,p_confirm_name:m.confirmName}).then(async () => {
        cleanupServerSettingsUploads(m,[m.original.iconPath,m.original.bannerPath]);
        A.modal = null; s.mine = false; s.owner = target.id;
        await loadWorld(() => {}); render(); toast('Propriedade transferida');
      }).catch(e => { m.busy = false; if (A.modal === m) modalErr(errText(e)); });
      return true;
    }
    case 'settings-tool': {
      const m = A.modal, s = curServer(), { tool, id, k } = el.dataset;
      if (m?.type !== 'server-settings' || m.busy || !s || s.id !== m.serverId) return true;
      if (!settingsTools.some(([name, , perm]) => name === tool && serverCan(perm, s)) &&
          !(tool === 'channel-permissions' && serverCan('manage_channels', s)) &&
          !memberActions(s, id).some(([name, action]) => name === tool && action === k)) return true;
      if (Object.values(m.assetErrors || {}).some(Boolean)) return modalErr('Conclua o envio das imagens ou remova os arquivos antes de continuar.');
      m.confirmName = ''; m.err = '';
      m.returnTool = { tool, id, k };
      A.settingsParent = m;
      modalAct(tool, el, ev);
      if (A.modal === m) A.settingsParent = null;
      else $root.querySelector('.mback button:not([disabled])')?.focus({ preventScroll: true });
      return true;
    }
    case 'server-settings-public': if (A.modal && A.modal.type === 'server-settings') { A.modal.draft.isPublic = !A.modal.draft.isPublic; render(); } return true;
    case 'role-copy':
    case 'role-palette': {
      const m=A.modal;
      if(m?.type!=='server-role-edit' || m.busy) return true;
      if(act==='role-copy'){
        const copy=serverRoleSnapshot(m);
        copy.name=('Cópia de '+copy.name).slice(0,32);
        copy.position=1;
        Object.assign(m,cloneServerRole(copy),{roleId:null,original:cloneServerRole(copy),draft:copy,permissionQuery:'',err:''});
      } else {
        const palette={style:'gradient',color:el.dataset.start,gradientStart:el.dataset.start,gradientEnd:el.dataset.end};
        Object.assign(m,palette); Object.assign(m.draft,palette);
      }
      render(); return true;
    }
    case 'server-role-reset': {
      const m = A.modal;
      if (m && m.type === 'server-role-edit' && !m.busy && m.original) {
        const snapshot = cloneServerRole(m.original);
        Object.assign(m, cloneServerRole(snapshot), { draft: cloneServerRole(snapshot), err: '' });
        render();
      }
      return true;
    }
    case 'server-settings-reset': {
      const m = A.modal;
      if (m && m.type === 'server-settings' && !m.busy) {
        m.draft = serverSettingsDraftFrom(m.original);
        cleanupServerSettingsUploads(m, [m.original.iconPath, m.original.bannerPath]);
        m.assetErrors = {}; m.err = '';
        render();
      }
      return true;
    }
    case 'server-asset-clear': {
      const m = A.modal, kind = el.dataset.kind;
      if (m && m.type === 'server-settings' && m.draft && (kind === 'icon' || kind === 'banner')) {
        const key = kind === 'icon' ? 'iconPath' : 'bannerPath';
        const previewKey = kind === 'icon' ? 'iconPreviewUrl' : 'bannerPreviewUrl';
        if (m[previewKey] && m[previewKey].startsWith('blob:')) URL.revokeObjectURL(m[previewKey]);
        m[previewKey] = ''; m.draft[key] = ''; if (m.assetErrors) m.assetErrors[kind] = false; if (m.assetUploadTokens) delete m.assetUploadTokens[kind]; if (m.assetJobs) delete m.assetJobs[kind];
        render();
      }
      return true;
    }
    case 'progression': {
      const s=curServer();
      if(!s?.mine) return true;
      const m=A.modal={type:act,serverId:s.id,auto_every:0};
      render();
      rpc('warning_settings',{p_server:s.id}).then(r=>{
        if(A?.modal===m){ Object.assign(m,r,{ready:true}); render(); }
      }).catch(e=>{if(A?.modal===m) modalErr(errText(e));});
      return true;
    }
    case 'automod': {
      const s=curServer();
      if(!serverCan('manage_server',s)) return true;
      const m=A.modal={type:act,serverId:s.id};
      render();
      rpc('automod_settings',{p_server:s.id}).then(rows=>{
        if(A?.modal===m){m.rules=rows;render();}
      }).catch(e=>{if(A?.modal===m) modalErr(errText(e));});
      return true;
    }
    case 'am-new':
    case 'am-edit':
    case 'am-toggle':
    case 'am-delete': {
      const m=A.modal;
      if(m?.type!=='automod'||m.busy||!m.rules||m.edit) return true;
      const r=m.rules[Number(el.dataset.index)];
      if(act==='am-delete'){
        if(window.confirm('Excluir a regra “'+r.name+'”?')) saveAutomod(m,r,true);
      } else if(act==='am-toggle') saveAutomod(m,{...r,enabled:!r.enabled});
      else{
        m.edit=r?structuredClone(r):{enabled:true,channels:[],roles:[],skip_roles:[],skip_channels:[]};
        m.amName=r?.name||'';m.amTerms=(r?.terms||[]).join('\n');m.amDomains=(r?.domains||[]).join('\n');m.amLinks=r?.links||'off';
        m.err='';render();focusModal();
      }
      return true;
    }
    case 'guard': {
      const s=curServer();
      if(!s || !serverCan('manage_server',s)) return true;
      const m=A.modal={type:'guard',serverId:s.id,changes:{},pause:null};
      render();
      rpc('server_guard_settings',{p_server:s.id}).then(r=>{
        if(A.modal===m){m.rules={...r};m.initial=r;render();}
      }).catch(e=>{if(A.modal===m)modalErr(errText(e));});
      return true;
    }
    case 'guard-switch': {
      const m=A.modal,id=el.dataset.rule;
      if(m?.type!=='guard'||!m.rules||m.busy) return true;
      if(id==='pause') m.pause=m.pause===null?!(Date.parse(m.rules.pause_until)>Date.now()):null;
      else if(guardRules.some(([key])=>key===id)){
        m.rules[id]=!m.rules[id];
        if(m.initial[id]===m.rules[id]) delete m.changes[id]; else m.changes[id]=m.rules[id];
      }
      render(); const control=$root.querySelector('.guard-panel [data-rule="'+id+'"]'); control?.scrollIntoView({block:"nearest"}); control?.focus({preventScroll:true});
      return true;
    }
    case 'mod-inbox':
      A.pop=null; A.modal={type:act}; render(); checkMemberNotice(); return true;
    case 'notice-retry': checkMemberNotice(); return true;
    case 'notice-read':
      checkMemberNotice(A.notices.filter(n=>n.unread).map(n=>n.id)); return true;
    case 'notice-open': {
      const n=A.notices?.[Number(el.dataset.index)];
      if(!n || A.modal?.type!=='mod-inbox') return true;
      if(n.kind==='report'){
        const s=SERVERS.find(x=>x.id===n.server_id);
        if(!s||!serverCan('moderate_members',s)){ checkMemberNotice(); return true; }
        if(A.view!=='server'||A.server!==s.id) selectServer(s.id);
        loadReports({type:'moderation-center',serverId:s.id,filter:'all',memberQuery:'',limit:30});
      } else loadAppeals(null,['accepted','denied'].includes(n.kind));
      if(n.unread) checkMemberNotice([n.id]);
      return true;
    }
    case 'my-appeals': A.pop=null; loadAppeals(); return true;
    case 'appeal-queue':
      if(A.modal?.type==='moderation-center' && serverCan('moderate_members')) loadAppeals(A.modal);
      return true;
    case 'appeal-tab':
    case 'appeal-next':
    case 'appeal-prev':
    case 'appeal-open': {
      const m=A.modal;
      if(m?.type!=='appeals'||m.busy||m.item) return true;
      if(act==='appeal-tab') loadAppeals(m.parent,el.dataset.index==='1');
      else if(act==='appeal-open'){
        m.scroll=el.closest('.report-list').scrollTop;
        m.index=Number(el.dataset.index); m.item=m.rows[m.index]; m.note=''; m.choice=''; m.err='';
        render();focusModal();
      } else loadAppeals(m.parent,m.closed,Math.max(0,m.offset+(act==='appeal-next'?30:-30)));
      return true;
    }
    case 'report-message': {
      if(A.view!=='server'||!curServer()) return true;
      const item=A.threads[curKey()]?.find(x=>String(x.id)===el.dataset.id);
      if(!item||item.from===myId()) return true;
      A.modal={type:act,id:item.id,serverId:curServer().id,text:item.text,note:''};
      render(); focusModal(); return true;
    }
    case 'reports':
    case 'report-tab':
    case 'report-prev':
    case 'report-next':
    case 'report-member':
    case 'report-review': {
      const m=A.modal,s=curServer();
      if(!s||m?.serverId!==s.id||!serverCan('moderate_members',s)) return true;
      if(act==='reports' && m.type==='moderation-center') loadReports(m);
      else if(m.type==='reports'){
        m.scroll=$root.querySelector('.report-list')?.scrollTop;
        if(act==='report-tab') loadReports(m.parent,el.dataset.mode==='1');
        if(act==='report-prev') loadReports(m.parent,m.closed,m.pages.slice(0,-1));
        if(act==='report-next') loadReports(m.parent,m.closed,[...m.pages,m.rows.at(-1).id]);
        if(act==='report-member') openModeration(el.dataset.id,m);
        if(act==='report-review'){
          const r=m.rows.find(row=>String(row.id)===el.dataset.id);
          if(!r || r.decision) return true;
          A.modal={type:act,id:r.id,serverId:s.id,parent:m,text:r.evidence,reason:r.reason,note:'',decision:'resolved'};
          render(); focusModal();
        }
      }
      return true;
    }
    case 'incident-open':
    case 'incident-next':
    case 'incident-prev':
    case 'incident-search': {
      const m=A.modal,s=curServer();
      if(!s||s.id!==m?.serverId||!serverCan('moderate_members',s)) return true;
      if(act==='incident-open'&&m.type==='moderation-center') openIncidents(m);
      else if(m.type==='incidents'){
        if(act==='incident-search') openIncidents(m.parent,document.getElementById('incident-search').value.trim(),document.getElementById('incident-kind').value);
        if(act==='incident-next'&&m.rows?.length>20) openIncidents(m.parent,m.search,m.kind,[...m.pages,m.rows[19].id]);
        if(act==='incident-prev'&&m.pages.length>1) openIncidents(m.parent,m.search,m.kind,m.pages.slice(0,-1));
      }
      return true;
    }
    case 'stats-open':
    case 'stats-period':
    case 'stats-metric': {
      const m=A.modal,s=curServer();
      if(!canSeeStats(s)||m?.serverId!==s.id) return true;
      if(act==='stats-open'&&m.type==='moderation-center') openStats(m);
      if(m.type==='mod-stats'){
        if(act==='stats-period') openStats(m.parent,Number(el.dataset.days),m.metric);
        if(act==='stats-metric'&&Object.hasOwn(statMetrics,el.dataset.key)){
          m.metric=el.dataset.key; render();
          document.getElementById('metric-'+m.metric)?.focus({preventScroll:true});
        }
      }
      return true;
    }
    case 'moderation-center': {
      const s=curServer();
      if(s && serverCan('moderate_members',s)){
        A.pop=null;
        loadCenter({type:act,serverId:s.id,filter:'all',memberQuery:'',limit:30});
      }
      return true;
    }
    case 'center-filter':
    case 'center-member':
    case 'center-refresh':
    case 'center-more': {
      const m=A.modal, s=curServer();
      if(m?.type!=='moderation-center'|| !s || s.id!==m.serverId || !serverCan('moderate_members',s)) return true;
      if(act==='center-refresh') loadCenter(m);
      else if(act==='center-member'){
        m.scroll=$root.querySelector('.mc-list')?.scrollTop;
        openModeration(el.dataset.id,m);
      } else if(act==='center-more'){
        const start=m.limit;
        m.limit+=30; updateCenter(m,true);
        $root.querySelectorAll('.mc-list [data-id]')[start]?.focus();
      } else {
        m.filter=el.dataset.filter; m.limit=30; updateCenter(m);
      }
      return true;
    }
    case 'my-notices': openModeration(myId()); return true;
    case 'moderation': openModeration(el.dataset.id); return true;
    case 'server-roles': { const s = curServer(); if (!s || !serverCan('manage_roles', s)) { toast('Você não tem permissão para gerenciar cargos.'); return true; } A.pop = null; A.modal = { type: 'server-roles' }; render(); return true; }
    case 'server-role-new': {
      const s = curServer(); if (!s || !serverCan('manage_roles', s)) return true;
      const defaults = serverRoleSnapshot({ name: '', color: '#99AAB5', position: 1, permissions: [], style: 'solid', icon: '', gradientStart: '#D9CDF2', gradientEnd: '#9D8CCF' });
      A.modal = Object.assign({ type: 'server-role-edit', roleId: null, permissionQuery: '', err: '', busy: false }, defaults, {
        original: cloneServerRole(defaults), persisted: cloneServerRole(defaults), draft: cloneServerRole(defaults)
      });
      render(); focusModal(); return true;
    }
    case 'channel-move': {
      const row=el.closest('[data-sort-id]');
      moveChannel(row,Array.from(row.parentElement.children).find(n=>n.dataset.sortId===el.dataset.target));
      return true;
    }
    case 'ch-children':
    case 'ch-private':
    case 'ch-tab':
    case 'ch-sync': {
      const m=A.modal,s=curServer();
      if(m?.type!=='channel-permissions' || m.busy || !s || m.serverId!==s.id || !serverCan('manage_channels',s)) return true;
      m.err='';
      if(act==='ch-children' && m.tab==='duplicate' && m.scopeType==='category'){
        m.copyChildren=!m.copyChildren;
        m.copyIds=m.copyChildren?[...s.text,...s.voice].filter(c=>c.category_id===m.scopeId).map(c=>c.id):[];
        render();
        $root.querySelector('[data-act="ch-children"]')?.focus({preventScroll:true});
      }
      if(act==='ch-private') { m.restricted=!m.restricted; render(); }
      if(act==='ch-tab') {
        m.tab=el.dataset.tab; m.confirmation=''; render();
        const panel=$root.querySelector('.channel-permissions-modal .mbody'); if(panel) panel.scrollTop=0;
      }
      if(act==='ch-sync' && m.originalCategory && window.confirm('Remover as exceções locais de “'+m.scopeName+'” e herdar as permissões da categoria? Isso pode alterar quem tem acesso.')) {
        m.busy=true; render();
        rpc('manage_channel_settings',{p_server:s.id,p_scope:'channel',p_id:m.scopeId,p_action:'sync',p_data:{}})
          .then(async()=>{ await loadWorld(()=>{}); if(A.modal===m){ openChannelPermissionEditor('channel',m.scopeId); toast('Permissões sincronizadas'); } })
          .catch(e=>{m.busy=false;if(A.modal===m)modalErr(errText(e));});
      }
      return true;
    }
    case 'channel-permissions': openChannelPermissionEditor(el.dataset.scope === 'category' ? 'category' : 'channel', el.dataset.id); return true;
    case 'channel-permission-cycle': {
      const m = A.modal, key = el.dataset.permission;
      if (!m || m.type !== 'channel-permissions' || m.busy || !CHANNEL_PERMISSION_OPTIONS.some((x) => x[0] === key)) return true;
      const current = (m.deny || []).includes(key) ? 'deny' : (m.allow || []).includes(key) ? 'allow' : 'inherit';
      const next = current === 'inherit' ? 'allow' : current === 'allow' ? 'deny' : 'inherit';
      m.allow = (m.allow || []).filter((x) => x !== key);
      m.deny = (m.deny || []).filter((x) => x !== key);
      if (next === 'allow') m.allow.push(key);
      if (next === 'deny') m.deny.push(key);
      render();
      return true;
    }
    case 'server-role-edit-open': {
      const s = curServer(), role = s && (s.roles || []).find((r) => r.id === el.dataset.role);
      if (!role || !serverCanManageRole(s, role)) { toast('Você não pode editar este cargo por causa da hierarquia.'); return true; }
      const snapshot = serverRoleSnapshot(role);
      A.modal = Object.assign({ type: 'server-role-edit', roleId: role.id, permissionQuery: '', err: '', busy: false }, cloneServerRole(snapshot), {
        original: cloneServerRole(snapshot), persisted: cloneServerRole(snapshot), draft: cloneServerRole(snapshot)
      });
      render(); focusModal(); return true;
    }
    case 'server-role-delete-open': { const s = curServer(), role = s && (s.roles || []).find((r) => r.id === el.dataset.role); if (!role || !serverCanManageRole(s, role)) { toast('Você não pode excluir este cargo por causa da hierarquia.'); return true; } A.modal = { type: 'server-role-delete', roleId: role.id, name: role.name, err: '', busy: false }; render(); return true; }
    case 'server-role-permission': {
      const m = A.modal, key = el.dataset.permission, s = curServer();
      if (!m || m.type !== 'server-role-edit' || !serverCan(key, s) || key === 'view_audit_log') return true;
      const set = new Set(m.permissions || []);
      if (key === 'administrator') {
        if (set.has('administrator')) set.clear();
        else { set.clear(); set.add('administrator'); }
      } else if (set.has(key)) set.delete(key);
      else set.add(key);
      m.permissions = Array.from(set);
      if (m.draft) m.draft.permissions = m.permissions.slice();
      render(); return true;
    }
    case 'server-role-move': {
      const m = A.modal, s = curServer(), id = el.dataset.role, direction = el.dataset.direction;
      if (!m || m.type !== 'server-roles' || !s || m.reordering) return true;
      const valid = (s.roles || []).filter((r) => serverCanManageRole(s, r)).map((r) => r.id);
      const order = (m.roleOrder || valid).filter((x) => valid.includes(x));
      const from = order.indexOf(id), to = from + (direction === 'up' ? -1 : 1);
      if (from < 0 || to < 0 || to >= order.length) return true;
      const [moved] = order.splice(from, 1); order.splice(to, 0, moved);
      persistServerRoleOrder(order);
      return true;
    }
    case 'server-member-roles': { const s = curServer(), p = s && s.byId[el.dataset.id]; if (!p || !serverCanManageMember(s, p.id)) { toast('Você não pode gerenciar os cargos deste membro por causa da hierarquia.'); return true; } A.modal = { type: 'server-member-roles', userId: p.id, name: p.name, roleIds: (p.roleIds || []).slice(), busy: false, err: '' }; render(); return true; }
    case 'server-member-role-toggle': { const m = A.modal, s = curServer(), roleId = el.dataset.role; if (!m || m.type !== 'server-member-roles' || m.busy) return true; const role = s && (s.roles || []).find((r) => r.id === roleId); if (!role || !serverCanManageMember(s, m.userId) || !serverCanManageRole(s, role)) return toast('Você não pode alterar este cargo.'); const assign = !(m.roleIds || []).includes(roleId); m.busy = true; render(); rpc('assign_server_role', { p_server: s.id, p_user: m.userId, p_role: roleId, p_assign: assign }).then(async () => { await loadWorld(() => {}); if (A.modal === m) { const current = curServer() && curServer().byId[m.userId]; m.roleIds = current ? (current.roleIds || []).slice() : []; m.busy = false; render(); toast(assign ? 'Cargo atribuído' : 'Cargo removido'); } }).catch((e) => { if (A.modal === m) { m.busy = false; m.err = errText(e); render(); } }); return true; }
    case 'modal-submit': modalSubmit(); return true;
    case 'modal-mode': if (A.modal) { if (A.modal.type === 'chan') A.modal.kind = el.dataset.mode; else A.modal.mode = el.dataset.mode; A.modal.err = ''; render(); focusModal(); if (A.modal.type === 'srv' && A.modal.mode === 'explore') loadExplore(); } return true;
    case 'modal-open': {
      const k = el.dataset.k;
      if (k === 'chan') {
        const s = curServer(); if (!s) return true;
        if (!serverCan('manage_channels', s)) { toast('Você não tem permissão para gerenciar canais.'); return true; }
        A.modal = { type: 'chan', kind: el.dataset.kind === 'voice' ? 'voice' : 'text', name: '', categoryId: s.categories.find(c=>c.id===el.dataset.category)?.id || '', err: '', busy: false };
      } else if (el.dataset.mode !== 'join' && el.dataset.mode !== 'explore') A.modal = { type: 'srvnew', step: 'start', tpl: '', kind: '', name: '', pub: false, err: '', busy: false };
      else A.modal = { type: 'srv', mode: el.dataset.mode === 'join' ? 'join' : 'explore', name: '', code: '', pub: false, list: null, err: '', busy: false };
      render(); focusModal(); if (A.modal.type === 'srv' && A.modal.mode === 'explore') loadExplore(); return true;
    }
    case 'invite-friend': {
      const friend = (A.friends || []).find((f) => f.id === el.dataset.id);
      if (!friend || !friend.dm || !A.modal || !A.modal.code) return toast('Não foi possível abrir a conversa deste amigo.');
      const link = inviteLink(A.modal.code), server = SERVERS.find((x) => x.id === A.modal.serverId) || curServer();
      const expiry = A.modal.expiresAt || (Date.now() + 3600000);
      const inviteMessage = '::server-invite::' + JSON.stringify({ code: A.modal.code, serverId: A.modal.serverId, serverName: server ? server.name : 'Servidor', expiresAt: expiry });
      sendTo(friend.dm, inviteMessage)
        .then(() => toast('Convite enviado para ' + friend.name))
        .catch((e) => toast(errText(e)));
      return true;
    }
    case 'invite-edit': {
      const m = A.modal; if (!m || m.type !== 'invite') return true;
      A.modal = Object.assign({}, m, { type: 'invite-settings', expiration: '720', maxUses: 'unlimited', temporary: false, busy: false, err: '' });
      render(); return true;
    }
    case 'invite-save-settings': {
      const m = A.modal; if (!m || m.type !== 'invite-settings') return true;
      m.mode = 'settings'; m.type = 'invite'; m.busy = false; m.code = '';
      generateInvite().then(() => { if (A.modal === m) { m.type = 'invite'; m.expiresAt = m.expiration === 'never' ? null : Date.now() + Number(m.expiration) * 3600000; render(); } });
      return true;
    }
    case 'invite-join': {
      const code = inviteCode(el.dataset.code || '');
      if (!code) return toast('Este convite é inválido.');
      rpc('join_server_with_invite', { p_code: code }).then(async (result) => {
        if (!result || !result.server_id) throw new Error('invalid_invite');
        await enterCommunity(result.server_id,result);
      }).catch((e) => toast(/invalid_invite/i.test(errText(e)) ? 'Este convite expirou ou não está mais disponível.' : errText(e)));
      return true;
    }
    case 'invite-generate': generateInvite(); return true;
    case 'invite-regenerate': if (A.modal) { A.modal.code = ''; generateInvite(); } return true;
    case 'invite-temporary': if (A.modal) { A.modal.temporary = !A.modal.temporary; render(); } return true;
    case 'modal-copy': {
      const link = inviteLink(A.modal ? A.modal.code : '');
      const fallback = () => { const i = document.getElementById('mf-link'); if (i) { i.focus(); i.select(); } toast('Selecione o link e copie'); };
      try { navigator.clipboard.writeText(link).then(() => toast('Link copiado'), fallback); } catch (e) { fallback(); }
      return true;
    }
    case 'sn-tpl': if (A.modal) { A.modal.tpl = el.dataset.k; A.modal.step = 'about'; render(); } return true;
    case 'sn-kind': if (A.modal) { A.modal.kind = el.dataset.k || ''; A.modal.step = 'name'; if (!A.modal.name) A.modal.name = 'Servidor de ' + displayName(); render(); focusModal(); } return true;
    case 'sn-icon': $root.querySelector('#sn-icon-file')?.click(); return true;
    case 'sn-clear': selectCreationIcon(A.modal,null); return true;
    case 'sn-back': if (A.modal && !A.modal.busy) { const m = A.modal; m.err = ''; m.step = m.step === 'name' ? 'about' : 'start'; render(); } return true;
    case 'qs-go': {
      const k = el.dataset.k, id = el.dataset.id; A.modal = null;
      if (k === 'dm') { friendAct('dm', id, '', true); return true; }
      if (k === 'srv') selectServer(id);
      else { A.server = el.dataset.sid; A.channel = id; A.view = 'server'; A.panel = null; }
      render({ scroll: true }); return true;
    }
    case 'm-pub': if (A.modal) { A.modal.pub = !A.modal.pub; render(); focusModal(); } return true;
    case 'explore-join': { const m = A.modal; if (!m || m.busy) return true; m.busy = true; m.err = ''; render(); const id = el.dataset.id; rpc('join_public_server', { p_server: id }).then(async () => { await enterCommunity(id); }).catch((e) => { m.busy = false; m.err = errText(e); if (A.modal === m) render(); }); return true; }
    case 'profile-connection-toggle': {
      const m = A.modal;
      if (m && m.type === 'profile') {
        const provider = String(el.dataset.provider || '');
        m.expandedConnectionProvider = m.expandedConnectionProvider === provider ? '' : provider;
        render();
      }
      return true;
    }
    case 'profile': {
      const modal = A.modal = { type: 'profile', id: el.dataset.id, connections: [], connectionsLoading: true };
      render();
      loadProfileExternalConnections(modal);
      return true;
    }
    case 'edit-profile': A.modal = null; render(); if (window.SQ_PERFIL) window.SQ_PERFIL.open(); return true;
    case 'fr-add': friendAct('add', '', el.dataset.user); return true;
    case 'fr-accept': friendAct('accept', el.dataset.id); return true;
    case 'fr-decline': friendAct('decline', el.dataset.id); return true;
    case 'fr-remove': friendAct('remove', el.dataset.id); return true;
    case 'dm': friendAct('dm', el.dataset.id); return true;
    case 'dm-open': friendAct('dm', el.dataset.id, '', true); return true;
    case 'dmreq': { const w = A, ok = el.dataset.ok === '1', ch = el.dataset.ch; rpc('respond_dm_request', { p_channel: ch, p_accept: ok }).then(async () => { if (ok) { await loadWorld(() => {}); } else { if (A.channel === ch) { A.view = 'friends'; A.channel = null; } await loadWorld(() => {}); } if (A === w) { render(); toast(ok ? 'Solicitação aceita' : 'Solicitação recusada'); } }).catch((e) => toast(errText(e))); return true; }
    case 'mod': { const p = findPerson(el.dataset.id); if (p) { A.modal = { type: 'mod', k: el.dataset.k, id: p.id, name: p.name, err: '', busy: false }; render(); } return true; }
    case 'event-create':
      if (!curServer() || !serverCan('manage_events',curServer())) return true;
      A.modal={type:'events',view:'list',items:[],err:'',busy:false};
      return modalAct('event-new',el,ev);
    case 'events': { if (!curServer()) { toast('Abra um servidor para ver os eventos.'); return true; } const m = A.modal = { type: 'events', view: 'list', items: null, err: '', busy: false, evTitle: '', evPlace: '', evDesc: '', evWhen: '' }; render(); loadEvents(m); return true; }
    case 'event-read': {
      const m = A.modal, s = curServer();
      if (!s || m?.type !== 'events' || !m.notices?.length) return true;
      el.disabled = true;
      rpc('event_notices', {p_server:s.id, p_read:m.notices.map(n => n.id)}).then(rows => {
        if (A.modal === m) { m.notices = rows; render(); }
      }).catch(e => { el.disabled = false; toast(errText(e)); });
      return true;
    }
    case 'event-room': {
      const m=A.modal, s=curServer();
      const item=m?.type==='events' && m.items?.find(e=>e.id===el.dataset.id);
      if(!item?.roomId || !s?.voice.some(c=>c.id===item.roomId) || m.busy) return true;
      m.busy=true;
      rpc('event_rooms',{p_server:s.id}).then(rooms=>{
        if(A.modal!==m || curServer()?.id!==s.id) return;
        if(rooms[item.id]!==item.roomId){m.busy=false; m.err=ERRS.invalid_event_room; loadEvents(m); return;}
        A.modal=null; A.vpage=item.roomId; A.drawer=false; A.panel=null; render();
      }).catch(e=>{if(A.modal===m){m.busy=false; m.err=errText(e); render();}});
      return true;
    }
    case 'event-new':
    case 'event-edit': {
      const m = A.modal;
      if (m?.type !== 'events' || !serverCan('manage_events', curServer())) return true;
      const item = act === 'event-edit' ? m.items?.find(e => e.id === el.dataset.id) : null;
      if (act === 'event-edit' && !item) return true;
      const date = item && new Date(item.starts_at);
      const local = date ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
      Object.assign(m, {view: 'new', err: '', editEvent: item, evTitle: item?.title || '',
        evRoom:item?.linked?(item.roomId||'missing'):'', evPlace: item?.linked?'':item?.place || '', evDesc: item?.description || '', evWhen: local, originalWhen: local});
      render(); focusModal(); return true;
    }
    case 'event-attend':
    case 'event-int': {
      const m = A.modal, id = el.dataset.id;
      const item = m?.items?.find(e => e.id === id);
      if (m?.type !== 'events' || m.responding || !item) return true;
      m.responding = true;
      el.disabled = true;
      const request = act === 'event-attend'
        ? rpc('set_event_attendance', {p_event: id, p_going: !item.going})
        : rpc('toggle_event_interest', {p_event: id});
      request.then(() => { if (A.modal === m) return loadEvents(m); })
        .catch(e => toast(errText(e))).finally(() => { m.responding = false; el.disabled = false; });
      return true;
    }
    case 'event-calendar':
    case 'event-del': {
      const m = A.modal, event = m?.items?.find(item => item.id === el.dataset.id);
      if (m?.type !== 'events' || !event) return true;
      if (el.dataset.act === 'event-calendar') { downloadEvent(event); return true; }
      if (!serverCan('manage_events', curServer()) || m.deleting ||
          !window.confirm('Excluir “' + event.title + '”? Esta ação é permanente.')) return true;
      m.deleting = true;
      rpc('delete_event', { p_event: event.id }).then(() => {
        toast('Evento excluído');
        if (A.modal === m) return loadEvents(m);
      }).catch(e => toast(errText(e))).finally(() => { m.deleting = false; });
      return true;
    }
    case 'bans': { const s = curServer(); if (!s || !serverCan('ban_members', s)) return true; const m = A.modal = { type: 'bans', serverId: s.id, items: null, err: '', busy: false }; render(); rpc('list_bans', { p_server: s.id }).then((r) => { if (A.modal === m) { m.items = r || []; render(); } }).catch((e) => { if (A.modal === m) { m.items = []; m.err = errText(e); render(); } }); return true; }
    case 'cancel-unban':
      if (A.modal?.type === 'bans' && !A.modal.busy) { A.modal.confirmUnban = null; render(); }
      return true;
    case 'unban': {
      const m = A.modal, s = curServer();
      if (m?.type !== 'bans' || m.busy || !s || m.serverId !== s.id || !serverCan('ban_members', s) ||
          !m.items?.some(b => b.user_id === el.dataset.id)) return true;
      if (m.confirmUnban !== el.dataset.id) { m.confirmUnban = el.dataset.id; render(); return true; }
      m.confirmUnban = null; m.err = ''; m.busy = true; render(); rpc('unban_member', { p_server: s.id, p_user: el.dataset.id }).then(() => { m.items = (m.items || []).filter((b) => b.user_id !== el.dataset.id); m.busy = false; render(); toast('Pessoa desbanida'); }).catch((e) => { m.busy = false; m.err = errText(e); render(); }); return true; }
    case 'fr-unblock': friendAct('unblock', el.dataset.id); return true;
    case 'fr-block': { const p = findPerson(el.dataset.id); if (p) { A.modal = { type: 'block', id: p.id, name: p.name, err: '', busy: false }; render(); focusModal(); } return true; }
    case 'msg-edit': openMsgModal('edit', el); return true;
    case 'thread-open': openThread(el.dataset.id); return true;
    case 'rx-pick': A.rxPick = A.rxPick === el.dataset.id || String(A.rxPick) === el.dataset.id ? null : (isNaN(el.dataset.id) ? el.dataset.id : Number(el.dataset.id)); paintMsgs('keep'); return true;
    case 'rx': toggleRx(el.dataset.id, el.dataset.e); return true;
    case 'msg-del': openMsgModal('del', el); return true;
    default: return false;
  }
}

const esq = (t) => encodeURIComponent('*' + t.replace(/[*%,()\\]/g, ' ').trim() + '*');
function resRow(r) {
  const f = findPerson(r.author_id), srv = serverOfChan(r.channel_id);
  const ch = srv ? (srv.text.find((c) => c.id === r.channel_id) || {}).name : '';
  return `<button type="button" class="it res" data-act="goto-msg" data-ch="${r.channel_id}"><b>${esc(f ? f.name : 'Alguém')}${ch ? ' · #' + esc(ch) : ''} <small>${esc(msgTime(r.created_at))}</small></b><span>${esc(r.attachment_path && r.content === '📷 Imagem' ? '📷 Imagem' : r.content)}</span></button>`;
}
function searchPanelHTML() {
  const q = (A.sq || '').trim(), rs = A.sres;
  return `<div class="it"><input id="sq" class="sqin" type="text" placeholder="Buscar neste canal" maxlength="80" value="${esc(A.sq || '')}" data-app-bind="sq" autocomplete="off" aria-label="Buscar mensagens neste canal"></div>`
    + (q.length < 2 ? '<div class="it"><span>Digite pelo menos 2 letras.</span></div>' : rs == null ? '<div class="it"><span>Buscando…</span></div>' : rs.length ? rs.map(resRow).join('') : '<div class="it"><span>Nenhuma mensagem encontrada.</span></div>');
}
function mentionsPanelHTML() {
  const rs = A.mres;
  return rs == null ? skWrap(skRows(4, 34), 'Carregando') : rs.length ? rs.map(resRow).join('') : '<div class="it"><span>Ninguém mencionou você ainda.</span></div>';
}
let sqTimer = null;
function runSearch() {
  const q = (A.sq || '').trim(), key = curKey(), w = A;
  if (q.length < 2 || !key) { A.sres = null; return; }
  A.sres = null;
  sb('/rest/v1/messages?select=id,channel_id,author_id,content,created_at,attachment_path&' + (A.view === 'dm' && SPV('search_scope', 'selected') === 'all' ? 'channel_id=in.(' + A.friends.filter((f) => f.dm).map((f) => f.dm).join(',') + ')' : 'channel_id=eq.' + key) + '&content=ilike.' + esq(q) + '&order=id.desc&limit=30')
    .then((rows) => { if (A === w && A.sq.trim() === q) { A.sres = rows; if (A.panel === 'search') render(); } })
    .catch((e) => { if (A === w) { A.sres = []; toast(errText(e)); if (A.panel === 'search') render(); } });
}
function loadMentions() {
  const u = A.me && A.me.user, w = A; A.mres = null;
  if (!u) { A.mres = []; return; }
  sb('/rest/v1/messages?select=id,channel_id,author_id,content,created_at,attachment_path&content=ilike.' + esq('@' + u) + '&author_id=neq.' + myId() + '&order=id.desc&limit=20')
    .then((rows) => { if (A === w) { A.mres = rows.filter((r) => serverOfChan(r.channel_id) && mentionsMe(r.content) && !A.blocked.has(r.author_id)); if (A.panel === 'mentions') render(); } })
    .catch(() => { if (A === w) { A.mres = []; if (A.panel === 'mentions') render(); } });
}
/* ===================================================================
   NOVA CASCA (2026-11-21): barra de servidores + coluna + página central,
   como nas fotos da pessoa. Substitui o painel inicial e as telas antigas.
   =================================================================== */
Object.assign(D, {
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  inbox: '<path d="M4 13l2.2-6.4A2 2 0 0 1 8.1 5.2h7.8a2 2 0 0 1 1.9 1.4L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h4.5a2 2 0 0 0 2 2h3a2 2 0 0 0 2-2H20"/>',
  chevR: '<path d="m9 5 7 7-7 7"/>',
  spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  quest: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3.5v3M16 3.5v3"/>',
  shield: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6z"/>',
  badge: '<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4 7 21l5-2.5 5 2.5-1.6-7.6"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l3 4.5-3 4.5-3-4.5z"/>',
  sticker: '<path d="M20 12.5V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h5.5z"/><path d="M20 12.5h-4a3.5 3.5 0 0 0-3.5 3.5V20"/>',
  apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><path d="M16.75 13.5V20M13.5 16.75H20"/>',
  threads: '<path d="M5 9h10M5 15h6M9 4 7 20M15 4l-1.2 8"/><path d="M16 17h5M18.5 14.5v5"/>',
  camera: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/>',
  signal: '<path d="M5 18v-4M9 18V9M13 18V6M17 18v-7"/>',
  dots: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  popout: '<path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  camOff: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/><path d="M4 4l16 16"/>',
  screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M12 12V8m0 0-2.2 2.2M12 8l2.2 2.2"/>',
  party: '<path d="M4 20 8.5 8.5 15.5 15.5z"/><path d="M13 4v2.5M19 6.5l-1.8 1.8M20.5 12H18M16 3.5l.5 1.5"/>',
  hangup: '<path d="M3 14.5c5-4.4 13-4.4 18 0l-1.8 3-3.7-1.6v-2.4a11.5 11.5 0 0 0-7 0v2.4L4.8 17.5z"/>',
  volOff: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9l5 6M21 9l-5 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'
});
const PRES = { online: 'Disponível', idle: 'Ausente', dnd: 'Não perturbe', invisible: 'Invisível' };
const sdCls = (p) => { const s = p && p.presence; return s === 'idle' ? 'idle' : s === 'dnd' ? 'dnd' : (!p || s === 'invisible' || s === 'off' || !p.on) ? 'off' : 'on'; };
const xAv = (p, cls = '') => `<span class="xav ${cls}" style="background:${p.g}">${esc(p.ini)}<i class="sd ${sdCls(p)}"></i></span>`;
const SPV = (k, d) => { const v = window.SQ_SET ? window.SQ_SET.P(k) : undefined; return v === undefined || v === null ? d : v; };
const IMG_MASCOT = '<svg class="mascot" viewBox="0 0 120 100" aria-hidden="true"><defs><linearGradient id="mg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D9CDF2"/><stop offset="1" stop-color="#9D8CCF"/></linearGradient></defs><ellipse cx="60" cy="92" rx="34" ry="6" fill="rgba(29,29,34,.08)"/><rect x="26" y="22" width="68" height="64" rx="20" fill="url(#mg1)"/><path d="M30 44a30 30 0 0 1 60 0" fill="none" stroke="#44444C" stroke-width="5" stroke-linecap="round"/><rect x="20" y="40" width="10" height="20" rx="5" fill="#44444C"/><rect x="90" y="40" width="10" height="20" rx="5" fill="#44444C"/><circle cx="47" cy="56" r="5" fill="#1D1D22"/><circle cx="73" cy="56" r="5" fill="#1D1D22"/><path d="M50 70q10 8 20 0" fill="none" stroke="#1D1D22" stroke-width="3.5" stroke-linecap="round"/><path d="M60 22V10" stroke="#44444C" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="8" r="5" fill="#E897AB"/></svg>';
const ILLUS = '<svg viewBox="0 0 180 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="il1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B9CCF4"/><stop offset=".55" stop-color="#DCD3F3"/><stop offset="1" stop-color="#F6D3DE"/></linearGradient><linearGradient id="il2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D79BB0"/><stop offset="1" stop-color="#A9809F"/></linearGradient></defs><rect width="180" height="360" fill="url(#il1)"/><g fill="#fff" opacity=".85"><ellipse cx="40" cy="60" rx="30" ry="9"/><ellipse cx="64" cy="54" rx="20" ry="8"/><ellipse cx="140" cy="100" rx="34" ry="9"/><ellipse cx="118" cy="94" rx="18" ry="7"/></g><path d="M0 230 L48 170 L84 210 L120 150 L180 220 V360 H0z" fill="url(#il2)" opacity=".75"/><path d="M0 270 C40 240 70 300 110 270 S160 250 180 262 V360 H0z" fill="#CBA3BE"/><path d="M0 310 C50 290 90 330 140 306 S170 300 180 304 V360 H0z" fill="#9FC8B0"/><rect x="38" y="196" width="3.5" height="74" rx="1.7" fill="#5A5A66"/><path d="M41 198l34 10-34 14z" fill="#9D8CCF"/><path d="M118 292l22-34 22 34z" fill="#F3D9B0"/><path d="M140 258v34" stroke="#C9A06A" stroke-width="2"/><circle cx="96" cy="300" r="9" fill="#E897AB" opacity=".9"/><circle cx="76" cy="308" r="6" fill="#B79BDB" opacity=".9"/></svg>';
const TPLS = [['games', 'Jogos', '🎮'], ['friends', 'Amigos', '💗'], ['study', 'Grupo de estudos', '📚'], ['school', 'Clube escolar', '🏫'], ['art', 'Artes e criação', '🎨'], ['local', 'Comunidade local', '🏘️']];

/* ---- presença (Disponível / Ausente / Não perturbe / Invisível) ---- */
async function setPresence(s, ms) {
  if (!A || !A.me || !PRES[s]) return;
  const before = A.me.presence || 'online';
  A.me.presence = s; A.pop = null;
  store.set('sq.pres.' + myId(), ms ? { until: Date.now() + ms } : null);
  render();
  try { await rpc('set_my_presence', { p_status: s }); toast('Status: ' + PRES[s]); }
  catch (e) { if (A && A.me) { A.me.presence = before; render(); } toast(errText(e)); }
}
function presenceExpire() {
  if (!A || !A.me || (A.me.presence || 'online') === 'online') return;
  const u = store.get('sq.pres.' + myId());
  if (u && u.until && Date.now() > u.until) setPresence('online', 0);
}
async function loadDevs() {
  const w = A; if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) { A.devs = { in: [], out: [] }; return; }
  try {
    const l = await navigator.mediaDevices.enumerateDevices();
    if (A !== w) return;
    const mk = (k) => l.filter((d) => d.kind === k && d.deviceId !== 'default' && d.deviceId !== 'communications').map((d, i) => ({ id: d.deviceId, label: d.label || (k === 'audioinput' ? 'Microfone ' : 'Alto-falante ') + (i + 1) }));
    w.devs = { in: mk('audioinput'), out: mk('audiooutput') };
  } catch (e) { w.devs = { in: [], out: [] }; }
  if (A === w && A.pop && (A.pop.k === 'mic' || A.pop.k === 'head')) render();
}
const devLabel = (kind, id) => { const l = (A.devs && A.devs[kind]) || []; const d = l.find((x) => x.id === id); return !id || id === 'default' ? 'Padrão' : d ? d.label : 'Padrão'; };
const PROFS = { isolation: 'Isolamento de voz', studio: 'Estúdio', custom: 'Personalizado' };
const sliderHTML = (k, v) => `<input type="range" class="xr" min="0" max="100" step="1" value="${v}" data-pv="${k}" style="--v:${v}%" aria-label="${k === 'in_vol' ? 'Volume de entrada' : 'Volume de saída'}">`;

/* ---- peças da casca ---- */
function railHTML() {
  const home = ['friends', 'dm', 'official', 'shop', 'quests', 'plus'].includes(A.view);
  return `<nav class="x-rail" data-scroll-key="server-rail" aria-label="Servidores">
  <button type="button" class="rt home${home ? ' on' : ''}" data-act="go-home" aria-label="Mensagens diretas" title="Mensagens diretas">${logoMark(22)}${anyUnread() ? '<i class="udot"></i>' : ''}</button>
  <i class="rsep" aria-hidden="true"></i>
  ${railServers().map((s) => { const on = A.view === 'server' && A.server === s.id; return `<button type="button" class="rt${on ? ' on' : ''}${SPV('fav_servers', false) && favSrv(s.id) ? ' fav' : ''}" data-act="srv-open" data-id="${s.id}" aria-label="${esc(s.name)}" aria-pressed="${on}" title="${esc(s.name)}" style="background:${esc(s.tile)}">${s.iconPath ? `<img src="${esc(serverAssetUrl(s.iconPath))}" alt="" loading="lazy" decoding="async">` : esc(s.ini)}</button>`; }).join('')}
  <button type="button" class="rt act" data-act="srv-new" aria-label="Criar ou entrar em um servidor" title="Adicionar um servidor">${ic(D.plus, 22, '#1B6B47', 2)}</button>
  <button type="button" class="rt act" data-act="srv-explore" aria-label="Explorar servidores públicos" title="Explorar servidores públicos">${ic(D.compass, 22, '#1B6B47', 1.8)}</button>
  ${window.squareDesktop ? '' : `<button type="button" class="rt act" data-act="get-app" aria-label="Baixar o app para computador" title="Baixar o app para computador">${ic(D.download, 22, '#1B6B47', 1.8)}</button>`}
</nav>`;
}
function dmColHTML() {
  const v = A.view;
  const nav = (act, icon, label, on, extra = '') => `<button type="button" class="cn${on ? ' on' : ''}" data-act="${act}">${ic(icon, 22, '#33333A', 1.6)}<span>${label}</span>${extra}</button>`;
  const row = (f) => { const on = v === 'dm' && f.dm === A.channel; return `<button type="button" class="dmr${on ? ' on' : ''}" data-act="dm-open" data-id="${f.id}" aria-current="${on}">${xAv(f, 'sm')}<span class="tx"><b>${esc(f.name)}</b></span>${udot(f.dm)}</button>`; };
  return `<button type="button" class="qfind" data-act="qs-open">Encontre ou comece uma conversa</button>
  <div class="cnav">${nav('go-home', D.users, 'Amigos', v === 'friends')}${nav('go-plus', D.spark, 'Turbo', v === 'plus')}${nav('go-shop', D.grid, 'Loja', v === 'shop')}${nav('go-quests', D.quest, 'Missões', v === 'quests', '<em class="xnb">NOVO</em>')}${S.session && S.session.user && String(S.session.user.email || '').toLowerCase() === 'alexsnowthh22@gmail.com' ? '<button type="button" class="cn" data-act="admin-open">' + ic(D.gear, 18, 'currentColor', 2) + '<span>Administração</span></button>' : ''}</div>
  <hr class="chr0">
  <div class="dmh"><span>Mensagens diretas</span><button type="button" class="hov sq" data-act="add-tab" aria-label="Criar mensagem direta" title="Criar mensagem direta">${ic(D.plus, 16, '#55555F', 2)}</button></div>
  <button type="button" class="dmr${v === 'official' ? ' on' : ''}" data-act="go-official" aria-current="${v === 'official'}"><span class="xav sm sqo">${logoMark(16)}</span><span class="tx"><b>Shiqi <u class="ofi">${ic(D.check, 10, '#fff', 3.2)}OFICIAL</u></b><small>Mensagem Oficial da Shiqi</small></span></button>
  ${A.friends.filter((f) => f.dm).concat(A.dmOther || []).map(row).join('')}
  ${(A.dmReq || []).length ? `<div class="dmh"><span>Solicitações de mensagens (${A.dmReq.length})</span></div>${A.dmReq.map((f) => `<div class="dmrq"><button type="button" class="dmr${v === 'dm' && f.dm === A.channel ? ' on' : ''}" data-act="dm-open" data-id="${f.id}">${xAv(f, 'sm')}<span class="tx"><b>${esc(f.name)}</b><small>quer te enviar mensagem</small></span></button><span class="dmrb"><button type="button" class="hov sq" data-act="dmreq" data-ch="${f.dm}" data-ok="1" aria-label="Aceitar solicitação de ${esc(f.name)}" title="Aceitar">${ic(D.check, 16, '#1B6B47', 2.4)}</button><button type="button" class="hov sq" data-act="dmreq" data-ch="${f.dm}" data-ok="0" aria-label="Recusar solicitação de ${esc(f.name)}" title="Recusar">${ic(D.x || D.close || D.plus, 16, '#B3261E', 2.4)}</button></span></div>`).join('')}` : ''}`;
}
function srvColHTML(s) {
  const cs = A.csec;
  const plus = (label, kind, category='') => (serverCan('manage_channels',s) ? `<button type="button" class="hov sq" data-act="modal-open" data-k="chan" data-kind="${kind}" data-category="${esc(category)}" aria-label="${esc(label)}" title="${esc(label)}">${ic(D.plus, 16, '#55555F', 2)}</button>` : '');
  const sec = (key, label, kind, add) => `<div class="sech"><button type="button" class="sect" data-act="csec" data-k="${key}" aria-expanded="${!cs[key]}">${label}${ic(cs[key] ? D.chevR : D.down, 12, '#55555F', 2.4)}</button>${plus(add, kind)}</div>`;
  const nav = (act, icon, label, extra = '') => `<button type="button" class="cn" data-act="${act}" ${extra}>${ic(icon, 20, '#33333A', 1.6)}<span>${label}</span></button>`;
  const channelList = (kind) => {
    const list = kind === 'text' ? s.text : s.voice;
    const buckets = [{ id: null, name: 'Sem categoria' }].concat(s.categories || []);
    return buckets.map((cat) => {
      const channels = list.filter((c) => (c.category_id || null) === cat.id);
      if (!channels.length && (cat.id === null || kind === 'voice')) return '';
      const heading = cat.id ? `<div class="srv-category-label"><span title="${esc(cat.description || cat.name)}">${esc(cat.icon || '')} ${esc(cat.name)}</span>${plus('Criar canal em '+cat.name,kind,cat.id)}${serverCan('manage_channels', s) ? `<button type="button" class="hov sq" data-act="channel-permissions" data-scope="category" data-id="${cat.id}" aria-label="Permissões da categoria ${esc(cat.name)}" title="Permissões da categoria">${ic(D.gear, 14, '#55555F', 1.7)}</button>` : ''}</div>` : '';
      const rows = channels.map((c) => {
        if (kind === 'text') {
          const on = A.channel === c.id;
          return `<div class="chr${on ? ' on' : ''}"><button type="button" class="chn" data-act="chan" data-id="${c.id}" aria-current="${on}">${c.icon ? `<b class="ch-symbol">${esc(c.icon)}</b>` : ic(D.hash, 18, '#55555F', 1.9)}<span title="${esc(c.description || c.name)}">${esc(c.name)}</span></button><span class="chx"><button type="button" class="hov" data-act="nav" data-k="invite" aria-label="Convidar pessoas" title="Convidar pessoas">${ic(D.userPlus, 15, '#33333A', 1.8)}</button><button type="button" class="hov" data-act="channel-permissions" data-scope="channel" data-id="${c.id}" aria-label="Configurar canal ${esc(c.name)}" title="Configurar canal">${ic(D.gear, 15, '#33333A', 1.7)}</button></span></div>`;
        }
        const on = A.voice === c.id;
        return `<div class="xvg"><div class="chr${on ? ' on' : ''}"><button type="button" class="chn" data-act="vjoin" data-id="${c.id}" aria-label="${on ? 'Abrir a chamada em ' : 'Entrar em '}${esc(c.name)}">${c.icon ? `<b class="ch-symbol">${esc(c.icon)}</b>` : ic(D.volume, 18, on ? '#1F9D63' : '#55555F', 1.8)}<span title="${esc(c.description || c.name)}">${esc(c.name)}</span></button>${on ? `<span class="vtm" id="vtm">${vclock()}</span>` : ''}<span class="chx"><button type="button" class="hov" data-act="vinvite" data-id="${c.id}" aria-label="Convidar pessoas para ${esc(c.name)}" title="Convidar">${ic(D.userPlus, 15, '#33333A', 1.8)}</button><button type="button" class="hov" data-act="channel-permissions" data-scope="channel" data-id="${c.id}" aria-label="Configurar canal ${esc(c.name)}" title="Configurar canal">${ic(D.gear, 15, '#33333A', 1.7)}</button></span></div>${voiceRoster(c.id).map((u) => { const p = voicePerson(s, u), st = A.vst[u] || {}; const media = `${st.v ? liveBadgeHTML(liveViewerCount(u, st)) : ''}`; const remoteSession = u === myId() && !(VC && VC.ch === c.id); return `<div class="xvu" data-voice-user="${esc(u)}">${voiceAvatarHTML(p, 'xav xs')}<span class="xvu-name">${esc(remoteSession ? 'Você · outro dispositivo' : p.name)}</span>${media}</div>`; }).join('')}</div>`;
      }).join('');
      return heading + rows;
    }).join('');
  };
  const menu = A.pop && A.pop.k === 'srv' ? `<div class="pop smenu" data-scroll-key="server-menu" role="menu">
    ${serverCan('manage_invites', s) ? '<button type="button" class="pi" data-act="nav" data-k="invite">Convidar para o servidor' + ic(D.userPlus, 16) + '</button>' : ''}
    ${serverCan('moderate_members',s)?`<button type="button" class="pi" data-act="moderation-center">${ic(D.shield,16)}Central de moderação</button>`:''}
    <button type="button" class="pi" data-act="my-notices">${ic(D.bell,16)}Meus avisos</button>
    ${serverCan('manage_server', s) ? `<button type="button" class="pi" data-act="server-settings" >${ic(D.gear, 16)}Config. do servidor</button>` : serverCan('manage_invites', s) ? `<button type="button" class="pi" data-act="server-settings">${ic(D.mail,16)}Gerenciar convites</button>` : ''}
    ${serverCan('manage_roles', s) ? `<button type="button" class="pi" data-act="server-roles">${ic(D.users, 16)}Cargos e permissões</button>` : ''}
    ${serverCan('view_audit_log', s) ? `<button type="button" class="pi" data-act="audit-log">${ic(D.shield, 16)}Registro de auditoria</button>` : ''}
    ${serverCan('manage_channels', s) ? `<div class="psep"></div><button type="button" class="pi" data-act="modal-open" data-k="chan" data-kind="text">${ic(D.plus, 16)}Criar canal</button><button type="button" class="pi" data-act="category-create">${ic(D.plus, 16)}Criar categoria</button>` : ''}
    ${serverCan('manage_events', s) ? `<button type="button" class="pi" data-act="event-create">${ic(D.calendar, 16)}Criar evento</button>` : ''}
    ${serverCan('manage_server',s) ? `<button type="button" class="pi" data-act="settings-shortcut" data-section="directory">${ic(D.apps, 16)}Diretório de Apps</button><div class="psep"></div>` : ''}<button type="button" class="pi" data-act="server-notifications">${ic(D.calendar, 16)}Config. de notificação</button><button type="button" class="pi" data-act="server-privacy">${ic(D.shield, 16)}Config. de privacidade</button>
    ${serverCan('ban_members', s) ? `<button type="button" class="pi" data-act="bans">${ic(D.shield, 16)}Ver banidos</button>` : ''}
    ${SPV('dev_mode', false) ? `<button type="button" class="pi" data-act="copy-id" data-id="${esc(s.id)}">Copiar ID do servidor${ic(D.hash || D.plus, 16)}</button>` : ''}
    ${SPV('fav_servers', false) ? `<button type="button" class="pi" data-act="fav-srv" data-id="${esc(s.id)}">${favSrv(s.id) ? 'Remover dos favoritos' : 'Favoritar servidor'}${ic(D.pin || D.plus, 16)}</button>` : ''}
  </div>` : '';
  return `<div class="srvh"><button type="button" class="srvn" data-act="srvmenu" aria-haspopup="true" aria-expanded="${!!menu}"><span>${esc(s.name)}</span>${ic(D.down, 14, '#33333A', 2.2)}</button>${serverCan('manage_invites', s) ? '<button type="button" class="hov sq" data-act="nav" data-k="invite" aria-label="Convidar pessoas" title="Convidar pessoas">' + ic(D.userPlus, 18, '#33333A', 1.7) + '</button>' : ''}${menu}</div>
  <div class="cnav">${s.verification?.pending?nav('verification-open',D.shield,'Verificação pendente'):''}${s.policy?nav('rules-open',D.shield,s.policy.pending?'Aceitar regras':'Regras do servidor'):''}${communityLinks(s)}${nav('events', D.calendar, 'Eventos')}${nav('open-boost', D.shield, 'Impulsos de servidor')}</div>
  <hr class="chr0">
  ${sec('text', 'Canais de Texto', 'text', 'Adicionar canal de texto')}
  ${cs.text ? '' : channelList('text')}
  ${sec('voice', 'Canais de Voz', 'voice', 'Adicionar canal de voz')}
  ${cs.voice ? '' : channelList('voice')}`;
}
function userPopHTML() {
  const me = A.me || {}, sub = A.pop.sub || '', pr = me.presence || 'online';
  const durs = (s) => `<div class="fly fly2" data-scroll-key="user-status-duration-${s}">${[['Por 15 minutos', 900000], ['Por 1 hora', 3600000], ['Por 3 horas', 10800000], ['Por 8 horas', 28800000], ['Por 24 horas', 86400000], ['Até eu mudar', 0]].map((d) => `<button type="button" class="pi" data-act="status-set" data-s="${s}" data-ms="${d[1]}">${d[0]}</button>`).join('')}</div>`;
  const sti = (s, label, desc, dot) => `<div class="pi-w"><button type="button" class="pi st${pr === s ? ' cur' : ''}" data-act="status-set" data-s="${s}" data-ms="0"><i class="sd ${dot} stat"></i><span class="tx"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</span>${s === 'online' ? '' : ic(D.chevR, 14, '#55555F', 2.2)}</button>${s === 'online' ? '' : durs(s)}</div>`;
  const statusFly = `<div class="fly" data-scroll-key="user-status-options" role="menu">${sti('online', 'Disponível', '', 'on')}${sti('idle', 'Ausente', '', 'idle')}${sti('dnd', 'Não perturbe', 'Você não receberá notificação na área de trabalho', 'dnd')}${sti('invisible', 'Invisível', 'Você vai aparecer Off-line', 'off')}</div>`;
  const ptsFly = `<div class="fly pts" data-scroll-key="user-points-options"><div class="ptsh">${ic(D.coin, 30, '#7B6BB5', 1.6)}<b>0</b></div><div class="ptst"><small>Desafios ativos</small><button type="button" class="tagx" data-act="toast-soon" data-msg="O Benefícios Turbo adicionais chegam em breve">Desbloquear 1.2x</button></div>
    <button type="button" class="ch2" data-act="go-shop"><span class="ci">${ic(D.grid, 18, '#fff', 1.8)}</span><span class="tx"><b>Compre um item da loja</b><small>Ganhe 2000 Pontos</small></span>${ic(D.chevR, 14, '#55555F', 2.2)}</button>
    <button type="button" class="ch2" data-act="go-shop"><span class="ci">${ic(D.heart, 18, '#fff', 1.8)}</span><span class="tx"><b>Adicione um item à lista de desejos</b><small>Ganhe 150 Pontos</small></span>${ic(D.chevR, 14, '#55555F', 2.2)}</button>
    <div class="ptsb"><button type="button" class="mbtn ghost sm" data-act="go-quests">${ic(D.quest, 16, '#1D1D22', 1.8)}Missões</button><button type="button" class="mbtn ghost sm" data-act="go-shop">${ic(D.grid, 16, '#1D1D22', 1.8)}Loja</button></div>
    <small class="ptsf">Pontos resgatados no total • <a href="#" data-act="soon" data-msg="A central de ajuda abre pelo ? no topo">Precisa de ajuda?</a></small></div>`;
  const acctFly = `<div class="fly" data-scroll-key="user-account-options" role="menu"><div class="pi cur2">${xAv(me, 'xs')}<span class="tx"><b>${esc(me.user || displayName())}</b></span>${ic(D.check, 16, '#4B4BC8', 2.6)}</div><button type="button" class="pi" data-act="open-settings" data-p="account"><span class="tx"><b>Gerenciar contas</b></span></button></div>`;
  const row = (key, icon, label, fly, lead) => `<div class="pi-w"><button type="button" class="pi" data-act="pop-sub" data-sub="${key}" aria-expanded="${sub === key}">${lead || ic(icon, 18, '#33333A', 1.7)}<span class="tx"><b>${label}</b></span>${ic(D.chevR, 14, '#55555F', 2.2)}</button>${sub === key ? fly : ''}</div>`;
  return `<div class="pop upop" data-scroll-key="user-menu" role="menu" aria-label="Seu perfil">
  <div class="ubanner" style="background:${esc(me.accent || '#9D8CCF')}"></div>
  <div class="uav"><button type="button" class="uav-profile" data-act="profile" data-id="${esc(myId())}" aria-label="Visualizar meu perfil" title="Visualizar meu perfil">${xAv(me, 'xl')}</button><button type="button" class="think" data-act="edit-profile">${ic(D.plus, 14, '#33333A', 2)}<span>${me.status ? esc(me.status) : 'O que você tem lido?'}</span></button></div>
  <div class="uname"><b>${esc(displayName())}</b><small>${esc(me.user || '')}</small></div>
  <div class="pgrp"><button type="button" class="pi" data-act="edit-profile">${ic(D.edit, 18, '#33333A', 1.7)}<span class="tx"><b>Editar perfil</b></span></button>
    <button type="button" class="pi" data-act="mod-inbox">${ic(D.bell,18)}<span class="tx"><b>Avisos de moderação</b></span><span class="notice-count">${unreadCount()||''}</span></button>
    <button type="button" class="pi" data-act="my-appeals" >${ic(D.shield,18)}<span class="tx"><b>Minhas penalidades</b></span></button>
    ${row('status', 0, PRES[pr], statusFly, `<i class="sd ${sdCls(me)} stat"></i>`)}
    <button type="button" class="pi" data-act="toast-soon" data-msg="As insígnias chegam em breve">${ic(D.badge, 18, '#33333A', 1.7)}<span class="tx"><b>Insígnias</b></span></button>
    ${row('pts', D.coin, '0 Pontos', ptsFly)}</div>
  <div class="pgrp">${row('acct', D.user, 'Mudar de conta', acctFly)}</div></div>`;
}
function micPopHTML() {
  const sub = A.pop.sub || '', dev = SPV('in_device', 'default'), prof = SPV('input_profile', 'custom'), vol = SPV('in_vol', 100);
  const l = (A.devs && A.devs.in) || [];
  const fly = sub === 'indev' ? `<div class="fly" data-scroll-key="microphone-device-options"><button type="button" class="pi${dev === 'default' ? ' cur' : ''}" data-act="pop-dev" data-k="in_device" data-id="default"><span class="tx"><b>Padrão</b></span></button>${l.map((d) => `<button type="button" class="pi${dev === d.id ? ' cur' : ''}" data-act="pop-dev" data-k="in_device" data-id="${esc(d.id)}"><span class="tx"><b>${esc(d.label)}</b></span></button>`).join('')}</div>`
    : sub === 'inprof' ? `<div class="fly" data-scroll-key="microphone-profile-options">${Object.keys(PROFS).map((k) => `<button type="button" class="pi${prof === k ? ' cur' : ''}" data-act="pop-dev" data-k="input_profile" data-id="${k}"><span class="tx"><b>${PROFS[k]}</b></span></button>`).join('')}</div>` : '';
  return `<div class="pop dpop mic" data-scroll-key="microphone-menu" role="menu" aria-label="Opções do microfone">
  <div class="pi-w"><button type="button" class="pi two" data-act="pop-sub" data-sub="indev"><span class="tx"><b>Dispositivo de entrada</b><small>${esc(devLabel('in', dev))}</small></span>${ic(D.chevR, 14, '#55555F', 2.2)}</button>${sub === 'indev' ? fly : ''}</div>
  <div class="pi-w"><button type="button" class="pi two" data-act="pop-sub" data-sub="inprof"><span class="tx"><b>Perfil de entrada</b><small>${PROFS[prof] || 'Personalizado'}</small></span>${ic(D.chevR, 14, '#55555F', 2.2)}</button>${sub === 'inprof' ? fly : ''}</div>
  <hr class="chr0"><div class="vol"><b>Volume de entrada</b>${sliderHTML('in_vol', vol)}</div><hr class="chr0">
  <button type="button" class="pi" data-act="open-settings" data-p="voice">${ic(D.gear, 18, '#33333A', 1.7)}<span class="tx"><b>Configurações de voz</b></span></button></div>`;
}
function headPopHTML() {
  const sub = A.pop.sub || '', dev = SPV('out_device', 'default'), vol = SPV('out_vol', 100);
  const l = (A.devs && A.devs.out) || [];
  const fly = sub === 'outdev' ? `<div class="fly" data-scroll-key="audio-device-options"><button type="button" class="pi${dev === 'default' ? ' cur' : ''}" data-act="pop-dev" data-k="out_device" data-id="default"><span class="tx"><b>Padrão</b></span></button>${l.map((d) => `<button type="button" class="pi${dev === d.id ? ' cur' : ''}" data-act="pop-dev" data-k="out_device" data-id="${esc(d.id)}"><span class="tx"><b>${esc(d.label)}</b></span></button>`).join('')}</div>` : '';
  return `<div class="pop dpop head" data-scroll-key="audio-menu" role="menu" aria-label="Opções do áudio">
  <div class="pi-w"><button type="button" class="pi two" data-act="pop-sub" data-sub="outdev"><span class="tx"><b>Dispositivo de saída</b><small>${esc(devLabel('out', dev))}</small></span>${ic(D.chevR, 14, '#55555F', 2.2)}</button>${sub === 'outdev' ? fly : ''}</div>
  <hr class="chr0"><div class="vol"><b>Volume de saída</b>${sliderHTML('out_vol', vol)}</div><hr class="chr0">
  <button type="button" class="pi" data-act="open-settings" data-p="voice">${ic(D.gear, 18, '#33333A', 1.7)}<span class="tx"><b>Configurações de voz</b></span></button></div>`;
}
function ubarHTML() {
  const me = A.me || {}, name = displayName(), pr = me.presence || 'online', pk = A.pop ? A.pop.k : '';
  const micOff = A.muted || A.deafened;
  return `${voiceBarHTML()}<div class="x-ub">
  ${pk === 'user' ? userPopHTML() : pk === 'mic' ? micPopHTML() : pk === 'head' ? headPopHTML() : ''}
  <button type="button" class="ub-me" data-act="pop" data-k="user" aria-haspopup="true" aria-expanded="${pk === 'user'}" aria-label="Seu perfil: ${esc(name)}"><span class="notice-count" aria-live="polite">${unreadCount()||''}</span>${xAv(Object.assign({ g: meBg(), ini: meIni(name), on: true }, me), 'sm')}<span class="tx"><b>${esc(name)}</b><small class="s1">${PRES[pr]}</small><small class="s2">${esc(me.user || '')}</small></span></button>
  <div class="ug${micOff ? ' off' : ''}"><button type="button" class="ugb" data-act="mute" aria-label="${micOff ? 'Ativar microfone' : 'Silenciar microfone'}" aria-pressed="${micOff}">${micOff ? ic(D.micOff, 20, '#B3261E', 1.9) : ic(D.mic, 20, '#33333A', 1.7)}</button><button type="button" class="ugc" data-act="pop" data-k="mic" aria-label="Opções do microfone" aria-expanded="${pk === 'mic'}">${ic(pk === 'mic' ? D.up : D.down, 12, '#33333A', 2.4)}</button></div>
  <div class="ug${A.deafened ? ' off' : ''}"><button type="button" class="ugb" data-act="deaf" aria-label="${A.deafened ? 'Ativar áudio' : 'Desativar áudio'}" aria-pressed="${A.deafened}">${A.deafened ? ic(D.head + '<path d="M4 4l16 16"/>', 20, '#B3261E', 1.9) : ic(D.head, 20, '#33333A', 1.7)}</button><button type="button" class="ugc" data-act="pop" data-k="head" aria-label="Opções do áudio" aria-expanded="${pk === 'head'}">${ic(pk === 'head' ? D.up : D.down, 12, '#33333A', 2.4)}</button></div>
  <button type="button" class="hov ugg" data-act="settings" aria-label="Configurações" title="Configurações">${ic(D.gear, 20, '#33333A', 1.6)}</button></div>`;
}
function leftHTML() {
  const srv = A.view === 'server' ? curServer() : null;
  return `<div class="x-left${A.drawer ? ' open' : ''}">
  <div class="x-lt">${railHTML()}<aside class="x-col" aria-label="${srv ? 'Canais do servidor' : 'Mensagens diretas'}"><div class="x-cs" id="sscroll" data-scroll-key="channel-navigation">${A.world === 'loading' ? skWrap(`<div style="padding:12px 10px">${skRows(7, 32)}</div>`) : srv ? srvColHTML(srv) : dmColHTML()}</div></aside></div>
  <div class="x-ubw">${ubarHTML()}</div></div>${A.drawer ? '<button type="button" class="x-bk" data-act="drawer" aria-label="Fechar menu"></button>' : ''}`;
}
function titlebarHTML() {
  const v = A.view, srv = v === 'server' ? curServer() : null, peer = v === 'dm' ? dmPeer(A.channel) : null;
  const t = srv ? [D.hash, srv.name] : peer ? [D.at, peer.name] : v === 'official' ? [D.bubble, 'Shiqi'] : v === 'shop' ? [D.grid, 'Loja'] : v === 'quests' ? [D.quest, 'Missões'] : v === 'plus' ? [D.spark, 'Turbo'] : [D.users, 'Amigos'];
  const n = A.incoming.length;
  return `<header class="x-tb"><button type="button" class="hov x-burger" data-act="drawer" aria-label="Abrir menu">${ic(D.menu, 20, '#33333A', 1.8)}</button><span class="x-tt">${ic(t[0], 15, '#33333A', 1.9)}<span>${esc(t[1])}</span></span><span class="x-ti"><button type="button" class="hov" data-act="nav" data-k="notif" aria-label="Caixa de entrada" title="Caixa de entrada">${ic(D.inbox, 18, '#33333A', 1.8)}${n ? '<i class="udot"></i>' : ''}</button><a class="hov" href="/ajuda" target="_blank" rel="noopener" aria-label="Central de ajuda" title="Central de ajuda">${ic(D.help, 18, '#33333A', 1.8)}</a></span></header>`;
}

/* ---- página Amigos ---- */
function flistHTML() {
  const q = (A.gq || '').trim().toLowerCase();
  const base = A.ftab === 'online' ? A.friends.filter((p) => p.on) : A.friends;
  const list = base.filter((p) => !q || p.name.toLowerCase().indexOf(q) !== -1 || (p.user || '').toLowerCase().indexOf(q) !== -1);
  const title = `<h2 class="fcount">${A.ftab === 'online' ? 'Disponível' : 'Todos os amigos'} — ${base.length}</h2>`;
  if (!list.length) return title + `<div class="fempty">${q ? 'Nenhum amigo encontrado.' : A.ftab === 'online' ? 'Ninguém está disponível agora.' : 'Você ainda não tem amigos.'}${A.friends.length || q ? '' : '<div class="hcta"><button type="button" class="mbtn sm" data-act="add-tab">Adicionar amigo</button></div>'}</div>`;
  return title + list.map((p) => `<div class="fr"><button type="button" class="fmain" data-act="dm-open" data-id="${p.id}" aria-label="Abrir conversa com ${esc(p.name)}">${xAv(p, 'md')}<span class="tx"><b>${esc(p.name)}</b><small>${esc(p.st)}</small></span>${udot(p.dm)}</button><span class="fx"><button type="button" class="rb" data-act="dm-open" data-id="${p.id}" aria-label="Enviar mensagem" title="Enviar mensagem">${ic(D.bubble, 18, '#33333A', 1.8)}</button><button type="button" class="rb" data-act="fmenu" data-id="${p.id}" aria-label="Mais ações" title="Mais">${ic(D.dots, 18, '#33333A', 2)}</button></span></div>`).join('');
}
function addFriendHTML() {
  const f = A.af;
  return `<div class="af"><div class="afh"><div><h2>Adicionar amigo</h2><p>Você pode adicionar amigos com o nome de usuário Shiqi deles.</p></div>${IMG_MASCOT}</div>
  <div class="afbox"><div class="afr"><input id="af-user" type="text" placeholder="Insira um nome de usuário" maxlength="30" value="${esc(f.user)}" data-app-bind="af:user" autocomplete="off" spellcheck="false" aria-label="Nome de usuário"><button type="button" class="mbtn sm" id="af-send" data-act="af-send"${f.user.trim() && !f.busy ? '' : ' disabled'}>Enviar pedido de amizade</button></div>
  <div class="afn"><textarea id="af-note" rows="3" maxlength="120" placeholder="Personalize sua solicitação (opcional)" data-app-bind="af:note" aria-label="Mensagem do pedido">${esc(f.note)}</textarea><span class="afc" id="af-cnt">${120 - f.note.length}</span></div></div>
  <p class="afhint">O que você escrever aqui também aparecerá nas suas mensagens diretas se vocês se tornarem amigos.</p>
  <hr class="chr0"><h3>Outros lugares para fazer amigos</h3><p class="afp">Ninguém vem à cabeça? Confira nossa lista de servidores públicos que tem todas as tribos, de jogos a culinária, música, anime e muito mais.</p>
  <button type="button" class="exl" data-act="srv-explore"><span class="exi">${ic(D.compass, 20, '#fff', 1.8)}</span><b>Explorar Servidores Públicos</b>${ic(D.chevR, 16, '#33333A', 2)}</button></div>`;
}
function friendsPageHTML() {
  const tab = A.ftab, t = (k, l) => `<button type="button" class="ftab${tab === k ? ' on' : ''}" data-act="ftab" data-k="${k}" aria-pressed="${tab === k}">${l}</button>`;
  const body = tab === 'add' ? addFriendHTML() : `<label class="fsearch"><input id="gsearch" type="text" placeholder="Buscar" value="${esc(A.gq)}" data-app-bind="gq" autocomplete="off" aria-label="Buscar amigos">${ic(D.search, 18, '#55555F', 1.8)}</label><div class="flist2" id="flist" data-scroll-key="friends-list">${flistHTML()}</div>`;
  return `<header class="x-ph"><div class="pt fpt">${ic(D.users, 22, '#33333A', 1.6)}<h1>Amigos</h1></div><i class="dotsep" aria-hidden="true"></i>${t('online', 'Disponível')}${t('all', 'Todos')}<button type="button" class="ftab add${tab === 'add' ? ' on' : ''}" data-act="ftab" data-k="add" aria-pressed="${tab === 'add'}">Adicionar amigo</button><span class="tsp"></span><button type="button" class="hov sq" data-act="toast-soon" data-msg="Conversas em grupo chegam em breve" aria-label="Nova conversa em grupo" title="Nova conversa em grupo">${ic(D.userPlus, 20, '#33333A', 1.7)}</button></header>
  <div class="x-pb"><section class="x-pm" data-scroll-key="page-content">${body}</section><aside class="x-act" data-scroll-key="active-now" aria-label="Ativo agora"><h2>Ativo agora</h2><div class="acard"><b>Por enquanto, está quieto...</b><p>Quando um(a) amigo(a) começa uma atividade, como jogar um jogo ou bater papo por voz, mostraremos aqui!</p></div></aside></div>`;
}
function officialPageHTML() {
  const name = (displayName() || '').split(' ')[0];
  return `<header class="x-ph"><div class="pt"><span class="xav sm sqo">${logoMark(16)}</span><h1>Shiqi <u class="ofi">${ic(D.check, 10, '#fff', 3.2)}OFICIAL</u></h1></div></header>
  <div class="x-pb"><div class="x-chat"><div class="msgs" data-scroll-key="message-history"><div class="fill"></div><div class="min"><div class="col"><span class="av40 sqo">${logoMark(20)}</span></div><div class="bub"><span class="an">Shiqi</span>Olá, ${esc(name)}! Bem-vindo(a) à Shiqi. Aqui você conversa com amigos, cria servidores e participa de comunidades. Para começar, adicione um amigo ou crie o seu primeiro servidor.</div></div></div>
  <div class="comp"><div class="cbar"><input type="text" placeholder="Você não pode responder a esta conversa." disabled aria-label="Resposta indisponível"></div></div></div></div>`;
}
function dmPageHTML() {
  const peer = dmPeer(A.channel) || { name: 'Conversa', ini: '?', g: G.lilac, id: '' };
  return `<header class="x-ph dm-header"><div class="pt" data-dm-peer="${esc(peer.id)}" tabindex="0" aria-haspopup="true">${ic(D.at, 22, '#33333A', 1.6)}<h1>${esc(peer.name)}</h1><i class="sd ${sdCls(peer)} inl"></i></div><span class="tsp"></span><button type="button" class="hov sq${A.panel === 'search' ? ' sel' : ''}" data-act="nav" data-k="search" aria-label="Buscar mensagens" title="Buscar mensagens">${ic(D.search, 20, '#33333A', 1.7)}</button><button type="button" class="hov sq" data-act="profile" data-id="${peer.id}" aria-label="Ver perfil" title="Ver perfil">${ic(D.user, 20, '#33333A', 1.7)}</button></header>
  <div class="x-pb"><div class="x-chat"><div class="msgs" id="msgs" data-scroll-key="message-history" role="log" aria-label="Mensagens" aria-live="polite">${serverMsgsHTML()}</div>${composerHTML(true, 'Conversar com @' + peer.name)}</div></div>`;
}
function voiceAvatarHTML(p, cls) {
  const image = p.avatar
    ? `<img class="voice-avatar-img" src="${esc(avatarUrl(p.avatar))}" alt="" loading="lazy" decoding="async">`
    : esc(p.ini || '?');
  return `<span class="${cls}" role="img" aria-label="${esc(p.name)}" title="${esc(p.name)}" style="background:${p.g}">${image}</span>`;
}
function voicePerson(srv, uid) {
  const cached = srv.byId[uid] || (uid === myId() ? A.me : null) || (A.known && A.known[uid]) || findPerson(uid);
  if (cached) return cached;
  // Nunca remover da interface alguém que o backend confirma estar na chamada.
  return { id: uid, name: 'Membro', user: '', avatar: '', g: gradFor(uid), ini: '?', presence: 'off', on: false };
}
function voicePageHTML(srv, g) {
  const inCall = A.voice === g.id, me = myId();
  let ids = Array.from(new Set(voiceRoster(g.id))); if (inCall && !ids.includes(me)) ids.unshift(me);
  ids = ids.filter((u, i) => ids.indexOf(u) === i).slice(0, 10);
  if (inCall) ids.sort((a, b) => (a === me ? -1 : b === me ? 1 : 0));
  const people = ids.map((u) => voicePerson(srv, u));
  const off = A.muted || A.deafened;
  const head = `<header class="vph"><button type="button" class="vib" data-act="vback" aria-label="Voltar ao chat">${ic(D.down, 22, '#1D1D22', 2.2)}</button><span class="vchip"><span class="vcn">${esc(g.name)}</span>${ic(D.chevR, 16, '#1D1D22', 2.4)}</span><span class="tsp"></span>${inCall ? `<button type="button" class="vib${A.deafened ? '' : ' sel'}" data-act="deaf" aria-pressed="${!!A.deafened}" aria-label="${A.deafened ? 'Ativar áudio' : 'Desativar áudio'}">${ic(A.deafened ? D.volOff : D.volume, 22, A.deafened ? '#B3261E' : '#fff', 2)}</button>` : ''}<button type="button" class="vib" data-act="vinvite" aria-label="Adicionar pessoas">${ic(D.userPlus, 22, '#1D1D22', 1.8)}</button><button type="button" class="vib" data-act="vback" aria-label="Abrir o chat de texto">${ic(D.bubble, 22, '#1D1D22', 1.8)}</button></header>`;
  if (!inCall) {
    const full = people.length >= 10;
    return `<div class="vp pre"><div class="vsheet" role="dialog" aria-label="Canal de voz ${esc(g.name)}">${head}
    <div class="vbody vpre">${people.length ? `<div class="vwho">${people.map((p) => `${voiceAvatarHTML(p, 'vav sm')}`).join('')}</div><p class="vmsg"><b>${people.length} ${people.length === 1 ? 'pessoa' : 'pessoas'} na chamada</b><br>${people.some((p) => p.id === me) && !inCall ? 'Sua conta já está conectada em outro dispositivo. Ao entrar aqui, este aparelho assumirá a chamada.' : 'Quando estiver pronto para conversar, basta entrar.'}</p>` : '<p class="vmsg"><b>Ainda não tem ninguém aqui!</b><br>Quando estiver pronto para conversar, basta entrar.</p>'}</div>
    <div class="vdock"><button type="button" class="vdb fix${off ? ' off' : ''}" data-act="mute" aria-pressed="${off}" aria-label="${off ? 'Ativar microfone' : 'Silenciar microfone'}">${ic(off ? D.micOff : D.mic, 24, off ? '#B3261E' : '#1D1D22', 1.9)}</button><button type="button" class="vdb join" data-act="vconnect"${full ? ' disabled' : ''}>${full ? 'Sala cheia' : 'Entrar na chamada de voz'}</button><button type="button" class="vdb fix" data-act="vback" aria-label="Abrir o chat de texto">${ic(D.bubble, 24, '#1D1D22', 1.8)}</button></div></div></div>`;
  }
  const tile = (p) => {
    const mine = p.id === me, st = mine ? { m: off, d: !!A.deafened, v: !!(VC && (VC.cam || VC.scr)), s: !!(VC && VC.scr) } : (A.vst[p.id] || {});
    const badges = `${st.d ? `<span class="vbd" title="Sem áudio">${ic(D.volOff, 14, '#fff', 2)}</span>` : st.m ? `<span class="vbd" title="Microfone silenciado">${ic(D.micOff, 14, '#fff', 2)}</span>` : ''}`;
    const watching = mine || A.vwatch === p.id;
    const media = st.v ? (watching ? `<video class="vvid${st.s ? ' fit' : ''}" data-vs="${esc(p.id)}" autoplay playsinline muted></video>${mine ? '' : `<button type="button" class="vwatch vwatch-stop" data-act="vwatch" data-id="${esc(p.id)}"><b>Parar de assistir</b></button>`}` : `<button type="button" class="vwatch" data-act="vwatch" data-id="${esc(p.id)}">${ic(st.s ? D.screen : D.camera, 20, '#fff', 1.8)}<b>Assistir transmissão</b></button>`) : '';
    const mediaBadges = st.v ? liveBadgeHTML(liveViewerCount(p.id, st)) : '';
    return `<div class="vt" data-vt="${esc(p.id)}">${voiceAvatarHTML(p, 'vav')}${media}<span class="vnm">${esc(mine ? 'Você' : p.name)}${badges}${mediaBadges}</span></div>`;
  };
  const cam = !!(VC && VC.cam), scr = !!(VC && VC.scr);
  const fx = A.vfxOpen ? fxMenuHTML() : '';
  if (isDesk()) {
    const alone = people.length <= 1, pk = A.pop ? A.pop.k : '';
    const card = `<div class="vcard"><div class="vart" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="vcb"><button type="button" class="mbtn ghost" data-act="vinvite">${ic(D.userPlus, 16, '#1D1D22', 1.8)}Convidar para voz</button><button type="button" class="mbtn ghost" data-act="toast-soon" data-msg="As atividades chegam em breve">${ic(D.apps, 16, '#1D1D22', 1.8)}Escolher atividade</button></div></div>`;
    const db = (act, icon, label, on, bad, extra = '') => `<button type="button" class="vdb${on ? ' sel' : ''}${bad ? ' off' : ''}" data-act="${act}" ${extra} aria-label="${label}" title="${label}">${ic(icon, 22, on ? '#fff' : bad ? '#B3261E' : '#1D1D22', 1.8)}</button>`;
    return `<div class="vp call desk"><header class="vph dk"><span class="vtitle">${ic(D.volume, 20, '#33333A', 1.8)}<b>${esc(g.name)}</b></span><span class="tsp"></span><button type="button" class="vib" data-act="vback" aria-label="Abrir o chat de texto" title="Chat de texto">${ic(D.bubble, 20, '#1D1D22', 1.8)}</button></header>
    <div class="vbody" data-scroll-key="voice-prejoin-body"><div class="vgrid n${Math.min(people.length, 10)}${alone ? ' withinv' : ''}">${people.map(tile).join('')}${alone ? card : ''}</div></div>
    <div class="vdockw dk">${fx}<button type="button" class="vcorner l" data-act="vinvite" aria-label="Convidar para voz" title="Convidar para voz">${ic(D.userPlus, 22, '#33333A', 1.8)}</button>
    <div class="vdock dk" role="toolbar" aria-label="Controles da chamada">
      <div class="vgp">${db('mute', off ? D.micOff : D.mic, off ? 'Ativar microfone' : 'Silenciar microfone', false, off, `aria-pressed="${off}"`)}<button type="button" class="vdb chev" data-act="pop" data-k="mic" aria-label="Opções do microfone" aria-expanded="${pk === 'mic'}">${ic(D.down, 12, '#33333A', 2.4)}</button>${db('vcam', cam ? D.camera : D.camOff, cam ? 'Desligar câmera' : 'Ligar câmera', cam, false, `aria-pressed="${cam}"`)}${db('vscr', D.screen, scr ? 'Parar de compartilhar a tela' : 'Compartilhar tela', scr, false, `aria-pressed="${scr}"`)}</div>
      <div class="vgp">${db('toast-soon', D.apps, 'Atividades', false, false, 'data-msg="As atividades chegam em breve"')}${db('vfx', D.party, 'Efeitos sonoros', !!A.vfxOpen, false, `aria-expanded="${!!A.vfxOpen}"`)}${db('toast-soon', D.dots, 'Mais opções', false, false, 'data-msg="Mais opções chegam em breve"')}</div>
      <button type="button" class="vdb hang" data-act="vhang" aria-label="Sair da chamada" title="Sair da chamada">${ic(D.hangup, 24, '#fff', 1.9)}</button></div>
    <span class="vcorner r"><button type="button" class="vib" data-act="toast-soon" data-msg="A janela separada chega em breve" aria-label="Abrir em outra janela" title="Abrir em outra janela">${ic(D.popout, 20, '#33333A', 1.8)}</button><button type="button" class="vib" data-act="vfull" aria-label="Tela cheia" title="Tela cheia">${ic(D.expand, 20, '#33333A', 1.8)}</button></span></div></div>`;
  }
  return `<div class="vp call"><div class="vsheet">${head}
  <div class="vbody" data-scroll-key="voice-call-body"><div class="vgrid n${Math.min(people.length, 10)}">${people.map(tile).join('')}</div>
  ${people.length <= 1 ? `<button type="button" class="vinv" data-act="vinvite"><span class="vinvi">${ic(D.userPlus, 24, '#fff', 1.8)}</span><span class="tx"><b>Adicionar pessoas ao bate-papo em voz</b><small>Avise o grupo que você está aqui!</small></span>${ic(D.chevR, 18, '#55555F', 2.2)}</button>` : ''}</div>
  <div class="vdockw">${fx}<div class="vdock" role="toolbar" aria-label="Controles da chamada">
    <button type="button" class="vdb${cam ? ' sel' : ''}" data-act="vcam" aria-pressed="${cam}" aria-label="${cam ? 'Desligar câmera' : 'Ligar câmera'}">${ic(cam ? D.camera : D.camOff, 24, cam ? '#fff' : '#1D1D22', 1.8)}</button>
    <button type="button" class="vdb${off ? ' off' : ''}" data-act="mute" aria-pressed="${off}" aria-label="${off ? 'Ativar microfone' : 'Silenciar microfone'}">${ic(off ? D.micOff : D.mic, 24, off ? '#B3261E' : '#1D1D22', 1.9)}</button>
    <button type="button" class="vdb${scr ? ' sel' : ''}" data-act="vscr" aria-pressed="${scr}" aria-label="${scr ? 'Parar de compartilhar a tela' : 'Compartilhar tela'}">${ic(D.screen, 24, scr ? '#fff' : '#1D1D22', 1.8)}</button>
    <button type="button" class="vdb${A.vfxOpen ? ' sel' : ''}" data-act="vfx" aria-expanded="${!!A.vfxOpen}" aria-label="Efeitos sonoros">${ic(D.party, 24, A.vfxOpen ? '#fff' : '#1D1D22', 1.8)}</button>
    <button type="button" class="vdb hang" data-act="vhang" aria-label="Sair da chamada">${ic(D.hangup, 26, '#fff', 1.9)}</button></div></div></div></div>`;
}
function serverPageHTML() {
  const srv = curServer(), chObj = srv.text.find((c) => c.id === A.channel);
  if (A.vpage) { const vg = srv.voice.find((x) => x.id === A.vpage); if (vg) return voicePageHTML(srv, vg); A.vpage = null; }
  const ib = (act, icon, label, on, extra = '') => `<button type="button" class="hov sq${on ? ' sel' : ''}" data-act="${act}" ${extra} aria-label="${label}" title="${label}">${ic(icon, 20, '#33333A', 1.7)}</button>`;
  return `<header class="x-ph"><div class="pt">${ic(D.hash, 22, '#33333A', 1.7)}<h1>${esc(chObj ? chObj.name : 'Sem canal')}</h1></div><span class="tsp"></span>${chObj?ib('hook-feed',D.threads,'Integrações do canal',false):''}${ib('toast-soon', D.bell, 'Configurações de notificação', false, 'data-msg="As notificações por canal chegam em breve"')}${ib('nav', D.pin, 'Mensagens fixadas', A.panel === 'pins', 'data-k="pins"')}${ib('nav', D.users, 'Lista de membros', A.showMembers, 'data-k="members"')}<button type="button" class="xsearch" data-act="nav" data-k="search" aria-label="Buscar mensagens"><span>Buscar ${esc(srv.name)}</span>${ic(D.search, 16, '#55555F', 1.8)}</button></header>
  <div class="x-pb"><div class="x-chat"><div class="msgs" id="msgs" role="log" aria-label="Mensagens" aria-live="polite">${serverMsgsHTML()}</div>${composerHTML(!!chObj, chObj ? 'Conversar em #' + chObj.name : 'Crie um canal de texto para conversar')}</div>
  ${A.showMembers ? `<aside class="x-mem" aria-label="Lista de membros"><div class="mlist" id="mlist" data-scroll-key="member-list">${membersListHTML()}</div></aside>` : ''}</div>`;
}
function welcomeHTML(srv, chObj) {
  if (!srv.mine) return `<div class="wlc"><h2>Bem-vindo(a) a ${esc(srv.name)}</h2><p>Este é o começo do canal #${esc(chObj ? chObj.name : '')}.</p></div>`;
  const card = (act, bg, icon, label, extra = '') => `<button type="button" class="wc" data-act="${act}" ${extra}><span class="wi" style="background:${bg}">${ic(icon, 18, '#fff', 1.8)}</span><b>${label}</b>${ic(D.chevR, 16, '#55555F', 2)}</button>`;
  return `<div class="wlc"><h2>Bem-vindo(a) a<br>${esc(srv.name)}</h2><p>Este é seu servidor, novinho em folha. Aqui vão algumas dicas para ajudar você a começar! <button type="button" data-act="settings-shortcut" data-section="guide">Configure sua comunidade</button>.</p>
  <div class="wcs">${card('nav', '#9D8CCF', D.userPlus, 'Convide seus amigos', 'data-k="invite"')}${card('settings-shortcut', '#78BE9D', D.camera, 'Personalize seu servidor com um ícone', 'data-section="appearance"')}${card('focus-msg', '#7DB8CF', D.send, 'Envie sua primeira mensagem')}${card('get-app', '#6CBF7E', D.download, 'Baixar o App Shiqi')}${card('settings-shortcut', '#E897AB', D.apps, 'Configure uma integração', 'data-section="hooks"')}${card('open-boost', '#C77DBA', D.spark, 'Desbloqueie vantagens para todos com impulsos')}</div></div>`;
}
function dmIntroHTML(peer) {
  if (!peer) return '';
  return `<div class="wlc dmi">${xAv(peer, 'xl')}<h2>${esc(peer.name)}</h2><small>@${esc(peer.user || '')}</small><p>Este é o começo da sua conversa com <b>${esc(peer.name)}</b>.</p></div>`;
}

/* ---- janelas novas: buscar conversa e criar servidor em passos ---- */
function qsResHTML(q) {
  q = String(q || '').trim().toLowerCase();
  const m = (s) => !q || String(s || '').toLowerCase().indexOf(q) !== -1;
  const fr = A.friends.filter((f) => m(f.name) || m(f.user)).slice(0, 6).map((f) => `<button type="button" class="qr" data-act="qs-go" data-k="dm" data-id="${f.id}">${xAv(f, 'sm')}<b>${esc(f.name)}</b><small>@${esc(f.user)}</small></button>`);
  const sv = SERVERS.filter((s) => m(s.name)).slice(0, 5).map((s) => `<button type="button" class="qr" data-act="qs-go" data-k="srv" data-id="${s.id}"><span class="stl sm" style="background:${esc(s.tile)}">${esc(s.ini)}</span><b>${esc(s.name)}</b><small>servidor</small></button>`);
  const ch = []; SERVERS.forEach((s) => s.text.forEach((c) => { if (m(c.name) && q) ch.push(`<button type="button" class="qr" data-act="qs-go" data-k="chan" data-id="${c.id}" data-sid="${s.id}">${ic(D.hash, 18, '#55555F', 1.9)}<b>${esc(c.name)}</b><small>${esc(s.name)}</small></button>`); }));
  const all = [].concat(fr.length ? ['<h4>Amigos</h4>'].concat(fr) : [], sv.length ? ['<h4>Servidores</h4>'].concat(sv) : [], ch.length ? ['<h4>Canais</h4>'].concat(ch.slice(0, 6)) : []);
  return all.length ? all.join('') : '<p class="mnote">Nada encontrado.</p>';
}
function qsHTML() {
  return `<div class="mback qsb" data-act="modal-bg"><div class="modal qs" role="dialog" aria-modal="true" aria-label="Encontre ou comece uma conversa"><input id="qs-in" class="qsin" type="text" placeholder="Onde você quer ir?" value="${esc(A.modal.q || '')}" data-app-bind="m:q" autocomplete="off" aria-label="Buscar"><div class="qsres" id="qsres" data-scroll-key="quick-search-results">${qsResHTML(A.modal.q)}</div><div class="qsf">Procure amigos, servidores e canais.</div></div></div>`;
}
function srvNewHTML(m) {
  const first = !SERVERS.length, step = m.step;
  const x = `<button type="button" class="hov sq mx" data-act="modal-close" aria-label="Fechar">${ic(D.close, 18, '#55555F', 1.8)}</button>`;
  let inner = '';
  if (step === 'start') {
    const row = (k, ico, label) => `<button type="button" class="sn-r" data-act="sn-tpl" data-k="${k}"><span class="sn-i">${ico}</span><b>${label}</b>${ic(D.chevR, 16, '#55555F', 2)}</button>`;
    inner = `<h2>${first ? 'Crie seu primeiro servidor na Shiqi' : 'Criar seu servidor'}</h2><p class="sn-p">Seu servidor é onde você e seus amigos se reúnem. Crie o seu e comece a interagir.</p>
    <div class="sn-l">${row('own', '🛠️', 'Criar o meu')}<h3>Começar de um molde</h3>${TPLS.map((t) => row(t[0], t[2], t[1])).join('')}</div>
    ${first ? '<div class="sn-f"><a href="#" data-act="modal-open" data-k="srv" data-mode="join">Já tem um convite? Entrar em um servidor</a></div>' : '<div class="sn-f2"><b>Já tem um convite?</b><button type="button" class="mbtn ghost" data-act="modal-open" data-k="srv" data-mode="join">Entrar em um servidor</button></div>'}`;
  } else if (step === 'about') {
    inner = `<h2>Conte-nos mais sobre o seu servidor</h2><p class="sn-p">Para podermos te ajudar com as configurações, seu novo servidor é para alguns amigos ou uma grande comunidade?</p>
    <div class="sn-l"><button type="button" class="sn-r" data-act="sn-kind" data-k="friends"><span class="sn-i">🛋️</span><b>Para meus amigos e eu</b>${ic(D.chevR, 16, '#55555F', 2)}</button><button type="button" class="sn-r" data-act="sn-kind" data-k="community"><span class="sn-i">🌍</span><b>Para um clube ou comunidade</b>${ic(D.chevR, 16, '#55555F', 2)}</button></div>
    <p class="sn-skip">Não sabe? Você pode <a href="#" data-act="sn-kind" data-k="">pular essa pergunta</a> por enquanto.</p><div class="sn-b"><button type="button" class="sn-back" data-act="sn-back">Voltar</button></div>`;
  } else {
    inner = `<h2>Personalize o seu servidor</h2><p class="sn-p">Deixe seu novo servidor com a sua cara dando um nome e um ícone a ele. Se quiser, é possível mudar depois.</p>
    <input id="sn-icon-file" type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif">
    <button type="button" class="sn-up" data-act="sn-icon" aria-label="${m.iconUrl?'Trocar ícone':'Enviar ícone'}" ${m.busy||m.iconUploaded?'disabled':''}>
      ${m.iconUrl ? `<img src="${esc(m.iconUrl)}" alt="Prévia do ícone">` : `<span>${ic(D.camera,22,'#33333A',1.7)}<small>Enviar</small></span>`}<i>${ic(D.plus,14,'#fff',2.4)}</i></button>
    ${m.iconUrl && !m.createdId ? '<button type="button" class="blink sn-clear" data-act="sn-clear">Remover ícone</button>' : ''}
    <div class="mf sn-n"><label for="mf-name">Nome do servidor <em>*</em></label><input id="mf-name" data-mf type="text" data-app-bind="m:name" maxlength="40" value="${esc(m.name)}" autocomplete="off" spellcheck="false" ${m.createdId||m.busy?"disabled":""}></div>
    ${m.kind === 'community' && !m.createdId ? `<div class="mf"><button type="button" class="mtog${m.pub ? ' on' : ''}" data-act="m-pub" aria-pressed="${!!m.pub}"><i></i><span>Servidor público (aparece em Explorar)</span></button></div>` : ''}
    <p class="sn-t">Ao criar um servidor, você concorda com as <a href="/termos" target="_blank" rel="noopener">diretrizes da comunidade</a> da Shiqi.</p>
    ${m.err ? `<div class="merr" role="alert">${esc(m.err)}</div>` : ''}
    <div class="sn-b"><button type="button" class="sn-back" data-act="${m.createdId?'modal-close':'sn-back'}">${m.createdId?'Continuar':'Voltar'}</button><button type="button" class="mbtn" data-act="modal-submit"${m.busy ? ' disabled' : ''}>${m.busy ? 'Aguarde…' : m.createdId?'Tentar novamente':'Criar'}</button></div>`;
  }
  const compact = step === 'start' && !first;
  return `<div class="mback" data-act="modal-bg"><div class="modal sn${compact ? ' compact' : ''}" role="dialog" aria-modal="true" aria-label="Criar servidor">${compact ? '' : `<div class="sn-art">${ILLUS}</div>`}<div class="sn-c">${x}${inner}</div></div></div>`;
}


/* ---- esqueletos (skeleton UI): blocos cinza com brilho enquanto carrega ---- */
const SKW = [[62, 88], [40, 74], [52, 92], [30, 60], [70, 84]];
const skRows = (n, av) => Array.from({ length: n }, (_, i) => `<div class="skrow"><i class="sk c" style="width:${av || 34}px;height:${av || 34}px"></i><span class="skcol"><i class="sk" style="height:11px;width:${SKW[i % 5][0]}%"></i><i class="sk" style="height:9px;width:${SKW[i % 5][1] * 0.6}%"></i></span></div>`).join('');
const skMsgs = (n) => Array.from({ length: n }, (_, i) => `<div class="skmsg"><i class="sk c" style="width:38px;height:38px"></i><span class="skcol"><i class="sk" style="height:11px;width:${24 + (i * 13) % 20}%"></i><i class="sk" style="height:10px;width:${SKW[i % 5][1]}%"></i>${i % 2 ? `<i class="sk" style="height:10px;width:${SKW[(i + 2) % 5][0]}%"></i>` : ''}</span></div>`).join('');
const skWrap = (inner, label) => `<div role="status" aria-busy="true" aria-label="${label || 'Carregando'}">${inner}</div>`;
const skMain = () => skWrap(`<div class="skmain"><div class="skhd"><i class="sk c" style="width:40px;height:40px"></i><i class="sk" style="height:14px;width:180px"></i></div><div class="skbd">${skMsgs(7)}</div></div>`, 'Carregando');

function appView() {
  if (window.SQ_SET && window.SQ_SET.def.in_vol === undefined) window.SQ_SET.def.in_vol = 100;
  const panel = A.panel ? PANELS[A.panel] : null;
  const reqRow = (p) => `<div class="it req"><button type="button" class="pf" data-act="profile" data-id="${p.id}" aria-label="Ver perfil de ${esc(p.name)}" style="background:${p.g}">${esc(p.ini)}</button><span class="tx"><b>${esc(p.name)}</b><span>Quer ser seu amigo${p.user ? ' · @' + esc(p.user) : ''}</span>${p.note ? `<span class="rnote">“${esc(p.note)}”</span>` : ''}</span><button type="button" class="mbtn sm ghost" data-act="fr-decline" data-id="${p.id}">Recusar</button><button type="button" class="mbtn sm" data-act="fr-accept" data-id="${p.id}">Aceitar</button></div>`;
  const panelHTML = panel ? `<div class="panel" data-scroll-key="side-panel" role="dialog" aria-label="${panel.title}"><div class="ph"><span>${panel.title}</span><button type="button" class="hov sq" data-act="close-panel" aria-label="Fechar painel">${ic(D.close, 16, '#55555F', 1.8)}</button></div>
    ${A.panel === 'search' ? searchPanelHTML() : A.panel === 'mentions' ? mentionsPanelHTML() : A.panel === 'notif' ? (A.incoming.length ? A.incoming.map(reqRow).join('') : '<div class="it"><span>Nada por aqui ainda.</span></div>') + '<button type="button" class="it res" data-act="mentions-open"><b>Ver menções</b><span>Mensagens em que citaram você</span></button>' : panel.items.length ? panel.items.map((it) => `<div class="it"><b>${esc(it.t)}</b><span>${esc(it.s)}</span></div>`).join('') : '<div class="it"><span>Nada por aqui ainda.</span></div>'}</div>` : '';
  markCur();
  if (A.settingsParent) {
    if (A.settingsParent.serverId !== curServer()?.id) {
      A.settingsParent = null; A.modal = null;
    } else if (A.modal) {
      return '<div class="settings-underlay" inert aria-hidden="true">' + modalHTML(A.settingsParent) + '</div>' + modalHTML();
    } else {
      A.modal = A.settingsParent; A.settingsParent = null;
    }
  }
  if (A.modal && A.modal.type === 'server-settings') return modalHTML();
  const ready = A.world === 'ready', v = A.view;
  let page;
  if (A.world === 'loading') page = skMain();
  else if (A.world === 'error') page = `<div class="x-load"><div class="hempty">${esc(A.werr)}</div><div class="hcta"><button type="button" class="mbtn" data-act="reload-world">Tentar de novo</button></div></div>`;
  else if (v === 'server' && SERVERS.length) page = serverPageHTML();
  else if (v === 'dm') page = dmPageHTML();
  else if (v === 'official') page = officialPageHTML();
  else if (v === 'shop' && window.SQ_SHOP) page = window.SQ_SHOP.shopHTML();
  else if (v === 'quests' && window.SQ_SHOP) page = window.SQ_SHOP.questsHTML();
  else if (v === 'plus' && window.SQ_SHOP) page = window.SQ_SHOP.plusHTML();
  else page = friendsPageHTML();
  let fm = '';
  if (A.pop && A.pop.k === 'fmenu') {
    const p = findPerson(A.pop.id);
    if (p) fm = `<div class="pop fm" data-scroll-key="context-popover" role="menu" style="left:${A.pop.x}px;top:${A.pop.y}px"><button type="button" class="pi" data-act="profile" data-id="${p.id}"><span class="tx"><b>Ver perfil</b></span></button><button type="button" class="pi" data-act="dm-open" data-id="${p.id}"><span class="tx"><b>Enviar mensagem</b></span></button><button type="button" class="pi bad" data-act="fr-remove" data-id="${p.id}"><span class="tx"><b>Remover amigo</b></span></button><button type="button" class="pi bad" data-act="fr-block" data-id="${p.id}"><span class="tx"><b>Bloquear</b></span></button></div>`;
  }
  return `<div class="x">${titlebarHTML()}<div class="x-bd">${leftHTML()}<main class="x-main" data-scroll-key="main-content" aria-label="Conteúdo">${page}</main></div>${panelHTML}${fm}${!ready ? '' : ''}${modalHTML()}${adminModalHTML()}${imageViewerHTML()}</div>`;
}


function adminModalHTML() {
  if (!A.adminOpen) return '';
  return `<div class="admin-modal" data-act="admin-modal-bg" role="presentation">
    <section class="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
      <header class="admin-modal-top">
        <div class="admin-brand"><span class="admin-brand-mark">S</span><div><span class="admin-modal-kicker">SHIQI · PRIVATE WORKSPACE</span><h2 id="admin-modal-title">Administração</h2><p>Centro de controle da plataforma</p></div></div>
        <div class="admin-top-actions"><span class="admin-live"><i></i> Ambiente protegido</span><button type="button" class="admin-modal-close" data-act="admin-close" aria-label="Fechar administração">${ic(D.close,18,'currentColor',2)}</button></div>
      </header>
      <div id="admin-modal-root">
        <div class="admin-modal-loading" id="admin-modal-loading">Verificando autorização administrativa…</div>
        <main id="admin-shell" class="admin-shell" hidden>
          <header class="admin-head"><div><span class="admin-eyebrow">OVERVIEW · SHIQI</span><h1>Painel de controle</h1><p class="muted">Indicadores e ferramentas internas da plataforma</p></div><button id="refresh" class="button secondary">↻ Atualizar dados</button></header>
          <nav class="admin-tabs" aria-label="Seções administrativas">
            <button type="button" class="admin-tab active" data-admin-tab="overview">Visão geral</button>
            <button type="button" class="admin-tab" data-admin-tab="antifraud">Antifraude</button>
            <button type="button" class="admin-tab" data-admin-tab="origins">Origem dos usuários</button>
          </nav>
          <section id="access" class="notice" hidden>Área restrita. Sua conta não está autorizada a acessar as funções administrativas.</section>
          <section id="error" class="notice error" hidden></section>
          <section id="admin-view-overview" class="admin-view">
            <div class="admin-kpis">
              <article class="admin-kpi"><span>Solicitações na fila</span><strong id="overview-open">—</strong><small>Reembolsos aguardando análise</small><i class="kpi-glow purple"></i></article>
              <article class="admin-kpi"><span>Aprovados / andamento</span><strong id="overview-approved">—</strong><small>Decisões administrativas</small><i class="kpi-glow blue"></i></article>
              <article class="admin-kpi"><span>Solicitações negadas</span><strong id="overview-denied">—</strong><small>Histórico de decisões</small><i class="kpi-glow amber"></i></article>
              <article class="admin-kpi"><span>Cadastros com origem</span><strong id="overview-origins">—</strong><small>País e região informados</small><i class="kpi-glow cyan"></i></article>
            </div>
            <div class="admin-overview-grid">
              <article class="admin-card admin-overview-main"><div class="admin-card-head"><div><span class="admin-eyebrow">OPERAÇÕES</span><h2>Central antifraude</h2><p>Solicitações, recorrência e trilha de auditoria</p></div><button class="button primary" type="button" data-admin-tab="antifraud">Abrir central ↗</button></div><div class="admin-mini-bars" id="overview-bars"><span style="width:0%"></span><span style="width:0%"></span><span style="width:0%"></span><span style="width:0%"></span><span style="width:0%"></span><span style="width:0%"></span><span style="width:0%"></span></div><div class="admin-mini-legend"><span><i class="dot purple"></i>Fila</span><span><i class="dot green"></i>Aprovados</span><span><i class="dot red"></i>Negados</span></div></article>
              <article class="admin-card admin-origin-teaser"><div class="admin-card-head"><div><span class="admin-eyebrow">ANALYTICS</span><h2>Origem dos usuários</h2><p>Distribuição agregada por país e região</p></div><button class="icon-action" type="button" data-admin-tab="origins" aria-label="Abrir origem dos usuários">↗</button></div><div class="origin-teaser-map"><span class="origin-light l1"></span><span class="origin-light l2"></span><span class="origin-light l3"></span><span class="origin-light l4"></span><span class="origin-light l5"></span></div><div class="origin-teaser-foot"><strong id="overview-origin-countries">—</strong><span>países registrados</span></div></article>
            </div>
            <footer class="admin-footnote">Acesso exclusivo ao administrador autorizado. As decisões e operações são registradas na trilha de auditoria.</footer>
          </section>
          <section id="admin-view-antifraud" class="admin-view" hidden>
            <header class="admin-section-head"><div><span class="admin-eyebrow">CONTROLE DE RISCO</span><h2>Central de análise antifraude</h2><p class="muted">Solicitações, pagamentos, recorrência e trilha de auditoria</p></div><span class="admin-section-tag">Acesso restrito</span></header>
            <section id="stats" class="stats" aria-live="polite"></section>
            <section class="toolbar"><input id="search" type="search" placeholder="Buscar por usuário, ID ou justificativa"><select id="status"><option value="all">Todos os status</option><option value="pending_review">Aguardando análise</option><option value="approved">Aprovados</option><option value="denied">Negados</option><option value="processing">Em processamento</option><option value="refunded">Reembolsados</option><option value="failed">Falha</option></select></section>
            <section id="queue" class="queue" aria-live="polite"><div class="empty">Carregando solicitações…</div></section>
            <aside id="detail" class="detail" hidden></aside>
            <footer class="admin-footnote">Todas as decisões são registradas na auditoria e executadas pelo backend.</footer>
          </section>
          <section id="admin-view-origins" class="admin-view" hidden>
            <header class="admin-section-head"><div><span class="admin-eyebrow">ANALYTICS · CADASTROS</span><h2>Origem dos usuários</h2><p class="muted">País e região declarados no momento do cadastro, exibidos somente em totais agregados</p></div><span class="admin-section-tag">Sem IP ou localização precisa</span></header>
            <div class="origin-layout">
              <article class="admin-card origin-map-card"><div class="admin-card-head"><div><span class="admin-eyebrow">DISTRIBUIÇÃO GLOBAL</span><h3>Mapa de cadastros</h3><p>As luzes representam volume agregado por país</p></div><div class="origin-total"><strong id="origin-total">—</strong><span>cadastros</span></div></div><div id="origin-map" class="origin-map"><div class="origin-map-empty">Carregando dados geográficos…</div></div><div class="origin-map-legend"><span><i class="legend-light"></i>Maior concentração</span><span><i class="legend-muted"></i>Sem registros suficientes</span></div></article>
              <article class="admin-card origin-ranking-card"><div class="admin-card-head"><div><span class="admin-eyebrow">RANKING</span><h3>Países e regiões</h3><p>Atualizado quando o painel é aberto</p></div><span class="origin-refresh" id="origin-updated">—</span></div><div id="origin-list" class="origin-list"><div class="origin-map-empty">Aguardando dados…</div></div></article>
            </div>
            <p class="origin-privacy">A localização é opcional e informada pelo próprio usuário. Nenhum IP, endereço ou coordenada individual é armazenado neste relatório. Contas antigas sem informação de origem não são estimadas retroativamente.</p>
          </section>
        </main>
      </div>
    </section>
  </div>`;
}

/* ---- ações da nova casca ---- */
async function afSend() {
  const f = A.af, u = f.user.trim().replace(/^@/, ''); if (!u || f.busy) return;
  f.busy = true; render();
  const w = A;
  try {
    const r = await rpc('send_friend_request', { p_username: u, p_note: f.note.trim() });
    await loadWorld(() => {});
    if (A !== w) return;
    A.af = { user: '', note: '', busy: false }; render(); toast(FR_MSG[r] || 'Pronto');
  } catch (e) { if (A === w) { f.busy = false; render(); toast(errText(e)); } }
}
function shellAct(act, el, ev) {
  const go = (v) => { A.view = v; A.panel = null; setAppPath(v === 'shop' ? 'shop' : v === 'quests' ? 'quests' : 'friends'); render(); return true; };
  switch (act) {
    case 'soon': if (ev) ev.preventDefault(); toast(el.dataset.msg || 'Em breve'); return true;
    case 'go-home': return go('friends');
    case 'go-official': return go('official');
    case 'go-shop': return go('shop');
    case 'go-quests': return go('quests');
    case 'go-plus': return go('plus');
    case 'admin-open': if (!S.session || !S.session.user || String(S.session.user.email || '').toLowerCase() !== 'alexsnowthh22@gmail.com') { toast('Acesso administrativo não autorizado.'); return true; } A.adminOpen = true; render(); setTimeout(() => { if (window.SQ_ADMIN) window.SQ_ADMIN.open(); }, 0); return true;
    case 'admin-close': A.adminOpen = false; if (window.SQ_ADMIN) window.SQ_ADMIN.close(); render(); return true;
    case 'admin-modal-bg': if (ev && ev.target === el) { A.adminOpen = false; if (window.SQ_ADMIN) window.SQ_ADMIN.close(); render(); } return true;
    case 'add-tab': A.ftab = 'add'; go('friends'); setTimeout(() => { const f = document.getElementById('af-user'); if (f) f.focus(); }, 0); return true;
    case 'ftab': A.ftab = el.dataset.k; go('friends'); if (A.ftab === 'add') setTimeout(() => { const f = document.getElementById('af-user'); if (f) f.focus(); }, 0); return true;
    case 'open-boost': if (window.SQ_SET) window.SQ_SET.open('boost'); return true;
    case 'open-settings': if (window.SQ_SET) window.SQ_SET.open(el.dataset.p || undefined); return true;
    case 'srv-new': A.modal = { type: 'srvnew', step: 'start', tpl: '', kind: '', name: '', pub: false, err: '', busy: false }; render(); return true;
    case 'srv-explore': setAppPath('explore'); A.modal = { type: 'srv', mode: 'explore', name: '', code: '', pub: false, list: null, err: '', busy: false }; render(); loadExplore(); return true;
    case 'qs-open': A.modal = { type: 'qs', q: '' }; render(); setTimeout(() => { const f = document.getElementById('qs-in'); if (f) f.focus(); }, 0); return true;
    case 'drawer': A.drawer = !A.drawer; render(); return true;
    case 'csec': A.csec[el.dataset.k] = !A.csec[el.dataset.k]; render(); return true;
    case 'srvmenu': A.pop = A.pop && A.pop.k === 'srv' ? null : { k: 'srv', sub: '' }; render(); return true;
    case 'server-notifications': {
      const s = curServer(); if (!s) return true;
      A.pop = null;
      const saved = window.SQ_SET ? (window.SQ_SET.P('server_notifications') || {}) : {};
      const pref = saved[s.id] || {};
      A.modal = { type: 'server-notification-settings', serverId: s.id, level: pref.level || 'mentions', suppressEveryone: pref.suppressEveryone !== false, suppressRoles: !!pref.suppressRoles };
      render(); return true;
    }
    case 'server-privacy': {
      const s = curServer(); if (!s) return true;
      A.pop = null;
      const all = window.SQ_SET ? (window.SQ_SET.P('dm_over') || {}) : {};
      const pref = all[s.id] || {};
      const globalAllow = !window.SQ_SET || window.SQ_SET.P('dm_allow') !== false;
      const globalReq = !window.SQ_SET || window.SQ_SET.P('dm_requests') !== false;
      A.modal = { type: 'server-privacy-settings', serverId: s.id, allow: pref.allow === undefined ? globalAllow : !!pref.allow, req: pref.req === undefined ? globalReq : !!pref.req };
      render(); return true;
    }
    case 'server-notif-level': {
      const m = A.modal; if (!m || m.type !== 'server-notification-settings') return true;
      m.level = ['all','mentions','none'].includes(el.dataset.level) ? el.dataset.level : 'mentions';
      const all = window.SQ_SET ? Object.assign({}, window.SQ_SET.P('server_notifications') || {}) : {};
      all[m.serverId] = Object.assign({}, all[m.serverId] || {}, { level: m.level, suppressEveryone: m.suppressEveryone, suppressRoles: m.suppressRoles });
      if (window.SQ_SET) window.SQ_SET.setP('server_notifications', all);
      render(); toast('Preferências de notificação salvas'); return true;
    }
    case 'server-notif-toggle': {
      const m = A.modal; if (!m || m.type !== 'server-notification-settings') return true;
      const key = el.dataset.key; if (!['suppressEveryone','suppressRoles'].includes(key)) return true;
      m[key] = !m[key];
      const all = window.SQ_SET ? Object.assign({}, window.SQ_SET.P('server_notifications') || {}) : {};
      all[m.serverId] = Object.assign({}, all[m.serverId] || {}, { level: m.level, suppressEveryone: m.suppressEveryone, suppressRoles: m.suppressRoles });
      if (window.SQ_SET) window.SQ_SET.setP('server_notifications', all);
      render(); toast('Preferências de notificação salvas'); return true;
    }
    case 'server-privacy-toggle': {
      const m = A.modal; if (!m || m.type !== 'server-privacy-settings') return true;
      const key = el.dataset.key; if (!['allow','req'].includes(key)) return true;
      m[key] = !m[key];
      const all = window.SQ_SET ? Object.assign({}, window.SQ_SET.P('dm_over') || {}) : {};
      all[m.serverId] = Object.assign({}, all[m.serverId] || {}, { allow: m.allow, req: m.req });
      if (window.SQ_SET) window.SQ_SET.setP('dm_over', all);
      render(); toast('Preferências de privacidade salvas'); return true;
    }
    case 'settings-shortcut':
    case 'server-settings': {
      const server = curServer();
      const invitesOnly = server && !serverCan('manage_server', server) && serverCan('manage_invites', server);
      if (!server || (!invitesOnly && !serverCan('manage_server', server))) { toast('Você não tem permissão para gerenciar este servidor.'); return true; }
      const snapshot = serverProfileSnapshot(server);
      const returnState = captureAppReturnState();
      A.pop = null;
      A.modal = { type: 'server-settings', serverId: server.id, original: cloneServerProfile(snapshot), persisted: cloneServerProfile(snapshot), draft: serverSettingsDraftFrom(snapshot), confirmName: '', invitesOnly, section: 'overview', err: '', busy: false, assetErrors: {}, assetUploadTokens: {}, uploadedPaths: [], iconPreviewUrl: '', bannerPreviewUrl: '', returnState };
      if (invitesOnly) { A.modal.section = 'invites'; refreshInvites(A.modal); }
      else if (act==='settings-shortcut') modalAct('server-settings-tab',el,ev);
      else render();
      return true;
    }
    case 'category-create': { const server = curServer(); if (!server || !serverCan('manage_channels', server)) { toast('Você não tem permissão para gerenciar categorias.'); return true; } A.pop = null; A.modal = { type: 'category', name: '', err: '', busy: false }; render(); focusModal(); return true; }
    case 'pop': { const k = el.dataset.k; A.pop = A.pop && A.pop.k === k ? null : { k, sub: '' }; if (A.pop && (k === 'mic' || k === 'head')) loadDevs(); render(); return true; }
    case 'pop-sub': if (A.pop) { const x = el.dataset.sub; A.pop.sub = A.pop.sub === x ? '' : x; if (x === 'indev' || x === 'outdev') loadDevs(); render(); } return true;
    case 'pop-dev': {
      const k = el.dataset.k, id = el.dataset.id;
      if (window.SQ_SET) window.SQ_SET.setP(k, id);
      if (k === 'out_device' && VC) Object.keys(VC.peers).forEach((u) => { const a = VC.peers[u].audio; if (a && a.setSinkId) a.setSinkId(id === 'default' ? '' : id).catch(() => {}); });
      if (A.pop) A.pop.sub = ''; render(); return true;
    }
    case 'status-set': setPresence(el.dataset.s, Number(el.dataset.ms) || 0); return true;
    case 'fmenu': {
      const r = el.getBoundingClientRect(), w = 200, h = 176;
      const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
      let y = r.bottom + 4; if (y + h > window.innerHeight) y = Math.max(8, r.top - h - 4);
      A.pop = { k: 'fmenu', id: el.dataset.id, x, y }; render(); return true;
    }
    case 'af-send': afSend(); return true;
    case 'mentions-open': A.panel = 'mentions'; loadMentions(); render(); return true;
    case 'focus-msg': setTimeout(() => { const f = document.getElementById('msg'); if (f) f.focus(); }, 0); return true;
    default: return false;
  }
}
const POP_ACTS = ['pop', 'pop-sub', 'pop-dev', 'status-set', 'srvmenu', 'drawer'];
function appAction(act, el, ev) {
  if (A.pop && !POP_ACTS.includes(act)) A.pop = null;
  if (A.drawer && !POP_ACTS.includes(act) && act !== 'mute' && act !== 'deaf') A.drawer = false;
  if (shellAct(act, el, ev)) return;
  if (modalAct(act, el, ev)) return;
  // ações que só mexem no que já está na tela (assim as animações rodam sem recarregar tudo)
  switch (act) {
    case 'msg-speak': speakMessage(el.dataset.id); return;
    case 'message-menu': {
      const bounds = el.getBoundingClientRect();
      openChatMenu(el, bounds.right, bounds.bottom);
      return;
    }
    case 'older': loadOlder(); return;
    case 'spam-show': { A.spamOk = A.spamOk || {}; A.spamOk[el.dataset.id] = 1; paintMsgs(true); return; }
    case 'sensitive-show': { A.sensitiveOk = A.sensitiveOk || {}; A.sensitiveOk[String(el.dataset.id)] = 1; paintMsgs('keep'); return; }
    case 'fav-srv': { const l = favList(), i = l.indexOf(el.dataset.id); if (i >= 0) l.splice(i, 1); else l.push(el.dataset.id); try { localStorage.setItem('sq.favsrv.' + myId(), JSON.stringify(l)); } catch (e) { /* ok */ } toast(i >= 0 ? 'Removido dos favoritos.' : 'Servidor favoritado: fica no topo da lista.'); A.pop = null; render(); return; }
    case 'spoiler': el.classList.toggle('open'); return;
    case 'att-show':
    case 'image-open': openImageViewer(el); return true;
    case 'image-close': if (ev && ev.target!==el && !el.matches('.img-lb-close')) return true; closeImageViewer(); return true;
    case 'image-prev': navigateImageViewer(-1); return true;
    case 'image-next': navigateImageViewer(1); return true;
    case 'image-download': downloadImageViewer(); return true;
    case 'image-zoom-in': imageZoom(0.25); return true;
    case 'image-zoom-out': imageZoom(-0.25); return true;
    case 'image-zoom-reset': imageZoom(1 - (IMAGE_VIEWER ? IMAGE_VIEWER.zoom : 1)); return true;
    case 'copy-id': { const v = el.dataset.id || ''; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('ID copiado.')).catch(() => toast('ID: ' + v)); return; }
    case 'retry-thread': { const k = curKey(); A.terr[k] = 0; ensureThread(k); paintMsgs(true); return; }
    case 'reload-world': A.world = 'loading'; render(); loadWorld(); return;
    default: break;
  }
  if (act !== 'emoji-toggle' && act !== 'emoji') A.emojiOpen = false;
  if (act !== 'sticker-toggle' && act !== 'sticker') A.stickerOpen = false;
  if (!['gif-open', 'gif-search', 'gif-send', 'gif-close'].includes(act)) A.gifOpen = false;
  switch (act) {
    case 'chan': A.channel = el.dataset.id; A.draft = ''; A.vpage = null; break;
    case 'vjoin': {
      const vid = el.dataset.id; A.vfxOpen = false; A.panel = null;
      if (isDesk()) { if (A.voice === vid) A.vpage = vid; else { voiceJoin(vid); return; } }
      else { A.vpage = vid; A.drawer = false; }
      break;
    }
    case 'vfull': { const vp = document.querySelector('.vp'); try { if (document.fullscreenElement) document.exitFullscreen(); else if (vp && vp.requestFullscreen) vp.requestFullscreen(); } catch (e) { /* sem tela cheia */ } return; }
    case 'vconnect': if (A.vpage) voiceJoin(A.vpage); return;
    case 'vback': A.vpage = null; A.vfxOpen = false; break;
    case 'vopen': { const vs = SERVERS.find((x) => x.voice.some((g) => g.id === A.voice)); if (vs) { A.server = vs.id; A.view = 'server'; A.vpage = A.voice; A.panel = null; } break; }
    case 'vhang': voiceLeave(true); A.vpage = null; A.vfxOpen = false; if (window.SQ_SET) window.SQ_SET.fx('leave'); break;
    case 'vcam': voiceCam(); return;
    case 'vscr': voiceScreen(); return;
     case 'vwatch': voiceStartWatching(el.dataset.id); return;
    case 'vfx': A.vfxOpen = !A.vfxOpen; break;
    case 'vsfx': voiceSfx(el.dataset.id); return;
    case 'vinvite': openInvite(el.dataset.id || A.voice || A.vpage); return;
    case 'v-notify': { const vs = curServer(), vg = vs && vs.voice.find((x) => x.id === (A.voice || A.vpage)), tc = vs && (vs.text.find((c) => c.id === A.channel) || vs.text[0]); if (!vs || !vg || !tc) { toast('Não há um canal de texto para avisar.'); return; } sendTo(tc.id, '📞 ' + displayName() + ' está na chamada de voz «' + vg.name + '». Entre e converse com a gente!').then(() => { toast('Aviso enviado em #' + tc.name); }).catch((e) => toast(errText(e))); A.modal = null; break; }
    case 'vleave': voiceLeave(); return;
    case 'mute': if (VC && VC.canSpeak === false) { A.muted = true; voiceApply(); voiceState(); toast('Você não tem permissão para falar nesta sala.'); return; } A.muted = !A.muted; if (VC) voiceState(); voiceApply(); if (window.SQ_SET) window.SQ_SET.fx(A.muted ? 'mute' : 'unmute'); break;
    case 'deaf': A.deafened = !A.deafened; if (VC) voiceState(); voiceApply(); if (window.SQ_SET) window.SQ_SET.fx(A.deafened ? 'deaf' : 'undeaf'); break;
    case 'settings': if (window.SQ_SET) window.SQ_SET.open(); else toast('Não foi possível abrir as configurações.'); break;
    case 'nav': { const k = el.dataset.k; if (k === 'invite') { openInvite(); return; } if (k === 'members') A.showMembers = !A.showMembers; else { A.panel = A.panel === k ? null : k; if (A.panel === 'mentions') loadMentions(); if (A.panel === 'search') { A.sres = null; runSearch(); } } break; }
    case 'close-panel': A.panel = null; break;
    case 'otoggle': A.onlineOpen = !A.onlineOpen; break;
    case 'ftoggle': A.offlineOpen = !A.offlineOpen; break;
    case 'emoji-toggle': A.emojiOpen = !A.emojiOpen; A.stickerOpen = false; break;
    case 'sticker-toggle': A.stickerOpen = !A.stickerOpen; A.emojiOpen = false; break;
    case 'sticker': { A.stickerOpen = false; const key = A.channel; if (!key) return; render(); sendTo(key, '::sticker::' + el.dataset.ch).then(() => { if (curKey() === key) paintMsgs(true); }).catch((e) => toast(errText(e))); return; }
    case 'gif-open': {
      A.gifOpen = !A.gifOpen; A.stickerOpen = false; A.emojiOpen = false;
      if (A.gifOpen) { A.gifQuery = ''; A.gifResults = []; loadGifSearch(''); return; }
      break;
    }
    case 'gif-close': A.gifOpen = false; render(); return;
    case 'gif-search': { const query = document.getElementById('gif-query')?.value || A.gifQuery || ''; loadGifSearch(query); return; }
    case 'gif-send': {
      const url = safeGiphyUrl(el.dataset.url), still = safeGiphyUrl(el.dataset.still) || url, key = A.channel;
      if (!url || !key) { toast('Esse GIF não está disponível.'); return; }
      A.gifOpen = false; render();
      sendTo(key, '::gif::' + JSON.stringify({ url, still_url: still }))
        .then(() => { if (curKey() === key) paintMsgs(true); })
        .catch((error) => toast(errText(error)));
      return;
    }
    case 'emoji': A.draft += el.dataset.ch; A.emojiOpen = false; render(); { const m = document.getElementById('msg'); if (m) m.focus(); } return;
    case 'send': doSend(); return;
    case 'srv-open': { selectServer(el.dataset.id); render({ scroll: true }); return; }
    case 'goto-msg': { const ch = el.dataset.ch, srv = serverOfChan(ch); A.panel = null; if (srv) { A.server = srv.id; A.channel = ch; A.view = 'server'; } else if (A.dmUser[ch]) { A.channel = ch; A.view = 'dm'; } render({ scroll: true }); return true; }
    case 'get-app': window.open('/baixar', '_blank', 'noopener'); return;
    case 'toast-soon': toast(el.dataset.msg || 'Isso chega em breve'); return;
    case 'remove-image':
      if (!pendingImagePublication && imageDraft.remove(Number(el.dataset.id))) { uploadedDraftImages.delete(Number(el.dataset.id)); syncImageDraft(); document.getElementById('msg')?.focus({preventScroll:true}); }
      return;
    case 'attach-document': pickDocument(); return;
    case 'remove-document':
      if(!A.sending && !documentSender?.pending && documentDraft?.remove(Number(el.dataset.id))){documentSender?.remove(Number(el.dataset.id));syncDocumentDraft();document.getElementById('msg')?.focus({preventScroll:true});}
      return;
    case 'attach': pickImage(); return;
    case 'toast-gift': {
      if (window.SQ_API && window.SQ_API.go) {
        window.SQ_API.go('shop');
        toast('Na Loja, abra um item que você já possui e escolha “Presentear outro usuário”.');
      } else toast('Abra a Loja para escolher um item e presentear outra pessoa.');
      return;
    }
    default: return;
  }
  render({ scroll: act === 'srv' || act === 'chan' });
}

/* ------------------------------------------------------------- eventos */
function setPath(path, v) {
  const parts = path.split('.');
  let o = S;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = v;
}
function onBound(path, el) {
  if (path === 'v.code') {
    const c = normCode(el.value).slice(0, 6);
    el.value = c; S.v.code = c; S.v.err = ''; S.v.notice = '';
    paintOtp();
    if (c.length === 6) doVerify();
  } else if (path === 'n.code') {
    const c = normCode(el.value).slice(0, 6); el.value = c; S.n.code = c;
  } else if (path === 'r.pass') {
    const h = document.getElementById('r-hint'); if (h) h.className = 'hint';
  } else if (path === 'n.pass' || path === 'n.conf') paintRules();
  else if (path === 'r.email') delete S.r.srv.email;
  else if (path === 'r.user') delete S.r.srv.user;
}

$root.addEventListener('input', (e) => {
  const t = e.target;
  if(A?.modal?.section==='directory'){
    const m=A.modal;
    if(t.hasAttribute('data-directory-query')){m.appQuery=t.value; filterDirectory(m); return;}
    if(t.hasAttribute('data-directory-reply')){m.appDraft ||= {}; m.appDraft.reply=t.value; return;}
  }
  if (t.dataset.guide) return trackGuideField(t);
  if (A?.modal?.type === 'bans' && t.id === 'ban-query') {
    A.modal.query = t.value;
    $root.querySelectorAll('[data-ban-name]').forEach(row => {
      row.hidden = !row.dataset.banName.toLowerCase().includes(t.value.trim().toLowerCase());
    });
    return;
  }
  if(t.id==='center-query' && A?.modal?.type==='moderation-center'){
    A.modal.memberQuery=t.value; A.modal.limit=30; updateCenter(A.modal); return;
  }
  if(A?.modal?.type==='server-settings' && A.modal.section==='members'){
    const m=A.modal;
    if(t.id==='member-nick'){m.nickDraft=t.value;return;}
    if(t.id==='batch-role'){m.batchRole=t.value;return;}
    if(m.picked && (t.dataset.pick || ['member-query','member-role'].includes(t.id))){
      if(!t.dataset.pick){
        m.picked=[];
        $root.querySelectorAll('[data-pick]').forEach(box=>box.checked=false);
      }else if(t.checked && m.picked.length>=50){
        t.checked=false; toast('Selecione até 50 membros por vez.');
      }else{
        m.picked=m.picked.filter(id=>id!==t.dataset.pick);
        if(t.checked) m.picked.push(t.dataset.pick);
      }
      document.getElementById('batch-total').textContent=m.picked.length+' de 50 selecionados';
      if(t.dataset.pick) return;
    }
  }
  if(A?.modal?.type==='server-settings' && A.modal.section==='invites' && (t.dataset.invitePick||t.id==='invite-search'||t.id==='invite-state')){
    const m=A.modal;
    if(t.dataset.invitePick){
      const codes=new Set(m.inviteCodes||[]);
      if(t.checked) codes.add(t.dataset.invitePick); else codes.delete(t.dataset.invitePick);
      if(codes.size>50){t.checked=false;toast('Selecione até 50 convites.');return;}
      m.inviteCodes=[...codes];
    } else {
      m[t.id==='invite-search'?'inviteSearch':'inviteState']=t.value;
      m.inviteCodes=[]; m.revokeCode='';
      document.getElementById('invite-results').innerHTML=inviteResults(m,curServer(),inviteLabels);
    }
    const button=$root.querySelector('[data-act="invite-batch"]');
    button.disabled=m.busy||!m.inviteCodes.length;
    button.textContent='Revogar seleção ('+m.inviteCodes.length+')';
    return;
  }
  if (A?.modal?.type === 'server-settings' && ['member-query','member-role','member-sort'].includes(t.id)) {
    const s = curServer();
    const count = document.getElementById('member-count');
    if (!s || !count) return;
    A.modal[{'member-query':'memberQuery','member-role':'memberRole','member-sort':'memberSort'}[t.id]] = t.value;
    const rows = new Map(Array.from(count.parentElement.querySelectorAll('[data-member]'), row => [row.dataset.member,row]));
    if (t.id === 'member-sort') {
      const end = count.parentElement.querySelector('.srv-admin-empty');
      for (const p of orderedMembers(s,t.value)) {
        const row = rows.get(p.id);
        if (row) end.before(row);
      }
    }
    let visible = 0;
    for (const [id,row] of rows) {
      row.hidden = !matchesMember(s.byId[id], A.modal);
      if (!row.hidden) visible++;
    }
    count.textContent = visible+' de '+rows.size+' membros';
    return;
  }
  if (t.id === 'gif-query' && A) { A.gifQuery = t.value; return; }
  if (t.dataset.pv) {
    const v = Number(t.value); t.style.setProperty('--v', v + '%');
    if (window.SQ_SET) window.SQ_SET.setP(t.dataset.pv, v);
    if (VC) {
      if (t.dataset.pv === 'in_vol' && VC.gain) VC.gain.gain.value = v / 100;
      if (t.dataset.pv === 'out_vol') Object.keys(VC.peers).forEach((u) => { if (VC.peers[u].audio) VC.peers[u].audio.volume = v / 100; });
    }
    return;
  }
  if (t.dataset.appBind) {
    if (t.dataset.appBind.startsWith('af:')) { A.af[t.dataset.appBind.slice(3)] = t.value; const b = document.getElementById('af-send'); if (b) b.disabled = !A.af.user.trim() || A.af.busy; const c = document.getElementById('af-cnt'); if (c) c.textContent = String(120 - A.af.note.length); return; }
    if (t.dataset.appBind === 'sq') { A.sq = t.value; clearTimeout(sqTimer); sqTimer = setTimeout(() => { runSearch(); if (A.panel === 'search') render(); }, 350); return; }
    if (t.dataset.appBind === 'search') { A.search = t.value; const l = document.getElementById('mlist'); if (l) l.innerHTML = membersListHTML(); }
    else if (t.dataset.appBind === 'gq') { A.gq = t.value; A.search = t.value; refilter(); }
    else if (t.dataset.appBind.startsWith('m:')) {
      if (A.modal) {
        const m = A.modal, field = t.dataset.appBind.slice(2);
        if(m.type==='server-settings' && (field==='hookName'||field==='emoteName'||field==='emoteKind')){m[field]=t.value;return;}
        if (m.type === 'server-settings' && m.draft) {
          if (updateServerConfirmation(m,field,t.value)) return;
          m.draft[field] = t.value;
          if (field === 'tagsText') m.draft.tags = parseServerList(t.value);
          if (field === 'gamesText') m.draft.games = parseServerList(t.value);
          updateServerSettingsPreview(m);
          const colorText = t.id === 'mf-server-accent' ? t.parentElement.querySelector('span') : null;
          if (colorText) colorText.textContent = t.value.toUpperCase();
        } else {
          m[field] = t.value;
          if(m.type==='automod'&&field==='amLinks') document.getElementById('am-domain-box').hidden=t.value==='off';
          if(m.type==="progression" && m.err){ m.err=""; t.closest(".modal")?.querySelector(".merr")?.remove(); }
          if(m.type==='moderation' && field==='measure') document.getElementById('mod-period').hidden=t.value!=='mute';
          if (m.type === 'server-role-edit' && m.draft) m.draft[field] = t.value;
          if (m.type === 'server-role-edit' && ['name','color','style','icon','gradientStart','gradientEnd'].includes(field)) updateServerRolePreview(m);
          if (m.type === 'server-roles' && field === 'roleQuery') {
            const q = t.value.trim().toLowerCase();
            $root.querySelectorAll('[data-role-search]').forEach((row) => { row.hidden = !!q && !row.dataset.roleSearch.includes(q); });
          }
          if (m.type === 'server-role-edit' && field === 'permissionQuery') {
            const q = t.value.trim().toLowerCase();
            $root.querySelectorAll('[data-permission-search]').forEach((row) => { row.hidden = !!q && !row.dataset.permissionSearch.includes(q); });
          }
          if (m.type === 'qs') { const r = document.getElementById('qsres'); if (r) r.innerHTML = qsResHTML(m.q); }
          else if (m.type === 'invite' && field === 'friendQuery') { const r = document.getElementById('invite-friends'); if (r) r.innerHTML = inviteFriendsHTML(m); }
        }
      }
    }
    else { A.draft = t.value; syncSend(); if (t.value) sendTyping(); }
    return;
  }
  const b = t.dataset.bind;
  if (!b || t.type === 'checkbox' || t.tagName === 'SELECT') return;
  setPath(b, t.value); onBound(b, t);
});
let draggedChannel = null;
$root.addEventListener('dragend',()=>{ draggedChannel=null; });
$root.addEventListener('dragstart', (e) => {
  draggedChannel=e.target.closest('[data-sort-id]');
  if(draggedChannel) {
    e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain',draggedChannel.dataset.sortId); return;
  }
  const row = e.target && e.target.closest ? e.target.closest('[data-role-drag]') : null;
  if (!row || !A.modal || A.modal.type !== 'server-roles' || A.modal.reordering) { e.preventDefault(); return; }
  A.roleDragId = row.dataset.roleDrag;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', A.roleDragId);
  }
  row.classList.add('dragging');
});
$root.addEventListener('paste', e => {
  if (e.target.id !== 'msg') return;
  const images = Array.from(e.clipboardData?.files || []).filter(file=>file.type.startsWith('image/'));
  if (!images.length) return;
  e.preventDefault(); void addDraftImages(images);
});
$root.addEventListener('dragover', (e) => {
  if (e.target.closest('.comp') && Array.from(e.dataTransfer?.types || []).includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect='copy'; return; }
  if(draggedChannel && e.target.closest('[data-sort-id]')?.parentElement===draggedChannel.parentElement){ e.preventDefault(); return; }
  const row = e.target && e.target.closest ? e.target.closest('[data-role-drag]') : null;
  if (!row || !A.roleDragId || !A.modal || A.modal.type !== 'server-roles') return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  $root.querySelectorAll('[data-role-drag]').forEach((el) => el.classList.toggle('drag-over', el === row));
});
$root.addEventListener('drop', (e) => {
  if (e.target.closest('.comp') && e.dataTransfer?.files?.length) { e.preventDefault(); void addDraftImages(e.dataTransfer.files); return; }
  if(draggedChannel){ e.preventDefault(); moveChannel(draggedChannel,e.target.closest('[data-sort-id]')); draggedChannel=null; return; }
  const row = e.target && e.target.closest ? e.target.closest('[data-role-drag]') : null;
  if (!row || !A.roleDragId || !A.modal || A.modal.type !== 'server-roles') return;
  e.preventDefault();
  const valid = (curServer() && curServer().roles || []).filter((r) => serverCanManageRole(curServer(), r)).map((r) => r.id);
  const order = (A.modal.roleOrder || valid).slice();
  const from = order.indexOf(A.roleDragId), to = order.indexOf(row.dataset.roleDrag);
  const dragged = A.roleDragId;
  A.roleDragId = null;
  $root.querySelectorAll('[data-role-drag]').forEach((el) => el.classList.remove('dragging','drag-over'));
  if (from < 0 || to < 0 || from === to) return;
  order.splice(from, 1);
  order.splice(to, 0, dragged);
  persistServerRoleOrder(order);
});
$root.addEventListener('dragend', () => {
  A.roleDragId = null;
  $root.querySelectorAll('[data-role-drag]').forEach((el) => el.classList.remove('dragging','drag-over'));
});
$root.addEventListener('wheel', (e) => {
  const c = e.target && e.target.closest ? e.target.closest('#scar') : null;
  if (!c || e.ctrlKey || c.scrollWidth <= c.clientWidth) return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, max = c.scrollWidth - c.clientWidth;
  if ((d < 0 && c.scrollLeft <= 0) || (d > 0 && c.scrollLeft >= max - 1)) return;
  e.preventDefault(); c.scrollLeft += d;
}, { passive: false });
$root.addEventListener('change', (e) => {
  const t = e.target;
  if(t.id==='ev-room' && A?.modal?.type==='events'){
    A.modal.evRoom=t.value; render(); document.getElementById('ev-room')?.focus(); return;
  }
  if(A?.modal?.section==='directory'){
    const m=A.modal;
    if(t.hasAttribute('data-directory-filter')){m.appGroup=t.value; filterDirectory(m); return;}
    if(t.hasAttribute('data-directory-channel')){m.appDraft ||= {}; m.appDraft.channel=t.value; return;}
  }
  if (t.id === 'role-access-select' && A.modal?.type === 'server-roles' && curServer()) {
    A.modal.accessRole = t.value;
    document.getElementById('role-access-result').innerHTML = roleAccessHTML(curServer(), t.value);
    return;
  }
  if (t.hasAttribute('data-audit-filter') && A.modal && A.modal.type === 'audit-log') {
    const m = A.modal; m.auditAction = t.value; if (!m.loading) loadServerAuditLog(m, true); return;
  }
  if(t.hasAttribute('data-hook-file')){prepareHookAvatar(t);return;}
  if(t.id==='emote-file' && t.files?.length){changeEmote(t.files[0]);return;}
  if (t.id==='sn-icon-file' && t.files?.length) { selectCreationIcon(A.modal,t.files[0]); return; }
  if (t.dataset.serverAsset && A.modal && A.modal.type === 'server-settings') {
    uploadServerAsset(t);
    return;
  }
  if (t.dataset.guide) return trackGuideField(t);
  if (t.dataset.appBind && t.dataset.appBind.startsWith('m:') && A.modal && A.modal.type === 'server-role-edit') {
    const field = t.dataset.appBind.slice(2);
    A.modal[field] = t.value;
    if (A.modal.draft) A.modal.draft[field] = t.value;
    updateServerRolePreview(A.modal);
    return;
  }
  if (t.dataset.appBind && t.dataset.appBind.startsWith('m:') && A.modal && A.modal.type === 'server-settings') {
    const field = t.dataset.appBind.slice(2);
    if (updateServerConfirmation(A.modal,field,t.value)) return;
    A.modal.draft[field] = t.value;
    updateServerSettingsPreview(A.modal);
    return;
  }
  if (t.dataset.appBind && t.dataset.appBind.startsWith('m:') && A.modal && A.modal.type === 'channel-permissions') {
    const field = t.dataset.appBind.slice(2), m = A.modal, srv = curServer();
    if (field === 'targetType') {
      m.targetType = t.value;
      const choices = m.targetType === 'role'
        ? (srv && srv.roles || []).filter((r) => !r.is_default)
        : m.targetType === 'member' ? Object.values(srv && srv.byId || {}) : [];
      m.targetId = m.targetType === 'everyone' ? '' : (choices[0] ? choices[0].id : '');
      hydrateChannelPermissionEditor(m, srv);
      render();
    } else if (field === 'targetId') {
      m.targetId = t.value;
      hydrateChannelPermissionEditor(m, srv);
      render();
    }
    return;
  }
  const b = t.dataset.bind;
  if (!b) return;
  if (t.type === 'checkbox') setPath(b, t.checked);
  else if (t.tagName === 'SELECT') { setPath(b, t.value); if (S.r.touched) render(); }
});
$root.addEventListener('keydown', (e) => {
  if (e.target.id === 'member-nick' && e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    $root.querySelector('[data-act="members-save"]')?.click();
    return;
  }
  if (e.target.id === 'msg' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); }
  if (e.target.id === 'gif-query' && e.key === 'Enter') { e.preventDefault(); const b = document.querySelector('[data-act="gif-search"]'); if (b) b.click(); }
  if (e.target.id === 'af-user' && e.key === 'Enter') { e.preventDefault(); afSend(); }
  if(e.target.id==='incident-search'&&e.key==='Enter'){e.preventDefault();$root.querySelector('[data-act="incident-search"]')?.click();return;}
  if (e.target.id === 'qs-in' && e.key === 'Enter') { e.preventDefault(); const b = document.querySelector('#qsres .qr'); if (b) b.click(); }
  if (e.target.matches && e.target.matches('.server-audit-search-input') && e.key === 'Enter') { e.preventDefault(); const m = A && A.modal; if (m && m.type === 'audit-log' && !m.loading) loadServerAuditLog(m, true); }
  if (e.target.matches && e.target.matches('.modal input[data-mf]') && e.key === 'Enter') { e.preventDefault(); modalSubmit(); }
});
document.addEventListener('keydown', (e) => {
  if (IMAGE_VIEWER) return;
  if (e.key === 'Escape' && S.view === 'app' && A.adminOpen) { A.adminOpen = false; if (window.SQ_ADMIN) window.SQ_ADMIN.close(); render(); return; }
  if (e.key === 'Escape' && S.view === 'app' && A.modal) { e.preventDefault(); closeModal(); return; }
  if (e.key === 'Escape' && S.view === 'app' && (A.panel || A.emojiOpen || A.pop || A.drawer)) { A.panel = null; A.emojiOpen = false; A.pop = null; A.drawer = false; render(); }
});
$root.addEventListener('submit', (e) => {
  e.preventDefault();
  const fn = { login: doLogin, logintotp: doLoginTotp, register: doRegister, verify: doVerify, forgot: doForgot, newpass: doReset }[e.target.dataset.form];
  if (fn) fn();
});
$root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (S.view === 'app') {
    if (el) { appAction(el.dataset.act, el, e); return; }
    if (A.emojiOpen || (A.pop && !e.target.closest('.pop'))) { A.emojiOpen = false; if (!e.target.closest('.pop')) A.pop = null; render(); }
    return;
  }
  if (!el) return;
  switch (el.dataset.act) {
    case 'preview-retry': location.reload(); break;
    case 'login-rec': S.lRecUse = !S.lRecUse; S.lCode = ''; render(); break;
    case 'toggle-pw': {
      const input = document.getElementById(el.dataset.target); if (!input) break;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      el.textContent = show ? 'Ocultar' : 'Mostrar'; el.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
      const bind = el.dataset.bindShow;
      if (bind === 'lPw') S.lShow = show; else if (bind === 'r.pass') S.r.show = show; else if (bind === 'n.pass') { S.n.show = show; const c = document.getElementById('n-conf'); if (c) c.type = show ? 'text' : 'password'; }
      break;
    }
    case 'to-login': go('login'); break;
    case 'to-register': go('register'); break;
    case 'to-totp': S.lTotp = true; S.lCode = ''; S.lErr = ''; S.lTouched = false; S.lMfa = false; render(); break;
    case 'to-pw': S.lTotp = false; S.lCode = ''; S.lErr = ''; S.lTouched = false; render(); break;
    case 'to-forgot': S.f.err = ''; go('forgot'); break;
    case 'to-app': go('app'); break;
    case 'resend': doResend(); break;
    case 'resend-reset': doResendReset(); break;
    case 'manual-code': S.n = Object.assign(freshN(), { email: S.f.email, manual: true }); S.view = 'newPass'; history.replaceState(null, '', location.pathname + '#new-password'); render({ top: true }); setTimeout(() => { const f = document.querySelector('[data-autofocus]'); if (f) f.focus(); }, 0); break;
    case 'qr-new': qrStart(); break;
    case 'soon': e.preventDefault(); toast(el.dataset.msg || 'Em breve'); break;
    case 'get-app': e.preventDefault(); window.open('/download', '_blank', 'noopener'); break;
    case 'qr-approve': decideApprove('approve'); break;
    case 'qr-deny': decideApprove('deny'); break;
    default: break;
  }
});
document.addEventListener('keydown', (e) => {
  if (!IMAGE_VIEWER) return;
  if (e.key === 'Escape') { e.preventDefault(); closeImageViewer(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); navigateImageViewer(e.key==='ArrowLeft'?-1:1); }
  else if (e.key === 'Tab') {
    const buttons=Array.from(document.querySelectorAll('.img-lightbox button:not(:disabled)'));
    const first=buttons[0], last=buttons[buttons.length-1];
    if(first && (!buttons.includes(document.activeElement) || (e.shiftKey ? document.activeElement===first : document.activeElement===last))) { e.preventDefault(); (e.shiftKey?last:first).focus(); }
  }
  else if (e.key === '+' || e.key === '=') imageZoom(0.25);
  else if (e.key === '-' || e.key === '_') imageZoom(-0.25);
  else if (e.key === '0') imageZoom(1 - IMAGE_VIEWER.zoom);
});
$root.addEventListener('load', (e) => {
  const image = e.target;
  const attachment = image.closest?.('.att[data-att-path]');
  if (attachment && image.naturalWidth && image.naturalHeight) {
    const path = attachment.dataset.attPath;
    if (ATT_IMAGE_SIZE.size >= 256 && !ATT_IMAGE_SIZE.has(path)) ATT_IMAGE_SIZE.delete(ATT_IMAGE_SIZE.keys().next().value);
    ATT_IMAGE_SIZE.set(path, { width: image.naturalWidth, height: image.naturalHeight });
  }
}, true);
document.addEventListener('pointerdown', () => { document.documentElement.dataset.focusInput = 'pointer'; }, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
    document.documentElement.dataset.focusInput = 'keyboard';
  }
}, true);

document.addEventListener('wheel', (e) => {
  if (!IMAGE_VIEWER || !e.deltaY || !e.target.closest('.img-lb-photo')) return;
  e.preventDefault();
  imageZoom(e.deltaY < 0 ? 0.15 : -0.15);
}, { passive: false });

let imageTouch=null, imageLastTap=null;
$root.addEventListener('touchstart',e=>{
  const viewer=IMAGE_VIEWER;
  if(!viewer || !e.target.closest('.img-lb-stage') || e.touches.length!==1) { imageTouch=null; imageLastTap=null; return; }
  const p=e.touches[0];
  imageTouch={viewer,index:viewer.index,x:p.clientX,y:p.clientY,t:Date.now(),photo:!!e.target.closest('.img-lb-photo')};
},{passive:true});
$root.addEventListener('touchcancel',()=>{imageTouch=null;imageLastTap=null;},{passive:true});
$root.addEventListener('touchend',e=>{
  const start=imageTouch; imageTouch=null;
  if(!start || IMAGE_VIEWER!==start.viewer || start.index!==IMAGE_VIEWER.index || e.touches.length || e.changedTouches.length!==1) return;
  const p=e.changedTouches[0], dx=p.clientX-start.x,dy=p.clientY-start.y, now=Date.now();
  if(IMAGE_VIEWER.zoom===1 && now-start.t<700 && Math.abs(dx)>=55 && Math.abs(dx)>Math.abs(dy)*1.5) {
    imageLastTap=null; navigateImageViewer(dx<0?1:-1); return;
  }
  if(!start.photo || Math.hypot(dx,dy)>12 || now-start.t>300) {imageLastTap=null;return;}
  const last=imageLastTap;
  if(last && last.viewer===IMAGE_VIEWER && last.index===IMAGE_VIEWER.index && now-last.t<320 && Math.hypot(p.clientX-last.x,p.clientY-last.y)<30) {
    imageLastTap=null; imageZoom((IMAGE_VIEWER.zoom===1?2:1)-IMAGE_VIEWER.zoom);
  } else imageLastTap={viewer:IMAGE_VIEWER,index:IMAGE_VIEWER.index,t:now,x:p.clientX,y:p.clientY};
},{passive:true});

function speakMessage(messageId) {
  if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') { toast('Este navegador não oferece leitura de mensagens em voz alta.'); return false; }
  const message = (A && A.threads && A.threads[curKey()] || []).find((item) => String(item.id) === String(messageId));
  if (!message) { toast('Esta mensagem não está mais disponível.'); return false; }
  let text = String(message.text || '').trim();
  if (/^::sticker::/.test(text)) text = 'Figurinha ' + text.slice(11);
  else if (/^::gif::/.test(text)) text = 'GIF enviado.';
  else if (/^::server-invite::/.test(text)) text = 'Convite para um servidor da Shiqi.';
  else if (!text && message.img) text = message.alt || 'Imagem anexada.';
  else if (text === '📷 Imagem' && message.img) text = message.alt || 'Imagem anexada.';
  text = text.replace(/\|\|/g, '').replace(/https?:\/\/\S+/gi, 'link').trim();
  if (!text) { toast('Esta mensagem não contém texto para ler.'); return false; }
  const utterance = new window.SpeechSynthesisUtterance(text);
  utterance.lang = 'pt-BR';
  utterance.rate = Math.min(3, Math.max(0.5, Number(window.SQ_SET && window.SQ_SET.P('tts_rate')) || 1));
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance);
  return true;
}
function openChatMenu(target, x, y) {
  if (S.view !== 'app' || !A || A.world !== 'ready' || IMAGE_VIEWER) return false;
  const personTarget = target.closest('.dmr[data-id], .fmain[data-id], .an[data-id], [data-dm-peer]');
  const friendId = personTarget?.dataset.id || personTarget?.dataset.dmPeer;
  const messageId = target.closest('[data-message-id]')?.dataset.messageId;
  const action = (act, id, label, danger = false) =>
    `<button type="button" class="pi${danger ? ' bad' : ''}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;

  let content;
  if (friendId) {
    const person = findPerson(friendId);
    if (!person) return false;
    content = action('profile', friendId, 'Ver perfil');
    if (friendId !== myId()) {
      content += action('dm-open', friendId, 'Enviar mensagem');
      if (A.friends.some((friend) => friend.id === friendId)) content += action('fr-remove', friendId, 'Desfazer amizade');
      const blocked = A.blocked.has(friendId);
      content += action(blocked ? 'fr-unblock' : 'fr-block', friendId, blocked ? 'Desbloquear' : 'Bloquear', !blocked);
    }
  } else {
    const item = (A.threads[curKey()] || []).find((message) => String(message.id) === messageId);
    if (!item) return false;
    const own = item.from === myId();
    content = SPV('msg_react', true)
      ? '<div class="ctx-reactions" aria-label="Reações rápidas">' + ['👍', '💯', '❤️', '👀'].map((emoji) =>
        `<button type="button" data-act="rx" data-id="${esc(messageId)}" data-e="${emoji}" aria-label="Reagir com ${emoji}">${emoji}</button>`).join('') + '</div>' +
        action('rx-pick', messageId, 'Adicionar reação')
      : '';
    content += action('msg-speak', messageId, 'Ler mensagem em voz alta');
    content += action('thread-open', messageId, 'Responder em tópico');
    if (!own && A.view==='server' && curServer()) content += action('report-message',messageId,'Denunciar mensagem',true);
    if (own) content += action('msg-edit', messageId, 'Editar mensagem');
    if (own || (A.view === 'server' && curServer()?.owner === myId())) content += action('msg-del', messageId, 'Excluir mensagem', true);
    content += action('profile', item.from, 'Ver perfil');
  }

  document.getElementById('sq-context-menu')?.remove();
  const menu = document.createElement('div');
  menu.id = 'sq-context-menu';
  menu.className = 'pop fm ctx-menu';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', friendId ? 'Ações da pessoa' : 'Ações da mensagem');
  menu.innerHTML = content;
  $root.appendChild(menu);
  const bounds = menu.getBoundingClientRect();
  const scale = menu.currentCSSZoom || 1;
  menu.style.left = Math.max(8, Math.min(x, innerWidth - bounds.width - 8)) / scale + 'px';
  menu.style.top = Math.max(8, Math.min(y, innerHeight - bounds.height - 8)) / scale + 'px';
  menu.querySelector('button')?.focus({ preventScroll: true });
  return true;
}

document.addEventListener('contextmenu', (e) => {
  const bounds = e.target.getBoundingClientRect();
  const keyboard = !e.clientX && !e.clientY;
  if (openChatMenu(e.target, keyboard ? bounds.left : e.clientX, keyboard ? bounds.bottom : e.clientY)) e.preventDefault();
});
document.addEventListener('keydown', (e) => {
  const menu = document.getElementById('sq-context-menu');
  if (menu && e.key === 'Escape') { e.preventDefault(); menu.remove(); return; }
  if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
  const bounds = e.target.getBoundingClientRect();
  if (openChatMenu(e.target, bounds.left, bounds.bottom)) e.preventDefault();
});
document.addEventListener('click', (e) => {
  const menu = document.getElementById('sq-context-menu');
  if (!menu || e.target.closest('[data-act="message-menu"]')) return;
  if (!menu.contains(e.target) || e.target.closest('button')) menu.remove();
});
addEventListener('hashchange', route);
addEventListener('popstate', () => { if (pathRoute()) route(); else if (!location.hash) route(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.view === 'login' && S.qr && S.qr.state === 'ready') qrTick(); });

/* ------------------------------------------------------ Preview guest setup */
async function ensurePreviewGuestProfile() {
  if (!C || C.ENVIRONMENT !== 'preview' || !S.session ||
      !S.session.user || S.session.user.is_anonymous !== true) return;
  try {
    const result = await api('/guest/init', {}, S.session.access_token);
    if (!result || !result.profile) throw new Error('guest_profile_missing');
    S.profile = result.profile;
    store.set('sq.profile', S.profile);
  } catch (error) {
    S.previewGuestFailed = true;
    console.error('[Shiqi Preview] Não foi possível preparar o perfil de visitante:', error);
  }
}

/* --------------------------------------------------------------- boot */
/* Apertar para Falar: segure Ctrl direito enquanto estiver numa sala de voz */
(function ptt() {
  const set = (v, e) => { if (!A || !!A.pttDown === v) return; A.pttDown = v; voiceApply(); const el = document.querySelector('.x-ptt'); if (el) el.classList.toggle('on', v); };
  window.addEventListener('keydown', (e) => { if (e.code === 'ControlRight') set(true); });
  window.addEventListener('keyup', (e) => { if (e.code === 'ControlRight') set(false); });
  window.addEventListener('blur', () => set(false));
})();
(async function boot() {
  S.session = store.get('sq.session'); S.profile = store.get('sq.profile');
  if (S.session) {
    const valid = await validateStoredSession();
    // Discard any previously cached anonymous Preview session: always show normal login.
    if (valid && C && C.ENVIRONMENT === 'preview' &&
        S.session.user && S.session.user.is_anonymous === true) {
      clearSession();
    } else if (valid && !S.profile) {
      await loadProfile();
    }
  }

  // Preview e produção iniciam pelo fluxo normal de autenticação.
  route();
})();
try { window.matchMedia('(min-width:901px)').addEventListener('change', () => { if (S.view === 'app' && A && (A.vpage || A.voice)) render(); }); } catch (e) { /* navegador antigo */ }
})();
