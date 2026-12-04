# Reconciliação do histórico de migrations do Supabase

Data da inspeção: 2026-12-04  
Repositório: `steamconnectalex-collab/square`, branch `main` no commit `de164b99acb686c5384cd7a10e5c3521b4688302`  
Projeto remoto: `vjkqyqdabypdylhoupha` (`square`)

## Resultado da contagem

- Arquivos SQL em `supabase/migrations/`: **46**.
- Registros retornados pelo histórico remoto do Supabase: **51**.
- O inventário é somente de leitura. Nenhum SQL, migration, `db push`, `migration repair`, reset ou alteração no projeto remoto foi executado.

Esses números não devem ser interpretados como cinco migrations que precisam ser aplicadas. Os nomes/versões locais e os registros remotos não usam um padrão uniforme: os arquivos antigos usam prefixos curtos sequenciais (`0001`, `0029`, etc.), enquanto o remoto usa versões de 14 dígitos. Há ainda arquivos locais que documentam ou consolidam mais de uma migration histórica.

## Correspondências confirmadas por nome ou comentário no arquivo

| Arquivo local | Registro remoto | Observação |
|---|---|---|
| `0010_aceite_dos_termos.sql` | `aceite_dos_termos` | O próprio arquivo registra que já foi aplicado com esse nome. |
| `0019_conta_privacidade_dm.sql` | `conta_privacidade_dm` | Correspondência pelo nome. |
| `0020_reacoes.sql` | `0020_reacoes` | Correspondência pelo nome. |
| `0021_eventos.sql` | `0021_eventos` | Correspondência pelo nome. |
| `0022_topicos_e_alt.sql` | `0022_topicos_e_alt` | Correspondência pelo nome. |
| `0023_estado_da_chamada.sql` | `estado_da_chamada` | Correspondência pelo nome. |
| `0029_cloudflare_sfu_voice_sessions.sql` | `cloudflare_sfu_voice_sessions_0029` | Correspondência pelo nome. |
| `0029_shiqi_private_attachments_production.sql` | `shiqi_private_attachments_production` | Correspondência pelo nome. |
| `0030_mfa_resend_security_notifications.sql` | `mfa_resend_security_notifications` | Correspondência pelo nome. |
| `0030_voice_sfu_sessions_indexes.sql` | `voice_sfu_sessions_indexes_0030` | Correspondência pelo nome. |
| `0031_username_case_sensitive_identity.sql` | `username_case_sensitive_identity` | Correspondência pelo nome. |
| `0032_friend_request_profile_visibility.sql` | `friend_request_profile_visibility` | Correspondência pelo nome. |
| `0033_voice_sfu_registry_invoker_rls.sql` | `voice_sfu_registry_invoker_rls_0033` | Correspondência pelo nome. |
| Arquivos com prefixo `202612...` | Registros remotos de cobrança, privacidade de DMs e analytics com nomes equivalentes | Os nomes se correspondem; a versão registrada remotamente é o horário de aplicação e não necessariamente o prefixo original do arquivo. |

## Consolidações e ausências que exigem cuidado

| Item do histórico remoto | Situação nos arquivos locais | Ação segura |
|---|---|---|
| `auth_schema_profiles_codes_qr`, `verify_email_code_and_qr_requester`, `rate_limit_and_session_revoke` | Existe `0001_acesso_a_conta.sql`, descrito como retrato do estado atual da base, mas não como cópia individual dessas três migrations. | Não presumir equivalência 1:1. Recuperar os SQLs históricos ou construir uma baseline comprovadamente equivalente, sem reaplicar o retrato. |
| `servidores_e_canais` | `0002_chat_e_perfil.sql` declara que servidores, membros, canais e funções já existiam antes dele; não há um arquivo local independente com o nome da migration original. | Restaurar o SQL de origem a partir do histórico/backup. Não recriar tabelas ou funções por suposição. |
| `musica_favoritas_e_playlists` e `musica_limites_corrigidos` | O cabeçalho de `0011_musica_base.sql` informa explicitamente que esse arquivo é o registro combinado das duas migrations e que o SQL completo permanece no histórico remoto. | Preservar os registros remotos; não tratar a falta de um arquivo por migration como pendência de aplicação. Recuperar os SQLs individuais para a trilha local. |
| `dm_member_visibility_guard` | Não foi encontrado arquivo local independente com esse nome. | Recuperar o SQL original e revisar sua relação com as políticas/guards atuais antes de reconstruir a trilha local. |
| `shiqi_aal2_wrappers_production` e `shiqi_aal2_execute_rls_guard_production` | Há `0028_shiqi_aal2_production.sql`, que promove a proteção AAL2 para produção. O arquivo local `0027_restringir_execucao_aal2.sql` declara expressamente que foi aplicado somente no projeto paralelo e nunca deve ser executado diretamente na produção. | Revisar o conteúdo integral de `0028` contra os dois registros remotos antes de concluir a correspondência. Manter `0027` fora de qualquer sequência de produção. |

## Prefixos duplicados e diferença de versão

Há dois arquivos locais com prefixo `0029` e dois com prefixo `0030`. Isso é uma colisão de versões no padrão antigo de nomes. Não renomear esses arquivos isoladamente: primeiro é necessário adotar uma convenção única com versões de 14 dígitos, preservar a origem e conferir se a nova sequência corresponde a cada registro remoto.

O arquivo `0027_restringir_execucao_aal2.sql` é especialmente importante: o seu próprio comentário o limita ao banco paralelo. A presença dele na pasta local não significa que ele pertença à sequência de produção.

## Decisão operacional

**Bloqueado por segurança: não executar `supabase db push`, `supabase migration repair`, `apply_migration`, reset ou qualquer DDL na produção enquanto esta reconciliação estiver incompleta.**

Antes de liberar uma sincronização, é necessário:

1. Recuperar os SQLs originais ausentes ou consolidados a partir do histórico de commits, backups ou fontes de migração confiáveis.
2. Comparar cada arquivo SQL com seu registro remoto e registrar correspondência 1:1 ou consolidação 1:N, sem inferir equivalência apenas pelo nome.
3. Preparar uma sequência local canônica, com versão única de 14 dígitos, preservando o histórico e excluindo explicitamente migrations exclusivas do projeto paralelo.
4. Validar a sequência em ambiente isolado, comparando o schema resultante com o projeto existente.
5. Só então propor qualquer reparo de histórico ou aplicação, em PR separado e com revisão explícita.

## Fontes da inspeção

- Arquivos `supabase/migrations/*.sql` da branch `main`.
- Histórico retornado pela operação de listagem de migrations do projeto Supabase `vjkqyqdabypdylhoupha`.
- Comentários de origem encontrados em `0001_acesso_a_conta.sql`, `0002_chat_e_perfil.sql`, `0011_musica_base.sql`, `0027_restringir_execucao_aal2.sql` e `0028_shiqi_aal2_production.sql`.

Este documento registra o estado comprovado da inspeção. Não declara a reconciliação de produção concluída; registra exatamente o que pode ser mapeado com segurança e o que ainda precisa recuperar do histórico.


## Recuperação dos SQLs originais — 2026-12-04

A inspeção inicial da tabela `supabase_migrations.schema_migrations` havia usado apenas a listagem de versões e nomes. Uma consulta somente de leitura à própria tabela revelou também a coluna `statements`, que guarda o SQL executado para cada migration.

### Resultado comprovado

- Registros remotos: **51**.
- Registros com `statements` preenchido: **51 de 51**.
- Cada registro contém um bloco SQL completo.
- Conteúdo SQL original armazenado: aproximadamente **193.765 caracteres**.
- Foram criados **51 arquivos canônicos** em `supabase/migrations/`, com nomes no formato `<version>_<name>.sql` e prefixos idênticos aos 14 dígitos de `version` no Supabase.
- Os 46 arquivos locais anteriores foram preservados, sem perda, em `docs/archive/supabase-migrations-before-recovery/`. Isso mantém o material antigo para auditoria, mas o retira da pasta que o Supabase CLI considera ativa.
- `0027_restringir_execucao_aal2.sql`, exclusivo do projeto paralelo, está preservado somente no arquivo histórico e não integra a sequência remota de produção.

### Efeito e validação

A reconstrução alterou somente arquivos no GitHub. **Nenhuma migration foi reaplicada, nenhum DDL foi executado, nenhum registro foi apagado ou alterado em `supabase_migrations.schema_migrations`, e nenhum dado da aplicação foi tocado.**

Como a documentação do Supabase informa que `migration list` compara os timestamps dos arquivos locais com as versões remotas, os prefixos recuperados agora correspondem aos registros **51/51**. A confirmação final com o CLI (`supabase migration list --remote`) e um `db reset` em banco local descartável permanecem como validação antes do próximo `db push`. Não executar `db push` ou `migration repair` em produção antes dessa validação.

O comando oficial `supabase migration fetch` também recupera arquivos a partir da tabela de histórico; nesta sessão, a mesma fonte foi consultada somente para leitura pela coluna `statements`, pois o CLI não está disponível no ambiente conectado. Consulte a [referência oficial do comando](https://supabase.com/docs/reference/cli/supabase-migration-fetch).

## Observação relacionada ao checkout Sandbox

A consulta somente de leitura confirmou que já existe um registro de comprador em `public.billing_test_accounts`. A Edge Function `mercadopago` v12 usa esse e-mail automaticamente quando a variável opcional `MERCADOPAGO_TEST_PAYER_EMAIL` não está definida. Assim, a configuração desse segredo não é necessária para o caminho atual. A senha do comprador não é armazenada no banco; ela deve ser obtida no painel Mercado Pago Developers, em Contas de teste → Comprador. O teste ponta a ponta continua pendente até que exista também uma sessão autenticada do Shiqi para iniciar o checkout.
