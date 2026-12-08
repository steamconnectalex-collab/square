'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/shell.css'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208160000_server_audit_log.sql'), 'utf8');
const db = fs.readFileSync(path.join(root, 'tests/server-invites-db.test.sql'), 'utf8');
const ok = (condition, message) => { if (!condition) throw new Error(message); };

ok(app.includes("['view_audit_log', 'Ver registro de auditoria']"), 'editor de cargos deve permitir conceder view_audit_log');
ok(app.includes("serverCan('view_audit_log', s)") && app.includes('data-act="audit-log"'), 'menu só deve exibir registro de auditoria para quem tem permissão');
ok(app.includes("type:'audit-log'") && app.includes("title = 'Registro de auditoria'"), 'deve existir tela real do registro de auditoria');
ok(app.includes("rpc('list_server_audit_log'"), 'a tela deve consultar registros persistidos pelo backend');
ok(app.includes('p_before: cursor ? cursor.created_at : null') && app.includes('p_before_id: cursor ? cursor.id : null'), 'paginação deve usar cursor estável por data e id');
ok(app.includes('p_limit: 51') && app.includes('rows.slice(0, 50)') && app.includes('data-act="audit-more"'), 'paginação deve carregar lotes e detectar se há mais registros');
ok(app.includes('data-audit-filter') && app.includes('data-app-bind="m:auditSearch"') && app.includes('audit-apply'), 'interface deve filtrar por tipo e pesquisar pessoas/ações');
ok(app.includes('serverAuditActionLabel') && app.includes('serverAuditDetail') && app.includes('serverAuditDate'), 'eventos devem ser apresentados com rótulos e horários legíveis');
ok(!app.includes("O registro de auditoria ainda não está disponível"), 'a permissão de auditoria não deve continuar bloqueada no editor');
ok(!app.includes("const unavailable = key === 'view_audit_log'"), 'view_audit_log não pode continuar marcado como indisponível após a implementação da auditoria');
ok(app.includes("const canGrant = serverCan(key, srv) && (!administratorSelected || key === 'administrator');"), 'concessão de view_audit_log deve respeitar a permissão do ator e a regra de administrador');
ok(app.includes('A permissão de auditoria libera a consulta do histórico do servidor.'), 'o editor deve explicar a finalidade da permissão de auditoria');
ok(css.includes('.server-audit-modal') && css.includes('.server-audit-feed') && css.includes('@media(max-width:620px)'), 'registro deve ter layout próprio e responsivo');

ok(migration.includes('create table if not exists public.server_audit_logs'), 'migration deve criar tabela durável de auditoria');
ok(migration.includes("'server.deleted'") && migration.includes('after insert or update or delete on public.servers'), 'exclusão do servidor deve permanecer registrada após o delete');
ok(db.includes('audit_server_deletion_not_recorded'), 'teste PostgreSQL deve validar retenção do evento de exclusão do servidor');
ok(migration.includes('alter table public.server_audit_logs enable row level security'), 'tabela deve aplicar RLS');
ok(migration.includes("public.has_server_permission(server_id, 'view_audit_log')"), 'leitura de eventos deve exigir a permissão dedicada');
ok(migration.includes('revoke all on public.server_audit_logs from public, anon, authenticated'), 'clientes não devem gravar ou alterar logs diretamente');
ok(migration.includes('grant select (id, server_id, actor_id, action, target_id, target_label, details, created_at)'), 'clientes autenticados só devem receber grant de leitura');
ok(migration.includes('create or replace function private.capture_server_audit_log()'), 'captura deve acontecer no banco por trigger');
for (const table of ['servers','channels','server_categories','server_roles','server_member_roles','server_members','server_bans','server_invites','server_events','server_permission_overrides']) {
  ok(migration.includes('on public.' + table), 'deve existir captura para ' + table);
}
ok(migration.includes('create or replace function public.list_server_audit_log(') && migration.includes('security invoker'), 'RPC de consulta deve operar com os privilégios do usuário autenticado');
ok(migration.includes("raise exception 'missing_permission:view_audit_log'"), 'RPC deve negar acesso sem permissão');
ok(migration.includes('order by l.created_at desc, l.id desc') && migration.includes('(l.created_at, l.id) < (p_before, p_before_id)'), 'consulta deve paginar em ordem estável');
ok(migration.includes('Never persist invite codes or other bearer secrets') && !migration.includes("v_new->'code'"), 'segredos de convite não podem ser armazenados nos logs');

ok(db.includes('20261208160000_server_audit_log.sql'), 'testes PostgreSQL devem aplicar a migration de auditoria');
ok(db.includes('audit_channel_creation_not_recorded') && db.includes('audit_invite_creation_not_recorded'), 'testes devem validar captura automática de ações');
ok(db.includes('audit_reader_cannot_query_history') && db.includes('audit_rpc_should_deny_unauthorized_member'), 'testes devem validar autorização de leitura');
ok(db.includes('audit_invite_secret_must_not_be_stored'), 'testes devem validar ausência de segredos no histórico');

console.log('Server audit log contract: OK');
