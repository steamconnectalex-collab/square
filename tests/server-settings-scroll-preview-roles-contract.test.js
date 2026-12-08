'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/shell.css'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261208130000_complete_server_settings.sql'), 'utf8');
const db = fs.readFileSync(path.join(root, 'tests/server-invites-db.test.sql'), 'utf8');
const ok = (condition, message) => { if (!condition) throw new Error(message); };

// A. Scroll independente, overscroll containment e regiões com identidade estável.
for (const key of [
  'server-rail','channel-navigation','main-content','page-content','message-history',
  'friends-list','member-list','side-panel','server-menu','user-menu',
  'server-settings-nav','server-settings-content','server-settings-preview',
  'server-roles-items','server-role-editor','quick-search-results','invite-friends-list','channel-permission-editor','voice-prejoin-body','voice-call-body'
]) {
  ok(app.includes('data-scroll-key="' + key + '"'), 'deve existir região de scroll estável: ' + key);
}
ok(app.includes("snap.scroll['key:' + key]") && app.includes("id.startsWith('key:')"), 'render deve preservar scrollTop/scrollLeft por chave estável');
ok(css.includes('overscroll-behavior:contain') && css.includes('scrollbar-width:none'), 'scroll independente não deve propagar para o contêiner pai e mantém scrollbar discreto');
ok(css.includes('.server-settings-nav{') && css.includes('.server-settings-content{') && css.includes('.server-settings-preview{'), 'menu, formulário e prévia devem ter scroll containers separados');
ok(app.includes('class="server-roles-items" data-scroll-key="server-roles-items"'), 'a identidade de scroll deve ficar no elemento que realmente rola os cargos');
ok(css.includes('.x-rail,.x-cs,.x-pm') && css.includes('.x-chat .msgs'), 'navegação lateral e histórico central precisam de áreas de scroll distintas');
ok(app.includes('server-preview-gradient') && app.includes('server-profile-preview-gradient') && app.includes('d.gradientStart') && app.includes('d.gradientEnd'), 'gradiente de cargos e identidade deve permanecer representado nas prévias');
ok(['user-status-options','user-points-options','user-account-options','microphone-device-options','microphone-profile-options','audio-device-options'].every((key) => app.includes('data-scroll-key="' + key + '"')), 'submenus internos devem preservar o scroll após re-render');
ok(app.includes('user-status-duration-${s}'), 'submenus de duração de status devem preservar sua posição');
ok(app.includes('data-scroll-key="modal-${m.type}-body"'), 'corpos de modal devem preservar posição de scroll por tipo');
ok(css.includes('@media(max-width:620px)') && css.includes('@media(max-width:560px)'), 'layout deve adaptar as áreas internas a resoluções móveis');

// B. Estado original, rascunho, persistência e prévia local antes de salvar.
for (const key of ['name','description','iconPath','bannerPath','accentColor','gradientStart','gradientEnd','tags','games','isPublic']) {
  ok(app.includes(key), 'modelo de perfil deve incluir ' + key);
}
ok(app.includes('serverProfileSnapshot') && app.includes('serverSettingsDraftFrom') && app.includes('serverSettingsDraftValues'), 'estado original e rascunho devem ter modelos explícitos');
ok(app.includes('serverSettingsPreviewHTML') && app.includes('updateServerSettingsPreview'), 'prévia do servidor deve ser montada dinamicamente a partir do rascunho');
ok(app.includes('server-preview-gradient'), 'prévia deve sempre refletir o gradiente mesmo quando existe banner');
ok(app.includes('rolePreviewHTML') && app.includes('updateServerRolePreview'), 'prévia de cargos e exemplos de mensagens devem refletir o formulário');
ok(app.includes("case 'server-settings-reset'") && app.includes('serverSettingsDraftFrom(m.original)'), 'Redefinir deve restaurar integralmente os dados originalmente carregados');
ok(app.includes('m.persisted = cloneServerProfile(d)') && app.includes('m.original = cloneServerProfile(d)'), 'estado persistido/original só avança depois da RPC');
ok(app.includes("rpc('update_server_profile'") && app.includes('p_icon_path: d.iconPath') && app.includes('p_banner_path: d.bannerPath'), 'Salvar deve persistir todos os metadados do perfil');
ok(app.includes('if (A.modal === m) { m.busy = false; m.err = errText(e); render(); }'), 'erro no backend deve preservar o modal e as alterações locais');
ok(app.includes('uploadServerAsset') && app.includes("'server-assets'") && app.includes('8 * 1024 * 1024'), 'ícones e banners precisam ser enviados ao Storage real com limite de tamanho');

// C. Cargos reais e hierarquia no backend.
for (const feature of [
  "rpc('create_server_role_full'", "rpc('update_server_role_full'", "rpc('delete_server_role'",
  "rpc('assign_server_role'", "rpc('reorder_server_roles'", "serverCanManageRole",
  'administrator','serverRoleVisualStyle','rolePreviewHTML','permissionQuery','roleQuery'
]) ok(app.includes(feature), 'frontend precisa da integração real: ' + feature);
ok(migration.includes("add column if not exists style text") && migration.includes("add column if not exists icon text"), 'banco precisa armazenar estilos e ícones');
ok(migration.includes("create or replace function public.has_server_permission") && migration.includes("'administrator' = any(r.permissions)"), 'administrador precisa ser reconhecido no backend como privilégio especial');
ok(migration.includes("raise exception 'role_permission_escalation'") && migration.includes("not public.has_server_permission(p_server, 'administrator')"), 'backend deve impedir que gerentes comuns concedam administrador');
ok(migration.includes('private.server_role_position(p_server, mr.user_id) >= actor_position'), 'backend deve impedir reordenar cargos atribuídos a membros de nível igual ou superior');
ok(migration.includes('create or replace function public.reorder_server_roles') && migration.includes('invalid_role_order'), 'ordem completa deve ser validada e persistida atomicamente');
ok(migration.includes('perform private.assert_aal2()'), 'alterações sensíveis exigem AAL2');
ok(migration.includes('create or replace function private.can_manage_server_asset') && migration.includes("private.can_manage_server_asset(((storage.foldername(name))[1])::uuid)"), 'Storage deve delegar autorização de upload/exclusão à função privada do servidor');
ok(migration.includes('perform private.assert_aal2()') && migration.includes("public.has_server_permission(p_server, 'manage_server')"), 'upload e exclusão exigem AAL2 e manage_server');
ok(migration.includes('server_assets_insert_aal2') && migration.includes('server_assets_delete_aal2') && migration.includes('as restrictive') && migration.includes("auth.jwt() ->> 'aal'"), 'Storage deve aplicar AAL2 por políticas restritivas independentes');
ok(migration.includes("public.has_server_permission(p_server, 'manage_invites')") && migration.includes("raise exception 'missing_permission:manage_invites'"), 'RPC de convites precisa validar manage_invites no backend');
ok(app.includes("serverCan('manage_invites', s)") && app.includes('async function openInvite'), 'interface deve ocultar/bloquear criação de convites sem permissão');
ok(migration.includes('grant select (icon_path, banner_path, accent_color, gradient_start, gradient_end, tags, games)'), 'novas colunas do servidor precisam de grants explícitos para o Data API');
ok(migration.includes('grant select (style, icon, gradient_start, gradient_end)'), 'novas colunas de cargos precisam de grants explícitos para o Data API');
ok(db.includes('20261208130000_complete_server_settings.sql') && db.includes('server_profile_metadata_not_persisted'), 'integração PostgreSQL precisa aplicar e testar a migration');
ok(db.includes('administrator_escalation_should_fail') && db.includes('administrator_does_not_imply_all_server_permissions'), 'integração PostgreSQL precisa testar escalada e administrador');
ok(db.includes('styled_role_metadata_not_persisted') && db.includes('reorder_server_roles'), 'integração PostgreSQL precisa testar estilos e reordenação');
ok(db.includes('server_assets_aal1_upload_should_fail') && db.includes('server_assets_aal1_delete_should_fail'), 'integração precisa testar bloqueio de Storage em AAL1');
ok(db.includes('invite_creation_without_permission_should_fail') && db.includes('invite_manager_could_not_create_invite'), 'integração precisa testar autorização real de manage_invites');
ok(db.includes('role_reorder_did_not_change_persisted_order'), 'integração precisa comprovar mudança real da hierarquia persistida');

// A permissão de auditoria deve estar disponível após a implementação do módulo.
ok(!app.includes('O registro de auditoria ainda não existe nesta versão') && app.includes('view_audit_log'), 'permissão de auditoria implementada não pode permanecer marcada como indisponível');

console.log('Server settings, independent scroll, live preview and roles contract: OK');
