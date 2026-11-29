# Plano de enforcement MFA/AAL2 — SHIQI

Data: 2026-11-28  
Estado: **migration 0026 preparada na branch paralela; não aplicada no Supabase remoto**  
Ambiente: Supabase paralelo `ujdosskjycrdkcgsswfa`

## Problema confirmado

A Edge Function e a interface implementam cadastro/validação TOTP e códigos de recuperação, mas o enforcement termina no fluxo de login do app. O Supabase Auth também pode emitir sessão AAL1 para uma senha válida antes do desafio MFA. Os SQLs canônicos atuais não verificam `auth.jwt()->>'aal'` nas policies RLS.

A auditoria encontrou 45 funções SECURITY DEFINER públicas; 39 são executáveis por `authenticated`. Essas funções podem executar como owner e ignorar RLS. Portanto, adicionar apenas uma policy restritiva às tabelas não cobre todas as RPCs.

Consulta read-only em 2026-11-28 encontrou zero fatores MFA verificados cadastrados. A lacuna permanece relevante para qualquer conta que ativar MFA no futuro.

## Comportamento-alvo

- Usuário sem fator TOTP verificado: AAL1 continua permitido, preservando o login normal.
- Usuário com fator TOTP verificado: somente JWT com claim `aal = aal2` pode ler/gravar dados privados e chamar RPCs protegidas.
- Sessões de serviço (`service_role`) e operações administrativas legítimas não devem ser bloqueadas.
- Usuário sem identidade válida nunca deve passar pelo helper.
- MFA recovery/desativação deve seguir fluxo explícito e não permitir acesso AAL1 enquanto o fator ainda estiver verificado.

## Desenho necessário

1. Criar helper privado, SECURITY DEFINER, `search_path = ''`, que retorne falso sem identidade válida; se existir fator verificado em `auth.mfa_factors`, exigir `auth.jwt()->>'aal' = 'aal2'`; sem fator verificado, permitir AAL1. Preservar `service_role` e sessões administrativas (`session_user` postgres/supabase_admin) sem bloqueio.
2. Adicionar policies `AS RESTRICTIVE` às 13 tabelas públicas canônicas com grants diretos a authenticated, mantendo as policies permissivas atuais. Aplicar também a `storage.objects` e `realtime.messages`. O bucket attachments é privado; avatars é público, portanto leituras públicas de avatar permanecem públicas por desenho, enquanto writes autenticados passam pela policy.
3. Inventariar as 39 funções SECURITY DEFINER executáveis por authenticated. A migration move cada implementação original por OID para private.aal2_impl__* e recria a mesma assinatura pública como wrapper SECURITY DEFINER que executa private.assert_aal2() antes de delegar. Isso preserva o contrato PostgREST e protege RPCs que ignoram RLS por executar como owner. O schema private deve permanecer fora dos schemas expostos pelo PostgREST.
4. Revisar overloads, wrappers e funções privadas chamadas por RPCs públicas para evitar caminho indireto sem guard.
5. Preservar as seis funções administrativas que só são executáveis por service_role e as cinco tabelas internas/ cinco tabelas legacy sem grants diretos. A helper permite também sessões administrativas postgres/supabase_admin.
6. Ajustar o fluxo de login para que a sessão AAL1 temporária não seja devolvida quando MFA está ativo; devolver apenas a sessão após verificação TOTP/recovery. A Edge Function deve falhar fechada se a consulta de fatores falhar.

## Matriz de regressão obrigatória em banco isolado

| Identidade | Fator verificado | Claim JWT | Resultado esperado |
|---|---:|---|---|
| Usuário A | não | aal1 | permitido conforme RLS normal |
| Usuário A | sim | aal1 | negado em REST, RPC, Storage e Realtime |
| Usuário A | sim | aal2 | permitido conforme RLS normal |
| Usuário B | sim | aal1 | não lê/grava recursos de A |
| service_role | qualquer | service | operações administrativas mantidas |

Testar explicitamente:
- SELECT/INSERT/UPDATE/DELETE em `profiles`, `messages`, `servers`, `channels`, `friendships`, `dm_members`, `server_events`, `voice_members` e outras tabelas com policies.
- Todas as 39 RPCs executáveis por authenticated, incluindo overloads.
- Storage `avatars` e `attachments`.
- Realtime `messages` e tópicos privados de voz.
- Login normal, login TOTP, recovery code, desligar MFA e revogar sessões.
- AAL1 de usuário com MFA não deve acessar endpoint protegido mesmo que o token tenha assinatura válida.

## Restrições de execução

- Não aplicar este plano diretamente no banco remoto atual.
- Primeiro criar migração versionada no paralelo e testar em branch/local Postgres ou projeto isolado.
- Não inserir manualmente em `auth.users`; fatores de teste devem ser criados pelo fluxo Auth normal ou por fixture isolada que não persista.
- Só promover a migração após revisão completa de policies, grants, funções e regressão AAL1/AAL2.


## Implementação preparada em 2026-11-29

- Migration versionada: supabase/migrations/0026_mfa_aal2_enforcement.sql.
- A helper private.aal2_satisfied() permite AAL1 somente quando não há fator verificado; com fator verificado exige aal2. Também preserva JWT/role service_role e sessões administrativas postgres/supabase_admin.
- A migration protege as 13 tabelas públicas com grants, storage.objects e realtime.messages.
- As 39 RPCs são substituídas por wrappers públicos com a mesma assinatura; implementações originais ficam em private. As seis funções apenas administrativas permanecem fora do wrapper.
- Regressão isolada PostgreSQL 17 passou no CI run 46278510603 com funções representativas void, scalar e set-returning, RLS, Storage, Realtime, AAL1 com MFA, AAL2, usuário sem MFA e service_role. A sessão administrativa (session_user postgres/supabase_admin/service_role) está incluída e validada no teste isolado.
- A migration não foi aplicada ao Supabase remoto. Antes de qualquer aplicação, confirmar no painel/API que private não está entre os schemas expostos pelo PostgREST e revisar a contagem real de 39 RPCs.


## Cobertura ampliada do teste de assinatura

O fixture PostgreSQL foi ampliado para criar os 39 contratos reais observados na auditoria de 2026-11-29 (incluindo overloads, argumentos de entrada e retornos TABLE), mais três RPCs de teste. A regressão passa a exigir 42 wrappers no banco isolado. A função is_server_member é usada por uma policy permissiva antes da migration para validar que a mudança de schema preserva a dependência por OID; a policy restritiva AAL2 deve continuar bloqueando AAL1. A auditoria não encontrou tipos customizados, argumentos variádicos ou argumentos com DEFAULT entre as 39 funções.


## Resultado da regressão completa — 2026-11-29

- CI run 46279844706: SUCCESS em todos os jobs (Rust/Clippy, frontend browser smoke, Supabase JWKS, PostgreSQL 17 AAL2 e Railway smoke).
- O harness cria as 39 assinaturas exatas observadas no projeto, mais três RPCs representativas; a migration cria e valida 42 wrappers no ambiente isolado.
- A regressão cobre as duas sobrecargas de send_friend_request, três RETURNS TABLE, a policy que depende do OID de is_server_member, AAL1 com fator verificado, AAL2, usuário sem MFA, service_role e sessão SQL administrativa.
- As 39 funções reais são owned by postgres, usam search_path vazio, são PARALLEL UNSAFE e não leakproof; não há tipos fora de pg_catalog, DEFAULT ou argumentos variádicos. O gerador preserva os atributos relevantes.
- O frontend existente já trata mfa_required, código TOTP de seis dígitos e recovery_code; não é necessário reconstruir a interface MFA.
- A versão canônica da migration deve permanecer byte a byte idêntica ao arquivo em supabase/migrations/0026_mfa_aal2_enforcement.sql; o CI verifica essa igualdade.
- Ainda é obrigatório confirmar que private não está entre os schemas expostos pelo PostgREST antes de aplicar a migration remota. Nenhuma DDL foi aplicada ao Supabase remoto.


## Preflight remoto repetido — 2026-11-29

A consulta somente de leitura confirmou:
- 39 RPCs públicas SECURITY DEFINER executáveis por authenticated.
- 39/39 owned by postgres, 39/39 com search_path vazio, 39/39 PARALLEL UNSAFE, 0 leakproof.
- 0 argumentos DEFAULT, 0 variádicos, 0 tipos fora de pg_catalog.
- 3 dependências de policies para is_server_member.
- 13 tabelas públicas com grants diretos; 0 dessas tabelas sem RLS.
- RLS habilitado em storage.objects e realtime.messages; auth.mfa_factors existe.
- Buckets attachments privado e avatars público.
- 0 helpers AAL2 preexistentes, 0 funções aal2_impl__ preexistentes e 0 RPCs públicas já protegidas pelo guard.
- CI run 46280317438 SUCCESS, incluindo o teste das 39 assinaturas, o espelho canônico e os demais jobs.
- Não foi possível confirmar a configuração Exposed schemas por SQL; é obrigatório verificar no Dashboard que private não está exposto antes da aplicação.


## Aplicação remota paralela concluída — 2026-11-29

- A migration \`shiqi_mfa_aal2_enforcement_0026\` foi aplicada com sucesso no projeto Supabase \`shiqi-parallel\` (ujdosskjycrdkcgsswfa), não em produção.
- Migration history: \`20261129170004\`.
- Pós-validação confirmou 39 wrappers públicos AAL2, 39 implementações privadas, 15 políticas restritivas (13 tabelas públicas, Storage e Realtime), RLS habilitado em todas, wrappers com owner postgres e search_path vazio, EXECUTE para authenticated e revogado para anon/PUBLIC.
- \`private\` permaneceu não exposto no Data API; PostgREST recebeu reload schema.
- Advisors não retornaram findings de health. Avisos de SECURITY DEFINER permanecem porque os wrappers públicos precisam continuar executáveis pelos usuários autenticados; a função de entrada agora valida AAL2. Também existem 5 avisos INFO de tabelas internas RLS sem policies, 1 aviso de leaked-password protection desativada e 17 índices ainda não usados.
- A aplicação da migration não substitui os testes de autenticação reais. Próxima etapa é testar TOTP com contas de teste, comparar AAL1/AAL2, testar duas identidades e exercitar RPCs, RLS, Storage e Realtime antes de integrar à main.


## Teste manual real — 2026-11-29

- TOTP foi ativado no preview paralelo com Google Authenticator e o usuário recebeu os códigos de recuperação.
- Logout e login subsequente com e-mail/senha exigiu o código TOTP; após inserir o código de seis dígitos, a sessão foi aberta com sucesso. O teste manual de login MFA está aprovado.
- Ainda falta comprovar explicitamente o claim AAL2 do JWT emitido, testar as RPCs/RLS com AAL1 e AAL2, duas identidades, Storage e Realtime.
- A tela Privacidade e segurança precisa mostrar estado persistente “Ativado” e oferecer desativação com reautenticação TOTP/recovery code. A ativação está confirmada no banco; o estado visual ainda está confuso.
- Os códigos de recuperação foram mostrados em captura compartilhada e devem ser tratados como comprometidos; regenerar antes de uso real.
- Produção/main permanecem intocadas.
