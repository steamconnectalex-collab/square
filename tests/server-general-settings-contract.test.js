'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/shell.css'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208080000_server_general_settings.sql'), 'utf8');
const profileMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208130000_complete_server_settings.sql'), 'utf8');
const ok = (condition, message) => { if (!condition) throw new Error(message); };

ok(app.includes('description,owner_id,created_at,updated_at,is_public'), 'loadWorld deve carregar metadados atuais do servidor');
ok(app.includes("description: s.description || ''"), 'modelo local deve preservar a descrição');
ok(app.includes("section: 'overview'") && app.includes('isPublic: !!server.pub'), 'modal deve abrir com o estado real de descrição e visibilidade');
ok(app.includes('server-settings-layout') && app.includes('Visão geral') && app.includes('Zona de perigo'), 'painel deve separar dados gerais e zona de perigo');
ok(app.includes('data-act="server-settings-public"') && app.includes('data-act="server-settings-tab"'), 'controles de visibilidade e navegação devem ser funcionais');
ok(app.includes("rpc('update_server_profile'") && app.includes('p_description: d.description') && app.includes('p_is_public: !!d.isPublic'), 'salvamento deve persistir todo o perfil numa única RPC');
ok(app.includes('m.original = cloneServerProfile(d)') && app.includes('m.persisted = cloneServerProfile(d)'), 'estado original e persistido só avançam após confirmação do backend');
ok(app.includes('m.draft = serverSettingsDraftFrom(m.original)'), 'Redefinir deve restaurar o rascunho original sem alterar o banco');
ok(app.includes("rpc('delete_server'") && app.includes('p_confirm_name: m.confirmName'), 'exclusão deve exigir confirmação com o nome exato');
ok(app.includes('O nome digitado não corresponde ao nome do servidor.'), 'confirmação incorreta deve ser bloqueada no cliente');
ok(css.includes('.server-settings-modal') && css.includes('.server-settings-layout') && css.includes('.server-settings-danger'), 'painel responsivo e zona de perigo devem ter estilos próprios');

ok(migration.includes('add column if not exists description text not null default'), 'migration deve adicionar descrição sem quebrar servidores existentes');
ok(migration.includes('servers_description_length') && migration.includes('char_length(description) <= 500'), 'descrição deve ter limite de 500 caracteres no banco');
ok(migration.includes('create or replace function public.update_server_settings'), 'migration anterior deve manter a RPC geral legada para compatibilidade');
ok(profileMigration.includes('create or replace function public.update_server_profile') && profileMigration.includes("public.has_server_permission(p_server, 'manage_server')") && profileMigration.includes('perform private.assert_aal2()'), 'migration ativa deve salvar perfil com autorização manage_server e AAL2');
ok(migration.includes('perform private.assert_aal2()') && migration.includes('owner_id = uid'), 'atualização deve exigir MFA reforçado e propriedade do servidor');
ok(migration.includes('create or replace function public.delete_server'), 'migration deve oferecer exclusão controlada');
ok(migration.includes("coalesce(p_confirm_name, '') <> current_name"), 'exclusão deve verificar o nome exato no banco');
ok(migration.includes('revoke all on function public.update_server_settings') && migration.includes('grant execute on function public.update_server_settings'), 'RPC de configuração deve ter grants explícitos');
ok(migration.includes('revoke all on function public.delete_server') && migration.includes('grant execute on function public.delete_server'), 'RPC de exclusão deve ter grants explícitos');

console.log('Server general settings contract: OK');
