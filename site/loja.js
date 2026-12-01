(() => {
'use strict';

/* =====================================================================
   Shiqi. — Loja, Missões e assinatura única Shiqi Turbo (rota interna `plus` mantida por compatibilidade).
   As páginas são desenhadas aqui e encaixadas no menu principal pelo app.js
   (window.SQ_SHOP.shopHTML / questsHTML / plusHTML). O Shiqi Turbo possui
   checkout recorrente integrado ao Mercado Pago em ambiente de teste.
   O catálogo de itens é sincronizado com o backend; missões continuam demonstrativas.
   ===================================================================== */

const api = () => window.SQ_API || {};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (d, s = 18, c = '#33333A', w = 1.7) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  r: '<path d="m9 6 6 6-6 6"/>', l: '<path d="m15 6-6 6 6 6"/>', d: '<path d="m6 9 6 6 6-6"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="m12 7.5 1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5z"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  shop: '<path d="M4 9h16l-1-4H5z"/><path d="M5 9v10h14V9"/><path d="M9 19v-5h6v5"/>',
  check: '<path d="m5 12 5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M8 5v14l11-7z"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  quest: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v5l3 2"/>', gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M3 9h18M12 9c-3 0-4-4-1.5-4S12 9 12 9zm0 0c3 0 4-4 1.5-4S12 9 12 9z"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>', pal: '<path d="M12 4a8 8 0 1 0 0 16c1.5 0 2-1 1.4-2-.6-1 0-2 1.2-2H17a3 3 0 0 0 3-3 8 8 0 0 0-8-9z"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="8" r="1"/><circle cx="16" cy="11" r="1"/>'
};

/* ------------------------------------------------------------ catálogo */
const COLS = [
  { id: 'neo', n: 'Cidade Neon', a: ['#8F7BD8', '#E897AB', '#7DB8CF'], th: 'Ficção Científica', names: ['Sakura Néon', 'Pulso Elétrico', 'Garota do Metrô', 'Robô Gentil', 'Chuva Rosa', 'Ciberlua'] },
  { id: 'duelo', n: 'Duelo de Heróis', a: ['#D9697A', '#EBBA6C', '#33333A'], th: 'Jogos', names: ['Máscara Escarlate', 'Garra Dourada', 'Capa Rubra', 'Lâmina Gêmea', 'Escudo Solar', 'Herói Anônimo'] },
  { id: 'noite', n: 'Noite Sombria', a: ['#55555F', '#E8A06B', '#9D8CCF'], th: 'Fantasia', names: ['Lua Negra', 'Teias de Sangue', 'Corvos da Lua', 'A Entidade', 'Ganchos Rubros', 'Névoa de Outono'] },
  { id: 'festa', n: 'Festa das Flores', a: ['#E8A06B', '#E897AB', '#78BE9D'], th: 'Fofo e Aconchegante', names: ['Oferenda', 'Papel Picado', 'Caveirinha', 'Alebrije', 'Pétalas Douradas', 'Velas de Mel'] },
  { id: 'inverno', n: 'Lenda do Inverno', a: ['#7DB8CF', '#9D8CCF', '#F2F2F7'], th: 'Fantasia', names: ['Rei Abóbora', 'Poção da Sally', 'Guardião Fantasma', 'Cão de Neve', 'Lanterna Azul', 'Coroa de Gelo'] },
  { id: 'lofi', n: 'Vibes LoFi', a: ['#78BE9D', '#EBBA6C', '#7DB8CF'], th: 'Fofo e Aconchegante', names: ['Vibrações de Plantas', 'Chromawave', 'Gato Aconchegante', 'Oásis', 'Chá da Tarde', 'Vinil Sonolento'] }
];
const COLORS = [['Roxo', '#9D8CCF'], ['Azul', '#7DB8CF'], ['Verde', '#78BE9D'], ['Marrom', '#B58B6B'], ['Amarelo', '#EBBA6C'], ['Laranja', '#E8A06B'], ['Vermelho', '#D9697A'], ['Rosa', '#E897AB'], ['Branco', '#F2F2F7'], ['Preto', '#33333A']];
const THEMES = ['Anime', 'Jogos', 'Fofo e Aconchegante', 'Comida e Bebidas', 'Ficção Científica', 'Fantasia', 'Animais Selvagens e de Estimação'];
const TYPES = [['decor', 'Decorações de avatar'], ['plate', 'Placas de identificação'], ['effect', 'Efeitos de perfil'], ['frame', 'Molduras de perfil'], ['pack', 'Pacotes']];
const TLABEL = { decor: 'Decoração de avatar', plate: 'Placa de identificação', effect: 'Efeito de perfil', frame: 'Moldura de perfil', pack: 'Pacote', credit: 'Crédito', badge: 'Insígnia' };

const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h; };
const CATALOG = [];
COLS.forEach((c, ci) => {
  c.names.forEach((nm, i) => {
    const a = [c.a[(i) % 3], c.a[(i + 1) % 3], c.a[(i + 2) % 3]], h = hash(c.id + nm);
    const base = { col: c.id, th: i % 4 === 3 ? THEMES[(h + 3) % THEMES.length] : c.th, cl: COLORS[(h >>> 3) % COLORS.length][0], a, o: ci * 100 + i };
    if (i < 4) { const k = [3, 4, 3, 2][i]; const p = [4999, 7290, 4999, 4099][(i + ci) % 4]; CATALOG.push(Object.assign({}, base, { id: c.id + '-k' + i, t: 'pack', n: k + 'x Pacote ' + nm, p, off: [43, 37, 30, 29, 41, 12][(i + ci) % 6] })); }
    CATALOG.push(Object.assign({}, base, { id: c.id + '-d' + i, t: 'decor', n: nm, p: 2899 }));
    CATALOG.push(Object.assign({}, base, { id: c.id + '-e' + i, t: 'effect', n: nm, p: 2899 }));
    CATALOG.push(Object.assign({}, base, { id: c.id + '-f' + i, t: 'frame', n: nm, p: 2899 }));
    CATALOG.push(Object.assign({}, base, { id: c.id + '-p' + i, t: 'plate', n: nm, p: 1900 }));
  });
});
const PONTOS = [
  ['credit', 'Crédito Shiqi Turbo de 3 dias', 1400, ['#9D8CCF', '#E897AB', '#7DB8CF'], 1], ['badge', 'Insígnia de Aprendiz dos Pontos', 120, ['#7DB8CF', '#9D8CCF', '#fff'], 1],
  ['pack', '3x Pacote Turbilhão Infinito', 8900, ['#9D8CCF', '#7DB8CF', '#E897AB'], 1, 15], ['plate', 'Névoas Mágicas', 3500, ['#7DB8CF', '#9D8CCF', '#E897AB'], 1],
  ['decor', 'Névoas Mágicas', 3500, ['#9D8CCF', '#7DB8CF', '#E897AB'], 1], ['plate', 'Turbilhão Infinito', 3500, ['#9D8CCF', '#E897AB', '#7DB8CF'], 1],
  ['decor', 'Turbilhão Infinito', 3500, ['#7DB8CF', '#9D8CCF', '#E897AB'], 1], ['effect', 'Névoas Mágicas', 3500, ['#9D8CCF', '#E897AB', '#7DB8CF'], 1],
  ['pack', '3x Pacote Brumas Mágicas', 8900, ['#7DB8CF', '#9D8CCF', '#78BE9D'], 1, 15], ['effect', 'Turbilhão Infinito', 3500, ['#7DB8CF', '#9D8CCF', '#E897AB'], 1],
  ['decor', 'Portal da Ponderação', 3500, ['#78BE9D', '#7DB8CF', '#9D8CCF'], 1],
  ['pack', '2x Pacote Furioso', 7600, ['#D9697A', '#EBBA6C', '#33333A'], 0, 7], ['decor', 'Sentindo-se Delicioso', 4100, ['#78BE9D', '#7DB8CF', '#EBBA6C'], 0],
  ['pack', '3x Pacote Folhagem de Outono', 11000, ['#E8A06B', '#EBBA6C', '#B58B6B'], 0, 11], ['decor', 'Rosas Sombrias', 4100, ['#9D8CCF', '#D9697A', '#33333A'], 0],
  ['pack', '2x Pacote Brilho Neon', 7600, ['#E897AB', '#9D8CCF', '#7DB8CF'], 0, 7], ['pack', '2x Pacote Aura Elétrica', 7600, ['#9A9AA7', '#7DB8CF', '#fff'], 0, 7],
  ['plate', 'Áries', 4100, ['#E8A06B', '#D9697A', '#EBBA6C'], 0], ['effect', 'Corações Mágicos', 4100, ['#E897AB', '#9D8CCF', '#D9697A'], 0],
  ['pack', '3x Pacote Cérbero', 11000, ['#9D8CCF', '#33333A', '#7DB8CF'], 0, 11], ['decor', 'Dossel e Chuva', 4100, ['#78BE9D', '#7DB8CF', '#fff'], 0],
  ['plate', 'Sol e Lua', 4100, ['#EBBA6C', '#7DB8CF', '#9D8CCF'], 0], ['effect', 'Portal para o Além', 4100, ['#E897AB', '#9D8CCF', '#7DB8CF'], 0]
].map((x, i) => ({ id: 'pt' + i, t: x[0], n: x[1], pts: x[2], a: x[3], excl: !!x[4], off: x[5] || 0, col: 'pontos', th: 'Fantasia', cl: 'Roxo', o: 900 + i }));
const ALL = CATALOG.concat(PONTOS);
const byId = (id) => ALL.find((x) => x.id === id);

/* ------------------------------------------------------------ arte (só CSS) */
function art(it, big) {
  const st = `--a:${it.a[0]};--b:${it.a[1]};--c:${it.a[2] || it.a[0]}`;
  const k = big === 'ov' ? ' ov' : big ? ' big' : '';
  switch (it.t) {
    case 'decor': return `<span class="ja d${k}" style="${st}">${big === 'ov' ? '' : '<i class="av"></i>'}<i class="rg"></i><i class="sp s1"></i><i class="sp s2"></i></span>`;
    case 'plate': return `<span class="ja p${k}" style="${st}"><i class="av"></i><i class="ln"></i><i class="gl"></i></span>`;
    case 'effect': return `<span class="ja e${k}" style="${st}"><i class="cd"></i><i class="gl"></i><i class="sp s1"></i><i class="sp s2"></i></span>`;
    case 'frame': return `<span class="ja f${k}" style="${st}"><i class="cd"></i><i class="br"></i></span>`;
    case 'credit': return `<span class="ja c${k}" style="${st}"><i class="cn"></i><i class="cn c2"></i></span>`;
    case 'badge': return `<span class="ja b${k}" style="${st}"><i class="gm"></i></span>`;
    default: return `<span class="ja k${k}" style="${st}"><i class="cd"></i><i class="br"></i><i class="av"></i><i class="rg"></i><i class="ln"></i></span>`;
  }
}
const money = (c) => 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
const priceHTML = (it) => (it.pts
  ? `<span class="jpr">${ic(I.coin, 13, '#55555F', 1.8)}${it.pts}${it.off ? ` <em>(-${it.off}%)</em>` : ''}</span>`
  : `<span class="jpr">${money(storeCatalogBySku[it.id]?.price_cents ?? it.p)}${it.off ? ` <em>(-${it.off}%)</em>` : ''}</span>`);

/* ------------------------------------------------------------ estado */
const ST = { tab: 'feat', sort: 'foryou', seed: 1, types: [], theme: '', color: '', pts: false, hide: false, page: 1, q: '', dd: null, item: null, col: '', plan: 'year', qtab: 'all', qdone: {}, wishOpen: false };
const uid = () => (api().me && api().me() && api().me().id) || 'anon';
const wishKey = () => 'sq.wish.' + uid();
let wish = null;
let storeCatalogLoaded = false;
let storeCatalogUserId = '';
let storeCatalogRequest = 0;
let storeCatalogBySku = Object.create(null);
let storeOwnedBySku = Object.create(null);
let storeEquippedBySku = Object.create(null);
let storeCheckoutBusy = false;
let storeEquipBusy = false;
const getWish = () => { if (!wish) { try { wish = JSON.parse(localStorage.getItem(wishKey()) || '[]') || []; } catch (e) { wish = []; } } return wish; };
const toggleWish = (id) => { const w = getWish(), i = w.indexOf(id); if (i >= 0) w.splice(i, 1); else w.push(id); try { localStorage.setItem(wishKey(), JSON.stringify(w)); } catch (e) { /* sem armazenamento */ } };
const soon = (msg) => { const t = api().toast; if (t) t(msg || 'Isso chega em breve'); };

/* ------------------------------------------------------------ peças */
function tile(it) {
  const on = getWish().includes(it.id);
  return `<div class="jt" role="button" tabindex="0" data-lj="item" data-id="${it.id}" aria-label="${esc(it.n)}">${it.excl ? `<span class="jx">${ic(I.coin, 11, '#1D1D22', 2)}EXCLUSIVO PARA PONTOS</span>` : ''}<button type="button" class="jh${on ? ' on' : ''}" data-lj="wish" data-id="${it.id}" aria-pressed="${on}" aria-label="Lista de desejos">${ic(I.heart, 15, on ? '#fff' : '#33333A', 2)}</button><span class="jart">${art(it)}</span><span class="jn">${esc(it.n)}</span>${priceHTML(it)}</div>`;
}
const grid = (list, cls) => `<div class="jg${cls ? ' ' + cls : ''}">${list.map(tile).join('')}</div>`;
function sortList(list) {
  const l = list.slice();
  if (ST.sort === 'low') l.sort((a, b) => (a.p || a.pts) - (b.p || b.pts));
  else if (ST.sort === 'high') l.sort((a, b) => (b.p || b.pts) - (a.p || a.pts));
  else if (ST.sort === 'name') l.sort((a, b) => a.n.localeCompare(b.n));
  else if (ST.sort === 'new') l.sort((a, b) => b.o - a.o);
  else if (ST.sort === 'pop') l.sort((a, b) => hash(a.id + 'p' + ST.seed) - hash(b.id + 'p' + ST.seed));
  else l.sort((a, b) => hash(a.id + ST.seed) - hash(b.id + ST.seed));
  return l;
}
const SORTS = [['foryou', 'Para você'], ['new', 'Adicionados recentemente'], ['low', 'Menor preço'], ['high', 'Maior preço'], ['name', 'Nome (A–Z)']];
const sel = (key, val, opts) => `<select class="jsel" data-lj-sel="${key}" aria-label="Ordenar por">${opts.map((o) => `<option value="${o[0]}"${o[0] === val ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
const banner = (c, label, cta, act, extra) => `<div class="jb" style="--a:${c.a[0]};--b:${c.a[1]};--c:${c.a[2]}"><div class="jbt"><b>${esc(c.n)}</b><small>${esc(label || '')}</small></div>${cta ? `<button type="button" class="jcta" data-lj="${act || 'soon'}" ${extra || ''}>${esc(cta)}</button>` : ''}<i class="jbs s1"></i><i class="jbs s2"></i><i class="jbs s3"></i></div>`;
const carousel = (id, list) => `<div class="jc"><div class="jtrack" id="${id}">${list.map(tile).join('')}</div><button type="button" class="jarr" data-lj="scroll" data-t="${id}" aria-label="Ver mais">${ic(I.r, 16, '#1D1D22', 2.2)}</button></div>`;

/* ------------------------------------------------------------ cabeçalho */
function head(title, icon, tabs) {
  return `<header class="x-ph lj-h"><div class="pt">${ic(icon, 22, '#33333A', 1.6)}</div>${tabs}</header>`;
}
function shopHead() {
  const t = (k, l, dd) => `<span class="jdd${dd ? ' has' : ''}"><button type="button" class="ftab${ST.tab === k ? ' on' : ''}" data-lj="${dd ? 'dd' : 'tab'}" data-k="${k}" aria-pressed="${ST.tab === k}"${dd ? ` aria-haspopup="true" aria-expanded="${ST.dd === k}"` : ''}>${l}${dd ? ic(I.d, 13, 'currentColor', 2.2) : ''}</button>${dd && ST.dd === k ? ddMenu(k) : ''}</span>`;
  return `<header class="x-ph lj-h"><div class="pt">${ic(I.shop, 22, '#33333A', 1.6)}</div><i class="dotsep" aria-hidden="true"></i>
  ${t('feat', 'Destaques')}${t('browse', 'Navegar', true)}${t('points', 'Loja de Pontos')}${t('games', 'Lojas do jogo', true)}
  <span class="tsp"></span><label class="jsearch">${ic(I.search, 15, '#55555F', 1.9)}<input id="lj-q" type="search" placeholder="Buscar na loja" value="${esc(ST.q)}" autocomplete="off" aria-label="Buscar na loja"></label>
  <button type="button" class="hov sq${ST.tab === 'wish' ? ' sel' : ''}" data-lj="wishtab" aria-label="Lista de desejos" title="Lista de desejos">${ic(I.heart, 18, '#33333A', 1.8)}</button>
  <span class="jpts" title="Seus Pontos">${ic(I.coin, 17, '#33333A', 1.7)}0</span></header>`;
}
function ddMenu(k) {
  if (k === 'games') return `<div class="pop jmenu" role="menu"><button type="button" class="pi" data-lj="soon" data-msg="As lojas de jogos chegam em breve"><span class="tx"><b>Em breve</b><small>Lojas de jogos parceiros</small></span></button></div>`;
  return `<div class="pop jmenu" role="menu"><button type="button" class="pi" data-lj="browse" data-type=""><span class="tx"><b>Tudo</b></span></button>${TYPES.map((x) => `<button type="button" class="pi" data-lj="browse" data-type="${x[0]}"><span class="tx"><b>${x[1]}</b></span></button>`).join('')}</div>`;
}

/* ------------------------------------------------------------ abas */
function featBody() {
  const hero = COLS[0], fl = sortList(CATALOG.filter((x) => x.t === 'pack' && x.col === 'neo')).slice(0, 4);
  const mid = CATALOG.filter((x) => x.col === 'lofi' && x.t !== 'plate').slice(0, 8);
  const style = sortList(CATALOG).slice(0, 40);
  return `<section class="jhero" style="--a:${hero.a[0]};--b:${hero.a[1]};--c:${hero.a[2]}"><div class="jht"><b>${esc(hero.n)}</b><small>Luzes, chuva e muito brilho</small></div><button type="button" class="jcta" data-lj="soon" data-msg="A compra de coleções chega em breve">Compre a Coleção</button><i class="jbs s1"></i><i class="jbs s2"></i><i class="jbs s3"></i></section>
  ${carousel('jc1', fl.concat(CATALOG.filter((x) => x.col === 'neo' && x.t === 'decor').slice(0, 3)))}
  <div class="jpair">${banner(COLS[1], 'Chegou a coleção', 'Bora lá!', 'soon', 'data-msg="A compra de coleções chega em breve"')}${banner(COLS[2], 'Para as noites longas', 'Bora lá!', 'soon', 'data-msg="A compra de coleções chega em breve"')}</div>
  <div class="jsec"><h2>Vibes LoFi</h2><button type="button" class="mbtn ghost sm" data-lj="col" data-c="lofi">Página da loja - Vibes LoFi</button></div>
  ${carousel('jc2', mid)}
  <div class="jsec"><h2>Encontre seu estilo ${ic(I.info, 15, '#62626D', 1.8)}</h2><span class="jctl"><label>Ordenar por</label>${sel('sort', ST.sort, SORTS)}<button type="button" class="mbtn ghost sm" data-lj="shuffle">Embaralhar!</button></span></div>
  ${grid(style)}
  <div class="jmore"><b>Tem muito mais</b><button type="button" class="mbtn" data-lj="browse" data-type="">Página da loja</button></div>
  <div class="jstrip" aria-hidden="true">${CATALOG.filter((x) => x.t === 'decor').slice(0, 12).map((x) => art(x, true)).join('')}</div>`;
}
function matches(it) {
  if (ST.types.length && !ST.types.includes(it.t)) return false;
  if (ST.theme && it.th !== ST.theme) return false;
  if (ST.color && it.cl !== ST.color) return false;
  if (ST.pts && !it.pts) return false;
  if (ST.col && it.col !== ST.col) return false;
  return true;
}
function browseBody() {
  const per = 40, list = sortList(CATALOG.filter(matches));
  const pages = Math.max(1, Math.ceil(list.length / per)); if (ST.page > pages) ST.page = pages;
  const cut = list.slice((ST.page - 1) * per, ST.page * per);
  const groups = COLS.map((c) => [c, cut.filter((x) => x.col === c.id)]).filter((g) => g[1].length);
  const side = `<aside class="jside" aria-label="Filtros"><h3>Tipo de item</h3>${TYPES.map((x) => `<label class="jck"><input type="checkbox" data-lj-ck="${x[0]}"${ST.types.includes(x[0]) ? ' checked' : ''}><span></span>${x[1]}</label>`).join('')}
  <h3>Exibir apenas</h3><label class="jck"><input type="checkbox" data-lj-ck="pts"${ST.pts ? ' checked' : ''}><span></span>Disponíveis com Pontos</label><label class="jck"><input type="checkbox" data-lj-ck="part"><span></span>Parcerias</label>
  <h3>Cor</h3><div class="jcol">${COLORS.map((c) => `<button type="button" class="jsw${ST.color === c[0] ? ' on' : ''}" data-lj="color" data-c="${c[0]}" style="background:${c[1]}" aria-label="${c[0]}" aria-pressed="${ST.color === c[0]}"></button>`).join('')}</div>
  <h3>Tema</h3>${THEMES.map((t) => `<button type="button" class="jth${ST.theme === t ? ' on' : ''}" data-lj="theme" data-t="${esc(t)}" aria-pressed="${ST.theme === t}">${ic(I.pal, 14, '#33333A', 1.7)}${esc(t)}</button>`).join('')}</aside>`;
  const main = groups.length ? groups.map(([c, items]) => `<section class="jcolg">${banner(c, '', '', '')}${grid(items)}</section>`).join('') : '<div class="jempty">Nenhum item encontrado com esses filtros.</div>';
  const pg = Array.from({ length: pages }, (_, i) => `<button type="button" class="jpg${ST.page === i + 1 ? ' on' : ''}" data-lj="page" data-n="${i + 1}" aria-current="${ST.page === i + 1}">${i + 1}</button>`).join('');
  return `<div class="jbar"><span class="jctl"><label>Ordenar por</label>${sel('sort', ST.sort, SORTS)}</span><button type="button" class="mbtn ghost sm" data-lj="hide">${ST.hide ? 'Mostrar filtros' : 'Ocultar filtros'} ${ic(I.sliders, 15, '#1D1D22', 1.8)}</button></div>
  <div class="jwrap${ST.hide ? ' nof' : ''}"><div class="jmain">${main}</div>${ST.hide ? '' : side}</div>
  <nav class="jpag" aria-label="Páginas"><button type="button" class="jpn" data-lj="page" data-n="${Math.max(1, ST.page - 1)}"${ST.page === 1 ? ' disabled' : ''}>${ic(I.l, 13, 'currentColor', 2.2)} Anterior</button>${pg}<button type="button" class="jpn" data-lj="page" data-n="${Math.min(pages, ST.page + 1)}"${ST.page === pages ? ' disabled' : ''}>Próximo ${ic(I.r, 13, 'currentColor', 2.2)}</button></nav>`;
}
function pointsBody() {
  const ex = PONTOS.filter((x) => x.excl), pop = sortList(PONTOS.filter((x) => !x.excl));
  return `<section class="jpt-hero"><div><h1>Apresentando os Pontos da Shiqi</h1><p>Recompense seu jogo. Ganhe em missões. Gaste na loja.</p></div><button type="button" class="jcta" data-lj="goquests">Ir para a página das missões</button><span class="jgem" aria-hidden="true"></span></section>
  ${grid(ex)}
  <section class="jwhat"><div><h2>O que posso conseguir com Pontos?</h2><p>Gaste Pontos em decorações exclusivas ou pegue suas favoritas na loja principal. <a href="#" data-lj="soon" data-msg="Em breve: guia dos Pontos">Saiba mais.</a></p></div><span class="jgem sm" aria-hidden="true"></span></section>
  <div class="jsec"><h2>Escolhas Populares para Pontos</h2><span class="jctl"><label>Ordenar por</label>${sel('sort', ST.sort === 'foryou' ? 'pop' : ST.sort, [['pop', 'Em alta'], ['low', 'Menor preço'], ['high', 'Maior preço'], ['name', 'Nome (A–Z)']])}<button type="button" class="mbtn ghost sm" data-lj="shuffle">Embaralhar!</button></span></div>
  ${grid(pop)}`;
}
function searchBody() {
  const q = ST.q.trim().toLowerCase();
  const list = ALL.filter((x) => x.n.toLowerCase().includes(q) || (TLABEL[x.t] || '').toLowerCase().includes(q) || x.th.toLowerCase().includes(q));
  return `<div class="jsec"><h2>Resultados para “${esc(ST.q.trim())}” <small>${list.length} ${list.length === 1 ? 'item' : 'itens'}</small></h2></div>${list.length ? grid(list.slice(0, 80)) : '<div class="jempty">Nada encontrado. Tente outra palavra.</div>'}`;
}
function wishBody() {
  const l = getWish().map(byId).filter(Boolean);
  return `<div class="jsec"><h2>Lista de desejos <small>${l.length}</small></h2></div>${l.length ? grid(l) : '<div class="jempty">Sua lista de desejos está vazia. Toque no coração de um item para guardá-lo aqui.</div>'}`;
}
function gamesBody() { return '<div class="jempty">As lojas de jogos chegam em breve.</div>'; }
function bodyHTML() {
  if (ST.q.trim()) return searchBody();
  return ({ feat: featBody, browse: browseBody, points: pointsBody, wish: wishBody, games: gamesBody }[ST.tab] || featBody)();
}
function itemModal() {
  const it = byId(ST.item); if (!it) return '';
  const on = getWish().includes(it.id);
  const purchasable = !it.pts && !!storeCatalogBySku[it.id];
  const owned = !!storeOwnedBySku[it.id];
  const equipped = !!storeEquippedBySku[it.id];
  const equipable = ['decor','effect','frame','plate'].includes(it.t);
  const action = it.pts
    ? `<button type="button" class="mbtn" data-lj="soon" data-msg="O resgate com Pontos será conectado na próxima etapa.">Resgatar com Pontos</button>`
    : owned && equipped
      ? `<button type="button" class="mbtn" disabled>Já equipado no perfil</button>`
      : owned && equipable
        ? `<button type="button" class="mbtn" data-lj="store-equip" data-sku="${esc(it.id)}" ${storeEquipBusy ? 'disabled' : ''}>${storeEquipBusy ? 'Equipando…' : 'Equipar no perfil'}</button>`
        : owned
          ? `<button type="button" class="mbtn" disabled>Item permanente no inventário</button>`
          : purchasable
            ? `<button type="button" class="mbtn" data-lj="store-buy" data-sku="${esc(it.id)}" ${storeCheckoutBusy ? 'disabled' : ''}>${storeCheckoutBusy ? 'Preparando pagamento…' : 'Comprar · item permanente'}</button>`
            : `<button type="button" class="mbtn" disabled>${storeCatalogLoaded ? 'Indisponível no momento' : 'Verificando disponibilidade…'}</button>`;
  const description = it.pts
    ? 'Este item faz parte das recompensas de Pontos.'
    : owned
      ? 'Este item já faz parte do seu inventário e continua disponível mesmo sem assinatura Turbo.'
      : 'Após a confirmação do pagamento, o item ficará permanentemente no seu inventário e poderá ser equipado mesmo sem assinatura Turbo.';
  return `<div class="jmod" data-lj="closeitem"><div class="jmb" role="dialog" aria-modal="true" aria-label="${esc(it.n)}"><button type="button" class="hov sq jx2" data-lj="closeitem" aria-label="Fechar">${ic(I.x, 16, '#55555F', 1.8)}</button>
  <div class="jpv">${art(it, true)}</div><div class="jinf"><small>${TLABEL[it.t]}${it.excl ? ' · exclusivo para Pontos' : ''}</small><h2>${esc(it.n)}</h2><div class="jpp">${priceHTML(it)}</div><p>${description}</p>
  <div class="jact">${action}<button type="button" class="mbtn ghost" data-lj="wish" data-id="${it.id}">${ic(I.heart, 15, '#1D1D22', 1.9)} ${on ? 'Na lista de desejos' : 'Lista de desejos'}</button></div></div></div></div>`;
}
function shopHTML() {
  return `${shopHead()}<div class="x-pb"><div class="lj" id="lj"><div id="lj-body">${bodyHTML()}</div></div></div>${itemModal()}`;
}

/* ------------------------------------------------------------ missões */
const QG = [
  ['Crônicas de Vale', 'Estúdio Horizonte', '20/11', 'Projeto de arma exclusivo', 'Jogue Crônicas de Vale durante 15 minutos e ganhe um item exclusivo.', 'item', 'Jogar agora', 'Aceitar missão', ['#8F7BD8', '#7DB8CF']],
  ['Exoplaneta', 'Rádio Estrela', '20/11', '700 Pontos', 'Ouça a transmissão inteira e junte 700 Pontos.', 700, 'Ouvir', 'Executar missão', ['#7DB8CF', '#78BE9D']],
  ['Onde os Ventos Se Encontram', 'Estúdio Brisa', '21/11', '200 Pontos', 'Assista ao vídeo para ganhar 200 Pontos!', 200, 'Jogar agora', 'Assistir 2m', ['#E897AB', '#9D8CCF']],
  ['Cavalo Selvagem Nove', 'Luz de Vela Filmes', '22/11', '700 Pontos', 'Encontre 9 fitas escondidas para ganhar 700 Pontos.', 700, 'Adquira seu ingresso', 'Executar missão', ['#E8A06B', '#EBBA6C']],
  ['Carta e Estrela', 'Mesa Redonda Jogos', '23/11', '200 Pontos', 'Assista ao vídeo para ganhar 200 Pontos!', 200, 'Entrar no servidor', 'Assistir 2m', ['#33333A', '#9D8CCF']],
  ['Onde os Ventos Se Encontram', 'Estúdio Brisa', '23/11', '700 Pontos', 'Jogue durante 15 minutos e ganhe 700 Pontos.', 700, 'Jogar agora', 'Aceitar missão', ['#E897AB', '#7DB8CF']],
  ['Fim da Linha', 'Estúdio Grifo', '25/11', '700 Pontos', 'Jogue Fim da Linha durante 15 minutos e ganhe 700 Pontos.', 700, 'Jogar agora', 'Aceitar missão', ['#9A9AA7', '#E8A06B']],
  ['Arena 27', 'Liga Quadra', '25/11', 'Medalha de Especialista', 'Assista ao vídeo para desbloquear uma medalha de avatar.', 'item', 'Mais detalhes', 'Assistir 1m', ['#D9697A', '#EBBA6C']],
  ['Futebol de Bolso', 'Blocos & Cia', '25/11', '700 Pontos', 'Jogue durante 15 minutos com o Shiqi aberto e ganhe 700 Pontos.', 700, 'Jogar agora', 'Aceitar missão', ['#78BE9D', '#7DB8CF']],
  ['Duna Dourada', 'Areia Pictures', '27/11', '200 Pontos', 'Assista ao vídeo para ganhar 200 Pontos!', 200, 'Entrar no servidor', 'Assistir 3m', ['#EBBA6C', '#E8A06B']],
  ['Raposa Azul', 'Fogueira Software', '29/11', '200 Pontos', 'Assista ao vídeo para ganhar 200 Pontos!', 200, 'Baixe aqui', 'Assistir 59s', ['#E8A06B', '#9D8CCF']],
  ['Shiqi', 'Shiqi', '30/11', '200 Pontos', 'Assista ao vídeo para ganhar 200 Pontos!', 200, 'Mais detalhes', 'Assistir 50s', ['#9D8CCF', '#E897AB']],
  ['Estrela Trilho', 'Cosmos Jogos', '01/12', 'Pacote de Missão da V4.7', 'Jogue durante 15 minutos e ganhe o Pacote de Missão da V4.7.', 'item', 'Jogar agora', 'Aceitar missão', ['#9D8CCF', '#D9697A']],
  ['Caçadores de Monstros', 'Estúdio Garra', '04/12', 'Decoração de avatar', 'Assista ao vídeo para desbloquear uma decoração de avatar.', 'item', 'Jogar agora', 'Assistir 2m', ['#78BE9D', '#B58B6B']],
  ['Costa Neon', 'Estúdio Maré', '07/12', 'Avatar Costa Neon', 'Assista ao vídeo para desbloquear o avatar Costa Neon.', 'item', 'Comprar agora', 'Assistir 29s', ['#E897AB', '#7DB8CF']],
  ['Exterminadores', 'Nível Infinito', '16/12', '200 Pontos', 'Assista ao trailer para ganhar 200 Pontos!', 200, 'Adicione à lista de desejos', 'Assistir 2m', ['#9A9AA7', '#E8A06B']]
];
function questCard(q, i) {
  const done = ST.qdone[i];
  const rew = typeof q[5] === 'number' ? `${ic(I.coin, 14, '#33333A', 1.8)} ${q[5]} Pontos` : q[3];
  return `<article class="jq"><div class="jqb" style="--a:${q[8][0]};--b:${q[8][1]}"><span class="jqn">${esc(q[0])}</span><button type="button" class="jqd" data-lj="soon" data-msg="Mais opções chegam em breve" aria-label="Mais opções">${ic(I.dots, 16, '#fff', 2)}</button><small>Promovido por <i class="jv">${ic(I.check, 9, '#fff', 3.4)}</i> ${esc(q[1])}<em>Termina em ${q[2]}</em></small></div>
  <div class="jqm"><span class="jqi">${typeof q[5] === 'number' ? ic(I.coin, 26, '#fff', 1.6) : ic(I.gift, 26, '#fff', 1.6)}</span><div class="jqt"><small>MISSÃO: ${esc(q[0].toUpperCase())}</small><b>Reivindique ${rew}</b>${typeof q[5] === 'number' ? '<span class="jqc">Desbloqueie 1,2x</span>' : ''}<p>${esc(q[4])}</p></div></div>
  <div class="jqa"><button type="button" class="mbtn ghost" data-lj="soon" data-msg="Esta ação chega em breve">${esc(q[6])}</button><button type="button" class="mbtn${done ? ' ghost' : ''}" data-lj="quest" data-i="${i}">${done ? ic(I.check, 15, '#1B6B47', 2.4) + ' Aceita' : esc(q[7])}</button></div></article>`;
}
function questsHTML() {
  const head2 = `<header class="x-ph lj-h"><div class="pt">${ic(I.quest, 22, '#33333A', 1.6)}</div><i class="dotsep" aria-hidden="true"></i><button type="button" class="ftab${ST.qtab === 'all' ? ' on' : ''}" data-lj="qtab" data-k="all">Todas as Missões</button><button type="button" class="ftab${ST.qtab === 'done' ? ' on' : ''}" data-lj="qtab" data-k="done">Missões Resgatadas</button><span class="tsp"></span><span class="jpts" title="Seus Pontos">${ic(I.coin, 17, '#33333A', 1.7)}0</span></header>`;
  if (ST.qtab === 'done') return `${head2}<div class="x-pb"><div class="lj" id="lj"><div class="jempty">Você ainda não resgatou nenhuma missão. Aceite uma missão para começar a juntar Pontos.</div></div></div>`;
  return `${head2}<div class="x-pb"><div class="lj" id="lj">
  <section class="jqh" style="--a:#8F7BD8;--b:#E897AB;--c:#7DB8CF"><span class="jtag">Patrocinado</span><div class="jqht"><span class="jlogo">COSTA<br>NEON</span><h1>COSTA NEON II</h1><p>A cidade nunca dorme. Jade e Rafa sempre souberam que as cartas estavam contra eles. Mas quando um golpe fácil dá errado, os dois se veem no lado mais sombrio da metrópole, obrigados a confiar um no outro mais do que nunca quiseram.</p><button type="button" class="jcta wh" data-lj="soon" data-msg="Isto é um exemplo: não há compra aqui">Comprar agora</button></div></section>
  <div class="jqrow"><section class="jpromo"><div class="jpa"><span class="jpad"></span></div><div class="jpb"><h2>Dê à Shiqi um novo visual no estilo Costa Neon</h2><p>Deixe a Shiqi com a cara de Costa Neon por tempo limitado, durante o evento de lançamento. Fica disponível para todos até 13/12/2026 e, para quem tem Shiqi Turbo, até 20/02/2027.</p><ul><li>${ic(I.pal, 14, '#33333A', 1.8)} Tema colorido</li><li><b>Aa</b> Estilo do nome exibido</li><li>${ic(I.user, 14, '#33333A', 1.8)} Ícone do aplicativo</li></ul><button type="button" class="mbtn" data-lj="soon" data-msg="Pré-visualização de temas chega em breve">Pré-visualizar tema</button></div></section>
  <section class="jdeco"><small class="jdt"><b>DECORAÇÃO DE AVATAR</b><em>${ic(I.quest, 11, '#33333A', 2)} 16D 13H</em></small><div class="jdc">${art({ t: 'decor', a: ['#E897AB', '#9D8CCF', '#7DB8CF'] }, true)}</div><b>Avatar Costa Neon</b><small>${ic(I.check, 11, '#1B6B47', 2.6)} Estúdio Maré · 0%</small></section></div>
  <div class="jsec"><h2>Missões disponíveis</h2><span class="jctl"><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Ordenação de missões chega em breve">Sugestões ${ic(I.d, 13, '#1D1D22', 2.2)}</button><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Filtros de missões chegam em breve">Filtros ${ic(I.sliders, 14, '#1D1D22', 1.8)}</button></span></div>
  <div class="jqg">${QG.map(questCard).join('')}</div>
  <section class="jqf"><span class="jlogo big">COSTA<br>NEON</span></section></div></div>`;
}

/* ------------------------------------------------------------ Shiqi Turbo */
const PLUS_ROWS = [
  ['Exiba o seu estilo', [['Insígnia de perfil Turbo', 1, 1], ['Perfis personalizados por servidores', 0, 1], ['Sons de entrada personalizados', 0, 1], ['Estilos de nome exibido', 0, 1]]],
  ['Torne este lugar o seu espaço', [['Emojis animados e personalizados em qualquer lugar', 1, 1], ['Figurinhas personalizadas em qualquer lugar', 1, 1], ['Ícones personalizados do aplicativo', 1, 1], ['Sons de efeitos sonoros personalizados em qualquer lugar', 0, 1], ['+ de 20 temas coloridos do aplicativo', 0, 1]]],
  ['Sem limites, pura diversão', [['Envio de arquivos maiores', '50 MB', '1 GB'], ['Vídeos de fundo personalizados', 1, 1], ['Super-reações', 1, 1], ['Mantenha as recompensas de decoração de avatar de missão por mais tempo', 0, 1], ['Transmissões em HD', 0, 1], ['2 impulsos + 30% de desconto em impulsos adicionais', 0, 1], ['3 Passes de amigo Turbo', 0, 1], ['Preços para membros da loja e itens exclusivos', 0, 1], ['Acesso antecipado', 0, 1], ['Mensagens mais longas, de até 4000 caracteres', 0, 1], ['Entre em até 200 servidores', 0, 1]]]
];
const cell = (v) => (typeof v === 'string' ? v : v ? ic(I.check, 14, '#1B6B47', 2.6) : ic(I.x, 13, '#9A9AA7', 2.2));
function plusHTML() {
  return `<div class="x-pb turbo-page"><div class="lj turbo-shell" id="lj">
  <header class="tb-nav"><a class="tb-brand" href="#app"><span class="tb-brand-mark">S</span> SHIQI <b>TURBO</b></a><nav><button data-lj="goto" data-t="tb-benefits">Benefícios</button><button data-lj="goto" data-t="tb-plans">Planos</button><button data-lj="goto" data-t="tb-faq">Dúvidas</button></nav><button class="tb-nav-cta" data-lj="turbo-open">Quero Turbo <span>↗</span></button></header>
  <section class="tb-hero" id="tb-top"><div class="tb-stars" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>·</i><i>✧</i></div><div class="tb-hero-copy"><span class="tb-kicker"><i></i> SUA EXPERIÊNCIA, EM OUTRO NÍVEL</span><h1>DESBLOQUEIE UM<br><em>MUNDO DE VANTAGENS</em></h1><p>Mais personalidade, mais liberdade e mais possibilidades. Seu universo Shiqi merece Turbo.</p><div class="tb-hero-actions"><button class="tb-primary" data-lj="turbo-open">Assinar Shiqi Turbo <span>→</span></button><button class="tb-secondary" data-lj="goto" data-t="tb-benefits">Descobrir vantagens</button></div><div class="tb-proof"><span>✦</span> Cancele quando quiser <i></i> Pagamento seguro pelo Mercado Pago</div></div><div class="tb-stage" aria-label="Ilustração 3D do Shiqi Turbo"><div class="tb-halo"></div><div class="tb-orbit orbit-a"></div><div class="tb-orbit orbit-b"></div><div class="tb-crystal"><div class="tb-crystal-face face-front">S</div><div class="tb-crystal-face face-back">✦</div><div class="tb-crystal-face face-right"></div><div class="tb-crystal-face face-left"></div><div class="tb-crystal-face face-top"></div><div class="tb-crystal-face face-bottom"></div></div><div class="tb-mascot"><div class="tb-mascot-ear left"></div><div class="tb-mascot-ear right"></div><div class="tb-mascot-head"><i class="eye e1"></i><i class="eye e2"></i><i class="mouth"></i><i class="cheek c1"></i><i class="cheek c2"></i></div><div class="tb-mascot-body"></div><div class="tb-mascot-foot f1"></div><div class="tb-mascot-foot f2"></div><span class="tb-mascot-star">✦</span></div><span class="tb-float-card fc-one">✦ <b>Seu estilo</b></span><span class="tb-float-card fc-two">∞ <b>Sem limites</b></span><span class="tb-spark sp1">✦</span><span class="tb-spark sp2">✧</span></div></section>
  <section class="tb-marquee"><div>PERSONALIZE <i>✦</i> EXPLORE <i>✦</i> DESTAQUE-SE <i>✦</i> VIVA O TURBO <i>✦</i> PERSONALIZE <i>✦</i> EXPLORE <i>✦</i></div></section>
  <section class="tb-section" id="tb-benefits"><div class="tb-section-heading"><span class="tb-kicker">UM UNIVERSO DE POSSIBILIDADES</span><h2>Seu mundo. <em>Suas regras.</em></h2><p>O Turbo transforma a forma como você aparece, conversa e aproveita a Shiqi.</p></div><div class="tb-benefit-grid">
    <article class="tb-benefit tb-b1"><div class="tb-benefit-art art-profile"><span class="art-ring"></span><span class="art-avatar">S</span><span class="art-chip">✦ PRO</span></div><div><small>01 / IDENTIDADE</small><h3>Mostre quem você é</h3><p>Personalize seu perfil e destaque sua presença com recursos exclusivos.</p></div></article>
    <article class="tb-benefit tb-b2"><div class="tb-benefit-art art-infinity"><span>∞</span><i>✦</i><i>✧</i></div><div><small>02 / LIBERDADE</small><h3>Mais espaço para tudo</h3><p>Compartilhe mais, explore sem limites desnecessários e aproveite cada conversa.</p></div></article>
    <article class="tb-benefit tb-b3"><div class="tb-benefit-art art-palette"><span>◈</span><i>✦</i><i>●</i><i>◆</i></div><div><small>03 / PERSONALIZAÇÃO</small><h3>Deixe tudo com a sua cara</h3><p>Temas, efeitos e detalhes para criar uma experiência que é só sua.</p></div></article>
    <article class="tb-benefit tb-b4"><div class="tb-benefit-art art-gift"><span class="gift-box"></span><i>✧</i><i>✦</i></div><div><small>04 / EXCLUSIVIDADE</small><h3>Vantagens de quem é Turbo</h3><p>Desbloqueie benefícios especiais e tenha acesso a novidades primeiro.</p></div></article>
  </div></section>
  <section class="tb-plan-section" id="tb-plans"><div class="tb-section-heading"><span class="tb-kicker">ESCOLHA SUA EXPERIÊNCIA</span><h2>Pronto para acelerar?</h2><p>Escolha como quer aproveitar o Shiqi Turbo.</p></div><div class="tb-plans">
    <article class="tb-plan"><div class="tb-plan-top"><span>PARA COMEÇAR</span><span class="tb-plan-icon">◇</span></div><h3>Turbo Básico Mensal</h3><p>Mais personalidade e espaço para o dia a dia.</p><div class="tb-price" id="turbo-basic-monthly-price">Carregando…</div><small>Cobrança recorrente mensal</small><ul><li>✓ Insígnia Turbo Básico</li><li>✓ Uploads de até 50 MB</li><li>✓ Personalização essencial de perfil</li><li>✓ Cancele quando quiser</li></ul><button class="tb-plan-button" data-lj="turbo-open" data-plan="basic_monthly">Escolher Básico mensal <span>→</span></button></article>
    <article class="tb-plan"><div class="tb-plan-top"><span>ECONOMIZE NO ANO</span><span class="tb-plan-icon">◇</span></div><h3>Turbo Básico Anual</h3><p>As vantagens essenciais durante o ano inteiro.</p><div class="tb-price" id="turbo-basic-annual-price">Carregando…</div><small>Pagamento anual recorrente</small><ul><li>✓ Todos os benefícios do Básico</li><li>✓ Melhor valor no plano anual</li><li>✓ Cancele quando quiser</li></ul><button class="tb-plan-button" data-lj="turbo-open" data-plan="basic_annual">Escolher Básico anual <span>→</span></button></article>
    <article class="tb-plan"><div class="tb-plan-top"><span>EXPERIÊNCIA COMPLETA</span><span class="tb-plan-icon">◈</span></div><h3>Turbo Mensal</h3><p>Todos os recursos avançados, mês a mês.</p><div class="tb-price" id="turbo-monthly-price">Carregando…</div><small>Cobrança recorrente mensal</small><ul><li>✓ Todos os benefícios Turbo</li><li>✓ Transmissões em HD e uploads de até 1 GB</li><li>✓ Recursos e itens exclusivos</li><li>✓ Cancele a renovação quando quiser</li></ul><button class="tb-plan-button" data-lj="turbo-open" data-plan="monthly">Escolher Turbo mensal <span>→</span></button></article>
    <article class="tb-plan featured"><div class="tb-popular">MELHOR CUSTO-BENEFÍCIO</div><div class="tb-plan-top"><span>SHIQI NO MODO MÁXIMO</span><span class="tb-plan-icon">✦</span></div><h3>Turbo Anual</h3><p>Um ano inteiro com todos os recursos premium.</p><div class="tb-price" id="turbo-annual-price">Carregando…</div><small>Pagamento anual recorrente</small><ul><li>✓ Todos os benefícios Turbo</li><li>✓ Melhor valor no plano anual</li><li>✓ Cancele a renovação quando quiser</li></ul><button class="tb-plan-button" data-lj="turbo-open" data-plan="annual">Escolher Turbo anual <span>→</span></button></article>
  </div><p class="tb-billing-note">A cobrança é processada com segurança pelo Mercado Pago. O valor e a frequência são apresentados antes de confirmar.</p><p id="turbo-subscription-status" class="tb-subscription-status" aria-live="polite">Verificando sua assinatura…</p><button type="button" class="tb-cancel-link" data-lj="turbo-cancel" hidden>Cancelar renovação</button></section>
  <section class="tb-compare"><div class="tb-section-heading"><span class="tb-kicker">COMPARE</span><h2>Encontre o Turbo ideal</h2></div><div class="tb-compare-table"><div class="tb-compare-row head"><b>Recursos</b><b>Grátis</b><b>Turbo Básico</b><b>Turbo</b></div><div class="tb-compare-row"><span>Insígnia de perfil</span><span>—</span><b>Básica</b><b>Exclusiva ✦</b></div><div class="tb-compare-row"><span>Limite de upload</span><span>15 MB</span><b>50 MB</b><b>1 GB</b></div><div class="tb-compare-row"><span>Personalização de perfil</span><span>Essencial</span><b>Recursos básicos</b><b>Completa</b></div><div class="tb-compare-row"><span>Transmissões em HD</span><span>—</span><span>—</span><b>Incluídas</b></div><div class="tb-compare-row"><span>Temas, efeitos e itens exclusivos</span><span>—</span><span>Seleção básica</span><b>Catálogo completo</b></div><div class="tb-compare-row"><span>Passes de amigo e vantagens na loja</span><span>—</span><span>—</span><b>Incluídos</b></div><div class="tb-compare-row"><span>Cancelamento</span><span>—</span><b>A qualquer momento</b><b>A qualquer momento</b></div></div></section>
  <section class="tb-faq" id="tb-faq"><div class="tb-section-heading"><span class="tb-kicker">AINDA TEM DÚVIDAS?</span><h2>Perguntas frequentes</h2></div><div class="tb-faq-list"><details><summary>Como funciona a assinatura Shiqi Turbo?</summary><p>Você escolhe o plano mensal ou anual, confirma os dados e conclui o pagamento no ambiente seguro do Mercado Pago. Os benefícios são liberados após a confirmação do pagamento.</p></details><details><summary>Posso cancelar quando quiser?</summary><p>Sim. Você pode cancelar a renovação nas configurações da sua conta. O acesso continua até o fim do período já pago.</p></details><details><summary>Quais formas de pagamento posso usar?</summary><p>As opções disponíveis são apresentadas pelo Mercado Pago no momento do checkout, conforme sua conta e o plano escolhido.</p></details><details><summary>O que acontece se o pagamento não for aprovado?</summary><p>A assinatura não é ativada até que o Mercado Pago confirme o pagamento. Você poderá tentar novamente.</p></details><details><summary>Meus dados de pagamento ficam salvos na Shiqi?</summary><p>Não armazenamos os dados do seu cartão. O processamento é feito pelo Mercado Pago.</p></details></div></section>
  <section class="tb-bottom-cta"><div><span class="tb-kicker">SUA PRÓXIMA FASE COMEÇA AQUI</span><h2>O que você está esperando?</h2><p>Entre para o Shiqi Turbo e leve sua experiência além.</p></div><button class="tb-primary" data-lj="turbo-open">Quero ser Turbo <span>→</span></button><div class="tb-bottom-orb"></div></section>
  <section class="tb-admin" id="turbo-admin-panel" hidden><h3>Administração do Shiqi Turbo</h3><p>Altere os preços para novas assinaturas. Contratos existentes mantêm o valor contratado.</p><div><label>Básico mensal (R$)<input id="turbo-admin-basic_monthly" type="number" min="0.01" step="0.01"></label><label>Básico anual (R$)<input id="turbo-admin-basic_annual" type="number" min="0.01" step="0.01"></label><label>Turbo mensal (R$)<input id="turbo-admin-monthly" type="number" min="0.01" step="0.01"></label><label>Turbo anual (R$)<input id="turbo-admin-annual" type="number" min="0.01" step="0.01"></label><button class="tb-primary" data-lj="turbo-save">Salvar preços</button></div><p id="turbo-admin-status" aria-live="polite"></p></section>
  <div id="turbo-modal-root"></div></div></div>`;
}


let turboLoaded = false;
let turboSelectedPlan = 'annual';
let turboModalStep = 0;
let turboCheckoutBusy = false;
function turboModalHTML() {
  const plan = turboPlanCache.find((p) => p.code === turboSelectedPlan);
  const price = plan ? money(plan.price_cents) : '—';
  const period = turboSelectedPlan.endsWith('annual') ? 'ano' : 'mês';
  const basic = turboSelectedPlan.startsWith('basic_');
  const tierName = basic ? 'Turbo Básico' : 'Turbo';
  const planOptions = ['basic_monthly','basic_annual','monthly','annual'].map((code) => {
    const p = turboPlanCache.find((item) => item.code === code);
    const annual = code.endsWith('annual');
    const isBasic = code.startsWith('basic_');
    const name = (isBasic ? 'Turbo Básico' : 'Turbo') + (annual ? ' Anual' : ' Mensal');
    const description = isBasic ? 'Vantagens essenciais para o dia a dia' : 'Experiência completa e recursos premium';
    return `<button class="tb-modal-option ${turboSelectedPlan===code?'selected':''}" data-lj="turbo-select" data-plan="${code}"><span><b>${name}</b><small>${description}</small></span><strong>${p ? money(p.price_cents) : '—'}<small>/${annual?'ano':'mês'}</small></strong><i>✓</i></button>`;
  }).join('');
  return `<div class="tb-modal-backdrop" data-lj="turbo-close"><section class="tb-modal" role="dialog" aria-modal="true" aria-labelledby="tb-modal-title"><button class="tb-modal-x" data-lj="turbo-close" aria-label="Fechar">×</button><div class="tb-modal-art"><span class="tb-modal-orb">✦</span><span class="tb-modal-spark">✧</span></div>${turboModalStep===1 ? `<span class="tb-kicker">PASSO 1 DE 2</span><h2 id="tb-modal-title">Escolha sua assinatura</h2><p>Compare as opções e selecione a que combina com você.</p><div class="tb-modal-options">${planOptions}</div><button class="tb-primary tb-modal-action" data-lj="turbo-next">Continuar <span>→</span></button>` : `<span class="tb-kicker">PASSO 2 DE 2</span><h2 id="tb-modal-title">Tudo pronto para o ${tierName}?</h2><p>Revise seu plano antes de seguir para o pagamento seguro.</p><div class="tb-summary"><div><span>Plano escolhido</span><b>Shiqi ${tierName} ${period==='ano'?'Anual':'Mensal'}</b></div><div><span>Valor</span><b>${price} / ${period}</b></div><div><span>Pagamento</span><b>Mercado Pago · ambiente seguro</b></div></div><p class="tb-modal-terms">Ao continuar, você será direcionado ao Mercado Pago para concluir a assinatura recorrente. A ativação depende da confirmação do pagamento.</p><button class="tb-primary tb-modal-action" data-lj="turbo-confirm" ${turboCheckoutBusy?'disabled':''}>${turboCheckoutBusy?'Preparando checkout…':'Ir para pagamento'} <span>→</span></button><button class="tb-modal-back" data-lj="turbo-back">Voltar e alterar plano</button>`}</section></div>`;
}
function renderTurboModal() { const root=document.getElementById('turbo-modal-root'); if(root) root.innerHTML=turboModalStep ? turboModalHTML() : ''; }
function openTurboModal(plan) { if(plan && ['basic_monthly','basic_annual','monthly','annual'].includes(plan)) turboSelectedPlan=plan; turboModalStep=1; renderTurboModal(); }
let turboPlanCache = [];
async function storeJson(path, options) {
  if (!api().storeFetch) throw new Error('store_api_unavailable');
  const response = await api().storeFetch(path, options || {});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const messages = {
    unauthorized: 'Entre na sua conta para continuar.',
    payment_provider_unconfigured: 'O pagamento ainda não foi configurado no ambiente de testes.',
    payment_provider_error: 'Não foi possível comunicar com o Mercado Pago.',
    item_already_owned: 'Você já possui este item no seu inventário.',
    item_not_owned: 'Este item ainda não está no seu inventário.',
    item_not_available: 'Este item não está mais disponível para compra.',
    item_price_not_configured: 'O preço deste item ainda não foi configurado.',
    item_checkout_pending: 'Você já tem um pagamento em andamento para este item.',
    store_checkout_initializing: 'Estamos preparando seu pagamento. Aguarde alguns segundos e tente novamente.',
    existing_checkout_url_missing: 'O link do pagamento anterior não está disponível. Tente novamente.',
    store_order_lookup_failed: 'Não foi possível verificar suas compras pendentes.',
    store_catalog_unavailable: 'Não foi possível carregar a Loja agora.',
    store_inventory_unavailable: 'Não foi possível carregar seu inventário agora.'
  }; throw new Error(messages[data.error] || data.message || data.error || 'Não foi possível concluir a operação.'); }
  return data;
}
async function coreJson(path, options) {
  if (!api().coreFetch) throw new Error('core_api_unavailable');
  const response = await api().coreFetch(path, options || {});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const messages = {
    unauthorized: 'Entre na sua conta para continuar.',
    email_required: 'Adicione e confirme um e-mail na sua conta antes de assinar.',
    turbo_unavailable: 'O serviço está temporariamente indisponível.',
    checkout_unavailable: 'Não foi possível abrir o pagamento agora. Tente novamente.',
    item_already_owned: 'Você já possui este item no seu inventário.',
    item_not_owned: 'Este item ainda não está no seu inventário.',
    item_not_available: 'Este item não está mais disponível para compra.',
    item_price_not_configured: 'O preço deste item ainda não foi configurado.',
    item_checkout_pending: 'Você já tem um pagamento em andamento para este item.',
    store_checkout_initializing: 'Estamos preparando seu pagamento. Aguarde alguns segundos e tente novamente.',
    existing_checkout_unavailable: 'Não foi possível recuperar seu pagamento em andamento. Tente novamente em instantes.',
    existing_checkout_url_missing: 'O link do pagamento anterior não está disponível. Tente novamente.',
    store_order_lookup_failed: 'Não foi possível verificar suas compras pendentes.',
    store_catalog_unavailable: 'Não foi possível carregar a Loja agora.',
    store_inventory_unavailable: 'Não foi possível carregar seu inventário agora.'
  }; throw new Error(messages[data.error] || data.message || data.error || 'Não foi possível concluir a solicitação.'); }
  return data;
}
let turboSceneAttempted = false;
async function mountTurboThreeScene() {
  if (turboSceneAttempted) return;
  const stage = document.querySelector('.tb-stage');
  if (!stage || !('WebGLRenderingContext' in window)) return;
  turboSceneAttempted = true;
  try {
    const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js');
    if (!stage.isConnected || stage.querySelector('canvas.tb-three-canvas')) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, 9);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(stage.clientWidth || 420, stage.clientHeight || 420, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.className = 'tb-three-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    stage.prepend(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff1d1, 0x17264d, 2.15));
    const key = new THREE.DirectionalLight(0xffffff, 3.0); key.position.set(3, 5, 7); scene.add(key);
    const fill = new THREE.DirectionalLight(0x5b8dff, 1.25); fill.position.set(-4, 1, 4); scene.add(fill);
    const rim = new THREE.PointLight(0xffc928, 15, 12); rim.position.set(2, 2, -2); scene.add(rim);

    const mascot = new THREE.Group();
    scene.add(mascot);
    const mat = (color, roughness=0.72, metalness=0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const skin = mat(0xffb17f, 0.78);
    const skinLight = mat(0xffc095, 0.7);
    const hair = mat(0x30202a, 0.88);
    const hairLight = mat(0x4a2c32, 0.82);
    const yellow = mat(0xffc51c, 0.58);
    const yellowLight = mat(0xffdf57, 0.55);
    const blue = mat(0x2455b7, 0.62);
    const blueLight = mat(0x4e8de8, 0.58);
    const navy = mat(0x172b55, 0.76);
    const denim = mat(0x294c83, 0.82);
    const white = mat(0xf4f1e8, 0.42);
    const dark = mat(0x241b25, 0.6);
    const eye = mat(0x241b24, 0.28);
    const eyeShine = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const add = (geometry, material, parent, position, scale, rotation) => {
      const object = new THREE.Mesh(geometry, material);
      if (position) object.position.set(...position);
      if (scale) object.scale.set(...scale);
      if (rotation) object.rotation.set(...rotation);
      parent.add(object);
      return object;
    };
    const sphere = (parent, material, position, scale, segments=24) =>
      add(new THREE.SphereGeometry(1, segments, Math.max(12, Math.floor(segments*0.7))), material, parent, position, scale);
    const capsule = (parent, material, a, b, radius, segments=12) => {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
      const delta = new THREE.Vector3().subVectors(vb, va);
      const mesh = add(new THREE.CapsuleGeometry(radius, Math.max(0.01, delta.length()-radius*2), 4, segments), material, parent, va.clone().add(vb).multiplyScalar(0.5).toArray());
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), delta.normalize());
      return mesh;
    };

    // Pernas com pivô no quadril e no joelho para uma caminhada convincente.
    const legs = [];
    for (const side of [-1,1]) {
      const hip = new THREE.Group();
      hip.position.set(side*0.28,-1.15,0);
      mascot.add(hip);
      capsule(hip, denim, [0,0,0], [side*0.1,-0.55,0.02], 0.22);
      sphere(hip, blueLight, [side*0.1,-0.48,0.04], [0.225,0.25,0.23], 18);
      const knee = new THREE.Group();
      knee.position.set(side*0.1,-0.55,0.02);
      hip.add(knee);
      capsule(knee, denim, [0,0,0], [0,-0.37,0], 0.17);
      sphere(knee, white, [0,-0.43,0.16], [0.34,0.16,0.48], 20);
      capsule(knee, navy, [0,-0.37,0.04], [0,-0.44,0.04], 0.18);
      legs.push({ hip, knee });
    }

    // Tronco com moletom amarelo e colete azul acolchoado.
    sphere(mascot, yellow, [0,0.05,0], [0.67,0.82,0.39], 28);
    sphere(mascot, yellowLight, [0,0.58,0.01], [0.57,0.25,0.38], 24);
    sphere(mascot, blue, [-0.43,0.12,0.19], [0.28,0.72,0.23], 22);
    sphere(mascot, blue, [0.43,0.12,0.19], [0.28,0.72,0.23], 22);
    sphere(mascot, blueLight, [-0.43,0.52,0.19], [0.29,0.25,0.22], 18);
    sphere(mascot, blueLight, [0.43,0.52,0.19], [0.29,0.25,0.22], 18);
    add(new THREE.BoxGeometry(0.08,0.93,0.035), yellowLight, mascot, [0,0.05,0.39]);
    // Zíper e bolsos do colete.
    add(new THREE.BoxGeometry(0.025,0.62,0.025), navy, mascot, [0,0.12,0.415]);
    for (const side of [-1,1]) {
      add(new THREE.BoxGeometry(0.22,0.19,0.035), blueLight, mascot, [side*0.39,-0.25,0.405]);
      add(new THREE.BoxGeometry(0.12,0.025,0.02), white, mascot, [side*0.39,-0.19,0.43]);
    }

    // Acabamento do colete: vivo nas bordas, costuras e emblema Shiqi.
    for (const side of [-1,1]) {
      add(new THREE.BoxGeometry(0.035,0.72,0.025), blueLight, mascot, [side*0.23,0.08,0.405]);
      for (let stitch=0; stitch<5; stitch++) {
        add(new THREE.BoxGeometry(0.045,0.012,0.012), yellowLight, mascot, [side*0.39,-0.31+stitch*0.035,0.431]);
      }
    }
    // Pequeno emblema circular no peito, com raio azul e núcleo dourado.
    add(new THREE.CylinderGeometry(0.105,0.105,0.035,24), navy, mascot, [-0.39,0.48,0.435], null, [Math.PI/2,0,0]);
    add(new THREE.TorusGeometry(0.078,0.009,6,24), yellowLight, mascot, [-0.39,0.48,0.458]);
    const markShape = new THREE.Shape();
    markShape.moveTo(-0.025,0.055); markShape.lineTo(0.018,0.008);
    markShape.lineTo(-0.006,0.008); markShape.lineTo(0.026,-0.052);
    markShape.lineTo(-0.035,-0.004); markShape.lineTo(-0.006,-0.004);
    markShape.closePath();
    add(new THREE.ShapeGeometry(markShape), yellowLight, mascot, [-0.39,0.48,0.48]);
    // Puxador metálico discreto no zíper.
    add(new THREE.BoxGeometry(0.055,0.09,0.025), yellow, mascot, [0.035,-0.22,0.445], null, [0,0,-0.18]);

    // Braços com ombros e cotovelos articulados separadamente.
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.54,0.53,0);
    mascot.add(leftArm);
    const leftElbow = new THREE.Group();
    leftElbow.position.set(-0.34,-0.34,0.05);
    leftArm.add(leftElbow);
    capsule(leftArm, yellow, [0,0,0], [-0.34,-0.34,0.05], 0.22);
    sphere(leftElbow, yellowLight, [0,0,0], [0.22,0.22,0.22], 18);
    capsule(leftElbow, yellow, [0,0,0], [-0.14,-0.31,0.03], 0.18);
    capsule(leftElbow, white, [-0.14,-0.31,0.03], [-0.23,-0.39,0.05], 0.14);
    // Punho articulado: palma, três dedos e polegar acompanham o aceno.
    const leftHand = new THREE.Group(); leftHand.position.set(-0.28,-0.43,0.06); leftElbow.add(leftHand);
    sphere(leftHand, skin, [0,0,0], [0.17,0.17,0.15], 18);
    const leftFingers = [];
    for (let finger=0; finger<3; finger++) {
      const x=-0.11+finger*0.105;
      leftFingers.push(capsule(leftHand, skinLight, [x,-0.03,0.07], [x-0.025,-0.13,0.08], 0.045, 8));
    }
    leftFingers.push(capsule(leftHand, skin, [-0.1,0.03,0.02], [-0.18,-0.03,0.08], 0.05, 8));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.54,0.53,0);
    mascot.add(rightArm);
    const rightElbow = new THREE.Group();
    rightElbow.position.set(0.28,-0.34,0.04);
    rightArm.add(rightElbow);
    capsule(rightArm, yellow, [0,0,0], [0.28,-0.34,0.04], 0.22);
    sphere(rightElbow, yellowLight, [0,0,0], [0.22,0.22,0.22], 18);
    capsule(rightElbow, yellow, [0,0,0], [0.2,-0.14,0.04], 0.18);
    capsule(rightElbow, white, [0.2,-0.14,0.04], [0.28,-0.2,0.06], 0.14);
    // A mão direita envolve a lateral do celular; dedos têm pivôs próprios.
    const rightHand = new THREE.Group(); rightHand.position.set(0.33,-0.24,0.08); rightElbow.add(rightHand);
    sphere(rightHand, skin, [0,0,0], [0.17,0.17,0.15], 18);
    const rightFingers = [];
    for (let finger=0; finger<3; finger++) {
      const y=0.05-finger*0.085;
      rightFingers.push(capsule(rightHand, skinLight, [0.06,y,0.09], [0.15,y-0.035,0.1], 0.04, 8));
    }
    rightFingers.push(capsule(rightHand, skin, [0.02,-0.1,0.02], [0.1,-0.16,0.09], 0.045, 8));

    // Cabeça, orelhas e cabelo escuro volumoso.
    const head = new THREE.Group(); head.position.set(0,1.16,0.08); mascot.add(head);
    sphere(head, skin, [0,0,0], [0.72,0.78,0.56], 32);
    sphere(head, skinLight, [-0.65,-0.12,0.02], [0.18,0.24,0.18], 18);
    sphere(head, skinLight, [0.65,-0.12,0.02], [0.18,0.24,0.18], 18);
    // Detalhe interno das orelhas e pequenos pontos de luz para dar profundidade.
    const earShade = mat(0xd98269,0.86);
    const earGlow = mat(0xffd0a8,0.72);
    for (const side of [-1,1]) {
      sphere(head, earShade, [side*0.685,-0.13,0.165], [0.075,0.135,0.045], 14);
      sphere(head, earGlow, [side*0.65,-0.055,0.19], [0.035,0.065,0.025], 12);
    }
    sphere(head, skin, [0,-0.34,0.43], [0.43,0.27,0.18], 22);
    sphere(head, hair, [0,0.48,-0.02], [0.77,0.49,0.58], 20);
    // Mechas angulares para reproduzir a silhueta do cabelo das referências.
    for (const [x,y,z,sx,sy,sz,rz] of [
      [-0.58,0.34,0.25,0.3,0.32,0.27,-0.5],[-0.73,0.05,0.18,0.24,0.36,0.25,-0.35],
      [-0.38,0.68,0.24,0.31,0.28,0.25,-0.35],[0.02,0.76,0.22,0.34,0.24,0.25,0.1],
      [0.43,0.62,0.19,0.32,0.3,0.25,0.42],[0.7,0.28,0.15,0.25,0.33,0.24,0.55],
      [0.57,-0.02,0.2,0.2,0.26,0.2,0.55]
    ]) {
      const lock = add(new THREE.ConeGeometry(0.42,0.72,5), hair, head, [x,y,z], [sx*2.2,sy*1.7,sz*1.5], [0,0,rz]);
      lock.rotation.x = -0.12;
    }
    sphere(head, hairLight, [-0.28,0.47,0.49], [0.34,0.17,0.13], 14);
    // Franja em pontas.
    for (let i=0;i<4;i++) add(new THREE.ConeGeometry(0.16,0.38,5), hair, head, [-0.34+i*0.22,0.28,0.51], [1,1,0.55], [0,0,Math.PI]);
    // Fios de brilho discretos sobre a franja, acompanhando o volume do cabelo.
    const hairGlint = mat(0x68404a,0.68);
    capsule(head, hairGlint, [-0.48,0.55,0.49], [-0.28,0.66,0.49], 0.018, 7);
    capsule(head, hairGlint, [-0.08,0.62,0.5], [0.12,0.69,0.49], 0.016, 7);
    capsule(head, hairGlint, [0.28,0.59,0.47], [0.46,0.49,0.45], 0.017, 7);
    // Pequeno brilho nas bochechas para suavizar a expressão.
    const cheekGlow = new THREE.MeshBasicMaterial({color:0xffd0ae,transparent:true,opacity:0.38});
    sphere(head, cheekGlow, [-0.48,-0.25,0.505], [0.075,0.025,0.012], 12);
    sphere(head, cheekGlow, [0.48,-0.25,0.505], [0.075,0.025,0.012], 12);

    // Olhos expressivos com pupilas móveis e pálpebras para piscadas naturais.
    const pupils = [], eyelids = [], eyeShines = [];
    for (const side of [-1,1]) {
      sphere(head, white, [side*0.29,-0.03,0.49], [0.205,0.25,0.11], 20);
      const pupil = sphere(head, eye, [side*0.28,-0.06,0.59], [0.13,0.18,0.075], 20);
      pupil.userData.baseX = side*0.28;
      pupils.push(pupil);
      eyeShines.push(sphere(head, eyeShine, [side*0.31,0.02,0.66], [0.045,0.055,0.025], 12));
      const lid = sphere(head, skin, [side*0.29,-0.03,0.585], [0.208,0.002,0.12], 20);
      eyelids.push(lid);
      add(new THREE.CapsuleGeometry(0.045,0.2,3,8), hair, head, [side*0.29,0.27,0.52], [1,1,1], [0,0,side*-0.18]);
    }
    // Sobrancelhas móveis reforçam a expressão do rosto.
    const brows = [];
    for (const side of [-1,1]) {
      const brow = capsule(head, hair, [side*0.17,0.24,0.55], [side*0.4,0.25,0.53], 0.045, 8);
      brows.push(brow);
    }
    sphere(head, skinLight, [0,-0.19,0.64], [0.09,0.075,0.07], 14);
    const mouth = add(new THREE.TorusGeometry(0.16,0.025,8,24,Math.PI), dark, head, [0,-0.37,0.57], [1,0.65,0.5], [0,0,Math.PI]);
    sphere(head, mat(0xf08078,0.8), [-0.48,-0.28,0.48], [0.11,0.065,0.025], 12);
    sphere(head, mat(0xf08078,0.8), [0.48,-0.28,0.48], [0.11,0.065,0.025], 12);

    // Celular preso à mão direita, acompanhando o movimento do braço.
    const phone = new THREE.Group(); phone.position.set(0.64,-0.55,0.18); phone.rotation.z=-0.12; rightArm.add(phone);
    add(new THREE.BoxGeometry(0.22,0.38,0.045), yellowLight, phone, [0,0,0], [1,1,1]);
    add(new THREE.BoxGeometry(0.16,0.29,0.012), yellow, phone, [0,0,0.03]);
    sphere(phone, dark, [-0.065,0.14,0.04], [0.025,0.025,0.012], 10);
    sphere(phone, dark, [0,0.14,0.04], [0.025,0.025,0.012], 10);
    // Tela com interface mínima e reflexo, sem texto pequeno ou textura pesada.
    add(new THREE.BoxGeometry(0.145,0.245,0.008), mat(0x263b63,0.38), phone, [0,0,0.039]);
    add(new THREE.BoxGeometry(0.09,0.012,0.006), blueLight, phone, [0,0.065,0.046]);
    add(new THREE.BoxGeometry(0.075,0.008,0.006), yellowLight, phone, [0,-0.015,0.046]);
    add(new THREE.BoxGeometry(0.105,0.008,0.006), white, phone, [0,-0.045,0.046]);
    add(new THREE.BoxGeometry(0.065,0.008,0.006), blueLight, phone, [0,-0.075,0.046]);

    // Detalhes flutuantes discretos em amarelo/azul, sem competir com o personagem.
    const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent:true, opacity:0.85 });
    const sparkle = add(new THREE.OctahedronGeometry(0.11), sparkleMat, scene, [1.45,1.75,-0.1]);
    const halo = add(new THREE.TorusGeometry(1.55,0.012,6,96), new THREE.MeshBasicMaterial({color:0x83b8ff,transparent:true,opacity:0.42}), scene, [0,0,-0.65], [1,0.8,1], [1.08,0.12,0.1]);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame=0, visible=true, disposed=false, raf=0;
    const resize=()=>{if(disposed)return;const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
    const observer = new ResizeObserver(resize); observer.observe(stage);
    const visibility = new IntersectionObserver(entries=>{visible=!!entries[0]?.isIntersecting;}); visibility.observe(stage);
    const draw=()=>{
      if(disposed)return;
      if(visible){
        if(!reduced){
          const breath = Math.sin(frame*0.018);
          mascot.position.y=breath*0.045;
          mascot.rotation.y=Math.sin(frame*0.006)*0.075;
          mascot.scale.y=1+breath*0.004;
          head.rotation.z=Math.sin(frame*0.009)*0.018;
          head.rotation.x=Math.sin(frame*0.0045)*0.025;
          // Aceno curto e espaçado: o braço sai do repouso, faz o gesto e retorna.
          const wave = Math.pow(Math.max(0,Math.sin(frame*0.006-1.4)),8);
          leftArm.rotation.z=Math.sin(frame*0.014)*0.055+wave*0.62;
          leftElbow.rotation.z=-0.08+Math.sin(frame*0.017)*0.045+wave*0.32;
          leftHand.rotation.z=-0.08+Math.sin(frame*0.019)*0.08+wave*0.22;
          leftHand.rotation.x=Math.sin(frame*0.013)*0.035;
          leftFingers.forEach((finger,i)=>{finger.rotation.z=Math.sin(frame*0.02+i*0.7)*0.045+wave*0.08;});
          // Expressão alterna curiosidade e sorriso sem deformar o rosto.
          const curious = Math.max(0,Math.sin(frame*0.004-0.9));
          brows[0].rotation.z=-Math.sin(frame*0.008)*0.035-curious*0.075;
          brows[1].rotation.z=Math.sin(frame*0.008)*0.035+curious*0.045;
          mouth.scale.y=0.65+Math.max(0,Math.sin(frame*0.005-0.7))*0.16;
          mouth.rotation.z=Math.sin(frame*0.003)*0.035;
          rightArm.rotation.z=-0.035+Math.sin(frame*0.012)*0.035;
          rightElbow.rotation.z=0.12+Math.sin(frame*0.015)*0.025;
          rightHand.rotation.z=-0.06+Math.sin(frame*0.014)*0.035;
          rightFingers.forEach((finger,i)=>{finger.rotation.z=Math.sin(frame*0.017+i*0.5)*0.025;});
          // Ciclo de passos lento, com joelhos flexionando em oposição.
          const gait = Math.sin(frame*0.022);
          legs[0].hip.rotation.z=gait*0.11;
          legs[1].hip.rotation.z=-gait*0.11;
          legs[0].knee.rotation.z=Math.max(0,gait)*-0.18;
          legs[1].knee.rotation.z=Math.max(0,-gait)*-0.18;
          mascot.position.x=Math.sin(frame*0.011)*0.012;
          const blinkPhase=frame%300;
          const blink=blinkPhase<9?Math.sin((blinkPhase/9)*Math.PI):0;
          eyelids.forEach(lid=>{lid.scale.y=0.002+blink*0.235;});
          pupils.forEach(pupil=>{pupil.position.x=pupil.userData.baseX+Math.sin(frame*0.003)*0.014;pupil.position.y=-0.06+Math.sin(frame*0.0025)*0.012;});
          eyeShines.forEach(shine=>{shine.position.y=0.02+Math.sin(frame*0.0025)*0.012;});
          phone.rotation.z=-0.12+Math.sin(frame*0.018)*0.025;
          phone.position.y=-0.55+Math.sin(frame*0.018)*0.018;
          sparkle.rotation.y=frame*0.012;
          sparkle.position.y=1.75+Math.sin(frame*0.014)*0.12;
          halo.rotation.z=frame*0.0015;
        }
        renderer.render(scene,camera); frame++;
      }
      if(!reduced) raf=requestAnimationFrame(draw);
    };
    if(reduced) renderer.render(scene,camera); else raf=requestAnimationFrame(draw);
    stage.classList.add('tb-three-ready');
    stage._turboThreeCleanup=()=>{
      disposed=true;cancelAnimationFrame(raf);observer.disconnect();visibility.disconnect();renderer.dispose();
      scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){for(const m of (Array.isArray(o.material)?o.material:[o.material]))m.dispose();}});
      renderer.domElement.remove();stage.classList.remove('tb-three-ready');
    };
  } catch (err) { console.warn('Shiqi Turbo 3D indisponível; mantendo ilustração CSS.', err); }
}
async function loadStoreCatalog() {
  const userId = (api().me && api().me() && api().me().id) || '';
  if (storeCatalogLoaded && storeCatalogUserId === userId) return;
  const requestId = ++storeCatalogRequest;
  storeCatalogLoaded = true;
  storeCatalogUserId = userId;
  storeCatalogBySku = Object.create(null);
  storeOwnedBySku = Object.create(null);
  storeEquippedBySku = Object.create(null);
  try {
    const [result, inventory] = await Promise.all([
      storeJson('/catalog'),
      storeJson('/inventory')
    ]);
    if (requestId !== storeCatalogRequest || storeCatalogUserId !== userId) return;
    storeCatalogBySku = Object.create(null);
    storeOwnedBySku = Object.create(null);
    storeEquippedBySku = Object.create(null);
    for (const item of result.items || []) storeCatalogBySku[item.sku] = item;
    for (const purchase of inventory.items || []) {
      const sku = purchase.turbo_catalog_items && purchase.turbo_catalog_items.sku;
      if (sku) storeOwnedBySku[sku] = purchase;
    }
    for (const entry of inventory.equipped || []) {
      const sku = entry.turbo_catalog_items && entry.turbo_catalog_items.sku;
      if (sku) storeEquippedBySku[sku] = entry.slot;
    }
    full();
  } catch (err) {
    if (requestId === storeCatalogRequest) {
      storeCatalogLoaded = false;
      storeCatalogUserId = '';
    }
    console.warn('Catálogo da Loja indisponível:', err);
  }
}
async function startStoreEquip(sku) {
  if (storeEquipBusy) return;
  storeEquipBusy = true;
  full();
  try {
    await storeJson('/equip', { method: 'POST', body: { sku } });
    const inventory = await storeJson('/inventory');
    storeOwnedBySku = Object.create(null);
    storeEquippedBySku = Object.create(null);
    for (const purchase of inventory.items || []) {
      const itemSku = purchase.turbo_catalog_items && purchase.turbo_catalog_items.sku;
      if (itemSku) storeOwnedBySku[itemSku] = purchase;
    }
    for (const entry of inventory.equipped || []) {
      const itemSku = entry.turbo_catalog_items && entry.turbo_catalog_items.sku;
      if (itemSku) storeEquippedBySku[itemSku] = entry.slot;
    }
    storeEquipBusy = false;
    full();
    soon('Item equipado no seu perfil!');
  } catch (err) {
    storeEquipBusy = false;
    full();
    throw err;
  }
}
async function startStoreCheckout(sku) {
  if (storeCheckoutBusy) return;
  storeCheckoutBusy = true;
  full();
  try {
    const result = await storeJson('/checkout', { method: 'POST', body: { sku } });
    if (!result.checkout_url || !/^https:\/\/(?:www\.)?mercadopago\.com(?:\.br)?\//i.test(result.checkout_url)) {
      throw new Error('Não foi possível validar o endereço seguro do pagamento.');
    }
    window.location.assign(result.checkout_url);
  } catch (err) {
    storeCheckoutBusy = false;
    full();
    throw err;
  }
}
async function loadTurboUI() {
  mountTurboThreeScene();
  if (turboLoaded) return;
  turboLoaded = true;
  try {
    const result = await coreJson('/v1/turbo/plans');
    turboPlanCache = result.plans || [];
    for (const plan of turboPlanCache) {
      const node = document.getElementById('turbo-' + plan.code.replace('_','-') + '-price');
      if (node) node.textContent = plan.price_cents == null ? 'Preço indisponível' : money(plan.price_cents) + (plan.code.endsWith('annual') ? '/ano' : '/mês');
    }
    const status = await coreJson('/v1/turbo/me');
    const sub = status.subscription;
    const label = document.getElementById('turbo-subscription-status');
    const cancel = document.querySelector('[data-lj="turbo-cancel"]');
    if (sub && ['active','cancel_at_period_end'].includes(sub.status)) {
      if (label) label.textContent = sub.status === 'cancel_at_period_end' ? 'Assinatura cancelada; acesso até ' + (sub.current_period_end || 'o fim do período') : 'Sua assinatura Shiqi Turbo está ativa.';
      if (cancel) cancel.hidden = sub.status !== 'active';
      const subscribeButton = document.querySelector('[data-lj="turbo-subscribe"]');
      if (subscribeButton) subscribeButton.hidden = sub.status === 'active' || sub.status === 'cancel_at_period_end';
    } else { if (label) label.textContent = 'Você ainda não possui uma assinatura ativa.'; if (cancel) cancel.hidden = true; const subscribeButton = document.querySelector('[data-lj="turbo-subscribe"]');
      if (subscribeButton) subscribeButton.hidden = false; }
    try {
      const admin = await coreJson('/v1/turbo/admin/plans');
      const panel = document.getElementById('turbo-admin-panel');
      if (panel) panel.hidden = false;
      for (const plan of admin.plans || []) {
        const input = document.getElementById('turbo-admin-' + plan.code);
        if (input && plan.price_cents != null) input.value = (plan.price_cents / 100).toFixed(2);
      }
    } catch (_) { /* usuário sem permissão administrativa */ }
  } catch (e) {
    turboLoaded = false;
    const label = document.getElementById('turbo-subscription-status');
    if (label) label.textContent = 'Não foi possível carregar as assinaturas. Tente novamente em instantes.';
  }
}
async function startTurboCheckout() {
  const result = await coreJson('/v1/turbo/checkout', { method: 'POST', body: { plan_code: turboSelectedPlan } });
  if (!result.checkout_url || !/^https:\/\//i.test(result.checkout_url)) throw new Error('Não foi possível validar o endereço seguro do checkout.');
  window.location.assign(result.checkout_url);
}
async function cancelTurboSubscription() {
  const result = await coreJson('/v1/turbo/cancel', { method: 'POST', body: {} });
  const label = document.getElementById('turbo-subscription-status');
  if (label) label.textContent = 'Renovação cancelada. Seu acesso permanece até ' + (result.access_until || 'o fim do período') + '.';
  const cancel = document.querySelector('[data-lj="turbo-cancel"]');
  if (cancel) cancel.hidden = true;
}
async function saveTurboPrices() {
  const codes = ['basic_monthly','basic_annual','monthly','annual'];
  const prices = codes.map((code) => [code, Math.round(Number(document.getElementById('turbo-admin-' + code)?.value) * 100)]);
  if (prices.some(([, price]) => !Number.isSafeInteger(price) || price <= 0)) throw new Error('Informe os quatro preços corretamente.');
  for (const [code, price_cents] of prices) {
    await coreJson('/v1/turbo/admin/plans/' + code, { method: 'PATCH', body: { price_cents, currency: 'BRL', is_active: true } });
  }
  turboLoaded = false;
  await loadTurboUI();
  const label = document.getElementById('turbo-admin-status');
  if (label) label.textContent = 'Preços atualizados para novas assinaturas.';
}

/* ------------------------------------------------------------ eventos */
const paint = () => { const b = document.getElementById('lj-body'); if (b) b.innerHTML = bodyHTML(); };
const full = () => { if (api().render) api().render(); };
const top = () => { const l = document.getElementById('lj'); if (l) l.scrollTop = 0; };
const resetFilters = () => { ST.types = []; ST.theme = ''; ST.color = ''; ST.pts = false; ST.col = ''; ST.page = 1; };

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-lj]');
  if (ST.dd && !(el && el.dataset.lj === 'dd') && !e.target.closest('.jmenu')) { ST.dd = null; if (!el) { full(); return; } }
  if (!el) return;
  const k = el.dataset.lj;
  if (k === 'soon') { e.preventDefault(); soon(el.dataset.msg); return; }
  if (k === 'wish') { e.stopPropagation(); toggleWish(el.dataset.id); if (ST.item) full(); else paint(); return; }
  if (k === 'item') { ST.item = el.dataset.id; full(); return; }
  if (k === 'store-buy') { startStoreCheckout(el.dataset.sku).catch((err) => soon(err.message || 'Não foi possível iniciar a compra.')); return; }
  if (k === 'store-equip') { startStoreEquip(el.dataset.sku).catch((err) => soon(err.message || 'Não foi possível equipar este item.')); return; }
  if (k === 'closeitem') { if (e.target === el || el.classList.contains('jx2') || e.target.closest('.jx2')) { ST.item = null; full(); } return; }
  if (k === 'tab') { ST.tab = el.dataset.k; ST.q = ''; ST.dd = null; ST.item = null; if (ST.tab === 'browse') resetFilters(); full(); return; }
  if (k === 'dd') { ST.dd = ST.dd === el.dataset.k ? null : el.dataset.k; full(); return; }
  if (k === 'browse') { ST.tab = 'browse'; ST.q = ''; ST.dd = null; resetFilters(); if (el.dataset.type) ST.types = [el.dataset.type]; full(); top(); return; }
  if (k === 'col') { ST.tab = 'browse'; ST.q = ''; resetFilters(); ST.col = el.dataset.c; full(); top(); return; }
  if (k === 'wishtab') { ST.tab = ST.tab === 'wish' ? 'feat' : 'wish'; ST.q = ''; full(); return; }
  if (k === 'goquests') { if (api().go) api().go('quests'); return; }
  if (k === 'shuffle') { ST.seed++; if (ST.sort !== 'pop') ST.sort = 'foryou'; paint(); return; }
  if (k === 'scroll') { const t = document.getElementById(el.dataset.t); if (t) t.scrollBy({ left: Math.max(180, t.clientWidth * 0.8), behavior: 'smooth' }); return; }
  if (k === 'hide') { ST.hide = !ST.hide; paint(); return; }
  if (k === 'color') { ST.color = ST.color === el.dataset.c ? '' : el.dataset.c; ST.page = 1; paint(); return; }
  if (k === 'theme') { ST.theme = ST.theme === el.dataset.t ? '' : el.dataset.t; ST.page = 1; paint(); return; }
  if (k === 'page') { ST.page = Number(el.dataset.n) || 1; paint(); top(); return; }
  if (k === 'qtab') { ST.qtab = el.dataset.k; full(); return; }
  if (k === 'quest') { const i = el.dataset.i; ST.qdone[i] = !ST.qdone[i]; full(); soon(ST.qdone[i] ? 'Missão aceita. As recompensas chegam junto com os Pontos.' : 'Missão cancelada'); return; }
  if (k === 'goto') { const t = document.getElementById(el.dataset.t), l = document.getElementById('lj'); if (t && l) l.scrollTo({ top: t.offsetTop - 8, behavior: 'smooth' }); return; }
  if (k === 'subscribe' || k === 'turbo-open' || k === 'turbo-subscribe') { openTurboModal(el.dataset.plan); return; }
  if (k === 'turbo-close') { if (el.classList.contains('tb-modal-backdrop') && e.target.closest('.tb-modal')) return; turboModalStep=0; renderTurboModal(); return; }
  if (k === 'turbo-select') { turboSelectedPlan=el.dataset.plan; renderTurboModal(); return; }
  if (k === 'turbo-next') { if (!turboPlanCache.some((p) => p.code === turboSelectedPlan && p.is_active !== false && Number.isFinite(Number(p.price_cents)) && Number(p.price_cents) > 0)) { soon('Esse plano ainda não está disponível. Tente novamente em instantes.'); turboLoaded = false; loadTurboUI(); return; } turboModalStep=2; renderTurboModal(); return; }
  if (k === 'turbo-back') { turboModalStep=1; renderTurboModal(); return; }
  if (k === 'turbo-confirm') { if (turboCheckoutBusy) return; turboCheckoutBusy=true; renderTurboModal(); startTurboCheckout().catch((err) => { turboCheckoutBusy=false; renderTurboModal(); soon(err.message || 'Não foi possível iniciar a assinatura.'); }); return; }
  if (k === 'turbo-cancel') { if (!window.confirm('Deseja cancelar a renovação do Shiqi Turbo? Seu acesso continuará até o fim do período já pago.')) return; el.disabled = true; cancelTurboSubscription().catch((err) => soon(err.message || 'Não foi possível cancelar.')).finally(() => { el.disabled = false; }); return; }
  if (k === 'turbo-save') { saveTurboPrices().catch((err) => { const label = document.getElementById('turbo-admin-status'); if (label) label.textContent = err.message || 'Falha ao salvar.'; }); return; }
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.jt[data-lj="item"]')) { e.preventDefault(); ST.item = e.target.dataset.id; full(); }
  if (e.key === 'Escape' && turboModalStep) { turboModalStep = 0; turboCheckoutBusy = false; renderTurboModal(); return; }
  if (e.key === 'Escape' && ST.item) { ST.item = null; full(); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.ljSel) { ST.sort = t.value; ST.page = 1; paint(); return; }
  if (t.dataset && t.dataset.ljCk) {
    const k = t.dataset.ljCk;
    if (k === 'pts') ST.pts = t.checked; else if (k !== 'part') ST.types = t.checked ? ST.types.concat(k) : ST.types.filter((x) => x !== k);
    ST.page = 1; paint(); return;
  }
  if (t.dataset && t.dataset.ljPlan) { const [w, v] = t.dataset.ljPlan.split(':'); if (w === 'p') ST.plan = v; else ST.planb = v; full(); }
  if (t.dataset && t.dataset.ljTurboPlan) { turboSelectedPlan = t.dataset.ljTurboPlan; document.querySelectorAll('[data-lj-turbo-plan]').forEach((node) => node.closest('label')?.classList.toggle('on', node.checked)); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'lj-q') { ST.q = e.target.value; paint(); }
});

window.SQ_SHOP = { shopHTML, questsHTML, plusHTML, loadTurboUI, loadStoreCatalog, catalog: ALL, art, byId, TLABEL, money, priceHTML };
})();
