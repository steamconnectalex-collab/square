(() => {
'use strict';

/* =====================================================================
   Shiqi. — Loja (Destaques, Navegar, Loja de Pontos), Missões e Turbo.
   As páginas são desenhadas aqui e encaixadas no menu principal pelo app.js
   (window.SQ_SHOP.shopHTML / questsHTML / plusHTML). Assinaturas Turbo
   integradas ao Mercado Pago (ambiente de teste durante a validação).
   Os itens são de exemplo (arte feita só com CSS, nomes inventados).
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
  ['credit', 'Crédito Turbo de 3 dias', 1400, ['#9D8CCF', '#E897AB', '#7DB8CF'], 1], ['badge', 'Insígnia de Aprendiz dos Pontos', 120, ['#7DB8CF', '#9D8CCF', '#fff'], 1],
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

/* ------------------------------------------------------------ arte dos itens */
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
const SHOP_ART = { decor: 'decor', plate: 'plate', effect: 'effect', frame: 'frame', pack: 'pack' };
function catalogArt(item, large = false) {
  const asset = SHOP_ART[item.t];
  if (!asset) return art(item, large);
  return `<img class="shop-art" src="/assets/shop/${asset}.webp" alt="" loading="lazy" decoding="async">`;
}
const money = (c) => 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
const priceHTML = (it) => (it.pts
  ? `<span class="jpr">${ic(I.coin, 13, '#55555F', 1.8)}${it.pts}${it.off ? ` <em>(-${it.off}%)</em>` : ''}</span>`
  : `<span class="jpr">${money(it.p)}${it.off ? ` <em>(-${it.off}%)</em>` : ''}</span>`);

/* ------------------------------------------------------------ estado */
const ST = { tab: 'feat', sort: 'foryou', seed: 1, types: [], theme: '', color: '', pts: false, hide: false, page: 1, q: '', dd: null, item: null, col: '', game: '', gameFilter: 'all', plan: 'year', qtab: 'all', qdone: {}, wishOpen: false };
const uid = () => (api().me && api().me() && api().me().id) || 'anon';
const wishKey = () => 'sq.wish.' + uid();
let wish = null;
let shopBuyBusy = "";
let shopInventory = new Set();
let shopInventoryUser = "";
let shopInventoryLoaded = false;
let shopInventoryLoading = false;
let shopGiftOpen = false;
const getWish = () => { if (!wish) { try { wish = JSON.parse(localStorage.getItem(wishKey()) || '[]') || []; } catch (e) { wish = []; } } return wish; };
const toggleWish = (id) => { const w = getWish(), i = w.indexOf(id); if (i >= 0) w.splice(i, 1); else w.push(id); try { localStorage.setItem(wishKey(), JSON.stringify(w)); } catch (e) { /* sem armazenamento */ } };
const soon = (msg) => { const t = api().toast; if (t) t(msg || 'Isso chega em breve'); };

/* ------------------------------------------------------------ peças */
function tile(it) {
  const on = getWish().includes(it.id);
  return `<div class="jt" role="button" tabindex="0" data-lj="item" data-id="${it.id}" aria-label="${esc(it.n)}">${it.excl ? `<span class="jx">${ic(I.coin, 11, '#1D1D22', 2)}EXCLUSIVO PARA PONTOS</span>` : ''}<button type="button" class="jh${on ? ' on' : ''}" data-lj="wish" data-id="${it.id}" aria-pressed="${on}" aria-label="Lista de desejos">${ic(I.heart, 15, on ? '#fff' : '#33333A', 2)}</button><span class="jart">${catalogArt(it)}</span><span class="jn">${esc(it.n)}</span>${shopInventory.has(it.id) ? '<span class="jowned-tag">Adquirido</span>' : ''}${priceHTML(it)}</div>`;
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
const banner = (c, label, cta, act, extra) => `<div class="jb jb-illustrated" data-collection="${esc(c.id)}" style="--a:${c.a[0]};--b:${c.a[1]};--c:${c.a[2]}"><div class="jbt"><b>${esc(c.n)}</b><small>${esc(label || '')}</small></div>${cta ? `<button type="button" class="jcta" data-lj="${act || 'soon'}" ${extra || ''}>${esc(cta)}</button>` : ''}<i class="jbs s1"></i><i class="jbs s2"></i><i class="jbs s3"></i></div>`;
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
  if (k === 'games') return `<div class="pop jmenu" role="menu"><button type="button" class="pi" data-lj="game" data-game="marvel-rivals"><span class="tx"><b>Marvel Rivals</b><small>Loja do jogo</small></span></button><button type="button" class="pi" data-lj="soon" data-msg="Novas lojas de jogos parceiros serão adicionadas gradualmente"><span class="tx"><b>Outros jogos</b><small>Novas parcerias em breve</small></span></button></div>`;
  return `<div class="pop jmenu" role="menu"><button type="button" class="pi" data-lj="browse" data-type=""><span class="tx"><b>Tudo</b></span></button>${TYPES.map((x) => `<button type="button" class="pi" data-lj="browse" data-type="${x[0]}"><span class="tx"><b>${x[1]}</b></span></button>`).join('')}</div>`;
}

/* ------------------------------------------------------------ abas */
function featBody() {
  const hero = COLS[0], fl = sortList(CATALOG.filter((x) => x.t === 'pack' && x.col === 'neo')).slice(0, 4);
  const mid = CATALOG.filter((x) => x.col === 'lofi' && x.t !== 'plate').slice(0, 8);
  const style = sortList(CATALOG).slice(0, 40);
  return `<section class="jhero jhero-illustrated" style="--a:${hero.a[0]};--b:${hero.a[1]};--c:${hero.a[2]}"><div class="jht"><b>${esc(hero.n)}</b><small>Luzes, chuva e muito brilho</small></div><button type="button" class="jcta" data-lj="soon" data-msg="A compra de coleções chega em breve">Compre a Coleção</button><i class="jbs s1"></i><i class="jbs s2"></i><i class="jbs s3"></i></section>
  ${carousel('jc1', fl.concat(CATALOG.filter((x) => x.col === 'neo' && x.t === 'decor').slice(0, 3)))}
  <div class="jpair">${banner(COLS[1], 'Chegou a coleção', 'Bora lá!', 'soon', 'data-msg="A compra de coleções chega em breve"')}${banner(COLS[2], 'Para as noites longas', 'Bora lá!', 'soon', 'data-msg="A compra de coleções chega em breve"')}</div>
  <div class="jsec"><h2>Vibes LoFi</h2><button type="button" class="mbtn ghost sm" data-lj="col" data-c="lofi">Página da loja - Vibes LoFi</button></div>
  ${carousel('jc2', mid)}
  <div class="jsec"><h2>Encontre seu estilo ${ic(I.info, 15, '#62626D', 1.8)}</h2><span class="jctl"><label>Ordenar por</label>${sel('sort', ST.sort, SORTS)}<button type="button" class="mbtn ghost sm" data-lj="shuffle">Embaralhar!</button></span></div>
  ${grid(style)}
  <div class="jmore"><b>Tem muito mais</b><button type="button" class="mbtn" data-lj="browse" data-type="">Página da loja</button></div>
  <div class="jstrip" aria-hidden="true">${CATALOG.filter((x) => x.t === 'decor').slice(0, 12).map((x) => catalogArt(x, true)).join('')}</div>`;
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
const GAME_ITEMS = [
  {id:'upgraded-pass',name:'Upgraded Luxury Battlepass',price:'R$ 118,96',row:0,col:0,group:'new'},
  {id:'pickup-bundle',name:'Pick-Up Bundle',price:'R$ 17,57',row:0,col:1,group:'new'},
  {id:'loki-emerald',name:'Loki — Envious Emerald',price:'R$ 120,42',row:0,col:2,group:'hot'},
  {id:'scarlet-witch',name:'Scarlet Witch — Virtuous',price:'R$ 93,98',row:0,col:3,group:'hot'},
  {id:'moon-knight',name:'Moon Knight — Moonlight',price:'R$ 93,98',row:1,col:0,group:'hot'},
  {id:'spider-man-worthy',name:'Worthy Spider-Man',price:'R$ 167,44',row:1,col:1,group:'hot'},
  {id:'versatile-valet',name:'Versatile Valet Emotes',price:'R$ 135,12',row:1,col:2,group:'hot'},
  {id:'steadfast-swordsman',name:'Steadfast Swordsman',price:'R$ 111,61',row:1,col:3,group:'hot'},
  {id:'the-hood',name:'The Hood — Astral Obscurity',price:'R$ 120,42',row:2,col:0,group:'hot'},
  {id:'gambit',name:'Gambit — Versatile Valet',price:'R$ 120,42',row:2,col:1,group:'hot'},
  {id:'nightcrawler',name:'Nightcrawler — Steadfast',price:'R$ 93,98',row:2,col:2,group:'hot'},
  {id:'nightcrawler-emote',name:'Nightcrawler Emoji',price:'R$ 35,20',row:2,col:3,group:'new'},
  {id:'versatile-emotes',name:'Versatile Valet Emotes',price:'R$ 35,20',row:3,col:0,group:'new'},
  {id:'worthy-spider-emotes',name:'Worthy Spider-Man Emotes',price:'R$ 135,12',row:3,col:1,group:'new'},
  {id:'thing-cosmic',name:'The Thing — Cosmic Cook',price:'R$ 93,98',row:3,col:2,group:'hot'},
  {id:'spider-man-skin',name:'Spider-Man — Worthy',price:'R$ 120,42',row:3,col:3,group:'hot'},
  {id:'spider-man-emotes',name:'Worthy Spider-Man Emotes',price:'R$ 35,20',row:4,col:0,group:'new'},
  {id:'elsa-bloodstone',name:'Elsa Bloodstone — Gothic',price:'R$ 93,98',row:4,col:1,group:'hot'},
  {id:'jeff-shark-emote',name:'Jeff the Land Shark',price:'R$ 93,98',row:4,col:2,group:'hot'},
  {id:'snap-emote',name:'The Snap Emote',price:'R$ 46,96',row:4,col:3,group:'new'},
  {id:'celestial-soldier',name:'Celestial Soldier Emotes',price:'R$ 35,20',row:5,col:0,group:'new'},
  {id:'shawarma-emote',name:'Shawarma Emote',price:'R$ 46,96',row:5,col:1,group:'new'},
  {id:'fatal-weaver',name:'Fatal Weaver Emotes',price:'R$ 135,12',row:5,col:2,group:'hot'},
  {id:'black-cat',name:'Black Cat — Fatal Weaver',price:'R$ 120,42',row:5,col:3,group:'hot'},
  {id:'fatal-weaver-emote',name:'Fatal Weaver Emote',price:'R$ 35,20',row:6,col:0,group:'new'},
  {id:'sauron-emotes',name:'Sauron Emotes',price:'R$ 135,12',row:6,col:1,group:'hot'},
  {id:'vampire-king',name:'Vampire King Emotes',price:'R$ 111,61',row:6,col:2,group:'hot'},
  {id:'cyclops-phoenix',name:'Cyclops — Phoenix',price:'R$ 93,98',row:6,col:3,group:'hot'},
  {id:'blade-vampire-king',name:'Blade — Vampire King',price:'R$ 93,98',row:7,col:0,group:'hot'},
  {id:'devil-dinosaur',name:'Devil Dinosaur',price:'R$ 120,42',row:7,col:1,group:'hot'},
  {id:'phoenix-ice',name:'Phoenix — Ice Phoenix',price:'R$ 120,42',row:7,col:2,group:'hot'},
  {id:'jeff-land-shark',name:'Jeff the Land Shark',price:'R$ 120,42',row:7,col:3,group:'hot'},
  {id:'scarlet-witch-immortal',name:'Scarlet Witch — Immortal',price:'R$ 120,42',row:8,col:0,group:'hot'},
  {id:'magik-punkchild',name:'Magik — Punkchild Bundle',price:'R$ 120,42',row:8,col:1,group:'new'}
];
let marvelAtlasData = '';
let marvelAtlasPromise = null;
let marvelAtlasError = false;
function loadMarvelAtlas() {
  if (marvelAtlasData || marvelAtlasPromise) return marvelAtlasPromise;
  marvelAtlasError = false;
  marvelAtlasPromise = fetch('/assets/shop/marvel-rivals-atlas.b64.txt', { cache: 'force-cache' })
    .then((response) => {
      if (!response.ok) throw new Error('Não foi possível carregar as artes da loja.');
      return response.text();
    })
    .then((raw) => {
      const encoded = raw.trim();
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
        throw new Error('O arquivo de artes da loja está inválido.');
      }
      marvelAtlasData = 'data:image/avif;base64,' + encoded;
      full();
    })
    .catch(() => { marvelAtlasError = true; marvelAtlasPromise = null; full(); });
  return marvelAtlasPromise;
}
function gameTile(item) {
  const x = item.col * (100 / 3);
  const y = ((318 + item.row * 162) / (1776 - 162)) * 100;
  return `<article class="mrv-card" title="${esc(item.name)} — ${esc(item.price)}">
    <div class="mrv-card-art" style="--mrv-x:${x}%;--mrv-y:${y}%" role="img" aria-label="${esc(item.name)}, ${esc(item.price)}"></div>
    <span class="mrv-sr-only">${esc(item.name)} — ${esc(item.price)}</span>
  </article>`;
}
function gamesBody() {
  if (!ST.game) return `<section class="mrv-landing">
    <div class="mrv-landing-copy"><span class="mrv-kicker">LOJAS DO JOGO</span><h2>Entre no universo dos seus jogos favoritos.</h2><p>Encontre conteúdos e itens de jogos parceiros sem sair do Shiqi.</p></div>
    <button type="button" class="mrv-game-entry" data-lj="game" data-game="marvel-rivals"><span class="mrv-game-entry-art" aria-hidden="true">MR</span><span><b>Marvel Rivals</b><small>Acessar loja</small></span>${ic(I.r,16,'currentColor',2)}</button>
  </section>`;
  if (!marvelAtlasData) {
    if (!marvelAtlasPromise && !marvelAtlasError) loadMarvelAtlas();
    return `<section class="mrv-store">
      <div class="mrv-load-state">${marvelAtlasError ? 'Não foi possível carregar as artes da loja.' : 'Carregando a loja Marvel Rivals…'}</div>
      ${marvelAtlasError ? '<button type="button" class="mbtn" data-lj="gameatlasretry">Tentar novamente</button>' : ''}
    </section>`;
  }
  const mode = ST.gameFilter === 'all' ? 'all' : ST.gameFilter;
  const items = mode === 'all' ? GAME_ITEMS : GAME_ITEMS.filter((item) => item.group === mode);
  return `<main class="mrv-store" aria-label="Loja Marvel Rivals" style="--mrv-atlas:url('${marvelAtlasData}')">
    <div class="mrv-gamebar">
      <div class="mrv-game-title"><span class="mrv-game-icon" aria-hidden="true">MR</span><b>Marvel Rivals</b></div>
      <nav class="mrv-tabs" aria-label="Categorias do catálogo">
        <button type="button" data-lj="gamefilter" data-filter="new" class="${mode === 'new' ? 'active' : ''}" aria-pressed="${mode === 'new'}">New</button>
        <button type="button" data-lj="gamefilter" data-filter="hot" class="${mode === 'hot' ? 'active' : ''}" aria-pressed="${mode === 'hot'}">Hot</button>
        <button type="button" data-lj="gamefilter" data-filter="all" class="${mode === 'all' ? 'active' : ''}" aria-pressed="${mode === 'all'}">Todos</button>
      </nav>
      <span class="mrv-flex"></span>
      <button type="button" class="mrv-back" data-lj="gameback">${ic(I.l,14,'currentColor',2)} Lojas do jogo</button>
    </div>
    <div class="mrv-hero" role="img" aria-label="Luxury Battlepass — R$ 58,13"></div>
    <div class="mrv-catalog-head"><h2>Itens no jogo</h2><span>${items.length} itens</span></div>
    <div class="mrv-grid">${items.map(gameTile).join('')}</div>
  </main>`;
}

function bodyHTML() {
  if (ST.q.trim()) return searchBody();
  return ({ feat: featBody, browse: browseBody, points: pointsBody, wish: wishBody, games: gamesBody }[ST.tab] || featBody)();
}
function itemModal() {
  const it = byId(ST.item); if (!it) return '';
  const on = getWish().includes(it.id);
  const cashItem = Number.isInteger(it.p) && !it.excl;
  const owned = shopInventory.has(it.id);
  return `<div class="jmod" data-lj="closeitem"><div class="jmb" role="dialog" aria-modal="true" aria-label="${esc(it.n)}"><button type="button" class="hov sq jx2" data-lj="closeitem" aria-label="Fechar">${ic(I.x, 16, '#55555F', 1.8)}</button>
  <div class="jpv">${catalogArt(it, true)}</div><div class="jinf"><small>${TLABEL[it.t]}${it.excl ? ' · exclusivo para Pontos' : ''}</small><h2>${esc(it.n)}</h2><div class="jpp">${priceHTML(it)}</div><p>Item digital permanente. Após a confirmação do pagamento, ele será adicionado ao seu inventário e poderá ser equipado sem assinatura Turbo.</p>
  <div class="jact">${owned ? `<span class="jowned-status" role="status">${ic(I.check, 14, '#27845A', 2)} Você já adquiriu este item</span>${cashItem ? `<button type="button" class="mbtn" data-lj="giftform" data-id="${esc(it.id)}">Presentear outro usuário</button>` : '<small>O envio como presente ainda não está disponível para este tipo de item.</small>'}` : cashItem ? `<button type="button" class="mbtn" data-lj="buy" data-id="${esc(it.id)}">${shopBuyBusy === it.id ? 'Conectando…' : 'Comprar por ' + money(it.p)}</button>` : `<button type="button" class="mbtn" data-lj="soon" data-msg="Este item é resgatado com Pontos. O resgate será conectado à carteira de Pontos.">Resgatar com Pontos</button>`}<button type="button" class="mbtn ghost" data-lj="wish" data-id="${it.id}">${ic(I.heart, 15, '#1D1D22', 1.9)} ${on ? 'Na lista de desejos' : 'Lista de desejos'}</button></div>${owned && shopGiftOpen ? `<div class="jgift-form"><label for="lj-gift-username">Nome de usuário de quem receberá</label><input id="lj-gift-username" type="text" maxlength="20" autocomplete="off" placeholder="Digite o @usuário exato"><button type="button" class="mbtn" data-lj="sendgift" data-id="${esc(it.id)}">Continuar para presentear</button><small>O item será enviado à conta informada somente após a confirmação do pagamento.</small></div>` : ''}</div></div></div>`;
}
function shopPurchaseNotice() {
  const status = new URLSearchParams(window.location.search).get('purchase');
  if (status === 'success') return '<div class="lj-purchase-note" role="status">Recebemos seu retorno do Mercado Pago. Estamos confirmando o pagamento; o item será liberado no inventário assim que a confirmação chegar.</div>';
  if (status === 'pending') return '<div class="lj-purchase-note" role="status">Seu pagamento está em processamento. O item será liberado após a confirmação do Mercado Pago.</div>';
  if (status === 'failure') return '<div class="lj-purchase-note" role="status">A compra não foi concluída. Você pode tentar novamente quando quiser.</div>';
  return '';
}
function ensureShopInventory() {
  const currentUser = uid();
  if (shopInventoryUser !== currentUser) {
    shopInventoryUser = currentUser;
    shopInventory = new Set();
    shopInventoryLoaded = false;
    shopInventoryLoading = false;
    shopGiftOpen = false;
    shopBuyBusy = "";
  }
  if (currentUser === "anon" || !api().authFetch || shopInventoryLoaded || shopInventoryLoading) return;
  const requestedUser = currentUser;
  shopInventoryLoading = true;
  api().authFetch("/functions/v1/mercadopago", { method: "POST", body: { action: "shop_inventory" } })
    .then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (uid() === requestedUser && shopInventoryUser === requestedUser && response.ok && Array.isArray(data.items)) {
        shopInventory = new Set(data.items.map((x) => x.item_id));
      }
    })
    .catch(() => {})
    .finally(() => {
      if (uid() === requestedUser && shopInventoryUser === requestedUser) {
        shopInventoryLoaded = true;
        shopInventoryLoading = false;
        full();
      }
    });
}
function shopHTML() {
  ensureShopInventory();
  return `${shopPurchaseNotice()}${shopHead()}<div class="x-pb"><div class="lj" id="lj"><div id="lj-body">${bodyHTML()}</div></div></div>${itemModal()}`;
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
  <div class="jqrow"><section class="jpromo"><div class="jpa"><span class="jpad"></span></div><div class="jpb"><h2>Dê à Shiqi um novo visual no estilo Costa Neon</h2><p>Deixe a Shiqi com a cara de Costa Neon por tempo limitado, durante o evento de lançamento. Fica disponível para todos até 13/12/2026 e, para quem tem Turbo, até 20/02/2027.</p><ul><li>${ic(I.pal, 14, '#33333A', 1.8)} Tema colorido</li><li><b>Aa</b> Estilo do nome exibido</li><li>${ic(I.user, 14, '#33333A', 1.8)} Ícone do aplicativo</li></ul><button type="button" class="mbtn" data-lj="soon" data-msg="Pré-visualização de temas chega em breve">Pré-visualizar tema</button></div></section>
  <section class="jdeco"><small class="jdt"><b>DECORAÇÃO DE AVATAR</b><em>${ic(I.quest, 11, '#33333A', 2)} 16D 13H</em></small><div class="jdc">${art({ t: 'decor', a: ['#E897AB', '#9D8CCF', '#7DB8CF'] }, true)}</div><b>Avatar Costa Neon</b><small>${ic(I.check, 11, '#1B6B47', 2.6)} Estúdio Maré · 0%</small></section></div>
  <div class="jsec"><h2>Missões disponíveis</h2><span class="jctl"><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Ordenação de missões chega em breve">Sugestões ${ic(I.d, 13, '#1D1D22', 2.2)}</button><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Filtros de missões chegam em breve">Filtros ${ic(I.sliders, 14, '#1D1D22', 1.8)}</button></span></div>
  <div class="jqg">${QG.map(questCard).join('')}</div>
  <section class="jqf"><span class="jlogo big">COSTA<br>NEON</span></section></div></div>`;
}

/* ------------------------------------------------------------ Turbo */
const PLUS_ROWS = [
  ['Exiba o seu estilo', [['Insígnia de perfil Turbo', 0, 1, 1], ['Perfis personalizados por servidores', 0, 0, 1], ['Sons de entrada personalizados', 0, 0, 1], ['Estilos de nome exibido', 0, 0, 1]]],
  ['Torne este lugar o seu espaço', [['Emojis animados e personalizados em qualquer lugar', 0, 1, 1], ['Figurinhas personalizadas em qualquer lugar', 0, 1, 1], ['Ícones personalizados do aplicativo', 0, 1, 1], ['Sons de efeitos sonoros personalizados em qualquer lugar', 0, 0, 1], ['+ de 20 temas coloridos do aplicativo', 0, 0, 1]]],
  ['Sem limites, pura diversão', [['Envio de arquivos maiores', 0, '50 MB', '1 GB'], ['Vídeos de fundo personalizados', 0, 1, 1], ['Super-reações', 0, 1, 1], ['Mantenha as recompensas de decoração de avatar de missão por mais tempo', 0, 0, 1], ['Transmissões em HD', 0, 0, 1], ['2 impulsos + 30% de desconto em impulsos adicionais', 0, 0, 1], ['3 Passes de amigo Turbo', 0, 0, 1], ['Preços para membros da loja e itens exclusivos', 0, 0, 1], ['Acesso antecipado', 0, 0, 1], ['Mensagens mais longas, de até 4000 caracteres', 0, 0, 1], ['Entre em até 200 servidores', 0, 0, 1]]]
];
const cell = (v) => (typeof v === 'string' ? v : v ? ic(I.check, 14, '#1B6B47', 2.6) : ic(I.x, 13, '#9A9AA7', 2.2));
function plusHTML() {
  const yr = ST.plan === 'year', pl = (k, nm, ya, ma, sub, feats, pop) => `<div class="jplan${pop ? ' pop' : ''}"><h3>${nm}</h3><ul>${feats.map((f) => `<li>${ic(I.check, 13, '#1B6B47', 2.6)}${f}</li>`).join('')}</ul>
    <label class="jrad${pop && yr || !pop && ST.planb !== 'month' ? ' on' : ''}"><input type="radio" name="p-${k}" data-lj-plan="${k}:year"${(pop ? yr : ST.planb !== 'month') ? ' checked' : ''}><span></span><b>Anual</b>${sub ? `<small>${sub}</small>` : ''}<em>${ya}</em></label>
    <label class="jrad${(pop ? !yr : ST.planb === 'month') ? ' on' : ''}"><input type="radio" name="p-${k}" data-lj-plan="${k}:month"${(pop ? !yr : ST.planb === 'month') ? ' checked' : ''}><span></span><b>Mensal</b><em>${ma}</em></label>
    <button type="button" class="jcta${pop ? ' wh' : ' ghost'}" data-lj="subscribe">${ic(I.coin, 14, 'currentColor', 1.8)} Inscrever-se</button></div>`;
  return `<header class="x-ph lj-h"><div class="pt">${ic(I.coin, 22, '#33333A', 1.6)}</div><i class="dotsep" aria-hidden="true"></i>${[['top', 'Início'], ['news', 'Novidades'], ['best', 'Melhor do Turbo'], ['plans', 'Planos'], ['cmp', 'Comparar']].map((x) => `<button type="button" class="ftab" data-lj="goto" data-t="jp-${x[0]}">${x[1]}</button>`).join('')}<span class="tsp"></span><button type="button" class="hov sq" data-lj="soon" data-msg="Sua lista de desejos do Turbo chega em breve" aria-label="Lista de desejos">${ic(I.heart, 18, '#33333A', 1.8)}</button><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Presentear chega em breve">${ic(I.gift, 15, '#1D1D22', 1.8)} Presentear Turbo</button></header>
  <div class="x-pb"><div class="lj plus" id="lj">
  <section class="jp-hero turbo-hero" id="jp-top">
    <div class="turbo-hero-copy">
      <span class="turbo-eyebrow"><i></i> SHIQI MEMBERSHIP</span>
      <h1>SEU UNIVERSO.<br><em>SEM LIMITES.</em></h1>
      <p>Mais possibilidades, mais personalidade e uma experiência Shiqi feita para quem quer ir além.</p>
      <div class="jp-b">
        <button type="button" class="jcta wh turbo-primary" data-lj="subscribe">Conhecer o Turbo <span aria-hidden="true">↗</span></button>
        <button type="button" class="jcta ghost" data-lj="goto" data-t="jp-plans">Ver planos</button>
      </div>
      <small>Assinatura recorrente processada pelo Mercado Pago em ambiente de teste. Cancele a renovação quando quiser.</small>
    </div>
    <div class="turbo-stage" aria-label="Ilustração decorativa do Shiqi Turbo">
      <div class="turbo-orbit orbit-one"></div><div class="turbo-orbit orbit-two"></div>
      <div class="turbo-star star-one">✦</div><div class="turbo-star star-two">✧</div>
      <div class="turbo-crystal"><span></span><b>✦</b></div>
      <div class="turbo-cube"><i></i><b></b><em></em></div>
      <div class="turbo-mascot"><div class="mascot-ear left"></div><div class="mascot-ear right"></div><div class="mascot-face"><i></i><i></i><b></b></div><div class="mascot-body"></div></div>
      <div class="turbo-platform"></div><span class="turbo-stage-label">LEVEL UP YOUR SHIQI</span>
    </div>
    <div class="turbo-scroll-cue">ROLE PARA DESCOBRIR <span>↓</span></div>
  </section>
  <h2 class="jp-h" id="jp-news">NOVIDADES</h2>
  <div class="jp-card wide"><div><span class="jlogo sm">COSTA<br>NEON</span><h3>Carregue junto com o seu equipamento</h3><p>Obtenha um projeto exclusivo para assinantes do Turbo.</p><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Ofertas chegam em breve">Desbloquear oferta</button></div><span class="jp-art a1" aria-hidden="true"></span></div>
  <div class="jp-two"><div class="jp-card"><span class="jp-art a2" aria-hidden="true"></span><h3>Dê à Shiqi um novo visual no estilo Costa Neon</h3><p>Assinantes Turbo mantêm o tema por mais tempo. Disponível para todos até 13 de dezembro e para membros Turbo até 20 de fevereiro.</p><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Temas chegam em breve">Experimentar</button></div>
  <div class="jp-card"><span class="jp-art a3" aria-hidden="true"></span><h3>Ganhe mais Pontos com o Turbo</h3><p>Transforme vitórias em megavitórias com recompensas de 1,2x ao assinar o Turbo. Cancele a qualquer momento.</p><button type="button" class="mbtn ghost sm" data-lj="soon" data-msg="Em breve">Bora lá!</button></div></div>
  <section class="turbo-benefits" id="jp-best">
    <div class="turbo-section-head"><span>EXCLUSIVO PARA MEMBROS</span><h2>MAIS DO QUE UMA ASSINATURA.<br><em>É OUTRO NÍVEL.</em></h2><p>Benefícios que acompanham você em toda a Shiqi.</p></div>
    <div class="turbo-benefit-grid">
      <article class="turbo-benefit b-purple"><span class="benefit-icon">✦</span><h3>Identidade exclusiva</h3><p>Destaque seu perfil com elementos visuais e vantagens especiais para membros.</p><div class="benefit-orb"></div></article>
      <article class="turbo-benefit b-blue"><span class="benefit-icon">◇</span><h3>Mais liberdade</h3><p>Uma experiência ampliada para personalizar e aproveitar a comunidade.</p><div class="benefit-orb"></div></article>
      <article class="turbo-benefit b-pink"><span class="benefit-icon">✧</span><h3>Vantagens contínuas</h3><p>Novos benefícios e novidades preparados para quem faz parte do Turbo.</p><div class="benefit-orb"></div></article>
    </div>
  </section>
  <h2 class="jp-h" id="jp-plans">ESCOLHA SEU PLANO</h2>
  <div class="jp-plans">
  <article class="jplan jplan-free"><span class="jplan-kicker">PARA COMEÇAR</span><h3>BÁSICO</h3><p class="jplan-desc">O essencial para participar das comunidades e aproveitar a Shiqi.</p><div class="jplan-price">Grátis <small>para sempre</small></div><ul><li>${ic(I.check, 13, '#1B6B47', 2.6)} Recursos essenciais da Shiqi</li><li>${ic(I.check, 13, '#1B6B47', 2.6)} Acesso a servidores e conversas</li><li>${ic(I.check, 13, '#1B6B47', 2.6)} Chamadas de voz</li></ul><span class="jplan-current">Plano gratuito</span></article>
  ${pl('b', 'TURBO BÁSICO', 'R$ 89,90', 'R$ 8,90', '', ['50 MB de uploads', 'Emoji personalizado em qualquer lugar', 'Super-reações ilimitadas', 'Insígnia Turbo especial no seu perfil'], false)}
  ${pl('p', 'TURBO', 'R$ 249,99', 'R$ 24,99', 'R$ 20,83/mês cobrado anualmente', ['Tudo que está incluso no Básico, além de', '1 GB de uploads', 'Emoji personalizado em qualquer lugar', 'Super-reações ilimitadas', 'Transmissão de vídeo em HD', '2 impulsos de servidor', 'Perfis personalizados e muito mais!'], true)}
  </div>
  <h2 class="jp-h" id="jp-cmp">COMPARE NOSSOS PLANOS</h2>
  <p class="jp-compare-intro">Veja lado a lado o que está incluído em cada assinatura.</p>
  <div class="jtab-wrap"><div class="jtab" role="table" aria-label="Comparação dos planos Shiqi"><div class="jtr jth2" role="row"><span>Preços e funcionalidades</span><span><b>Básico</b><small>Grátis</small></span><span><b>Turbo Básico</b><small>R$ 8,90/mês</small></span><span class="pop"><i>MAIS COMPLETO</i><b>Turbo</b><small>R$ 24,99/mês</small></span></div>
  ${PLUS_ROWS.map((g) => `<div class="jtg">${g[0]}</div>${g[1].map((r) => `<div class="jtr" role="row"><span>${r[0]}</span><span>${cell(r[1])}</span><span>${cell(r[2])}</span><span class="pop">${cell(r[3])}</span></div>`).join('')}`).join('')}</div></div>
  <section class="turbo-faq" id="jp-faq">
    <div class="turbo-section-head"><span>SEM DÚVIDAS</span><h2>PERGUNTAS <em>FREQUENTES</em></h2></div>
    <div class="turbo-faq-list">
      <details><summary>O que é o Shiqi Turbo?<i>＋</i></summary><p>É a assinatura premium da Shiqi, criada para ampliar sua experiência com benefícios exclusivos para membros.</p></details>
      <details><summary>Quais são as formas de pagamento?<i>＋</i></summary><p>A contratação é processada pelo Mercado Pago em ambiente de teste. As opções disponíveis aparecem na etapa segura de pagamento.</p></details>
      <details><summary>Posso cancelar quando quiser?<i>＋</i></summary><p>Sim. Você pode cancelar a renovação nas configurações da assinatura. O acesso permanece até o fim do período já pago, conforme o status confirmado pelo provedor.</p></details>
      <details><summary>Quando os benefícios são liberados?<i>＋</i></summary><p>Após a confirmação do pagamento e a atualização da assinatura pelo sistema, os benefícios vinculados ao Turbo ficam disponíveis.</p></details>
    </div>
  </section>
  <section class="jp-end"><h2>O QUE VOCÊ ESTÁ ESPERANDO?</h2><div class="jp-b"><button type="button" class="jcta wh" data-lj="subscribe">${ic(I.coin, 14, 'currentColor', 1.8)} Inscrever-se</button><button type="button" class="jcta ghost" data-lj="soon" data-msg="Presentear chega em breve">${ic(I.gift, 14, 'currentColor', 1.8)} Presentear Turbo</button></div></section></div></div>`;
}

/* ------------------------------------------------------------ assinaturas */
let billingBusy = false;
async function startSubscription(button) {
  if (billingBusy) return;
  const planCard = button && button.closest('.jplan');
  const planCode = planCard && !planCard.classList.contains('pop') ? 'turbo_basic' : 'turbo';
  const billingPeriod = planCode === 'turbo' ? (ST.plan === 'month' ? 'month' : 'year') : (ST.planb === 'month' ? 'month' : 'year');
  billingBusy = true;
  if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); /* Preserve the visible CTA label while the request is pending. */ }
  try {
    if (!api().authFetch) throw new Error('Sessão indisponível. Entre novamente na sua conta.');
    const response = await api().authFetch('/functions/v1/mercadopago', { method: 'POST', body: { plan_code: planCode, billing_period: billingPeriod } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || data.error || 'Não foi possível iniciar a assinatura.');
    if (!data.checkout_url || !/^https:\/\/([a-z0-9-]+\.)*mercadopago\.(com\.br|com)(\/|$)/i.test(data.checkout_url)) throw new Error('O Mercado Pago não retornou um endereço de checkout válido.');
    window.location.assign(data.checkout_url);
  } catch (error) {
    soon(error && error.message ? error.message : 'Não foi possível iniciar a assinatura. Tente novamente.');
    if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
    billingBusy = false;
  }
}

async function startShopGift(button) {
  if (shopBuyBusy) return;
  const itemId = button?.dataset?.id || "";
  const item = byId(itemId);
  const username = (document.getElementById("lj-gift-username")?.value?.trim() || "").replace(/^@/, "");
  if (!item || !shopInventory.has(itemId)) return;
  if (!/^[A-Za-z0-9._]{3,20}$/.test(username)) { soon("Digite o nome de usuário exato (3 a 20 caracteres)."); return; }
  shopBuyBusy = itemId; full();
  try {
    if (!api().authFetch) throw new Error("Entre na sua conta para presentear.");
    const response = await api().authFetch("/functions/v1/mercadopago", { method: "POST", body: { action: "shop_gift_purchase", item_id: itemId, recipient_username: username } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || (data.error === "recipient_not_found" ? "Não encontramos esse usuário." : "Não foi possível iniciar o presente."));
    if (!data.checkout_url || !/^https:\/\/([a-z0-9-]+\.)*mercadopago\.(com\.br|com)(\/|$)/i.test(data.checkout_url)) throw new Error("O Mercado Pago não retornou um endereço de checkout válido.");
    window.location.assign(data.checkout_url);
  } catch (error) { soon(error?.message || "Não foi possível iniciar o presente."); shopBuyBusy = ""; shopGiftOpen = true; full(); }
}

async function startShopPurchase(button) {
  if (shopBuyBusy) return;
  const itemId = button?.dataset?.id || "";
  const item = byId(itemId);
  if (!item || !Number.isInteger(item.p) || item.excl) return;
  shopBuyBusy = itemId;
  full();
  try {
    if (!api().authFetch) throw new Error("Entre na sua conta para comprar itens.");
    const response = await api().authFetch("/functions/v1/mercadopago", {
      method: "POST", body: { action: "shop_purchase", item_id: itemId },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || (data.error === "already_owned" ? "Você já possui este item." : "Não foi possível iniciar a compra."));
    if (!data.checkout_url || !/^https:\/\/([a-z0-9-]+\.)*mercadopago\.(com\.br|com)(\/|$)/i.test(data.checkout_url)) {
      throw new Error("O Mercado Pago não retornou um endereço de checkout válido.");
    }
    window.location.assign(data.checkout_url);
  } catch (error) {
    soon(error?.message || "Não foi possível iniciar a compra. Tente novamente.");
    shopBuyBusy = "";
    full();
  }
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
  if (k === 'item') { ST.item = el.dataset.id; shopGiftOpen = false; full(); return; }
  if (k === 'closeitem') { if (e.target === el || el.classList.contains('jx2') || e.target.closest('.jx2')) { ST.item = null; shopGiftOpen = false; full(); } return; }
  if (k === 'tab') { ST.tab = el.dataset.k; ST.q = ''; ST.dd = null; ST.item = null; if (ST.tab === 'browse') resetFilters(); full(); return; }
  if (k === 'dd') { ST.dd = ST.dd === el.dataset.k ? null : el.dataset.k; full(); return; }
  if (k === 'game') { ST.tab='games'; ST.game=el.dataset.game||''; ST.gameFilter='all'; ST.dd=null; ST.q=''; full(); top(); return; }
  if (k === 'gameback') { ST.game=''; ST.gameFilter='all'; full(); top(); return; }
  if (k === 'gamefilter') { ST.gameFilter=el.dataset.filter||'all'; paint(); return; }
  if (k === 'gameatlasretry') { marvelAtlasError=false; marvelAtlasPromise=null; loadMarvelAtlas(); return; }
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
  if (k === 'buy') { e.preventDefault(); startShopPurchase(el); return; }
  if (k === 'giftform') { e.preventDefault(); shopGiftOpen = true; full(); return; }
  if (k === 'sendgift') { e.preventDefault(); startShopGift(el); return; }
  if (k === 'subscribe') { e.preventDefault(); startSubscription(el); return; }
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.jt[data-lj="item"]')) { e.preventDefault(); ST.item = e.target.dataset.id; full(); }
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
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'lj-q') { ST.q = e.target.value; paint(); }
});

window.SQ_SHOP = { shopHTML, questsHTML, plusHTML, catalog: ALL, art, byId, TLABEL, money, priceHTML };
})();
