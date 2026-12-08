# Arquitetura de contas externas — Shiqi

## Escopo

Conexões de contas de usuário com Steam, Twitch, Spotify e YouTube. A conexão é individual por usuário Shiqi e nunca concede acesso à conta Shiqi ao provedor externo.

## Protocolos por provedor

- **Twitch:** OAuth 2.0 Authorization Code, troca de código exclusivamente no servidor e consulta de identidade em Helix.
- **Spotify:** OAuth 2.0 Authorization Code com PKCE S256, troca e renovação de tokens exclusivamente no servidor.
- **YouTube:** Google OAuth 2.0 Authorization Code com PKCE S256 e escopos mínimos de identidade/YouTube definidos no momento da conexão.
- **Steam:** Steam OpenID 2.0 (não OAuth 2.0). Validar a resposta com `check_authentication` no endpoint oficial e extrair o SteamID somente de uma URL de identidade validada.

## Arquitetura de segurança

1. O navegador chama a Edge Function autenticada com o JWT Supabase do usuário atual.
2. A função confirma o usuário com `auth.getUser(token)`; não confia em IDs enviados pelo navegador.
3. A função gera estado aleatório de alta entropia, grava somente SHA-256 do estado e vincula-o ao usuário/provedor, com validade curta e uso único.
4. Para OAuth 2.0, gera PKCE S256 e mantém o verifier apenas no servidor, cifrado em repouso.
5. O callback público não recebe JWT. Ele aceita somente uma transação pendente válida, consome o estado atomicamente e rejeita replay, expiração, provedor divergente ou callback inválido.
6. A troca do código e as chamadas de perfil são server-to-server. Client secrets nunca são enviados ao navegador.
7. Tokens de acesso e renovação são cifrados com AES-256-GCM usando chave exclusiva de ambiente. Banco guarda somente ciphertext; descriptografia fica restrita à Edge Function.
8. Tabelas ficam no schema não exposto `private`, com RLS habilitada e privilégios negados a `anon` e `authenticated`. Somente `service_role` opera nelas.
9. A função oferece ações autenticadas de listar e desconectar. Desconectar apaga tokens e metadados locais; revogação remota será tentada quando o provedor oferecer endpoint e credencial.
10. Logs nunca incluem authorization codes, state, access/refresh tokens, client secrets ou respostas integrais de token.

## Credenciais necessárias — NÃO CADASTRAR NESTA FASE

Configurar somente após revisão e aprovação da arquitetura:

- `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`
- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`
- `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`
- `STEAM_OPENID_REALM` (domínio oficial do Shiqi)
- `EXTERNAL_OAUTH_ENCRYPTION_KEY` (32 bytes aleatórios, base64)

A ausência de qualquer configuração deve deixar o provedor indisponível e falhar de forma fechada. Nunca criar valores fictícios nem habilitar conexões parcialmente.

## Redirects previstos

Callback único: `https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/external-oauth/callback`

O mesmo callback é registrado nos painéis dos provedores quando as credenciais forem cadastradas. Para desenvolvimento local, usar somente redirect URI local explicitamente permitido no ambiente local; nunca aceitar redirect arbitrário vindo do navegador.

## Regras operacionais

- Nenhuma credencial de provedor deve entrar em Git, frontend, logs ou tabela de configuração pública.
- Não habilitar sincronização/compartilhamento de atividade apenas porque a conta foi conectada. Isso exige consentimento separado e permissões específicas.
- YouTube não deve pedir escopo de escrita ou gerenciamento de canal.
- Spotify deve começar com leitura mínima (perfil e reprodução atual, se aprovada pelo produto).
- Twitch deve começar com identidade mínima.
- Steam deve validar a assinatura OpenID no servidor; não confiar em SteamID informado pelo cliente.
- A conexão não deve ser ativada em produção antes de testes de callback, replay, expiração, isolamento entre contas, desconexão e rotação de chaves.

## Estado

Esta especificação e a migration são a base de arquitetura. Nenhuma credencial foi cadastrada, nenhuma conta foi conectada e nenhuma integração foi ativada.
