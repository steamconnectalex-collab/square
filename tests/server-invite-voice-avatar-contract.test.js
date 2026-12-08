// Contratos de regressão para convites de servidor e presença local em chamadas.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'site', 'app.js'), 'utf8');
const inviteMigration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261208030000_configurable_server_invites.sql'), 'utf8');
const cleanupMigration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261208060000_cleanup_stale_temporary_memberships.sql'), 'utf8');
const categoryMigration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261208050000_server_categories_and_settings.sql'), 'utf8');
const temporaryMigration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261208040000_temporary_server_membership_cleanup.sql'), 'utf8');
const profileMigration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261208130000_complete_server_settings.sql'), 'utf8');
const vercelConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
const siteVercelConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'vercel.json'), 'utf8'));

assert.ok(source.includes("case 'join': {"), 'rota join deve existir');
assert.ok(source.includes("S.joinCode = inviteCode(q.get('c') || '')"), 'rota join deve capturar o código do convite');
assert.ok(source.includes("S.after = 'app'") && source.includes("view = 'login'"), 'convite deve sobreviver ao redirecionamento para autenticação');
assert.ok(source.includes("mode: 'join'") && source.includes("code: S.joinCode"), 'após autenticar, o app deve abrir o modal com o código recebido');
assert.ok(source.includes("const inviteLink = (code) => 'https://shiqi.gg/' + encodeURIComponent(code)"), 'link de convite deve usar o domínio shiqi.gg e rota curta');
assert.ok(vercelConfig.rewrites.some((r) => r.source === '/:code([A-Za-z0-9]{9})' && r.destination === '/') && siteVercelConfig.rewrites.some((r) => r.source === '/:code([A-Za-z0-9]{9})' && r.destination === '/'), 'configs da Vercel devem encaminhar URLs curtas de convite ao app');
assert.ok(source.includes("return (/^[A-Za-z0-9]{9}$/.test(raw) || /^[0-9a-f]{10}$/.test(raw)) ? raw : '';"), 'códigos devem ter exatamente nove caracteres alfanuméricos e preservar maiúsculas/minúsculas');
assert.ok(source.includes("const pathInvite = !location.hash ? ((location.pathname || '').match(/^\\/([A-Za-z0-9]{9})\\/?$/) || [])[1] : null;"), 'rota curta deve reconhecer códigos de convite no caminho');
assert.ok(inviteMigration.includes("alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'"), 'códigos devem usar alfabeto base62 com maiúsculas, minúsculas e números');
assert.ok(inviteMigration.includes('for i in 0..8 loop'), 'código gerado deve ter exatamente nove caracteres');
assert.ok(inviteMigration.includes("p_code !~ '^[A-Za-z0-9]{9}$'"), 'backend deve validar exatamente nove caracteres e preservar caixa');
assert.ok(inviteMigration.includes('expires_at drop not null') && inviteMigration.includes('max_uses drop not null'), 'convites devem suportar nunca expirar e usos ilimitados');
assert.ok(inviteMigration.includes('voice_channel_id uuid references public.channels'), 'convite pode estar vinculado a um canal de voz');

assert.ok(source.includes("async function openInvite(channelId)"), 'todos os atalhos devem usar o modal global de convites');
assert.ok(source.includes("p_expiration_hours: m.expiration === 'never' ? null : Number(m.expiration)"), 'expiração escolhida deve ser enviada ao backend');
assert.ok(source.includes("p_max_uses: m.maxUses === 'unlimited' ? null : Number(m.maxUses)"), 'limite de usos escolhido deve ser enviado ao backend');
assert.ok(source.includes("p_voice_channel: m.voiceChannel || null"), 'convite pode ser vinculado à sala de voz');
assert.ok(source.includes("p_temporary: !!m.temporary"), 'opção de associação temporária deve ser enviada ao backend');
assert.ok(source.includes("join_server_with_invite"), 'entrada deve receber os metadados do convite');
assert.ok(source.includes("if (result.voice_channel_id)"), 'convite de voz deve direcionar para a chamada vinculada');
assert.ok(temporaryMigration.includes('add column if not exists temporary_membership boolean not null default false'), 'servidor deve registrar associação temporária');
assert.ok(temporaryMigration.includes('p_remove_temporary boolean'), 'saída da voz deve controlar a remoção da associação temporária');
assert.ok(temporaryMigration.includes('and temporary_membership = true and role = \'member\''), 'saída da chamada deve remover somente membro temporário, nunca o dono');
assert.ok(source.includes('p_remove_temporary: !preserveTemporary'), 'cliente deve remover associação temporária ao sair e preservar ao trocar de dispositivo ou canal');
assert.ok(source.includes('voiceLeave(true, true)'), 'troca de chamada ou dispositivo deve preservar associação temporária');
assert.ok(source.includes('voiceLeave(true, !!(voiceServer && currentVoiceServer && voiceServer.id === currentVoiceServer.id))'), 'troca de canal no mesmo servidor preserva a associação temporária, mas trocar de servidor a encerra');
assert.ok(source.includes('data-act="invite-save-settings"') && source.includes('data-act="invite-edit"'), 'modal global deve permitir editar configurações e gerar um novo link no modal separado');
assert.ok(source.includes('data-app-bind="m:expiration"') && source.includes('data-app-bind="m:maxUses"'), 'modal deve oferecer configuração de validade e usos');
assert.ok(source.includes('data-act="srvmenu"'), 'menu do servidor deve abrir pela seta do cabeçalho');
assert.ok(source.includes('Criar categoria') && source.includes('Config. do servidor'), 'menu do servidor deve expor ações administrativas');
assert.ok(source.includes('data-act="vinvite"') && source.includes('openInvite(el.dataset.id || A.voice || A.vpage)'), 'atalho de convite da sala de voz deve abrir o fluxo global');
assert.ok(source.includes('function inviteFriendsHTML(m)'), 'modal global deve listar amigos para convite direto');
assert.ok(source.includes('sendTo(friend.dm, inviteMessage)') && source.includes("'::server-invite::' + JSON.stringify") && source.includes('serverName: server ? server.name'), 'convite direto deve enviar cartão estruturado com o código e dados do servidor por mensagem privada');

assert.ok(source.includes("const voiceRoster = (ch) => {"), 'roster de voz deve ser calculado');
assert.ok(source.includes("VC && VC.ch === ch && myId() && !ids.includes(myId())"), 'participante local deve permanecer no roster da própria chamada');
assert.ok(source.includes("function voicePerson(srv, uid)"), 'roster deve resolver perfis de participantes com fallback');
assert.ok(source.includes("A.known && A.known[uid]"), 'roster deve consultar o cache global de perfis');
assert.ok(source.includes("name: 'Membro'"), 'participante confirmado não pode desaparecer se o perfil falhar');
assert.ok(source.includes('data-voice-user="${esc(u)}"'), 'lista lateral deve renderizar cada participante ativo');
assert.ok(source.includes('const people = ids.map((u) => voicePerson(srv, u))'), 'grade da chamada deve manter todos os participantes do roster');
assert.ok(source.includes('const missing = Array.from(new Set(Object.keys(r).flatMap((channelId) => r[channelId])))'), 'perfis ausentes devem ser carregados a partir do roster ativo');
assert.ok(source.includes('avatar_path,last_seen,presence'), 'busca complementar deve carregar o caminho do avatar');
assert.ok(source.includes('(!cached || !cached.avatar)'), 'perfil sem avatar no cache deve ser recarregado para a lista de voz');
assert.ok(source.includes('return ids.slice(0, 10)'), 'roster deve manter até dez participantes e incluir o usuário local');
assert.ok(source.includes('const full = people.length >= 10'), 'tela de pré-entrada deve respeitar o limite de dez pessoas');
assert.ok(source.includes('mnote">Até 10 pessoas por sala.'), 'texto de criação de canal deve informar dez vagas');
assert.ok(source.includes("function liveBadgeHTML(count)"), 'indicador de transmissão deve mostrar AO VIVO e o contador');
assert.ok(source.includes("const media = `${st.v ? liveBadgeHTML(liveViewerCount(u, st)) : ''}`"), 'lista lateral deve mostrar transmissão e quantidade de espectadores');
assert.ok(source.includes("const mediaBadges = st.v ? liveBadgeHTML(liveViewerCount(p.id, st)) : ''"), 'grade da chamada deve mostrar transmissão e quantidade de espectadores');
assert.ok(source.includes("state.s ? 'screen' : 'camera'"), 'contador deve diferenciar espectadores de câmera e compartilhamento de tela');

console.log('Server invite routing and voice self-avatar contracts: OK');

assert.ok(source.includes("data-act=\"category-create\""), 'menu deve permitir criar categorias');
assert.ok(source.includes("rpc('create_server_category'"), 'criação de categoria deve persistir no banco');
assert.ok(source.includes("rpc('update_server_profile'") && source.includes('p_is_public: !!d.isPublic'), 'configurações devem salvar o perfil atual do servidor por RPC protegida');
assert.ok(profileMigration.includes('create or replace function public.update_server_profile') && profileMigration.includes("public.has_server_permission(p_server, 'manage_server')") && profileMigration.includes('perform private.assert_aal2()'), 'RPC atual do perfil deve validar manage_server e AAL2 no backend');
assert.ok(source.includes("server_categories?select=id,server_id,name,position"), 'categorias devem ser carregadas para os membros do servidor');
assert.ok(source.includes("channelList('text')") && source.includes("channelList('voice')"), 'canais devem aparecer agrupados por categoria');
assert.ok(inviteMigration.length > 0 && temporaryMigration.length > 0, 'migrações de convite e associação temporária permanecem presentes');

assert.ok(categoryMigration.includes('create table if not exists public.server_categories'), 'categorias devem ser persistidas em tabela própria');
assert.ok(categoryMigration.includes('perform private.assert_aal2()'), 'ações administrativas devem exigir AAL2');
assert.ok(categoryMigration.includes('create or replace function public.update_server_name'), 'nome do servidor deve ser editável nas configurações');
assert.ok(categoryMigration.includes('create or replace function public.create_server_category'), 'categoria deve ser criada por RPC protegida');
assert.ok(categoryMigration.includes('category_id uuid references public.server_categories'), 'canais devem poder pertencer a uma categoria');

assert.ok(cleanupMigration.includes('seen_at < now() - interval \'45 seconds\''), 'desconexões abruptas devem ser detectadas pelo heartbeat');
assert.ok(cleanupMigration.includes('create or replace function public.cleanup_stale_temporary_memberships'), 'limpeza de associação temporária deve estar disponível por RPC autenticada');
assert.ok(source.includes("rpc('cleanup_stale_temporary_memberships'"), 'cliente deve executar a limpeza enquanto usa o servidor');
assert.ok(inviteMigration.includes("temporary_invite_requires_voice"), 'associação temporária exige convite vinculado a uma sala de voz');
assert.ok(inviteMigration.includes('perform private.assert_aal2()') && temporaryMigration.includes('perform private.assert_aal2()'), 'criação e uso de convites devem exigir autenticação reforçada');
