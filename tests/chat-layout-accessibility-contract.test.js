const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'site', name), 'utf8');
const app = read('app.js');
const theme = read('shiqi-theme.css');
const settings = read('settings.js');
const settingsCss = read('settings.css');

assert.match(app, /const avatar = startsGroup \?/, 'mensagens próprias e recebidas devem exibir avatar no início do grupo');
assert.match(theme, /\.x-chat \.msgs \.min \{ flex-direction: row;/, 'mensagens recebidas devem usar avatar à esquerda');
assert.match(theme, /\.x-chat \.msgs \.mout \{ justify-content: flex-start;/, 'mensagens próprias devem alinhar à esquerda');
assert.match(theme, /\.x-chat \.msg-content \{[^}]*align-items: flex-start;/, 'conteúdo e metadados devem alinhar à esquerda');
assert.match(theme, /\.x-chat \{ --chat-avatar:48px; --avatar-gap:10px; \}/, 'avatar e intervalo do chat devem reservar 58 px');
assert.match(theme, /\.x-chat \.msg-follow \{ padding-left: calc\(5px \+ var\(--chat-avatar\) \+ var\(--avatar-gap\)\); \}/, 'mensagens agrupadas devem reservar espaço à esquerda para avatar');
assert.match(theme, /\.x-chat \.msg-row > \.col \{ flex: none;/, 'avatar próprio e de terceiros deve manter dimensões e alinhamento');

assert.match(settings, /saveQueue = saveQueue\.catch\(\(\) => \{\}\)\.then\(/, 'gravações de preferências devem ser serializadas');
assert.match(settings, /save_my_settings', \{ p: snapshot \}/, 'preferências devem persistir no backend da conta');
assert.match(settings, /Não foi possível sincronizar suas configurações/, 'falha de sincronização deve ser informada ao usuário');
assert.match(settings, /P\('chat_display'\) === 'compact'/, 'modo compacto deve ocultar avatares');
assert.match(settings, /root\.dataset\.side = P\('side_density'\)/, 'densidade deve ser aplicada ao documento');
assert.match(settingsCss, /html\[data-side="compact"\] \.x \.cn/, 'densidade compacta deve alterar canais');
assert.match(settingsCss, /html\[data-side="roomy"\] \.x \.dmr/, 'densidade espaçosa deve alterar mensagens diretas');
assert.match(settingsCss, /html\.pf-compact \.x-chat \.msg-start \.av40/, 'modo compacto deve remover avatar visualmente');

assert.match(app, /class="\$\{imageOnly \? 'image-reactions' : 'message-reactions'\}"/, 'reações devem ser renderizadas fora do balão da mensagem');
assert.match(app, /'image-reactions'/, 'reações de imagens devem ser renderizadas abaixo da imagem');
assert.match(theme, /\.x-chat \.image-reactions \{[^}]*justify-content: flex-start;/, 'reações de imagens devem alinhar no canto inferior esquerdo');
assert.match(theme, /\.x-chat \.message-reactions \{[^}]*justify-content: flex-start;/, 'reações de mensagens devem alinhar abaixo do balão à esquerda');


const reactionList = theme.match(/\.x-chat \.rxs\s*\{([^}]*)\}/);
assert.ok(reactionList, 'a lista de reações deve ter layout próprio');
assert.doesNotMatch(reactionList[1], /position:\s*(absolute|fixed)|transform:\s*translate/, 'reações devem permanecer no fluxo abaixo do conteúdo');
console.log('Chat layout and accessibility preferences contracts: OK');
