// Contratos de regressão para convites de servidor e presença local em chamadas.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'site', 'app.js'), 'utf8');

assert.match(source, /case 'join':\s*\{[\s\S]*?S\.joinCode\s*=\s*inviteCode\(q\.get\('c'\)/,
  'rota join deve capturar o código do convite');
assert.match(source, /if \(!authed\) \{ S\.after = 'app';[\s\S]*?view = 'login'; \}/,
  'convite deve sobreviver ao redirecionamento para autenticação');
assert.match(source, /function openJoin\(\)\s*\{\s*if \(S\.joinCode && A\) \{ A\.modal = \{ type: 'srv', mode: 'join',[\s\S]*?code: S\.joinCode/,
  'após autenticar, o app deve abrir o modal com o código recebido');
assert.match(source, /const inviteLink = \(code\) => location\.origin \+ '\/#join\?c=' \+ encodeURIComponent\(code\)/,
  'link de convite deve apontar para a raiz, não para /app');
assert.match(source, /const voiceRoster = \(ch\) => \{[\s\S]*?VC && VC\.ch === ch[\s\S]*?ids\.unshift\(myId\(\)\)/,
  'participante local deve permanecer no roster da própria chamada');
assert.match(source, /srv\.byId\[u\] \|\| \(u === myId\(\) \? A\.me : null\)/,
  'lista lateral deve usar o perfil local quando ele não vier no mapa de membros');
assert.match(source, /srv\.byId\[u\] \|\| \(u === me \? A\.me : null\)/,
  'grade da chamada deve renderizar o perfil local');
console.log('Server invite routing and voice self-avatar contracts: OK');
