'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/shell.css'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208090000_server_roles_permissions.sql'), 'utf8');
const db = fs.readFileSync(path.join(root, 'tests/server-invites-db.test.sql'), 'utf8');
const ok = (condition, message) => { if (!condition) throw new Error(message); };

ok(migration.includes('create table if not exists public.server_roles'), 'migration deve criar a tabela de cargos');
ok(migration.includes('create table if not exists public.server_member_roles'), 'migration deve criar as atribuições de cargos por membro');
ok(migration.includes("values (new.id, '@everyone'"), 'cada servidor precisa receber @everyone automaticamente');
ok(migration.includes('create or replace function public.has_server_permission'), 'deve existir helper central de permissões');
ok(migration.includes('s.owner_id = (select auth.uid())'), 'proprietário deve ter autoridade máxima independente dos cargos');
ok(migration.includes('role_permission_escalation'), 'backend deve impedir concessão de permissões que o ator não possui');
ok(migration.includes('private.server_role_position(p_server, mr.user_id) >= actor_position'), 'alteração e exclusão de cargos devem proteger membros de nível igual ou superior');
ok(migration.includes("missing_permission:%"), 'operações administrativas devem validar a permissão necessária');
ok(migration.includes("required_permission text := case when coalesce(p_ban, false) then 'ban_members' else 'kick_members' end"), 'expulsão e banimento devem exigir permissões diferentes');
ok(migration.includes("has_server_permission(p_server, 'manage_channels')"), 'criação de canais e categorias deve respeitar permissões');
ok(migration.includes("has_server_permission(p_server, 'manage_events')"), 'criação e exclusão de eventos deve respeitar permissões');
ok(migration.includes("has_server_permission(p_server, 'ban_members')"), 'consulta e remoção de banimentos deve respeitar permissões');
ok(migration.includes('where b.server_id = inv.server_id and b.user_id = uid') && migration.includes("raise exception 'banned'"), 'um membro banido não pode voltar com um convite antigo');
ok(migration.includes('revoke all on public.server_roles, public.server_member_roles from anon, authenticated'), 'cliente não deve gravar diretamente as tabelas de cargos');
ok(migration.includes('grant select on public.server_roles, public.server_member_roles to authenticated'), 'cliente autenticado pode apenas ler cargos e atribuições');
ok(migration.includes('revoke all on function public.create_server_role') && migration.includes('grant execute on function public.create_server_role'), 'RPC de cargos deve ter grants explícitos');

ok(app.includes("sb('/rest/v1/server_roles?select=id,server_id,name,color,position,permissions,is_default,created_at&order=position.desc')"), 'frontend deve carregar a hierarquia dos cargos');
ok(app.includes("sb('/rest/v1/server_member_roles?select=server_id,user_id,role_id')"), 'frontend deve carregar atribuições por membro');
ok((app.match(/const serverCan =/g) || []).length === 1, 'helper de autorização do frontend deve ter uma única definição');
ok(app.includes('function serverCanManageRole') || app.includes('const serverCanManageRole'), 'frontend deve considerar hierarquia ao exibir ações');
ok(app.includes('data-act="server-roles"') && app.includes('Cargos e permissões'), 'menu do servidor deve abrir a administração de cargos');
ok(app.includes('data-act="server-role-new"') && app.includes('data-act="server-role-edit-open"'), 'interface deve criar e editar cargos');
ok(app.includes("rpc('create_server_role'") && app.includes("rpc('update_server_role'") && app.includes("rpc('delete_server_role'"), 'editor deve persistir CRUD de cargos');
ok(app.includes("rpc('assign_server_role'"), 'perfil do membro deve atribuir e remover cargos');
ok(app.includes('data-act="server-member-roles"'), 'perfil do membro deve disponibilizar o controle de cargos');
ok(app.includes("serverCan('manage_channels'") && app.includes("serverCan('manage_events'") && app.includes("serverCan('ban_members'"), 'interface deve esconder ações administrativas sem a permissão correspondente');
ok(css.includes('.server-roles-modal') && css.includes('.server-role-permissions') && css.includes('.server-member-role-list'), 'telas de cargos e atribuição devem ter estilo próprio');

ok(db.includes('20261208090000_server_roles_permissions.sql'), 'teste PostgreSQL deve aplicar a migration de cargos');
ok(db.includes('assigned_role_permissions_not_effective'), 'teste PostgreSQL deve verificar permissões atribuídas');
ok(db.includes('role_permission_escalation_should_fail'), 'teste PostgreSQL deve verificar bloqueio de escalada de permissões');
ok(db.includes('higher_role_assignment_should_fail'), 'teste PostgreSQL deve verificar hierarquia de atribuição');
ok(db.includes('higher_holder_role_edit_should_fail') && db.includes('higher_holder_role_delete_should_fail'), 'teste PostgreSQL deve impedir editar/excluir cargo atribuído a membro de nível superior');
ok(db.includes('banned_member_should_not_join_with_existing_invite'), 'teste PostgreSQL deve bloquear retorno de membro banido por convite');
ok(db.includes('moderator_permission_set_incorrect'), 'teste PostgreSQL deve confirmar permissões limitadas de moderador');

console.log('Server roles and permissions contract: OK');
