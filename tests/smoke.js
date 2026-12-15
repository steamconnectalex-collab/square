// Teste de fumaça do site real com a rede do Supabase simulada.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'site');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };
const rewrites = new Map(require('../site/vercel.json').rewrites.map(({ source, destination }) => [decodeURIComponent(source), destination]));
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(req.url.split('?')[0]);
  const destination = rewrites.get(pathname) || pathname;
  const p = destination === '/' ? '/index.html' : path.extname(destination) ? destination : destination + '.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' });
  if (p === '/config.js') {
    // Exercita a configuração de produção com os serviços interceptados pelo teste.
    const config = fs.readFileSync(f, 'utf8');
    res.end(config.replace('window.location.hostname.toLowerCase()', JSON.stringify('shiqi.com.br')));
    return;
  }
  res.end(fs.readFileSync(f));
});

const results = [];
const ok = (name, cond, extra = '') => { results.push([cond ? 'OK  ' : 'FAIL', name, extra]); };
const shellCss = fs.readFileSync(path.join(ROOT, 'shell.css'), 'utf8');
const audioPopRule = shellCss.match(/\.x \.pop\.dpop\s*\{([^}]*)\}/);
const audioFlyRule = shellCss.match(/\.x \.pop\.dpop \.pi-w>\.fly\s*\{([^}]*)\}/);
ok('menu de áudio conserva seu posicionamento original acima da barra inferior', /\.pop\.dpop\{[^}]*bottom:calc\(100% \+ 8px\)/.test(shellCss));
ok('coluna lateral fica acima da área de chat sem reposicionar o menu', /\.x-left\{position:relative;z-index:40;/.test(shellCss) && /\.x-main\{position:relative;z-index:0;/.test(shellCss));
ok('popovers de áudio não são recortados pelo overflow geral', !!audioPopRule && /overflow:visible/.test(audioPopRule[1]) && /max-height:none/.test(audioPopRule[1]));
ok('submenu de dispositivos mantém abertura horizontal à direita', !!audioFlyRule && /position:absolute/.test(audioFlyRule[1]) && /left:calc\(100% \+ 8px\)/.test(audioFlyRule[1]) && /right:auto/.test(audioFlyRule[1]) && !/position:static/.test(audioFlyRule[1]));

(async () => {
  await new Promise((r) => server.listen(3100, r));
  // ---- Loja de Jogos / Marvel Rivals: verifica arte e composição baseada na referência ----
  const shopSource = fs.readFileSync(path.join(ROOT, 'loja.js'), 'utf8');
  const shopCss = fs.readFileSync(path.join(ROOT, 'loja.css'), 'utf8');
  const atlasPath = path.join(ROOT, 'assets', 'shop', 'marvel-rivals-atlas.b64.txt');
  const atlasText = fs.readFileSync(atlasPath, 'utf8').trim();
  const atlasBytes = Buffer.from(atlasText, 'base64');
  const gameStart = shopSource.indexOf('const GAME_ITEMS = [');
  const gameEnd = shopSource.indexOf('function bodyHTML()', gameStart);
  const gameBlock = gameStart >= 0 && gameEnd > gameStart ? shopSource.slice(gameStart, gameEnd) : '';
  ok('Marvel Rivals catálogo mantém 34 recortes da referência', (gameBlock.match(/id:'[^']+'/g) || []).length === 34);
  ok('Marvel Rivals usa atlas AVIF válido, com banner e grade de artes', atlasBytes.length === 35993 && atlasBytes.subarray(4, 12).toString() === 'ftypavif');
  ok('Marvel Rivals apresenta banner panorâmico e grade de quatro colunas', gameBlock.includes('mrv-hero') && shopCss.includes('grid-template-columns:repeat(4,minmax(0,1fr))') && shopCss.includes('aspect-ratio:648/318'));
  ok('Marvel Rivals não usa os cards abstratos da primeira implementação', !gameBlock.includes('jg-mark') && !gameBlock.includes('Em breve') && !gameBlock.includes('tone-'));
  const atlasResponse = await fetch('http://127.0.0.1:3100/assets/shop/marvel-rivals-atlas.b64.txt');
  const servedAtlas = (await atlasResponse.text()).trim();
  ok('Servidor do site entrega o atlas de imagens da loja', atlasResponse.ok && servedAtlas === atlasText);
  const channel = process.env.SHIQI_BROWSER || undefined;
  const deviceScaleFactor = Number(process.env.SHIQI_SCALE || 1);
  const browser = await chromium.launch({ channel, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor, permissions: ['microphone'] });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const nativePrompt = window.prompt.bind(window);
    window.prompt = (message, fallback) => String(message).includes('Classifique esta imagem') ? '0' : nativePrompt(message, fallback);
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });

  const calls = [];
  const session = { access_token: 'tok-abc', refresh_token: 'ref-abc', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer' };
  let qrPolls = 0;
  const serverPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const storageCalls = [];
  // ---- banco simulado (servidores, canais, membros, mensagens, perfis) ----
  const world = { externalProfiles: [{ user_id: 'u1', provider: 'steam', display_name: 'TesterSteam', profile_url: 'https://steamcommunity.com/profiles/76561198000000001', avatar_url: null }, { user_id: 'u2', provider: 'steam', display_name: 'MarinaSteam', profile_url: 'https://steamcommunity.com/profiles/76561198000000000', avatar_url: null }], events: [], categories: [], interest: [], rx: [], rxCalls: [], settings: {}, saved: [], usernameCalls: [], servers: [], channels: [], members: [], messages: [], nextMsg: 1, nextId: 1, friendships: [], dms: [], blocks: [], voice: [], bans: [], favs: [], pins: [], plan: 'free', publicCalls: [], serverSettingsCalls: [], serverDeletes: [], externalOauthCompleteCalls: [], failProfileSave: false, reorderCalls: [], serverRoles: [], serverMemberRoles: [], overrides: [], auditCalls: [], auditLogs: [], pls: [], ptracks: [], nextPl: 1, nextPt: 1, moves: [],
    giftInbox: [{ id: 'gift-1', item_id: 'neo-d0', item_type: 'decor', item_title: 'Sakura Néon', approved_at: '2026-12-08T12:00:00.000Z', sender_username: 'marina', sender_display_name: 'Marina Rocha' }],
    profiles: [
      { id: 'u1', username: 'tester', display_name: 'Tester Um', bio: '', status_text: '', accent: '#9D8CCF', last_seen: null, created_at: '2026-11-16T10:00:00Z' },
      { id: 'u3', username: 'pedro', display_name: 'Pedro Alves', bio: '', status_text: '', accent: '#6FB3A0', last_seen: null, created_at: '2026-11-12T10:00:00Z' },
      { id: 'u2', username: 'marina', display_name: 'Marina Rocha', bio: 'Gosto de jogos de plataforma.\\nMeu site: https://example.com/perfil.', status_text: 'Jogando', accent: '#E58FB0', last_seen: new Date().toISOString(), created_at: '2026-11-10T10:00:00Z' }
    ] };
  const rest = (req, url, body, send) => {
    const path = url.pathname.replace('/rest/v1/', ''), q = url.searchParams, m = req.method();
    if (path === 'server_categories') return send(200, world.categories.filter((x) => !q.get('server_id') || x.server_id === q.get('server_id').replace('eq.', '')));
    if (path === 'server_roles') return send(200, world.serverRoles.filter((x) => !q.get('server_id') || x.server_id === q.get('server_id').replace('eq.', '')));
    if (path === 'server_member_roles') return send(200, world.serverMemberRoles.filter((x) => !q.get('server_id') || x.server_id === q.get('server_id').replace('eq.', '')));
    if (path === 'server_permission_overrides') return send(200, world.overrides.filter((x) => !q.get('server_id') || x.server_id === q.get('server_id').replace('eq.', '')));
    if (path.startsWith('rpc/')) {
      const fn = path.slice(4);
      if(fn==='reserve_chat_upload') return send(200,'u1/draft-'+require('node:crypto').randomUUID()+'.'+body.p_extension);
      if(fn==='server_app_directory'){
        world.apps ||= {};
        if(body.p_action==='install') world.apps[body.p_key]={id:'app1',channel:body.p_channel,enabled:true,command:'!grupo',reply:body.p_reply,name:'Encontro de jogadores'};
        if(body.p_action==='remove') delete world.apps[body.p_key];
        return send(200,world.apps);
      }
      if(fn==="command_bots_admin"){const op=body.p_action;if(op==="create")world.bot={...body.p_data,id:"b1",enabled:false};if(op==="enable"||op==="pause")world.bot.enabled=op==="enable";if(op==="delete")world.bot=null;return send(200,world.bot?[world.bot]:[]);}
      if(fn==='channel_chat_hooks') return send(200,[{id:'web',name:'Agenda',icon:'📅',events:[{body:'<b>Evento</b>',at:'2026-01-01T00:00:00Z'}]}]);
      if(fn==='channel_hook_events') return send(200,[{name:'Agenda',icon:'📅',body:'<b>Evento</b>',at:new Date().toISOString()}]);
      if(fn==='configure_server_hook'){
        Object.assign(world.hook,{avatar:body.p_avatar,chat:body.p_chat,name:body.p_name,icon:body.p_icon,channel_id:body.p_channel});
        return send(204,null);
      }
      if(fn==='server_hooks_admin'){
        const op=body.p_action;
        if(op==='list') return send(200,world.hook?[world.hook]:[]);
        if(op==='create') world.hook={name:body.p_name,id:'h1',enabled:true,events:[{body:'<img> teste',at:new Date().toISOString()}]};
        if(op==='pause'||op==='resume') world.hook.enabled=op==='resume';
        if(op==='delete') world.hook=null;
        return send(200,{secret:['rotate','create'].includes(op)?'synthetic-'+op:null});
      }
      if(fn==='list_server_emotes') return send(200,world.emotes||[]);
      if(fn==='manage_server_emote'){world.emotes=world.emotes||[];if(body.p_action==='add') world.emotes.push({...body.p_data,id:body.p_data.kind});else world.emotes=world.emotes.filter(e=>e.id!==body.p_data.id);return send(204,null);}
      if (fn === 'list_server_audit_log') {
        world.auditCalls.push(body);
        if (!world.auditLogs.length) {
          world.auditLogs = Array.from({ length: 55 }, (_, i) => ({
            id: 'audit-' + String(i + 1).padStart(3, '0'),
            server_id: body.p_server,
            actor_id: 'u1',
            actor_display_name: 'Tester Um',
            actor_username: 'tester',
            action: i % 5 === 0 ? 'role.updated' : i % 5 === 1 ? 'member.banned' : 'channel.created',
            target_id: 'u2',
            target_label: i % 5 === 0 ? 'Moderador' : i % 5 === 1 ? 'Membro' : 'Canal Geral ' + (i + 1),
            target_display_name: i % 5 === 1 ? 'Marina Rocha' : null,
            details: i===0 ? {changes:{name:['Apoio','Moderador'],description:['omitido','omitido']}} : {},
            created_at: new Date(Date.now() - i * 60000).toISOString()
          }));
        }
        let rows = world.auditLogs.slice().sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
        if (body.p_action) rows = rows.filter((x) => x.action.split('.')[0] === body.p_action);
        if (body.p_query) {
          const q = String(body.p_query).toLowerCase();
          rows = rows.filter((x) => [x.action,x.target_label,x.actor_display_name,x.actor_username,x.target_display_name].some((v) => String(v || '').toLowerCase().includes(q)));
        }
        if (body.p_before && body.p_before_id) rows = rows.filter((x) => x.created_at < body.p_before || (x.created_at === body.p_before && x.id < body.p_before_id));
        return send(200, rows.slice(0, Number(body.p_limit || 50)));
      }
      if (fn === 'profiles_full') return send(200, world.profiles.filter((x) => (body.p_ids || []).includes(x.id)).map((x) => ({ id: x.id, bio: x.bio || '', status_text: x.status_text || '', accent: x.accent || '#9D8CCF', created_at: x.created_at || null, profile_updated_at: null })));
      if (fn === 'external_profiles') return send(200, (world.externalProfiles || []).filter((x) => (body.p_ids || []).includes(x.user_id)));
      if (fn === 'create_server') {
        const id = 'srv' + world.nextId++;
        world.servers.push({ id, name: body.p_name, description: '', owner_id: 'u1', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), is_public: false });
        world.serverRoles.push({ id: id + '-everyone', server_id: id, name: '@everyone', color: '#99AAB5', position: 0, permissions: [], is_default: true });
        world.members.push({ server_id: id, user_id: 'u1', joined_at:'2026-01-01T12:00:00Z', role: 'owner' }, { server_id: id, user_id: 'u2', joined_at:'2026-02-01T12:00:00Z', role: 'member' });
        world.channels.push({ id: id + 'c1', server_id: id, name: 'Geral', kind: 'text', position: 0 }, { id: id + 'c2', server_id: id, name: 'Sala principal', kind: 'voice', position: 1 });
        return send(200, id);
      }
      if (fn === 'set_server_public') { world.publicCalls.push(body); const sv = world.servers.find((x) => x.id === body.p_server); if (sv) sv.is_public = body.p_public; return send(204, null); }
      if (fn === 'set_initial_server_icon') {
        world.servers.find(s=>s.id===body.p_server).icon_path=body.p_path;
        return send(204,null);
      }
      if (fn === 'update_server_profile') {
        if (world.failProfileSave) return send(400, { message: 'profile_update_failed' });
        const sv = world.servers.find((x) => x.id === body.p_server);
        if (!sv) return send(404, { message: 'server_not_found' });
        Object.assign(sv, {
          name: body.p_name, description: body.p_description, is_public: body.p_is_public,
          icon_path: body.p_icon_path, banner_path: body.p_banner_path,
          accent_color: body.p_accent_color, gradient_start: body.p_gradient_start,
          gradient_end: body.p_gradient_end, tags: body.p_tags, games: body.p_games,
          updated_at: new Date().toISOString()
        });
        world.serverSettingsCalls.push(body);
        return send(204, null);
      }
      if(fn==='revoke_server_invites_batch'){world.batchInvites=body;return send(204,null);}
      if(fn==='list_server_invites') return send(200,world.revoked?[]:[{code:'Ab23Cd456',created_by:'u1',uses:1,max_uses:2,state:'active',recent:['2026-12-10T12:00:00Z']},...(world.batchInvites?[]:['ZZ1234567','XX1234567'].map(code=>({code,uses:0,state:'expired'})))]);
      if (fn === 'revoke_server_invite') { world.revoked = body; return send(204,null); }
      if (fn === 'transfer_server_ownership') { world.transfer = body; return send(403,{message:'owner_required'}); }
      if (fn === 'delete_server') {
        if (world.blockDeletion) { world.deleteRequest = body; return send(403, { message: 'forbidden' }); }
        const sv = world.servers.find((x) => x.id === body.p_server); if (!sv || sv.name !== body.p_confirm_name) return send(400, { message: 'server_name_confirmation_mismatch' }); world.serverDeletes.push(body); world.servers = world.servers.filter((x) => x.id !== body.p_server); return send(204, null); }
      if (fn === 'pin_server') {
        if (!body.p_pin) { world.pins = world.pins.filter((x) => x !== body.p_server); return send(204, null); }
        if (world.pins.length >= 4 && !world.pins.includes(body.p_server)) return send(400, { message: 'too_many_pins' });
        if (!world.pins.includes(body.p_server)) world.pins.push(body.p_server);
        return send(204, null);
      }
      if (fn === 'set_my_presence') { world.presence = body.p_status; return send(204, null); }
      if (fn === 'get_my_shop_inventory') return send(200, []);
      if (fn === 'my_plan') return send(200, world.plan);
      if (fn === 'get_my_settings') return send(200, world.settings);
      if (fn === 'save_my_settings') { world.settings = body.p; world.saved.push(body.p); return send(204, null); }
      if (fn === 'my_age_group') return send(200, 'unknown');
      if (fn === 'change_username') { world.usernameCalls.push(body.p_username); return send(200, body.p_username); }
      if (fn === 'featured_servers') return send(200, [{ id: 'ft1', name: 'Destaque Um', level: 3, members: 12, joined: false }, { id: 'ft2', name: 'Destaque Dois', level: 4, members: 1, joined: false }]);
      if (fn === 'list_public_servers') return send(200, [{ id: 'pub1', name: 'Servidor Aberto', members: 7, joined: world.servers.some((x) => x.id === 'pub1') }]);
      if (fn === 'join_public_server') {
        if (!world.servers.some((x) => x.id === 'pub1')) {
          world.servers.push({ id: 'pub1', name: 'Servidor Aberto', owner_id: 'u2', created_at: new Date().toISOString(), is_public: true });
          world.serverRoles.push({ id: 'pub1-everyone', server_id: 'pub1', name: '@everyone', color: '#99AAB5', position: 0, permissions: [], is_default: true });
          world.members.push({ server_id: 'pub1', user_id: 'u1', role: 'member' }, { server_id: 'pub1', user_id: 'u2', role: 'owner' });
          world.guides ||= {};
          world.guides.pub1={rules:'pub1c1',news:'pub1c1',start:'pub1c1',welcome:'Olá <img>!'};
          world.channels.push({ id: 'pub1c1', server_id: 'pub1', name: 'Geral', kind: 'text', position: 0 });
        }
        return send(200, 'pub1');
      }
      if (fn === 'create_channel') {
        const id = 'ch' + world.nextId++;
        world.channels.push({ id, server_id: body.p_server, name: body.p_name, kind: body.p_kind, category_id: body.p_category || null, position: world.channels.length });
        return send(200, id);
      }
      if (fn === 'create_server_role_full') {
        const id = 'role' + world.nextId++;
        const position = Math.max(0, ...world.serverRoles.filter((r) => r.server_id === body.p_server).map((r) => r.position)) + 100;
        world.serverRoles.push({
          id, server_id: body.p_server, name: body.p_name, color: body.p_color, position,
          permissions: body.p_permissions || [], is_default: false, style: body.p_style,
          icon: body.p_icon, gradient_start: body.p_gradient_start, gradient_end: body.p_gradient_end
        });
        return send(200, id);
      }
      if (fn === 'update_server_role_full') {
        const role = world.serverRoles.find((r) => r.id === body.p_role && r.server_id === body.p_server);
        if (!role) return send(404, { message: 'role_not_found' });
        Object.assign(role, {
          name: body.p_name, color: body.p_color, position: body.p_position,
          permissions: body.p_permissions || [], style: body.p_style, icon: body.p_icon,
          gradient_start: body.p_gradient_start, gradient_end: body.p_gradient_end
        });
        return send(204, null);
      }
      if (fn === 'reorder_server_roles') {
        world.reorderCalls.push(body);
        const roles = world.serverRoles.filter((r) => r.server_id === body.p_server && body.p_role_ids.includes(r.id));
        const slots = roles.map((r) => r.position).sort((a, b) => b - a);
        body.p_role_ids.forEach((id, i) => { const role = world.serverRoles.find((r) => r.id === id && r.server_id === body.p_server); if (role) role.position = slots[i]; });
        return send(204, null);
      }
      if (fn === 'delete_server_role') { world.serverRoles = world.serverRoles.filter((r) => r.id !== body.p_role); world.serverMemberRoles = world.serverMemberRoles.filter((r) => r.role_id !== body.p_role); return send(204, null); }
      if(fn==='set_member_nickname'){
        world.members.find(p=>p.server_id===body.p_server && p.user_id===body.p_user).nickname=body.p_name;
        return send(204,null);
      }
      if(fn==='assign_server_role_batch'){
        for(const user_id of body.p_users){
          world.serverMemberRoles=world.serverMemberRoles.filter(r=>r.user_id!==user_id||r.role_id!==body.p_role||r.server_id!==body.p_server);
          if(body.p_assign) world.serverMemberRoles.push({server_id:body.p_server,user_id,role_id:body.p_role});
        }
        return send(204,null);
      }
      if (fn === 'assign_server_role') { const key = world.serverMemberRoles.findIndex((r) => r.server_id === body.p_server && r.user_id === body.p_user && r.role_id === body.p_role); if (body.p_assign && key < 0) world.serverMemberRoles.push({ server_id: body.p_server, user_id: body.p_user, role_id: body.p_role }); if (!body.p_assign && key >= 0) world.serverMemberRoles.splice(key, 1); return send(204, null); }
      if(fn==='automod_settings'){
        world.am ||= [];
        if(body.p_delete) world.am=[];
        else if(body.p_rule) world.am=[{...body.p_rule,id:'rule1',revision:(body.p_rule.revision||0)+1}];
        return send(200,world.am);
      }
      if (fn === 'server_guard_settings') {
        world.guard ||= {repeats:true,mentions:true,links:true,surge:true};
        if(body.p_changes) Object.assign(world.guard,body.p_changes);
        return send(200,world.guard);
      }
      if(fn==='automod_history'){
        const row={id:41,name:'Marina Rocha',username:'marina',channel:'geral',happened:new Date().toISOString(),edited:true,evidence:'<b>conteúdo bloqueado</b>',matches:[{kind:'term',name:'Divulgação'}],attempts:3,outcome:'warn'};
        return send(200,body.p_search==='ausente'||body.p_kind==='link'?[]:body.p_before?[row]:Array.from({length:21},(_,i)=>({...row,id:62-i})));
      }
      if(fn==='moderation_stats'){
        const days=Array.from({length:body.p_days},(_,i)=>({day:new Date(Date.UTC(2026,11,13-body.p_days+i+1)).toISOString().slice(0,10),reports:i%4,appeals:0,reviews:i%2,warnings:i%3,mutes:0,bans:0}));
        return send(200,{days,staff:[{name:'Equipe de teste',reviews:days.reduce((n,d)=>n+d.reviews,0),measures:days.reduce((n,d)=>n+d.warnings,0)}]});
      }
      if(fn==='moderation_inbox'){
        if(body.p_read?.includes('note1')) world.notice.unread=false;
        return send(200,world.notice?[world.notice]:[]);
      }
      if(fn==='list_appeals'){
        const item=world.appeal||{key:'ban-test',kind:'ban',server_id:'srv1',server:'Equipe',issued:new Date().toISOString()};
        const staff={id:'r1',kind:'warn',name:'Marina',issued:item.issued,request:'Revisão de teste',...world.review};
        return send(200,body.p_server?(body.p_closed===!!world.review?[staff]:[]):(body.p_closed===!!world.appeal?[item]:[]));
      }
      if(fn==='submit_appeal'){
        world.appeal={kind:body.p_kind,request:body.p_request,issued:new Date().toISOString(),server:'Equipe'};
        return send(204,null);
      }
      if(fn==='decide_appeal'){
        world.review={accepted:body.p_accept,response:body.p_response,reviewed:new Date().toISOString()};
        return send(204,null);
      }
      if(fn==='report_server_message'){
        const msg=world.messages.find(x=>String(x.id)===String(body.p_message));
        world.report={id:1,author_id:msg.author_id,channel:'Geral',sent_at:msg.created_at,created_at:msg.created_at,evidence:msg.content,reason:body.p_reason};
        return send(204,null);
      }
      if(fn==='server_report_queue' && world.manyReports) return send(200,Array.from({length:body.p_before==null?30:1},(_,i)=>({...world.report,id:body.p_before==null?31-i:1})));
      if(fn==='server_report_queue') return send(200,world.report && !!world.report.decision===body.p_closed?[world.report]:[]);
      if(fn==='review_server_report'){
        Object.assign(world.report,{decision:body.p_decision,note:body.p_note,reviewer:'u1',reviewed_at:new Date().toISOString()});
        return send(204,null);
      }
      if (fn === 'server_moderation_center') return send(200,world.cases?.length?[{
        id:'u2',warnings:world.cases.filter(item=>item.action==='warn').length,
        until:world.until,action:world.cases[0].action,created_at:world.cases[0].created_at
      }]:[]);
      if (fn === 'member_moderation_history') return send(200,{items:world.cases||[],until:world.until});
      if(fn==='warning_settings'){
        if(body.p_rules) world.rules=body.p_rules;
        return send(200,world.rules||{days:30,mute_at:0,minutes:15,ban_at:0});
      }
      if(fn==='progressive_warning'){
        const plan={effect:'warn',count:1,days:30};
        if(!body.p_expected) return send(200,plan);
        body.p_action='warn';
      }
      if (fn === 'moderate_server_member'||fn==='progressive_warning') {
        if(world.rejectMeasure){world.rejectMeasure=false;return send(400,{message:'invalid_moderation'});}
        world.cases ||= [];
        world.cases.unshift({action:body.p_action,reason:body.p_reason,created_at:new Date().toISOString()});
        if(body.p_action==='mute') world.until=new Date(Date.now()+body.p_minutes*60000).toISOString();
        if(body.p_action==='unmute') world.until=null;
        return send(204,null);
      }
      if(fn==='duplicate_category_channels'){
        world.copyRequest=body;
        world.categories.push({id:'copy-group',server_id:body.p_server,name:body.p_name,position:10});
        world.channels.push(...world.channels.filter(c=>body.p_expected.includes(c.id)).map(c=>({...c,id:'new-'+c.id,category_id:'copy-group'})));
        return send(200,'copy-group');
      }
      if (fn === 'manage_channel_settings') {
        const {p_scope,p_id,p_action,p_data} = body;
        const rows=p_scope==='category'?world.categories:world.channels;
        const row=rows.find(x=>x.id===p_id);
        if (!row || row.server_id!==body.p_server) return send(400,{message:'invalid_permission_scope'});
        world.channelEdit=body;
        if(p_action==='save') Object.assign(row,{name:p_data.name,description:p_data.description,icon:p_data.icon,
          category_id:p_data.category||null,slow_seconds:p_data.slow,voice_limit:p_data.capacity});
        if(p_action==='duplicate') rows.push({...row,id:'ch-copy-test',name:p_data.name});
        if(p_action==='delete') rows.splice(rows.indexOf(row),1);
        if(p_action==='move') {
          const index=rows.findIndex(x=>x.id===p_data.target);
          rows.splice(rows.indexOf(row),1); rows.splice(index,0,row);
        }
        return send(200,p_id);
      }
      if (fn === 'set_channel_permission_override') {
        world.overrides = world.overrides.filter((x) => !(
          x.server_id === body.p_server && x.scope_type === body.p_scope_type &&
          x.scope_id === body.p_scope_id && x.target_type === body.p_target_type &&
          (x.target_id || null) === (body.p_target_id || null)
        ));
        if ((body.p_allow || []).length || (body.p_deny || []).length) {
          world.overrides.push({
            server_id: body.p_server,
            scope_type: body.p_scope_type,
            scope_id: body.p_scope_id,
            target_type: body.p_target_type,
            target_id: body.p_target_id || null,
            allow_permissions: body.p_allow || [],
            deny_permissions: body.p_deny || []
          });
        }
        return send(204, null);
      }
      if (fn === 'create_server_category') {
        const id = 'cat' + world.nextId++;
        world.categories.push({ id, server_id: body.p_server, name: body.p_name, position: world.categories.length });
        if(body.p_name==='Privado') world.channels.push(
          {id:'copy-t',name:'Avisos',kind:'text',server_id:body.p_server,category_id:id,position:20},
          {id:'copy-v',name:'Reunião',kind:'voice',server_id:body.p_server,category_id:id,position:21});
        return send(200, id);
      }
      if (fn === 'update_server_name') {
        const server = world.servers.find((x) => x.id === body.p_server);
        if (server) server.name = body.p_name;
        return send(204, null);
      }
      if (fn === 'send_friend_request') {
        const u = world.profiles.find((x) => x.username === String(body.p_username).toLowerCase());
        if (!u) return send(400, { message: 'user_not_found' });
        world.friendships.push({ user_a: 'u1' < u.id ? 'u1' : u.id, user_b: 'u1' < u.id ? u.id : 'u1', requester: 'u1', status: 'pending', note: body.p_note || '' });
        return send(200, 'pending');
      }
      if (fn === 'respond_friend_request') {
        const f = world.friendships.find((x) => x.requester === body.p_other && x.status === 'pending');
        if (!f) return send(400, { message: 'no_request' });
        if (body.p_accept) f.status = 'accepted'; else world.friendships.splice(world.friendships.indexOf(f), 1);
        return send(204, null);
      }
      if (fn === 'remove_friend') { world.friendships = world.friendships.filter((x) => x.user_a !== body.p_other && x.user_b !== body.p_other); return send(204, null); }
      if (fn === 'block_user') { world.blocks.push({ blocked: body.p_other }); world.friendships = world.friendships.filter((x) => x.user_a !== body.p_other && x.user_b !== body.p_other); return send(204, null); }
      if (fn === 'unblock_user') { world.blocks = world.blocks.filter((b) => b.blocked !== body.p_other); return send(204, null); }
      if (fn === 'kick_member' || fn === 'ban_member') { world.members = world.members.filter((x) => !(x.server_id === body.p_server && x.user_id === body.p_user)); if (fn === 'ban_member') world.bans.push({ user_id: body.p_user, username: 'marina', display_name: 'Marina Rocha' }); return send(204, null); }
      if (fn === 'list_bans') return send(200, world.bans);
      if (fn === 'unban_member') { world.bans = world.bans.filter((b) => b.user_id !== body.p_user); return send(204, null); }
      if (fn === 'can_speak_in_channel') return send(200, true);
      if (fn === 'voice_set_state_session') {
        const member = world.voice.find(r => r.user_id === 'u1' && r.session_id === body.p_session);
        if (!body.p_session || !member) return send(409, { message: 'voice_session_replaced' });
        world.vstate = body;
        (world.vcalls ||= []).push(body);
        Object.assign(member, {
          muted: !!body.p_muted || !!body.p_deafened, deafened: !!body.p_deafened,
          video: !!body.p_video, screen: !!body.p_screen
        });
        return send(204, null);
      }
      if (fn === 'voice_join_session') { world.voice = [{ channel_id: body.p_channel, user_id: 'u1', session_id: body.p_session, seen_at: new Date().toISOString() }]; return send(204, null); }
      if (fn === 'voice_ping_session') { const row = world.voice.find((r) => r.user_id === 'u1' && r.session_id === body.p_session); if (!row) return send(409, { message: 'voice_session_replaced' }); row.seen_at = new Date().toISOString(); return send(204, null); }
      if (fn === 'voice_leave_session') { world.voice = world.voice.filter((r) => r.session_id !== body.p_session); return send(204, null); }
      if (fn === 'voice_join') { world.voice = [{ channel_id: body.p_channel, user_id: 'u1', seen_at: new Date().toISOString() }]; return send(204, null); }
      if (fn === 'voice_ping') return send(204, null);
      if (fn === 'voice_set_state') { world.vstate = body; world.voice.forEach((r) => { if (r.user_id === 'u1') Object.assign(r, { muted: !!body.p_muted || !!body.p_deafened, deafened: !!body.p_deafened, video: !!body.p_video, screen: !!body.p_screen }); }); return send(204, null); }
      if (fn === 'voice_leave') { world.voice = []; return send(204, null); }
      if(fn==='event_rooms') return send(200,world.eventRooms||{});
      if(fn==='save_room_event'){
        world.eventRooms={};
        if(body.p_channel) world.eventRooms[body.p_event||'ev1']=body.p_channel;
        if(!body.p_event) {
          world.events.push({revision:0,id:'ev1',title:body.p_title,description:body.p_description,place:'Canal de voz',starts_at:body.p_starts});
          return send(200,'ev1');
        }
      }
      if (fn === 'update_event' || fn==='save_room_event') {
        const event = world.events.find(e => e.id === body.p_event && e.revision === body.p_revision);
        if (!event) return send(400, {message:'event_changed'});
        Object.assign(event, {title:body.p_title, place:body.p_place, description:body.p_description, starts_at:body.p_starts, revision:event.revision+1});
        return send(204,null);
      }
      if (fn === 'delete_event') { world.events = world.events.filter(e => e.id !== body.p_event); return send(204, null); }
      if (fn === 'create_event') { world.events.push({ revision: 0, id: 'ev' + (world.events.length + 1), title: body.p_title, description: body.p_description, place: body.p_place, starts_at: body.p_starts }); return send(200, 'ev1'); }
      if (fn === 'my_server_verification') return send(200,world.verification || {});
      if (fn === 'set_server_verification') {
        world.verification[body.p_server]={level:body.p_level,pending:false};
        return send(200,world.verification);
      }
      if (fn === 'my_server_rules') return send(200,world.policies || {});
      if (fn === 'accept_server_rules') {
        const p=world.policies[body.p_server];
        if (body.p_version!==p.version) return send(400,{message:'rules_changed'});
        p.pending=false;
        return send(200,p);
      }
      if (fn === 'publish_server_rules') {
        world.policies[body.p_server]=body.p_text?{version:'v1',text:body.p_text,pending:false}:null;
        return send(200,world.policies[body.p_server]);
      }
      if (fn === 'community_guides') return send(200,world.guides || {});
      if (fn === 'save_community_welcome') {
        world.guides ||= {};
        world.guides[body.p_server] = body.p_rules ? {rules:body.p_rules,news:body.p_news,welcome:body.p_welcome,start:body.p_start} : null;
        return send(200,world.guides[body.p_server]);
      }
      if (fn === 'my_event_reminders') return send(200,[]);
      if (fn === 'event_notices') {
        if (body.p_read) world.notices = world.notices.filter(n=>!body.p_read.includes(n.id));
        return send(200, world.notices || []);
      }
      if (fn === 'event_attendees') return send(200,world.attendance || {});
      if (fn === 'set_event_attendance') {
        world.attendance = {[body.p_event]:body.p_going ? ['u1'] : []};
        return send(204,null);
      }
      if (fn === 'toggle_event_interest') { const i = world.interest.findIndex((x) => x.event_id === body.p_event); if (i >= 0) { world.interest.splice(i, 1); return send(200, false); } world.interest.push({ event_id: body.p_event, user_id: 'u1' }); return send(200, true); }
      if (fn === 'toggle_reaction') { const i = world.rx.findIndex((r) => r.message_id === body.p_message && r.emoji === body.p_emoji && r.user_id === 'u1'); world.rxCalls.push([body.p_message, body.p_emoji]); if (i >= 0) { world.rx.splice(i, 1); return send(200, false); } world.rx.push({ message_id: body.p_message, user_id: 'u1', emoji: body.p_emoji }); return send(200, true); }
      if (fn === 'respond_dm_request') { const d = world.dms.find((x) => x.id === body.p_channel); world.dmResp = [body.p_channel, body.p_accept]; if (d) { if (body.p_accept) d.req = false; else world.dms.splice(world.dms.indexOf(d), 1); } return send(204, null); }
      if (fn === 'open_dm') {
        let d = world.dms.find((x) => x.user === body.p_other);
        if (!d) { d = { id: 'dm' + world.nextId++, user: body.p_other }; world.dms.push(d); }
        return send(200, d.id);
      }
      if (fn === 'playlist_move') { world.moves.push([body.p_track, body.p_dir]); const a = world.ptracks.findIndex((x) => x.id === body.p_track), b = a + body.p_dir; if (a >= 0 && world.ptracks[b]) [world.ptracks[a], world.ptracks[b]] = [world.ptracks[b], world.ptracks[a]]; return send(204, null); }
      if (fn === 'create_invite') return send(200, 'aBc123DeF');
      if (fn === 'join_server_with_invite') return send(200, { server_id: 's1', voice_channel_id: null, temporary_membership: false });
      if (fn === 'join_server') return send(400, { message: 'invalid_invite' });
      return send(404, {});
    }
    if (path === 'music_favorites') {
      if (m === 'POST') { world.favs.unshift({ track_id: body.track_id, track: body.track }); return send(201, null); }
      if (m === 'DELETE') { const id = (q.get('track_id') || '').replace('eq.', ''); world.favs = world.favs.filter((f) => f.track_id !== id); return send(204, null); }
      return send(200, world.favs);
    }
    if (path === 'playlists') {
      if (m === 'POST') { world.pls.unshift({ id: '00000000-0000-4000-8000-00000000000' + world.nextPl++, name: body.name, shared: false, owner_id: 'u1' }); return send(201, null); }
      if (m === 'PATCH') { world.pls.forEach((x) => Object.assign(x, body)); return send(204, null); }
      if (m === 'DELETE') { const id = (q.get('id') || '').replace('eq.', ''); world.pls = world.pls.filter((x) => x.id !== id); return send(204, null); }
      if (q.get('id')) return send(200, world.pls.filter((x) => x.id === q.get('id').replace('eq.', '')));
      return send(200, world.pls.map((x) => ({ id: x.id, name: x.name, shared: x.shared, playlist_tracks: [{ count: world.ptracks.filter((t) => t.playlist_id === x.id).length }] })));
    }
    if (path === 'playlist_tracks') {
      if (m === 'POST') { world.ptracks.push({ id: world.nextPt++, playlist_id: body.playlist_id, track: body.track, position: body.position }); return send(201, null); }
      if (m === 'DELETE') { const id = +(q.get('id') || '').replace('eq.', ''); world.ptracks = world.ptracks.filter((x) => x.id !== id); return send(204, null); }
      const pid = (q.get('playlist_id') || '').replace('eq.', '');
      const rows = world.ptracks.filter((x) => x.playlist_id === pid);
      if ((q.get('select') || '').startsWith('position')) return send(200, rows.length ? [{ position: Math.max(...rows.map((r) => r.position)) }] : []);
      return send(200, rows.map((r) => ({ id: r.id, track: r.track })));
    }
    if (path === 'server_pins') return send(200, world.pins.map((x) => ({ server_id: x })));
    if (path === 'servers') return send(200, world.servers);
    if (path === 'channels') return send(200, q.get('kind') === 'eq.dm' ? world.dms.map((d) => ({ id: d.id })) : world.channels);
    if (path === 'friendships') return send(200, world.friendships);
    if (path === 'blocks') return send(200, world.blocks);
    if (path === 'voice_members') return send(200, world.voice);
    if (path === 'message_reactions') return send(200, world.rx);
    if (path === 'server_events') return send(200, world.events);
    if (path === 'event_interest') return send(200, world.interest);
    if (path === 'dm_members') return send(200, world.dms.flatMap((d) => [{ channel_id: d.id, user_id: 'u1', state: d.req ? 'request' : 'active' }, { channel_id: d.id, user_id: d.user, state: 'active' }]));
    if (path === 'server_members') return send(200, world.members);
    if (path === 'profiles') {
      if (m === 'PATCH') {
        Object.assign(world.profiles[0], body);
        return req.headers().prefer === 'return=representation' ? send(200, [world.profiles[0]]) : send(204, null);
      }
      return send(200, world.profiles);
    }
    if (path === 'messages') {
      if(m==='POST'&&body.content==='bloqueio de teste') return send(201,[]);
      const ch = (q.get('channel_id') || '').replace('eq.', '');
      if (m === 'POST') { if (body.attachment_send_id && world.messages.some(r => r.author_id==='u1' && r.attachment_send_id===body.attachment_send_id)) return send(409,{message:'duplicate attachment send id'}); const row = { id: world.nextMsg++, channel_id: body.channel_id, author_id: 'u1', content: body.content, created_at: new Date().toISOString(), edited_at: null, attachment_path: body.attachment_path || null, attachment_alt: body.attachment_alt || null, attachment_send_id: body.attachment_send_id || null, extra_attachments: body.extra_attachments || [], attachment_sensitivity: body.attachment_sensitivity || 'none', thread_of: body.thread_of || null }; world.messages.push(row); if(body.attachment_send_id && body.content==='Teste de confirmação perdida') return send(503,{message:'network'}); return send(201, [row]); }
      if (m === 'GET') {
        let rows = world.messages.filter((r) => !ch || r.channel_id === ch);
        const sendId = q.get('attachment_send_id'); if (sendId?.startsWith('eq.')) rows = rows.filter(r => r.attachment_send_id === sendId.slice(3));
        const author = q.get('author_id'); if (author?.startsWith('eq.')) rows = rows.filter(r => r.author_id === author.slice(3));
        const tof = q.get('thread_of') || '';
        if (tof === 'is.null') rows = rows.filter((r) => !r.thread_of); else if (/^eq\./.test(tof)) rows = rows.filter((r) => String(r.thread_of) === tof.slice(3)); else if (/^in\.\(/.test(tof)) { const ids = tof.slice(4, -1).split(','); rows = rows.filter((r) => r.thread_of && ids.includes(String(r.thread_of))); }
        const ilk = q.get('content'); if (ilk && /^ilike\./.test(ilk)) { const needle = ilk.slice(6).replace(/\*/g, '').toLowerCase(); rows = rows.filter((r) => (r.content || '').toLowerCase().includes(needle)); }
        const neq = (q.get('author_id') || '').match(/^neq\.(.+)/); if (neq) rows = rows.filter((r) => r.author_id !== neq[1]);
        const gt = (q.get('id') || '').match(/^gt\.(-?\d+)/); if (gt) rows = rows.filter((r) => r.id > +gt[1]);
        const lt = (q.get('id') || '').match(/^lt\.(-?\d+)/); if (lt) rows = rows.filter((r) => r.id < +lt[1]);
        rows = rows.slice().sort((a, b) => (q.get('order') === 'id.desc' ? b.id - a.id : a.id - b.id));
        if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
        return send(200, rows);
      }
    }
    return send(404, {});
  };

  const wav = (() => { const n = 8000, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b; })();
  const itCors = { 'access-control-allow-origin': '*' };
  const itTracks = [101, 102].map((id) => ({ trackId: id, trackName: id === 101 ? 'Magnolia' : 'Sky', artistName: id === 101 ? 'Playboi Carti' : 'Banda Teste', artworkUrl100: 'https://is1-ssl.mzstatic.com/a/' + id + '/100x100bb.jpg', previewUrl: 'https://audio-ssl.itunes.apple.com/x/p' + id + '.wav' }));
  await ctx.route('https://itunes.apple.com/**', (r) => r.fulfill({ status: 200, headers: itCors, contentType: 'application/json', body: JSON.stringify({ results: new URL(r.request().url()).pathname.includes('lookup') ? [itTracks[0]] : itTracks.concat([{ trackId: 103, trackName: 'Sem prévia' }]) }) }));
  await ctx.route('https://audio-ssl.itunes.apple.com/**', (r) => r.fulfill({ status: 200, headers: itCors, contentType: 'audio/wav', body: wav }));
  await ctx.route('https://is1-ssl.mzstatic.com/**', (r) => r.fulfill({ status: 200, headers: itCors, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await ctx.route('https://fonts.gstatic.com/**', (r) => r.abort());
  await ctx.route('https://shiqi-core-production.up.railway.app/v1/attachments/upload', (route) => {
    const request = route.request();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type, x-attachment-path',
      'access-control-allow-methods': 'POST, OPTIONS'
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    storageCalls.push([request.method(), '/attachments/' + request.headers()['x-attachment-path']]);
    return route.fulfill({ status: 200, headers, json: { ok: true } });
  });
  await ctx.route('https://vjkqyqdabypdylhoupha.supabase.co/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    let body = {}; try { body = req.postData() ? JSON.parse(req.postData()) : {}; } catch (e) { body = {}; }
    const p = url.pathname.replace('/functions/v1/auth', '');
    if (world.slow && req.method() === 'GET' && /\/rest\/v1\/(messages|profiles|servers)/.test(url.pathname)) await new Promise((r) => setTimeout(r, world.slow));
    calls.push([req.method(), p, body]);
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, prefer, range, x-upsert', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS' };
    const send = (status, data) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(data) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    switch (p) {
      case '/qr/create': return send(200, { ok: true, id: '56c06bd4-0010-4975-9206-096939283ab0', poll_secret: 'ps', ttl: 120, url: 'https://square-chat.vercel.app/#qr?id=56c06bd4-0010-4975-9206-096939283ab0&s=abc' });
      case '/qr/poll': qrPolls++; return send(200, { ok: true, status: 'pending' });
      case '/login':
        if (body.password === 'errada123') return send(401, { ok: false, error: 'invalid_credentials', message: 'E-mail, nome de usuário ou senha incorretos.' });
        if (body.identifier === 'mfa@exemplo.com') {
          if (!body.code && !body.recovery_code) return send(200, { ok: true, mfa_required: true });
          if (body.code !== '123456') return send(400, { ok: false, error: 'wrong_totp', message: 'Esse código do aplicativo não confere.' });
        }
        if (body.identifier === 'novo@exemplo.com') return send(403, { ok: false, error: 'unverified', message: 'x', email: 'novo@exemplo.com' });
        return send(200, { ok: true, session, user: { id: 'u1', email: 'teste@exemplo.com' }, profile: { username: 'tester', display_name: 'Tester Um' } });
      case '/login/totp':
        if (body.code !== '123456') return send(401, { ok: false, error: 'invalid_totp_login', message: 'Não foi possível entrar com esse código.' });
        return send(200, { ok: true, session, user: { id: 'u1', email: 'teste@exemplo.com' }, profile: { username: 'tester', display_name: 'Tester Um' } });
      case '/signup':
        if (body.username === 'ocupado') return send(409, { ok: false, error: 'username_taken', message: 'Esse nome de usuário já está em uso. Escolha outro.' });
        if (body.accept_terms !== true) return send(400, { ok: false, error: 'terms_required', message: 'x' });
        return send(200, { ok: true, email: body.email.toLowerCase(), sent: true });
      case '/verify':
        if (body.code !== 'ABC234') return send(400, { ok: false, error: 'wrong_code', message: 'Esse código não confere. Confira o e-mail e tente de novo.', attempts_left: 4 });
        return send(200, { ok: true, session, user: { id: 'u1', email: body.email }, profile: { username: 'tester', display_name: 'Tester Um' } });
      case '/forgot': return send(200, { ok: true });
      case '/reset': return send(200, { ok: true, session, user: { id: 'u1', email: body.email }, profile: { username: 'tester', display_name: 'Tester Um' } });
      case '/email/change/request': return send(200, { ok: true, email: body.new_email });
      case '/email/change/confirm': return send(200, { ok: true, email: body.new_email });
      case '/account/deactivate': return send(401, { ok: false, error: 'invalid_credentials', message: 'Senha incorreta.' });
      case '/account/delete': return body.confirm === 'EXCLUIR'
        ? send(200, { ok: true })
        : send(400, { ok: false, error: 'confirm_required', message: 'Digite EXCLUIR para confirmar.' });
      case '/qr/info': return send(200, { ok: true, device: 'Chrome no Windows' });
      case '/qr/approve': return send(200, { ok: true, status: 'approved' });
      case '/functions/v1/mercadopago':
        if (body.action === 'shop_gift_inbox') return send(200, { gifts: world.giftInbox });
        return send(200, { items: [] });
      case '/functions/v1/external-oauth':
        if (body.action === 'complete') { world.externalOauthCompleteCalls.push(body); return send(200, { connected: true, provider: 'steam', display_name: 'TesterSteam' }); }
        if (body.action === 'list') return send(200, { connections: [{ provider: 'steam', display_name: 'TesterSteam' }] });
        return send(400, { error: 'invalid_action' });
      case '/functions/v1/chat-upload-cleanup': return send(200,{removed:0});
      case '/functions/v1/gif-search':
        return send(200, { gifs: [{ id: 'gif-1', title: 'Raposa dançando', url: 'https://media.giphy.com/media/test/giphy.gif', still_url: 'https://media.giphy.com/media/test/200_s.gif' }] });
      default:
        if (url.pathname.startsWith('/storage/v1/object/public/server-assets/')) return route.fulfill({status:200,headers:cors,contentType:'image/png',body:serverPng});
        if (world.holdBanner && req.method()==='POST' && url.pathname.endsWith('-banner.png')) {
          world.bannerRequested=url.pathname;
          await world.holdBanner;
        }
        if (world.rejectImage && url.pathname.startsWith('/storage/v1/object/server-assets/')) {
          world.rejectImage=false;
          return send(400,{statusCode:'403',message:'row-level security'});
        }
        if (url.pathname.startsWith('/storage/v1/object/sign/attachments/')) {
          if (req.method() === 'POST') return send(200, { signedURL: url.pathname.replace('/storage/v1', '') + '?token=mock' });
          if (req.resourceType()==='fetch') return route.fulfill({status:200,headers:cors,contentType:'image/png',body:serverPng});
          return route.fulfill({
            status: 200, headers: cors, contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#5845bb"/></svg>'
          });
        }
        if (/^\/storage\/v1\/object\/(avatars|attachments|server-assets)\//.test(url.pathname)) { storageCalls.push([req.method(), url.pathname]); return send(200, { Key: 'ok' }); }
        if (url.pathname.startsWith('/rest/v1/')) return rest(req, url, body, send);
        if (url.pathname.startsWith('/auth/v1/logout')) return send(204, {});
        if (url.pathname === '/auth/v1/user' && req.method() === 'GET') return send(200, { id: 'u1', factors: [] });
        return send(404, {});
    }
  });

  // WebSocket do tempo real simulado
  let wsConn = null; const wsIn = [];
  await ctx.routeWebSocket(/realtime\/v1\/websocket/, (ws) => {
    wsConn = ws;
    ws.onMessage((m) => { const j = JSON.parse(m); wsIn.push(j); if (j.event === 'phx_join') ws.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); });
  });
  const base = 'http://localhost:3100/';
  // 0. home
  await page.goto(base);
  await page.waitForSelector('.home h1');
  ok('home abre na raiz', /Converse, jogue/.test(await page.textContent('.home h1')));
  ok('home: marca Shiqi', (await page.textContent('.home header a')).includes('Shiqi'));
  await page.screenshot({ path: OUT + '/0-home.png', fullPage: true });
  const download = await page.request.get(base + 'download');
  ok('rota de download serve a página de instaladores', download.ok() && /Baixar o Shiqi/.test(await download.text()));
  await page.click('.home nav a[href="/ajuda"]');
  await page.waitForSelector('h1:has-text("Central de ajuda")');
  ok('home abre a Central de ajuda', await page.locator('a[href="/#forgot"]').count() === 1);
  await page.goBack();
  await page.waitForSelector('.home h1');
  await page.click('.home header a[href="#login"]');
  await page.waitForSelector('[data-form="login"]');
  ok('home: Entrar leva ao login', true);
  await page.click('.pill');
  await page.waitForSelector('.home h1');
  ok('logo do acesso volta para a home', true);

  // 1. login + QR
  await page.goto(base + '#login');
  await page.waitForSelector('[data-form="login"]');
  ok('login renderiza', true);
  ok('login não tem mais QR Code', (await page.locator('#qr-box, .qrcol').count()) === 0 && qrPolls === 0);
  ok('login tem a opção discreta do autenticador', (await page.locator('[data-act="to-totp"]').count()) === 1);
  await page.screenshot({ path: OUT + '/1-login.png' });
  // entrar só com o código do autenticador
  await page.click('[data-act="to-totp"]');
  await page.waitForSelector('[data-form="logintotp"]');
  await page.fill('#login-id', 'teste@exemplo.com');
  await page.fill('#login-code', '000000');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('.alert');
  ok('código do autenticador errado mostra erro', /Não foi possível entrar/.test(await page.textContent('.alert')));
  await page.screenshot({ path: OUT + '/1b-login-autenticador.png' });
  await page.click('[data-act="to-pw"]');
  await page.waitForSelector('[data-form="login"]');
  ok('dá para voltar para e-mail e senha', true);

  // 2. login inválido
  await page.fill('#login-id', 'teste@exemplo.com');
  await page.fill('#login-pw', 'errada123');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('.alert');
  ok('erro de credencial aparece', /incorretos/.test(await page.textContent('.alert')));

  // 3. login ok -> app (menu principal novo)
  await page.fill('#login-id', 'mfa@exemplo.com');
  await page.fill('#login-pw', 'Senha1234!');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('#login-code', { timeout: 5000 });
  ok('conta com 2 etapas pede o código depois da senha', true);
  await page.fill('#login-code', '000000');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('.alert');
  ok('código errado de 2 etapas mostra erro', /não confere/.test(await page.textContent('.alert')));
  await page.click('[data-act="login-rec"]');
  ok('dá para trocar para código de recuperação', /recuperação/.test(await page.textContent('label[for="login-code"]')));
  await page.click('[data-act="login-rec"]');
  await page.fill('#login-code', '123456');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('.x .x-ph', { timeout: 5000 });
  ok('depois do login abre a página Amigos do menu principal', /Amigos/.test(await page.textContent('.x-tt')));
  ok('barra do usuário mostra o nome do perfil', ((await page.getAttribute('.ub-me', 'aria-label')) || '').includes('Tester Um'));
  ok('menu tem trilho, coluna, barra do usuário e Ativo agora', (await page.locator('.x-rail, .x-col, .x-ub, .x-act').count()) === 4);
  const colTxt = await page.textContent('.x-col');
  ok('coluna tem Amigos, Turbo, Loja, Missões e Mensagens diretas', ['Amigos', 'Turbo', 'Loja', 'Missões', 'Mensagens diretas', 'Encontre ou comece uma conversa'].every((t) => colTxt.includes(t)));
  ok('DM oficial da Shiqi aparece', /OFICIAL/.test(colTxt) && /Mensagem Oficial da Shiqi/.test(colTxt));
  ok('trilho tem Criar, Explorar e Baixar', (await page.locator('.x-rail .rt.act').count()) === 3);
  ok('Ativo agora mostra "está quieto"', /Por enquanto, está quieto/.test(await page.textContent('.x-act')));
  ok('sem amigos: a lista convida a adicionar', /ainda não tem amigos/.test(await page.textContent('#flist')));
  await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + '/2-app.png' });
  const desktop = page.viewportSize();
  ok('escala do navegador aplicada', await page.evaluate(() => devicePixelRatio) === deviceScaleFactor);
  for (const width of [320, 360, 390, 768, 1024, 1280, 1366, 1536, 1920]) {
    await page.setViewportSize({width, height: 800});
    const layout = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const center = r => r.x + r.width / 2;
      return Math.abs(center(box('.fempty')) - center(box('.fempty .hcta button'))) < 2 &&
        (innerWidth > 390 || !box('.x-ph .fpt').width) &&
        [...document.querySelectorAll('.x-ph .ftab')].every(b => b.scrollWidth <= b.clientWidth + 1);
    });
    ok(width + 'px: ação centralizada e abas de Amigos sem corte', layout);
  }
  await page.setViewportSize(desktop);
  // páginas Loja / Missões / Shiqi oficial
  await page.click('.cn:has-text("Loja")');
  await page.waitForSelector('.lj-h');
  const lh = await page.textContent('.lj-h');
  ok('Loja abre com abas Destaques, Navegar, Loja de Pontos e Lojas do jogo', ['Destaques', 'Navegar', 'Loja de Pontos', 'Lojas do jogo'].every((t) => lh.includes(t)));
  await page.click('[data-act="go-official"]');
  ok('mensagem oficial da Shiqi abre e não aceita resposta', /Bem-vindo/.test(await page.textContent('.x-chat')) && (await page.locator('.x-chat .cbar input[disabled]').count()) === 1);
  await page.click('.cn:has-text("Amigos")');
  // status: Disponível / Ausente / Não perturbe / Invisível
  await page.click('.ub-me');
  await page.waitForSelector('.upop');
  await page.click('.upop [data-act="my-appeals"]');
  await page.click('[data-act="appeal-open"]');
  await page.fill('#appeal-note','Peço revisão');
  await page.click('.appeals-modal [data-act="modal-submit"]');
  await page.waitForSelector('.appeals-modal .report-list article');
  ok('usuário recorre fora do servidor',world.appeal.kind==='ban' && (await page.innerText('.appeals-modal')).includes('Aguardando análise'));
  await page.keyboard.press('Escape');
  await page.click('.ub-me');
  world.notice={id:'note1',kind:'accepted',server:'Teste',unread:true,happened:new Date().toISOString()};
  wsConn.send(JSON.stringify({topic:'realtime:sq',event:'postgres_changes',payload:{data:{table:'moderation_signals',type:'INSERT',record:{id:'note1'}}}}));
  await page.waitForFunction(()=>document.querySelector('.ub-me .notice-count')?.textContent==='1');
  await page.click('[data-act="mod-inbox"]');
  ok('aviso de decisão recebido por realtime',(await page.innerText('.inbox-modal')).includes('Recurso aceito'));
  await page.click('[data-act="notice-read"]');
  await page.waitForSelector('.notice-new',{state:'detached'});
  ok('leitura salva por usuário',!world.notice.unread);
  await page.click('[data-act="notice-open"]');
  await page.waitForSelector('.appeals-modal .report-list article');
  ok('aviso abre pedidos',await page.getAttribute('.appeals-modal [data-index="1"]','aria-pressed')==='true');
  await page.keyboard.press('Escape');
  await page.click('.ub-me');
  const upTxt = await page.textContent('.upop');
  ok('cartão do usuário tem todas as linhas das fotos', ['Editar perfil', 'Disponível', 'Insígnias', '0 Pontos', 'Mudar de conta'].every((t) => upTxt.includes(t)));
  await page.click('.upop [data-sub="status"]');
  const stTxt = await page.textContent('.upop .fly');
  ok('menu de status tem as 4 opções', ['Disponível', 'Ausente', 'Não perturbe', 'Você não receberá notificação', 'Invisível', 'Você vai aparecer Off-line'].every((t) => stTxt.includes(t)));
  await page.hover('.upop .pi-w:has-text("Ausente")');
  ok('Ausente abre as durações', /Por 15 minutos/.test(await page.textContent('.upop')) && /Até eu mudar/.test(await page.textContent('.upop')));
  await page.click('.upop [data-act="status-set"][data-s="dnd"]');
  await page.waitForFunction(() => /Não perturbe/.test(document.querySelector('.ub-me').textContent));
  ok('mudar o status grava no banco e aparece na barra', world.presence === 'dnd');
  await page.click('.ub-me'); await page.click('.upop [data-sub="pts"]');
  ok('Pontos mostra desafios, Missões e Loja', /Desafios ativos/.test(await page.textContent('.upop .pts')) && /Compre um item da loja/.test(await page.textContent('.upop .pts')));
  await page.screenshot({ path: OUT + '/2b-barra.png' });
  await page.click('.upop [data-sub="status"]'); await page.click('.upop [data-act="status-set"][data-s="online"]');
  await page.waitForFunction(() => /Disponível/.test(document.querySelector('.ub-me').textContent));
  await page.click('.ub-me'); await page.click('.upop [data-sub="acct"]');
  ok('Mudar de conta mostra a conta atual e Gerenciar contas', /Gerenciar contas/.test(await page.textContent('.upop .fly')));
  await page.keyboard.press('Escape'); await page.click('.x-tt'); 
  async function checkFlyout(device) {
    const trigger = page.locator('.dpop [data-sub="' + device + '"]');
    await trigger.hover();
    const fly = page.locator('.dpop .fly');
    if (!await fly.count()) await trigger.click();
    await fly.waitFor({timeout: 4000});
    await page.waitForFunction(() => {
      const fly = document.querySelector('.dpop .fly');
      if (!fly) return false;
      const r = fly.getBoundingClientRect();
      return fly.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }, null, {timeout: 4000});
    ok(device + ': submenu acessível à direita e acima da conversa', await fly.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.left >= el.parentElement.getBoundingClientRect().right - 1 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    }));
  }
  // microfone e fone: menus
  await page.click('.ugc >> nth=0');
  await page.waitForSelector('.dpop.mic');
  await checkFlyout('indev');
  const micTxt = await page.textContent('.dpop.mic');
  ok('menu do microfone tem tudo das fotos', ['Dispositivo de entrada', 'Perfil de entrada', 'Volume de entrada', 'Configurações de voz'].every((t) => micTxt.includes(t)));
  await page.click('.ugc >> nth=1');
  await page.waitForSelector('.dpop.head');
  await checkFlyout('outdev');
  const headTxt = await page.textContent('.dpop.head');
  ok('menu do fone tem saída, volume e Configurações de voz', ['Dispositivo de saída', 'Volume de saída', 'Configurações de voz'].every((t) => headTxt.includes(t)));
  await page.click('.dpop.head [data-act="open-settings"]');
  await page.waitForSelector('#setroot .set');
  ok('Configurações de voz abre a tela de Voz', /Voz|voz/.test(await page.textContent('#setroot .scontent')));
  await page.keyboard.press('Escape');
  // buscar conversa (Encontre ou comece uma conversa)
  await page.click('.qfind');
  await page.waitForSelector('#qs-in');
  ok('"Encontre ou comece uma conversa" abre a busca', true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.modal'));
  // Adicionar amigo (aba) com contador de 120
  await page.click('[data-act="ftab"][data-k="add"]');
  await page.waitForSelector('#af-user');
  ok('aba Adicionar amigo tem campo, mensagem opcional, contador 120 e Explorar Servidores Públicos', (await page.textContent('.x-pm')).includes('Explorar Servidores Públicos') && (await page.textContent('#af-cnt')) === '120' && /Personalize sua solicitação/.test(await page.getAttribute('#af-note', 'placeholder')));
  ok('botão de enviar pedido começa desligado', await page.isDisabled('#af-send'));
  await page.screenshot({ path: OUT + '/2c-add.png' });
  // criar servidor em passos (primeiro servidor)
  await page.click('[data-act="srv-new"]');
  await page.waitForSelector('.modal.sn');
  ok('primeiro servidor: "Crie seu primeiro servidor na Shiqi" com molde e convite', /Crie seu primeiro servidor/.test(await page.textContent('.modal.sn')) && /Começar de um molde/.test(await page.textContent('.modal.sn')) && /Já tem um convite/.test(await page.textContent('.modal.sn')));
  await page.click('[data-act="sn-tpl"][data-k="own"]');
  ok('passo 2: "Conte-nos mais sobre o seu servidor"', /Conte-nos mais/.test(await page.textContent('.modal.sn')));
  await page.click('.sn-back');
  ok('Voltar retorna ao passo 1', /Começar de um molde/.test(await page.textContent('.modal.sn')));
  await page.click('[data-act="sn-tpl"][data-k="own"]');
  await page.click('[data-act="sn-kind"][data-k="community"]');
  ok('passo 3: nome já vem como "Servidor de …"', /Servidor de/.test(await page.inputValue('#mf-name')) && /Personalize o seu servidor/.test(await page.textContent('.modal.sn')));
  await page.fill('#mf-name', 'Clube do Teste');
  const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),page.click('.sn-up')]);
  await picker.setFiles({name:'icone.png',mimeType:'image/png',buffer:serverPng});
  await page.locator('.sn-up img').evaluate(img=>img.decode());
  ok('criação mostra a imagem local e mantém nome',await page.inputValue('#mf-name')==='Clube do Teste');
  await page.click('[data-act="sn-clear"]');
  ok('criação permite remover imagem',!await page.locator('.sn-up img').count());
  await page.setInputFiles('#sn-icon-file',{name:'icone.png',mimeType:'image/png',buffer:serverPng});
  world.rejectImage=true;
  await page.click('[data-act="m-pub"]');
  await page.click('[data-act="modal-submit"]');
  await page.waitForSelector('.sn .merr',{timeout:6000});
  ok('erro de autorização permite tentar novamente', (await page.innerText('.sn .merr')).includes('Envio não autorizado'));
  await page.click('.sn [data-act="modal-submit"]');
  await page.waitForSelector('.wlc', { timeout: 6000 });
  ok('nova tentativa salva ícone sem duplicar servidor',world.servers.length===1 && world.servers[0].icon_path?.endsWith('-icon.png') && calls.filter(c=>c[1]==='/rest/v1/rpc/create_server').length===1);
  ok('criar servidor abre o servidor com o "Bem-vindo(a)"', /Clube do Teste/.test(await page.textContent('.x-tt')) && /Bem-vindo\(a\) a/.test(await page.textContent('.wlc')));
  ok('RPC create_server chamada com o nome e servidor marcado como público', calls.some((c) => c[1] === '/rest/v1/rpc/create_server' && c[2].p_name === 'Clube do Teste') && world.publicCalls.length === 1 && world.publicCalls[0].p_public === true);
  ok('servidor novo tem as 6 dicas, Geral e Sala principal', (await page.locator('.wlc .wc').count()) === 6 && /Geral/.test(await page.textContent('.x-col')) && /Sala principal/.test(await page.textContent('.x-col')));
  ok('o servidor entra no trilho', (await page.locator('.x-rail .rt[data-act="srv-open"]').count()) === 1);
  for(const section of ['appearance','hooks','guide']){
    await page.click('.wlc [data-section="'+section+'"]',{timeout:5000});
    await page.waitForSelector('.server-settings-tab.active[data-section="'+section+'"]',{timeout:5000});
    ok('atalho direto para '+section,true);
    if(section==='guide'){
      await page.fill('[data-guide="policy"]','Rascunho privado');
      await page.click('.server-settings-back');
      await page.waitForSelector('.server-exit-dialog[open]',{timeout:5000});
      await page.click('.server-exit-dialog [value="keep"]');
      ok('voltar protege o rascunho de regras',await page.inputValue('[data-guide="policy"]')==='Rascunho privado');
      await page.fill('[data-guide="policy"]','');
      ok('restaurar valor remove o aviso',!await page.isVisible('.server-draft-status'));
    }
    await page.click('.server-settings-back');
    await page.waitForSelector('.wlc',{timeout:5000});
  }
  await page.click('[data-act="srvmenu"]');
  await page.click('.smenu [data-section="directory"]');
  await page.waitForSelector('.directory-item',{timeout:5000});
  ok('diretório pelo menu sem alterações pendentes',!await page.isVisible('.server-draft-status') && await page.locator('.directory-icon svg path,.directory-icon svg rect,.directory-icon svg circle').count()>=4);
  await page.screenshot({path:OUT+'/directory-menu.png'});
  await page.click('.server-settings-back');
  await page.waitForSelector('.wlc',{timeout:5000});
  await page.click('[data-act="srvmenu"]');
  await page.click('.smenu [data-act="event-create"]');
  await page.waitForSelector('#ev-t',{timeout:5000});
  ok('Criar evento abre formulário diretamente',true);
  await page.keyboard.press('Escape');
  // Abrir um canal real para testar a rolagem do histórico da conversa.
  await page.locator('.x-col .chn').first().click();
  await page.waitForSelector('.x-chat .msgs');
  // roda do mouse: trilho, canais e histórico são regiões isoladas.
  await page.evaluate(() => {
    for (const selector of ['.x-rail','.x-cs','.x-chat .msgs']) {
      const container=document.querySelector(selector);
      const probe=document.createElement('div');
      probe.dataset.smokeScrollProbe='true';
      probe.style.cssText='display:block;flex:none;width:100%;height:1200px;min-height:1200px;opacity:.01;pointer-events:none';
      container.append(probe);
      container.scrollTop=0;
    }
  });
  const appWheelTest = async (selector, others, name) => {
    const selectors=[selector,...others];
    const before=await page.evaluate((items)=>items.map((s)=>document.querySelector(s).scrollTop),selectors);
    const box=await page.locator(selector).boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.wheel(0,420);
    await page.waitForTimeout(90);
    const after=await page.evaluate((items)=>items.map((s)=>document.querySelector(s).scrollTop),selectors);
    ok(name,after[0]>before[0]&&after.slice(1).every((v,i)=>v===before[i+1]));
  };
  await appWheelTest('.x-rail',['.x-cs','.x-chat .msgs'],'roda do mouse rola somente o trilho lateral de servidores');
  await appWheelTest('.x-cs',['.x-rail','.x-chat .msgs'],'roda do mouse rola somente a navegação de canais');
  await appWheelTest('.x-chat .msgs',['.x-rail','.x-cs'],'roda do mouse rola somente o histórico da conversa');
  await page.evaluate(()=>document.querySelectorAll('[data-smoke-scroll-probe]').forEach((el)=>el.remove()));
  await page.click('[data-act="srvmenu"]');
  await page.waitForSelector('.pop.smenu');
  await page.evaluate(() => {
    const pop=document.querySelector('.pop.smenu');
    for(let i=0;i<24;i++){const row=document.createElement('div');row.textContent='Opção adicional '+i;row.style.cssText='height:38px;flex:none;padding:8px';pop.append(row);}
    pop.scrollTop=0;
  });
  const popBox=await page.locator('.pop.smenu').boundingBox();
  await page.mouse.move(popBox.x+popBox.width/2,popBox.y+popBox.height/2);
  const channelTopBeforePop=await page.locator('.x-cs').evaluate((x)=>x.scrollTop);
  await page.mouse.wheel(0,420);
  await page.waitForTimeout(90);
  const popScrolled = await page.locator('.pop.smenu').evaluate((x)=>x.scrollTop>0);
  const channelUnchanged = await page.locator('.x-cs').evaluate((x)=>x.scrollTop) === channelTopBeforePop;
  ok('menu suspenso usa rolagem interna sem movimentar a navegação', popScrolled && channelUnchanged);
  await page.keyboard.press('Escape');
  // cargos e permissões do servidor
  const roleServerId = (world.servers.find((x) => x.name === 'Clube do Teste') || world.servers[0]).id;
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-roles"]');
  await page.waitForSelector('.server-roles-modal .server-roles-list');
  ok('cargos com ícone e título visível',await page.isVisible('.server-roles-modal .admin-heading-icon') && await page.locator('.server-roles-modal .mhead').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.selectOption("#role-access-select", { label: "@everyone" });
  ok("prévia do cargo base lista canais", await page.locator("#role-access-result li").count() > 0);
  await page.click('[data-act="server-role-new"]');
  await page.fill('#mf-role-name', 'Moderador');
  await page.locator('#mf-role-color').fill('#7755cc');
  await page.locator('#mf-role-style').selectOption('gradient');
  await page.fill('#mf-role-icon', '⭐');
  await page.fill('.server-permission-search', 'canais');
  ok('busca de permissões filtra opções por nome', await page.locator('[data-permission-search]:visible').count() === 1);
  await page.fill('.server-permission-search', '');
  await page.click('[data-act="server-role-permission"][data-permission="manage_channels"]');
  ok('prévia de cargo atualiza nome, estilo e ícone antes de salvar', await page.locator('.server-role-preview .mrole-badge').innerText().then((x) => x.includes('Moderador') && x.includes('⭐')) && await page.locator('.server-role-preview .mrole-badge').getAttribute('style').then((x) => x.includes('linear-gradient')));
  await page.click('.server-roles-modal [data-act="modal-submit"]');
  await page.waitForSelector('.server-roles-modal .server-roles-list');
  const role = world.serverRoles.find((r) => r.server_id === roleServerId && r.name === 'Moderador');
  ok('cargo completo persiste permissão, estilo, ícone e cores no backend', !!role && role.permissions.includes('manage_channels') && role.style === 'gradient' && role.icon === '⭐' && role.gradient_start === '#D9CDF2' && role.gradient_end === '#9D8CCF');
  await page.fill('.server-roles-search input', 'moderador');
  ok('busca de cargos filtra a lista sem apagar os demais registros', await page.locator('.server-role-row:visible').count() === 1 && await page.locator('.server-role-row:visible b').innerText() === 'Moderador');
  await page.fill('.server-roles-search input', '');
  await page.click('[data-role-row="' + role.id + '"] [data-act="server-role-edit-open"]');
  await page.fill('#mf-role-name', 'Nome temporário');
  await page.click('[data-act="server-role-reset"]');
  ok('Redefinir restaura o cargo originalmente carregado', await page.inputValue('#mf-role-name') === 'Moderador' && await page.locator('.server-role-preview .mrole-badge').innerText().then((x) => x.includes('Moderador')));
  await page.click('[data-act="role-copy"]');
  await page.click('[data-act="role-palette"][data-start="#146590"]');
  ok('duplicação e paleta preservam o cargo original',await page.inputValue('#mf-role-name')==='Cópia de Moderador' && role.name==='Moderador' && await page.inputValue('#mf-role-color')==='#146590');
  await page.screenshot({path:OUT+'/palette.png'});
  await page.click('.server-roles-modal [data-act="modal-close"]');
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-roles"]');
  await page.waitForSelector('.server-roles-modal .server-roles-list');
  await page.click('[data-act="server-role-new"]');
  await page.fill('#mf-role-name', 'Ajudante');
  await page.click('.server-roles-modal [data-act="modal-submit"]');
  await page.waitForSelector('.server-roles-modal .server-roles-list');
  const helperRole = world.serverRoles.find((r) => r.server_id === roleServerId && r.name === 'Ajudante');
  const initialHighRole = world.serverRoles.find((r) => r.id === helperRole.id);
  await page.locator('[data-role-row="' + helperRole.id + '"] [data-direction="down"]').click();
  await page.waitForTimeout(250);
  ok('reordenação acessível persiste nova hierarquia no backend', world.reorderCalls.length === 1 && world.serverRoles.find((r) => r.id === role.id).position > world.serverRoles.find((r) => r.id === helperRole.id).position);
  await page.locator('[data-role-row="' + role.id + '"]').dragTo(page.locator('[data-role-row="' + helperRole.id + '"]'));
  await page.waitForTimeout(250);
  ok('drag-and-drop também persiste e altera a ordem real dos cargos', world.reorderCalls.length === 2 && world.serverRoles.find((r) => r.id === helperRole.id).position > world.serverRoles.find((r) => r.id === role.id).position);
  await page.click('.server-roles-modal [data-act="modal-close"]');
  if (!(await page.locator('.mlist').count())) await page.click('.x-ph [data-act="nav"][data-k="members"]');
  await page.waitForSelector('.mlist');
  await page.click('.mlist [data-act="profile"][data-id="u2"]');
  await page.waitForSelector('.modal [data-act="server-member-roles"]');
  await page.click('.modal [data-act="server-member-roles"]');
  await page.waitForSelector('.server-roles-modal .server-member-role');
  await page.click('.server-member-role[data-role="' + role.id + '"]');
  await page.waitForFunction(() => document.querySelector('.server-member-role[aria-pressed="true"]'));
  ok('proprietário atribui cargo a um membro pela janela de perfil', world.serverMemberRoles.some((r) => r.server_id === roleServerId && r.user_id === 'u2' && r.role_id === role.id));
  await page.click('.server-member-role[data-role="' + role.id + '"]');
  await page.waitForTimeout(100);
  ok('proprietário também remove cargo atribuído a um membro', !world.serverMemberRoles.some((r) => r.server_id === roleServerId && r.user_id === 'u2' && r.role_id === role.id));
  await page.keyboard.press('Escape');
  // Registro de auditoria: consulta real pela interface, filtros e paginação.
  await page.click('[data-act="srvmenu"]');
  await page.waitForSelector('.pop.smenu');
  await page.click('[data-act="audit-log"]');
  await page.waitForSelector('.server-audit-modal .server-audit-feed');
  await page.waitForFunction(() => document.querySelectorAll('.server-audit-entry').length === 50);
  ok('proprietário abre o registro de auditoria pelo menu e recebe a primeira página', await page.locator('.server-audit-entry-heading b').first().innerText().then((x) => x.length > 0) && await page.locator('.server-audit-more').isVisible());
  await page.click('[data-act="audit-more"]');
  await page.waitForFunction(() => document.querySelectorAll('.server-audit-entry').length === 55);
  ok('paginação do histórico carrega os registros anteriores sem duplicar itens', await page.locator('.server-audit-entry').count() === 55 && await page.locator('.server-audit-more').count() === 0);
  await page.locator('[data-audit-filter]').selectOption('role');
  await page.waitForFunction(() => document.querySelectorAll('.server-audit-entry').length === 11 && document.querySelector('.server-audit-entry').textContent.includes('Cargo atualizado'));
  ok('filtro de atividade restringe a consulta ao tipo selecionado', world.auditCalls.some((x) => x.p_action === 'role'));
  await page.fill('.server-audit-search-input', 'Tester Um');
  await page.click('[data-act="audit-apply"]');
  await page.waitForFunction(() => document.querySelectorAll('.server-audit-entry').length === 11);
  ok('pesquisa textual envia o termo ao backend', world.auditCalls.some((x) => x.p_query === 'Tester Um'));
  await page.click('.audit-advanced summary');
  await page.selectOption('[data-app-bind="m:auditActor"]','u1');
  await page.fill('[data-app-bind="m:auditFrom"]','2026-12-15');
  await page.fill('[data-app-bind="m:auditUntil"]','2026-12-14');
  const callsBefore=world.auditCalls.length;
  await page.click('[data-act="audit-apply"]');
  ok('período invertido bloqueado',world.auditCalls.length===callsBefore && (await page.locator('.server-audit-modal').innerText()).includes('data inicial'));
  await page.fill('[data-app-bind="m:auditFrom"]','2020-01-01');
  await page.fill('[data-app-bind="m:auditUntil"]','2030-12-31');
  await page.click('[data-act="audit-apply"]');
  await page.waitForSelector('.audit-diff summary');
  const query=world.auditCalls.at(-1);
  ok('responsável, período e atividade combinados',query.p_actor==='u1' && query.p_action==='role' && !!query.p_from && query.p_until.startsWith('2031-01-01'));
  await page.click('.audit-diff summary');
  const diff=await page.locator('.audit-diff').first().innerText();
  ok('comparação apenas dos campos previstos',diff.includes('Antes')&&diff.includes('Depois')&&diff.includes('Moderador')&&!diff.includes('omitido'));
  const auditSize=page.viewportSize();
  await page.setViewportSize({width:375,height:812});
  await page.screenshot({path:OUT+'/audit-comparison.png'});
  ok('comparação e filtros sem overflow',await page.locator('.server-audit-log,.server-audit-feed,.audit-diff').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)));
  await page.setViewportSize(auditSize);
  await page.click('[data-act="audit-clear"]');
  await page.waitForSelector('.server-audit-more');
  ok('limpar filtros recupera primeira página',!world.auditCalls.at(-1).p_actor && !world.auditCalls.at(-1).p_query && !world.auditCalls.at(-1).p_until);
  await page.click('.server-audit-modal [data-act="modal-close"]');

  const gear = async id => {
    await page.locator('.x-col .chn[data-id="'+id+'"]').first().hover();
    await page.locator('.x-col [data-act="channel-permissions"][data-id="'+id+'"]').first().click({timeout:5000});
    ok('descrição de privacidade tem espaço ao lado do controle',await page.locator('.ch-access>div').evaluate(el=>el.clientWidth>150));
  };
  const submitChannel = async () => {
    await page.click('.channel-permissions-modal [data-act="modal-submit"]');
    await page.waitForSelector('.channel-permissions-modal',{state:'detached'});
  };
  const firstText=world.channels.find(c=>c.server_id===roleServerId && c.kind==='text');
  const firstVoice=world.channels.find(c=>c.server_id===roleServerId && c.kind==='voice');
  await page.waitForSelector('.hook-message',{timeout:5000});
  ok('integração identificada e texto literal',await page.locator('.hook-message').first().evaluate(n=>n.textContent.includes('Integração')&&n.querySelector('p').textContent==='<b>Evento</b>'&&!n.querySelector('[data-act]')));
  await page.click('[data-act="hook-feed"]');
  await page.waitForSelector('.hook-feed article',{timeout:5000});
  ok('canal exibe texto literal da integração',(await page.innerText('.hook-feed p'))==='<b>Evento</b>');
  await page.keyboard.press('Escape');
  await gear(firstText.id);
  await page.fill('#ch-description','Notícias da comunidade');
  ok('descrição permanece no campo correto',await page.inputValue('#ch-description')==='Notícias da comunidade');
  await page.fill('#ch-icon','🌙');
  await page.selectOption('#ch-slow','30');
  await page.screenshot({path:OUT+'/channel-editor.png'});
  await submitChannel();
  ok('ícone salvo', firstText.icon==='🌙', JSON.stringify(firstText.icon));
  ok('descrição salva', firstText.description==='Notícias da comunidade', JSON.stringify(firstText.description));
  ok('modo lento salvo', firstText.slow_seconds===30, String(firstText.slow_seconds));
  await gear(firstVoice.id);
  await page.selectOption('#ch-capacity','6');
  await submitChannel();
  ok('limite da sala de voz atualizado',firstVoice.voice_limit===6);
  await gear(firstText.id);
  await page.click('[data-tab="duplicate"]');
  await page.fill('#ch-copy','Cópia teste');
  await submitChannel();
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await page.click('[data-section="permissions"]');
  const channelRow=id=>page.locator('[data-sort-id="'+id+'"]');
  await channelRow('ch-copy-test').dragTo(channelRow(firstText.id));
  await page.waitForFunction(()=>document.querySelector('[data-sort-id]')?.dataset.sortId==='ch-copy-test');
  ok('arrastar reordena canais dentro do grupo',world.channelEdit.p_action==='move' && world.channelEdit.p_data.target===firstText.id);
  await page.keyboard.press('Escape');
  await gear('ch-copy-test');
  await page.click('[data-tab="delete"]');
  await page.fill('#ch-confirm','errado');
  await page.click('.channel-permissions-modal [data-act="modal-submit"]');
  ok('exclusão exige o nome da cópia',await page.locator('.channel-permissions-modal .merr').isVisible());
  await page.fill('#ch-confirm','Cópia teste');
  await submitChannel();
  ok('só o canal duplicado foi removido',world.channels.includes(firstText) && !world.channels.some(c=>c.id==='ch-copy-test'));
  // Permissões por canal devem abrir pela engrenagem e persistir no RPC.
  await gear(firstText.id);
  await page.click('[data-act="ch-tab"][data-tab="permissions"]');
  await page.waitForSelector('.channel-permissions-modal .channel-permission-option');
  await page.click('.channel-permission-option[data-permission="view_channel"]');
  await page.click('.channel-permissions-modal [data-act="modal-submit"]');
  await page.waitForFunction(() => !document.querySelector('.channel-permissions-modal') || document.querySelector('.channel-permissions-modal .channel-permission-option[data-permission="view_channel"].allow'));
  await page.waitForSelector('.channel-permissions-modal [data-act="modal-submit"]:enabled');
  ok('proprietário configura permissões por canal pela engrenagem', world.overrides.some((o) => o.server_id === roleServerId && o.scope_type === 'channel' && o.target_type === 'everyone' && o.allow_permissions.includes('view_channel')));
  await page.keyboard.press('Escape');
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="category-create"]');
  await page.waitForSelector('.modal');
  await page.fill('#mf-name', 'Privado');
  await page.click('.modal [data-act="modal-submit"]');
  await page.waitForFunction(() => document.querySelector('.srv-category-label'));
  await page.click('.x-col .srv-category-label [data-act="channel-permissions"][data-scope="category"]');
  const channelViewport=page.viewportSize();
  await page.setViewportSize({width:375,height:812});
  ok('editor de categoria fica acima do menu no celular',await page.locator('#ch-name').evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return document.elementFromPoint(rect.left+6,rect.top+10)===el;
  }));
  await page.click('[data-act="ch-private"]');
  ok('categoria privada indica a restrição',await page.locator('[data-act="ch-private"]').getAttribute('aria-pressed')==='true');
  await page.click('[data-act="ch-private"]');
  await page.screenshot({path:OUT+'/category-mobile.png'});
  await page.click('[data-tab="duplicate"]');
  ok('categoria inicia sem copiar canais',await page.locator('[data-act="ch-children"]').getAttribute('aria-pressed')==='false');
  await page.fill('#ch-copy','Grupo completo');
  await page.click('[data-act="ch-children"]');
  ok('lista de cópia mostra texto e voz',await page.locator('.ch-copy-list li').count()===2);
  ok('cópia cabe em 375 px',await page.locator('.ch-panel').evaluate(p=>p.scrollWidth<=p.clientWidth+1));
  await page.screenshot({path:OUT+'/category-copy.png'});
  await submitChannel();
  ok('cópia envia apenas os filhos previstos',world.copyRequest?.p_name==='Grupo completo' && world.copyRequest.p_expected.slice().sort().join(',')==='copy-t,copy-v');
  await page.setViewportSize(channelViewport);
  await page.locator('.srv-category-label [data-k="chan"][data-kind="voice"]').first().click();
  ok('atalho de voz seleciona a categoria de origem',await page.inputValue('#mf-category')===world.copyRequest?.p_category &&
    await page.locator('[data-mode="voice"]').getAttribute('aria-selected')==='true');
  await page.keyboard.press('Escape');
  await gear('copy-t');
  await page.click('[data-tab="permissions"]');
  ok('canal herdado sem sincronização redundante',await page.locator('.ch-panel').innerText().then(t=>t.includes('Sincronizado com a categoria')) && await page.locator('[data-act="ch-sync"]').count()===0);
  await page.keyboard.press('Escape');
  await page.locator('.x-col .srv-category-label [data-act="channel-permissions"][data-scope="category"]').first().click();
  await page.click('[data-act="ch-tab"][data-tab="permissions"]');
  await page.waitForSelector('.channel-permissions-modal .channel-permission-option');
  await page.click('.channel-permission-option[data-permission="view_channel"]');
  await page.click('.channel-permissions-modal [data-act="modal-submit"]');
  await page.waitForFunction(() => document.querySelector('.channel-permissions-modal .channel-permission-option[data-permission="view_channel"].allow'));
  await page.waitForSelector('.channel-permissions-modal [data-act="modal-submit"]:enabled');
  ok('proprietário configura permissões por categoria pela engrenagem', world.overrides.some((o) => o.server_id === roleServerId && o.scope_type === 'category' && o.target_type === 'everyone' && o.allow_permissions.includes('view_channel')));
  await page.keyboard.press('Escape');
  await page.screenshot({ path: OUT + '/2d-servidor.png' });
  // explorar
  world.verification={pub1:{level:3,pending:true,email:true,account:true,membership:true}};
  world.policies={pub1:{version:'v1',pending:true,text:'Respeito <img>!'}};
  await page.click('[data-act="srv-explore"]');
  await page.waitForSelector('.exrow');
  ok('Explorar lista servidores públicos', /Servidor Aberto/.test(await page.textContent('.exrow')));
  await page.click('[data-act="explore-join"]');
  await page.waitForFunction(() => document.querySelectorAll('.x-rail .rt[data-act="srv-open"]').length === 2, null, { timeout: 5000 });
  await page.waitForSelector('[data-act="rules-accept"]',{timeout:5000});
  ok('regras exibidas como texto', (await page.innerText('.rule-text')).includes('<img>') && !await page.locator('.rule-text img').count());
  await page.click('.mfoot [data-act="modal-close"]');
  await page.click('[data-act="rules-open"]');
  await page.click('[data-act="rules-accept"]');
  await page.waitForSelector('[data-act="rules-accept"]',{state:'detached',timeout:5000});
  ok('aceite registrado', !world.policies.pub1.pending);
  await page.click('[data-act="verification-open"]',{timeout:5000});
  ok('exibe requisitos restantes',await page.locator('.verification-levels li').count()===3);
  world.verification.pub1.pending=false;
  await page.click('[data-act="verification-check"]');
  await page.waitForSelector('[data-act="verification-open"]',{state:'detached',timeout:5000});
  ok('nova consulta libera participação',!await page.locator('[data-act="verification-check"]').count());
  await page.click('[data-act="community-welcome"]');
  await page.waitForSelector('.welcome-card',{timeout:5000});
  ok('boas-vindas com texto seguro e sem canal duplicado', (await page.innerText('.welcome-card')).includes('Olá <img>!') && !await page.locator('.welcome-card img').count() && await page.locator('.welcome-card button').count()===1);
  await page.click('.welcome-card button');
  await page.click('[data-act="community-welcome"]',{timeout:5000});
  await page.click('.modal .mfoot [data-act="modal-close"]');
  await page.locator('.mback').waitFor({ state: 'hidden', timeout: 8000 });
  ok('entrar por Explorar põe o servidor no trilho e abre ele', /Servidor Aberto/.test(await page.textContent('.x-tt')));
  await page.click('.x-rail .rt[data-act="srv-open"] >> nth=0');
  await page.waitForSelector('.wlc');
  // 55 mensagens antigas no canal Geral (para testar o histórico) e recarrega
  for (let i = 0; i < 55; i++) {
    const minute = i === 52 ? '05' : i === 53 ? '06' : i === 54 ? '16' : '00';
    world.messages.push({ id: i - 54, channel_id: 'srv1c1', author_id: 'u2', content: 'antiga ' + i, created_at: `2026-11-17T10:${minute}:00Z`, edited_at: null });
  }
  await page.reload(); await page.waitForSelector('.x .x-ph');
  await page.click('.x-rail .rt[data-act="srv-open"] >> nth=0');
  await page.waitForSelector('#msgs .bub', { timeout: 6000 });
  // mandar mensagem de verdade
  const follow = page.locator('#msgs [data-message-id="-1"]');
  const avatarSize = el => {
    const css=getComputedStyle(el);
    return css.width===css.height && css.boxShadow==='none' && css.borderTopWidth==='0px' ? el.offsetWidth : 0;
  };
  ok('avatar do chat sem aro',await page.locator('#msgs .msg-start .av40').first().evaluate(avatarSize)===48);
  ok('avatar inferior sem aro',await page.locator('.ub-me .xav').first().evaluate(avatarSize)===42);
  ok('continuação alinhada ao autor',await follow.evaluate(row=>Math.abs(row.querySelector('.msg-content').getBoundingClientRect().left-row.previousElementSibling.querySelector('.msg-content').getBoundingClientRect().left)<1));
  ok('grupo reinicia após cinco minutos e pausa de dez minutos ganha divisória',
    await page.locator('#msgs [data-message-id="-2"].msg-start').count() === 1 &&
    await follow.locator('.msg-meta').count() === 0 &&
    await page.locator('#msgs .msg-divider[aria-label="Retomada da conversa"] + [data-message-id="0"]').count() === 1);
  await page.mouse.move(5, 5);
  ok('horário da continuação começa oculto',
    await follow.locator('.msg-clock').evaluate(el => getComputedStyle(el).opacity === '0'));
  await follow.hover();
  ok('hover revela horário e atalhos sem mudar as dimensões da linha',
    await follow.locator('.msg-clock').evaluate(el => getComputedStyle(el).opacity === '1') &&
    await follow.locator('.msg-quick').evaluate(el => getComputedStyle(el).opacity === '1'));
  ok('aplicativo usa escala padrão de 80%', await page.locator('#root').evaluate((root) => Number(getComputedStyle(root).zoom) === .8));
  const alignedLeft = row => {
    const bubble = row.querySelector('.bub').getBoundingClientRect();
    return bubble.left - row.getBoundingClientRect().left < 80;
  };
  ok('mensagens recebidas ficam à esquerda', await page.locator('#msgs .min[data-message-id]').first().evaluate(alignedLeft));

  await page.click('#msg');
  ok('clique no campo de mensagem fica sem contorno', await page.locator('#msg').evaluate((input) => getComputedStyle(input).outlineStyle === 'none'));
  await page.fill('#msg','bloqueio de teste');
  await page.press('#msg','Enter');
  await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('bloqueada pelo AutoMod'));
  ok('bloqueio mantém rascunho sem publicar',await page.inputValue('#msg')==='bloqueio de teste' && !(await page.innerText('#msgs')).includes('bloqueio de teste'));
  await page.fill('#msg', 'Olá, mundo real');
  await page.press('#msg', 'Enter');
  await page.waitForFunction(() => /Olá, mundo real/.test(document.getElementById('msgs').textContent), null, { timeout: 5000 }).catch(async () => { console.log('DEBUG msgs:', await page.textContent('#msgs'), '| erros:', errors.join(' | ')); });
  ok('mensagem enviada aparece no chat e foi gravada', world.messages.some((m) => m.content === 'Olá, mundo real'));
  ok('mensagens enviadas ficam à esquerda', await page.locator('#msgs .mout').filter({hasText:'Olá, mundo real'}).last().evaluate(alignedLeft));
  ok('primeiro envio de outro dia tem separador',
    await page.locator('#msgs .msg-divider[aria-label="Data"] + .mout').filter({ hasText: 'Olá, mundo real' }).count() === 1);
  ok('chat mostra o botão de mensagens mais antigas', (await page.locator('#msgs .older').count()) === 1 && !/antiga 0\b/.test(await page.textContent('#msgs')));
  await page.click('#msgs .older');
  await page.waitForFunction(() => /antiga 0(?!\d)/.test(document.getElementById('msgs').textContent), null, { timeout: 4000 });
  ok('"ver mais antigas" carrega o resto do histórico e o botão some', (await page.locator('#msgs .older').count()) === 0);
  const srvId = (world.servers.find((x) => x.owner_id === 'u1') || world.servers[0]).id;
  // esqueleto de carregamento: com a rede lenta aparece enquanto o app abre
  world.slow = 1500;
  await page.reload();
  await page.waitForSelector('.x-main .sk', { timeout: 3000 });
  ok('esqueleto aparece enquanto o app carrega', (await page.locator('.x-main [aria-busy="true"] .sk').count()) > 3 && (await page.locator('.x-cs .sk').count()) > 3);
  await page.screenshot({ path: OUT + '/sk-app.png' });
  world.slow = 0;
  await page.waitForFunction(() => !document.querySelector('.x-main [aria-busy="true"]') && document.querySelector('.x-main'), null, { timeout: 8000 });
  ok('esqueleto some quando carrega', (await page.locator('.x-main [aria-busy="true"]').count()) === 0);
  await page.click(`.x-rail [data-act="srv-open"][data-id="${srvId}"]`);
  await page.waitForSelector('#msgs .msg, #msgs .m, #msgs');
  // tema escuro
  await page.evaluate(() => window.SQ_SET.setP('theme', 'dark'));
  ok('tema escuro aplica data-theme e inverte a página', (await page.evaluate(() => document.documentElement.dataset.theme + '|' + document.documentElement.style.filter)).startsWith('dark|invert(1)'));
  await page.screenshot({ path: OUT + '/dark-app.png' });
  await page.evaluate(() => window.SQ_SET.setP('theme', 'light'));
  ok('tema claro remove o filtro', (await page.evaluate(() => document.documentElement.style.filter)) === '');
  await page.evaluate(() => window.SQ_SET.close());
  // mensagem de outra pessoa chega pelo tempo real (WebSocket)
  await page.waitForFunction(() => true);
  for (let i = 0; i < 40 && !wsIn.some((j) => j.event === 'phx_join'); i++) await page.waitForTimeout(100);
  ok('app abre a conexão de tempo real e pede as mensagens', wsIn.some((j) => j.event === 'phx_join' && JSON.stringify(j.payload).includes('"table":"messages"') && j.payload.access_token));
  await page.waitForTimeout(300);
  const row = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: 'Oi do outro lado', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(row);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: row } } }));
  await page.waitForFunction(() => /Oi do outro lado/.test(document.getElementById('msgs').textContent), null, { timeout: 4000 });
  ok('mensagem de outro usuário chega na hora (tempo real)', true);
  const target=page.locator('[data-message-id="'+row.id+'"]').first();
  await target.hover();
  await target.locator('[data-act="message-menu"]').click();
  await page.click('[data-act="report-message"]');
  await page.fill('#report-note','Teste <b>seguro</b>');
  await page.click('.report-form [data-act="modal-submit"]');
  await page.waitForSelector('.report-form',{state:'detached'});
  ok('denúncia envia a mensagem correta',world.report?.evidence===row.content);
  // filtro de spam: 2+ links de quem não é amigo ficam recolhidos
  const spam = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: 'GANHE http://a.example/x http://b.example/y', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(spam);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: spam } } }));
  await page.waitForSelector('#msgs .spamn', { timeout: 4000 });
  ok('spam suspeito aparece recolhido', !/GANHE/.test(await page.textContent('#msgs .spamn')));
  await page.click('#msgs .spamn [data-act="spam-show"]');
  ok('"Mostrar mesmo assim" revela a mensagem', /GANHE/.test(await page.textContent('#msgs')));

  // link único comum não deve ser tratado como spam.
  const normalLink = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: 'Veja o guia: https://exemplo.com/guia', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(normalLink);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: normalLink } } }));
  await page.waitForFunction((needle) => document.getElementById('msgs').textContent.includes(needle), 'Veja o guia');
  ok('link único legítimo não é filtrado', !(await page.locator('#msgs .spamn [data-id="' + normalLink.id + '"]').count()));

  // Uma isca de prêmio com link e um encurtador conhecido são sinais fortes.
  const baitSpam = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: 'GANHE AGORA seu prêmio: https://exemplo.com/promo', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(baitSpam);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: baitSpam } } }));
  await page.waitForSelector('#msgs .spamn [data-id="' + baitSpam.id + '"]', { timeout: 4000 });
  ok('isca promocional com link único é recolhida', true);

  const shortSpam = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: 'Acesse https://bit.ly/promo', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(shortSpam);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: shortSpam } } }));
  await page.waitForSelector('#msgs .spamn [data-id="' + shortSpam.id + '"]', { timeout: 4000 });
  ok('encurtador conhecido é recolhido', true);

  // spoiler, link e botão de enviar
  const sp = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: 'olha ||segredo|| em https://exemplo.com/a', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(sp);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: sp } } }));
  await page.waitForSelector('#msgs button.spoiler', { timeout: 4000 });
  ok('spoiler fica escondido e abre ao clicar', await page.evaluate(() => { const b = document.querySelector('#msgs button.spoiler'); const h = !b.classList.contains('open'); b.click(); return h && b.classList.contains('open'); }));
  ok('link vira link clicável com selo do site', (await page.locator('#msgs a.lk[href="https://exemplo.com/a"] + .lkchip').count()) === 1);
  await page.evaluate(() => window.SQ_SET.setP('send_btn', true));
  await page.waitForTimeout(300);
  ok('botão de enviar sempre visível quando ligado', await page.evaluate(() => !document.getElementById('send-btn').hidden));
  await page.evaluate(() => window.SQ_SET.setP('send_btn', false));
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'UPDATE', record: Object.assign({}, row, { content: 'Oi editado', edited_at: new Date().toISOString() }) } } }));
  await page.waitForFunction(() => /Oi editado/.test(document.getElementById('msgs').textContent) && /editada/.test(document.getElementById('msgs').textContent), null, { timeout: 4000 });
  ok('edição chega em tempo real', true);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'broadcast', payload: { type: 'broadcast', event: 'typing', payload: { ch: 'srv1c1', uid: 'u2', name: 'Marina Rocha' } } }));
  await page.waitForFunction(() => /Marina Rocha está digitando/.test(document.getElementById('typing').textContent), null, { timeout: 4000 });
  ok('aviso "digitando…" aparece', true);
  await page.fill('#msg', 'estou digitando');
  await page.waitForTimeout(300);
  ok('digitar envia o aviso aos outros', wsIn.some((j) => j.event === 'broadcast' && j.payload.event === 'typing' && j.payload.payload.ch === 'srv1c1'));
  await page.fill('#msg', '');
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'DELETE', old_record: { id: row.id } } } }));
  await page.waitForFunction(() => !/Oi editado/.test(document.getElementById('msgs').textContent), null, { timeout: 4000 });
  ok('mensagem apagada some em tempo real', true);
  // queda da conexão: volta a funcionar pela consulta de reserva
  wsConn.close();
  world.messages.push({ id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: 'Chegou pela reserva', created_at: new Date().toISOString(), edited_at: null });
  await page.waitForFunction(() => /Chegou pela reserva/.test(document.getElementById('msgs').textContent), null, { timeout: 9000 });
  ok('sem tempo real, as mensagens ainda chegam (consulta de reserva)', true);
  await page.screenshot({ path: OUT + '/2e-chat.png' });
  // cartão de perfil de outra pessoa
  // O próprio usuário abre o menu inferior e toca novamente no próprio avatar para ver seu cartão.
  await page.click('.x-ub .ub-me');
  await page.waitForSelector('.upop .uav-profile[data-act="profile"][data-id="u1"]');
  ok('avatar do menu de perfil sem aro',await page.locator('.upop .uav-profile .xav').evaluate(avatarSize)===80);
  await page.click('.upop .uav-profile');
  await page.waitForSelector('.pcard');
  ok('cartão mantém avatar sem aro',await page.locator('.profile-modal .pavl').evaluate(avatarSize)===76);
  ok('menu do usuário abre o próprio cartão ao tocar no avatar pela segunda vez', (await page.locator('.pcard h3').textContent()).trim().length > 0);
  await page.waitForSelector('.profile-modal .pconnection-icon[data-provider="steam"]');
  ok('cartão próprio exibe o ícone quadrado da Steam inicialmente recolhido', await page.locator('.profile-modal .pconnection-icon[data-provider="steam"]').getAttribute('aria-expanded') === 'false' && await page.locator('.profile-modal .pconnection-name').count() === 0);
  await page.click('.profile-modal .pconnection-icon[data-provider="steam"]');
  await page.waitForSelector('.profile-modal .pconnection-name[href^="https://steamcommunity.com/profiles/"]');
  ok('toque no ícone revela somente os cinco primeiros caracteres e o link externo', (await page.locator('.profile-modal .pconnection-name').innerText()).trim().startsWith('Teste') && await page.locator('.profile-modal .pconnection-name').getAttribute('href') === 'https://steamcommunity.com/profiles/76561198000000001' && await page.locator('.profile-modal .pconnection-name').getAttribute('rel') === 'noopener noreferrer');
  await page.click('.profile-modal .pconnection-icon[data-provider="steam"]');
  ok('segundo toque recolhe o nome da conta Steam', await page.locator('.profile-modal .pconnection-icon[data-provider="steam"]').getAttribute('aria-expanded') === 'false' && await page.locator('.profile-modal .pconnection-name').count() === 0);
  ok('cartão próprio reserva uma área para insígnias reais', /Insígnias/.test(await page.locator('.profile-modal').textContent()));
  const profileModalBox = await page.locator('.profile-modal').boundingBox();
  ok('cartão de perfil ocupa quase toda a altura disponível', !!profileModalBox && profileModalBox.height >= 700);
  await page.click('[data-act="modal-close"]');
  await page.click('#msgs [data-act="profile"][data-id="u2"]');
  await page.waitForSelector('.pcard');
  ok('cartão mostra nome, @usuário e bio', /Marina Rocha/.test(await page.textContent('.pcard')) && /@marina/.test(await page.textContent('.pcard')) && /jogos de plataforma/.test(await page.textContent('.pcard')));
  ok('links HTTPS da bio viram links externos seguros', await page.locator('.pcard .pbio a[href="https://example.com/perfil"]').count() === 1 && await page.locator('.pcard .pbio a').getAttribute('rel') === 'noopener noreferrer');
  await page.screenshot({ path: OUT + '/2f-cartao.png' });
  await page.click('[data-act="modal-close"]');
  ok('fechar o cartão', (await page.locator('.modal').count()) === 0);
  // criar canal
  await page.click('[data-act="modal-open"][data-k="chan"] >> nth=0');
  await page.fill('#mf-name', 'Avisos');
  await page.click('[data-act="modal-submit"]');
  await page.waitForFunction(() => /Avisos/.test(document.body.textContent));
  ok('canal novo aparece na lista', world.channels.some((c) => c.name === 'Avisos' && c.kind === 'text'));
  // convite
  await page.click('[data-act="nav"][data-k="invite"] >> nth=0');
  await page.waitForFunction(() => document.querySelector('.invite-main-modal #mf-link')?.value?.startsWith('https://'), null, { timeout: 5000 });
  ok('atalho gera automaticamente link curto de nove caracteres', (await page.inputValue('#mf-link')) === 'https://shiqi.gg/aBc123DeF');
  ok('modal principal separa edição avançada do link', await page.locator('[data-act="invite-edit"]').count() === 1);
  await page.click('[data-act="invite-edit"]');
  ok('configurações avançadas só abrem após editar link', await page.locator('.invite-settings-modal').count() === 1);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.invite-settings-modal', { state: 'detached' });
  // configurações gerais, identidade, prévia em tempo real e persistência
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="moderation-center"]');
  await page.click('[data-act="incident-open"]');
  await page.waitForSelector('.incident-modal article');
  ok('infrações paginadas e evidência recolhida',await page.locator('.incident-modal article').count()===20 && await page.locator('.incident-modal blockquote').first().isHidden());
  await page.locator('.incident-modal summary').first().click();
  ok('evidência mostrada como texto',await page.locator('.incident-modal blockquote').first().innerText()==='<b>conteúdo bloqueado</b>');
  const logSize=page.viewportSize();
  await page.setViewportSize({width:360,height:740});
  await page.screenshot({path:OUT+'/incidents.png'});
  ok('infrações cabem no celular',await page.locator('.incident-modal .mbody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.setViewportSize(logSize);
  await page.click('[data-act="incident-next"]');
  await page.waitForSelector('.incident-modal article');
  ok('segunda página de infrações',await page.locator('.incident-modal article').count()===1);
  await page.click('[data-act="incident-prev"]');
  await page.waitForSelector('[data-act="incident-next"]');
  ok('voltar recupera primeira página',await page.locator('.incident-modal article').count()===20);
  await page.selectOption('#incident-kind','link');
  await page.click('[data-act="incident-search"]');
  await page.waitForSelector('.incident-modal :text("Nenhuma infração encontrada.")');
  ok('filtro de links sem ocorrências',await page.locator('.incident-modal article').count()===0);
  await page.selectOption('#incident-kind','penalty');
  await page.click('[data-act="incident-search"]');
  await page.waitForSelector('.incident-modal article');
  ok('punições mostram resultado e reincidência',(await page.locator('.incident-modal article').first().innerText()).includes('Advertência · 3 tentativas'));
  await page.fill('#incident-search','ausente');
  await page.press('#incident-search','Enter');
  await page.waitForSelector('.incident-modal :text("Nenhuma infração encontrada.")');
  await page.keyboard.press('Escape');
  ok('foco retorna à central após consultar infrações',await page.evaluate(()=>document.activeElement.dataset.act==='incident-open'));
  await page.click('[data-act="stats-open"]');
  await page.waitForSelector('#metric-reports');
  ok('painel abre com 30 dias',await page.locator('.stats-bars i').count()===30);
  await page.click('#period-7');
  await page.click('#metric-measures');
  ok('período recalcula punições',await page.innerText('#metric-measures strong')==='6');
  await page.click('#metric-appeals');
  ok('recursos sem dados',await page.locator('.stats-chart [role="status"]').isVisible());
  await page.click('#period-90');
  await page.click('#metric-reviews');
  const statsSize=page.viewportSize();
  await page.setViewportSize({width:360,height:740});
  await page.screenshot({path:OUT+'/stats.png'});
  ok('estatísticas cabem no celular',await page.locator('.stats-modal .mbody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.click('.stats-chart summary');
  ok('90 dias acessíveis',await page.locator('.stats-chart tbody tr').count()===90);
  await page.setViewportSize(statsSize);
  await page.keyboard.press('Escape');
  await page.click('[data-act="appeal-queue"]');
  await page.click('[data-act="appeal-open"]');
  await page.selectOption('#appeal-choice','accept');
  await page.fill('#appeal-note','Revisado pela equipe');
  const appealSize=page.viewportSize();
  await page.setViewportSize({width:360,height:740});
  await page.screenshot({path:OUT+'/appeal.png'});
  ok('recurso cabe no celular',await page.locator('.appeals-modal .mbody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.setViewportSize(appealSize);
  page.once('dialog',d=>d.accept());
  await page.click('.appeals-modal [data-act="modal-submit"]');
  await page.waitForSelector('.appeals-modal .report-list article');
  ok('decisão aparece no histórico',world.review.accepted && (await page.innerText('.appeals-modal')).includes('Revisado pela equipe'));
  await page.keyboard.press('Escape');
  await page.click('[data-act="reports"]');
  await page.waitForSelector('.report-list article');
  ok('fila preserva texto sem injetar HTML',(await page.innerText('.report-list')).includes('<b>seguro</b>'));
  world.manyReports=true;
  await page.click('[data-act="report-tab"][data-mode="0"]');
  await page.click('[data-act="report-next"]');
  await page.waitForSelector('[data-act="report-prev"]');
  await page.waitForSelector('.report-list article');
  ok('última página da fila',await page.locator('.report-list article').count()===1);
  await page.click('[data-act="report-prev"]');
  await page.waitForSelector('[data-act="report-next"]');
  ok('retorna à primeira página da fila',await page.locator('.report-list article').count()===30);
  world.manyReports=false;
  await page.click('[data-act="report-tab"][data-mode="0"]');
  await page.waitForSelector('.report-list article');
  const reportSize=page.viewportSize();
  await page.setViewportSize({width:360,height:740});
  await page.screenshot({path:OUT+'/reports.png'});
  ok('fila cabe no celular',await page.locator('.report-list').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.setViewportSize(reportSize);
  await page.click('[data-act="report-review"]');
  await page.selectOption('#decision','dismissed');
  await page.fill('#report-note','Revisado');
  await page.click('.report-form [data-act="modal-submit"]');
  await page.waitForSelector('.report-list [role="status"]');
  await page.click('[data-act="report-tab"][data-mode="1"]');
  await page.waitForSelector('.report-list article');
  ok('decisão na fila concluída',world.report.decision==='dismissed' && (await page.innerText('.report-list')).includes('Revisado'));
  await page.keyboard.press('Escape');
  await page.click('#mc-warn');
  await page.waitForSelector('.mc-list .mnote');
  ok('central abre pelo menu e filtra advertidos',await page.getAttribute('#mc-warn','aria-pressed')==='true');
  await page.keyboard.press('Escape');
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await page.waitForSelector('.server-settings-page');
  const settingsBounds = await page.locator('.server-settings-page').boundingBox();
  ok('configurações do servidor ocupam a página inteira', !!settingsBounds && settingsBounds.x <= 1 && settingsBounds.y <= 1 && Math.abs(settingsBounds.width - (await page.evaluate(() => innerWidth))) < 2 && Math.abs(settingsBounds.height - (await page.evaluate(() => innerHeight))) < 2 && await page.locator('[data-section="overview"].active').count() === 1);
  await page.click('.server-settings-page [data-act="modal-close"]');
  await page.waitForSelector('.server-settings-page', { state: 'detached' });
  ok('fechar configurações retorna ao servidor e ao chat anterior', await page.locator('.x-main').count() === 1 && await page.locator('#msgs').count() === 1);
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await page.waitForSelector('.server-settings-page');
  const exitPrompt = page.locator('.server-exit-dialog[open]');
  const dirtyNotice = page.locator('.server-draft-status');
  const saveBar=page.locator('.server-settings-page-foot');
  ok('abrir configurações oculta barra de salvamento',!await saveBar.isVisible());
  ok('configurações sem edição não mostram aviso', !await dirtyNotice.isVisible());
  const beforeSettings = page.viewportSize();
  await page.setViewportSize({width:1366,height:610});
  await page.screenshot({path:OUT + '/server-home.png'});
  const openAdmin = name => page.click('[data-section="' + name + '"]');
  await openAdmin('invites');
  await page.waitForSelector('[data-invite-pick]');
  await page.fill('#invite-search','tester');
  ok('filtra por criador',await page.locator('[data-invite-pick]').count()===1);
  await page.click('#invite-results summary');
  ok('mostra horários de uso',await page.locator('#invite-results details').innerText().then(t=>t.includes('2026')));
  await page.check('[data-invite-pick]');
  await page.fill('#invite-search','');
  await page.selectOption('#invite-state','expired');
  ok('filtro limpa seleção',await page.isDisabled('[data-act="invite-batch"]'));
  await page.setViewportSize({width:375,height:812});
  await page.locator('[data-invite-pick]').first().check();
  await page.locator('[data-invite-pick]').last().check();
  await page.screenshot({path:OUT+'/invite-admin.png'});
  ok('convites cabem no celular',await page.locator('.server-settings-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  page.once('dialog',d=>d.dismiss());
  await page.click('[data-act="invite-batch"]');
  ok('cancelamento sem revogação',!world.batchInvites);
  page.once('dialog',d=>d.accept());
  await page.click('[data-act="invite-batch"]');
  await page.waitForSelector('#invite-results .mnote');
  ok('revogação em lote',world.batchInvites?.p_codes.length===2);
  await page.selectOption('#invite-state','');
  await page.setViewportSize({width:1366,height:610});
  await page.click('[data-act="invite-revoke"]');
  await page.click('[data-act="invite-cancel-revoke"]');
  ok('cancelar mantém o convite', !world.revoked);
  await page.click('[data-act="invite-revoke"]');
  await page.click('[data-act="invite-revoke"]');
  await page.waitForFunction(() => document.querySelector('.server-settings-content').textContent.includes('Nenhum convite'));
  ok('revogação envia servidor e código', world.revoked?.p_server === srvId && world.revoked.p_code === 'Ab23Cd456');
  await openAdmin('ownership');
  await page.selectOption('#owner-target','u2');
  await page.click('[data-act="transfer-owner"]');
  ok('transferência exige o nome correto', !world.transfer && await page.locator('.server-settings-page .merr').isVisible());
  await page.fill('#owner-confirm','Clube do Teste');
  page.once('dialog', d => d.accept());
  await page.click('[data-act="transfer-owner"]');
  await page.waitForFunction(() => document.querySelector('.server-settings-page .merr') && !document.querySelector('[data-act="transfer-owner"]').disabled);
  ok('recusa preserva a propriedade e envia somente o destinatário escolhido', world.transfer?.p_member === 'u2' && world.transfer.p_server === srvId && world.transfer.p_confirm_name === 'Clube do Teste');
  await openAdmin('overview');
  await page.setViewportSize(beforeSettings);
  await page.fill('#mf-name','W'.repeat(40));
  for (const width of [320,390,768,1024,1366]) {
    await page.setViewportSize({width,height:width === 1366 ? 610 : 812});
    for (const section of ['appearance','community','guide','directory','emotes','hooks','bots','members','invites','permissions','ownership','danger','overview']) {
      await openAdmin(section);
      await page.waitForSelector('.server-settings-content[data-current="'+section+'"]',{timeout:5000});
      if(section==='directory') await page.waitForSelector('.directory-item',{timeout:5000});
      if(section==='bots') await page.waitForSelector('.bot-editor',{timeout:5000});
      if(process.env.SHIQI_VISUAL && (width===320 || width===1366))
        await page.screenshot({path:OUT+'/review-'+width+'-'+section+'.png'});
      ok(width + 'px ' + section + ' sem texto fora do botão ou do painel', await page.evaluate(() =>
        [...document.querySelectorAll('.server-settings-content,.server-settings-preview,.server-settings-page button')]
          .filter(node => node.clientWidth && !node.classList.contains('mtog')).every(node =>
            node.scrollWidth <= node.clientWidth + 2 && (node.tagName !== 'BUTTON' || node.scrollHeight <= node.clientHeight + 2))));
    }
  }
  await page.setViewportSize(beforeSettings);
  await page.fill('#mf-name', 'Alteração local');
  const settingsTab = section => page.click('[data-act="server-settings-tab"][data-section="' + section + '"]');
  await settingsTab('guide');
  await page.selectOption('[data-guide="verification"]','3');
  await page.click('[data-act="verification-save"]');
  await page.waitForFunction(()=>document.querySelector('.server-settings-content').innerText.includes('Verificação de novos membros · Alto'),null,{timeout:5000});
  ok('salva nível alto',world.verification[roleServerId].level===3);
  await page.fill('[data-guide="policy"]','Respeito');
  page.once('dialog',d=>d.accept());
  await page.click('[data-act="rules-publish"]');
  await page.waitForSelector('[data-act="rules-off"]',{timeout:5000});
  ok('regras publicadas',world.policies[roleServerId].text==='Respeito');
  page.once('dialog',d=>d.accept());
  await page.click('[data-act="rules-off"]');
  await page.waitForSelector('[data-act="rules-off"]',{state:'detached',timeout:5000});
  ok('aceite desativado',world.policies[roleServerId]===null);
  await page.selectOption('[data-guide="rules"]',firstText.id);
  await page.selectOption('[data-guide="news"]',firstText.id);
  await page.fill('[data-guide="welcome"]','<img> Olá!');
  ok('prévia de boas-vindas trata texto literal',!await page.locator('.welcome-sample img').count() && (await page.innerText('.welcome-sample')).includes('<img> Olá!'));
  await page.fill('[data-guide="welcome"]','Bem-vindos!');
  await page.selectOption('[data-guide="start"]',firstText.id);
  ok('prévia acompanha canal', (await page.innerText('.welcome-sample')).includes('#'+firstText.name));
  await page.fill('[data-guide="policy"]','Regras em edição');
  await page.selectOption('[data-guide="verification"]','2');
  await page.click('[data-act="guide-save"]');
  await page.waitForSelector('[data-act="guide-off"]',{timeout:5000});
  ok('salvar boas-vindas preserva regras e verificação pendentes',await page.inputValue('[data-guide="policy"]')==='Regras em edição' && await page.inputValue('[data-guide="verification"]')==='2');
  await page.fill('[data-guide="policy"]','');
  await page.selectOption('[data-guide="verification"]','3');
  ok('salva mensagem e recomendação',world.guides[roleServerId].welcome==='Bem-vindos!' && world.guides[roleServerId].start===firstText.id);
  ok('ativar comunidade persiste canais',world.guides[roleServerId].rules===firstText.id && await page.inputValue('[data-guide="news"]')===firstText.id);
  await page.setViewportSize({width:360,height:740});
  await page.waitForFunction(()=>{const r=document.querySelector('.server-settings-tab.active').getBoundingClientRect();return r.x>=0 && r.right<=innerWidth},null,{timeout:5000});
  await page.locator('.welcome-sample').scrollIntoViewIfNeeded();
  await page.screenshot({path:OUT+'/community-mobile.png'});
  ok('comunidade cabe no celular',await page.locator('.server-settings-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await page.click('[data-act="guide-off"]');
  await page.waitForSelector('[data-act="guide-off"]',{state:'detached',timeout:5000});
  ok('desativar comunidade remove atalhos', world.guides[roleServerId]===null);
  await page.setViewportSize(beforeSettings);
  await settingsTab('directory');
  await page.waitForSelector('.directory-item',{timeout:5000});
  await page.click('.directory-more[data-key="agenda"]');
  ok('agenda explica horário e mensagem', (await page.innerText('.app-directory')).includes('horário de Brasília') && (await page.innerText('.directory-detail')).includes('Mensagem antes da agenda'));
  await page.selectOption('[data-directory-filter]','Jogos');
  await page.fill('[data-directory-query]','xyz');
  ok('busca sem apps',await page.isVisible('[data-directory-empty]'));
  await page.fill('[data-directory-query]','grupo');
  await page.click('.directory-more[data-key="team"]');
  await page.selectOption('[data-directory-channel]',firstText.id);
  await page.setViewportSize({width:360,height:740});
  ok('diretório cabe no celular',await page.locator('.server-settings-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await page.screenshot({path:OUT+'/directory.png'});
  await page.click('[data-act="directory-install"]');
  await page.waitForSelector('.directory-item[data-installed="true"]',{timeout:5000});
  await page.selectOption('[data-directory-filter]','Instalados');
  await page.fill('[data-directory-query]','');
  ok('um app instalado',await page.locator('.directory-item:visible').count()===1 && world.apps.team.channel===firstText.id);
  await page.click('.directory-more[data-key="team"]');
  page.once('dialog',d=>d.accept());
  await page.click('[data-act="directory-remove"]');
  await page.waitForSelector('[data-directory-empty]:visible',{timeout:5000});
  ok('remoção do aplicativo',!world.apps.team);
  await page.setViewportSize(beforeSettings);
  await settingsTab('bots');
  await page.click('.bot-editor summary');
  await page.fill('[data-b-name]','Guia');
  await page.fill('[data-b-command]','!regras');
  await page.selectOption('[data-b-channel]',firstText.id);
  await page.fill('[data-b-reply]','Respeite a comunidade.');
  const botClick=op=>page.click('[data-act="bot-action"][data-op="'+op+'"]',{timeout:5000});
  await botClick('create');
  await botClick('enable');
  await page.waitForSelector('[data-op="pause"]',{timeout:5000});
  ok('bot ativo no canal escolhido',world.bot.enabled&&world.bot.channel===firstText.id);
  const botSize=page.viewportSize();
  await page.setViewportSize({width:375,height:812});
  await page.click('.srv-admin-row .bot-editor summary');
  await page.screenshot({path:OUT+'/bots.png'});
  ok('editor de bot cabe no celular',await page.locator('.server-settings-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await page.setViewportSize(botSize);
  await botClick('pause');
  await page.waitForSelector('[data-op="enable"]',{timeout:5000});
  ok('suspensão do bot',!world.bot.enabled);
  page.once('dialog',d=>d.accept());
  await botClick('delete');
  await page.waitForFunction(()=>!document.querySelector('[data-op="enable"]'));
  await settingsTab('hooks');
  await page.fill('#hook-name','Agenda');
  const hookClick=op=>page.click('[data-operation="'+op+'"]:enabled',{timeout:5000});
  await hookClick('create');
  await page.waitForSelector('.hook-secret',{timeout:5000});
  await page.click('[data-act="hook-hide"]');
  await hookClick('pause');
  await page.waitForSelector('[data-operation="resume"]',{timeout:5000});
  ok('webhook pausado e chave oculta',!world.hook.enabled && !(await page.locator('.hook-secret').count()));
  await hookClick('resume');
  page.once('dialog',d=>d.accept());
  await hookClick('rotate');
  await page.waitForSelector('.hook-secret',{timeout:5000});
  ok('troca chave',await page.innerText('.hook-secret')==='synthetic-rotate');
  await page.click('[data-act="hook-hide"]');
  const hookSize=page.viewportSize();
  await page.setViewportSize({width:375,height:812});
  await page.click('.hook-config summary');
  await page.selectOption('[data-hook-channel]',firstText.id);
  await page.selectOption('[data-hook-icon]','📅');
  await page.fill('[data-hook-name]','Agenda nova');
  await page.check('[data-hook-chat]');
  await page.setInputFiles('[data-hook-file]',{name:'avatar.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64')});
  await page.waitForSelector('.hook-preview img',{timeout:5000});
  ok('prévia do avatar cabe no celular',await page.locator('.server-settings-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  page.once('dialog',d=>d.accept());
  await hookClick('configure');
  await page.waitForSelector('[data-operation="configure"]:enabled',{state:'attached',timeout:5000});
  ok('configura ícone, nome e canal',world.hook.chat && world.hook.avatar?.startsWith('iVBOR') && world.hook.channel_id===firstText.id && world.hook.icon==='📅' && world.hook.name==='Agenda nova');
  await page.click('.srv-admin-row .hook-help:not(.hook-config) summary');
  ok('evento é texto e cabe no celular',await page.locator('.server-settings-content').evaluate(n=>n.innerText.includes('<img> teste')&&n.scrollWidth<=n.clientWidth+1));
  await page.screenshot({path:OUT+'/hooks.png'});
  await page.setViewportSize(hookSize);
  page.once('dialog',d=>d.accept());
  await hookClick('delete');
  await page.waitForFunction(()=>!document.querySelector('[data-operation="rotate"]'));
  await settingsTab('emotes');
  await page.waitForSelector('#emote-name');
  await page.fill('#emote-name','teste');
  await page.setInputFiles('#emote-file',{name:'grande.png',mimeType:'image/png',buffer:Buffer.alloc(131073)});
  ok('bloqueia arquivo acima de 128 KB',await page.locator('.server-settings-page .merr').innerText().then(t=>t.includes('128 KB')));
  await page.waitForSelector('.server-settings-content h4');
  for(const kind of ['emoji','sticker']){
    await page.fill('#emote-name','festa');
    await page.selectOption('#emote-kind',kind);
    await page.setInputFiles('#emote-file',{name:'teste.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64')});
    await page.waitForSelector('[data-act="emote-delete"][data-id="'+kind+'"]',{timeout:5000}).catch(async e=>{console.log(errors,await page.locator('.server-settings-page-main').innerText());throw e;});
  }
  ok('emoji e figurinha personalizados carregados',await page.locator('.srv-admin-row .server-emote').count()===2);
  const emSize=page.viewportSize();
  await page.setViewportSize({width:375,height:812});
  await page.screenshot({path:OUT+'/emotes.png'});
  ok('emojis cabem no celular',await page.locator('.server-settings-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await page.setViewportSize(emSize);
  page.once('dialog',d=>d.accept());
  await page.click('[data-act="emote-delete"][data-id="sticker"]');
  await page.waitForFunction(()=>document.querySelectorAll('.srv-admin-row .server-emote').length===1);
  await page.selectOption('#emote-kind','sticker');
  await page.fill('#emote-name','festa');
  await page.setInputFiles('#emote-file',{name:'teste.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==','base64')});
  await page.waitForSelector('[data-act="emote-delete"][data-id="sticker"]');
  await settingsTab('overview');
  await page.click('[data-tool="progression"]');
  ok('punições opcionais começam desligadas',await page.inputValue('#rule-mute_at')==='0' && await page.inputValue('#rule-ban_at')==='0');
  ok('reincidência desligada inicialmente',await page.inputValue('#rule-auto_every')==='0');
  await page.selectOption('#rule-auto_every','3');
  await page.selectOption('#rule-mute_at','2');
  await page.selectOption('#rule-ban_at','2');
  await page.click('.progression-modal [data-act="modal-submit"]');
  await page.waitForSelector('.progression-modal .merr');
  ok('limites iguais não são salvos',!world.rules);
  await page.selectOption('#rule-ban_at','4');
  ok("corrigir o limite limpa o erro",await page.locator(".progression-modal .merr").count()===0);
  const rulesSize=page.viewportSize();
  await page.setViewportSize({width:360,height:740});
  await page.screenshot({path:OUT+'/progression.png'});
  ok('regras cabem no celular',await page.locator('.progression-modal .mbody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.setViewportSize(rulesSize);
  page.once('dialog',d=>d.accept());
  await page.click('.progression-modal [data-act="modal-submit"]');
  await page.waitForSelector('.progression-modal',{state:'detached'});
  ok('salva limites por servidor',world.rules.mute_at===2 && world.rules.ban_at===4);
  await page.click('[data-tool="automod"]');
  await page.click('[data-act="am-new"]');
  await page.fill('#am-name','Divulgação');
  await page.fill('#am-terms','Oferta falsa');
  await page.selectOption('#am-links','allow');
  await page.fill('#am-domains','exemplo.com');
  await page.locator('.am-group summary').first().click();
  await page.locator('[data-am="channels"]').first().check();
  const amSize=page.viewportSize();
  await page.setViewportSize({width:360,height:740});
  await page.screenshot({path:OUT+'/automod.png'});
  ok('AutoMod cabe no celular',await page.locator('.am-modal .mbody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.click('.am-modal [data-act="modal-submit"]');
  await page.waitForSelector('[data-act="am-edit"]');
  ok('AutoMod salva canal e lista de permitidos',world.am[0].channels.length===1 && world.am[0].links==='allow' && world.am[0].domains[0]==='exemplo.com');
  await page.click('[data-act="am-edit"]');
  await page.fill('#am-name','Teste');
  await page.keyboard.press('Escape');
  ok('cancelamento preserva regra',world.am[0].name==='Divulgação');
  await page.click('[data-act="am-edit"]');
  await page.fill('#am-name','Editada');
  await page.fill('#am-domains','https://inválido');
  ok('editar domínio preserva nome exato',await page.inputValue('#am-name')==='Editada' && await page.inputValue('#am-domains')==='https://inválido');
  await page.selectOption('#am-links','off');
  await page.click('.am-modal [data-act="modal-submit"]');
  await page.waitForSelector('.am-row:has-text("Editada")');
  ok('AutoMod ignora campos ocultos ao desligar links',world.am[0].domains.length===0 && world.am[0].links==='off');
  await page.click('[data-act="am-toggle"]');
  await page.waitForSelector('.am-row:has-text("Pausada")');
  ok('AutoMod pausa a regra editada',!world.am[0].enabled && world.am[0].name==='Editada');
  await page.click('[data-act="am-toggle"]');
  await page.waitForSelector('.am-row:has-text("Ativa")');
  page.once('dialog',d=>d.accept());
  await page.click('[data-act="am-delete"]');
  await page.waitForSelector('.am-row',{state:'detached'});
  ok('AutoMod exclui após confirmação',world.am.length===0);
  await page.setViewportSize(amSize);
  await page.keyboard.press('Escape');
  await page.click('[data-tool="progression"]');
  await page.waitForSelector('#rule-auto_every');
  ok('reincidência persiste com limites manuais',await page.inputValue('#rule-auto_every')==='3' && world.rules.mute_at===2);
  await page.keyboard.press('Escape');
  const guardButton=page.locator('[data-tool="guard"]');
  await guardButton.click();
  await page.click('[data-rule="links"]');
  await page.keyboard.press('Escape');
  ok('cancelar proteção não grava a mudança',world.guard.links);
  await guardButton.click();
  await page.click('[data-rule="mentions"]');
  await page.click('[data-rule="pause"]');
  const guardViewport=page.viewportSize();
  await page.setViewportSize({width:360,height:760});
  await page.screenshot({path:OUT+'/guard.png'});
  ok('proteção cabe no celular',await page.locator('.guard-modal .mbody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.setViewportSize(guardViewport);
  await page.click('.guard-modal [data-act="modal-submit"]');
  await page.waitForSelector('.guard-modal',{state:'detached'});
  ok('salvar proteção altera apenas as escolhas',world.guard.pause && !world.guard.mentions && world.guard.links && world.guard.surge);
  await page.click('[data-tool="moderation-center"]');
  await page.fill('#center-query','inexistente');
  await page.waitForSelector('.mc-list .mnote');
  await page.fill('#center-query','marina');
  await page.click('[data-act="center-member"][data-id="u2"]');
  await page.selectOption('#mod-kind','mute');
  await page.fill('#mod-reason','Teste da central');
  await page.selectOption('#mod-duration','60');
  world.rejectMeasure=true;
  page.once('dialog',d=>d.accept());
  await page.click('.moderation-modal [data-act="modal-submit"]');
  await page.waitForSelector('.moderation-modal .merr');
  ok('falha mantém medida, duração e motivo',await page.inputValue('#mod-kind')==='mute' && await page.isVisible('#mod-period') && await page.inputValue('#mod-duration')==='60' && await page.inputValue('#mod-reason')==='Teste da central');
  page.once('dialog',d=>d.accept());
  await page.click('.moderation-modal [data-act="modal-submit"]');
  await page.waitForSelector('.mod-panel article');
  await page.keyboard.press('Escape');
  await page.click('#mc-active');
  await page.waitForSelector('.mc-active');
  ok('central preserva busca e mostra silenciamento',await page.inputValue('#center-query')==='marina');
  await page.setViewportSize({width:360,height:740});
  await page.screenshot({path:OUT+'/center-mobile.png'});
  ok('central cabe no celular',await page.locator('.mc-modal .mbody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.setViewportSize(guardViewport);
  await page.click('.mc-list [data-id="u2"]');
  await page.selectOption('#mod-kind','unmute');
  await page.fill('#mod-reason','Remoção pela central');
  page.once('dialog',d=>d.accept());
  await page.click('.moderation-modal [data-act="modal-submit"]');
  await page.waitForFunction(()=>document.querySelector('.mod-panel article p')?.textContent==='Remoção pela central');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.mc-list .mnote');
  ok('remoção atualiza a lista de ativos',await page.getAttribute('#mc-active','aria-pressed')==='true');
  await page.keyboard.press('Escape');
  ok('central devolve foco e mantém rascunho',await page.evaluate(()=>document.activeElement.dataset.tool==='moderation-center' && document.querySelector('#mf-name').value==='Alteração local'));
  await settingsTab('members');
  await page.click('[data-member="u2"] [data-tool="moderation"]');
  for(const measure of ['warn','mute','unmute']){
    await page.selectOption('#mod-kind',measure);
    await page.fill('#mod-reason','Teste '+measure);
    if(measure==='mute') await page.screenshot({path:OUT+'/moderation.png'});
    page.once('dialog',dialog=>dialog.accept());
    await page.click('.moderation-modal [data-act="modal-submit"]');
    await page.waitForFunction(value=>document.querySelector('.mod-panel article p')?.textContent==='Teste '+value,measure,{timeout:5000});
    ok('moderação '+measure,world.cases[0].action===measure);
  }
  await page.keyboard.press('Escape');
  const memberRow=page.locator('[data-member="u2"]');
  for(const nick of ['Apelido local','']){
    await memberRow.locator('[data-act="members-nick"]').click();
    await page.fill('#member-nick',nick);
    await page.click('[data-act="members-save"]');
    await page.waitForSelector('#member-nick',{state:'detached',timeout:5000});
    ok('apelido local '+(nick?'salvo':'removido'),(await memberRow.innerText()).includes('Apelido local')===!!nick);
  }
  for(const action of ['add','remove']){
    await page.click('[data-act="members-start"]');
    await page.selectOption('#batch-role',role.id);
    ok('proprietário fora do lote',await page.locator('[data-pick="u1"]').count()===0);
    await page.check('[data-pick="u2"]');
    await page.fill('#member-query','Marina');
    ok('alterar busca limpa seleção',!(await page.isChecked('[data-pick="u2"]')));
    await page.fill('#member-query','');
    await page.check('[data-pick="u2"]');
    page.once('dialog',d=>d.accept());
    await page.click('[data-act="members-'+action+'"]');
    await page.waitForSelector('#batch-role',{state:'detached',timeout:5000});
    ok('cargo em lote '+action,world.serverMemberRoles.some(r=>r.user_id==='u2'&&r.role_id===role.id)===(action==='add'));
  }
  await page.selectOption("#member-sort","recent");
  ok("entrada recente primeiro", await page.locator("[data-member]").first().getAttribute("data-member")==="u2");
  await page.selectOption("#member-sort","rank");
  ok("proprietário primeiro na hierarquia", await page.locator("[data-member]").first().getAttribute("data-member")==="u1");
  await page.selectOption("#member-role","none");
  ok("filtro sem cargo adicional", await page.locator('[data-member="u2"]').isVisible());
  await page.selectOption("#member-role","");
  await page.fill('#member-query', 'xyz-inexistente');
  ok('busca de membros mostra lista vazia', await page.locator('.srv-admin-empty').isVisible());
  await page.fill('#member-query', '');
  ok('limpar a pesquisa recupera os membros', await page.locator('[data-member]:visible').count() > 0);
  await page.selectOption('#member-role', role.id);
  ok('filtro por cargo oculta membros sem o cargo', await page.locator('[data-member="u2"]').isHidden());
  await page.selectOption('#member-role', '');
  await page.click('[data-member="u2"] [data-tool="server-member-roles"]');
  await page.waitForSelector('.server-member-role');
  await page.keyboard.press('Escape');
  ok('proprietário não pode se expulsar ou banir', await page.locator('[data-member="u1"] [data-tool="mod"]').count() === 0);
  ok('filtros de membros têm a mesma altura', await page.evaluate(() =>
    Math.abs(document.querySelector('#member-role').offsetHeight - document.querySelector('#member-query').offsetHeight) <= 1));
  const originalViewport = page.viewportSize();
  await page.screenshot({ path: OUT + '/server-members.png' });
  await page.setViewportSize({width: 375, height: 812});
  await page.screenshot({ path: OUT + '/server-members-mobile.png' });
  ok('gestão de membros cabe no celular', await page.locator('.server-settings-content').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.click('[data-act="members-start"]');
  await page.selectOption('#batch-role',role.id);
  await page.check('[data-pick="u2"]');
  await page.screenshot({path:OUT+'/member-batch-mobile.png'});
  ok('lote cabe no celular',await page.locator('.server-settings-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  page.once('dialog',d=>d.dismiss());
  await page.click('[data-act="members-add"]');
  ok('cancelar confirmação preserva seleção sem gravar',await page.isChecked('[data-pick="u2"]')&&!world.serverMemberRoles.some(r=>r.role_id===role.id&&r.user_id==='u2'));
  await page.click('[data-act="members-cancel"]');
  await memberRow.locator('[data-act="members-nick"]').click();
  await page.fill('#member-nick','Teste local');
  ok('editor de apelido cabe no celular',await page.locator('.server-settings-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.click('[data-act="members-cancel"]');
  await page.setViewportSize(originalViewport);
  await settingsTab('permissions');
  world.bans.push({user_id:'u-test', display_name:'Pessoa de teste', username:'teste'});
  for (const tool of ['channel-permissions', 'server-roles', 'audit-log', 'bans']) {
    await page.locator('[data-tool="' + tool + '"]').first().click();
    await page.waitForSelector('.settings-underlay[inert] + .mback');
    if(tool==='audit-log') await page.waitForSelector('.server-audit-entry');
    if(tool==='bans') await page.waitForSelector('#ban-query');
    await page.setViewportSize({width:360,height:760});
    if (tool==='server-roles') ok('nome do cargo Moderador cabe em uma linha no celular',await page.locator('.server-role-info b').evaluateAll(els=>{
      const label=els.find(el=>el.textContent==='Moderador');
      return !!label && label.clientHeight<=parseFloat(getComputedStyle(label).fontSize)*1.8;
    }));
    await page.screenshot({path:OUT+'/admin-'+tool+'.png'});
    ok(tool+' sem rolagem horizontal em 360px',await page.locator('.mback .mbody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.setViewportSize(originalViewport);
    if (tool === 'bans') {
      await page.fill('#ban-query', 'outra pessoa');
      ok('busca de banidos filtra a lista', await page.locator('.ban-empty').isVisible());
      await page.fill('#ban-query', 'teste');
      await page.click('[data-act="unban"]');
      await page.click('[data-act="cancel-unban"]');
      ok('cancelar desbanimento mantém a pessoa na lista', world.bans.some(b => b.user_id === 'u-test'));
      await page.click('[data-act="unban"]');
      await page.click('[data-act="unban"]');
      await page.waitForSelector('#ban-query', {state:'detached'});
      ok('confirmação remove o banimento fictício', !world.bans.some(b => b.user_id === 'u-test'));
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('.settings-underlay', {state:'detached'});
    ok(tool + ' devolve o foco ao botão', await page.evaluate(() => document.activeElement.dataset.tool) === tool);
    ok(tool + ' volta para a seção de origem', await page.locator('[data-section="permissions"].active').isVisible());
  }
  await settingsTab('overview');
  ok('ferramentas preservam o rascunho', await page.inputValue('#mf-name') === 'Alteração local');
  ok('editar sinaliza alterações pendentes', await dirtyNotice.isVisible() && await saveBar.isVisible());
  await page.keyboard.press('Escape');
  await exitPrompt.waitFor({timeout: 4000});
  ok('Esc protege a edição e foca a opção segura', await exitPrompt.locator('[value="keep"]').evaluate(b => document.activeElement === b));
  await page.screenshot({path: OUT + '/server-draft.png'});
  await page.keyboard.press('Escape');
  await exitPrompt.waitFor({state:'detached'});
  ok('Esc na confirmação preserva o formulário', await page.inputValue('#mf-name') === 'Alteração local');
  await page.setViewportSize({width:320,height:680});
  ok('controle de visibilidade não espreme a descrição no celular', await page.locator('.server-settings-visibility').evaluate(row => {
    const button = row.querySelector('button');
    return row.scrollWidth <= row.clientWidth + 1 && button.offsetWidth < row.clientWidth / 3 &&
      button.getAttribute('aria-label') === 'Servidor público';
  }));
  await page.click('.server-settings-page-foot [data-act="modal-close"]');
  await exitPrompt.waitFor();
  await page.screenshot({path: OUT + '/server-draft-mobile.png'});
  ok('confirmação e rodapé cabem em 320px', await page.evaluate(() =>
    [...document.querySelectorAll('.server-exit-dialog, .server-settings-page-foot, .server-exit-dialog button, .server-settings-page-foot button')].every(e =>
      e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth + 1)));
  await exitPrompt.locator('[value="keep"]').click();
  await page.setViewportSize(desktop);
  ok('continuar editando mantém o rascunho', await page.inputValue('#mf-name') === 'Alteração local');
  await page.fill('#mf-name', 'Clube do Teste');
  ok('reverter o campo oculta o aviso e a barra', !await dirtyNotice.isVisible() && !await saveBar.isVisible());
  await page.click('[data-act="server-settings-public"]');
  await page.click('.server-settings-back');
  await exitPrompt.locator('[value="discard"]').click();
  await page.waitForSelector('.server-settings-page', {state: 'detached'});
  ok('descartar volta ao chat sem salvar', world.serverSettingsCalls.length === 0 && await page.locator('#msgs').isVisible());
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await page.waitForSelector('#mf-name');
  await page.fill('#mf-name', 'Nome temporário');
  await page.fill('#mf-description', 'Descrição temporária');
  ok('prévia do servidor acompanha nome e descrição antes de salvar', await page.locator('.server-preview-identity b').innerText() === 'Nome temporário' && await page.locator('.server-preview-description').innerText() === 'Descrição temporária');
  await page.click('[data-act="server-settings-reset"]');
  ok('redefinir oculta a barra', !await saveBar.isVisible());
  ok('Redefinir restaura o estado original sem chamar o backend', await page.inputValue('#mf-name') === 'Clube do Teste' && world.serverSettingsCalls.length === 0 && await page.locator('.server-preview-identity b').innerText() === 'Clube do Teste');
  await page.fill('#mf-name', 'Clube do Teste Atualizado');
  await page.fill('#mf-description', 'Uma comunidade para jogar e conversar.');
  await page.click('[data-act="server-settings-tab"][data-section="appearance"]');
  await page.locator('#mf-server-accent').fill('#6655cc');
  await page.locator('#mf-server-gradient-start').fill('#d9cdf2');
  await page.locator('#mf-server-gradient-end').fill('#7766dd');
  for (const file of ['../vercel.json','../site/vercel.json']) {
    const img = require(file).headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value.match(/img-src [^;]+/)[0];
    ok('política de imagens aceita prévias locais em ' + file, img.split(' ').includes('blob:'));
  }
  await page.setViewportSize({width:375,height:812});
  await page.screenshot({path:OUT + '/server-upload-mobile.png'});
  await page.setViewportSize(beforeSettings);
  await page.screenshot({path:OUT + '/server-appearance.png'});
  const settingsUploadStart=storageCalls.length;
  await page.locator('[data-server-asset="icon"]').setInputFiles({ name: 'server-icon.png', mimeType: 'image/png', buffer: serverPng });
  await page.waitForFunction(() => document.querySelector('.server-preview-icon img') && document.querySelector('.server-preview-icon img').src.startsWith('blob:'));
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Ícone enviado'));
  world.rejectImage=true;
  await page.locator('[data-server-asset="banner"]').setInputFiles({name:'server-banner.png',mimeType:'image/png',buffer:serverPng});
  await page.waitForSelector('.server-settings-page .merr',{timeout:5000});
  ok('falha de permissão no banner é identificada',(await page.innerText('.server-settings-page .merr')).includes('Envio não autorizado'));
  await page.locator('[data-server-asset="banner"]').setInputFiles({ name: 'server-banner.png', mimeType: 'image/png', buffer: serverPng });
  await page.waitForFunction(() => document.querySelector('.server-preview-banner')?.getAttribute('style').includes('blob:'));
  ok('gradiente continua atualizado na prévia mesmo com banner selecionado', await page.locator('.server-profile-preview-gradient').getAttribute('style').then((x) => x.includes('#d9cdf2') && x.includes('#7766dd')));
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Banner enviado'));
  ok('reenviar banner remove alerta anterior',!await page.locator('.server-settings-page .merr').count());
  const decoded = await page.evaluate(async () => {
    const images = [...document.querySelectorAll('.server-asset-thumb img,.server-preview-icon img')];
    const banner = new Image();
    banner.src = getComputedStyle(document.querySelector('.server-preview-banner')).backgroundImage.match(/blob:[^"]+/)[0];
    images.push(banner);
    await Promise.all(images.map(img => img.decode()));
    return images.length === 4 && images.every(img => img.naturalWidth > 0 && img.naturalHeight > 0);
  });
  ok('miniaturas, ícone e banner são decodificados sem salvar', decoded && !world.serverSettingsCalls.length);
  const deployedPolicy = require('../site/vercel.json').headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value;
  ok('política publicada permite exibir o arquivo local antes de salvar', await page.evaluate(async policy => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    document.body.append(frame);
    try {
      const doc = frame.contentDocument;
      const meta = doc.createElement('meta');
      meta.httpEquiv = 'Content-Security-Policy';
      meta.content = policy.match(/img-src [^;]+/)[0];
      doc.head.append(meta);
      const img = doc.createElement('img');
      doc.body.append(img);
      img.src = document.querySelector('.server-preview-icon img').src;
      await img.decode();
      return img.naturalWidth > 0;
    } finally { frame.remove(); }
  }, deployedPolicy));
  ok('ícone e banner reais carregam imediatamente na prévia antes de salvar', storageCalls.slice(settingsUploadStart).filter((x) => x[1].includes('/server-assets/')).length === 2 && await page.locator('.server-preview-icon img').count() === 1);
  await page.click('[data-act="server-settings-tab"][data-section="community"]');
  for (const [field, limit, size] of [['tags', 12, 32], ['games', 20, 48]]) {
    const input = '#mf-server-' + field;
    for (const value of [Array.from({length: limit + 1}, (_, i) => 'Item ' + i).join(', '), 'a'.repeat(size + 1)]) {
      await page.fill(input, value);
      await page.click('.server-settings-page [data-act="modal-submit"]');
      ok(field + ' inválido fica intacto e sem envio', world.serverSettingsCalls.length === 0 &&
        await page.inputValue(input) === value && (await page.innerText('.server-settings-page .merr')).includes(String(limit)));
    }
    const full = Array.from({length: limit}, (_, i) => String(i).padStart(size, 'x')).join(', ');
    await page.fill(input, full);
    ok(field + ' aceita o limite completo', await page.inputValue(input) === full);
    await page.fill(input, '');
  }
  await page.fill('#mf-server-tags', 'Amizade, Competitivo');
  await page.fill('#mf-server-games', 'Minecraft, Valorant');
  ok('prévia dinâmica reflete características e jogos selecionados', await page.locator('.server-preview-tags span').count() === 2 && await page.locator('.server-preview-games span').count() === 2);
  await page.click('[data-act="server-settings-public"]');
  await page.click('.server-settings-page [data-act="modal-submit"]');
  await page.waitForSelector('.server-settings-page', { state: 'detached' });
  const savedServer = world.servers.find((x) => x.id === srvId);
  ok('perfil completo é salvo numa única RPC e persiste todos os campos', world.serverSettingsCalls.length === 1 && world.serverSettingsCalls[0].p_name === 'Clube do Teste Atualizado' && world.serverSettingsCalls[0].p_description === 'Uma comunidade para jogar e conversar.' && world.serverSettingsCalls[0].p_is_public === false && savedServer.description === 'Uma comunidade para jogar e conversar.' && savedServer.tags.join(',') === 'Amizade,Competitivo' && savedServer.games.join(',') === 'Minecraft,Valorant' && savedServer.accent_color === '#6655cc' && savedServer.icon_path && savedServer.banner_path);
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await settingsTab('appearance');
  ok('aparência sem edição não mostra ações', !await saveBar.isVisible());
  let releaseBanner;
  world.holdBanner=new Promise(resolve=>{releaseBanner=resolve;});
  await page.setInputFiles('[data-server-asset="banner"]',{name:'lento.png',mimeType:'image/png',buffer:serverPng});
  await page.click('.server-settings-page-foot [data-act="modal-submit"]',{timeout:5000});
  await page.waitForSelector('.server-settings-page-foot [data-act="modal-submit"]:disabled',{timeout:5000});
  ok('salvar durante envio aguarda sem erro',world.serverSettingsCalls.length===1 && !await page.locator('.server-settings-page .merr').count() && (await saveBar.innerText()).includes('Enviando'));
  releaseBanner();
  await page.waitForSelector('.server-settings-page',{state:'detached',timeout:5000});
  ok('um clique salva exatamente o novo banner',world.serverSettingsCalls.length===2 && world.bannerRequested.endsWith('/'+savedServer.banner_path));
  world.holdBanner=null;
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await page.waitForSelector('.server-settings-page');
  await page.click('[data-act="server-settings-tab"][data-section="community"]');
  ok('retornar às configurações recarrega os dados persistidos', await page.inputValue('#mf-server-tags') === 'Amizade, Competitivo' && await page.inputValue('#mf-server-games') === 'Minecraft, Valorant');
  await page.click('[data-act="server-settings-tab"][data-section="overview"]');
  await page.fill('#mf-name', 'Rascunho preservado após erro');
  world.failProfileSave = true;
  await page.click('.server-settings-page [data-act="modal-submit"]');
  await page.waitForSelector('.server-settings-page .merr');
  await page.keyboard.press('Escape');
  await exitPrompt.locator('[value="keep"]').click();
  ok('falha do backend preserva rascunho e prévia local', await page.inputValue('#mf-name') === 'Rascunho preservado após erro' && await page.locator('.server-preview-identity b').innerText() === 'Rascunho preservado após erro' && world.servers.find((x) => x.id === srvId).name === 'Clube do Teste Atualizado');
  world.failProfileSave = false;
  await page.click('[data-act="server-settings-reset"]');
  await page.evaluate(() => {
    const nav = document.querySelector('.server-settings-nav');
    const content = document.querySelector('.server-settings-content');
    const preview = document.querySelector('.server-settings-preview');
    for (let i=0;i<24;i++) {
      const button=document.createElement('button'); button.className='server-settings-tab'; button.textContent='Região '+i; nav.append(button);
      const row=document.createElement('p'); row.textContent='Conteúdo de teste '+i; row.style.padding='16px'; content.append(row);
      const card=document.createElement('p'); card.textContent='Prévia de teste '+i; card.style.padding='16px'; preview.append(card);
    }
    nav.scrollTop=0; content.scrollTop=0; preview.scrollTop=0;
  });
  const wheelTest = async (selector, otherSelectors, name) => {
    const selectors=[selector,...otherSelectors];
    const before=await page.evaluate((items)=>items.map((s)=>document.querySelector(s).scrollTop),selectors);
    const target = page.locator(selector);
    const box = await target.boundingBox();
    await page.mouse.move(box.x + box.width/2, box.y + box.height/2);
    await page.mouse.wheel(0, 420);
    await page.waitForTimeout(100);
    const after = await page.evaluate((items) => items.map((s) => document.querySelector(s).scrollTop), selectors);
    ok(name, after[0] > before[0] && after.slice(1).every((n, i) => n === before[i+1]));
  };
  await wheelTest('.server-settings-nav', ['.server-settings-content','.server-settings-preview'], 'roda do mouse move somente a navegação lateral das configurações');
  await wheelTest('.server-settings-content', ['.server-settings-nav','.server-settings-preview'], 'roda do mouse move somente o formulário central');
  await wheelTest('.server-settings-preview', ['.server-settings-nav','.server-settings-content'], 'roda do mouse move somente a prévia');
  await page.setViewportSize({ width: 390, height: 844 });
  ok('configurações mantêm navegação e painéis separados em resolução móvel', await page.locator('.server-settings-nav').evaluate((x) => getComputedStyle(x).overflowX === 'auto') && await page.locator('.server-settings-content').evaluate((x) => getComputedStyle(x).overflowY === 'auto') && await page.locator('.server-settings-preview').evaluate((x) => getComputedStyle(x).overflowY === 'auto'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press('Escape');
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await page.click('[data-act="server-settings-tab"][data-section="danger"]');
  await page.fill('#mf-confirm-server', 'nome incorreto');
  await page.click('.server-settings-page [data-act="modal-submit"]');
  ok('zona de perigo exige o nome exato e bloqueia confirmação inválida', world.serverDeletes.length === 0 && /nome do servidor/i.test(await page.textContent('.server-settings-page .merr')));
  await page.fill('#mf-confirm-server', savedServer.name);
  await settingsTab('overview');
  await settingsTab('danger');
  ok('trocar de aba limpa a confirmação', await page.inputValue('#mf-confirm-server') === '');
  world.blockDeletion = true;
  await page.fill('#mf-confirm-server', savedServer.name);
  await page.click('.server-settings-page [data-act="modal-submit"]');
  await page.waitForSelector('.server-settings-page .merr');
  ok('confirmação exata envia o servidor correto e respeita recusa simulada', world.deleteRequest?.p_server === srvId &&
    world.deleteRequest.p_confirm_name === savedServer.name && world.serverDeletes.length === 0);
  world.blockDeletion = false;
  await page.keyboard.press('Escape');
  // editar o próprio perfil
  await page.click('.ub-me');
  await page.waitForSelector('.upop');
  await page.click('.upop .pgrp [data-act="edit-profile"]');
  await page.waitForSelector('#perfroot .pwin');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(120);
  ok('editor no celular apresenta três painéis navegáveis horizontalmente', (await page.locator('#perfroot .pf-mobile-nav button').count()) === 3 && await page.evaluate(() => { const e = document.getElementById('pf-scroll'); return e.scrollWidth >= e.clientWidth * 2.9 && e.scrollHeight <= e.clientHeight + 2; }));
  await page.click('#perfroot .pf-mobile-nav [data-page="1"]');
  await page.waitForFunction(() => { const e = document.getElementById('pf-scroll'); return e.scrollLeft >= e.clientWidth * 0.8 && document.querySelector('.pf-mobile-nav [data-page="1"]').getAttribute('aria-selected') === 'true'; });
  ok('editor no celular navega para a prévia do perfil', true);
  await page.click('#perfroot .pf-mobile-nav [data-page="2"]');
  await page.waitForFunction(() => { const e = document.getElementById('pf-scroll'); return e.scrollLeft >= e.clientWidth * 1.8 && document.querySelector('.pf-mobile-nav [data-page="2"]').getAttribute('aria-selected') === 'true'; });
  ok('editor no celular navega para o mural', true);
  await page.click('#perfroot .pf-mobile-nav [data-page="0"]');
  await page.waitForFunction(() => document.getElementById('pf-scroll').scrollLeft < 8);
  await page.setViewportSize({ width: 1440, height: 900 });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.waitForTimeout(150);
  ok('editor de perfil abre com os blocos das fotos', /Placa de identificação/.test(await page.textContent('#perfroot')) && /Avatar e decorações/.test(await page.textContent('#perfroot')) && /Cor da faixa/.test(await page.textContent('#perfroot')) && /Efeitos de perfil e molduras/.test(await page.textContent('#perfroot')) && /Mural/.test(await page.textContent('#perfroot')) && /Membro desde/.test(await page.textContent('#perfroot')));
  ok('sem alterações não aparece a barra de salvar', (await page.locator('#perfroot .pf-save').count()) === 0);
  await page.screenshot({ path: OUT + '/3a-perfil.png' });
  // janelas de decoração, efeito, moldura e placa
  for (const [k, titulo] of [['decor', 'Mudar decoração de avatar'], ['effect', 'Alterar o efeito de perfil'], ['frame', 'Alterar moldura de perfil'], ['plate', 'Alterar placa de identificação']]) {
    await page.click(`#perfroot [data-pf="${k}"]`);
    await page.waitForSelector('#perfroot .pm.wide');
    ok('janela "' + titulo + '"', (await page.textContent('#perfroot .pm.wide')).includes(titulo));
    if (process.env.DBG) await page.screenshot({ path: OUT + '/dbg-' + k + '.png' });
    ok('inventário vazio informa como obter itens (' + k + ')', /Você ainda não possui itens desta categoria/.test(await page.textContent('#perfroot .pm')));
    if (k === 'decor') await page.screenshot({ path: OUT + '/3b-decoracao.png' });
    if (k === 'frame') await page.screenshot({ path: OUT + '/3c-moldura.png' });
    await page.click('#perfroot .pmf [data-pf="mclose"] >> nth=0');
  }
  // modo prévia do Turbo
  await page.click('#perfroot [data-pf="pvon"]');
  await page.click('#perfroot [data-pf="frame"]');
  await page.click('#perfroot .mgrid.sc .mit >> nth=1');
  ok('moldura cobre o perímetro inteiro da prévia',
    await page.locator('#perfroot .mpcard .pvfr').evaluate((frame) => {
      const a = frame.getBoundingClientRect(), b = frame.parentElement.getBoundingClientRect();
      return Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;
    }));
  await page.click('#perfroot .pmf [data-pf="mclose"] >> nth=0');
  await page.click('#perfroot [data-pf="decor"]');
  await page.click('#perfroot .mgrid.sc .mit >> nth=1');
  ok('aro da decoração encosta na foto', await page.locator('#perfroot .mpv .mpd').evaluate((decoration) => {
    const avatar = decoration.querySelector('.pav');
    const ring = decoration.querySelector('.rg');
    const diameter = (ring.offsetWidth - 2 * parseFloat(getComputedStyle(ring).borderLeftWidth));
    return Math.abs(diameter - avatar.offsetWidth) < 1;
  }));
  ok('prévia: item liberado com "Aplicar"', /Modo prévia/.test(await page.textContent('#perfroot .pm')) && (await page.locator('#perfroot .pmf [data-pf="mapply"]').count()) === 1);
  await page.click('#perfroot .pmf [data-pf="mapply"]');
  ok('prévia: decoração aparece no cartão', (await page.locator('#perfroot .pcard .mpd .ja').count()) > 0);
  await page.click('#perfroot .pf-save [data-pf="save"]');
  ok('prévia: salvar pede assinatura ou sair da prévia', /Assinar o Turbo/.test(await page.textContent('#perfroot')) && /Sair do modo prévia/.test(await page.textContent('#perfroot')));
  await page.screenshot({ path: OUT + '/3e-previa.png' });
  await page.click('#perfroot .pm [data-pf="pvoff"]');
  ok('sair da prévia tira os itens', (await page.locator('#perfroot .pcard .mpd .ja').count()) === 0 && (await page.locator('#perfroot .pf-save').count()) === 0);
  // cor da faixa
  await page.click('#perfroot [data-pf="picker"]');
  await page.fill('#phexi', '78BE9D');
  // A transição pode começar mais tarde em máquinas com carga alta.
  const colorApplied = await page.waitForFunction(() => {
    const banner = document.querySelector('#perfroot .pbn');
    return !!banner && getComputedStyle(banner).backgroundColor === 'rgb(120, 190, 157)';
  }, null, { timeout: 5000 });
  ok('seletor de cor muda a faixa do cartão', await colorApplied.jsonValue());
  await page.screenshot({ path: OUT + '/3d-cor.png' });
  // widgets (guardados no navegador)
  await page.click('#perfroot .pf-lh');
  await page.click('#perfroot [data-pf="widget"][data-k="w1"]');
  await page.fill('#pf-wg', 'Meu jogo de corrida');
  await page.click('#perfroot [data-pf="wgsave"]');
  ok('widget do mural guarda o texto', /Meu jogo de corrida/.test(await page.textContent('#perfroot .pwg')));
  await page.click('#perfroot [data-pf="tab"][data-k="act"]');
  ok('aba Atividade mostra a explicação', /publicação automática de jogos e músicas/.test(await page.textContent('#perfroot')));
  await page.click('#perfroot [data-pf="tab"][data-k="wish"]');
  ok('aba Lista de desejos vazia leva à Loja', /lista de desejos está vazia/.test(await page.textContent('#perfroot')));
  await page.click('#perfroot [data-pf="tab"][data-k="mural"]');
  // foto: enviar -> recortar -> aplicar -> salvar
  await page.click('#perfroot [data-pf="img"]');
  await page.waitForSelector('#perfroot .pimg');
  await page.screenshot({ path: OUT + '/3e-imagem.png' });
  await page.setInputFiles('#pf-file', { name: 'foto.png', mimeType: 'image/png', buffer: png });
  await page.waitForSelector('#pf-cv');
  ok('recorte abre com zoom e girar', (await page.locator('#pf-zoom').count()) === 1 && (await page.locator('[data-pf="rot"]').count()) === 1);
  await page.screenshot({ path: OUT + '/3f-recorte.png' });
  await page.click('#perfroot [data-pf="capply"]');
  await page.waitForSelector('#perfroot .pf-save');
  ok('depois de aplicar aparece "alterações não salvas"', /não salvas/.test(await page.textContent('#perfroot .pf-save')));
  await page.fill('#pf-bio', 'Minha bio de teste');
  await page.fill('#pf-status', 'Programando');
  await page.click('#perfroot [data-pf="save"]');
  await page.waitForFunction(() => { const e = document.querySelector('.ub-me .xav'); return !!e && /avatars/.test(e.getAttribute('style') || ''); }, null, { timeout: 6000 });
  ok('foto enviada ao Storage na pasta da pessoa e salva no perfil', storageCalls.some((c) => c[0] === 'POST' && /\/avatars\/u1\/\d+\.jpg$/.test(c[1])) && /^u1\/\d+\.jpg$/.test(world.profiles[0].avatar_path || ''));
  await page.locator('#perfroot .pf-save').waitFor({ state: 'hidden', timeout: 6000 });
  ok('salvar grava bio, status e cor no banco', world.profiles[0].bio === 'Minha bio de teste' && world.profiles[0].status_text === 'Programando' && world.profiles[0].accent.toLowerCase() === '#78be9d');
  await page.click('#perfroot [data-pf="close"]');
  ok('fechar o editor', (await page.locator('#perfroot .pwin').count()) === 0);
  // loja, missões e Turbo
  await page.click('.x-rail .rt.home');
  await page.click('.cn:has-text("Loja")');
  await page.waitForSelector('#lj .jhero');
  // A loja pode redesenhar o carrossel durante a carga. Verifique a imagem atual.
  await page.waitForFunction(() => {
    const img = document.querySelector('#lj .jtrack .shop-art');
    return img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0;
  }, null, { timeout: 8000 });
  ok('catálogo carrega arte original do produto', await page.locator('#lj .jtrack .shop-art').first().evaluate(async img => {
    await img.decode();
    return img.naturalWidth > 0 && img.naturalHeight > 0;
  }));
  ok('Loja abre em Destaques com faixa e carrossel', (await page.locator('#lj .jtrack .jt').count()) >= 4 && /Encontre seu estilo/.test(await page.textContent('#lj')));
  await page.screenshot({ path: OUT + '/4a-loja.png' });
  await page.click('.lj-h [data-lj="dd"][data-k="browse"]');
  await page.click('.jmenu [data-lj="browse"][data-type="frame"]');
  await page.waitForSelector('#lj .jside');
  ok('Navegar filtra por tipo (molduras)', (await page.locator('#lj .jt').count()) > 0 && /Tipo de item/.test(await page.textContent('#lj')));
  await page.screenshot({ path: OUT + '/4b-navegar.png' });
  const secondPage = page.locator('#lj [data-lj="page"][data-n="2"]').first();
  if (await secondPage.isVisible() && await secondPage.isEnabled()) await secondPage.click();
  await page.click('.lj-h [data-lj="tab"][data-k="points"]');
  await page.waitForSelector('#lj .jpt-hero');
  ok('Loja de Pontos mostra itens exclusivos', (await page.locator('#lj .jx').count()) >= 8);
  await page.screenshot({ path: OUT + '/4c-pontos.png' });
  await page.fill('#lj-q', 'lua');
  await page.waitForSelector('#lj-body .jt');
  ok('busca da loja filtra itens', (await page.locator('#lj-body .jt').count()) > 0 && /Resultados/.test(await page.textContent('#lj-body')));
  await page.fill('#lj-q', '');
  await page.click('.lj-h [data-lj="tab"][data-k="feat"]');
  await page.click('#lj .jt >> nth=0');
  await page.waitForSelector('.jmod');
  await page.click('.jmod [data-lj="wish"]');
  await page.click('.jmod [data-lj="closeitem"].jx2');
  ok('item abre em janela e entra na lista de desejos', (await page.evaluate(() => (JSON.parse(localStorage.getItem('sq.wish.u1') || '[]')).length)) === 1);
  await page.click('.cn:has-text("Missões")');
  await page.waitForSelector('#lj .jqg');
  ok('Missões lista os cartões', (await page.locator('#lj .jq').count()) >= 12);
  await page.screenshot({ path: OUT + '/4d-missoes.png' });
  await page.click('.cn:has-text("Turbo")');
  await page.waitForSelector('#lj .jp-hero');
  ok('Turbo mostra três planos e comparação com Básico, Turbo Básico e Turbo', /ESCOLHA SEU PLANO/.test(await page.textContent('#lj')) && (await page.locator('#lj .jplan').count()) === 3 && (await page.locator('#lj .jtr').first().locator('span').count()) === 4 && /Básico/.test(await page.textContent('#lj .jtab')) && /R\$ 24,99\/mês/.test(await page.textContent('#lj .jtab')));
  await page.screenshot({ path: OUT + '/4e-plus.png', fullPage: false });
  await page.evaluate(() => window.SQ_SET.open('gifts'));
  await page.waitForSelector('.sgift-card', { timeout: 5000 });
  ok('inventário de presentes mostra somente o presente confirmado e informa entrega automática', /Sakura Néon/.test(await page.textContent('.sgift-card')) && /Adicionado ao seu inventário/.test(await page.textContent('.sgift-card')) && /Marina Rocha/.test(await page.textContent('.sgift-card')));
  await page.keyboard.press('Escape');
  // celular: nenhuma tela pode ter rolagem horizontal
  for (const [w, h] of [[360, 740], [768, 1024]]) {
    await page.setViewportSize({ width: w, height: h });
    const wide = async (nome) => {
      await page.waitForTimeout(120);
      const o = await page.evaluate(() => { const d = document.documentElement; const bad = []; document.querySelectorAll('body *').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > window.innerWidth + 1) { let p = e.parentElement, clipped = false; while (p && p !== document.body) { p = p.parentElement; } if (bad.length < 8) bad.push((e.className || e.tagName) + ':' + Math.round(r.right)); } }); return [d.scrollWidth - window.innerWidth, bad.join(' | ')]; });
      await page.screenshot({ path: OUT + `/m${w}-${nome}.png` });
      ok(`${w}px: sem rolagem horizontal em ${nome}`, o[0] <= 0, String(o[0]));
    };
    const go = (t) => page.evaluate((t) => { const e = t ? [...document.querySelectorAll('.cn')].find((x) => x.textContent.includes(t)) : document.querySelector('.x-rail .rt.home'); if (e) e.click(); }, t);
    await go(''); await wide('Início');
    await go('Loja'); await wide('Loja');
    await go('Missões'); await wide('Missões');
    await go('Turbo'); await wide('Plus');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('.x-rail .rt[data-act="srv-open"] >> nth=0');
  await page.waitForSelector('#msg');
  for (const [w, h] of [[360, 740], [768, 1024]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    await page.screenshot({ path: OUT + `/m${w}-chat.png` });
    await page.evaluate(() => window.SQ_PERFIL.open());
    await page.waitForTimeout(250);
    await page.screenshot({ path: OUT + `/m${w}-perfil.png` });
    await page.evaluate(() => window.SQ_PERFIL.close());
    await page.evaluate(() => window.SQ_SET.open && window.SQ_SET.open());
    await page.waitForTimeout(250);
    await page.screenshot({ path: OUT + `/m${w}-config.png` });
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForSelector('#msg');
  // etapa 6: menção, imagem, busca, menções recebidas
  const c1 = world.channels[0].id;
  await page.fill('#msg', 'oi @tester tudo bem por aí?');
  await page.press('#msg', 'Enter');
  await page.waitForSelector('.mention.me', { timeout: 5000 });
  ok('menção ao próprio @usuário aparece destacada', true);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="attach"]')]);
  const uploadsBefore = storageCalls.length, messagesBefore = world.messages.length;
  const chatPhoto = { name: 'foto.png', mimeType: 'image/png', buffer: png };
  await fc.setFiles(chatPhoto);
  await page.waitForSelector('#image-draft img');
  ok('selecionar imagem não envia mensagem nem arquivo',world.messages.length===messagesBefore && storageCalls.length===uploadsBefore);
  await page.fill('#msg','Legenda preservada');
  await page.click('[data-act="remove-image"]');
  ok('remoção preserva a legenda',await page.inputValue('#msg')==='Legenda preservada' && !await page.locator('#image-draft img').count());
  await page.fill('#msg','');
  const attachChatPhoto = async () => {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'),page.click('[data-act="attach"]')]);
    await picker.setFiles(chatPhoto);
    await page.waitForSelector('#image-draft img');
  };
  await attachChatPhoto();
  await page.screenshot({path:OUT+'/chat-preview-desktop.png'});
  await page.press('#msg','Enter');
  await page.waitForSelector('.att img', { timeout: 6000 });
  const attachment = page.locator('#msgs .att[data-att-ready="1"]').last();
  await attachment.waitFor();
  ok('anexo sem legenda fica sem moldura e sem fundo', await attachment.evaluate((node) => {
    const bubble = getComputedStyle(node.closest('.bub'));
    return bubble.backgroundColor === 'rgba(0, 0, 0, 0)' && bubble.padding === '0px';
  }));
  ok('mídia no chat tem cantos suaves e sombra', await attachment.locator('img').evaluate((image) => {
    const style = getComputedStyle(image);
    return parseFloat(style.borderRadius) > 0 && style.boxShadow !== 'none';
  }));
  ok('mensagem de texto não tem contorno nem bolha', await page.locator('#msgs .msg-content .bub:not(.image-only)').first().evaluate((bubble) => {
    const style = getComputedStyle(bubble);
    return style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.borderTopWidth === '0px';
  }));
  await attachment.click({ button: 'right' });
  ok('clique direito no anexo oferece reações e ações da mensagem',
    await page.locator('#sq-context-menu [data-act="rx-pick"]').isVisible() &&
    await page.locator('#sq-context-menu [data-act="thread-open"]').isVisible() &&
    await page.locator('#msgs .mact').count() === 0);
  await page.keyboard.press('Escape');
  await attachment.click();
  await page.waitForSelector('.img-lb-photo');
  const close = page.locator('.img-lb-close');
  ok('ícone de fechar está centrado no círculo', await close.evaluate((button) => {
    const outer = button.getBoundingClientRect(), inner = button.querySelector('svg').getBoundingClientRect();
    return Math.abs(outer.left + outer.width / 2 - inner.left - inner.width / 2) < 1 &&
      Math.abs(outer.top + outer.height / 2 - inner.top - inner.height / 2) < 1;
  }));
  await page.locator('.img-lb-photo').hover();
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(() => document.querySelector('.img-lb-tools span').textContent === '115%');
  await page.mouse.wheel(0, 100);
  await page.waitForFunction(() => document.querySelector('.img-lb-tools span').textContent === '100%');
  ok('roda do mouse aproxima e afasta a imagem', true);
  await close.click();
  await page.locator('.img-lightbox').waitFor({ state: 'detached' });

  ok('imagem enviada ao Storage e aparece na mensagem', storageCalls.some((c) => c[0] === 'POST' && /\/attachments\/u1\/draft-[0-9a-f-]+\.jpg$/.test(c[1])) && world.messages.some((x) => /^u1\//.test(x.attachment_path || '') && x.attachment_sensitivity === 'none'));

  const chatViewport = page.viewportSize();
  await page.setViewportSize({width:375,height:800});
  await attachChatPhoto();
  await page.fill('#msg','Foto com legenda');
  await page.screenshot({path:OUT+'/chat-preview-mobile.png'});
  ok('anexo e botão de envio visíveis no celular',await page.locator('#send-btn').isVisible() && await page.locator('#image-draft').evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
  await page.click('#send-btn',{timeout:5000});
  await page.waitForSelector('#image-draft img',{state:'detached',timeout:8000});
  ok('botão envia uma única foto com legenda no celular',world.messages.filter(m=>m.content==='Foto com legenda' && m.attachment_path).length===1);
  const multiBefore = world.messages.length, multiUploadsBefore = storageCalls.length;
  const [multiPicker] = await Promise.all([page.waitForEvent('filechooser'),page.click('[data-act="attach"]')]);
  await multiPicker.setFiles(Array.from({length:6},(_,i)=>({...chatPhoto,name:'foto-'+i+'.png'})));
  await page.waitForFunction(()=>document.querySelectorAll('#image-draft img').length===5 && !document.querySelector('#send-btn').disabled);
  ok('limite cinco anexos sem upload automático',world.messages.length===multiBefore && storageCalls.length===multiUploadsBefore && (await page.locator('#image-draft').innerText()).includes('5/5'));
  await page.locator('#image-draft [data-act="remove-image"]').first().click();
  ok('remoção individual de anexo',await page.locator('#image-draft img').count()===4);
  const [replacement] = await Promise.all([page.waitForEvent('filechooser'),page.click('[data-act="attach"]')]);
  await replacement.setFiles(chatPhoto);
  await page.waitForFunction(()=>document.querySelectorAll('#image-draft img').length===5 && !document.querySelector('#send-btn').disabled);
  await page.fill('#msg','Cinco fotos com legenda');
  await page.click('#send-btn');
  await page.waitForSelector('#image-draft img',{state:'detached',timeout:15000});
  ok('cinco imagens em uma única mensagem',world.messages.length===multiBefore+1 && world.messages.some(m=>m.content==='Cinco fotos com legenda' && m.attachment_path && m.extra_attachments?.length===4));
  ok('galeria de cinco imagens',await page.locator('#msgs .chat-image-gallery .chat-gallery-item').count()===5);
  const galleryButtons=page.locator('#msgs .chat-image-gallery [data-act="image-open"]');
  await galleryButtons.nth(2).click();
  await page.waitForSelector('.img-lb-photo');
  ok('visualizador abre o terceiro anexo e mostra 3/5',await page.locator('.img-lb-count').innerText()==='3/5');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('.img-lb-count')?.textContent==='4/5');
  await page.click('#img-lb-next');
  await page.waitForFunction(()=>document.querySelector('.img-lb-count')?.textContent==='5/5');
  ok('navegação respeita fim da galeria',await page.locator('#img-lb-next').isDisabled());
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(()=>document.querySelector('.img-lb-count')?.textContent==='4/5');
  ok('zoom reinicia ao navegar',await page.locator('.img-lb-tools span').innerText()==='100%');
  ok('controles da galeria cabem em 375 px',await page.locator('.img-lb-nav').evaluate(el=>el.getBoundingClientRect().left>=0 && el.getBoundingClientRect().right<=document.querySelector('.img-lb-close').getBoundingClientRect().left));
  const touchGesture=async (x1,x2)=>{
    await page.locator('.img-lb-photo').evaluate((el,[a,b])=>{
      const touch=x=>new Touch({identifier:1,target:el,clientX:x,clientY:100});
      el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[touch(a)],changedTouches:[touch(a)]}));
      el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[touch(b)]}));
    },[x1,x2]);
  };
  await touchGesture(100,180);
  await page.waitForFunction(()=>document.querySelector('.img-lb-count')?.textContent==='3/5');
  ok('gesto horizontal navega entre anexos',true);
  await touchGesture(100,100);
  await touchGesture(100,100);
  await page.waitForFunction(()=>document.querySelector('.img-lb-tools span')?.textContent==='200%');
  await touchGesture(180,100);
  ok('gesto horizontal com zoom não troca anexo',await page.locator('.img-lb-count').innerText()==='3/5');
  await page.click('[data-act="image-zoom-reset"]');
  const [downloaded]=await Promise.all([page.waitForEvent('download'),page.click('#img-lb-download')]);
  ok('download individual com extensão segura',/^shiqi-imagem-[a-zA-Z0-9_-]+-3\.png$/.test(downloaded.suggestedFilename()) && !(await downloaded.failure()));
  for(const width of [320,390,768,1366]){
    await page.setViewportSize({width,height:800});
    ok('visualizador sem colisão de controles em '+width+' px',await page.locator('.img-lightbox').evaluate(el=>{
      const a=el.querySelector('.img-lb-download').getBoundingClientRect(), b=el.querySelector('.img-lb-nav').getBoundingClientRect(), c=el.querySelector('.img-lb-close').getBoundingClientRect(), d=el.querySelector('.img-lb-tools').getBoundingClientRect();
      return a.left>=0 && a.right<=b.left && b.right<=c.left && c.right<=innerWidth && d.left>=0 && d.right<=innerWidth;
    }));
  }
  await page.screenshot({path:OUT+'/chat-image-viewer-desktop.png'});
  await page.setViewportSize({width:375,height:800});
  await page.screenshot({path:OUT+'/chat-image-viewer-mobile.png'});
  await page.keyboard.press('Escape');
  await page.locator('.img-lightbox').waitFor({state:'detached'});
  ok('foco volta ao anexo aberto',await galleryButtons.nth(2).evaluate(el=>document.activeElement===el));

  const retryBefore = world.messages.length;
  await attachChatPhoto();
  await page.fill('#msg','Teste de confirmação perdida');
  await page.click('#send-btn');
  await page.waitForSelector('#image-draft img',{state:'detached',timeout:15000});
  ok('resposta perdida recupera mensagem pelo token sem duplicar',world.messages.length===retryBefore+1 && world.messages.filter(m=>m.content==='Teste de confirmação perdida' && m.attachment_send_id).length===1);
  await page.setViewportSize(chatViewport);
  // As preferências do destinatário borram conteúdo classificado; revelar é uma ação explícita.
  const graphicMedia = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: '📷 Imagem', attachment_path: 'u2/graphic.jpg', attachment_sensitivity: 'graphic', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(graphicMedia);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: graphicMedia } } }));
  await page.waitForSelector('#msgs .sensitive-media-blur[data-id="' + graphicMedia.id + '"]', { timeout: 5000 });
  ok('imagem gráfica recebe desfoque conforme a preferência do canal', await page.locator('#msgs .sensitive-media-blur[data-id="' + graphicMedia.id + '"] img').evaluate((image) => getComputedStyle(image).filter.includes('blur')));
  await page.click('#msgs .sensitive-media-blur[data-id="' + graphicMedia.id + '"]');
  await page.waitForFunction((id) => !document.querySelector('#msgs .sensitive-media-blur[data-id="' + id + '"]'), graphicMedia.id);
  ok('pessoa pode revelar mídia borrada por decisão explícita', await page.locator('#msgs [data-att-path="u2/graphic.jpg"] img').count() === 1);
  await page.click('#msgs [data-act="image-open"][data-att-path="u2/graphic.jpg"]');
  await page.waitForSelector('.img-lb-photo');
  world.messages.splice(world.messages.findIndex(m=>m.id===graphicMedia.id),1);
  wsConn.send(JSON.stringify({topic:'realtime:sq',event:'postgres_changes',payload:{data:{type:'DELETE',old_record:{id:graphicMedia.id}}}}));
  await page.locator('.img-lightbox').waitFor({state:'detached'});
  ok('visualizador fecha ao receber exclusão da mensagem em tempo real',true);

  // Sem idade adulta confirmada, conteúdo sexual permanece oculto sem botão de revelação.
  const sexualMedia = { id: world.nextMsg++, channel_id: 'srv1c1', author_id: 'u2', content: '📷 Imagem', attachment_path: 'u2/sexual.jpg', attachment_sensitivity: 'sexual', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(sexualMedia);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', record: sexualMedia } } }));
  await page.waitForSelector('#msgs .sensitive-media.blocked', { timeout: 5000 });
  const protectedCard = page.locator('#msgs .sensitive-media.blocked').last();
  ok('conteúdo sexual fica oculto quando a idade não foi confirmada como adulta', await protectedCard.innerText().then((value) => value.includes('proteção etária')) && await protectedCard.locator('[data-act="sensitive-show"]').count() === 0);
  await page.click('.xsearch');
  await page.fill('#sq', 'tudo bem');
  await page.waitForSelector('.panel .res', { timeout: 5000 });
  ok('busca de mensagens acha a mensagem no canal', (await page.locator('.panel .res').count()) >= 1);
  await page.click('[data-act="close-panel"]');
  world.messages.push({ id: world.nextMsg++, channel_id: c1, author_id: 'u2', content: 'Oi @tester, vem jogar!', created_at: new Date().toISOString(), edited_at: null, attachment_path: null });
  await page.click('.x-ti [data-act="nav"][data-k="notif"]');
  await page.click('[data-act="mentions-open"]');
  await page.waitForSelector('.panel .res', { timeout: 5000 });
  ok('painel de menções lista quem mencionou você', /Marina/.test(await page.textContent('.panel')));
  await page.click('[data-act="close-panel"]');
  // reações
  await page.waitForSelector('#msgs .bub', { timeout: 5000 });
  // Fixar o ID antes de rolar: a paginação pode trocar o primeiro elemento.
  const mid = await page.locator('#msgs .msg-row[data-message-id]:has(.bub:not(.image-only)):not(:has(.att))').first().getAttribute('data-message-id');
  const message = page.locator(`#msgs .msg-row[data-message-id="${mid}"]`);
  const bubble = message.locator('.bub');
  await bubble.evaluate(node => node.scrollIntoView({block:'center'}));
  const before = await bubble.evaluate(node => node.getBoundingClientRect().height);
  await bubble.click({ button: 'right' });
  await page.click('#sq-context-menu [data-act="rx"][data-e="👍"]');
  const chip = message.locator('.message-reactions .rxc.on[data-e="👍"]');
  await chip.waitFor({ timeout: 5000 });
  // A atualização do chat pode substituir o nó entre waitFor e evaluate.
  // Localizar e medir os dois elementos na mesma execução do navegador.
  const measured = await page.waitForFunction(id => {
    const row = document.querySelector('#msgs .msg-row[data-message-id="'+CSS.escape(id)+'"]');
    const button = row?.querySelector('.message-reactions .rxc.on[data-e="👍"]');
    if (!button) return false;
    const reaction = button.getBoundingClientRect();
    const box = button.closest('.msg-content').querySelector('.bub').getBoundingClientRect();
    if (!box.height || !reaction.height) return false;
    return {height: box.height, gap: reaction.top - box.bottom, offset: reaction.left - box.left};
  }, mid, {timeout:5000});
  const layout = await measured.jsonValue();
  await measured.dispose();
  ok('reação abaixo da mensagem não altera a altura do balão e fica alinhada à esquerda',
    Math.abs(before - layout.height) < 0.5 && layout.gap >= 0 && layout.gap <= 8 && Math.abs(layout.offset) < 1,
    JSON.stringify({before, ...layout}));
  ok('reagir a uma mensagem mostra o contador e chama o banco', /👍\s*1/.test(await chip.textContent()) && world.rxCalls.some(c => String(c[0]) === mid && c[1] === '👍'));
  await chip.click();
  await chip.waitFor({state: 'detached', timeout: 5000});
  ok('clicar de novo na reação a remove', await message.locator('.rxc').count() === 0);
  // tópicos
  await message.locator('.bub').click({ button: 'right' });
  await page.click('#sq-context-menu [data-act="thread-open"]');
  await page.waitForSelector('.modal #th-r');
  await page.fill('#th-r', 'Resposta no tópico');
  await page.press('#th-r', 'Enter');
  await page.waitForSelector('.modal .thr', { timeout: 5000 });
  ok('tópico: resposta gravada com thread_of e mostrada na janela', /Resposta no tópico/.test(await page.textContent('.modal .thlist')) && world.messages.some((x) => x.content === 'Resposta no tópico' && x.thread_of));
  await page.click('.modal [data-act="modal-close"]');
  await page.waitForSelector('#msgs .tcb', { timeout: 8000 });
  ok('tópico: a resposta não aparece no chat principal, só o contador', !/Resposta no tópico/.test(await page.textContent('#msgs')) && /1 resposta/.test(await page.textContent('#msgs .tcb')));
  // eventos
  world.notices = [true,false].map((cancelled,i)=>({id:String(i),cancelled,title:'<img> Torneio',place:'Geral',starts_at:new Date().toISOString()}));
  await page.click('[data-act="events"]');
  await page.waitForSelector('.ev-notices li',{timeout:5000});
  const noticesText = await page.innerText('.ev-notices');
  ok('avisos mesmo sem eventos ativos', noticesText.includes('Evento cancelado') && noticesText.includes('Evento atualizado') && noticesText.includes('<img> Torneio') && !await page.locator('.ev-notices img').count());
  await page.click('[data-act="event-read"]');
  await page.waitForSelector('.ev-notices',{state:'detached',timeout:5000});
  ok('avisos marcados como lidos', !world.notices.length);
  await page.waitForSelector('.modal [data-act="event-new"]');
  await page.click('[data-act="event-new"]');
  await page.selectOption('#ev-room',{index:1});
  const eventRoom=await page.inputValue('#ev-room');
  await page.fill('#ev-t', 'Noite de jogos');
  await page.fill('#ev-x', 'Olá, mundo;🎮'.repeat(10) + '\nBEGIN:VEVENT');
  await page.fill('#ev-d', new Date(Date.now() - 60000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  await page.click('.modal [data-act="modal-submit"]');
  ok('recusa horário passado', (await page.innerText('.modal')).includes('precisa ser no futuro') && !world.events.length);
  await page.fill('#ev-d', new Date(Date.now() + 86400000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  await page.click('.modal [data-act="modal-submit"]');
  await page.waitForSelector('.evrow', { timeout: 5000 });
  ok('evento com sala',!!eventRoom && await page.isVisible('[data-act="event-room"]'));
  await page.click('[data-act="event-room"]');
  await page.waitForSelector('.vp.pre',{timeout:5000});
  ok('abre sala sem conectar',await page.isVisible('[data-act="vconnect"]'));
  await page.click('[data-act="vback"]');
  await page.click('[data-act="events"]');
  await page.waitForSelector('.evrow',{timeout:5000});
  ok('criar evento: aparece na lista', /Noite de jogos/.test(await page.textContent('.evrow')) && world.events.length === 1);
  await page.click('[data-act="event-attend"]');
  await page.waitForSelector('.ev-guests summary',{timeout:5000});
  await page.click('.ev-guests summary');
  ok('presença independente do interesse', !world.interest.length && (await page.innerText('.ev-guests li')).includes('(você)') && await page.isVisible('.ev-guests li span'));
  await page.click('[data-act="event-int"]');
  await page.waitForFunction(() => /1 pessoa interessada/.test(document.querySelector('.evrow').textContent), null, { timeout: 5000 });
  ok('"Tenho interesse" conta uma pessoa', true);
  await page.click('[data-act="event-edit"]');
  ok('edição carrega dados', await page.inputValue('#ev-t') === 'Noite de jogos' && (await page.inputValue('#ev-x')).includes('Olá'));
  ok('edição mantém a sala',await page.inputValue('#ev-room')===eventRoom);
  await page.selectOption('#ev-room','');
  await page.fill('#ev-p','Auditório');
  await page.fill('#ev-t','Torneio');
  const nextTime = new Date(Date.now() + 172800000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16);
  await page.fill('#ev-d',nextTime);
  await page.click('.modal [data-act="modal-submit"]');
  await page.waitForSelector('.evrow',{timeout:5000});
  ok('desvincular a sala',!await page.isVisible('[data-act="event-room"]') && (await page.innerText('.evrow')).includes('Auditório'));
  ok('reagendar preserva interesse', world.events.length === 1 && world.events[0].starts_at === new Date(nextTime).toISOString() &&
    (await page.innerText('.evrow')).includes('Torneio') && await page.getAttribute('[data-act="event-int"]','aria-pressed') === 'true');
  ok('reagendamento mantém a presença', await page.getAttribute('[data-act="event-attend"]','aria-pressed') === 'true');
  await page.click('[data-act="event-attend"]');
  await page.waitForSelector('.ev-guests',{state:'detached',timeout:5000});
  ok('cancelar presença mantém interesse', world.interest.length === 1 && (await page.innerText('.evrow')).includes('0 presenças confirmadas'));
  const [file] = await Promise.all([page.waitForEvent('download',{timeout:5000}),page.click('[data-act="event-calendar"]')]);
  const ics = fs.readFileSync(await file.path(),'utf8');
  const unfolded = ics.replace(/\r\n /g,'');
  ok('agenda UTC e texto protegido', unfolded.includes('DTSTART:' + world.events[0].starts_at.replace(/[-:]/g,'').replace('.000Z','Z')) &&
    unfolded.includes('Olá\\, mundo\\;🎮') && unfolded.includes('\\nBEGIN:VEVENT') && ics.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
  page.once('dialog', d=>d.dismiss());
  await page.click('[data-act="event-del"]');
  ok('cancelar preserva evento', world.events.length === 1);
  page.once('dialog', d=>d.accept());
  await page.click('[data-act="event-del"]');
  await page.waitForSelector('.evrow',{state:'detached',timeout:5000});
  ok('exclusão confirmada', !world.events.length);
  await page.click('.modal [data-act="modal-close"]');
  await page.click('[data-act="emoji-toggle"]');
  await page.click('[data-ch=":festa:"]',{timeout:5000});
  await page.press('#msg','Enter');
  await page.waitForSelector('#msgs img.server-emote',{timeout:5000});
  await page.click('[data-act="sticker-toggle"]');
  await page.click('[data-ch="custom-sticker"]',{timeout:5000});
  await page.waitForSelector('#msgs img.server-emote.large',{timeout:5000});
  ok('emoji e figurinha do servidor no chat',await page.locator('#msgs img.server-emote').count()>=2);
  // figurinhas
  await page.click('[data-act="sticker-toggle"]');
  await page.click('.stkp [data-act="sticker"][data-ch="🦊"]');
  await page.waitForSelector('#msgs .stk', { timeout: 5000 });
  ok('figurinha enviada aparece grande no chat', (await page.textContent('#msgs .stk')).includes('🦊') && world.messages.some((m) => m.content === '::sticker::🦊'));
  await page.click('[data-act="gif-open"]');
  await page.waitForSelector('.gif-result', { timeout: 5000 });
  await page.click('.gif-result[data-act="gif-send"]');
  await page.waitForSelector('#msgs .gif-message', { timeout: 5000 });
  ok('GIF do catálogo é enviado e renderizado como mídia no chat', world.messages.some((m) => m.content.startsWith('::gif::')) && (await page.locator('#msgs .gif-message').count()) === 1);
  // etapa 7: voz
  const vch = world.channels.find((c) => c.kind === 'voice').id;
  // celular: clicar no canal abre o painel (folha de baixo)
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250);
  await page.click('[data-act="drawer"]');
  await page.click('[data-act="vjoin"]');
  await page.waitForSelector('.vp.pre', { timeout: 6000 });
  ok('celular: canal de voz abre o painel com "Ainda não tem ninguém aqui" e o botão de entrar', /Ainda não tem ninguém aqui/.test(await page.textContent('.vp.pre')) && (await page.locator('.vp.pre [data-act="vconnect"]').count()) === 1 && !world.voice.length);
  await page.screenshot({ path: OUT + '/2j-voz-previa-cel.png' });
  await page.click('.vp.pre [data-act="vback"] >> nth=0');
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(250);
  // computador: clicar no canal entra direto, sem painel
  await page.click('[data-act="vjoin"]');
  await page.waitForSelector('.vbar', { timeout: 6000 });
  ok('computador: entra direto na chamada (sem painel) e mostra o cartão "Voz conectada" com 4 botões', (await page.locator('.vp').count()) === 0 && (await page.locator('.vbar .vbbs .vbb').count()) === 4 && /Voz conectada/.test(await page.textContent('.vbar')) && !!world.voice.length);
  await page.screenshot({ path: OUT + '/2j-voz-previa.png' });
  await page.click('[data-act="vjoin"]');
  await page.waitForSelector('.vp.call.desk .vt', { timeout: 6000 });
  ok('clicar no canal conectado abre a tela da chamada, com o cartão de convite (sozinho)', (await page.locator('.vp.call .vt').count()) === 1 && /Você/.test(await page.textContent('.vp.call .vt')) && /Convidar para voz/.test(await page.textContent('.vp.call .vcard')) && (await page.locator('.vdock .vdb').count()) === 8);
  await page.waitForSelector('.vbar', { timeout: 6000 });
  await page.waitForSelector('.xvu', { timeout: 6000 });
  ok('entrar na voz: barra "Voz conectada" e a pessoa aparece na sala', /Voz conectada/.test(await page.textContent('.vbar')) && /Tester/.test(await page.textContent('.xvg')));
  ok('sala de voz usa canal privado do Realtime', wsIn.some((j) => j.topic === 'realtime:voice:' + vch && j.event === 'phx_join' && j.payload.config.private === true));
  wsConn.send(JSON.stringify({ topic: 'realtime:voice:' + vch, event: 'broadcast', payload: { type: 'broadcast', event: 'hello', payload: { from: 'u2' } } }));
  await page.waitForFunction((v) => true, vch);
  for (let i = 0; i < 40 && !wsIn.some((j) => j.event === 'broadcast' && j.payload && j.payload.event === 'offer'); i++) await page.waitForTimeout(100);
  const offer = wsIn.find((j) => j.event === 'broadcast' && j.payload && j.payload.event === 'offer');
  ok('outra pessoa entra na sala: o site cria a oferta de áudio (WebRTC)', !!offer && offer.payload.payload.to === 'u2' && /m=audio/.test(offer.payload.payload.sdp || ''));
  ok('respondeu "hi" ao recém-chegado', wsIn.some((j) => j.event === 'broadcast' && j.payload && j.payload.event === 'hi' && j.payload.payload.to === 'u2'));
  const muteSent = page.waitForRequest(req => req.url().includes('/rpc/voice_set_state_session') &&
    req.method()==='POST' && req.postDataJSON()?.p_muted===true,{timeout:5000});
  await page.click('[data-act="mute"] >> nth=0');
  ok('silenciar microfone durante a chamada', (await page.locator('[data-act="mute"]').first().getAttribute('aria-pressed')) === 'true');
  await page.click('[data-act="mute"] >> nth=0');
  const muteRequest = await muteSent;
  await muteRequest.response();
  ok('mudo enviado à sessão de voz ativa', (world.vcalls || []).some(c => c.p_muted === true && c.p_session === world.voice.find(r => r.user_id === 'u1')?.session_id));
  // câmera: liga, avisa o banco e mostra o vídeo no bloco
  await page.click('.vp.call [data-act="vcam"]');
  await page.waitForSelector('.vp.call .vt video', { timeout: 8000 });
  ok('câmera: liga, avisa o banco e o vídeo aparece no seu bloco', (world.vcalls || []).some((c) => c.p_video === true) && (await page.locator('.vdb[data-act="vcam"][aria-pressed="true"]').count()) === 1);
  await page.click('.vp.call [data-act="vcam"]');
  await page.waitForFunction(() => !document.querySelector('.vp.call .vt video'), null, { timeout: 6000 });
  ok('câmera: desliga e volta a foto', (world.vcalls || []).some((c) => c.p_video === false));
  // efeitos sonoros: toca e avisa os outros
  await page.click('.vp.call [data-act="vfx"]');
  await page.click('.vfxp [data-act="vsfx"][data-id="bell"]');
  for (let i = 0; i < 20 && !wsIn.some((j) => j.event === 'broadcast' && j.payload && j.payload.event === 'sfx'); i++) await page.waitForTimeout(100);
  ok('efeito sonoro: mostra o emoji e avisa os outros pelo canal da sala', wsIn.some((j) => j.event === 'broadcast' && j.payload && j.payload.event === 'sfx' && j.payload.payload.id === 'bell'));
  // outra pessoa entra na sala: aparece o bloco dela
  world.voice.push({ channel_id: vch, user_id: 'u2', seen_at: new Date().toISOString(), muted: true, deafened: false, video: false, screen: false });
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', table: 'voice_members', record: { channel_id: vch, user_id: 'u2' } } } }));
  await page.waitForFunction(() => document.querySelectorAll('.vp.call .vt').length === 2, null, { timeout: 6000 });
  ok('outra pessoa na chamada: segundo bloco, com o ícone de mudo dela, e o cartão de convite some', (await page.locator('.vp.call .vt .vbd').count()) === 1 && (await page.locator('.vp.call .vcard').count()) === 0);
  world.voice = world.voice.filter((r) => r.user_id === 'u1');
  await page.click('.vp.call [data-act="vback"] >> nth=0');
  await page.waitForSelector('.vbar');
  ok('voltar ao chat mantém a chamada (barra "Voz conectada" com Abrir)', (await page.locator('.vp').count()) === 0 && (await page.locator('.vbar [data-act="vopen"]').count()) === 1);
  await page.click('.vbar [data-act="vopen"]');
  await page.waitForSelector('.vp.call .vt');
  ok('Abrir na barra volta para a tela da chamada', true);
  await page.screenshot({ path: OUT + '/2j-voz.png' });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250); await page.screenshot({ path: OUT + '/2j-voz-cel.png' }); ok('celular: a chamada não gera rolagem lateral', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('.vp.call [data-act="vhang"]');
  await page.waitForFunction(() => !document.querySelector('.vbar') && !document.querySelector('.vp'), null, { timeout: 4000 });
  ok('sair da voz: avisa os outros ("bye") e limpa a sala', wsIn.some((j) => j.event === 'broadcast' && j.payload && j.payload.event === 'bye') && world.voice.length === 0);
  // etapa 8: banir pelo cartão do membro (só o dono do servidor)
  if (!(await page.locator('.mlist').count())) await page.click('.x-ph [data-act="nav"][data-k="members"]');
  await page.waitForSelector('.mlist');
  ok('painel de membros não mostra Ver banidos', await page.locator('.banlnk').count() === 0);
  if (!(await page.locator('.mlist .pf[data-id="u2"]').count())) { for (const b of await page.locator('.mlist .mg[aria-expanded="false"]').all()) await b.click(); }
  await page.click('.mlist .pf[data-id="u2"]');
  await page.waitForSelector('.pcard');
  ok('dono vê "Expulsar" e "Banir" no cartão de um membro', (await page.locator('.modal [data-act="mod"][data-k="kick"]').count()) === 1 && (await page.locator('.modal [data-act="mod"][data-k="ban"]').count()) === 1);
  await page.click('.modal [data-act="mod"][data-k="ban"]');
  await page.waitForSelector('.modal:has-text("Banir do servidor")');
  await page.click('[data-act="modal-submit"]');
  await page.waitForFunction(() => !document.querySelector('.modal'), null, { timeout: 5000 });
  ok('banir tira a pessoa do servidor e guarda o banimento', !world.members.some((x) => x.server_id === srvId && x.user_id === 'u2') && world.bans.length === 1);
  world.bans = []; // restaura a conta simulada para as etapas seguintes
  world.members.push({ server_id: srvId, user_id: 'u2', role: 'member' });

  // amigos e conversas privadas (menu novo)
  await page.click('.x-rail .rt.home');
  await page.waitForSelector('#flist');
  ok('ícone da Shiqi no trilho volta para Amigos', /Amigos/.test(await page.textContent('.x-tt')));
  await page.click('[data-act="ftab"][data-k="add"]');
  await page.fill('#af-user', '@Marina');
  await page.fill('#af-note', 'Oi, sou eu!');
  ok('contador da mensagem do pedido desce de 120', (await page.textContent('#af-cnt')) === String(120 - 'Oi, sou eu!'.length));
  await page.click('#af-send');
  await page.waitForFunction(() => /Pedido|pedido/.test((document.getElementById('toast') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
  ok('pedido de amizade enviado pelo @usuário', world.friendships.length === 1 && world.friendships[0].requester === 'u1' && world.friendships[0].status === 'pending');
  ok('o pedido leva a mensagem opcional', world.friendships[0].note === 'Oi, sou eu!');
  await page.fill('#af-user', 'ninguemassim');
  await page.click('#af-send');
  await page.waitForFunction(() => /Não encontramos/.test((document.getElementById('toast') || {}).textContent || ''), null, { timeout: 5000 });
  ok('@usuário que não existe mostra erro em português', true);
  // o cartão de quem recebeu o pedido mostra "Cancelar pedido"
  await page.click(`.x-rail [data-act="srv-open"][data-id="${srvId}"]`);
  await page.waitForSelector('#msgs');
  await page.click('#msgs [data-act="profile"][data-id="u2"]');
  await page.waitForSelector('.pcard');
  const steamIcon = page.locator('.pcard .pconnection-icon[data-provider="steam"]');
  await steamIcon.waitFor();
  const steamName = page.locator('.pcard .pconnection-name');
  ok('Steam começa recolhida com o ícone quadrado', await steamName.count() === 0 && (await steamIcon.locator('img').getAttribute('src')).endsWith('/steam-square.svg'));
  await steamIcon.click();
  await steamName.waitFor();
  ok('perfil da Marina revela só o prefixo e abre o perfil público correto', (await steamName.textContent()).replace('↗','').trim() === 'Marin' &&
    await steamName.getAttribute('title') === 'MarinaSteam' && await steamName.getAttribute('href') === 'https://steamcommunity.com/profiles/76561198000000000' &&
    await steamName.getAttribute('target') === '_blank' && await steamName.getAttribute('rel') === 'noopener noreferrer');
  await steamIcon.click();
  ok('segundo toque oculta a conexão', await steamName.count() === 0);

  ok('cartão de pedido enviado oferece cancelar', /Cancelar pedido/.test(await page.textContent('.mfoot')));
  await page.click('[data-act="modal-close"]');
  // Marina aceita (chega pelo tempo real)
  world.friendships[0].status = 'accepted';
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'UPDATE', table: 'friendships', record: { requester: 'u1', status: 'accepted' } } } }));
  await page.click('.x-rail .rt.home');
  await page.click('[data-act="ftab"][data-k="all"]');
  await page.waitForFunction(() => document.querySelectorAll('#flist .fr').length === 1, null, { timeout: 5000 });
  ok('amiga aceita aparece em Todos os amigos', /Marina Rocha/.test(await page.textContent('#flist')) && /Todos os amigos — 1/.test(await page.textContent('#flist')));
  await page.click('[data-act="ftab"][data-k="online"]');
  ok('aba Disponível mostra só quem está online', /Disponível — 1/.test(await page.textContent('#flist')));
  await page.click('[data-act="ftab"][data-k="all"]');
  await page.fill('#gsearch', 'zzz');
  ok('busca sem resultado', /Nenhum amigo/.test(await page.textContent('#flist')));
  await page.fill('#gsearch', 'marina');
  ok('busca filtra os amigos', (await page.locator('#flist .fr').count()) === 1);
  await page.fill('#gsearch', '');
  await page.click('#flist [data-act="fmenu"]');
  await page.waitForSelector('.pop.fm');
  ok('os três pontinhos do amigo abrem um menu com Ver perfil', /Ver perfil/.test(await page.textContent('.pop.fm')));
  await page.click('.pop.fm [data-act="profile"]');
  await page.waitForSelector('.pcard');
  ok('cartão de amigo oferece enviar mensagem e remover', /Enviar mensagem/.test(await page.textContent('.mfoot')) && /Remover amigo/.test(await page.textContent('.mfoot')));
  await page.click('[data-act="dm"]');
  await page.waitForSelector('.x-chat #msg', { timeout: 5000 });
  ok('Enviar mensagem abre a conversa privada', /Marina/.test(await page.textContent('.x-tt')) && /começo da sua conversa/.test(await page.textContent('#msgs')));
  await page.fill('#msg', 'Oi Marina, tudo bem?');
  await page.press('#msg', 'Enter');
  await page.waitForFunction(() => /Oi Marina, tudo bem/.test(document.getElementById('msgs').textContent));
  ok('conversa privada: mensagem enviada ao canal da conversa', world.messages.some((m) => /^dm/.test(m.channel_id) && m.content === 'Oi Marina, tudo bem?'));
  ok('a conversa aparece em Mensagens diretas', (await page.locator('.x-col .dmr[data-act="dm-open"]').count()) === 1);
  for (const target of ['.dm-header h1', '.x-col .dmr[data-act="dm-open"]']) {
    await page.locator(target).click({ button: 'right' });
    const menu = page.locator('#sq-context-menu');
    ok('menu da amiga em ' + target, await menu.locator('[data-act="profile"]').isVisible() &&
      await menu.locator('[data-act="fr-remove"]').isVisible() && await menu.locator('[data-act="fr-block"]').isVisible());
    await page.keyboard.press('Escape');
  }

  await page.screenshot({ path: OUT + '/2g-dm.png' });
  const dmId = world.dms[0].id;
  const rowdm = { id: world.nextMsg++, channel_id: dmId, author_id: 'u2', content: 'Tudo ótimo!', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(rowdm);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', table: 'messages', record: rowdm } } }));
  await page.waitForFunction(() => /Tudo ótimo/.test(document.getElementById('msgs').textContent), null, { timeout: 4000 });
  ok('resposta da amiga chega em tempo real na conversa privada', true);
  // pedido recebido: sino mostra e aceita
  world.friendships.push({ user_a: 'u1', user_b: 'u3', requester: 'u3', status: 'pending', note: 'Sou o Pedro' });
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', table: 'friendships', record: { requester: 'u3', status: 'pending' } } } }));
  await page.waitForTimeout(700);
  await page.click('.x-ti [data-act="nav"][data-k="notif"]');
  await page.waitForSelector('.panel .it.req');
  ok('caixa de entrada mostra o pedido de amizade recebido', /Pedro Alves/.test(await page.textContent('.panel')));
  await page.click('.panel [data-act="fr-accept"]');
  await page.waitForTimeout(500);
  await page.click('[data-act="close-panel"]').catch(() => {});
  await page.click('.cn:has-text("Amigos")');
  await page.waitForFunction(() => document.querySelectorAll('#flist .fr').length === 2, null, { timeout: 5000 });
  ok('aceitar o pedido adiciona o novo amigo', world.friendships.every((f) => f.status === 'accepted'));
  // não lidas
  world.dms.push({ id: 'dm9', user: 'u3' });
  const rowp = { id: world.nextMsg++, channel_id: 'dm9', author_id: 'u3', content: 'E aí, Tester?', created_at: new Date().toISOString(), edited_at: null };
  world.messages.push(rowp);
  wsConn.send(JSON.stringify({ topic: 'realtime:sq', event: 'postgres_changes', payload: { data: { type: 'INSERT', table: 'messages', record: rowp } } }));
  await page.waitForSelector('.x-col .dmr .udot, #flist .udot', { timeout: 6000 });
  ok('bolinha de não lida aparece na conversa que chegou', (await page.locator('.rt.home .udot').count()) === 1);
  await page.click('#flist .fr:has(.udot) .fmain, .x-col .dmr:has(.udot)');
  await page.waitForFunction(() => /E aí, Tester/.test((document.getElementById('msgs') || {}).textContent || ''), null, { timeout: 5000 });
  await page.waitForFunction(() => !document.querySelector('.udot'), null, { timeout: 5000 });
  ok('abrir a conversa apaga a bolinha', true);
  await page.click('.x-ph [data-act="profile"]');
  await page.waitForSelector('.blink');
  ok('perfil sem Steam não herda a conexão de outro usuário', await page.locator('.pcard .pconnection-icon[data-provider="steam"], .pcard .pconnection-name').count() === 0);

  await page.click('.blink');
  await page.waitForSelector('.modal:has-text("Bloquear pessoa")');
  await page.click('[data-act="modal-submit"]');
  await page.waitForFunction(() => /Amigos/.test(document.querySelector('.x-tt').textContent), null, { timeout: 6000 });
  ok('bloquear remove a amizade e volta para Amigos', world.blocks.length === 1 && world.blocks[0].blocked === 'u3' && world.friendships.every((x) => x.user_a !== 'u3' && x.user_b !== 'u3'));
  await page.screenshot({ path: OUT + '/2i-bloqueado.png' });
  // celular
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(300);
  ok('menu no celular sem rolagem lateral', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  ok('no celular a coluna fica escondida atrás do botão de menu', (await page.isVisible('.x-burger')) && !(await page.locator('.x-left.open').count()));
  await page.screenshot({ path: OUT + '/2c-painel-celular.png' });
  await page.click('.x-burger');
  await page.waitForTimeout(400);
  ok('botão de menu abre a gaveta com trilho, coluna e barra do usuário', (await page.locator('.x-left.open').count()) === 1 && (await page.isVisible('.x-left .ub-me')));
  await page.screenshot({ path: OUT + '/2c-gaveta-celular.png' });
  await page.click('.x-bk', { position: { x: 370, y: 400 } });
  await page.setViewportSize({ width: 1440, height: 900 });
  ok('sessão salva', !!(await page.evaluate(() => localStorage.getItem('sq.session'))));

  // 4. recarregar mantém sessão
  await page.reload();
  await page.waitForSelector('.x .x-ph', { timeout: 5000 });
  ok('recarregar mantém a sessão', true);

  // 4b. configurações
  await page.click('.x-ub [data-act="settings"]');
  await page.waitForSelector('#setroot .set');
  ok('Configurações abrem pela engrenagem da barra do usuário', (await page.locator('#setroot .snavb').count()) >= 16 && /Informações da conta/.test(await page.textContent('#setroot .scontent')));
  const navText = await page.textContent('#setroot .snavl');
  ok('menu lateral tem Conta, Dados, Mensagens, Notificações, Plus, Voz, Aparência, Apps, Desenvolvedor e Sair', ['Conta', 'Privacidade e segurança', 'Permissões de mensagens', 'Notificações', 'Turbo', 'Impulso de servidor', 'Voz e vídeo', 'Aparência', 'Acessibilidade', 'Sistema', 'Idioma e Horário', 'Apps conectados', 'Desenvolvedor', 'Sair'].every((t) => new RegExp(t).test(navText)));
  ok('e-mail aparece escondido até clicar em Mostrar', /\*+@/.test(await page.textContent('#setroot .semail')));
  await page.click('#setroot [data-sa="show-email"]');
  ok('Mostrar revela o e-mail', !/\*{3}/.test(await page.textContent('#setroot .semail')));
  await page.fill('#sset-q', 'senha');
  ok('busca filtra o menu', (await page.locator('#setroot .snavb:not(.out)').count()) <= 3 && /Conta/.test(await page.textContent('#setroot .snavl')));
  await page.fill('#sset-q', '');
  await page.click('#setroot [data-sa="page"][data-id="apps"]');
  const connection = page.locator('.connection-row').first();
  await connection.waitFor();
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({width,height:800});
    ok(width + 'px: nome da Steam abaixo do botão sem sobreposição', await connection.evaluate(row => {
      const name = row.querySelector('.sav').getBoundingClientRect();
      const button = row.querySelector('button');
      return name.top >= button.getBoundingClientRect().bottom && button.scrollWidth <= button.clientWidth + 1 &&
        row.scrollWidth <= row.clientWidth + 1;
    }));
  }
  await page.setViewportSize(desktop);
  await page.click('#setroot [data-sa="page"][data-id="access"]');
  await page.click('#setroot [data-k="chat_display"][data-v="compact"]');
  ok('Acessibilidade: modo compacto muda a tela na hora', await page.evaluate(() => document.documentElement.classList.contains('pf-compact')));
  await page.click('#setroot [data-k="reduce_motion"]');
  ok('movimento reduzido liga a classe', await page.evaluate(() => document.documentElement.classList.contains('pf-reduce')));
  await page.waitForFunction(() => true); await page.waitForTimeout(1200);
  ok('preferências são salvas na conta', world.saved.length >= 1 && world.settings.chat_display === 'compact' && world.settings.reduce_motion === true);
  ok('preferências ficam no navegador', await page.evaluate(() => /compact/.test(Object.keys(localStorage).filter((k) => k.indexOf('sq.prefs.') === 0).map((k) => localStorage.getItem(k)).join(''))));
  await page.click('#setroot [data-sa="page"][data-id="activity"]');
  const activitySettingsText = await page.textContent('#setroot .scontent');
  ok('Privacidade de atividade informa que o compartilhamento ainda não existe', /Compartilhamento de atividade indisponível/.test(activitySettingsText) && /Nenhuma atividade está sendo transmitida/.test(activitySettingsText));
  ok('compartilhamento de atividade não apresenta um controle enganoso', (await page.locator('#setroot [data-k="act_share"]').count()) === 0 && await page.evaluate(() => window.SQ_SET.def.act_share === false));
  await page.click('#setroot [data-sa="page"][data-id="voice"]');
  await page.click('#setroot [data-k="input_profile"][data-v="studio"]');
  ok('perfil Estúdio desliga eco, ruído e ganho no microfone', await page.evaluate(() => { const c = window.SQ_SET.audioConstraints(); return c.echoCancellation === false && c.noiseSuppression === false && c.autoGainControl === false; }));
  await page.click('#setroot [data-sa="page"][data-id="account"]');
  await page.click('#setroot [data-sa="ed-user"]'); await page.waitForSelector('#setroot .smodal #u-in');
  await page.fill('#u-in', 'novo.nome'); await page.click('#setroot [data-sa="save-user"]');
  await page.waitForFunction(() => !document.querySelector('#setroot .smodal'));
  ok('trocar @usuário chama o banco', world.usernameCalls[0] === 'novo.nome');
  await page.click('#setroot [data-sa="ed-email"]'); await page.waitForSelector('#setroot .smodal #em-new');
  await page.fill('#em-new', 'novo@exemplo.com'); await page.fill('#em-pw', 'Senha1234!'); await page.click('#setroot [data-sa="em-send"]');
  await page.waitForSelector('#setroot .smodal #em-code');
  await page.fill('#em-code', 'ABC234'); await page.click('#setroot [data-sa="em-ok"]');
  await page.waitForFunction(() => !document.querySelector('#setroot .smodal'));
  ok('trocar e-mail: pede código e confirma no servidor', calls.some((c) => c[1] === '/email/change/request' && c[2].new_email === 'novo@exemplo.com') && calls.some((c) => c[1] === '/email/change/confirm' && c[2].code === 'ABC234'));
  await page.click('#setroot [data-sa="ed-mfa"]'); await page.waitForSelector('#setroot .smodal [data-sa="mfa-start"]');
  ok('2 etapas desligada oferece "Ligar"', true);
  await page.click('#setroot [data-sa="modal-close"]');
  await page.click('#setroot [data-sa="deact"]'); await page.waitForSelector('#setroot .smodal #da-pw');
  await page.fill('#da-pw', 'errada'); await page.click('#setroot [data-sa="deact-ok"]');
  await page.waitForFunction(() => /Senha incorreta/.test((document.getElementById('da-err') || {}).textContent || ''));
  ok('desativar conta com senha errada mostra erro', true);
  await page.click('#setroot [data-sa="modal-close"]');
  await page.click('#setroot [data-sa="del-acct"]'); await page.waitForSelector('#setroot .smodal #dl-cf');
  await page.fill('#dl-pw', 'Senha1234!'); await page.fill('#dl-cf', 'APAGAR');
  await page.click('#setroot [data-sa="del-ok"]');
  await page.waitForFunction(() => /Digite EXCLUIR para confirmar/.test((document.getElementById('dl-err') || {}).textContent || ''));
  ok('excluir conta exige a confirmação exata antes de prosseguir', true);
  await page.click('#setroot [data-sa="modal-close"]');
  await page.click('#setroot [data-sa="page"][data-id="plus"]');
  await page.click('#setroot .splus-hero [data-sa="turbo"]');
  await page.waitForSelector('#lj .jp-hero');
  ok('Configurações Turbo encaminham para os três planos com checkout integrado', (await page.locator('#lj .jplan').count()) === 3 && (await page.locator('#lj .jplan-free').count()) === 1 && /ESCOLHA SEU PLANO/.test(await page.textContent('#lj')));
  await page.keyboard.press('Escape');
  ok('Esc fecha as Configurações', (await page.locator('#setroot .set').count()) === 0);

  // solicitação de mensagem de quem não é amigo
  world.profiles.push({ id: 'u9', username: 'estranho', display_name: 'Estranho Nove', bio: '', status_text: '', accent: '#9D8CCF', last_seen: null, created_at: '2026-11-10T10:00:00Z' });
  world.dms.push({ id: 'dmreq', user: 'u9', req: true });
  await page.evaluate(() => window.SQ_API.reload());
  await page.click('.x-rail .rt.home').catch(() => {});
  await page.waitForSelector('.dmrq', { timeout: 6000 });
  ok('solicitação de mensagem aparece em "Solicitações de mensagens"', /Solicitações de mensagens/.test(await page.textContent('.x-col')) && /Estranho Nove/.test(await page.textContent('.dmrq')));
  await page.click('.dmrq [data-act="dmreq"][data-ok="1"]');
  await page.waitForFunction(() => !document.querySelector('.dmrq') && /Estranho Nove/.test(document.querySelector('.x-col').textContent), null, { timeout: 6000 });
  ok('aceitar a solicitação chama o banco e move a conversa para a lista', world.dmResp && world.dmResp[0] === 'dmreq' && world.dmResp[1] === true);

  // Só no serviço simulado, depois dos demais testes do servidor.
  await page.click(`.x-rail [data-act="srv-open"][data-id="${srvId}"]`);
  await page.click('[data-act="srvmenu"]');
  await page.click('[data-act="server-settings"]');
  await settingsTab('danger');
  await page.fill('#mf-confirm-server', savedServer.name);
  await page.click('.server-settings-page [data-act="modal-submit"]');
  await page.waitForSelector('#flist');
  ok('exclusão simulada remove apenas o servidor confirmado e volta para Amigos',
    world.serverDeletes.length === 1 && world.serverDeletes[0].p_server === srvId && !world.servers.some(s => s.id === srvId));

  // 5. logout
  await page.click('.x-ub [data-act="settings"]');
  await page.waitForSelector('#setroot .set');
  const savesBeforeLogout = world.saved.length;
  await page.evaluate(() => window.SQ_SET.setP('chat_fs', 17));
  await page.click('#setroot [data-sa="logout"]');
  await page.waitForSelector('[data-form="login"]');
  // Aguarda além do debounce de 900 ms para detectar qualquer RPC tardio.
  await page.waitForTimeout(1300);
  ok('logout volta ao login', !(await page.evaluate(() => localStorage.getItem('sq.session'))));
  ok('logout cancela salvamento de preferências que ainda estava aguardando', world.saved.length === savesBeforeLogout);

  // 6. cadastro com erro de servidor + sucesso + verificação
  await page.click('[data-act="to-register"]');
  await page.waitForSelector('[data-form="register"]');
  await page.click('button.btn[type=submit]');
  ok('validação local do cadastro', (await page.locator('.err').count()) >= 3);
  await page.fill('#r-email', 'Novo@Exemplo.com');
  await page.fill('#r-user', 'ocupado');
  await page.fill('#r-pass', 'Senha1234!');
  const anoAtual = new Date().getFullYear();
  await page.selectOption('#r-day', '10'); await page.selectOption('#r-month', '5'); await page.selectOption('#r-year', String(anoAtual - 8));
  await page.click('button.btn[type=submit]');
  await page.waitForFunction(() => /pelo menos 13 anos/.test(document.body.textContent));
  ok('cadastro: menor de 13 anos é barrado', true);
  await page.selectOption('#r-year', '2000');
  // O formulário já foi validado antes; ao corrigir a idade, o rerender exibe
  // imediatamente o erro de termos ainda não aceitos. Não há novo submit aqui.
  await page.waitForFunction(() => /Aceite os Termos de Uso/.test(document.body.textContent));
  ok('cadastro: sem aceitar os termos não segue', true);
  ok('cadastro: links para Termos e Privacidade', (await page.locator('a[href="/termos"]').count()) === 1 && (await page.locator('a[href="/privacidade"]').count()) === 1);
  await page.check('#r-terms');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('#r-user.bad');
  ok('erro do servidor no campo (username_taken)', /em uso/.test(await page.textContent('.field:has(#r-user) .err')));
  await page.fill('#r-user', 'novo.user');
  await page.screenshot({ path: OUT + '/3-register.png', fullPage: true });
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('#otp');
  ok('vai para a tela do código', /novo@exemplo\.com/.test(await page.textContent('.head p')));
  await page.fill('#otp', 'zzzzzz'); // 6 caracteres: envia sozinho
  await page.waitForSelector('#otp-msg .err');
  ok('código errado mostra erro', /não confere/.test(await page.textContent('#otp-msg')));
  await page.screenshot({ path: OUT + '/4-verify.png' });
  await page.fill('#otp', 'abc-234');
  // o campo envia sozinho ao completar 6 caracteres; se ainda não enviou, clica
  await page.click('button.btn[type=submit]', { timeout: 1500 }).catch(() => {});
  await page.waitForSelector('.x .x-ph', { timeout: 5000 });
  ok('código certo entra no app', true);
  await page.evaluate(() => { localStorage.clear(); });

  // 7. link do e-mail de redefinição
  await page.goto(base + '#reset?e=teste%40exemplo.com&c=Y4BGFL');
  await page.waitForSelector('[data-form="newpass"]');
  ok('link de redefinição abre nova senha', /teste@exemplo\.com/.test(await page.textContent('.head p')));
  ok('fragmento com o código some da barra de endereço', !/Y4BGFL/.test(page.url()), page.url());
  await page.fill('#n-pass', 'NovaSenha99');
  await page.fill('#n-conf', 'NovaSenha99');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('#t-done', { timeout: 5000 });
  ok('senha atualizada', true);
  await page.screenshot({ path: OUT + '/5-done.png' });
  const resetCall = calls.find((c) => c[1] === '/reset');
  ok('reset enviou e-mail+código+senha', resetCall && resetCall[2].code === 'Y4BGFL' && resetCall[2].password === 'NovaSenha99');

  // 8. esqueci a senha
  await page.evaluate(() => { localStorage.clear(); });
  await page.goto('about:blank');
  await page.goto(base + '#forgot');
  await page.waitForSelector('[data-form="forgot"]');
  await page.fill('#f-email', 'teste@exemplo.com');
  await page.click('button.btn[type=submit]');
  await page.waitForSelector('#t-sent');
  ok('esqueci a senha -> confira seu e-mail', true);

  // 9. aprovar QR a partir de dispositivo logado
  await page.evaluate((s) => { localStorage.setItem('sq.session', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3000, user: { id: 'u1', email: 'teste@exemplo.com' } })); localStorage.setItem('sq.profile', JSON.stringify({ username: 'tester', display_name: 'Tester Um' })); }, session);
  await page.goto('about:blank');
  await page.goto(base + '#qr?id=56c06bd4-0010-4975-9206-096939283ab0&s=abc');
  await page.waitForSelector('[data-act="qr-approve"]', { timeout: 5000 }).catch(() => {});
  ok('tela de aprovar QR mostra o dispositivo', /Chrome no Windows/.test(await page.textContent('body')));
  await page.screenshot({ path: OUT + '/6-approve.png' });
  await page.click('[data-act="qr-approve"]');
  await page.waitForSelector('text=Login autorizado', { timeout: 5000 });
  const appr = calls.find((c) => c[1] === '/qr/approve');
  ok('aprovação enviou id e segredo', appr && appr[2].id && appr[2].approve_secret === 'abc' && appr[2].decision === 'approve');

  // 10. retorno OAuth: confirmar o ticket após o boot, sem abrir Configurações > Apps conectados.
  const oauthPage = await ctx.newPage();
  const oauthTicket = 't'.repeat(64);
  await oauthPage.addInitScript((s) => {
    localStorage.setItem('sq.session', JSON.stringify(s));
    localStorage.setItem('sq.profile', JSON.stringify({ username: 'tester', display_name: 'Tester Um' }));
  }, session);
  await oauthPage.goto(base + '?external_oauth=confirm&provider=steam&ticket=' + oauthTicket + '&account=u1');
  await oauthPage.waitForFunction(() => (document.getElementById('toast')?.textContent || '').includes('conectada com sucesso'), { timeout: 7000 });
  const oauthComplete = world.externalOauthCompleteCalls.find((x) => x.ticket === oauthTicket);
  ok('retorno Steam confirma ticket automaticamente após carregar a conta, sem abrir Apps conectados', !!oauthComplete && oauthComplete.action === 'complete');
  ok('ticket OAuth é removido da barra de endereço depois de iniciar a confirmação', !/external_oauth|ticket=|account=u1/.test(oauthPage.url()));
  await oauthPage.close();

  // Preview-only composer: use the existing mocked services, never contact a live project.
  const docPage=await ctx.newPage();
  await docPage.route('**/config.js',route=>{
    const config=fs.readFileSync(path.join(ROOT,'config.js'),'utf8');
    const mocked=config.replace('window.location.hostname.toLowerCase()',JSON.stringify('shiqi.com.br'))
      .replace("ENVIRONMENT: 'production'","DOCUMENT_DRAFT_ENABLED: true, DOCUMENT_SEND_ENABLED: false, ENVIRONMENT: 'preview'");
    return route.fulfill({status:200,contentType:'text/javascript',body:mocked});
  });
  await docPage.goto(base+'#app');
  await docPage.waitForSelector('[data-act="srv-open"]',{timeout:10000});
  await docPage.locator('[data-act="srv-open"]').first().click();
  await docPage.waitForSelector('[data-act="attach-document"]',{timeout:10000});
  const beforeDocs=world.messages.length,beforeDocStorage=storageCalls.length;
  const [docPicker]=await Promise.all([docPage.waitForEvent('filechooser'),docPage.click('[data-act="attach-document"]')]);
  await docPicker.setFiles(Array.from({length:6},(_,i)=>({name:'relatorio-'+i+'.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7')})));
  await docPage.waitForFunction(()=>document.querySelectorAll('#document-draft .doc-draft-item').length===5&&!document.querySelector('#document-draft button').disabled);
  ok('preview: documentos limitados a cinco e envio bloqueado',await docPage.locator('#send-btn').isDisabled());
  await docPage.fill('#msg','Legenda do documento');
  await docPage.press('#msg','Enter');
  ok('preview: seleção de documentos não envia nada',world.messages.length===beforeDocs&&storageCalls.length===beforeDocStorage);
  await docPage.screenshot({path:OUT+'/document-composer-desktop.png'});
  for(const width of [320,390,768]){
    await docPage.setViewportSize({width,height:844});
    ok('preview: documentos sem overflow a '+width+'px',await docPage.locator('#document-draft').evaluate(el=>{const r=el.getBoundingClientRect();return r.right<=innerWidth+1&&r.left>=-1&&el.scrollWidth<=el.clientWidth+1;}));
  }
  await docPage.screenshot({path:OUT+'/document-composer-mobile.png'});
  for(let i=0;i<5;i++)await docPage.locator('#document-draft [data-act="remove-document"]').first().click();
  ok('preview: remover documentos preserva legenda',await docPage.inputValue('#msg')==='Legenda do documento'&&!await docPage.locator('#document-draft .doc-draft-item').count());
  await docPage.close();

  // 11. mobile
  await page.evaluate(() => { localStorage.clear(); });
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await m.route('**/*', (r) => (r.request().url().startsWith('http://localhost:3100') ? r.continue() : r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"id":"56c06bd4-0010-4975-9206-096939283ab0","poll_secret":"p","ttl":120,"url":"https://square-chat.vercel.app/#qr?id=x&s=y"}' })));
  const mp = await m.newPage();
  await mp.goto(base + 'download');
  for (const width of [320, 360, 390]) {
    await mp.setViewportSize({width,height:844});
    ok(width + 'px: cartão de download sem rolagem lateral', await mp.evaluate(() => {
      const box = document.querySelector('main .c').getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth && box.left >= 0 && box.right <= innerWidth;
    }));
  }
  await mp.goto(base);
  await mp.waitForSelector('.home h1');
  const homeOverflow = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('mobile: sem rolagem horizontal na home', homeOverflow <= 0, 'overflow=' + homeOverflow);
  await mp.screenshot({ path: OUT + '/7-home-mobile.png', fullPage: true });
  await mp.goto(base + '#login');
  await mp.waitForSelector('[data-form="login"]');
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('mobile: sem rolagem horizontal no login', overflow <= 0, 'overflow=' + overflow);
  await mp.screenshot({ path: OUT + '/7-login-mobile.png' });

  console.log(results.map((r) => r.join('  ')).join('\n'));
  console.log('erros de página:', errors.length ? errors.join(' | ') : 'nenhum');
  if (results.some(([status]) => status === 'FAIL') || errors.length) process.exitCode = 1;
  await browser.close();
  server.close();
})().catch((e) => { console.error('ERRO NO TESTE', e); process.exit(1); });
