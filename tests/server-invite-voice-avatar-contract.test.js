// Contratos de regressão para convites de servidor e presença local em chamadas.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'site', 'app.js'), 'utf8');

assert.ok(source.includes("case 'join': {"), 'rota join deve existir');
assert.ok(source.includes("S.joinCode = inviteCode(q.get('c') || '')"), 'rota join deve capturar o código do convite');
assert.ok(source.includes("S.after = 'app'") && source.includes("view = 'login'"), 'convite deve sobreviver ao redirecionamento para autenticação');
assert.ok(source.includes("mode: 'join'") && source.includes("code: S.joinCode"), 'após autenticar, o app deve abrir o modal com o código recebido');
assert.ok(source.includes("const inviteLink = (code) => location.origin + '/#join?c=' + encodeURIComponent(code)"), 'link de convite deve apontar para a raiz, não para /app');
assert.ok(source.includes("const voiceRoster = (ch) => {"), 'roster de voz deve ser calculado');
assert.ok(source.includes("VC && VC.ch === ch && myId() && !ids.includes(myId())"), 'participante local deve permanecer no roster da própria chamada');
assert.ok(source.includes("s.byId[u] || (u === myId() ? A.me : null)"), 'lista lateral deve usar o perfil local quando ele não vier no mapa de membros');
assert.ok(source.includes("srv.byId[u] || (u === me ? A.me : null)"), 'grade da chamada deve renderizar o perfil local');
console.log('Server invite routing and voice self-avatar contracts: OK');
