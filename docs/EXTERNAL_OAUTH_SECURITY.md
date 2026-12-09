# Arquitetura de contas externas — Shiqi

## Escopo

Conexões de contas de usuário com Steam, Twitch, Spotify e YouTube. A conexão é individual por usuário Shiqi e nunca concede acesso à conta Shiqi ao provedor externo.

## Protocolos por provedor

- **Twitch:** OAuth 2.0 Authorization Code, troca de código exclusivamente no servidor e consulta de identidade em Helix. O fluxo usa state de uso único; Twitch não recebe PKCE.
- **Spotify:** OAuth 2.0 Authorization Code com PKCE S256, troca e renovação de tokens exclusivamente no servidor.
- **YouTube:** Google OAuth 2.0 Authorization Code com PKCE S256 e somente o escopo de leitura do YouTube.
- **Steam:** Steam OpenID 2.0 (não OAuth 2.0). Validar a resposta com `check_authentication` no endpoint oficial e extrair o SteamID somente de uma URL de identidade validada.

## Arquitetura de segurança

1. O navegador chama a Edge Function autenticada com o JWT Supabase do usuário atual.
2. A função confirma o usuário com `auth.getUser(token)`; não confia em IDs enviados pelo navegador.
3. A função gera estado aleatório de alta entropia, grava somente SHA-256 do estado e vincula-o ao usuário/provedor, com validade curta e uso único.
4. Para OAuth 2.0, gera PKCE S256 e mantém o verifier apenas no servidor, cifrado em repouso.
5. O callback público não recebe JWT. Ele consome o `state` atomicamente, valida a resposta do provedor e **não cria a conexão diretamente**. Em vez disso, guarda a identidade e os tokens cifrados em `external_oauth_pending` por até cinco minutos e redireciona com um ticket aleatório de uso único.
6. O navegador envia esse ticket à ação `complete` usando o JWT da sessão Shiqi atual. Uma RPC atômica só entrega os dados pendentes se o `user_id` autenticado for exatamente o usuário que iniciou o fluxo; tentativa por outra conta, ticket expirado ou replay falha. Assim, abrir/forçar o callback em outro navegador não vincula a conta externa à conta do iniciador sem a sessão correspondente.
7. A troca do código e as chamadas de perfil são server-to-server. Client secrets nunca são enviados ao navegador.
8. Tokens de acesso, renovação e PKCE verifier são cifrados com AES-256-GCM usando chave exclusiva de ambiente. Banco guarda somente ciphertext com prefixo de versão; descriptografia fica restrita à Edge Function. A função aceita chaves versionadas para rotação: cadastrar a nova chave, mudar a versão ativa e manter as chaves antigas disponíveis. Ao abrir a lista de conexões, os tokens e verificadores daquele usuário são recriptografados gradualmente para a versão ativa; só remova uma chave antiga depois de confirmar que não restam registros com seu prefixo.
9. As tabelas ficam no schema `public` (necessário para o acesso PostgREST usado pela Edge Function), mas com RLS habilitada e todos os privilégios revogados de `anon` e `authenticated`. Somente `service_role` opera nelas; a função RPC de consumo do estado também tem execução revogada para os papéis públicos.
10. A função oferece ações autenticadas de listar, renovar tokens e desconectar. Refresh tokens rotativos são substituídos de forma cifrada; a renovação nunca devolve tokens ao navegador. Desconectar apaga os dados locais e tenta revogar no Twitch/Google. Spotify não oferece endpoint de revogação de token para este fluxo; a interface orienta a revogação manual no painel do Spotify. Steam OpenID não cria token persistente.
11. Logs nunca incluem authorization codes, state, access/refresh tokens, client secrets ou respostas integrais de token.

## Credenciais necessárias e estado do cadastro

Os valores são cadastrados como secrets da Edge Function no Supabase, nunca em arquivos ou no frontend. Estado informado em 9 de dezembro de 2026:

- `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` — cadastrados pelo responsável.
- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` — cadastrados pelo responsável.
- `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` — pendentes (bloqueio no Google Cloud Console).
- `STEAM_OPENID_REALM` (origem HTTPS do callback Supabase: `https://vjkqyqdabypdylhoupha.supabase.co`; cadastrado pelo responsável; o realm deve corresponder à origem do callback).
- `EXTERNAL_OAUTH_ENCRYPTION_KEY` (chave inicial v1: 32 bytes aleatórios, base64; gerada com CSPRNG e cadastrada pelo responsável).
- `EXTERNAL_OAUTH_ACTIVE_KEY_VERSION` (cadastrado como `v1`; a implementação em produção aceita `v1` e `1`, normalizando internamente).
- `EXTERNAL_OAUTH_ENCRYPTION_KEY_V2` e versões futuras (adicionar antes de mudar a versão ativa; manter as chaves antigas enquanto houver ciphertext daquela versão)

A ausência de qualquer configuração deve deixar o provedor indisponível e falhar de forma fechada. Nunca criar valores fictícios nem habilitar conexões parcialmente.

## Redirects previstos

Callback único: `https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/external-oauth/callback`

O mesmo callback é registrado nos painéis dos provedores quando as credenciais forem cadastradas. Para Steam, o realm deve corresponder à origem do callback Supabase, pois o OpenID exige que o `return_to` esteja dentro do realm. Para desenvolvimento local, usar somente redirect URI local explicitamente permitido no ambiente local; nunca aceitar redirect arbitrário vindo do navegador.

## Regras operacionais

- Nenhuma credencial de provedor deve entrar em Git, frontend, logs ou tabela de configuração pública.
- Não habilitar sincronização/compartilhamento de atividade apenas porque a conta foi conectada. Isso exige consentimento separado e permissões específicas.
- YouTube não deve pedir escopo de escrita ou gerenciamento de canal.
- Spotify deve começar com leitura mínima (perfil e reprodução atual, se aprovada pelo produto).
- Twitch deve começar com identidade mínima; não solicitar e-mail se não for necessário.
- Steam deve validar a assinatura OpenID no servidor; não confiar em SteamID informado pelo cliente.
- A conexão não deve ser ativada em produção antes de testes de callback, replay, expiração, isolamento entre contas, confirmação do ticket pela mesma sessão Shiqi, renovação, desconexão, revogação e rotação de chaves.

## Estado

A arquitetura foi integrada à `main` pela PR #72 em 9 de dezembro de 2026, após a aprovação dos checks automatizados de CI. A implementação foi integrada à `main`; as duas migrations OAuth foram aplicadas à produção e a Edge Function `external-oauth` foi publicada e está ACTIVE (versão 1) em 9 de dezembro de 2026. Twitch, Spotify, Steam realm e a chave de criptografia foram cadastrados conforme confirmação do responsável; os valores dos secrets não são legíveis pela integração. Google/YouTube permanece pendente. Os testes reais de autorização/callback e a conexão efetiva de contas ainda precisam ser concluídos; nenhuma conta externa foi conectada até o momento.
