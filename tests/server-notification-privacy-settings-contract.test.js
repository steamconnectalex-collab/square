'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const settings = fs.readFileSync(path.join(root, 'site/settings.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/settings.css'), 'utf8');
const ok = (condition, message) => { if (!condition) throw new Error(message); };

ok(app.includes('data-act="server-notifications"') && app.includes('data-act="server-privacy"'), 'menu do servidor deve abrir os dois painéis reais');
ok(app.includes("type: 'server-notification-settings'") && app.includes("type: 'server-privacy-settings'"), 'painéis devem possuir estado independente');
ok(app.includes("data-act=\"server-notif-level\"") && app.includes("data-act=\"server-notif-toggle\""), 'notificações devem permitir nível e filtros');
ok(app.includes("data-act=\"server-privacy-toggle\""), 'privacidade deve permitir alterar preferências por servidor');
ok(app.includes("setP('server_notifications', all)"), 'preferências de notificação devem persistir em profiles.settings');
ok(app.includes("setP('dm_over', all)"), 'privacidade de DM deve reutilizar a preferência por servidor já existente');
ok(app.includes("notify('server_message'") && app.includes('serverId: srv.id'), 'mensagens de canais devem enviar contexto do servidor ao motor de notificações');
ok(settings.includes("type === 'server_message'") && settings.includes("level === 'none'") && settings.includes("level === 'mentions'"), 'motor deve respeitar nível de notificação');
ok(settings.includes('pref.suppressEveryone') && settings.includes('pref.suppressRoles'), 'motor deve respeitar filtros de menções');
ok(settings.includes("type === 'server_message'") && settings.includes("type === 'message' || type === 'server_message'"), 'notificações do servidor devem preservar o som de mensagem');
ok(css.includes('.server-quick-settings-modal') && css.includes('.server-setting-option') && css.includes('.server-setting-toggle'), 'painéis devem ter layout responsivo e controles visuais');

console.log('Server notification and privacy settings contract: OK');
