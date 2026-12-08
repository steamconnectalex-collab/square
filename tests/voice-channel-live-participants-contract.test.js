const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'site/shell.css'), 'utf8');
const capacityMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261129214116_shiqi_aal2_wrappers_production.sql'), 'utf8');
const rosterMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208000913_voice_roster_server_visibility.sql'), 'utf8');
const viewerMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208013000_voice_media_viewers.sql'), 'utf8');

assert.match(app, /const voiceRoster = \(ch\) => \{[\s\S]*?return ids\.slice\(0, 10\);/, 'roster deve incluir até dez participantes');
assert.match(app, /VC && VC\.ch === ch && myId\(\) && !ids\.includes\(myId\(\)\)/, 'usuário local deve ser incluído quando está na sala');
assert.match(app, /!cached \|\| !cached\.avatar/, 'perfil em cache sem avatar deve ser atualizado');
assert.match(app, /function voiceAvatarHTML\(p, cls\)/, 'participante de voz usa renderizador próprio de avatar');
assert.match(app, /class="voice-avatar-img" src="\$\{esc\(avatarUrl\(p\.avatar\)\)\}"/, 'avatar real é carregado pela URL pública do Storage');
assert.match(app, /voiceAvatarHTML\(p, 'xav xs'\)/, 'lista lateral renderiza avatar real');
assert.match(app, /voiceAvatarHTML\(p, 'vav sm'\)/, 'prévia da chamada renderiza avatar real');
assert.match(app, /voiceAvatarHTML\(p, 'vav'\)/, 'grade da chamada renderiza avatar real');
assert.match(app, /const full = people\.length >= 10/, 'prévia deve bloquear somente quando as dez vagas estão ocupadas');
assert.match(app, /Até 10 pessoas por sala/, 'modal de criação informa a capacidade correta');
assert.match(app, /máximo de 10 pessoas/, 'mensagem de sala cheia informa o limite correto');
assert.ok(app.includes('function liveBadgeHTML(count)'), 'indicador de transmissão usa selo AO VIVO e contador');
assert.ok(app.includes('liveViewerCount(u, st)'), 'lista do servidor mostra espectadores ativos');
assert.ok(app.includes('liveViewerCount(p.id, st)'), 'grade da chamada mostra espectadores ativos');
assert.ok(app.includes('Parar de assistir'), 'participante consegue encerrar a visualização');
assert.ok(app.includes('voice_media_viewer_start'), 'visualização só registra sessão autenticada no backend');
assert.ok(app.includes('voice_media_viewer_ping'), 'heartbeat mantém a contagem de espectadores');
assert.ok(app.includes('voice_media_viewer_end'), 'encerrar a visualização remove o espectador');
assert.ok(app.includes("table: 'voice_media_viewers'"), 'Realtime atualiza contagem de espectadores');
assert.ok(shell.includes('.voice-live-badge') && shell.includes('.voice-live-eye'), 'selo segue visual de AO VIVO e olho');
assert.ok(viewerMigration.includes('viewer_session_id uuid'), 'contagem é vinculada à sessão do dispositivo');
assert.ok(viewerMigration.includes('v.session_id = p_session'), 'somente sessão ativa na sala pode assistir');
assert.ok(viewerMigration.includes('target.video = true'), 'só transmissões ativas podem receber espectadores');
assert.ok(viewerMigration.includes('grant execute on function public.voice_media_viewer_start(uuid, uuid, uuid, text) to authenticated'), 'início de visualização exige usuário autenticado');
assert.ok(viewerMigration.includes('revoke all on function public.voice_media_viewer_start(uuid, uuid, uuid, text) from public, anon'), 'usuário anônimo não pode registrar visualização');
assert.match(app, /\.slice\(0, 10\)/, 'grade da chamada não ultrapassa dez participantes');
assert.match(shell, /\.vgrid\.n10/, 'layout mobile possui regra para dez participantes');
assert.match(shell, /\.xvu-media,\.vmi/, 'indicadores de mídia possuem estilo visível');
assert.match(capacityMigration, /if n >= 10 then raise exception 'voice_full'; end if;/, 'backend de produção admite dez pessoas por sala');
assert.doesNotMatch(capacityMigration, /if n >= 6 then raise exception 'voice_full'; end if;/, 'backend não pode limitar a sala a seis pessoas');

assert.ok((app.match(/class="fly"/g) || []).length >= 3, 'submenus de entrada, perfil e saída usam flyout padrão');
assert.doesNotMatch(app, /class="fly fl-l"/, 'submenus de áudio não devem abrir para a esquerda');

console.log('Voice channel live participants contracts: OK');

assert.ok(rosterMigration.includes('create or replace function private.is_voice_channel_member(p_channel uuid)'), 'função dedicada para leitura de participantes em canais de voz');
assert.ok(rosterMigration.includes("and c.kind = 'voice'"), 'acesso restrito a canais de voz');
assert.ok(rosterMigration.includes('join public.server_members m on m.server_id = c.server_id'), 'somente membros do servidor podem ver o roster');
assert.ok(rosterMigration.includes('using (private.is_voice_channel_member(channel_id))'), 'policy de leitura usa autorização específica para voz');
assert.ok(rosterMigration.includes('revoke all on function private.is_voice_channel_member(uuid) from public, anon'), 'função não fica pública nem disponível a anon');
assert.ok(rosterMigration.includes('grant execute on function private.is_voice_channel_member(uuid) to authenticated'), 'somente usuários autenticados podem consultar o roster');

const sessionMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261207233000_voice_single_active_session.sql'), 'utf8');
assert.ok(app.includes("rpc('voice_join_session', { p_channel: ch, p_session: sessionId })"), 'entrar cria uma sessão exclusiva por dispositivo');
assert.ok(app.includes("rpc('voice_ping_session', { p_channel: ch, p_session: sessionId })"), 'heartbeat valida a sessão ativa');
assert.ok(app.includes("rpc('voice_leave_session', { p_session: v.sessionId, p_remove_temporary: !preserveTemporary })"), 'saída remove apenas a sessão atual e preserva associação temporária quando necessário');
assert.ok(app.includes('function voiceSessionReplaced()'), 'dispositivo antigo encerra a mídia quando a sessão é substituída');
assert.ok(app.includes('row.session_id !== VC.sessionId'), 'Realtime detecta a substituição da sessão em outro dispositivo');
assert.ok(sessionMigration.includes('add column if not exists session_id uuid'), 'cada presença armazena o identificador da sessão');
assert.ok(sessionMigration.includes('set session_id = excluded.session_id'), 'nova entrada substitui atomicamente a sessão anterior');
assert.ok(sessionMigration.includes("raise exception 'voice_session_replaced'"), 'sessão antiga é rejeitada pelo backend');
assert.ok(sessionMigration.includes('and session_id = p_session'), 'leave só remove a sessão que o dispositivo possui');
console.log('Voice single-device session contracts: OK');

assert.ok(app.includes("d.type === 'DELETE' && row.session_id === VC.sessionId"), 'remoção da linha por troca de sala também encerra o dispositivo antigo');
assert.ok(app.includes('Você · outro dispositivo'), 'lista da sala identifica a própria conta conectada em outro dispositivo');
assert.ok(app.includes('Sua conta já está conectada em outro dispositivo'), 'prévia informa que entrar transfere a chamada');

assert.ok(app.includes("d.type === 'DELETE' ? d.old_record : d.record"), 'Realtime usa old_record ao sair da sala para assumir outra');
