const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const handler = read('supabase/functions/external-oauth/index.ts');
const migration = read('supabase/migrations/20261208210000_external_oauth_foundation.sql');
const csrfMigration = read('supabase/migrations/20261208220000_external_oauth_csrf_confirmation.sql');
const returnOriginMigration = read('supabase/migrations/20261209130000_external_oauth_return_origin.sql');
const settings = read('site/settings-pages.js');
const docs = read('docs/EXTERNAL_OAUTH_SECURITY.md');

assert.match(handler, /ADMIN\.auth\.getUser\(token\)/, 'ações iniciadas pelo usuário devem validar o JWT no servidor');
assert.match(handler, /crypto\.getRandomValues/, 'state deve usar entropia criptográfica');
assert.match(handler, /await sha\(state\)/, 'somente o hash do state deve ser persistido');
assert.match(handler, /claim_external_oauth_state/, 'callback deve consumir o state atomicamente e uma única vez');
assert.match(handler, /AES-GCM/, 'tokens e PKCE verifier devem ser cifrados em repouso');
assert.match(handler, /EXTERNAL_OAUTH_ACTIVE_KEY_VERSION/, 'chaves de criptografia devem suportar versões para rotação');
assert.match(handler, /configured\.slice\(1\)/, 'a versão de chave já cadastrada com prefixo v deve ser normalizada sem alterar o segredo');
assert.match(handler, /return "v" \+ version \+ ":"/, 'a versão normalizada deve continuar identificando o ciphertext');
assert.match(handler, /async function rewrapUserSecrets/, 'tokens antigos devem ser recriptografados gradualmente após rotação');
assert.match(handler, /return "v" \+ version \+ ":"/, 'ciphertext deve identificar a versão da chave usada');
assert.match(handler, /code_challenge_method", "S256"/, 'provedores OAuth com suporte devem usar PKCE S256');
assert.match(handler, /check_authentication/, 'Steam OpenID deve ser verificado no endpoint oficial');
assert.match(handler, /external_oauth_pending/, 'callback público deve apenas preparar uma conexão pendente');
assert.match(handler, /claim_external_oauth_pending/, 'a conclusão deve consumir ticket de uso único no servidor');
assert.match(handler, /p_user_id: userId/, 'o ticket deve ser vinculado ao usuário autenticado atual');
assert.match(handler, /body\.action === \"complete\"/, 'a conclusão deve exigir ação autenticada');
assert.match(handler, /go\("confirm", p, ticket, returnOrigin, row\.user_id\)/, 'callback deve retornar para a origem permitida e vincular a confirmação à conta Shiqi que iniciou o fluxo');
assert.match(handler, /openid\.claimed_id/, 'SteamID deve vir da asserção OpenID, nunca do cliente');
assert.match(handler, /access_token_ciphertext/, 'token de acesso deve ser persistido cifrado');
assert.match(handler, /refresh_token_ciphertext/, 'token de renovação deve ser persistido cifrado');
assert.match(handler, /async function refreshConnection/, 'o backend deve renovar tokens sem expô-los ao navegador');
assert.match(handler, /refresh_lock_until/, 'a renovação deve ser serializada para evitar corrida na rotação de refresh tokens');
assert.match(handler, /async function revokeProviderTokens/, 'a desconexão deve tentar revogação remota quando suportada');
assert.match(handler, /body\.action === "refresh"/, 'a renovação deve ser acionável apenas pela Edge Function autenticada');
assert.match(handler, /remote_revocation/, 'a interface deve receber somente o estado da revogação, nunca os tokens');
assert.match(settings, /authFetch\('\/functions\/v1\/external-oauth'/, 'tela de conexões deve chamar a Edge Function autenticada');
assert.match(settings, /SET\.acts\.disconnect/, 'usuário deve poder desconectar uma conta');
assert.match(settings, /SET\.acts\.connect/, 'usuário deve poder iniciar uma conexão real');

assert.match(migration, /enable row level security/i, 'tabelas precisam de RLS');
assert.match(migration, /revoke all on public\.external_connections from public, anon, authenticated/i, 'contas conectadas não podem ser acessadas diretamente pelos papéis públicos');
assert.match(migration, /revoke all on public\.external_oauth_states from public, anon, authenticated/i, 'estados OAuth não podem ser acessados diretamente pelos papéis públicos');
assert.match(migration, /grant all on public\.external_connections to service_role/i, 'somente o backend privilegiado deve operar as conexões');
assert.match(migration, /grant execute on function public\.claim_external_oauth_state\(text\) to service_role/i, 'consumo atômico do state deve ser restrito ao backend');
assert.match(docs, /Nenhuma credencial foi cadastrada/, 'documentação deve registrar que a etapa de credenciais não foi iniciada');

assert.match(settings, /action: 'complete', ticket: callbackTicket/, 'frontend deve confirmar com a sessão Shiqi atual');
assert.match(settings, /history\.replaceState/, 'ticket temporário deve ser removido da URL após tentativa de confirmação');
assert.match(csrfMigration, /enable row level security/i, 'tabela de conexões pendentes precisa de RLS');
assert.match(csrfMigration, /revoke all on public\.external_oauth_pending from public, anon, authenticated/i, 'tickets e tokens pendentes não podem ser lidos por papéis públicos');
assert.match(csrfMigration, /p\.user_id = p_user_id/i, 'RPC de confirmação deve exigir correspondência do usuário');
assert.match(csrfMigration, /grant execute on function public\.claim_external_oauth_pending\(text, uuid\) to service_role/i, 'somente o backend pode consumir tickets');
assert.match(returnOriginMigration, /add column if not exists return_origin text not null/i, 'state OAuth deve armazenar a origem de retorno');
assert.match(returnOriginMigration, /returns table\(provider text, user_id uuid, verifier_ciphertext text, return_origin text\)/i, 'RPC de state deve retornar a origem armazenada');
assert.match(returnOriginMigration, /grant execute on function public\.claim_external_oauth_state\(text\) to service_role/i, 'RPC atualizada continua restrita ao backend');

console.log('External OAuth security contracts: OK');
