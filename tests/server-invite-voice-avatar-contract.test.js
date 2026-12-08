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
assert.ok(source.includes("function voicePerson(srv, uid)"), 'roster deve resolver perfis de participantes com fallback');
assert.ok(source.includes("A.known && A.known[uid]"), 'roster deve consultar o cache global de perfis');
assert.ok(source.includes("name: 'Membro'"), 'participante confirmado não pode desaparecer se o perfil falhar');
assert.ok(source.includes("data-voice-user=\"${esc(u)}\""), 'lista lateral deve renderizar cada participante ativo');
assert.ok(source.includes("const people = ids.map((u) => voicePerson(srv, u))"), 'grade da chamada deve manter todos os participantes do roster');
assert.ok(source.includes("const missing = Array.from(new Set(Object.keys(r).flatMap((channelId) => r[channelId])))"), 'perfis ausentes devem ser carregados a partir do roster ativo');
assert.ok(source.includes("avatar_path,last_seen,presence"), 'busca complementar deve carregar o caminho do avatar');
assert.ok(source.includes("(!cached || !cached.avatar)"), 'perfil sem avatar no cache deve ser recarregado para a lista de voz');
assert.ok(source.includes("return ids.slice(0, 10)"), 'roster deve manter até dez participantes e incluir o usuário local');
assert.ok(source.includes("const full = people.length >= 10"), 'tela de pré-entrada deve respeitar o limite de dez pessoas');
assert.ok(source.includes("mnote\">Até 10 pessoas por sala."), 'texto de criação de canal deve informar dez vagas');
assert.ok(source.includes("function liveBadgeHTML(count)"), 'indicador de transmissão deve mostrar AO VIVO e o contador');
assert.ok(source.includes("const media = `${st.v ? liveBadgeHTML(liveViewerCount(u, st)) : ''}`"), 'lista lateral deve mostrar transmissão e quantidade de espectadores');
assert.ok(source.includes("const mediaBadges = st.v ? liveBadgeHTML(liveViewerCount(p.id, st)) : ''"), 'grade da chamada deve mostrar transmissão e quantidade de espectadores');
assert.ok(source.includes("state.s ? 'screen' : 'camera'"), 'contador deve diferenciar espectadores de câmera e compartilhamento de tela');

console.log('Server invite routing and voice self-avatar contracts: OK');
