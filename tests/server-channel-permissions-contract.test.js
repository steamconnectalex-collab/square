'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/shell.css'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208100000_channel_category_permissions.sql'), 'utf8');
const db = fs.readFileSync(path.join(root, 'tests/server-invites-db.test.sql'), 'utf8');
const smoke = fs.readFileSync(path.join(root, 'tests/smoke.js'), 'utf8');
const ok = (condition, message) => { if (!condition) throw new Error(message); };

ok(migration.includes('create table if not exists public.server_permission_overrides'), 'migration deve criar a tabela de overrides');
ok(migration.includes("scope_type text not null check (scope_type in ('category', 'channel'))"), 'overrides devem pertencer a categoria ou canal');
ok(migration.includes("target_type text not null check (target_type in ('everyone', 'role', 'member'))"), 'overrides devem suportar @everyone, cargo e membro');
ok(migration.includes("array['view_channel','send_messages','connect','speak']::text[]"), 'permissões devem cobrir leitura, envio e voz');
ok(migration.includes('private.apply_channel_permission_scope('), 'resolução de permissão por escopo deve ser centralizada');
ok(migration.includes("o.target_type = 'everyone'"), '@everyone deve ser aplicado antes de cargos');
ok(migration.includes("o.target_type = 'role'"), 'permissões dos cargos devem ser agregadas');
ok(migration.includes("o.target_type = 'member'"), 'override individual deve ser aplicado por último em cada escopo');
ok(migration.includes("v_server, 'category', v_category"), 'categoria deve ser herdada antes do override do canal');
ok(migration.includes("v_server, 'channel', p_channel"), 'canal deve poder sobrescrever a categoria');
ok(migration.includes('private.can_view_channel(uuid)') && migration.includes('private.can_view_category(uuid)'), 'políticas RLS devem usar helpers de visibilidade limitados ao usuário');
ok(migration.includes('create policy channels_select_member') && migration.includes('private.is_channel_member(id)'), 'RLS deve filtrar canais privados mantendo a verificação de membro');
ok(migration.includes('create policy messages_select_member') && migration.includes('private.can_post(channel_id)'), 'leitura e envio de mensagens devem respeitar os overrides');
ok(migration.includes('private.is_dm_member(p_channel)'), 'as regras de canal não podem quebrar a privacidade de mensagens diretas');
ok(migration.includes('create policy server_categories_select_member'), 'RLS de categorias deve ocultar categorias inacessíveis');
ok(migration.includes('create or replace function private.can_read_attachment') && migration.includes("private.has_channel_permission(c.id, 'view_channel'"), 'anexos de mensagens também devem respeitar a visibilidade do canal');
ok(migration.includes('create or replace function private.is_voice_channel_member'), 'roster de voz deve respeitar view_channel');
ok(migration.includes('create or replace function private.can_voice_topic'), 'Realtime de voz deve exigir acesso e conexão');
ok(migration.includes("missing_channel_permission:view_channel") && migration.includes("missing_channel_permission:connect"), 'entrada em voz deve verificar visibilidade e conexão');
ok(migration.includes("has_server_permission(p_server, 'manage_channels')"), 'somente gerentes de canais podem editar overrides');
ok(migration.includes('create or replace function public.set_channel_permission_override'), 'escrita de overrides deve ocorrer por RPC');
ok(migration.includes('perform private.assert_aal2()'), 'alterações administrativas devem exigir AAL2');
ok(migration.includes('revoke all on public.server_permission_overrides from anon, authenticated'), 'cliente não pode gravar diretamente a tabela de overrides');
ok(migration.includes('private.cleanup_server_permission_overrides'), 'remoção de escopos ou alvos deve limpar overrides órfãos');

ok(app.includes("server_permission_overrides?select=server_id,scope_type,scope_id,target_type,target_id,allow_permissions,deny_permissions"), 'frontend deve carregar os overrides do servidor');
ok(app.includes("data-act=\\"channel-permissions\\" data-scope=\\"channel\\""), 'engrenagens dos canais devem abrir a tela de permissões');
ok(app.includes("data-act=\\"channel-permissions\\" data-scope=\\"category\\""), 'engrenagens das categorias devem abrir a tela de permissões');
ok(app.includes("type: 'channel-permissions'"), 'frontend deve fornecer editor para canal e categoria');
ok(app.includes("rpc('set_channel_permission_override'"), 'editor deve salvar através da RPC protegida');
ok(app.includes("data-act=\\"channel-permission-cycle\\""), 'permissões devem alternar entre herdar, permitir e negar');
ok(app.includes('voicePermissionRevoked()') && app.includes('/missing_channel_permission/i'), 'cliente deve sair da chamada quando perde permissão de voz');
ok(css.includes('.channel-permissions-modal') && css.includes('.channel-permission-option.allow') && css.includes('.channel-permission-option.deny'), 'editor deve distinguir visualmente permitir e negar');

ok(db.includes('20261208100000_channel_category_permissions.sql'), 'integração PostgreSQL deve aplicar migration de overrides');
ok(db.includes('category_view_deny_should_hide_child_channel'), 'teste deve ocultar canal herdando negação da categoria');
ok(db.includes('role_allow_should_override_everyone_deny'), 'teste deve validar precedência entre @everyone e cargos');
ok(db.includes('category_send_deny_should_block_message'), 'teste deve bloquear envio por regra de categoria');
ok(db.includes('channel_allow_should_restore_send_messages'), 'teste deve permitir exceção de envio no canal');
ok(db.includes('channel_member_deny_should_override_category_role_allow'), 'teste deve validar exceção individual no canal');
ok(db.includes('category_connect_deny_should_block_voice'), 'teste deve negar entrada na voz pela categoria');
ok(db.includes('channel_member_allow_should_override_category_deny'), 'teste deve permitir exceção individual de entrada na voz');

ok(smoke.includes("path === 'server_permission_overrides'"), 'smoke browser deve simular leitura dos overrides');
ok(smoke.includes("fn === 'set_channel_permission_override'"), 'smoke browser deve simular persistência dos overrides');
ok(smoke.includes('proprietário configura permissões por canal pela engrenagem'), 'smoke browser deve percorrer o editor visual');

console.log('Server channel and category permissions contract: OK');
