# Preparação das credenciais OAuth — Shiqi

Este guia prepara os quatro provedores para a fase de cadastro. **Não contém credenciais reais** e não autoriza publicar a Edge Function, aplicar migrations ou ativar integrações em produção.

## Valores comuns

Callback exato a cadastrar nos provedores OAuth:

```text
https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/external-oauth/callback
```

Origem/realm exigido pelo Steam OpenID:

```text
https://vjkqyqdabypdylhoupha.supabase.co
```

Não use a URL do site Shiqi como callback do provedor: o callback é recebido pela Edge Function do Supabase. Não acrescente barras, parâmetros ou curingas ao URI registrado.

## 1. Twitch

1. Abra o [Twitch Developer Console](https://dev.twitch.tv/console/apps).
2. Crie uma aplicação para o Shiqi (ou selecione a aplicação dedicada já existente).
3. Configure OAuth Redirect URL com o callback exato acima.
4. Selecione a categoria apropriada para a aplicação e gere/consulte o client secret.
5. Guarde os valores para cadastrar como secrets no Supabase:
   - `TWITCH_CLIENT_ID`
   - `TWITCH_CLIENT_SECRET`

O fluxo implementado usa Authorization Code. Não solicite escopos adicionais sem necessidade aprovada.

## 2. Spotify

1. Abra o [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
2. Crie/selecione a aplicação do Shiqi.
3. Em Redirect URIs, adicione o callback exato acima e salve.
4. Copie Client ID e Client Secret:
   - `SPOTIFY_CLIENT_ID`
   - `SPOTIFY_CLIENT_SECRET`

O fluxo usa Authorization Code + PKCE S256. Os escopos implementados são `user-read-private`, `user-read-currently-playing` e `user-read-playback-state`. Confirme no painel do Spotify os requisitos atuais de modo de desenvolvimento, usuários autorizados e acesso à Web API antes de testes reais.

## 3. Google / YouTube

1. Abra o [Google Cloud Console](https://console.cloud.google.com/).
2. Crie/selecione um projeto dedicado ao Shiqi e habilite **YouTube Data API v3**.
3. Configure a tela de consentimento OAuth (marca, público, contatos e usuários de teste, quando aplicável).
4. Crie uma credencial OAuth Client ID do tipo **Web application**.
5. Em Authorized redirect URIs, adicione o callback exato acima.
6. Copie:
   - `GOOGLE_OAUTH_CLIENT_ID`
   - `GOOGLE_OAUTH_CLIENT_SECRET`

O escopo implementado é somente leitura: `https://www.googleapis.com/auth/youtube.readonly`. Verifique o status de publicação/verificação e as restrições de usuários de teste do projeto Google antes de liberar acesso amplo.

## 4. Steam

Steam usa OpenID 2.0, não OAuth 2.0. Não é necessário cadastrar Client ID ou Client Secret para o fluxo atual.

O único valor de configuração é:
- `STEAM_OPENID_REALM=https://vjkqyqdabypdylhoupha.supabase.co`

A função valida o retorno no endpoint oficial Steam OpenID e confere a origem/realm. Não substitua por URL informada pelo navegador.

## 5. Chave de criptografia

A função requer uma chave AES-GCM de 256 bits (32 bytes), codificada em Base64. Gere uma chave nova e exclusiva para este projeto em ambiente local confiável:

```bash
openssl rand -base64 32
```

Guarde o resultado em um gerenciador de segredos. Cadastre como:
- `EXTERNAL_OAUTH_ENCRYPTION_KEY` (chave inicial, versão 1)
- `EXTERNAL_OAUTH_ACTIVE_KEY_VERSION=v1 (a função também aceita `1`)`

Não reutilize senha, chave de API, JWT secret ou chave de outro ambiente. Não coloque o valor no Git, em issue, chat, frontend ou logs. Faça backup seguro antes de ativar: perder a chave torna os tokens já cifrados irrecuperáveis.

## 6. Cadastro seguro no Supabase (etapa posterior, após revisão)

Secrets necessários:

| Secret | Origem |
|---|---|
| `TWITCH_CLIENT_ID` | Twitch Developer Console |
| `TWITCH_CLIENT_SECRET` | Twitch Developer Console |
| `SPOTIFY_CLIENT_ID` | Spotify Developer Dashboard |
| `SPOTIFY_CLIENT_SECRET` | Spotify Developer Dashboard |
| `GOOGLE_OAUTH_CLIENT_ID` | Google Cloud Console |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google Cloud Console |
| `STEAM_OPENID_REALM` | Valor fixo documentado acima |
| `EXTERNAL_OAUTH_ENCRYPTION_KEY` | Gerado localmente |
| `EXTERNAL_OAUTH_ACTIVE_KEY_VERSION` | `1` |

O cadastro deve ser feito diretamente no Supabase Edge Function Secrets, ou por Supabase CLI autenticada em terminal confiável. Não envie valores secretos nesta conversa e não os registre em arquivos `.env` versionados.

Exemplo de comando **somente quando houver autorização para cadastrar** (substitua os placeholders no terminal local; não cole segredos neste documento):

```bash
supabase secrets set \
  TWITCH_CLIENT_ID="$TWITCH_CLIENT_ID" \
  TWITCH_CLIENT_SECRET="$TWITCH_CLIENT_SECRET" \
  SPOTIFY_CLIENT_ID="$SPOTIFY_CLIENT_ID" \
  SPOTIFY_CLIENT_SECRET="$SPOTIFY_CLIENT_SECRET" \
  GOOGLE_OAUTH_CLIENT_ID="$GOOGLE_OAUTH_CLIENT_ID" \
  GOOGLE_OAUTH_CLIENT_SECRET="$GOOGLE_OAUTH_CLIENT_SECRET" \
  STEAM_OPENID_REALM="https://vjkqyqdabypdylhoupha.supabase.co" \
  EXTERNAL_OAUTH_ENCRYPTION_KEY="$EXTERNAL_OAUTH_ENCRYPTION_KEY" \
  EXTERNAL_OAUTH_ACTIVE_KEY_VERSION="v1" \
  --project-ref vjkqyqdabypdylhoupha
```

Não execute o comando acima para sobrescrever os secrets já cadastrados. Twitch, Spotify, Steam realm e a chave de criptografia já foram cadastrados manualmente no projeto de produção conforme confirmação do responsável; os valores não são legíveis por esta integração e, portanto, não foram verificados automaticamente. Google/YouTube permanece pendente. As migrations foram aplicadas e a função foi publicada em produção em 9 de dezembro de 2026.

## Checklist antes de ativar

- [x] Aplicação Twitch criada e callback registrado.
- [x] Aplicação Spotify criada e callback registrado.
- [ ] Google Cloud / YouTube: criação do OAuth Client bloqueada; retomar depois.
- [x] Steam: realm cadastrado (não exige app OAuth).
- [ ] Callback idêntico registrado no Twitch, Spotify e Google.
- [ ] YouTube Data API v3 habilitada e consentimento configurado.
- [x] Credenciais Twitch e Spotify cadastradas como secrets no projeto de produção (confirmado pelo responsável; valores não inspecionados).
- [ ] Credenciais Google/YouTube pendentes.
- [x] Chave AES-256 gerada localmente, substituindo a primeira chave não criptograficamente segura, e cadastrada no Supabase (confirmado pelo responsável; backup não verificado).
- [x] `EXTERNAL_OAUTH_ACTIVE_KEY_VERSION=v1` cadastrado.
- [x] Secrets Twitch/Spotify, Steam realm e chave de criptografia cadastrados no projeto de produção (confirmado pelo responsável; valores não inspecionados).
- [x] Migrations OAuth aplicadas no projeto de produção em 9 dez 2026.
- [x] Edge Function `external-oauth` publicada e ACTIVE (versão 1) em 9 dez 2026.
- [ ] Testes reais de autorização, callback, cancelamento, replay, isolamento de conta, refresh e desconexão concluídos.
- [ ] Revisão de escopos e consentimento de produto concluída.

## Estado desta preparação

Estado em 9 de dezembro de 2026: Twitch e Spotify foram criados e seus Client ID/Client Secret cadastrados manualmente; `STEAM_OPENID_REALM`, `EXTERNAL_OAUTH_ENCRYPTION_KEY` e `EXTERNAL_OAUTH_ACTIVE_KEY_VERSION=v1` também foram cadastrados. Google/YouTube permanece pendente. O Supabase MCP não permite ler o conteúdo dos secrets, então o cadastro é baseado na confirmação do responsável, não em inspeção dos valores. As migrations OAuth foram aplicadas e a Edge Function `external-oauth` foi publicada e está ACTIVE (versão 1). Os testes reais com provedores ainda estão pendentes; nenhuma conta externa foi conectada e nenhuma integração foi considerada operacional.
