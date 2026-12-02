# SHIQI — acompanhamento

Última atualização: 2026-11-29 (migration 0026 aplicada no Supabase paralelo e pós-validação concluída)

## Trabalho em andamento — integração Rust com frontend (27/11/2026)

- O usuário confirmou que o cadastro no preview funcionou e que recebeu o e-mail de verificação; também confirmou que SITE_URL está completo no Supabase paralelo.
- Isso valida o fluxo de cadastro/e-mail no teste realizado, mas não substitui a validação de login, sessão persistente, GET /v1/me nem upload real.
- Iniciada a integração do frontend ao serviço Rust já implantado no Railway paralelo. Escopo inicial: direcionar somente uploads do bucket privado `attachments` para `POST /v1/attachments/upload`, enviando o JWT renovado do usuário, Content-Type e X-Attachment-Path. O Supabase Storage/RLS permanece como autoridade de autorização.
- Preservar uploads de avatar no fluxo Storage atual e leitura de anexos por signed URL de 60 segundos; não alterar Auth, layout ou outros fluxos.
- Frontend preview: https://shiqi-parallel-git-shiqi-parallel-dev-steamconnectalex-9536.vercel.app
- Serviço Rust: https://shiqi-core-development.up.railway.app
- Branch exclusiva: `shiqi-parallel-dev`. Não tocar em `main`, produção ou secrets.
- Próximas verificações: teste estático/automático do contrato de upload; CI; deploy automático no Railway a partir da branch; depois teste de `/v1/me` e upload no preview com a conta de teste do usuário.

## Requisito central
**Preservar os fluxos e evoluir o visual conforme o sistema Shiqi aprovado em 02/12/2026.** O diretório `site/` da raiz é a fonte de verdade. Música foi explicitamente retirada do produto pelo usuário e poderá ser removida somente da cópia paralela. Nenhuma outra simplificação/remoção de função sem autorização expressa.

## Em andamento agora

- [x] 2026-11-29 — Auditoria de retomada: branch shiqi-parallel-dev, Supabase paralelo ujdosskjycrdkcgsswfa ACTIVE_HEALTHY e Railway SHIQI Core Parallel confirmados; nenhum DDL/DML foi executado nesta rodada.
- [x] 2026-11-29 — Corrigido o teste de paridade RPC/SQL; 30 RPCs do frontend conferidas contra as definições SQL, sem chamadas sem função correspondente.
- [x] 2026-11-29 — Corrigido o mock de Storage no browser smoke para simular URL assinada e resposta da imagem; upload real continua adiado.
- [x] 2026-11-29 — CI run 46276234876 (commit 7364ccaf) SUCCESS: Rust, testes, Clippy, Docker, Auth/Deno, paridade, Playwright e smoke Railway.
- [x] 2026-11-29 — Sincronizadas em shiqi-parallel/apps/web/app.js as duas mudanças recentes da main: senha forte no cadastro e lista de membros fechada em telas até 1100px; Rust e design preservados.
- [x] 2026-11-29 — CI run 46276596578 (commit f916ee9d) SUCCESS após sincronização; Railway deploy SUCCESS e preview Vercel READY.
- [x] 2026-11-29 — Comparação com main: a main tem 7 commits que a branch não tem; não fazer merge integral. Integração futura será seletiva, preservando app desktop, Auth v10, domínio e remetente do projeto principal.
- [x] 2026-11-29 — Migration 0026 AAL2 preparada na branch paralela: helper fail-closed, 13 policies públicas restritivas, Storage/Realtime e wrappers para as 39 RPCs authenticated. Nenhum DDL foi aplicado ao Supabase remoto.
- [x] 2026-11-29 — CI run 46278510603 SUCCESS: PostgreSQL 17 isolado aprovou wrappers void/scalar/set-returning, RLS, Storage, Realtime, AAL1 com MFA negado, AAL2 permitido, usuário sem MFA permitido e service_role mantido.
- [x] 2026-11-29 — Refinamento administrativo concluído: session_user postgres/supabase_admin/service_role preservado; testado com session_user authenticator para simular PostgREST; NOTIFY pgrst, reload schema incluído.
- [x] 2026-11-29 — Confirmado no Dashboard que private não está exposto; usuário autorizou e migration 0026 foi aplicada somente no Supabase paralelo.
- [ ] 2026-11-29 — Validação manual pendente: login real no preview e confirmação de GET /v1/me com JWT real; depois duas contas Auth reais para RLS/Realtime. Não pedir nem compartilhar JWT no chat. Upload real permanece adiado pelo usuário.

- [x] 2026-11-27 — Cadastro real no preview confirmou envio de e-mail pela Edge Function Auth/Resend; usuário confirmou que SITE_URL está completo no Supabase paralelo. Login, sessão JWT e recuperação ainda precisam de validação separada.
- [x] 2026-11-27 — Serviço Rust implantado no Railway paralelo (https://shiqi-core-development.up.railway.app), healthcheck /healthz passou e usuário confirmou /readyz como ready.
- [x] 2026-11-27 — Frontend da branch configurado com CORE_URL e conectado a POST /v1/attachments/upload. O envio de imagens encaminha o JWT renovado, Content-Type e X-Attachment-Path; o Rust encaminha o JWT original ao Storage e mantém RLS como autoridade.
- [x] 2026-11-27 — Uploads de avatar continuam no bucket avatars via Storage; leitura de anexos permanece por signed URLs de 60 segundos. Limite de 3 MiB é conferido antes do envio.
- [x] 2026-11-27 — CI completo aprovado no run 46041802300: JWKS, sintaxe JavaScript, contrato frontend/Rust, cargo fmt, 21 testes Rust, Clippy e build Docker passaram.
- [x] 2026-11-27 — Vercel criou deployment READY do frontend integrado no commit d9801be24637215835b9e8c78b174997e4a7bf94; alias do preview: https://shiqi-parallel-git-shiqi-parallel-dev-steamconnectalex-9536.vercel.app.
- [ ] Próximo: validar login real e GET /v1/me com a sessão da conta de teste; em seguida, executar regressão de RLS/Realtime com duas contas. O teste de upload de imagem foi explicitamente adiado pelo usuário para uma fase posterior; não gastar mais tempo nesse bloqueio agora. Não pedir nem compartilhar JWT no chat.
- [ ] Adicionado ao workflow um smoke test runtime do Railway para `/healthz`, `/readyz` e rejeição de `/v1/me` sem Bearer token; aguardar CI após o commit `f8a8e2f`.

## Bloqueios atuais (27/11/2026)
- O limite de 10 participantes por voz agora tem locks transacionais por usuário e sala no SQL canônico e no draft; a proteção foi verificada estaticamente, mas ainda depende de teste concorrente em PostgreSQL. 
- Anexos: bucket `attachments` privado, signed URLs de 60s e policy por acesso à mensagem. O caminho Rust está integrado no branch, mas o teste de upload real foi adiado pelo usuário; manter como pendência não bloqueante.
- A validação de runtime dos SQLs segue pendente após o cutover. O helper `private.shares_server_with` foi endurecido para considerar apenas amizades aceitas; a verificação estática cobre o helper, mas não substitui teste RLS com dois usuários.
- Os fluxos MFA ainda não foram executados contra Supabase Auth; a correção foi estática. O comportamento de revogação de sessões ao excluir um fator verificado exige novo login no desligamento e sessão nova após recuperação.
- Leitura e escrita do Supabase paralelo confirmadas via conexão `Primary`; projeto `ujdosskjycrdkcgsswfa` estava `ACTIVE_HEALTHY`. A falha anterior era a conexão incorreta (`shiqi` apontava para o projeto antigo). O preflight pré-cutover passou 18/18; a migration canônica foi aplicada e o pós-check estrutural passou.
- A validação de parser/runtime em PostgreSQL isolado foi dispensada pelo usuário. A migration foi aplicada com sucesso em transação no projeto paralelo; os fluxos runtime de Auth/JWT/RLS/Storage/Realtime ainda precisam de testes de integração antes de conectar a UI.
- O projeto Vercel `square-chat` é o projeto principal conforme esclarecimento do usuário. Não alterar nem publicar nele nesta etapa. O projeto paralelo segue isolado; os checks Vercel reportaram limite de builds, sem bloquear o avanço do backend.
- O smoke test existente na raiz aponta para o site original e não valida a cópia paralela; não foi executado para evitar testar/altear o alvo errado.

## Concluído

- [x] 2026-12-02 — Codex: formalizado o padrão visual nos guias, revisadas produção e desenvolvimento com ECC e OpenDesign e ajustados foco do seletor de planos, estado do canal e superfície do compositor no preview. Ver [Auditoria de lançamento](docs/launch-audit.md).

- [x] 2026-12-02 — Codex: estendida a base visual do piloto para login, cadastro, recuperação, perfil, configurações, loja e Turbo. O preview reaproveita os componentes existentes e a apresentação do Turbo/Turbo Basic da main. O checkout continua indisponível no preview.

- [x] 2026-12-01 — Corrigido o transporte de autenticação dos previews Vercel: chamadas usam a rota de mesma origem `/api/shiqi-auth`, encaminhada à função Auth do Supabase paralelo. O endereço direto continua disponível no desenvolvimento local.

- [x] 2026-12-01 — Codex: piloto visual na branch `design/shiqi-visual-pilot`. Adicionado `apps/web/shiqi-theme.css` para reaproveitar as ilustrações, o HTML gerado da home e os componentes do chat. A home usa índigo e roxo, e o chat usa superfícies lavanda compatíveis com a preferência de tema existente. Após revisar home e chat no preview, aplicar a base visual a acesso, perfil, configurações, loja e Turbo.
- [x] 2026-11-27 — Restauradas as policies `voice_topic_select` e `voice_topic_insert` em `realtime.messages`, conforme migration original `0008_voz.sql`; ambas usam `private.can_voice_topic(realtime.topic())`. Incluídas no SQL canônico e no draft, com guardas de colisão no preflight e remoção explícita no rollback.
- [x] 2026-11-27 — Corrigida leitura de DMs após bloqueio: `private.is_channel_member`, `private.is_dm_member` e `private.can_read_attachment` agora consultam `private.dm_allowed`, respeitando bloqueios e mantendo a prévia de solicitação pendente sem bloqueio. Atualizados SQL canônico, draft, teste e relatório de segurança.
- [x] 2026-11-27 — Endurecida concorrência dos limites sujeitos a contagem: locks transacionais por autor/chave/servidor/usuário/mensagem em rate limit de mensagens e Auth, criação de servidores/canais/eventos, entradas em servidores, bloqueios, pedidos de amizade, pins, reações e alternância de interesse em eventos. Atualizados SQLs canônicos, `CUTOVER_DRAFT.sql` e teste estático. Teste passou em harness em memória; runtime PostgreSQL concorrente pendente.
- [x] 2026-11-27 — Anexos protegidos por conversa: bucket `attachments` privado; signed URLs autenticadas de 60s no frontend; policy `attachments_select_message_member` baseada em `private.can_read_attachment`, exigindo membro atual de servidor ou participante ativo de DM (com bloqueios respeitados). Upload/exclusão seguem restritos à pasta do usuário. Mensagens também validam que o caminho do anexo pertence ao autor em INSERT e UPDATE. Teste estático passou em harness em memória com 16 arquivos; integração/runtime pendentes.
- [x] 2026-11-27 — Endurecida a concorrência de `voice_join`: locks transacionais por usuário e sala evitam que entradas simultâneas ultrapassem 10 participantes ou mantenham o mesmo usuário em duas salas. Atualizados SQL canônico, draft e teste estático.
- [x] 2026-11-27 — Corrigida exposição de perfis por amizade pendente: `private.shares_server_with()` agora só reconhece amizades com `status = 'accepted'`, tanto no helper canônico quanto no `CUTOVER_DRAFT.sql`. O helper alimenta `profiles_select_visible` e `profiles_full`; a correção impede que uma solicitação pendente seja tratada como amizade para liberar perfil. Adicionada verificação ao teste estático de contrato.
- [x] 2026-11-27 — Corrigida a consulta de ACLs do snapshot: removida a referência à visão inexistente `information_schema.sequence_privileges`; agora usa `pg_class`/`aclexplode` para capturar grants de tabelas, colunas e sequences, inclusive PUBLIC e privilégios PG17. Incluída também a ACL dos schemas `private`/`public`.
- [x] 2026-11-27 — Leitura real do projeto paralelo restabelecida via `Primary`; projeto confirmado ACTIVE_HEALTHY. Os 18 checks do preflight retornaram true: cinco tabelas prototype vazias, zero usuários Auth, nomes livres, pgcrypto disponível, Realtime somente em `public.messages`, sem buckets/policies Storage conflitantes e sem colisões de funções/índices.
- [x] 2026-11-27 — Capturadas definições exatas do trigger `auth.users` e do handler `private.handle_new_user()`. ACLs atuais identificadas: grants amplos de tabela para anon/authenticated nas cinco tabelas prototype; UPDATE por coluna para authenticated em 13 colunas; nenhuma sequence em `public`; nenhuma ACL de sequence para restaurar.
- [x] 2026-11-27 — Corrigido voice_join para o limite aprovado de 10 participantes (a referência canônica ainda estava em 6).
- [x] 2026-11-27 — Corrigida ACL de funções: schema private com USAGE para authenticated/service_role e as seis RPCs internas de conta/autenticação com EXECUTE somente para service_role.
- [x] 2026-11-27 — Criado CUTOVER_PREFLIGHT.sql (somente leitura), com verificações de tabelas/dados, colisões, trigger Auth, pgcrypto, Realtime, Storage, índices, funções e papéis.
- [x] 2026-11-27 — Montado e aplicado `CUTOVER_DRAFT.sql` em transação pela migration `shiqi_canonical_schema_cutover`; cinco tabelas prototype preservadas como `legacy_*`, índices antigos renomeados, trigger Auth prototype removido e schema canônico completo instalado. Relatório em `docs/CUTOVER_EXECUTION_REPORT.md`.
- [x] 2026-11-27 — Criados CUTOVER_SNAPSHOT.sql e CUTOVER_ROLLBACK_PLAN.md. O rollback continua bloqueado até teste transacional em PostgreSQL isolado e revisão final das dependências.
- [x] 2026-11-27 — Corrigidos dois pontos na referência canônica: voice_join agora respeita o limite aprovado de 10 participantes; ACL concede USAGE do schema private aos papéis que precisam executar policies/helpers e EXECUTE service_role às seis RPCs internas de autenticação/conta.
- [x] 2026-11-27 — Revisão estática cruzada dos SQLs canônicos, ACLs, funções, triggers, Storage, Realtime e dependências: 18 tabelas, 17 policies, 45 RPCs públicas, 13 funções privadas e 46 referências de colunas verificadas.
- [x] 2026-11-27 — Removida a funcionalidade musical da cópia paralela: exportação não consulta mais music_favorites/playlists; campo de última música removido do editor de perfil; integrações Spotify/Amazon Music e textos promocionais de atividade musical removidos. Arquivos originais em site/ e branch main preservados.
- [x] Branch isolada `shiqi-parallel-dev` e pasta `shiqi-parallel/`.
- [x] Projeto Vercel paralelo `shiqi-parallel`, Root Directory `shiqi-parallel/apps/web`.
- [x] Projeto Supabase paralelo `ujdosskjycrdkcgsswfa`, região São Paulo.
- [x] Copiados para `apps/web/` os arquivos originais do site: `index.html`, `app.js`, CSS, módulos JS, páginas legais, favicon e demais recursos.
- [x] `config.js` aponta para o Supabase paralelo, com chave publicável exclusiva.
- [x] CSP atualizada para permitir conexão ao Supabase paralelo, não ao projeto original.
- [x] README e arquitetura corrigidos para registrar preservação visual/funcional como requisito obrigatório.

## Em andamento
- [x] 2026-11-26 — Etapa 1 concluída por inspeção estática: matriz funcional, pontos de entrada, famílias de ações, contratos REST/RPC/Storage/Realtime/local e lista de regressão registrados em docs/FEATURE_PARITY_MATRIX.md. Não representa teste funcional real.
- [x] 2026-11-26 — Inventário de dependências do schema documentado em `docs/SCHEMA_DEPENDENCY_INVENTORY.md`.
- [x] 2026-11-26 — Contratos iniciais de autenticação documentados em `docs/AUTH_CONTRACT_INVENTORY.md`.
- [x] 2026-11-26 — Música excluída do escopo: migrations 0011 e 0012 removidas somente da pasta paralela; originals em `main` preservados.
- [x] Matriz de paridade funcional concluída em `docs/FEATURE_PARITY_MATRIX.md` em 2026-11-26, incluindo rotas, ações, persistência, contratos e critérios de regressão. Execução dos testes fica para a etapa de regressão.
- [x] **Etapa 2 — reconciliação/migração do banco:** cutover canônico aplicado no Supabase paralelo em 2026-11-27; tabelas prototype preservadas como `legacy_*`. Pós-check estrutural concluído; testes de integração/runtime seguem pendentes.
- [x] 2026-11-27 — Edge Function Auth completa restaurada em `shiqi-parallel/supabase/functions/auth/index.ts` a partir da fonte versionada na raiz; origens antigas de produção removidas, URL padrão ajustada para o projeto paralelo e chave anon exigida por variável de ambiente. Sem deploy.
- [ ] Validar contratos da Edge Function Auth restaurada, dependências, JWT e variáveis de ambiente antes de conectar a UI. Revisão estática MFA concluída em 2026-11-27; testes de runtime continuam pendentes.
- [x] 2026-11-27 — Testes JWT assinados/negativos concluídos: issuer, audience, expiração, `nbf`, UUID, role e rejeição de HS256; CI completo aprovado no run `45998473927`.
- [x] 2026-11-27 — Confirmado o JWKS real do Supabase paralelo via GitHub Actions: chave EC P-256 / ES256; algoritmo compatível com o verificador. Teste unitário ES256 com fixture de teste validou parsing JWK, seleção por kid e assinatura. CI verde no run `45999868193`.
- [x] 2026-11-27 — Compatibilidade de anexos Rust alinhada ao frontend e ao bucket `attachments`: adicionados GIF87a/GIF89a e MIME `image/gif`, mantendo limite de 3 MiB. Testes e Clippy passaram no run `45998130147` (commit `b03021f`). Frontend não foi alterado.
- [ ] Testar em runtime os contratos de Auth/JWT, RLS, RPCs, Storage, Realtime e concorrência antes de conectar a UI; qualquer migration incremental futura exige revisão própria.
- [ ] Regressão de todos os fluxos que permanecem no produto.
- [ ] Preview Vercel depois que a janela de limite terminar; não contornar limite.

### 2026-11-27 — Auditoria estática final do pacote de banco
- Executado novamente `tests/auth-contract-static.js` em harness JavaScript em memória com os arquivos atuais da branch; resultado OK. Parse JavaScript de `apps/web/app.js` e do teste também passou.
- Conferidas as assinaturas SQL: 59 funções definidas, 59 REVOKEs correspondentes, 52 GRANTs apontando para funções existentes; nenhuma assinatura ausente/excedente.
- Das 59 funções, 58 são SECURITY DEFINER; todas usam `SET search_path TO ''`.
- Draft transacional BEGIN/COMMIT; revisão estática não encontrou `DROP ... CASCADE` nem `TRUNCATE` de nível superior.
- Supabase Advisors: zero alertas de segurança e saúde; cinco INFO de índices não utilizados em tabelas prototype vazias.
- Limite da auditoria pré-cutover: não houve validação runtime de Auth/JWT, Storage, Realtime ou concorrência real antes da aplicação. A migration foi posteriormente aplicada; os testes de integração permanecem pendentes.
- Removido um GRANT redundante de USAGE do schema `private` no ACL canônico e no draft; reexecutado o harness estático após a correção, com resultado OK. Ambos mantêm uma única concessão de USAGE, 59 REVOKEs e 52 GRANTs de função válidos.
- Cruzamento adicional: 30 RPCs distintas usadas pelo frontend têm definição canônica; 13 tabelas REST referenciadas existem; draft e referências coincidem em 18/18 RLS, 17 policies, sete policies Storage e duas policies Realtime.
- Próximo: continuar revisão final dos contratos de banco e preparar a versão final revisável da migration/rollback, mantendo execução remota bloqueada.

## Alinhamento de trabalho conjunto (2026-11-26)
- O usuário informou que Claude está preparado para acompanhar esta branch paralela e receber continuamente as atualizações. Trabalhar de forma coordenada: manter os arquivos de acompanhamento atualizados e registrar decisões para que qualquer IA continue do ponto correto.
- Antes de cada sessão/tarefa, ler integralmente `task.md` e `agents.md` da raiz; reler os arquivos de código relevantes antes de editá-los.
- Login por QR: decisão do usuário — deixar completamente de lado nesta grande atualização. Não investigar, reconstruir, implementar nem testar QR nesta etapa. Não remover nem alterar a interface original por causa disso; só retomar se o usuário pedir.
- As regras de isolamento desta branch e a preservação do app original prevalecem sobre qualquer instrução genérica de publicação em `main`: alterações desta migração ficam em `shiqi-parallel-dev`, sem tocar produção.

## Restrições
- Não alterar `main`, `site/`, `desktop/`, domínio principal ou produção.
- Preservar visual, navegação e funções restantes.
- Não repetir o teste de voz com 10 participantes, já realizado pelo usuário.
- Não executar rollback destrutivo no banco paralelo até que o plano seja testado e revisado. Não alterar o projeto original/produção.
- Não publicar Edge Function, criar usuário de teste ou enviar e-mail sem preparação e autorização específicas.
- Não acessar o Supabase original sem acesso explicitamente concedido.

## Próximas ações técnicas
1. Inspecionar os componentes/scripts que ainda referenciam música e removê-los apenas da cópia paralela, preservando o restante do layout.
2. Continuar inventário de schema e contratos para servidores, canais, eventos, amizades, DMs, bloqueios, mensagens, anexos, voz e configurações.
3. Recuperar a migration base ausente de servidores e eventos; pedir ao usuário dump SQL somente de estrutura (sem dados) se não houver fonte Git autorizada.
4. Corrigir e testar autenticação antes de conectar a UI.
5. Expandir testes de JWT e middleware Rust; validar algoritmo e chaves antes da integração.
### 2026-11-26 — Recuperação de schema ausente via catálogo PostgreSQL
- Consultado o banco original somente com SELECT para recuperar as definições ausentes de `servers`, `server_members`, `channels`, `create_server`, `is_server_member`, `server_events`, `event_interest`, `create_event`, `delete_event` e `toggle_event_interest`.
- Recuperados também constraints, policies e colunas dessas tabelas. Regras de servidor, canais e eventos agora estão documentadas.
- Atualizados os docs de reconciliação e dependências. Não foi necessário pedir dump SQL ao usuário nesta fase.
- Banco original e paralelo continuam sem alterações.

### 2026-11-26 — Recuperação de migrations versionadas para etapa 2
- Inspecionados os diretórios de migrations na raiz e na cópia paralela da branch. Os SQLs originais 0001–0024 estão na raiz; a cópia paralela omite 0011/0012 (música) e contém a exceção de voz 0025.
- Lidos integralmente 0001, 0002, 0003, 0005, 0021 e 0024. 0002 contém a estrutura de mensagens e helpers, mas apenas resume a migration-base `servidores_e_canais`; 0021 é resumo, não SQL executável de eventos.
- Confirmada contagem de 18 tabelas-alvo sem música e sem QR. QR não será reconstruído.
- Atualizados `docs/DATABASE_RECONCILIATION_PLAN.md` e `docs/SCHEMA_DEPENDENCY_INVENTORY.md` com os achados e lacunas.
- Nenhum banco remoto foi alterado; nenhum SQL/DDL executado.

### 2026-11-26 — Etapa 2: auditoria do destino e plano inicial
- Consultados somente metadados do Supabase paralelo: tabelas/colunas/FKs, histórico de migrations, policies, funções, triggers, grants, buckets e publicação Realtime.
- Confirmadas incompatibilidades em profiles/channels/messages e que communities/community_members são modelo próprio. Cinco tabelas estão vazias; cinco migrations já constam no histórico remoto.
- Detectados: nenhum bucket no destino; Realtime apenas para messages; nenhuma RPC pública do app original; policies de communities; concessões diretas amplas a anon que precisam ser revistas/revogadas no hardening.
- Criado `docs/DATABASE_RECONCILIATION_PLAN.md` com inventário, estratégia sem perda, fases, decisões pendentes e bloqueio explícito de DDL até revisão.
- Nenhum SQL/DDL, migration, grant, bucket, policy, trigger, função, Realtime, dado ou Edge Function foi alterado.
### 2026-11-26 — Fechamento da etapa 1 e início da etapa 2
- Etapa 1 encerrada por inspeção estática: telas, rotas, grupos de ações, persistência local, REST/RPC, Storage, Realtime, APIs do navegador e placeholders foram registrados na matriz.
- Confirmado adapter de perfil: saveProfile faz PATCH em profiles; avatar é JPEG 256×256 no bucket avatars, com remoção do objeto anterior; anexos usam attachments e messages.attachment_path/attachment_alt.
- A lista de regressão foi consolidada. O smoke test da raiz aponta para ../site (app original), inclui fluxos legados e não serve como teste da cópia paralela; será criada/ajustada cobertura isolada na etapa de regressão.
- Limitação explícita: etapa 1 foi inspeção estática, sem teste real no navegador/banco paralelo. O app não está declarado funcional na nova infraestrutura.
- Iniciada a etapa 2 apenas como planejamento e recuperação de schema; nenhum SQL/DDL foi executado nem aplicado remotamente.

### 2026-11-26 — Continuação da etapa 1 (inspeção do app principal)
- Cruzadas as rotinas de loadWorld, mensagens/histórico, Realtime/polling, reações, tópicos, busca/menções, servidores/canais/convites, amizades/DMs/bloqueios, eventos e voz com as tabelas/RPCs correspondentes.- Confirmado que favoritos de servidores e várias preferências ficam em localStorage; modais, navegação e controles visuais são estado local. Ações de negócio continuam delegadas a REST/RPC/RLS.- Confirmado que a integração depende do schema original, inclusive messages bigint/thread_of, DMs e tabelas sociais ausentes no banco paralelo atual.
- QR permaneceu fora da inspeção e música fora do escopo. Nenhuma interface, funcionalidade, banco remoto ou produção foi alterada.

### 2026-11-26 — Continuação da etapa 1 (inspeção de módulos)
- Lidos os handlers de settings.js, settings-pages.js, settings-pages2.js, perfil.js, loja.js, home.js, baixar.js e mobile.js na cópia paralela.
- Documentado que preferências usam localStorage e sincronização RPC get_my_settings/save_my_settings; nome de usuário, senha, troca de e-mail e MFA têm rotas/RPCs próprios.
- Documentado que perfil salva dados/avatar pelo adapter SQ_API; avatares recentes, widgets e lista de desejos são locais; catálogo, missões, compras, Plus e pagamentos são placeholders/demonstrações sem persistência comercial.
- Documentados os comportamentos do download desktop e da dica mobile. Nenhum código de produto, interface, banco remoto ou produção foi alterado.

### 2026-11-26 — Início da execução da sequência aprovada
- **Escopo confirmado pelo usuário:** não criar novas funcionalidades; executar as etapas na ordem aprovada; preservar design e recursos existentes, com música excluída e QR fora do escopo.
- **Etapa 1 iniciada:** leitura integral de `task.md` e `agents.md` da raiz e do acompanhamento paralelo; inspeção estática dos scripts principais da cópia paralela.
- **Entregue nesta sessão:** primeira versão de `docs/FEATURE_PARITY_MATRIX.md` com áreas funcionais, contratos observados, dependências, bloqueios e lacunas de teste. Nenhum arquivo de interface, banco remoto, produção ou `main` foi alterado.
- **Achados iniciais:** o app paralelo referencia as tabelas e RPCs do produto original, mas o Supabase paralelo continua com cinco tabelas incompatíveis; autenticação versionada continua stub; `tests/smoke.js` na raiz aponta para `../site` (site original), portanto não valida a cópia paralela.
- **Próximo passo:** completar o cruzamento da matriz com todos os handlers e estados, separar persistência real de preferências locais/itens “em breve”, e elaborar a lista de regressão antes de marcar a etapa 1 concluída.

### 2026-11-26 — Continuação da reconciliação e dependências do protótipo
- Relidos os arquivos de acompanhamento e as regras permanentes antes de continuar.
- Revalidadas por SELECT as cinco tabelas atuais do destino: todas continuam com zero linhas.
- Recuperados os triggers e policies do protótipo: communities_add_owner, profiles_set_updated_at, o handler de auth.users e policies baseadas em is_community_admin/is_community_member. O handler atual cria perfis com username possivelmente nulo e precisa ser adaptado antes do schema canônico.
- Definida como estratégia preferida para revisão a preservação das cinco tabelas por renomeação controlada, sem conversão destrutiva de UUID para bigint e sem reutilizar as policies do protótipo. Ainda não há migration DDL nem autorização para executar alterações remotas.
- Encontrada diferença na função original voice_join: banco original usa 6; a branch paralela tem a exceção aprovada de 10 participantes. A migração manterá 10.
- A extração de todas as definições de função original em uma única consulta foi truncada pelo limite de saída; será refeita em lotes menores antes de produzir SQL consolidado.
- Nenhuma alteração remota em Supabase, produção, UI, domínio, main ou Vercel.

### 2026-11-26 — Continuação da extração automática de funções
- Relidos integralmente os arquivos de acompanhamento e o manual de trabalho antes da retomada.
- Refeita em lotes pequenos a extração por `pg_get_functiondef` no banco original, somente SELECT: 13 funções privadas e 45 assinaturas públicas (incluindo as duas sobrecargas de `send_friend_request`), sem truncamento.
- Recuperados corpos de servidores/canais/convites, exploração/destaques/fixados, amizades/DMs/bloqueios, moderação, eventos, perfil/configurações, reações, voz e rotinas internas de autenticação.
- Confirmada novamente a diferença: `voice_join` original = 6; destino paralelo deve manter 10 conforme autorização anterior.
- Registrados limites e pontos de segurança em `docs/REMOTE_SCHEMA_AUDIT.md`.
- QR não foi investigado; música continua excluída.
- Nenhum DDL, migration, grant, policy, bucket, trigger, Realtime, usuário, dado ou Edge Function foi alterado.
- Próximo passo: completar a auditoria estrutural exata de policies/constraints/grants e fechar a estratégia reversível para preservar o protótipo antes de gerar migrations do destino.

### 2026-11-26 — Policies, constraints e grants do original
- Recuperadas por SELECT as policies RLS das 18 tabelas-alvo, constraints funcionais/PK/FK, definições de colunas (tipo, nulabilidade, default e identidade) e grants efetivos de tabela.
- Confirmado que o original não concede acesso direto de tabela a `anon`; leitura direta do cliente é concedida a `authenticated` nas tabelas apropriadas, com RLS, e mutações sensíveis são mediadas por RPCs.
- Confirmado que `messages.id` é BIGINT identity ALWAYS; channels e DMs preservam a constraint de formato; settings, reações, mensagens e eventos têm limites exatos registrados.
- Atualizados `docs/REMOTE_SCHEMA_AUDIT.md` e `docs/DATABASE_RECONCILIATION_PLAN.md`.
- Nenhum DDL, migration ou alteração remota foi executado.
- Próximo passo: fechar índices/ACLs de função e confirmar o plano reversível de preservação do protótipo; só depois preparar migrations para revisão.

### 2026-11-26 — Índices e ACLs de funções
- Extraídos os índices reais das 18 tabelas-alvo e as ACLs explícitas por assinatura de função.
- Diferenciados grants explícitos de permissões herdadas via PUBLIC; identificados helpers privados e rotinas internas que exigem hardening no destino.
- Registrada a diretriz de não reproduzir grants históricos amplos de helpers/rotinas internas.
- Próximo passo: fechar o desenho reversível para isolar as cinco tabelas incompatíveis do protótipo e iniciar a montagem local do schema canônico, ainda sem executar DDL remoto.

### 2026-11-26 — Desenho reversível de preservação do protótipo
- Documentada proposta de isolamento das cinco tabelas incompatíveis por renomeação controlada para `legacy_*`, preservando OIDs, constraints, FKs, índices, policies, triggers e dados.
- Mapeadas dependências obrigatórias da mesma janela: trigger `auth.users`, grants legados, publicação Realtime e validação PostgREST.
- Documentado rollback separado, sem `DROP CASCADE` e sem remoção automática de dados.
- A proposta ainda exige conferência final dos objetos/colisões e revisão do SQL. Nenhuma renomeação ou DDL foi executada.
- Próximo passo: revisar o trigger de criação de perfil e a dependência da publicação Realtime; depois montar migrations locais para revisão.

### 2026-11-26 — Conferência final do trigger Auth no destino
- Recuperada integralmente a definição de `private.handle_new_user()` do Supabase paralelo.
- Confirmado conflito concreto: fallback atual insere username NULL, mas a tabela canônica exige username válido e NOT NULL; regex atual também difere.
- A função do trigger precisa ser adaptada na mesma migration que cria a nova `public.profiles`; os helpers de communities ficam associados ao legado.
- Nenhuma função, trigger, usuário ou dado foi alterado remotamente.

### 2026-11-26 — Storage, Realtime e trigger Auth
- Revalidados buckets/policies Storage e tabelas na publicação Realtime do original.
- Confirmado que o original não apresenta trigger não interno em `auth.users`, ao contrário do protótipo paralelo, que possui `on_auth_user_created_shiqi`.
- Revalidado destino: ativo/consultável, cinco tabelas públicas, zero linhas e zero buckets; histórico remoto segue com cinco migrations prototype.
- Corrigida a estratégia: inspecionar signup da Edge Function original antes de decidir o destino do trigger; não copiar nem remover o trigger às cegas.
- Nenhuma alteração remota.

### 2026-11-26 — Signup original e trigger prototype
- Inspecionada a Edge Function `auth` ativa v9 diretamente no Supabase.
- Confirmado que signup cria usuário via Admin API e insere o perfil explicitamente; o original não usa trigger Auth.
- Identificado conflito: trigger prototype no destino cria perfil antes do INSERT explícito da Edge Function, gerando duplicate key.
- Estratégia corrigida: remover o trigger prototype e função associada na migration de corte, sem criar trigger novo; manter criação explícita pela Edge Function.
- Achado adicional: `supabase/functions/auth/index.ts` versionado na branch está incompleto (2.259 bytes), enquanto v9 ativa é completa. Não publicar/sobrescrever; recuperar e reconciliar na etapa do backend.
- Nenhuma alteração remota.

### 2026-11-26 — DDL das tabelas e índices
- Gerado DDL de referência das 18 tabelas canônicas a partir de `pg_attribute`, `pg_attrdef` e `pg_constraint`; inclui identity, defaults, nullability, checks, PK/FK e ON DELETE.
- Gerados os índices não-PK diretamente de `pg_indexes`.
- Criados `docs/CANONICAL_TABLES.sql` e `docs/CANONICAL_INDEXES.sql` na branch paralela.
- Confirmados pontos sensíveis: `rate_hits` sem PK; `messages.id` bigint identity ALWAYS; dependências de ordem para canais/mensagens/reactions/eventos.
- Estes arquivos são referências, ainda não migrations prontas nem aplicadas.
- Próximo passo: gerar definições completas de RLS/funções/triggers e revisar o frontend/backend contra o contrato canônico; só depois montar a migration atômica e seu rollback.

### 2026-11-26 — Policies RLS exatas
- Extraídas as expressões completas de `pg_policies` em três lotes.
- Criado `docs/CANONICAL_RLS_POLICIES.sql` com as 17 policies existentes e RLS nas 18 tabelas.
- Confirmado que tabelas internas `email_codes`, `rate_hits`, `server_invites`, `server_bans`, `mfa_recovery` não possuem policies públicas; não adicionar policies genéricas.
- Arquivo depende de helpers privados/RPCs criadas previamente e é referência, não migration pronta.
- Próximo passo: revisar as definições dos helpers e das funções públicas para produzir SQL executável, ACLs e testes de contrato.

### 2026-11-26 — Helpers e triggers
- Recuperadas integralmente as 13 funções privadas do original e salvas em `docs/CANONICAL_PRIVATE_FUNCTIONS.sql`.
- Recuperada `public.is_server_member(uuid)` e os cinco triggers reais; salvos em `docs/CANONICAL_TRIGGERS.sql`.
- Definida ordem de montagem: tabelas → funções/helpers → triggers → RLS → grants.
- Arquivos são referências; ainda faltam RPCs públicas/ACLs para fechar migration completa.
- Nenhum DDL remoto.

### 2026-11-26 — RPCs de servidores
- Extraídas as definições completas de `create_server`, `create_channel`, `create_invite`, `join_server` e `join_public_server`.
- Criado `docs/CANONICAL_SERVER_RPCS.sql` como referência.- Confirmados limites de servidores/canais, defaults de convite, lock de convite, bloqueio por ban e limites de membership.
- Próximo grupo: RPCs de amizade/DM e bloqueios; depois demais funções públicas e ACLs.
- Nenhuma alteração remota.


### 2026-11-26 — Continuação da recuperação das RPCs canônicas
- Relidos `task.md` e `agents.md` da raiz, além do acompanhamento paralelo e do plano de reconciliação.- Consultado o catálogo do projeto original somente com SELECT e extraídas as definições completas de 40 funções públicas não relacionadas a música/QR, em lotes menores para evitar truncamento.
- Criados na branch `shiqi-parallel-dev`:  - `docs/CANONICAL_SOCIAL_PROFILE_RPCS.sql` — amizades, DMs, bloqueios, perfil e configurações (15 definições, incluindo sobrecarga).
  - `docs/CANONICAL_MODERATION_EVENTS_VOICE_RPCS.sql` — moderação, reações, eventos, voz, exploração e destaques (17 definições).
  - `docs/CANONICAL_AUTH_ACCOUNT_RPCS.sql` — rotinas internas de autenticação e ciclo de vida da conta (8 definições).
- As definições foram extraídas com `pg_get_functiondef` do banco original; são referências para reconciliação, não migrations prontas.
- QR e música permaneceram excluídos. Nenhum DDL, migration, grant, policy, bucket, trigger, Realtime, usuário ou dado foi alterado em qualquer banco.
- Próximo passo: validar que a lista de funções extraídas cobre exatamente o inventário público não musical, revisar dependências e ACLs por assinatura, e auditar Storage policies/grants/Realtime antes de consolidar a migration reversível.


### 2026-11-26 — Storage e segurança das funções
- Reextraídas por SELECT as sete policies reais de `storage.objects` e os metadados dos buckets originais.
- Criado `docs/CANONICAL_STORAGE_POLICIES.sql` com as policies de leitura, envio, atualização e remoção limitadas à pasta do próprio usuário.
- Confirmados buckets públicos: `attachments` (3 MiB; JPEG/PNG/WebP/GIF) e `avatars` (1 MiB; JPEG/PNG/WebP).
- Extraído o inventário de ACLs e propriedades de segurança das funções `public` e `private`: SECURITY DEFINER, search_path e permissões explícitas. As rotinas internas de autenticação ficam restritas a `service_role`; funções de cliente usam `authenticated` conforme o contrato original.
- Ainda falta transformar a ACL em referência revisável por assinatura e validar o comportamento efetivo de privilégios herdados de PUBLIC. Nenhuma alteração remota foi feita.
- Próximo passo: concluir a matriz de ACLs e fazer preflight atualizado no destino (colisões `legacy_*`, contagens, migrations, grants, policies e Realtime), sem executar DDL.


### 2026-11-26 — ACLs de funções e preflight do destino
- Consultado `has_function_privilege` no original para verificar permissões efetivas por função, além da ACL gravada. Isso revelou que algumas funções privadas com ACL NULL herdam EXECUTE de PUBLIC no original; a cópia paralela não repetirá essa exposição.
- Criado `docs/CANONICAL_FUNCTION_ACL.sql` com a matriz de permissões planejada: RPCs de cliente para `authenticated`, rotinas internas de autenticação somente `service_role`, helpers chamados diretamente por RLS com EXECUTE para `authenticated`, e funções exclusivas de trigger sem grants de API. É referência de hardening e precisa de teste de chamadas sob os papéis reais.
- Preflight somente leitura no destino `ujdosskjycrdkcgsswfa`: as cinco tabelas prototype continuam presentes; cinco nomes `legacy_*` estão livres; nenhuma colisão de nomes detectada; bucket nenhum; Realtime ainda contém apenas `public.messages`; trigger `on_auth_user_created_shiqi` permanece em `auth.users`; cinco migrations prototype continuam registradas.
- As cinco tabelas continuam sem dados na última auditoria; ainda será exigida nova contagem imediatamente antes de qualquer corte.
- Não foi executado DDL nem alterado qualquer banco. A migration ainda não está pronta para aplicação: faltam validar cada arquivo SQL de referência contra o catálogo, resolver todas as dependências de funções privadas/trigger e fechar o rollback/testes de permissões.

### 2026-11-26 — Continuação: inventário completo de funções e grants

- Relidos os três arquivos de acompanhamento antes da retomada. Mantidas as regras de isolamento da branch e preservação integral da interface/funcionalidades restantes.
- Consultado novamente o catálogo do Supabase original por SELECT: confirmadas as 13 funções privadas e 45 assinaturas públicas fora de música (inclui as duas sobrecargas de send_friend_request). Foram conferidos schema, argumentos, SECURITY DEFINER, search_path e ACL explícita por assinatura.
- Conferida a matriz de ACLs: RPCs de produto têm grants explícitos para authenticated/service_role; rotinas de autenticação/gestão sensível ficam apenas com service_role. Helpers privados chamados diretamente por policies precisam de EXECUTE para authenticated; helpers internos e triggers não devem ser expostos.
- Conferidos os grants de tabela no original: authenticated recebe SELECT somente nas tabelas de leitura direta protegidas por RLS e DELETE em messages; tabelas internas não recebem acesso de cliente. service_role/postgres mantêm privilégios administrativos. A migration deve reproduzir esse modelo mínimo, não os grants amplos do protótipo.
- Reconfirmados buckets Storage e limites: attachments público, 3 MiB, JPEG/PNG/WebP/GIF; avatars público, 1 MiB, JPEG/PNG/WebP. Realtime canônico continua sendo friendships, messages e voice_members.
- Revisão permanece documental: nenhum DDL, migration, grant, policy, bucket, trigger, publicação Realtime, dado ou Edge Function foi alterado remotamente.
- Próximo passo: completar a revisão de grants de sequência/colunas e das dependências de policies/Realtime; então consolidar a migration e o rollback em arquivos locais da branch para revisão, sem aplicar ao Supabase até autorização explícita.

### 2026-11-26 — Auditoria ampliada do schema e permissões

- Inventário integral confirmado: 45 RPCs públicas e 13 funções privadas fora de música/QR. As definições estão distribuídas nos cinco arquivos CANONICAL_*_RPCS.sql e CANONICAL_PRIVATE_FUNCTIONS.sql. Conferida a cobertura de assinaturas do arquivo CANONICAL_FUNCTION_ACL.sql.
- Recuperada matriz de grants de tabelas e colunas com information_schema. Criado docs/CANONICAL_TABLE_ACL.sql: leitura sob RLS para as tabelas autorizadas, permissões de mensagem, campos específicos de perfil, sequence identity e revogação explícita de grants por coluna. Ainda é referência e precisa passar por validação isolada e testes antes de integrar à migration.
- Policies RLS reconsultadas no original: 17 policies do produto (música excluída), todas para authenticated. Tabelas internas sem policy pública. Confirmado messages.author_id DEFAULT auth.uid().
- Storage: attachments público, limite 3 MiB e JPEG/PNG/WebP/GIF; avatars público, 1 MiB e JPEG/PNG/WebP. Realtime original: friendships, messages, voice_members.
- Novo preflight somente leitura do destino: profiles, communities, community_members, channels e messages permanecem com zero linhas; cinco migrations prototype continuam registradas. Sem DDL remota.
- Consulta direta de ACL por aclexplode em coluna falhou por formato de array; substituída com sucesso por information_schema.column_privileges. Nenhum dado foi modificado.
- Estado real: a documentação de schema/ACL está substancialmente recuperada, mas a migration atômica e rollback executáveis ainda precisam de validação isolada. A Edge Function auth ativa v9 ainda não foi recuperada integralmente para o Git; não conectar frontend nem publicar backend até resolver isso.
- Commits desta rodada: 4cb88f6 adiciona matriz de grants; c94a2e0 corrige revogação de grants por coluna; 5d64b12 consolida o plano. Tudo exclusivamente em shiqi-parallel-dev.

### 2026-11-26 — Backend Auth v10 recuperado

- Recuperada do Supabase original a Edge Function auth ativa, versão 10 (ACTIVE, verify_jwt=false), incluindo index.ts completo (30.767 bytes) e mail.ts (7.951 bytes).
- Atualizados os dois arquivos em supabase/functions/auth/ exclusivamente na branch shiqi-parallel-dev. A cópia truncada de 2.259 bytes foi substituída pela fonte ativa completa. Não houve deploy.
- Rotas presentes: signup, verify, resend, login, login/totp, forgot, reset, email/change/request, email/change/confirm, account/deactivate, account/delete, mfa/recovery, mfa/disable e GET /health. QR não consta nesta versão.
- RPCs chamadas: rate_check, get_auth_user_by_email, verify_email_code, get_login_email_by_username, revoke_user_sessions e purge_user_data. Variáveis lidas: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, SITE_URL, EXTRA_ORIGINS, RESEND_API_KEY, RESEND_FROM, BRAND_NAME.
- Nenhum segredo de service role foi copiado; segredos permanecem no Supabase. A chave publishable fallback é pública. Original e destino permanecem sem alteração remota.
- Próximo passo: validar dependências de Auth, compatibilidade das RPCs/tabelas, build/checagem estática e testes de contrato; não publicar nem conectar frontend antes do aceite de regressão.

### 2026-11-26 — Revisão de dependências SQL e ACL explícita

- Revisão estática detectou que private.can_post (LANGUAGE SQL) referencia private.dm_allowed; o bloco dm_allowed foi movido antes de can_post em CANONICAL_PRIVATE_FUNCTIONS.sql.
- CANONICAL_FUNCTION_ACL.sql agora revoga EXECUTE explicitamente nas 58 assinaturas (45 public + 13 private), revoga USAGE do schema private e reaplica somente as permissões allow-list. Antes havia apenas comentário para revogação; corrigido.
- Não foi possível rodar parser PostgreSQL/TypeScript nesta sessão: psql, Deno, sqlfluff e pg_format não estão instalados. Os arquivos não devem ser tratados como compilados/testados; validação em branch descartável e runtime Deno permanece obrigatória.
- Commits: ef1fff0 (ordem de helpers), 76a9546 (revogação de ACL), f57bdaef (registro no plano).

### 2026-11-26 — Checklist de validação pós-migration

- Criado docs/POST_MIGRATION_VALIDATION.sql com consultas somente leitura para validar as 18 tabelas, RLS, 17 policies, 45 RPCs públicas, 13 funções privadas, Storage, Realtime, remoção do trigger Auth prototype e exclusão de música/QR.
- O checklist ainda não foi executado porque a migration não foi aplicada. A etapa requer primeiro validar o pacote em banco descartável/branch de desenvolvimento.
- Commit: c8d36ac (checklist); 720af91 (plano).

### 2026-11-27 — Revisão estática inicial do pacote canônico
- Cruzados os arquivos de tabelas, índices, RLS, funções privadas, triggers, RPCs, ACLs, Storage e validação pós-migration.
- Corrigida a contagem do checklist: são 18 tabelas canônicas e 17 policies RLS, não 18 policies. A lista de policies do arquivo `CANONICAL_RLS_POLICIES.sql` contém 17 entradas e cobre as regras documentadas.
- Removida a definição duplicada de `public.unban_member` do arquivo de RPCs de autenticação; ela permanece no grupo de moderação, evitando criar a mesma RPC em dois blocos de referência.
- Nenhum SQL foi executado no Supabase. A migration e o rollback ainda não foram montados nem validados em PostgreSQL; revisão estática continua.
- [x] 2026-11-27 — Criadas referências separadas para criação/verificação segura dos buckets Storage (docs/CANONICAL_STORAGE_BUCKETS.sql) e associação da publicação Realtime (docs/CANONICAL_REALTIME.sql). Os arquivos falham diante de configuração inesperada e ainda não foram executados.
- [ ] Consolidar os SQLs canônicos em migration revisável e rollback, após terminar a conferência de dependências e obter validação PostgreSQL isolada.

### 2026-11-27 — Remoção da funcionalidade musical na cópia paralela
- Removidas as consultas REST para music_favorites e playlists do fluxo de exportação de dados; removidos os campos musicais do JSON exportado.
- Removido o campo de última música do editor de perfil e os handlers associados; removidas as opções Spotify/Amazon Music do catálogo de conexões.
- Ajustadas as referências promocionais/status que apresentavam reprodução musical como recurso da SHIQI. A alteração ficou restrita a shiqi-parallel/apps/web; site/, desktop/ e main não foram alterados.
- Verificação estática confirmou ausência das chamadas/telas musicais nos arquivos editados. Não houve execução de smoke test nem deploy, pelas restrições documentadas acima.

### 2026-11-27 — Cruzamento estático das referências canônicas
- Conferidos 18 objetos de tabela, RLS em todos, 17 policies, 45 RPCs públicas e 13 funções privadas; corrigida a expectativa incorreta de 18 policies no checklist.
- A cobertura nominal de funções na ACL corresponde às definições; as 46 referências de colunas na ACL existem nas tabelas canônicas; as policies e chamadas a helpers privados apontam para objetos documentados.
- A definição duplicada de unban_member foi removida do arquivo Auth. Referências SQL de Storage e Realtime foram adicionadas e documentadas.
- Limitação: nenhuma validação PostgreSQL em runtime nem teste de rollback. O conector Supabase negou leitura do projeto paralelo nesta sessão; nenhum DDL remoto foi executado.


### 2026-11-27 — Revisão complementar de cutover/rollback
- Releitura integral das instruções e do acompanhamento; branch confirmada em `shiqi-parallel-dev`.
- A conexão Supabase vinculada à SHIQI retornou `permission denied` em `get_project`, `list_tables` e `list_migrations`; isso não permite inferir status pausado/ativo. Nenhuma consulta SQL nem alteração remota foi executada nesta retomada.
- Revisão estática do draft confirmou 18 tabelas com RLS habilitada, 17 policies de produto + 7 policies Storage, 45 assinaturas públicas (44 nomes distintos) e 13 helpers privados; as funções definidas possuem entradas nominais de REVOKE na ACL.
- Encontradas lacunas documentais no rollback: o cutover revoga privilégios de sequences e as policies Storage não estavam explicitadas na ordem de reversão. Atualizados `CUTOVER_SNAPSHOT.sql` e `CUTOVER_ROLLBACK_PLAN.md` para capturar/restaurar esses itens, incluir grants de tabela a PUBLIC e remover as sete policies Storage no rollback.
- Removidas quatro linhas duplicadas de GRANT service_role no draft. Nenhuma migration foi executada; rollback ainda NÃO é executável porque falta snapshot real, validação em PostgreSQL isolado e confirmação do destino.
- Commits desta retomada: `dd82dec` (snapshot), `283d303` (rollback), `85cdfab` (draft).
- Próximo passo: restaurar leitura autorizada do Supabase paralelo, executar somente os SQLs de preflight/snapshot, conferir resultados e então finalizar o rollback executável/testar ambos em PostgreSQL isolado. Não executar o draft.


### 2026-11-27 — Retomada: preflight e snapshot do Supabase paralelo
- Confirmado HEAD inicial da branch `shiqi-parallel-dev` em `19c98a96b9d0441bef511c9fad9733a9dc8b2705`; relidos `agents.md` e `shiqi-parallel/task.md` antes de prosseguir.
- Identificada a conexão correta: `Primary` aponta para `shiqi-parallel` (`ujdosskjycrdkcgsswfa`, ACTIVE_HEALTHY); a conexão `shiqi` apontava para o projeto antigo `square`. Nenhuma mudança de permissão solicitada ao usuário.
- Executado o `CUTOVER_PREFLIGHT.sql` em leitura. Para tornar os resultados individualmente auditáveis, os checks foram repetidos em uma consulta consolidada; os 17 checks passaram. Cinco tabelas prototype existem e estão vazias; `auth.users` tem zero contas; trigger/handler esperados existem; pgcrypto está em `extensions`; Realtime contém somente `public.messages`; não há buckets nem policies Storage canônicas; os nomes de tabelas, índices e funções canônicas estão livres (índices existentes pertencem às tabelas prototype que serão renomeadas).
- Capturados metadados do snapshot: definição do trigger `AFTER INSERT ON auth.users ... EXECUTE FUNCTION private.handle_new_user()`, corpo integral do handler, policies, triggers, índices, constraints, publicação Realtime, histórico das cinco migrations e helpers privados.
- A primeira execução do snapshot falhou porque `information_schema.sequence_privileges` não existe no PostgreSQL do projeto. Nenhuma alteração foi feita. O arquivo foi corrigido no commit `7a693e3`, usando `pg_class` + `aclexplode` para ACLs de tabela, coluna e sequence, incluindo PUBLIC e privilégio PG17 MAINTAIN.
- O cruzamento das ACLs mostrou grants amplos de tabela a `anon` e `authenticated` nas cinco tabelas prototype; grants de UPDATE por coluna para authenticated em 13 colunas; nenhum grant a PUBLIC observado; nenhuma sequence no schema public. O catálogo mostra também o privilégio PG17 MAINTAIN, não exibido pelas views information_schema usadas antes.
- Atualizado `CUTOVER_ROLLBACK_PLAN.md` no commit `61dcd4a` com os achados e a correção. Nenhum DDL/DML remoto, migration, deploy ou alteração de produção foi executado.
- Próximo passo: executar o snapshot corrigido em consultas separadas e conferir todas as seções, revisar o rollback contra as ACLs reais e buscar um PostgreSQL isolado para validação de parser/runtime. O draft continua proibido de execução até validação e aprovação explícita.

### 2026-11-27 — Validação integral do snapshot e início da etapa final do banco
- Reexecutadas, em consultas independentes e somente leitura, todas as seções de `CUTOVER_SNAPSHOT.sql`; nenhuma consulta apresentou erro.- Estado confirmado: cinco tabelas prototype e `auth.users` com zero linhas; proprietários das cinco tabelas `postgres`; 13 grants explícitos de UPDATE por coluna para `authenticated`; zero sequences em `public`; `private` com USAGE apenas para `authenticated` (owner `postgres`); publicação Realtime apenas em `public.messages`; nenhum bucket ou policy Storage e nenhuma policy em `realtime.messages`.
- Capturados os cinco grupos de policies RLS prototype, três triggers, 13 índices, constraints, cinco migrations e cinco helpers privados. O trigger Auth e o corpo integral de `private.handle_new_user()` foram lidos.
- Reexecutado `CUTOVER_PREFLIGHT.sql`: 18/18 checks booleanos passaram, incluindo nomes livres, pgcrypto, buckets, Storage, Realtime, índices e funções.
- Supabase Advisors: zero avisos de segurança e zero de saúde. Cinco avisos INFO de índices não utilizados referem-se às tabelas prototype vazias; não remover índices por esse motivo.
- Atualizados snapshot/rollback e acompanhamento. Etapa final do banco iniciada: revisão de dependências, contratos, RLS, ACL, Storage e Realtime. Nenhum DDL/DML remoto foi executado.

### 2026-11-27 — Complemento do snapshot de permissões de schema
- A revisão do draft revelou mais um objeto afetado pelo cutover: a ACL do schema `private` é redefinida (REVOKE USAGE para PUBLIC/anon/authenticated/service_role e GRANT para authenticated/service_role). O snapshot anterior não capturava ACL de schema.
- Consulta somente leitura ao catálogo `pg_namespace` confirmou: schema `private` pertence a postgres; USAGE concedido somente a authenticated; nenhum USAGE para anon, service_role ou PUBLIC. Schema `public` tem USAGE para PUBLIC/anon/authenticated/service_role e CREATE/USAGE do owner pg_database_owner.
- Adicionada captura de ACLs dos schemas private/public a `CUTOVER_SNAPSHOT.sql` (commit `95c1871`) e etapa explícita de restauração ao rollback (commit `8859ff3`).
- Ferramentas locais verificadas: Node.js 22/npm 10 disponíveis; psql, postgres, Docker e Podman não estão instalados. Supabase não possui branches de desenvolvimento existentes. Uma branch Supabase isolada custa US$ 0,01344 por hora; não criar sem aprovação expressa do usuário.
- Próximo passo: validar a execução integral do snapshot corrigido em seções separadas, concluir a revisão das operações do draft que alteram estado (ACL, trigger, Realtime, Storage) e pedir aprovação somente se for necessário criar a branch isolada para testes PostgreSQL.


### 2026-11-27 — Restauração da Edge Function Auth na cópia paralela
- Identificada divergência entre a documentação e o arquivo: a implementação completa (30.767 bytes) existia em `supabase/functions/auth/index.ts` na raiz do repositório, mas a cópia paralela tinha somente 2.206 bytes e não continha `Deno.serve` nem handlers.
- Restaurada a implementação completa em `shiqi-parallel/supabase/functions/auth/index.ts` no commit `0b61202ba9cd7f4d809e52253ef8ef7471b15a66`; validações de secrets e metadado `via: shiqi` adicionados no commit `6ed90d08bc5230c03e3169d529246be1cbc8ca27`.
- Adaptada a cópia paralela: `SUPABASE_ANON_KEY` passou a ser obrigatória via secret, com validação explícita dos três secrets essenciais; `SITE_URL` usa por padrão `https://shiqi-parallel.vercel.app`; origens do domínio e deploys antigos de produção foram removidas da allow-list. Origens de preview podem ser adicionadas por `EXTRA_ORIGINS`. Metadado de origem de novas contas atualizado para `shiqi`.
- Revisão estática confirmou 13 rotas POST + GET `/health`; as tabelas `profiles`, `email_codes`, `mfa_recovery` e as seis RPCs utilizadas estão presentes nas referências SQL canônicas.
- Atualizado `docs/AUTH_CONTRACT_INVENTORY.md` para corrigir o diagnóstico anterior. O prefixo HMAC histórico `square-v1:` foi preservado.
- Limitação: nenhuma checagem Deno/runtime, teste JWT, conexão da UI, envio de e-mail ou deploy foi executado. Não houve alteração no Supabase nem em produção.
- Conferidos estaticamente os 13 endpoints contra `apps/web/app.js` e `settings-pages.js`: rotas e nomes dos payloads correspondem; o gerenciamento de cadastro/verificação TOTP usa Supabase Auth REST diretamente, enquanto a Edge Function trata recuperação e desligamento MFA. Detalhes registrados em `docs/AUTH_CONTRACT_INVENTORY.md` (commit `6ca01d5`).
- Próximo passo: revisar as regras de segurança/ACL e preparar testes de contrato antes da integração.


### 2026-11-27 — Revisão de segurança MFA e matriz de ACL
- Corrigido o fluxo de recuperação MFA: agora verifica erros ao consumir códigos, limpar os códigos restantes e excluir o fator; após remover o fator verificado, gera uma sessão nova, pois o Supabase revoga as sessões ativas ao excluir o fator.
- Corrigido o desligamento MFA nas configurações: backend valida erros de limpeza/exclusão e frontend encerra a sessão local após sucesso, orientando novo login. Referência: https://supabase.com/docs/reference/javascript/auth-admin-deletefactor
- Corrigida a renovação de códigos de recuperação para não ignorar falhas ao apagar códigos antigos ou inserir os novos.
- Auditoria estática da ACL: 58 definições (45 public + 13 private), 58 REVOKEs exatos, nenhum faltante/excedente, nenhum GRANT duplicado ou apontando para função ausente. Sete funções privadas sem GRANT explícito são helpers internos/trigger-only, intencionalmente restritos.
- Encontrada lacuna de dependência: `public.is_server_member(uuid)` era chamada por três policies e referenciada pela ACL, mas faltava em todos os arquivos SQL canônicos. Adicionada implementação mínima `SECURITY DEFINER` com `search_path` vazio em `CANONICAL_SERVER_RPCS.sql`, baseada na semântica documentada. Como a migration-base `servidores_e_canais` não está no Git, comparar a reconstrução com a definição do banco original antes de aplicar.
- Confirmado por inspeção estática: 18 tabelas e RLS habilitada em todas; 17 policies canônicas.
- Atualizado `docs/AUTH_CONTRACT_INVENTORY.md` com achados e limites. Commits: `5a59fcd` (tratamento inicial de erros MFA), `0aed03d` (grants duplicados), `c6a636a` (helper de associação), `2991b06` (sessão nova após recuperação), `b3e50b4` (logout após desligar MFA), `437e646` (documentação).
- Nenhum teste Deno/PostgreSQL/runtime foi executado; nenhuma migration, SQL, secret, e-mail, deploy ou banco remoto foi alterado.
- Próximo passo (corrigido no registro de 27/11): revisar contratos de Auth restantes e dependências do schema; a definição de `is_server_member` está preservada em `CANONICAL_TRIGGERS.sql` e no draft.

### 2026-11-27 — Testes estáticos de contrato Auth
- Criado `shiqi-parallel/tests/auth-contract-static.js`, sem dependências externas, para verificar as 13 rotas, secrets obrigatórios, isolamento de origens, ausência de rota QR, tabelas/RPCs Auth, helper `is_server_member`, RLS nas 18 tabelas, 17 policies, 58 REVOKEs e tratamento da revogação de sessões MFA.
- As mesmas condições foram verificadas por leitura dos arquivos na branch e passaram. O script foi versionado, mas ainda não foi executado no checkout local; não representa teste de Deno, JWT, Auth, PostgreSQL ou e-mail.
- Commit do teste: `9b7e78d`; simplificação/correção das assertions: `096bc7c` e `6585b73`.
- A primeira revisão marcou incorretamente `is_server_member` como reconstruída; ver correção logo abaixo: a definição já existia em `CANONICAL_TRIGGERS.sql` e no draft.
- Nenhuma alteração em banco remoto, migration, secret, e-mail, deploy, produção ou branch `main`.
- Próximo passo: obter/confirmar a definição original da função base ausente e continuar a revisão dos contratos restantes; só depois consolidar migration final e rollback.

### 2026-11-27 — Correção da auditoria de is_server_member
- Uma segunda conferência do pacote completo mostrou que `public.is_server_member(uuid)` já estava definida em `CANONICAL_TRIGGERS.sql` e em `CUTOVER_DRAFT.sql`. A varredura anterior havia omitido o arquivo de triggers e produziu um falso alerta de função ausente.
- A cópia redundante adicionada temporariamente em `CANONICAL_SERVER_RPCS.sql` foi removida. A definição canônica original preservada não foi modificada.
- O teste estático foi ajustado para buscar a função em `CANONICAL_TRIGGERS.sql`; documentação corrigida para registrar a origem correta.
- Não há mais bloqueio por ausência de `is_server_member`; a migration-base `servidores_e_canais` continua sem arquivo versionado, mas a função auxiliar está presente nos arquivos canônicos/draft.
- Commits: `4413d82` (remoção da duplicata), `eb907d1` (teste), `f810b5c` (documentação).

### 2026-11-27 — Auditoria de autorização e privacidade de perfis
- Revisados os contratos SQL de servidores/canais/convites, amizades/DMs/bloqueios/perfis, moderação/eventos/voz, helpers privados, triggers e policies RLS.
- Confirmado que kick/ban delegam a `private.remove_from_server`, que exige usuário autenticado e propriedade do servidor; operações de eventos e bans também verificam o proprietário, e operações sociais mutam apenas linhas vinculadas ao usuário autenticado ou à solicitação correspondente.
- Encontrada uma falha de privacidade: `private.shares_server_with` tratava amizade pendente como vínculo válido. Isso podia liberar a função `profiles_full` e a policy de leitura de perfis antes do aceite da amizade.
- Corrigidos `CANONICAL_PRIVATE_FUNCTIONS.sql` e `CUTOVER_DRAFT.sql` para exigir `friendships.status = 'accepted'` no ramo de amizade. O vínculo por servidor compartilhado permanece permitido.
- Ampliado `tests/auth-contract-static.js` para verificar tanto o helper quanto a cópia dentro do cutover draft. Verificação pós-commit por leitura dos arquivos confirmou as duas condições; o script Node completo e os testes RLS em runtime ainda não foram executados.
- Commits: `de1b194` (helper), `f388097` (draft), `aa3e415` (teste), `f718add` (task).
- Nenhuma alteração em banco remoto, migration aplicada, usuário Auth, secret, deploy, produção ou branch `main`.
- Próximo passo: implementar em conjunto bucket privado de anexos, signed URLs e policy de leitura por participação; continuar revisão de concorrência das RPCs; depois revisar rollback e snapshot.
### 2026-11-27 — Proteção concorrente da sala de voz
- Durante a revisão de RPCs, identificado que a contagem de vagas em `voice_join` não era serializada; chamadas simultâneas poderiam ultrapassar o limite de 10 mesmo com a verificação `n >= 10`.
- Adicionados advisory transaction locks por usuário e por canal, sempre na ordem usuário → canal, antes da limpeza e contagem. Isso também serializa duas chamadas simultâneas do mesmo usuário para canais diferentes.
- Alterados `CANONICAL_MODERATION_EVENTS_VOICE_RPCS.sql`, `CUTOVER_DRAFT.sql` e `tests/auth-contract-static.js`; `SECURITY_AUDIT.md` documenta o risco e a correção.
- Verificação pós-commit estática pendente após salvar; teste de concorrência real em PostgreSQL continua não executado por decisão de evitar setup local.


### 2026-11-27 — Anexos privados e signed URLs
- Revisados os fluxos completos de upload/renderização em `apps/web/app.js`, os contratos de DM e os SQLs de Storage.
- Alterado o bucket `attachments` para `public = false` em `CANONICAL_STORAGE_BUCKETS.sql` e no draft. O bucket `avatars` continua público.
- Criado `private.can_read_attachment(text)`: associa o caminho a uma mensagem real, exige membro atual do servidor para canais de texto e, em DMs, exige membro ativo. O remetente mantém acesso ao próprio anexo enquanto a solicitação está pendente; o destinatário só ganha acesso depois de aceitar. Participantes ativos também precisam passar por `private.dm_allowed`, que respeita bloqueios.
- Substituída a policy `attachments_select_own` por `attachments_select_message_member`; INSERT/DELETE continuam limitados à pasta do usuário. Incluída a função na ACL: 59 REVOKEs e EXECUTE para authenticated.
- Frontend agora solicita signed URLs autenticadas com expiração de 60 segundos e cache local de 50 segundos, com renovação automática antes do vencimento; removida a montagem de URL pública. Erros não caem para URL pública.
- Atualizados teste estático, relatório de segurança e plano de rollback. Verificações pós-commit de conteúdo ainda serão feitas; não foi executado o teste Node completo nem integração Storage/PostgreSQL.
- Nenhuma migration, policy, bucket, função ou dado foi alterado no Supabase remoto; sem deploy ou alteração em produção.
- Próximo passo: revisar consistência e sintaxe dos arquivos alterados, conferir referências à policy antiga e validar contratos Realtime/mensagens/DMs restantes.

- Verificação adicional da etapa de anexos: o teste `auth-contract-static.js` passou em harness JavaScript em memória com os 16 arquivos atuais da branch. A análise de sintaxe de `apps/web/app.js` e do teste também passou. O script não foi executado em um processo Node real e não houve teste de Storage/PostgreSQL em runtime.

- Verificação de concorrência: teste de contrato estático passou em harness JavaScript em memória com os 16 arquivos da branch; parse JS de `app.js` e do teste passou. Foram confirmados 59 REVOKEs tanto no ACL canônico quanto no draft. Nenhum teste concorrente PostgreSQL foi executado.

- Complemento: `toggle_event_interest` também recebeu lock transacional por evento/usuário; renovação de signed URLs foi automatizada antes da expiração. Teste estático e análise de sintaxe JS passaram novamente.

- Complemento de DMs: a auditoria identificou que bloquear impedia novos envios, mas SELECT de histórico ainda era permitido. Helpers de leitura e Storage foram alinhados à regra de bloqueio; teste estático cobre a correção.

- Realtime: consulta somente leitura no projeto paralelo retornou zero policies em `realtime.messages` e zero função `private.can_voice_topic`, compatível com o estado pré-cutover. A nova consulta de colisões de policies retornou zero linhas. O preflight atualizado foi reexecutado em 2026-11-27: os 18 checks booleanos passaram, além das duas consultas adicionais de definição do trigger e handler.

- Snapshot/rollback atualizado para capturar e remover/restaurar policies de `realtime.messages`; helper `private.can_read_attachment(text)` foi incluído explicitamente na lista de remoção do rollback. O snapshot completo corrigido foi reexecutado em seções separadas em 2026-11-27; o resumo foi registrado em `docs/CUTOVER_SNAPSHOT_BASELINE.md`.
### 2026-11-27 — Cutover canônico SHIQI
- **Feito:** preflight 18/18; snapshot integral atualizado antes da mudança; corrigidos 39 terminadores SQL ausentes em funções do draft; migration `20261127112309_shiqi_canonical_schema_cutover` aplicada com sucesso no projeto paralelo.
- **Pós-check:** 18 tabelas canônicas, 18 com RLS, 17 policies públicas, 7 policies Storage, 2 policies Realtime; buckets corretos; publicação com messages/friendships/voice_members; 5 tabelas legacy preservadas; zero linhas nas 23 tabelas, zero usuários Auth e zero objetos Storage. Handler Auth antigo preservado e trigger antigo removido.
- **Problema resolvido:** primeira tentativa falhou por falta de ponto e vírgula ao fim de 39 definições de função; consulta confirmou que a primeira tentativa não alterou schema nem histórico. Corrigido o draft na branch antes da aplicação bem-sucedida.
- **Limites:** sem deploy, sem alteração do projeto original/produção. Ainda faltam testes runtime de Auth/JWT, RLS com dois usuários, RPCs, Storage, Realtime e concorrência. Rollback não foi testado isoladamente e não deve ser executado sem revisão.
- **Próximo passo:** executar testes de integração controlados no Supabase paralelo, sem publicar a UI/Edge Function até validar os contratos.


### 2026-11-27 — Verificação automatizada do JWKS real (em andamento)
- O projeto Supabase paralelo foi confirmado como `ACTIVE_HEALTHY` via conexão Primary.
- A leitura direta do endpoint público JWKS não pôde ser feita pelo ambiente de ferramentas desta sessão; isso não foi tratado como confirmação do algoritmo.
- Adicionado ao workflow `.github/workflows/shiqi-core.yml` um job independente, sem secrets, que consulta o JWKS público do projeto paralelo, registra somente metadados não secretos (`kid`, `kty`, `alg`, `crv`) e falha se encontrar algoritmo/tipo de chave fora de ES256/RS256.
- Aguardando execução do GitHub Actions para concluir a compatibilidade real. Até lá, o verificador Rust não deve ser conectado ao tráfego.


### 2026-11-27 — Algoritmo real confirmado e teste ES256 (em andamento)
- O job `supabase-jwks` do run `45999692243` consultou o endpoint real e confirmou uma chave `EC / P-256 / ES256` (kid `62230fa8-2ce5-42ab-9438-34f57a83718c`). Nenhum material de chave foi impresso.
- O verificador já aceita ES256 e usa `DecodingKey::from_jwk`; foi adicionado teste unitário com fixture EC P-256 exclusiva de testes para confirmar desserialização de JWKS no formato Supabase, seleção por `kid` e validação de JWT ES256 assinado.
- Commit do teste: `fb239df8676c610db9e548f5442e19c8e7cced15`. Aguardando CI (fmt/test/clippy). A fixture não é a chave real do projeto.
- Ainda não conectar ao tráfego até o CI confirmar e até definir a etapa de integração/implantação sem misturar com a Edge Function Auth pendente.

- Ajuste de formatação após o primeiro CI: o run `45999793815` confirmou JWKS ES256, mas parou no `cargo fmt` por uma linha em branco extra no teste novo. Corrigido no commit `dc5a43d48ea69b262d8aa9a5a7f94fac35896484`; os testes e Clippy ainda aguardam nova execução.


### 2026-11-27 — Confirmação JWKS e CI ES256 concluídos
- Job `supabase-jwks` consultou o endpoint real do projeto paralelo e confirmou chave EC P-256 / ES256.
- Teste unitário assinado cobre JWK no formato Supabase, seleção por `kid` e verificação ES256 com chave fixture exclusiva de testes.
- Run `45999868193` aprovado: `cargo fmt --all -- --check`, `cargo test --all-targets --all-features` e `cargo clippy --all-targets --all-features -- -D warnings`, além do job JWKS.
- Commits desta etapa: workflow `7bcf0f90e4df3f5f2241c611e099a491a7bf198e`; teste ES256 `fb239df8676c610db9e548f5442e19c8e7cced15`; formatação `dc5a43d48ea69b262d8aa9a5a7f94fac35896484`; README `c731d0ae633fd6693ddf7dbbcb0a35019d5e2ecd`; auditoria `f35f69d82b9f416f16989e6b219402e66b1cf54d`.
- O serviço continua sem deploy e sem tráfego do frontend. Nenhum upload foi ativado e nenhuma policy/RLS foi contornada.
- Próxima fase técnica: projetar e testar o proxy de upload Rust usando o JWT original do usuário e o Supabase Storage como autoridade de RLS; somente depois integrar UI.


### 2026-11-27 — Proxy de upload Rust (em andamento)
- Criado `services/core/src/storage.rs`: proxy para o bucket privado `attachments`, encaminhando o Bearer JWT do usuário junto da chave publicável; não usa service_role.
- O proxy valida que o caminho seja exatamente `<user_id>/<filename>.<ext>`, que a pasta pertença ao usuário autenticado e que a extensão corresponda ao formato binário detectado.
- Criada rota autenticada `POST /v1/attachments/upload`; mantém `POST /v1/attachments/validate`. A rota aplica o limite global de 3 MiB e retorna somente o caminho após upload aceito pelo Storage.
- `/readyz` agora exige configuração JWT e `SUPABASE_PUBLISHABLE_KEY` para marcar o serviço pronto. README e comentário do validador atualizados.
- Commits: `2ce1a8d` (proxy), `0d9996f` (rota), `c45f5da` (comentário), `c3acb4f` (README).
- Aguardando GitHub Actions no commit mais recente; os runs intermediários foram cancelados por pushes consecutivos e o último ainda está pendente. Não integrar a UI nem implantar o serviço até CI verde e revisão final.
- Nenhuma mudança na UI, Supabase remoto, Storage policies, produção ou branch `main`.


### 2026-11-27 — Teste de upload e CORS (em andamento)
- Revisado o contrato canônico: bucket `attachments` privado, 3 MiB, JPEG/PNG/WebP/GIF; `attachments_insert_own` exige a primeira pasta igual a `auth.uid()`; leitura é autorizada por `private.can_read_attachment(name)`.
- Teste de integração local com Storage HTTP simulado foi adicionado: verifica endpoint/bucket/path, encaminhamento do Bearer JWT original, chave publicável, Content-Type, `x-upsert=false` e bytes enviados.
- Run `46004181670` passou em fmt, 21 testes e Clippy; o novo teste `forwards_user_jwt_and_upload_to_private_storage_endpoint` passou. Também foi limitado o caminho a 200 bytes e o nome a 128 bytes.
- CORS estrito foi adicionado para permitir apenas a origem configurada em `SHIQI_ALLOWED_ORIGIN`, métodos POST/OPTIONS e headers necessários ao upload. Sem origem válida, requisições cross-origin ficam desabilitadas.
- Run atual para CORS: `46004512804`, aguardando resultado. Não conectar frontend nem implantar até CI verde e definição do host do serviço.
- Frontend permanece sem alteração; nenhum deploy ou alteração remota de Storage foi feito.


### 2026-11-27 — Acesso GitHub Railway liberado
- O usuário autorizou a instalação do GitHub App Railway para o repositório `steamconnectalex-collab/square`.
- Conectada a fonte do serviço Railway `shiqi-core` à branch `shiqi-parallel-dev` (sem pin de commit; deploys da branch serão acompanhados automaticamente).
- Deployment inicial `566fe457-7c58-448b-8b85-9cbc18172004` iniciado. Estado observado: `BUILDING`; Dockerfile e contexto foram carregados e a etapa `cargo build --release` começou.
- Ainda não há domínio público nem URL validada. Próximo passo: concluir build, gerar domínio, validar health/readiness e autenticação.
- Sem alteração em `main`, produção, frontend ou Supabase.




### 2026-11-27 — Deploy inicial Railway concluído
- A instalação GitHub App do Railway recebeu acesso ao repositório e a fonte foi conectada à branch `shiqi-parallel-dev`.
- Serviço Railway `shiqi-core` implantado no projeto `SHIQI Core Parallel`, ambiente `development`; deployment final confirmado `SUCCESS` (`4cb2e28b-5120-43fc-88e6-3b891a6ccbf5`).
- Domínio Railway criado: `https://shiqi-core-development.up.railway.app`, roteado à porta 8080.
- O domínio de preview da branch Vercel foi confirmado como `https://shiqi-parallel-git-shiqi-parallel-dev-steamconnectalex-9536.vercel.app`; `SHIQI_ALLOWED_ORIGIN` configurada com essa origem exata.
- Railway reportou `healthcheck succeeded` para `/healthz`; logs confirmaram inicialização do verificador JWT e do proxy Storage. A variável `SHIQI_ALLOWED_ORIGIN` está presente e o aviso de CORS desabilitado deixou de aparecer.
- `/readyz` e rotas autenticadas ainda não foram chamadas externamente nesta sessão; validação HTTP direta ficou indisponível no ambiente de ferramentas. Não declarar readiness ou JWT de usuário testados.
- Frontend ainda não foi integrado ao Rust. Próximo passo: validar `/readyz` e `GET /v1/me` com JWT real de sessão de teste do Supabase paralelo; depois avaliar integração do upload na UI paralela.
- Nenhuma alteração em `main`, produção, projeto Supabase original ou chaves `service_role`.


### 2026-11-27 — `/readyz` confirmado; autenticação real bloqueada por pré-requisito
- Usuário abriu `https://shiqi-core-development.up.railway.app/readyz` e confirmou a resposta `{"service":"shiqi-core","status":"ready"}`. Isso confirma configuração carregada do verificador JWT e do proxy Storage, não autenticação de uma sessão de usuário.
- Consulta somente leitura no Supabase paralelo confirmou `auth.users = 0`, `public.profiles = 0` e nenhuma Edge Function publicada (`functions: []`). Portanto, não há conta/sessão real para testar `GET /v1/me`.
- A Edge Function `supabase/functions/auth/index.ts` depende de `SUPABASE_SERVICE_ROLE_KEY` (variável padrão do runtime), `RESEND_API_KEY` para e-mails e configuração de URL/origem. O código atual usa `SITE_URL` padrão de produção e allowlist sem o domínio do preview; antes de publicar no projeto paralelo, definir `SITE_URL=https://shiqi-parallel-git-shiqi-parallel-dev-steamconnectalex-9536.vercel.app` e `EXTRA_ORIGINS` incluindo exatamente essa origem, além de configurar `RESEND_API_KEY` válido. Não reutilizar secrets da produção sem autorização explícita.
- Próximo passo: usuário configurar esses três secrets/variáveis no Supabase paralelo; depois publicar `auth` apenas no projeto `ujdosskjycrdkcgsswfa` com verificação JWT de gateway desativada somente porque signup/login são rotas públicas e a própria função aplica validações/rate limits. Em seguida verificar `/health`, testar cadastro/verificação por e-mail e obter uma sessão real para `GET /v1/me`.
- Não criar usuário manualmente em `auth.users`; não expor nem solicitar token; produção e `main` permanecem intocadas.


## Decisão de escopo — 2026-11-27
- O usuário esclareceu que `square-chat` é o projeto principal e pediu para deixar o problema de envio de imagens para depois. Não investigar mais CORS/upload agora, não mexer no projeto Vercel principal e não ampliar permissões CORS.
- Próxima frente: validar runtime do serviço Rust e autenticação (`/healthz`, `/readyz`, rejeição sem token, login real e `GET /v1/me`); depois avançar para testes de RLS/Realtime e RPCs com contas de teste.
- Workflow `.github/workflows/shiqi-core.yml` ganhou job `railway-smoke` no commit `f8a8e2f213d0fc298de5960aa009c90213b9cd0c`. O job só roda em push/manual, depois de Rust e JWKS, e aguarda até 5 minutos pelos endpoints públicos. Não valida JWT real nem upload.


### 2026-11-27 — Smoke runtime e auditoria de autenticação
- CI run `46047484964` aprovado integralmente: `rust`, `supabase-jwks`, `web-contract` e `railway-smoke` passaram. O job Rust executou fmt, testes, Clippy e build Docker.
- O job `railway-smoke` confirmou `GET /healthz` e `GET /readyz` saudáveis e `GET /v1/me` sem token respondendo `401 unauthorized`.
- Auditoria estática: frontend guarda access/refresh token e tenta renovação pelo Supabase Auth; Edge Function protege rotas privadas com `admin.auth.getUser(token)`; Rust valida JWT via JWKS e confere assinatura, algoritmo ES256/RS256, issuer, audience, expiração, UUID do subject e role `authenticated`.
- Limite: não houve login real nem chamada de `/v1/me` com JWT válido nesta etapa. O teste de upload permanece adiado.
- A consulta do status de deployments via conector Railway foi bloqueada por permissão; não inferir o ID/status do deployment a partir disso. O smoke runtime acima é a confirmação pública disponível.
- Próximo: login real e `/v1/me` com sessão de teste; depois regressão RLS/Realtime/RPCs com duas contas, sem pedir ou compartilhar tokens no chat.
- Produção, `main` e projeto Vercel `square-chat` permanecem intocados.


### 2026-11-27 — Auth contract incorporado ao CI
- Workflow atualizado no commit `a2ba5f3b9ccb93e018b159691b28fa6c9fa0f29a` para executar `node tests/auth-contract-static.js` no job `web-contract`.
- O novo teste passou no run `46049406473`, junto com sintaxe JS, contrato frontend/Rust e inspeção JWKS; `cargo fmt`, testes Rust e Clippy também passaram. Build Docker ainda estava em andamento na última consulta.
- Próximo: aguardar build Docker e smoke Railway; depois login real e `/v1/me` com sessão válida, seguido de RLS/Realtime/RPCs com duas contas.

### 2026-11-27 — Login real confirmado; validação Rust integrada
- O usuário confirmou que conseguiu entrar no preview com a conta criada anteriormente. Cadastro e login real estão confirmados; isso, isoladamente, ainda não comprova que o Rust aceitou o JWT.
- Em andamento: o frontend do ambiente paralelo passa a chamar GET /v1/me após restaurar uma sessão já existente no carregamento. A chamada envia o Bearer token apenas diretamente ao serviço Rust; o token não é exibido, registrado nem enviado ao chat.
- A interface compara o UUID retornado pelo Rust com o ID da sessão Supabase e exige o papel authenticated; mostra uma mensagem de sucesso ou falha sem encerrar o login.
- O contrato estático do frontend/Rust foi ampliado para proteger essa integração. Aguardando CI e publicação do preview para validar o resultado real.
- Upload de imagens permanece adiado. Nenhuma alteração em main, produção, Supabase remoto ou projeto Vercel square-chat.
- Próximo passo: após o preview atualizar, recarregar a página já autenticada e confirmar a mensagem de autenticação Rust; depois iniciar a regressão de RLS/RPC/Realtime com duas contas.

### 2026-11-28 — Diagnóstico e correção da validação JWT no navegador
- O usuário confirmou login normal, mas o aviso da validação Rust apareceu ao recarregar o preview.
- Causa identificada no código: o CORS do serviço Rust autorizava somente POST e OPTIONS; a nova chamada autenticada GET /v1/me era bloqueada pelo navegador durante o preflight por incluir Authorization.
- Correção aplicada apenas em shiqi-parallel/services/core/src/main.rs: adicionar GET aos métodos permitidos. A lista de origens continua explícita, sem wildcard; headers continuam limitados. Upload continua fora do escopo.
- Teste de contrato frontend/Rust atualizado para impedir regressão da permissão GET.
- Aguardando CI, deploy automático do Railway e nova confirmação do usuário no preview. Logs Railway não foram acessíveis pelo conector por falta de permissão; causa foi confirmada diretamente na configuração CORS versionada.
- Nenhuma alteração em main, produção, Supabase remoto ou projeto Vercel square-chat.
- Próximo passo: confirmar CI verde e deploy Railway atualizado; usuário recarrega preview para confirmar /v1/me. Depois iniciar testes de RLS/RPC/Realtime com duas contas.

### 2026-11-28 — Auditoria remota somente leitura e próxima fase
- Projeto Supabase paralelo confirmado ACTIVE_HEALTHY (PostgreSQL 17.12). Catálogo remoto consultado sem executar DDL/DML.
- 23/23 tabelas públicas com RLS habilitado. Cinco tabelas internas sem policy não concedem acesso direto a anon/authenticated; não criar policies genéricas.
- 45 funções SECURITY DEFINER públicas têm search_path vazio; 39 são executáveis por authenticated e nenhuma por anon. As seis funções administrativas permanecem restritas a service_role. O WARN do Advisor é genérico e não justifica revogação em lote.
- Publicação Realtime inclui friendships, messages e voice_members; policies voice_topic_select e voice_topic_insert estão presentes e chamam private.can_voice_topic.
- Advisor de performance apontou seis índices sem uso em ambiente com baixo tráfego; não removê-los com base apenas nesse sinal.
- Relatório completo: shiqi-parallel/docs/RUNTIME_READONLY_AUDIT_2026-11-28.md.
- Próxima etapa: regressão de autorização com duas identidades, incluindo testes negativos de acesso cruzado, DMs/bloqueios, servidores/canais, mensagens, reações, convites/banimentos, eventos e voz/Realtime. Não repetir teste de 10 participantes. GET /v1/me fica em segundo plano conforme decisão do usuário; upload continua adiado.
- Nenhum dado ou schema remoto foi alterado. main, produção e projeto Vercel square-chat permanecem intocados.

- [x] 2026-11-28 — Teste negativo de autorização executado no PostgreSQL paralelo em transação com ROLLBACK: dez RPCs de escrita rejeitaram chamadas sem identidade com not_authenticated; is_server_member=false, get_my_settings={} e profiles_full não expôs linhas para UUID arbitrário. Roteiro salvo em shiqi-parallel/tests/supabase-auth-negative.sql. Isso simula role authenticated sem sub JWT; não substitui testes com dois usuários reais.

- [x] 2026-11-28 — Verificação complementar confirmou zero grants anon nas 23 tabelas públicas (RLS habilitado em 23/23). O projeto tem uma conta Auth/perfil; regressão cruzada com duas contas fica pendente até existir uma segunda identidade real, sem criar usuários manualmente.

- CI run 46101145360 (commit f0a6f96b0d5c16f92a8b1838695a1e7caaed8bff): job web-contract passou; supabase-jwks passou; fmt, testes Rust e Clippy passaram. Build Docker estava em execução na última consulta; railway-smoke aguardava dependências. Acompanhar antes de marcar CI completo.


### 2026-11-28 — Continuação autônoma e status do CI
- O usuário solicitou condução autônoma até a conclusão do projeto, sem aprovações passo a passo. Diretriz: quando uma verificação falhar, diagnosticar/corrigir dentro do escopo e continuar; registrar dependências externas e testes que exigem pessoa real em lista final, sem paralisar o restante.
- Limites mantidos: somente branch shiqi-parallel-dev; não tocar main, site/ original, projeto Vercel square-chat, produção ou secrets. Não aplicar mudanças destrutivas/cutover remoto sem validação e autorização; não criar usuários manualmente em auth.users; não pedir JWT/senhas; upload real segue adiado; /v1/me segue fora da prioridade imediata; QR e música fora do escopo.
- CI run 46101145360 (commit f0a6f96b0d5c16f92a8b1838695a1e7caaed8bff) concluído com SUCCESS em todos os jobs: web-contract, rust (fmt, testes, Clippy e Docker build), supabase-jwks e railway-smoke. O teste SQL de autorização negativa permanece um roteiro reproduzível, não executado automaticamente pelo CI.
- Auditoria PostgreSQL remota 2026-11-28 e teste negativo com ROLLBACK permanecem válidos conforme docs/RUNTIME_READONLY_AUDIT_2026-11-28.md. Ainda não existe segunda conta Auth real; regressão A-versus-B, DMs entre duas identidades e autorização cruzada completa não podem ser declaradas concluídas.
- Próxima etapa autônoma: revisar os contratos efetivos dos módulos e rotas do frontend paralelo, cruzar todas as RPCs/tabelas com SQL canônico e adicionar verificações automatizadas seguras onde possível; depois executar smoke/regressão isolada e corrigir inconsistências. Não alterar o banco remoto apenas para remover pendências de teste.


### 2026-11-28 — Hardening de exclusão de conta e regressão de navegador
- Regra de coordenação relida em `agents.md`: ChatGPT trabalha exclusivamente em `shiqi-parallel/` e registra o progresso em `shiqi-parallel/task.md`; `agents.md` e `task.md` da raiz são autoridade mantida pelo Claude. Nenhuma alteração foi feita na `main`.
- Auditoria de escopo `main...shiqi-parallel-dev` encontrou `site/config.js` divergente (apontava para o Supabase paralelo), além de alterações de branch em `agents.md` e `task.md` da raiz. Os três arquivos foram alinhados ao conteúdo de `main` somente na branch paralela. As funções `supabase/functions/auth/index.ts` e `mail.ts` da raiz já eram idênticas à `main`. O app original `site/` e produção não foram alterados.
- Corrigido o fluxo de exclusão de conta da Edge Function paralela: a limpeza de Storage agora percorre subpastas, pagina listagens de 1.000 itens, remove em lotes de até 1.000 e interrompe o fluxo se listagem/remoção falhar. A remoção de arquivos ocorre antes do purge SQL e da exclusão de Auth, evitando sucesso silencioso com arquivos órfãos.
- Teste estático `auth-contract-static.js` ampliado para exigir paginação, recursão, lotes limitados e tratamento de erro da limpeza. Verificação específica de QR removida do teste, mantendo QR fora do escopo.
- Criado `tests/frontend-sql-contract.js`: extração estática das chamadas RPC dos módulos web e conferência contra as funções do pacote SQL canônico. Auditoria manual por leitura dos arquivos confirmou 30 RPCs frontend e zero nomes sem definição nos SQLs canônicos.
- Criado `tests/smoke.js` isolado para `apps/web/`, derivado do roteiro de browser existente, apontando para o Supabase/Railway paralelos e simulando `/v1/me` e o upload Rust. Seção de QR removida. O teste agora encerra com código de falha se qualquer verificação ou erro de página ocorrer. Não modifica nem executa `tests/smoke.js` da raiz.
- Workflow `.github/workflows/shiqi-core.yml` ampliado: paths de Supabase/docs/task; sintaxe de todos os módulos JS; `deno check` da Edge Function Auth; contrato frontend/SQL; instalação Playwright/Chromium e smoke de navegador paralelo. Aguardando resultado do CI após estes commits.
- CI anterior `46101145360` continua integralmente SUCCESS (web-contract, rust, supabase-jwks e railway-smoke). Não confundir com o novo workflow que inclui as verificações adicionadas nesta etapa.
- Limites externos: Vercel sinalizou `build-rate-limit`; o último preview READY conhecido corresponde ao commit `813cf1e287fc82fcf0dea8000d6834117ff7b3d9`. Não contornar o limite. O status Railway para commits recentes ainda aparece pendente na checagem GitHub; aguardar confirmação.
- Pendências que não podem ser concluídas sem identidade de teste real: regressão A-vs-B com duas contas Auth, DMs entre duas identidades e autorização cruzada completa. Projeto tem uma conta Auth; não criar usuário manualmente. Upload real segue adiado conforme decisão anterior. `GET /v1/me` com JWT real continua em segundo plano conforme decisão anterior.
- Próximos passos automáticos: monitorar o CI novo e corrigir falhas; depois publicar a Edge Function corrigida somente no Supabase paralelo e verificar health; executar o smoke no browser/preview quando houver deployment disponível; concluir a revisão de paridade/segurança e consolidar a lista final de testes manuais. Não tocar `main`, `site/`, `square-chat`, Supabase original, secrets ou cutover remoto.


### 2026-11-28 — Publicação Auth v2 e lacuna MFA/AAL2
- Edge Function `auth` do Supabase paralelo publicada com sucesso na versão 2 (`verify_jwt=false`, preservando o comportamento anterior). A fonte publicada foi reaberta e comparada: contém `removeUserStorageObjects`, paginação, recursão, remoção em lotes de 1.000, exige `SUPABASE_ANON_KEY` do ambiente e não contém origens do site principal. A publicação está ACTIVE. Não houve invocação HTTP do health após o deploy; logs disponíveis ainda são da versão 1.
- Auditoria Supabase MFA identificou lacuna: os SQLs canônicos não têm checagem de `aal2` nas políticas RLS nem guard nas funções SECURITY DEFINER. Como 39 funções públicas são executáveis por `authenticated`, uma política RLS isolada não cobre todas as RPCs. O fluxo TOTP na interface/Edge Function não deve ser considerado enforcement completo contra chamadas diretas ao Supabase.
- Consulta somente leitura: zero fatores MFA verificados no projeto paralelo neste momento. A lacuna precisa ser resolvida para futuras ativações, mas não foi aplicado DDL: requer projeto de enforcement abrangendo tabelas, Storage, Realtime e RPCs SECURITY DEFINER, com teste isolado AAL1/AAL2.
- Atualizados `docs/FEATURE_PARITY_MATRIX.md`, `docs/SECURITY_AUDIT.md` e `docs/RUNTIME_READONLY_AUDIT_2026-11-28.md` para substituir os estados históricos obsoletos e registrar evidências e pendências atuais.
- Auditoria de escopo: `site/config.js`, `agents.md` e `task.md` da raiz foram alinhados à `main` apenas na branch paralela, seguindo o manual permanente. A `main` não foi modificada. O trabalho/registro do ChatGPT segue somente em `shiqi-parallel/`; a workflow root `.github/workflows/shiqi-core.yml` é específica da branch e deve ser revisada seletivamente antes de qualquer merge.
- Status de commits recentes: Railway `shiqi-core` passou; Vercel `shiqi-parallel` e `square-chat` falharam por limite de builds, sem alteração de produção. A última publicação READY conhecida do frontend continua no commit 813cf1e; o novo preview não pode ser gerado até o limite ser liberado.
- Próximo passo: continuar revisão global de segurança e contratos, confirmar CI atualizado (incluindo browser smoke), depois executar health/runtime smoke da Auth v2 quando houver meio de invocação. Manter MFA/AAL2 como bloqueio de segurança explícito até haver implementação e testes isolados. Não executar QR, música, upload real, teste de 10 participantes, /v1/me JWT real, ou cutover remoto.

- CI ampliado: Deno check, sintaxe JS e contrato frontend/SQL sem QR, smoke HTTP da Auth (health e 401 sem JWT), Playwright e smoke Rust. A nova execução ainda precisa ser confirmada.


### 2026-11-28 — Regressão simulada de isolamento RLS
- Criado e executado `tests/supabase-rls-cross-identity-simulated.sql` no Supabase paralelo, dentro de transação com `ROLLBACK`.
- Criado e atualizado `docs/FINAL_HANDOFF_2026-11-28.md` com entregas, bloqueios, evidências e testes manuais pendentes; o smoke browser também foi limpo de mocks de música, playlists e iTunes; documento deixa explícito que o produto ainda não deve ser declarado 100% pronto enquanto MFA/AAL2, CI estendido, preview e testes reais não forem fechados. Usa a conta Auth já existente como identidade A e um UUID sintético (sem criar Auth user) como B.
- Resultado: A consegue ler/atualizar o próprio perfil; B não consegue ler nem atualizar o perfil de A; a RPC `profiles_full` não revela o perfil de A para B sem servidor compartilhado. Todas as verificações passaram.
- Um primeiro rascunho do teste tentou ler `bio` no UPDATE e foi barrado pela ACL por coluna; o teste foi corrigido para atribuir literal e passou. Nenhuma alteração persistente ficou no banco.
- Limite: isso valida isolamento RLS do perfil e o helper `profiles_full` com claims simulados; não substitui JWT real, segunda conta Auth, teste completo de DMs/servidores nem validação de Realtime entre contas.


### 2026-11-28 — Auditoria de privilégios por coluna
- Consulta read-only de ACLs confirmou que as tabelas públicas de produto usam grants por coluna e/ou leitura direta, com escrita concentrada em RPCs SECURITY DEFINER. Ex.: `profiles` expõe SELECT em 8 colunas e UPDATE em 6, sem grant de tabela inteiro; `messages` tem SELECT em 9 colunas, INSERT em 5, UPDATE em 1 e DELETE concedido; tabelas como `servers`, `channels`, `friendships`, `voice_members`, `server_events`, `server_pins`, `blocks`, `event_interest` e `message_reactions` são leitura direta, com mutações via RPC.
- Cinco tabelas internas (`email_codes`, `mfa_recovery`, `rate_hits`, `server_bans`, `server_invites`) não têm grants diretos a authenticated/anon; tabelas `legacy_*` também não têm grants.
- O probe A/B simulado foi aprovado após respeitar ACL por coluna (UPDATE literal em bio, sem SELECT de bio). Nenhuma permissão foi ampliada.


### 2026-11-28 — Auth v3: falha segura e higiene de sessão
- Edge Function `auth` publicada no Supabase paralelo como versão 3 (ACTIVE, `verify_jwt=false`). Código publicado conferido: consulta de fatores MFA falha fechada quando a API retorna erro; falha ao consultar cooldown de códigos também falha fechada; reativação de conta e revogação de sessões agora verificam erros; verificação de senha encerra a sessão temporária com `signOut({scope:"local"})` antes de concluir a ação.
- `auth-contract-static.js` ampliado para proteger esses comportamentos e garantir que os scripts SQL de regressão terminem com `ROLLBACK` e nunca insiram diretamente em `auth.users`. Regexes dos testes foram revisadas. Deno type-check e smoke HTTP da Auth v3 estão no workflow; resultado do CI novo ainda não foi obtido pelo conector.
- A lacuna MFA/AAL2 em RLS/RPC continua aberta e documentada. A alteração acima melhora o fluxo Edge Function, mas não substitui enforcement AAL2 no banco para chamadas diretas.


### 2026-11-28 — Verificação estática final dos novos testes
- Revisão estática manual dos novos artefatos passou: fail-closed MFA/cooldown/revogação, limpeza Storage paginada, ausência de INSERT em auth.users, ROLLBACK dos dois probes, smoke apontando apenas ao paralelo e exclusão de QR das verificações.
- Essa revisão não substitui a execução Node/Deno/Playwright do GitHub Actions; resultado da nova execução ainda não foi confirmado.

- Plano técnico detalhado da lacuna MFA/AAL2 registrado em `docs/MFA_AAL2_ENFORCEMENT_PLAN.md`; cobre RLS, RPCs SECURITY DEFINER, Storage, Realtime e matriz AAL1/AAL2. Nenhum DDL foi aplicado.


### 2026-11-29 — Auditoria global e preparação para integração
- CI completo aprovado duas vezes nesta retomada. O run 116 passou no smoke browser com fluxos simulados de cadastro/login, mensagens, amizades/DMs, menções, anexos mockados, reações, tópicos, eventos, voz/WebRTC mockado, configurações e responsividade. O run 117 também passou após sincronizar as duas mudanças recentes da main.
- Preview Vercel atual READY: https://shiqi-parallel-mq4uw17vy-steamconnectalex-9536.vercel.app (protegido por SSO). Railway shiqi-core no commit f916ee9d com deploy SUCCESS.
- Auditoria read-only Supabase: 45 funções SECURITY DEFINER em public; 39 executáveis por authenticated; zero com referência AAL/AAL2. Policies observadas: 35 public, 7 Storage e 2 Realtime; nenhuma exige AAL2. auth.users contém 1 conta e auth.mfa_factors tem 0 fatores verificados. Nenhuma alteração remota foi feita.
- Advisors: aviso agregado para as 39 funções SECURITY DEFINER, 5 INFO para tabelas internas sem policies (sem grants diretos a anon/authenticated), 17 índices ainda não usados e proteção nativa contra senha vazada desativada; advisor de health sem alertas. Não habilitar recurso que exija upgrade pago sem autorização.
- A comparação main...shiqi-parallel-dev mostra histórico divergente (549 commits paralelos e 7 commits exclusivos da main). A raiz site/config.js permanece idêntica à main e aponta ao Supabase de produção; não alterar nem mesclar arquivos da raiz. Main-only inclui senha forte/mobile, Auth v10, remetente nao-responda@shiqi.com.br e app desktop 1.0.2. A cópia paralela agora contém as duas melhorias de frontend; a Auth paralela tem proteções adicionais de falha segura/limpeza de sessão e Storage, mas usa SITE_URL, CORS e remetente próprios. A integração futura precisa combinar essas versões seletivamente, nunca fazer merge integral.
- O plano docs/MFA_AAL2_ENFORCEMENT_PLAN.md foi copiado para a pasta paralela como referência; continua não implementado e nenhum DDL foi aplicado.
- Próxima sequência: implementar e testar AAL2 em ambiente isolado; depois validar login/JWT real e duas identidades reais com ajuda do usuário; manter upload real adiado; por fim preparar um conjunto seletivo de arquivos para integração, aguardando autorização explícita antes de qualquer alteração em main.


### 2026-11-29 — AAL2 preparado na branch (sem aplicação remota)
- Migration 0026 e harness PostgreSQL 17 adicionados à branch paralela. O CI run 46278510603 passou: job isolado, browser smoke, Rust, JWKS e Railway smoke SUCCESS.
- O teste isolado usa três funções representativas (void, scalar e set-returning) para validar o gerador de wrappers. Em produção a migration exige exatamente 39 funções-alvo, conforme a auditoria read-only.
- O helper agora está sendo refinado para preservar sessões SQL administrativas identificadas por session_user postgres/supabase_admin/service_role, sem abrir bypass para requisições PostgREST que chegam como authenticator.
- Antes de qualquer execução no Supabase remoto: validar que private não está entre os schemas expostos no PostgREST, revisar ACLs e dependências dos OIDs movidos, confirmar 39 wrappers, policies e rollback. Nenhuma alteração remota foi executada.
- O upload real permanece adiado. A validação manual de login/JWT e a regressão com duas contas reais continuam pendentes.


### 2026-11-29 — Ampliação da regressão AAL2 concluída
- Auditoria de metadados confirmou que as 39 RPCs usam tipos de pg_catalog; não há argumentos DEFAULT nem variádicos. Existem overloads de send_friend_request e três funções RETURNS TABLE.
- O harness agora cria as 39 assinaturas reais como stubs inertes, além de três RPCs de teste (void, scalar, set-returning), e valida a policy que mantém dependência por OID em is_server_member. CI exige 42 wrappers no banco isolado; o ambiente real continua exigindo 39.
- CI run 46279844706 passou integralmente, incluindo a regressão AAL2 ampliada e o teste de dependência RLS por OID.


### 2026-11-29 — Estado AAL2 após CI 122
- A migration 0026 e o espelho canônico foram preparados; o CI verifica que os dois arquivos SQL são idênticos.
- O CI 46279844706 passou em todos os jobs. O teste isolado validou as 39 assinaturas do projeto (mais 3 fixtures), as policies que referenciam is_server_member por OID, Storage, Realtime, wrappers, MFA, service_role e sessão administrativa.
- O frontend e a Edge Function já suportam o desafio MFA por TOTP e recovery code.
- Próxima etapa bloqueada por segurança: confirmar no Supabase Dashboard > Project Settings > API > Exposed schemas que private NÃO está listado. Depois disso, solicitar autorização explícita para aplicar a migration 0026 somente no projeto Supabase paralelo.
- A migration ainda NÃO foi aplicada no Supabase remoto. Produção e branch main permanecem sem alterações.


### 2026-11-29 — CI 123 e preflight final AAL2
- CI run 46280317438 SUCCESS em todos os jobs: canonical mirror cmp, PostgreSQL 17 com as 39 assinaturas reais + 3 RPCs de teste (42 wrappers), Rust/Clippy/Docker, frontend browser smoke, JWKS e Railway smoke.
- Preflight remoto read-only repetido: 39 public SECURITY DEFINER RPCs com EXECUTE para authenticated; todas owned by postgres, search_path vazio, PARALLEL UNSAFE, não leakproof; zero argumentos DEFAULT, zero variádicos, zero tipos customizados; três policies dependem de is_server_member.
- 13 tabelas públicas têm grants diretos a authenticated e todas têm RLS; nenhuma tabela concedida está sem RLS. storage.objects e realtime.messages têm RLS. auth.mfa_factors existe. Buckets: attachments privado; avatars público.
- Não existem ainda helpers AAL2 nem implementações aal2_impl__ no Supabase paralelo; zero RPCs já protegidas pelo novo guard. A migration 0026 ainda não foi aplicada.
- Branch compare atualizado: main HEAD abe6dd8c0c4fc950d67ee04f430571fcfcb35bf1; shiqi-parallel-dev HEAD d2ea3b2b347e176b0e305cbe8e62424a34aec129; main tem 7 commits exclusivos e o paralelo tem 556 commits exclusivos. Não fazer merge integral. Ver docs/INTEGRATION_TO_MAIN_PLAN.md.
- Único gate para a aplicação da migration no paralelo: confirmar no Supabase Dashboard > Project Settings > API > Exposed schemas que private NÃO está exposto pelo PostgREST e receber autorização expressa do usuário.


### 2026-11-29 — Migration 0026 aplicada no Supabase paralelo
- Projeto confirmado: shiqi-parallel (ujdosskjycrdkcgsswfa), ACTIVE_HEALTHY, região sa-east-1, PostgreSQL 17.12.
- Usuário confirmou visualmente em Data API > Settings que private está desmarcado; public e graphql_public permanecem expostos.
- Usuário autorizou explicitamente a aplicação apenas no Supabase paralelo.
- Migration registrada: 20261129170004 / shiqi_mfa_aal2_enforcement_0026.
- Pós-validação SQL: 39 wrappers públicos protegidos com private.assert_aal2(); 39 implementações internas private.aal2_impl__; 15 políticas restritivas shiqi_aal2_guard (13 tabelas públicas + storage.objects + realtime.messages); RLS habilitado em todas as 15 relações.
- Wrappers: owner postgres, search_path vazio, EXECUTE para authenticated, sem EXECUTE para anon nem PUBLIC.
- Helpers privados criados; schema private permanece fora da configuração db_schemas do PostgREST e foi confirmado ausente na lista exposta do Dashboard.
- PostgREST recebeu NOTIFY pgrst, 'reload schema'.
- Advisors: 5 INFO RLS-enabled/no-policy em tabelas internas preexistentes (email_codes, mfa_recovery, rate_hits, server_bans, server_invites); aviso de leaked-password protection desativada; 39 avisos genéricos authenticated SECURITY DEFINER relativos aos RPCs públicos esperados e agora protegidos por wrappers AAL2; 17 índices sem uso; health sem findings.
- Não executar ainda testes com contas reais, upload real, merge para main ou qualquer alteração em produção. Próxima fase: teste funcional com contas de teste (AAL1 sem MFA, MFA verificado em AAL1 bloqueado, AAL2 permitido), regressão de RPC/RLS/Storage/Realtime e teste frontend de desafio TOTP/recovery code.


### 2026-11-29 — Teste manual real de login MFA aprovado
- O usuário ativou TOTP com Google Authenticator no ambiente Vercel paralelo, recebeu os códigos de recuperação e concluiu a configuração.
- Em seguida saiu da conta, voltou à tela de login, informou e-mail + senha, recebeu a etapa obrigatória do código autenticador, informou o TOTP de 6 dígitos e entrou com sucesso.
- Isso confirma o fluxo real de login TOTP com conta de teste no preview, além da existência do fator TOTP verificado observada em auth.mfa_factors.
- Ponto de UX ainda aberto: após ativar MFA, a tela Privacidade e segurança continuou mostrando CTA genérica “Ativar ou gerenciar”, sem estado explícito “Ativado” e sem fluxo claro de desativação com confirmação TOTP. Revisar UI e backend para que o estado venha dos fatores verificados do usuário e desativação exija prova atual (TOTP ou recovery code), sem permitir remoção direta.
- Próximos testes de segurança ainda pendentes: confirmar JWT AAL2 pós-login; chamadas RPC/RLS em AAL1 vs AAL2; duas identidades reais e isolamento; Storage e Realtime. Upload real permanece adiado.
- Segurança operacional: os códigos de recuperação apareceram em captura compartilhada; considerar o conjunto comprometido e regenerá-lo após revisar o fluxo. Não reutilizar códigos expostos.
- Nenhuma alteração foi feita na main ou no Supabase de produção.
