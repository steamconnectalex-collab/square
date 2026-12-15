# task.md — Estado atual do projeto

> Regra permanente solicitada pelo usuário: incluir em toda entrega o link do Preview, verificar status e commit na Vercel e distinguir alterações visíveis de backend ainda não habilitado. Alias: https://square-chat-git-preview-isolated-paralelo-steamconnectalex-9536.vercel.app. Última verificação: READY, SHA 3a02abf2, branch preview/isolated-paralelo; registro de documentos ainda sem interface ativa.


> **Para a IA:** este arquivo é a fonte da verdade sobre o projeto. Leia tudo antes de começar e atualize **na hora** em que algo acontecer (regras completas em `agents.md`). Não duplique tarefas: procure aqui antes de adicionar.
>
> Última atualização em 2026-12-14 — isolamento de lembretes e consultas em segundo plano no Preview

## 2026-12-14 — Verificação ECC e OpenDesign no Windows via CI

- O usuário tentou executar o script localmente em `square-main` e recebeu MODULE_NOT_FOUND. Autorizou verificação via GitHub Actions.
- Workflow `.github/workflows/ecc-opendesign-preview.yml` criado no commit 5c60005, exclusivamente na branch Preview, runner Windows, Node 24.24.0, permissões somente leitura, timeout de 25 minutos. Executa o script existente `.codex/check-workflow.mjs` sem modificar sua configuração. A aprovação depende dos logs de execução; não confundir configuração com funcionamento. Nenhuma alteração no site ou produção.
- Primeira execução 49415926502: ECC aprovado (9 guias e SessionStart), OpenDesign baixado e compilado, SQLite e CLI help aprovados; inicialização MCP falhou com ERR_MODULE_NOT_FOUND @open-design/sidecar-proto após mover o diretório compilado. Hipótese: junções absolutas do pnpm no Windows perderam o destino ao renomear a pasta temporária. Correção ae69c50: compilar diretamente no caminho definitivo versionado layout2, criar diretório de forma exclusiva, verificar importação de daemon-url.js antes de gravar marcador de instalação completa; remover apenas a instalação nova em caso de erro. Mantém versão e revisão upstream fixadas. Segunda execução 49416816100 concluída com sucesso no Windows: verificação conjunta ECC e OpenDesign aprovada, incluindo inicialização MCP, listagem de ferramentas e consulta list_projects. Não equivale a conexão persistente nesta conversa nem revisão visual de uma tela. Não alterar produção.

## 2026-12-14 — Em andamento: compartilhamento de documentos

- Etapa inicial: política de tipos, tamanhos e nomes seguros, testes unitários isolados, sem liberar upload de documentos até existir autorização de Storage e validação no servidor. Reaproveitar fluxo de rascunho e manter imagens intactas. Inicialmente PDF, DOCX, XLSX, PPTX e ZIP, limite provisório de 15 MiB por arquivo, sem execução nem prévia ativa. Assinatura de cabeçalho é somente pré-filtro; não é análise de malware ou validação integral do formato. ECC e OpenDesign mantidos.
- Implementação isolada `site/chat-document-policy.js` e `tests/chat-document-policy.test.js` (e5a37bb, 67cf927): extensões e MIME compatíveis, bloqueio de nomes perigosos, arquivos vazios ou maiores que 15 MiB, verificação de cabeçalho PDF/ZIP. 48 asserções executadas com arquivo simulado e código real, passaram; integração CI 847ee30. Não está carregada no aplicativo nem habilita envio; servidor ainda precisa validar estrutura de documentos/arquivos compactados e segurança. Não equivale a antivírus. ECC coding-standards e verification-loop consultados/aplicados.
- OpenDesign: check CI ampliado em f52fb9e para criar projeto isolado por run e artefato HTML extraído do markup e CSS do visualizador, com mídia sintética e leitura de confirmação via MCP (create_project, create_artifact, get_file). Sem login Vela ou agente pago. Run 49421789533 aprovado: OpenDesign criou projeto, importou HTML e conferiu leitura via get_file; artefato 16824717214 disponível no CI por três dias. Inspeção visual humana continua pendente; não equivale a execução de agente de design.
- Storage de documentos: migration 20261214234403_chat_documents_private_storage.sql (8acf536) aplicada exclusivamente no Supabase Preview. Bucket `chat-documents` privado, limite 15 MiB, seis MIME permitidos (PDF, DOCX, XLSX, PPTX e duas variantes ZIP). Política RLS restritiva `chat_documents_closed_until_validated` bloqueia operações diretas de anon/authenticated sem alterar os demais buckets. A configuração do bucket `attachments` de imagens foi confirmada intacta. Teste SQL `tests/chat-document-storage-preview.sql` (6615fb0) executado com rollback e passou: bucket privado, limite, RLS, guarda restritiva e rejeição de INSERT de metadados sintéticos como anon/authenticated. Não houve upload HTTP real, nem liberação para usuários. Próximo passo: validação de bytes no servidor, registro de documentos vinculado a autor/conversa/mensagem, quotas, limpeza e autorização de download, antes de ativar o compositor. Nenhuma alteração em produção.

- Início da etapa 3: registro interno de documentos com identidade imutável, escopo autor/conversa, hash e tamanho conferidos pelo servidor futuramente, publicação somente após validação e vínculo com mensagem correspondente. Sem RPC público, sem modificar permissões de imagens e sem habilitar upload. ECC security-review consultado; OpenDesign segue com artefato aprovado da etapa anterior (sem mudança de interface nesta etapa).
- Registro `private.chat_document_records` criado no Supabase Preview pela migration 20261214235453 (commit a693bc9), RLS habilitada e privilégios diretos revogados inclusive service_role (futuro RPC específico). Identidade e caminho UUID imutáveis, extensão/MIME/tamanho e nome básico conferidos, prazo de 24h, hash SHA-256 obrigatório para marcação de validação, publicação somente em mensagem de mesmo autor/canal; limite provisório cinco documentos por mensagem, exclusão da mensagem preserva registro interno para futura limpeza. Teste SQL com rollback aprovado (172bdae): identidade, nome, tipo, tamanho, hash, publicação sem validação rejeitada, escopo de autor/canal, limite cinco, exclusão e proibição de republicar, privilégios. Não houve upload de bytes nem implementação da análise de conteúdo: hash foi simulado no teste. A política de Storage continua fechada. Próximo passo: validador de bytes no servidor e RPCs restritos de reserva, publicação e limpeza, com controle de quota e acesso por conversa. Sem produção.

- Em andamento: validador de bytes no backend (módulo isolado), checagem estrutural PDF/ZIP/OOXML, limites de expansão declarada, rejeição de nomes perigosos/entradas criptografadas e formatos incompatíveis. Nenhum endpoint liberado nesta etapa; análise antimalware, descompressão e verificação de integridade ainda não equivalem à checagem estrutural. Preservar módulo de imagens.

- Validador de bytes implementado em `supabase/functions/_shared/chat-document-validator.mjs` (a0e9710), testes em `tests/chat-document-validator.test.mjs` (42ffecf). PDF: cabeçalho, trailer e posição do xref; ZIP/OOXML: diretório central e cabeçalhos locais consistentes, rejeição de caminhos inseguros, entradas duplicadas, criptografia, links especiais, arquivos aninhados e determinados conteúdos ativos; limites 15 MiB de arquivo, 60 MiB de expansão total, 20 MiB por entrada, até 1000 entradas, razão declarada limitada, CRC e tamanho conferidos, descompressão por fluxo no runtime. OOXML exige entradas estruturais do tipo selecionado, mas não valida XML integral. Não é antivírus nem garante ausência de conteúdo ativo. 22 cenários/38 asserções passaram isoladamente com decoder ASCII de teste, sem descompressão real. Run 49427881572, job 152145110411: log confirma 24 cenários aprovados com runtime Node e deflate real; workflow completo cancelado posteriormente por commits de documentação. Workflows ampliados (feca590, 167399b). ECC security-review consultado; nova execução conjunta ECC/OpenDesign solicitada automaticamente, sem alteração visual. Sem endpoint, deploy de função ou liberação de upload. Próxima etapa: confirmação do CI, RPCs de reserva/validação com autorização por conversa e quota, limpeza e integração do validador ao servidor. Sem produção.

- Em andamento: RPCs internos de reserva de documentos e confirmação de validação, quota provisória por conta e autorização pela regra can_post existente; manter bucket fechado e não habilitar compositor até integração do servidor. Não alterar imagens.
- Migration 20261215002022 aplicada apenas no Supabase Preview (cb5ebaa): reserva de metadados por authenticated, identidade derivada de auth.uid(), assert_aal2, can_post e DMs com ambos ativos e dm_allowed; sem URL nem acesso direto ao Storage. Quotas provisórias: 20 reservas não publicadas, 150 MiB pendentes, 250 MiB totais por conta e 100 registros em 24h, incluindo expirados ainda não limpos; trava transacional por conta. Confirmar validação exclusivamente service_role, com proprietário, tamanho, MIME, SHA-256, expiração e presença de metadados do objeto no bucket; repetição do mesmo hash idempotente. SQL com rollback aprovado (28cccc3): membro e terceiro, nomes/tamanho, limite de 20, bloqueio da confirmação pelo cliente, objeto inexistente, proprietário/tamanho/hash incorretos, confirmação repetida. Teste usa metadados sintéticos, não bytes reais; ainda faltam cenários de quota em bytes e DMs, RPC de publicação, limpeza, endpoint que valida bytes e revalida permissões, e revisão integrada. Quotas podem reter reservas expiradas até limpeza e não constituem rate limit durável após exclusão. Não liberar envio nem alterar imagens. ECC/OpenDesign último run 49427849252 em execução; sem mudança visual. CI anterior cancelado por commits de documentação; conferir o próximo. Advisor registra WARN de SECURITY DEFINER executável por authenticated para a reserva, intencional e restrito ao auth.uid() e permissões; revisar novamente antes da ativação. Sem produção.

- Em andamento: integração do upload no servidor, claim único de reserva, conferência de identidade/permissão antes e depois da validação, leitura limitada de bytes e gravação sem upsert. Manter compositor desabilitado; limpeza/publicação em etapa separada para impedir corridas.
- Migration 20261215002247_chat_document_upload_claim aplicada somente no Supabase Preview (dcf3846); reserva aceita uma tentativa de upload por ID, recheck de proprietário, AAL2, can_post, DM ativa, prazo e claim recente. Testes SQL com rollback aprovados: 7654f29 (terceiro, duplicidade e revogação do acesso); d88ae5e (DM ativa, pendente, bloqueio, terceiro e quota pendente 150 MiB). Primeiro teste de DM combinava claim/recheck em uma expressão SQL STABLE, falhou; separação em duas instruções como chamadas HTTP reais corrigiu o teste, sem alteração do banco. Quota total de 250 MiB ainda sem teste específico.
- Handler de upload `supabase/functions/chat-document-upload/handler.mjs` e `index.ts` (31b551e, 31bf606): autenticação pelo endpoint Auth, reserva derivada do JWT, leitura em fluxo de tamanho exato até 15 MiB com deadline, validação de bytes e SHA-256, recheck antes/depois da gravação, bucket privado com upsert desabilitado, confirmação via service_role. Nenhuma URL pública ou caminho arbitrário aceito. Em falha ambígua deixa registro para limpeza futura; nova tentativa exige nova reserva. Testes de 18 cenários de handler com rede simulada (764b277), integração CI (02b1609, 5d1ad6a, da3dfa8). Sintaxe handler conferida, execução nativa e deno check ainda pendentes; função NÃO publicada no Supabase, não há upload HTTP real nem UI. Próxima etapa: confirmar CI, implementar publicação atômica e limpeza de registros expirados com exclusão segura de objetos, então deploy e teste HTTP Preview antes de integrar interface. ECC security-review consultado; novo workflow ECC/OpenDesign 49428702633 iniciado, anterior 49427849252 aprovado; sem mudança visual. Sem produção.

- Em andamento: publicação atômica de documentos validados e reivindicação exclusiva para limpeza de registros expirados ou mensagens excluídas. Não apagar objetos vinculados a mensagens existentes; manter Storage fechado e UI inativa até teste HTTP integrado.
- Migration 20261215002646_chat_document_publish_cleanup (ef427e4) aplicada exclusivamente no Supabase Preview: RPC autenticado de publicação de 1–5 documentos validados, da mesma conta/conversa, trava ordenada dos registros, associação atômica em uma mensagem, retry do mesmo conjunto retorna ID original, rejeição de subconjunto/reutilização. Gatilhos existentes de moderação e limites mantidos. Limpeza interna service_role reivindica até 20 registros por dono, exclui candidatos com mensagem existente, considera expirados com margem de 10 minutos e registros de mensagens excluídas; lease/token de 10 minutos, finalização só após ausência do objeto no Storage. Teste SQL com rollback aprovado (9276e72), incluindo lote inválido sem publicação parcial, duplicidade, terceiro, retry, subconjunto, acesso à limpeza, arquivos de mensagem existente preservados, expirados, claim inválido e finalização bloqueada enquanto objeto existe. Metadados simulados, sem remoção HTTP real. Advisor WARN de SECURITY DEFINER autenticado intencional para RPC de publicação; revisão integrada ainda necessária.
- Worker `chat-document-cleanup` (15f1225, 5a12d88): autenticação Auth, paths derivados exclusivamente do claim do banco e validados por dono/UUID/extensão, remoção via API Storage e finalização individual por token; não aceita paths do corpo, permite nova tentativa após lease. Testes simulados adicionados (b648f52) e CI (cf43cd4), sintaxe conferida; execução e deno check pendentes. Sem agendamento nem deploy da função. Upload também ainda não publicado. Logs 152148740259 confirmam 24 cenários do validador e 18 do handler upload aprovados, embora smoke completo cancelado por novo commit. ECC/OpenDesign run 49428702633 aprovado; novo ciclo solicitado pelas alterações, sem mudança visual. Próxima etapa: confirmar CI, publicar funções apenas no Preview e testar HTTP, autorização de leitura/download e limpeza real antes de ativar interface. Sem produção.

- Em andamento: autorização de leitura por mensagem e conversa, listagem de metadados para cards e download autorizado sem tornar bucket público. Conferir testes das funções upload/cleanup antes do deploy no Preview; nenhuma UI ativa nesta etapa.

## 2026-12-14 — Visualizador de imagens: aprovado pelo usuário no Preview

- Usuário informou após acessar o Preview: testes realizados e tudo funcionando 100%. Aceite registrado para funcionalidades disponíveis na interface do Preview, incluindo módulo de imagens desenvolvido. Não reabrir sem nova falha ou solicitação. Não implica teste de upload de documentos (ainda desabilitado), nem comprovação individual de todos os cenários HTTP/limpeza ou autorização de merge para produção.

- Ampliação incremental do visualizador existente: navegação por anexos visíveis da mesma mensagem, contador, teclado, gestos e download em etapas. Preservar filtros, preferências e URLs assinadas. ECC e OpenDesign obrigatórios; última verificação Windows aprovada, revisão visual específica ainda pendente. Não reabrir módulos concluídos.
- Primeira entrega implementada (80e47b5, 6d92ccd, 278efd5): navegação entre até cinco imagens visíveis da mesma mensagem, abertura no índice clicado, contador, setas com limites, teclado, restauração do foco e Tab contido no modal, zoom reiniciado na troca. Reutiliza URLs assinadas, verifica escopo e identidade do visualizador após operações assíncronas, revalida botões visíveis antes e depois da navegação. Preferência sem exibição automática mantém abertura individual por clique; imagens borradas ou bloqueadas não entram no conjunto. Estilo responsivo com alvos de 44px e movimento reduzido. Sintaxe JS e smoke conferidas por compilação, smoke de navegador ainda pendente (runs 49419687848 e 49419687761); testes incluem 3/5, limites, teclado, foco e geometria a 375px, captura móvel. Guias ECC frontend/a11y/security aplicados; workflow ebfa006 agora dispara verificação ECC/OpenDesign para alterações de interface. Revisão visual específica com OpenDesign não concluída nesta sessão, não confundir teste de conexão com revisão. CI Site smoke da primeira entrega 49419749450 concluído com sucesso; verificação ECC/OpenDesign 49419709166 aprovada (9 guias, SessionStart, 22 ferramentas). Sem mudança de banco ou produção.
- Segunda entrega (2839999, c402e47, 1518b15): gesto horizontal de um dedo no zoom 100% para trocar anexo; toque duplo alterna 100%/200%; gesto de navegação desativado com zoom, toque múltiplo não dispara troca. Download individual via URL assinada do mesmo Supabase HTTPS, sem credenciais adicionais, sem redirecionar, validação MIME JPEG/PNG/WebP/GIF e tamanho até 15 MiB, nome local seguro, revogação da URL temporária e revalidação do anexo antes de salvar. Timeout de 30s. Smoke com gestos sintéticos e download simulado, sintaxe conferida. Runs 49420265284: Chrome Windows 100% e 125% aprovados; log 152118568607 confirma gestos, download simulado e foco. 49420265311 ECC/OpenDesign aprovado (9 guias e 22 ferramentas). Smoke 49420265282 cancelado por atualização de documentação e substituído por 49420326667. Teste físico e download HTTP real continuam pendentes. Revisão visual específica no OpenDesign ainda não concluída; não confundir listagem MCP com revisão. Sem mudança de banco ou produção.
- Revisão de segurança incremental (97c8ec4, b0f5658): fecha visualizador se o anexo desaparecer ou mudar de ação por preferência após render/atualização de mensagens; cancela download ao fechar, navegar ou mudar de escopo. Limite real de leitura em fluxo 15 MiB, inclusive quando Content-Length não é fornecido; verifica visibilidade durante leitura, mantém MIME e origem restritos. Acrescentado smoke de exclusão em tempo real e geometria a 320/390/768/1366 px, captura desktop e mobile. CI 49420835526 aprovado (todos seis jobs); Chrome Windows 100% e 125% aprovados, log 152120444300 confirma quatro larguras e fechamento por exclusão. ECC/OpenDesign 49420802203 aprovado. Revisão por ECC aplicada; OpenDesign MCP operacional mas revisão específica não realizada. Desenvolvimento do visualizador concluído tecnicamente, validação visual e física/HTTP real pendentes, sem promoção. Iniciar política isolada de documentos. Sem mudança de produção.

## 2026-12-14 — Em andamento agora: expansão dos anexos do chat

- Escopo aprovado: até cinco imagens por mensagem em canais e DMs, seleção sem envio automático, prévias individuais, contador, remoção, legenda opcional, colar e arrastar/soltar, progresso, recuperação de falhas e validação no backend. Não recriar a prévia individual já concluída.
- Etapa 1 implementada: `site/chat-attachment-draft.js` e `tests/chat-attachment-draft.test.js`, commits `67fb8a3`, `ecff6ba`, `1df0611`, `a9499e2`. Fila local com limite cinco, formatos e limites de tamanho existentes, limpeza de URLs, isolamento de conta/conversa, bloqueio de operações concorrentes e preservação da fila após falha. 13 verificações executadas em JavaScript isolado com dependências simuladas; não equivale ao smoke do navegador.
- Etapa 2 implementada somente no Supabase Preview (Paralelo): migration `20261214170255_chat_extra_attachments.sql` (commit 166b35f). Campo legado preservado, extra_attachments JSONB com até quatro itens adicionais, validação de caminhos próprios, duplicidade e descrição de 300 caracteres. RLS de mensagens mantida; private.can_read_attachment mantém a autorização de canais e DMs para caminhos adicionais. Índice GIN parcial. Concessão INSERT apenas nas colunas extra_attachments e attachment_sensitivity; a guarda de classificação etária existente permanece ativa. Classificação conservadora compartilhada pelo conjunto; a UI deverá combinar as classificações individuais na categoria mais restritiva.
- Testes SQL executados no Preview com rollback: `tests/chat-extra-attachments-preview.sql` (431a075) e `tests/chat-extra-attachments-dm-preview.sql` (eb41c3d). Cinco aceitas, seis recusadas, caminhos de terceiros e duplicados recusados, descrições excessivas recusadas, edição de anexos proibida, mensagens legadas, leitura do membro, isolamento de não membros, DMs ativas, solicitações e bloqueio. Teste da função de autorização, não de download HTTP real. A primeira aplicação teve erro de sintaxe antes de qualquer alteração; corrigido e reaplicado com sucesso.
- Etapa 3 integrada ao código do Preview: `site/app.js`, `site/index.html`, `site/shiqi-theme.css`, `tests/smoke.js`. Seleção múltipla, contador 5/5, remoção individual, colar e arrastar no compositor, compressão original, classificação por imagem e categoria conservadora no conjunto, envio de uma mensagem, galeria responsiva, progresso por arquivo e preservação do texto e anexos após falha. Reutilização de caminhos enviados com sucesso na tentativa anterior enquanto o rascunho permanecer aberto. Isolamento de conversa/conta e proteção de callbacks obsoletos. Commits d853d4b, e918f7c, a567b29, 6920219, 03a4dd7, 3a2bd05 e c90f28c.
- Sintaxe JavaScript verificada por compilação isolada. Smoke ampliado para seleção de seis, limite cinco, remoção, substituição, legenda e galeria; ainda não executado nesta sessão. CI e publicação Vercel ainda não confirmados. Validação humana com amigos/contas reais, upload/download HTTP, Windows e celular adiada a pedido do usuário; não marcar como aprovada. Pendências técnicas: confirmar comportamento de rede real e limpeza de objetos remotos não publicados. Sem alteração de produção.
- Etapa 4: migração `20261214170957_chat_attachment_send_id.sql` aplicada no Supabase Preview (commit 74573e3). Token UUID opcional, único por autor, não editável, associado a mensagens com imagem. Teste SQL `tests/chat-attachment-retry-preview.sql` (468a6d8) executado com rollback: rejeição de duplicidade e de token sem imagem, recuperação do original, escopo por autor e bloqueio de edição do token. Frontend mantém token e conteúdo fixos quando a confirmação é ambígua, consulta mensagem antes de repetir e após erro, reutiliza anexos carregados; não dispara push novamente ao recuperar. Commits 3df8096, f3f6066 e 38200d3 incluem limite de 90 s por arquivo nos dois caminhos de upload. Smoke simula resposta perdida (e0d2db9), sintaxe conferida; execução do navegador e deploy não confirmados. Proteção limitada ao rascunho aberto; após trocar de conversa/recarregar não há retomada persistente do token.
- Etapa 5: reserva de arquivos novos por 24h (limite de 100 reservas pendentes por conta), prefixo draft-, consumo transacional na publicação, bloqueio de reservas vencidas ou em limpeza, claim exclusivo de até 20 por conta com lease de 10 min, sem varrer arquivos antigos. Migrações 20261214171533_chat_upload_reservations.sql (768a2e1) e 20261214171633_chat_reserved_storage_guard.sql (1e4b007) aplicadas apenas ao Preview. RLS de Storage anterior preservada, política restritiva adicional apenas para prefixo reservado. SQL com rollback passou nos roteiros tests/chat-upload-reservations-preview.sql (624a31a) e tests/chat-reserved-storage-preview.sql (a15ec08): propriedade, expiração, consumo, isolamento do claim, upload reservado e legado, rejeição de path sem reserva. Não houve exclusão real de arquivos nos testes.
- Edge Function chat-upload-cleanup v1 ACTIVE no Supabase Preview, verify_jwt=true, código 117ff30. Confere token com Auth, deriva conta do token, não aceita paths do cliente, usa service_role somente no servidor e API Storage DELETE de lote de reservas vencidas. Frontend reserva novos paths e aciona limpeza da conta em novo envio, no máximo uma vez a cada 10 min por sessão (1d0b3a0); falha de manutenção não impede envio. Sem cron/serviço adicional: contas que não retornam ainda não têm limpeza periódica. Smoke adaptado (94cdb1c); sintaxe JS aprovada, execução completa e HTTP real da função/Storage ainda pendentes. A limpeza é por expiração, não imediata; não apagar arquivos antigos nem dados publicados. Etapa 6: compressão JPEG adaptativa (segunda tentativa qualidade 0,74 acima de 512 KiB somente se reduzir bytes; dimensão máxima 1280 preservada), liberação de canvas, GIF inalterado, cache de URLs assinadas limitado a 256 com deduplicação de solicitações concorrentes e isolamento por conta/canal, callbacks obsoletos descartados, assinatura sob demanda para preferência sem exibição automática. Commit eb5a48d, teste tests/chat-image-optimization.test.js db255ab: 18 asserções executadas isoladamente com mocks de Canvas e rede. Vercel confirmou deployment dpl_28ECqgHhKRQXzdV3GAHM6AQemuYp READY, branch preview/isolated-paralelo e SHA eb5a48d, no alias de Preview. CI do mesmo commit estava em execução (Site smoke tests) e fila (Windows Preview); não confundir com aprovação. Etapa 7: revisão final do fluxo: commit ea40cb7 conserva o token original quando uma reserva expira e a consulta de confirmação bem-sucedida não encontra mensagem; recarrega anexos sem criar outro identificador. Se a consulta falhar, conserva o estado ambíguo. Verificação de sessão antes do POST. CI run 49350317967 (f6b7ab2): smoke Chromium aprovado, incluindo seleção sem upload, limite cinco, remoção individual, galeria e confirmação perdida sem duplicidade. Cinco jobs de banco/segurança aprovados; job smoke falhou posteriormente no contrato estático de filtros, que esperava campos adjacentes do modelo legado. Corrigido em 8f750d5, preservando as asserções existentes e acrescentando cobertura de classificação combinada e filtro de cada imagem; 30 asserções passaram isoladamente. Workflow e710e26 inclui os dois novos testes unitários e deno check da função de limpeza. Novo ciclo de CI ainda não confirmado. Sintaxe JS da correção de expiração conferida; novo cenário de expiração ainda sem teste de navegador. CI final 49351151558 aprovado. Pendências: teste HTTP real de Storage/limpeza e validação humana Windows/celular adiada. Sem alteração de produção.
- ECC e OpenDesign dispensados pelo usuário exclusivamente nesta etapa, sem alteração das regras permanentes.

## 2026-12-14 — Segurança e desempenho dos lembretes

- Migração 20261214053000 somente no Preview. my_event_reminders consulta os eventos da conta atual com interesse ou confirmação e vínculo ativo. Uma chamada por ciclo. Respostas atrasadas são descartadas na troca de sessão. Respeita silêncio do servidor, modo streamer e presença.
- Consultas periódicas de tópicos e reações pausam em aba oculta e voltam ao recuperar visibilidade. ECC e OpenDesign. 36 testes Node, 600 verificações Chromium com API simulada e cinco roteiros SQL com rollback aprovados. Pendente medir carga real, validar sessões reais e celular físico antes da aprovação.

## 2026-12-14 — Chat e ferramentas administrativas

- Avatares sem aro no chat (42 px), barra inferior (38 px), menu e cartão de perfil (dimensões mantidas). Preservados presença, foco, modo compacto e alinhamento das mensagens agrupadas.
- Modais de cargos, canais, auditoria, banimentos e moderação com ícones, cabeçalhos e rodapés consistentes e ações móveis maiores.
- ECC e OpenDesign. 32 testes Node, 600 verificações Chromium com API simulada, 19 roteiros SQL com rollback no Preview. Conferidas oito funções de agenda, eventos, bots e diretório, nenhuma executável por anônimos. Revisão parcial. Pendentes testes com sessões reais, aparelho físico, desempenho e aprovação para produção.

## 2026-12-14 — Eventos, Comunidade e Configurações do Servidor

- Migração 20261214050000 somente no Preview. A troca de sala pelo editor agora avisa confirmados e interessados no app, sem duplicar destinatários ou divulgar canais privados. O autor fica de fora.
- Aplicativo Agenda instalado mantém a mensagem do gestor e inclui até três eventos futuros em horário de Brasília. Respostas anteriores são registros do momento da consulta. Bots personalizados continuam independentes.
- Prévia de boas-vindas com canal, agrupamento do menu, aba ativa visível após redimensionar, estados de foco, hierarquia visual e ações móveis. Revisão das 13 seções principais. SHIQI_VISUAL=1 registra capturas adicionais.
- ECC e OpenDesign. 594 verificações Chromium com API simulada, 32 testes Node e cinco roteiros SQL com rollback aprovados. Pendentes validação com sessões reais, aparelho físico e aprovação antes de produção.

## 2026-12-14 — Eventos com sala de voz

- Seleção opcional ao criar ou editar. Abrir sala verifica o vínculo atual e mostra a sala antes da conexão. Local livre preservado ao escolher evento sem sala. Agenda exportada é uma cópia.
- Migração 20261214043000 apenas no Preview. Vínculo privado por revisão. Avisos usam local genérico, portanto trocar apenas a sala não gera novo aviso.
- ECC e OpenDesign. 32 testes Node, 561 verificações no Chromium com serviços simulados e SQL de eventos e diretório com dois usuários temporários e rollback. Pendentes duas sessões autenticadas e aparelho físico.

## 2026-12-14 — Diretório de aplicativos

- Menu do servidor e Configurações abrem o catálogo para quem gerencia o servidor. Busca, categorias, instalados, revisão do canal e da resposta, ativação e remoção com auditoria. Edição em Bots.
- Quatro comandos internos com resposta configurável (!guia, !ajuda, !agenda e !grupo). Sem execução externa ou leitura dinâmica dos eventos.
- Migração 20261214040000 aplicada apenas ao Preview. Teste SQL com rollback aprovado, 32 testes Node e 557 verificações no Chromium com API simulada passaram. Pendente validação integrada com contas reais no Preview antes da aprovação.

## 2026-12-14 — Salvamento do banner e barra de ações

- A prévia local aparece antes da conclusão do envio. Salvar agora aguarda os envios ativos do ícone e banner e persiste o perfil sem outro clique. Timeout de 90 segundos no envio ao Storage. Falha mantém o rascunho e impede salvar caminhos incompletos.
- Redefinir, Cancelar e Salvar alterações ficam ocultos até haver edição de perfil. Reverter e redefinir ocultam a barra. Preservadas ações de administração e exclusão. ECC, OpenDesign, 32 testes Node, 552 verificações Chromium simuladas incluindo envio lento, e teste SQL de imagens no Preview com rollback. Pendente validação do fluxo atualizado com upload real.

## 2026-12-14 — Ícone na criação e salvamento do banner

- Usuário confirmou aprovação anterior com duas contas e em celular físico. Depois relatou falha nas imagens na criação e em Aparência. Botão de criação agora abre seletor, mostra prévia e permite nova tentativa com o mesmo servidor.
- Reproduzido erro 42501 na política server_assets_insert_aal2. Migração 20261214033500 no Preview mantém a exigência de segundo fator para contas inscritas e a autorização por servidor. tests/server-assets-preview.sql com rollback validou permissão, MFA e persistência dos caminhos de ícone e banner.
- ECC e OpenDesign. 32 testes Node e 547 verificações Chromium com serviços simulados. Falta validar envio HTTP real pela interface após a correção. Sem alteração de produção.

## 2026-12-13 — Auditoria das Configurações do Servidor

- Preview somente. Correções para rascunhos de regras, verificação e boas-vindas, saída sem salvar, atalhos de Aparência, Comunidade e Integrações e criação direta de eventos pelo menu.
- ECC e OpenDesign. 32 testes Node, 541 verificações Chromium com serviços simulados, incluindo roda do mouse na navegação, formulário e prévia, e 15 roteiros SQL com rollback no Preview. Reações bloqueadas antes da verificação e aceite, liberadas após ambos. Conferida a ausência de execução anônima em 13 funções de eventos, bots, regras, verificação e comunidade.
- Antes de produção, validar sessões reais simultâneas com gestor e membro e aparelho físico. Diretório de apps e upload de ícone durante a criação ainda usam avisos de função futura. O upload após a criação funciona em Aparência. Sem aprovação para produção.

## 2026-12-13 — Verificação de novos membros

- Quatro níveis para mensagens e entrada em voz. Desativado por padrão. Básico exige e-mail confirmado, Moderado acrescenta conta com 5 minutos, Alto acrescenta permanência de 10 minutos. Troca entre níveis ativos mantém o início da exigência. Aceite das regras independente.
- Migração 20261214030000 no Preview. ECC e OpenDesign. Testes SQL de verificação e regras com rollback, 534 verificações Chromium simuladas, 16 testes de servidor e boas-vindas. Diálogo em 320, 375 e 1280 px. Pendentes auditoria de outras interações, celular físico e duas sessões reais.

## 2026-12-13 — Aceite das regras

- Publicação opcional e independente dos atalhos. Membros que entram após a ativação precisam aceitar a versão vigente para enviar mensagens e entrar na voz. Revisões preservam o início da exigência. Auditoria de publicação, desativação e aceite. Convite de voz aguarda o aceite.
- Migrações 20261214025000 e 20261214025100 no Preview. ECC e OpenDesign. Teste SQL com quatro perfis sintéticos e rollback, 531 verificações Chromium com serviços simulados, 15 testes de servidor e boas-vindas. Cartão isolado em 320, 375 e 1280 px. Pendentes celular físico, duas sessões reais e revisão de outras interações.

## 2026-12-13 — Boas-vindas da comunidade

- Mensagem opcional de até 500 caracteres, canal recomendado e links únicos conforme permissões. Entrada por convite comum ou Explorar mostra o cartão ao novo membro com mensagem configurada. Convite de voz prioriza a chamada. Reabertura pela lateral.
- Migração 20261214024000 no Preview. ECC, OpenDesign, teste SQL com rollback, 527 verificações Chromium simuladas e 13 testes incluindo o fluxo de voz isolado. Pendentes aceite de regras, requisitos de segurança, celular físico e sessões reais.

## 2026-12-13 — Configurações da comunidade

- Atalhos para regras e anúncios, acesso conforme permissão individual, gestão por manage_server e auditoria. Aceita canal compartilhado. Excluir um dos canais desativa os dois atalhos. Sem alteração da visibilidade pública.
- Migração 20261214023000 no Preview. tests/community-guide-preview.sql com rollback, 11 testes de servidor e 525 verificações Chromium com serviços simulados incluindo 360 px. ECC e OpenDesign. Pendentes boas-vindas, revisão de segurança, celular físico e duas sessões reais.

## 2026-12-13 — Avisos de eventos

- Alterações e cancelamentos para interessados e confirmados, exceto o autor. Último aviso por evento disponível por sete dias ou até a leitura. Até 50 por consulta. Limpeza de expirados em alterações e cancelamentos. Consulta periódica no app aberto, sem push com app encerrado.
- Migração 20261214022000 no Preview. tests/event-notices-preview.sql com rollback, 11 testes de servidor, três testes de alertas e 522 verificações Chromium com serviços simulados. ECC e OpenDesign. Lista isolada em 320, 375 e 1280 px. Pendentes sessões reais, celular físico e configurações da comunidade.

## 2026-12-13 — Presença em eventos

- Confirmação e cancelamento independentes do interesse. Lista de confirmados com avatares para membros do servidor. Lembrete único por evento e horário para interessados e confirmados. Saída do servidor remove a confirmação.
- Migração 20261214021200 no Preview. tests/event-attendance-preview.sql com três usuários sintéticos e rollback. ECC, OpenDesign, 11 testes server*.js e 520 verificações Chromium com serviços simulados. Lista isolada com 30 pessoas em 320, 375 e 1280 px. Pendentes avisos de alteração e cancelamento, celular físico e duas sessões reais.

## 2026-12-13 — Edição e reagendamento de eventos

- Permissão manage_events, somente eventos futuros, revisão contra gravações desatualizadas, auditoria e interesses preservados. Lembrete considera horário. Exportações ICS anteriores continuam independentes.
- Migração 20261214020200 aplicada ao Preview. tests/update-event-preview.sql com rollback. ECC, OpenDesign, 11 testes server*.js e 517 verificações Chromium com serviços simulados. Pendentes presença confirmada, lista de participantes, avisos de alterações e validação em celular físico.

## 2026-12-13 — Agenda de eventos

- Reutilizados eventos, interesse e lembretes. Formulário recusa horários passados, exclusão exige confirmação e exportação ICS gera uma cópia sem sincronização. Sem mudança de banco.
- ECC e OpenDesign. 11 testes server*.js e 515 verificações Chromium com serviços simulados. Cartão isolado em 320, 375 e 1280 px. Pendentes importação em calendário real, celular físico e presença confirmada distinta de interesse.

## 2026-12-13 — Bots de comandos

- Bots internos por canal de texto, gestão com manage_server, edição suspende e limpa histórico, intervalo de 10 segundos. Até dez bots por servidor e dez respostas recentes por bot. Sem execução de código externo.
- Migração 20261213225147 no Preview. tests/command-bots-preview.sql com rollback e usuários sintéticos. ECC e briefing OpenDesign, revisão a 375 px. Onze testes server*.js e 511 verificações Chromium Linux com serviços simulados. Pendentes Windows, celular físico e moderação com duas sessões reais.

## 2026-12-13 — Avatares e entregas no chat

- Avatar local convertido para PNG 64 px e opção de exibir entregas futuras no chat. Selo de integração, texto literal e consulta no canal ativo a cada 30 segundos. Exibição vinculada às dez últimas entregas, sem gravar mensagens pessoais.
- Migração 20261213223230 no Preview. tests/hook-chat-preview.sql com rollback. POST externo retornou 200, entrega confirmada na consulta do chat e dados sintéticos removidos. ECC, briefing OpenDesign e revisão de 375 px. Onze testes server*.js e 508 verificações Chromium Linux com serviços simulados. Pendentes Windows, celular físico e moderação em duas sessões reais.

## 2026-12-13 — Integrações de canal

- Destino privado por padrão, nome e seis ícones configuráveis. Painel de entregas no cabeçalho do canal no lugar de Tópicos ainda inativo. A troca de destino isola o histórico. Sem postagem como usuário ou execução de bot.
- Migração 20261213221834 no Preview. POST HTTP com credencial sintética retornou 200, evento confirmado e dados temporários removidos. tests/hook-routes-preview.sql com rollback para leitura restrita, troca e histórico. Onze testes server*.js e 506 verificações no Chromium Linux com serviços simulados, revisão a 375 px, ECC e briefing OpenDesign. Pendentes Windows, celular físico e moderação com duas sessões reais.

## 2026-12-13 — Integrações no Preview

- Webhooks de entrada em área administrativa privada para manage_server. Até 10 por servidor, dez últimos eventos por webhook, 1.000 caracteres e intervalo de cinco segundos. Chave exibida na criação ou troca. Sem publicação em canal ou execução de bots.
- Migração 20261213220832 aplicada ao Preview. tests/hooks-preview.sql executado com rollback sob anon e authenticated. ECC e OpenDesign verificados, briefing multiplataforma e revisão a 375 px. Onze testes server*.js e 504 verificações em Chromium Linux com serviços simulados. Pendente envio HTTP externo, Windows, celular físico e moderação com duas sessões reais.

## 2026-12-13 — Emojis e figurinhas do servidor

- Configurações e seletores do chat. Gerenciar servidor permite adicionar e excluir itens. Limites iniciais de 20 emojis e 10 figurinhas de até 128 KB cada. PNG, GIF e WebP em tabela privada. Lista por servidor sob demanda, cache de 60 segundos. Emoji por nome e figurinha por ID. Auditoria sem conteúdo binário.
- Migração 20261213215411 aplicada ao Preview. tests/server-emotes-preview.sql executado com rollback. ECC, briefing multiplataforma OpenDesign e captura de 375 px. Onze testes server*.js e 501 verificações em Chromium Linux 100% com serviços simulados, incluindo envio no chat. Pendentes celular físico, Windows e moderação em duas sessões reais.

## 2026-12-13 — Convites no Preview

- Busca por código, criador ou canal, filtro por estado e revogação de até 50 links com confirmação. Criadores identificados pela lista de membros. Até dez horários por convite desde a ativação, sem nomes dos participantes. Histórico removido com o link.
- Migração 20261213214839 aplicada ao Preview. tests/invite-admin-preview.sql executado com rollback para permissões, reentrada, limite, atomicidade e auditoria sem códigos. ECC e briefing multiplataforma OpenDesign, captura de 375 px. Onze testes server*.js e 497 verificações em Chromium Linux 100% com serviços simulados. Pendentes Windows, celular físico e moderação em duas sessões reais.

## 2026-12-13 — Registro de auditoria administrativo

- Filtros por responsável e período local inclusivo, combinados com busca e tipo de atividade. Paginação preserva filtros aplicados. Comparação de campos selecionados em novas atualizações de servidor, categorias, canais, cargos, eventos e regras de permissão. Sem reconstruir valores antigos nem copiar descrições e segredos para a comparação.
- Migração 20261213183132 aplicada ao Preview. tests/audit-comparisons-preview.sql executado com rollback. Onze testes server*.js e 491 verificações em Chromium Linux 100% com serviços simulados. Revisão ECC, briefing multiplataforma no OpenDesign e inspeção da comparação a 375 px. Permanecem pendentes Windows, celular físico e moderação com duas sessões reais.

## 2026-12-13 — Canais e categorias

- Cópia vazia por padrão ou com canais de texto e voz, configurações e permissões. Sem mensagens, convites ou sessões. Lista de canais conferida na transação. Status de herança e contagem de exceções locais, atalho por categoria para quem gerencia canais. Arrastar e setas continuam organizando dentro do grupo. Para mudar de categoria, use Configurar.
- Migração 20261213182024 aplicada ao Preview. tests/category-copy-preview.sql executado com rollback para permissões, cópia vazia e completa, auditoria, alteração da lista e sincronização isolada. ECC e briefing multiplataforma OpenDesign, revisão de captura em 375 px. Dez testes server*.js e 486 verificações em Chromium Linux a 100% com serviços simulados, sem erros de página. Windows, celular físico e moderação em duas sessões reais continuam pendentes.

## 2026-12-13 — Apelidos e cargos em lote

- Migração 20261213181027 aplicada ao Supabase Preview. Apelido local na administração, lista lateral e chat do servidor. Gerenciar servidor permite editar membros inferiores, exceto o próprio usuário e o proprietário. Perfil global preservado. Histórico individual já disponível em Moderar.
- Lotes de até 50 membros com confirmação e limpeza ao filtrar. A RPC reutiliza a validação individual em transação única. Auditoria por alteração, sem armazenar o apelido no registro. Teste tests/server-members-preview.sql executado no Preview com usuários sintéticos e rollback, inclusive permissões, isolamento, hierarquia e falha parcial.
- ECC para acessibilidade e PostgreSQL. Briefing multiplataforma do OpenDesign e revisão de captura de 375 px. Dez testes server*.js e 479 verificações no Chromium Linux 100%, serviços simulados, sem erros de página. Permanecem os testes de moderação com duas sessões reais, celular físico e Windows.

## 2026-12-13 — Membros no Preview

- Reutilizados filtros, hierarquia e ações individuais. Busca por @usuário ou nome sem acentos, filtro sem cargo adicional, contagem, data de entrada e ordenação por nome, entrada ou hierarquia. Ações em duas colunas no celular.
- ECC para acessibilidade e verificação. Briefing multiplataforma no OpenDesign e revisão das capturas de desktop e celular de 375 px. Dez testes server*.js e 468 verificações em Chromium Linux, escala 100%, serviços simulados, sem erros de página. Inclui prévia de canais do cargo base. Pendentes duas sessões reais de moderação, celular físico e Windows.

## 2026-12-13 — ECC e OpenDesign

- Execute node .codex/check-workflow.mjs ao iniciar cada sessão. Nove guias ECC verificados, SessionStart manual aprovado e consulta de projetos OpenDesign concluída com 22 ferramentas disponíveis. A ativação automática depende do cliente.
- Aplicado o guia de verificação ECC e consultado o briefing de protótipo do OpenDesign para Cargos. Planejar a mesma tarefa no desktop e no celular, com teclado e toque, preservando a rolagem independente. Revisão visual ainda pendente.

## 2026-12-13 — Cargos e permissões

- Conferidos hierarquia, setas, estilos, emoji, atribuições, regras por categoria e canal, sincronização e proteções de hierarquia existentes. A lista do editor mostra membros e a atribuição fica no perfil.
- Em Cargos, quem gerencia cargos e canais pode simular os canais carregados para @everyone e um cargo salvo. A prévia local ignora exceções pessoais e silenciamentos. Não altera autorização nem mostra mensagens.
- Revisão com guias ECC e referência visual local. OpenDesign não confirmado nesta sessão. Nove testes server*.js passaram. Pendente executar smoke.js com Chromium funcional, validar em celular e desktop e concluir moderação com duas sessões antes de produção.

## 2026-12-13 — Auditoria da central

- Corrigidas a recuperação do formulário após falha, a navegação de volta na fila e a exibição dos recursos da equipe.
- Dez cenários SQL executados no Preview com rollback após todas as migrações. [Escopo e validação com duas sessões](docs/auditoria-moderacao.md).

## 2026-12-13 — Infrações do AutoMod no Preview

- Central com busca, filtros, resultados, contagem de tentativas e evidência textual recolhida. Janela de 30 dias e remoção física no próximo bloqueio.
- Migração 20261213170841 aplicada no Supabase Preview. Testes transacionais com rollback para acesso de moderador, canal privado, múltiplas regras, edições e progressão. Sem alteração de Edge Functions ou produção.
- Revisão pelos padrões da central, guias ECC e captura de 360 px. Teste local em Chromium Linux 100% com serviços simulados. Acompanhar Windows e Vercel pelo commit.

## 2026-12-13 — Reincidência do AutoMod no Preview

- Após falhas intermitentes no salvamento de descrição do canal e do nome de regra, o foco inicial passou a ser síncrono. Testes adicionais conferem valores antes de salvar. Revalidar Chrome e Edge nas três escalas.
- Chromium Linux 125% passou 453 verificações. No Chrome Windows a medição de reação retornou altura zero durante atualização do chat. O teste agora localiza e mede os elementos juntos, preservando as tolerâncias.

- O proprietário pode ativar advertências por bloqueios em 24 horas. Silenciamento pela configuração progressiva, banimento somente manual. Rascunhos preservados em bloqueios.
- Migração 20261213164220 registrada e verificada no Supabase Preview. Testes com rollback cobrem reenvios, expiração, edição, auditoria, permissões, silenciamento e ausência de banimento automático. Nenhuma alteração nas Edge Functions ou produção.
- Revisão pelos padrões da central e guias ECC. Validação com serviços simulados em Chromium no Linux a 100%. Verificar Vercel e Windows no commit.

## 2026-12-13 — AutoMod avançado no Preview

- Regras para termos, domínios permitidos ou bloqueados, canais, cargos e isenções. Ações administrativas auditadas. Nenhuma regra ativada por padrão.
- Migração 20261213140724 aplicada no Preview. Testes transacionais com rollback para filtros, edições, permissões, pausa, conflito de versão e coexistência com a proteção automática. Sem mudanças nas Edge Functions ou na produção.
- Guias ECC e padrões da central do Shiqi. Captura em 360 px e Chromium Linux a 100% com serviços simulados. Verificar Windows e Vercel pelo commit.

## 2026-12-13 — Estatísticas de moderação no Preview

- Gráficos diários, tabela, atividade da equipe e filtros de 7, 30 e 90 dias pelo horário de Brasília. Acesso com moderação e auditoria.
- Migração 20261213135318 aplicada e testada no Supabase Preview com rollback. Verificados períodos, isolamento, permissões e ausência de conteúdo privado. Sem mudanças em Edge Functions ou produção.
- Guias ECC e padrões de painel do OpenDesign já usados na central. Captura de 360 px e testes no Chromium Linux a 100% com serviços simulados. Verificar Windows e Vercel pelo commit.

## 2026-12-13 — Avisos de moderação no Preview

- Avatar, contador de não lidos, histórico dos 30 avisos recentes, atalhos para denúncias e penalidades. Sinais sem conteúdo, autorização no banco e recuperação ao voltar à tela.
- Migração 20261213131906 aplicada e verificada no Supabase Preview. Contas sintéticas com rollback e verificação de RLS sob o papel authenticated. Nenhuma Edge Function alterada.
- Revisão com guias ECC e padrões da central já construída com referências do OpenDesign. Testes de contrato e Chromium Linux a 100% com serviços e WebSocket simulados. Acompanhar Chrome e Edge no Windows e Vercel pelo commit.

## 2026-12-13 — Recursos de penalidades no Preview

- Pedidos fora do servidor pelo menu do usuário. Análise e resposta individual na central, com hierarquia e uma decisão por pedido. Revogação vinculada à sanção original.
- Migração 20261213125209 aplicada ao Preview. Testes transacionais com contas sintéticas e rollback aprovados para as três medidas, contagem progressiva, duplicidade e novo banimento. Sem alterações nas Edge Functions ou na produção.
- Revisão com guias ECC e padrões de painel do OpenDesign. Contratos e testes de interface em Chromium Linux a 100% com serviços simulados. Conferir a matriz Windows e a Vercel pelo commit.

## 2026-12-13 — Punições progressivas no Preview

- Configuração exclusiva do proprietário. Limites inicialmente desativados. Janela de 7, 30 ou 90 dias. Confirmação da consequência e revalidação no banco.
- Migração 20261213124001 aplicada ao Preview. Testes transacionais com rollback para advertência, silenciamento, banimento, confirmação obsoleta e permissões. Sem alterações de Edge Functions ou produção.
- Revisão com guias ECC e padrões de painel do OpenDesign. Testes de contrato e navegador com serviços simulados no Chromium Linux a 100%. Acompanhar Windows e Vercel no commit.

## 2026-12-13 — Denúncias de mensagens no Preview

- Denúncia pelo menu da mensagem, fila paginada, evidência textual, moderação e decisões justificadas. Anexos não são copiados. Sem revisor elegível, a denúncia permanece pendente.
- Migração 20261213122404 aplicada ao Preview. Teste transacional com rollback aprovado. Nenhuma Edge Function alterada.
- Revisão com referências do OpenDesign e guias ECC, captura móvel de 360 px, 426 verificações em Chromium Linux a 100% com serviços simulados e 21 contratos aprovados. Verificar Windows e Vercel pelo commit.

## 2026-12-13 — Central de moderação no Preview

- Menu e configurações do servidor com busca, filtros de silenciados e advertidos, histórico e medidas individuais. Atualização após retorno e expiração.
- Migração 20261213120519 aplicada no Supabase de Preview. Testes transacionais com rollback passaram para hierarquia, isolamento, sigilo dos motivos, expiração e remoção. Sem alterações em produção.
- Revisão com guias ECC, referências de painel do OpenDesign e captura móvel. Chromium no Linux em escala 100% com serviços simulados e testes de contrato. Acompanhar a matriz Windows do commit.

## 2026-12-13 — Proteção automática de servidores no Preview

- Filtros de repetição, menções, links de novos membros e picos de entrada. Pausa de 15 minutos com retomada antecipada e auditoria.
- Migração 20261213114949 aplicada somente no Preview. Testes transacionais com contas sintéticas passaram. Revisão com ECC e OpenDesign. Acompanhar testes de interface no Windows pelo GitHub Actions.

## 2026-12-13 — Cargos e moderação no Preview

- Duplicação, paletas e membros do cargo. Advertência e silenciamento com permissão própria, histórico pessoal e auditoria.
- Migração 20261213112325 aplicada ao Preview com testes transacionais de contas sintéticas. Revisão com ECC, referências do OpenDesign e capturas do navegador. Validar a matriz Windows pelo GitHub Actions.

## 2026-12-13 — Ferramentas administrativas e engrenagens de canais e categorias no Preview

- Revisão com ECC e comparação de capturas no OpenDesign. Cargos, permissões, membros, banimentos e auditoria receberam ajustes de leitura, botões e rolagem. As ações de cargo ficam na segunda linha em telas pequenas.
- Engrenagens permitem configurar identidade, categoria, acesso privado, exceções, sincronização, modo lento e lotação. Ordenação dentro do grupo por arraste ou setas. Cópia das configurações e exclusão com confirmação do nome.
- Migração 20261213030103 aplicada apenas no banco de Preview. Testes de integração com contas fictícias e rollback cobrem restrição de acesso, cópia, sincronização, movimento, exclusão, intervalo entre mensagens e capacidade de voz. Produção preservada.
- No Chromium local em Linux, 408 verificações com serviços simulados e 21 testes de contrato passaram. Acompanhar Chrome e Edge no Windows e PostgreSQL pelo GitHub Actions do commit.

## 2026-12-12 — Configurações, imagens, convites e propriedade no Preview

- Layout revisado com ECC e OpenDesign. Novas seções de navegação, cartão de prévia e controles de upload. A política de imagens agora permite prévias locais com blob nas duas configurações da Vercel.
- Migração 20261213023324 aplicada somente em Testes Shiqi. Consulta e revogação de convites, troca de proprietário e histórico validados com dados sintéticos e rollback. Sem ações sobre servidores de usuários.
- Chromium local no Linux passou nas 391 verificações com serviços simulados, incluindo decodificação e cinco larguras. Conferir o resultado da matriz Windows e da integração PostgreSQL no GitHub Actions deste commit.

## 2026-12-12 — Administração do servidor no Preview

- Corrigidos o vínculo do nome na exclusão e a validação de quantidade e tamanho de características e jogos. Exclusão testada apenas com dados simulados.
- Adicionados pesquisa e filtro por cargo em Membros, acesso a permissões por canal e categoria, Cargos, Registro de auditoria e Banimentos com pesquisa e confirmação de desbanimento. O rascunho é preservado ao fechar ferramentas.
- Revisão conforme ECC e comparação no OpenDesign das telas de computador e celular. Ajustada a altura do seletor de cargo.
- Chromium local no Linux com serviços simulados passou nas 348 verificações, sem erros de página. Os 21 testes de contrato passaram. A matriz Windows é executada pelo GitHub Actions no push do Preview.
- Esta etapa de integração dos editores não alterou o banco nem a produção.

## Roteiro de desenvolvimento autorizado — 2026-12-08

- [x] **1. Aparência:** concluída na PR #64, integrada à `main` pelo merge commit `ad50008f5c053e81479ba39c0c378b1fc82ecc3f`; tema e sincronização isolados por conta/dispositivo, com preservação da escolha local e sincronização controlada entre dispositivos.
- [x] **2. Acessibilidade:** concluída na PR #65, integrada à `main` pelo merge commit `2235e3d3e7ea86dd991eb15711961f8793fbabaa`; alto contraste, densidade lateral funcional, sincronização em tempo real de movimento reduzido, leitura de mensagens por voz e descrições corrigidas. CI, smoke browser, contratos e PostgreSQL aprovados. Teste manual com leitor de tela real permanece na validação geral.
- [x] **3. Alinhamento e apresentação do chat:** base implementada e validada pela PR #49; reabrir somente para corrigir lacunas encontradas na auditoria.
- [x] **4. Web Push:** PR #66 integrada à `main` pelo merge commit `8c0f72de6210f8cc5360cf68b3aed17e149f1612`; CI, smoke, Edge Function type-check e PostgreSQL aprovados. Ativação ainda depende dos secrets VAPID, aplicação da migration e publicação da Edge Function/site, sem execução nesta etapa.
- [x] **5. Filtros de conteúdo:** PR #67 integrada à `main` pelo merge commit `5c41ab4d4ff025ed3cb0ccb0f4fd2abc6f451f94`; classificação manual de anexos, opções mostrar/borrar/bloquear por categoria e contexto, proteção etária no cliente e no banco, filtro local de spam sem serviço pago. CI, smoke/browser, contratos e PostgreSQL aprovados. A migration ainda não foi aplicada ao Supabase; sem publicação de produção.
- [x] **6. Presentes e GIFs:** PR #69 integrada à `main` pelo merge commit `62068d85bcc12da174bef076b8c8fa78f99a3892` (inventário, caixa de presentes e seletor GIPHY); PR #70 integrada pelo merge commit `ab6ac7c420384b0f35f26c261737adb5c181d202` (CSP do CDN GIPHY nos dois arquivos Vercel, origem CORS de produção e atalho de presente do chat para a Loja). O inventário lista presentes após pagamento aprovado; a entrega é automática no inventário. O seletor oferece busca/tendências GIPHY, classificação PG-13, validação do CDN, atribuição e respeito à preferência de animação. CI, smoke/browser, contratos e Deno type-check aprovados. Ativação pendente: adicionar secret `GIPHY_API_KEY`, publicar Edge Function `gif-search` com JWT obrigatório e republicar `mercadopago` para disponibilizar a caixa de presentes. Nenhum deploy foi feito.
- [ ] **7. Integrações externas:** estrutura segura implementada; Steam OpenID 2.0 conectado e validado manualmente pelo usuário no Preview em 2026-12-10. No Preview, o cartão de perfil agora consulta e exibe identidades externas (Steam/Twitch/Spotify/YouTube) respeitando `profile_share`, com links HTTPS permitidos e abertura em nova aba. Pendente: validação visual/funcional do cartão; conexão real de Twitch, Spotify e YouTube; concluir as demais integrações.
- [ ] **8. Validação geral:** executar testes integrados e funcionais de ponta a ponta, registrando o que exige contas reais.

---

## Entrega em andamento — editor de perfil horizontal no celular (2026-12-10)

- [x] Confirmado que o editor já possui três áreas funcionais: opções de edição, prévia do perfil e mural (widgets/atividade/lista de desejos).
- [x] Implementada navegação horizontal por deslize entre Editar, Prévia e Mural apenas em telas de até 640px; desktop e tablets preservam o layout existente.
- [x] Adicionada navegação acessível por botões, indicador da página atual e preservação da posição horizontal durante atualizações.
- [x] Código enviado à branch preview/isolated-paralelo; deployment Vercel dpl_HZsyRtDqthNbMxSPLbVh42iZesj8 READY e alias estável apontando para ele.
- [ ] Smoke test/CI do commit dde1a8098b132068faf08ac4ce9d258f0a3228ea (run #433) ainda pendente; validação visual humana no celular também pendente.
- **Correção Steam implementada e publicada no Preview:** o retorno OAuth agora é processado automaticamente após `loadWorld` carregar a identidade autenticada, sem depender da tela Apps conectados. A validação do ID da conta no cliente e o vínculo/uso único do ticket no servidor foram preservados. Adicionado smoke test com callback simulado para confirmar automaticamente e remover o ticket da URL. A primeira CI identificou uma expectativa desatualizada no contrato OAuth (formato antigo do redirecionamento); teste atualizado para exigir a origem permitida e o ID da conta vinculada. Segunda execução CI #441 está pendente. Frontend Vercel deployment `dpl_BzeC4BSUT2ahst1uvfU1bGiFu6SF` READY e alias estável atualizado. O ticket antigo expirou e não pode ser reaproveitado; precisa iniciar uma nova conexão Steam para validar o fluxo corrigido.
- **Produção:** nenhuma alteração, merge ou deploy.
- **Produção:** nenhuma alteração, merge ou deploy.

## Configurações do servidor em página inteira (2026-12-10)

- [x] Auditoria da navegação atual, das abas e do sistema de preferências de tema; reutilizadas as referências visuais obrigatórias e a folha compartilhada `site/shiqi-theme.css`.
- [x] Configurações do servidor convertidas em página inteira. O estado do servidor/canal permanece na memória; ao fechar ou salvar, a tela anterior é renderizada novamente e as posições de rolagem e foco elegíveis são restauradas.
- [x] Identidade Shiqi aplicada ao cabeçalho, navegação, conteúdo, prévia, formulários, cartões de upload, controles de cor e rodapé de todas as abas gerais, com layout responsivo e áreas de rolagem independentes.
- [x] Após o primeiro smoke apontar que a asserção da Steam ainda procurava o link antigo sempre visível, o teste foi atualizado para a experiência compacta atual: ícone recolhido, toque revela nome de até cinco caracteres e link seguro, segundo toque recolhe novamente.
- [x] A pedido do usuário em 2026-12-12, o recurso Liquid Glass foi removido: controle, preferência padrão, classe de ativação, estilos exclusivos e verificações exclusivas no smoke. As configurações do servidor e os demais estilos compartilhados foram preservados.
- [ ] Reexecutar smoke/CI após a remoção e conferir o Preview em desktop e celular; não declarar validado até o resultado real.
- **Produção:** nenhuma alteração, merge ou deploy autorizado.

## Em andamento agora — popovers de áudio sobre a área do chat (2026-12-11)

- [x] Causa corrigida sem alterar a direção: a regra geral `.x .pop` aplicava `overflow-x:hidden`, recortando o submenu absoluto que deveria abrir para a direita sobre o chat.
- [x] Removida a alteração incorreta que colocava o submenu em `position:static` (e o empilhava verticalmente). O popover de áudio preserva a posição original acima da barra inferior; o submenu continua absoluto à direita. O recorte horizontal foi removido somente nos popovers de áudio, mantendo rolagem própria na lista de dispositivos.
- [x] Camada do painel lateral fica acima da área principal sem deslocar o menu; smoke atualizado para verificar posição original, abertura à direita e ausência de recorte.
- [ ] Aguardar CI e Preview do commit `b6696adc911d191e1638737f939f39a60720f77d`; teste visual no dispositivo do usuário permanece pendente. Produção intocada.

## Em andamento agora — alinhamento do menu do servidor e domínio shiqi.gg (2026-12-10)

- [x] Corrigido `.smenu .pi`: textos alinhados à esquerda ao lado dos ícones; o ícone de convidar permanece no extremo direito.
- [ ] CI/smoke: run #457 (`90e483f6c280c873bf917af87e08a12cf70d2a4c`) em andamento; run #458 (`cab0fa3a3203f0311e988771dd809ffe49d6f955`) pendente. Frontend Preview deployment `dpl_5ZLc6gRrtHFe8wdKF8VHcS3NoGJi` READY; alias estável da branch atualizado. Falta conferir visualmente no celular.
- [x] Auditoria Vercel `shiqi.gg`: domínio externo já adicionado ao projeto e `verified: true`, mas DNS retorna `misconfigured: true`; nameservers atuais `b3.share-dns.net` e `a3.share-dns.com`, sem DNS Zone na Vercel. Disponibilidade de compra retornou `false` (já registrado/indisponível). Domínio está associado sem `gitBranch`, portanto a associação é padrão do projeto e não foi alterada. Valores Vercel recomendados: A `@` → `216.198.79.1` (alternativa `64.29.17.1` ou `76.76.21.21`), CNAME `www` → `459d5dd4f98e02cc.vercel-dns-017.com.`. Aguardando confirmação do usuário sobre o painel DNS/registrador antes de qualquer modificação.

## Em andamento agora — apresentação compacta das contas conectadas (2026-12-10)

- [x] Implementada a apresentação compacta: ícones em quadrados com cantos arredondados; a Steam usa um SVG quadrado dedicado em azul com o símbolo branco; o toque revela somente os primeiros cinco caracteres e a seta; o nome abre o perfil externo. Apenas um serviço fica expandido por vez e o nome completo permanece disponível no título/descrição acessível.
- [ ] Aguardar o smoke/CI do commit `aa709613af3a4c7ef67395984ed064c8ab9bab45` (nova execução CI pendente) e conferir visualmente no Preview em celular e desktop. Frontend Vercel `dpl_AowJqbaEYGtaw7rDngEmvPCzvvd2` está READY no target Preview; alias estável da branch permanece ativo. Alterações exclusivamente na branch `preview/isolated-paralelo`.

## Entrega em andamento — contas conectadas no cartão de perfil (2026-12-10)

- [x] Usuário confirmou que Steam OpenID funciona ponta a ponta no celular: abre Steam, autentica, retorna por callback e mantém a mesma conta Shiqi.
- [x] Migration `20261210150700_external_profiles_public_view.sql` criada e aplicada somente no Supabase Preview. RPC `public.external_profiles(uuid[])` retorna apenas nome, provedor, avatar, URL pública e data de conexão; nunca retorna tokens. Respeita a mesma regra `profile_share` e a exigência de perfil ativo/servidor compartilhado usada pelo `profiles_full`.
- [x] Cartão de perfil consulta as integrações permitidas e apresenta ícones oficiais, nome externo e indicador ↗; links aceitos apenas em HTTPS e domínios oficiais por provedor, com `target=_blank` e `rel=noopener noreferrer`.
- [x] Steam: callback busca nome público/avatar pelo XML público da Steam sem exigir API key. A ação de listagem atualiza conexões antigas cujo nome ainda era `Steam <SteamID64>`.
- [x] Edge Function `external-oauth` publicada no Supabase Preview, versão 12 ACTIVE.
- [x] Frontend Preview: deployments Vercel READY; alias estável do Preview atualizado para o deployment mais recente da branch.
- [ ] Executar `node tests/smoke.js`/CI no ambiente de desenvolvimento; o teste automatizado foi atualizado para cobrir o cartão Steam, mas ainda não foi executado nesta sessão.
- [ ] Usuário validar no celular o cartão de perfil, nome Steam e abertura do link externo.
- **Produção:** nenhuma alteração, merge ou deploy foi feito.

## Entrega em andamento — expansão do cartão de perfil (2026-12-10)

- [x] Modal do cartão expandido verticalmente, mantendo a largura atual e rolagem interna independente, com cabeçalho e ações preservados.
- [x] Bio renderiza links HTTPS clicáveis com validação de protocolo e abertura segura em nova aba.
- [x] Área visual de aplicativos conectados com estado de carregamento e estado vazio para o próprio perfil; Steam coberta por smoke test.
- [x] Área de insígnias adicionada como estrutura vazia, sem inventar conquistas.
- [ ] Executar smoke/CI e conferir o resultado visual no Preview em celular e desktop.
- [ ] Investigar e corrigir eventual retorno vazio da RPC de contas conectadas no perfil real do usuário.
- [ ] Implementar catálogo e concessão real de insígnias após definir quais ações/conquistas da Shiqi devem gerar cada distintivo.
- **Produção:** nenhuma alteração, merge ou deploy.

---

## Auditoria de continuidade — 2026-12-07

- [x] PR #43, #44 e #45 integradas à `main`; PR #44 aplicada no Supabase e PR #45 publicada na Vercel. A Central da Família ainda precisa de teste funcional com duas contas reais.
- [x] Edge Function `mercadopago`: versão 12, estado `ACTIVE`, `verify_jwt=false`; confirmada no projeto Supabase de produção. Isso confirma a versão publicada, não substitui o teste funcional Sandbox do checkout.
- [x] Inventário atual de migrations: 53 arquivos ativos locais e 53 registros remotos. Foi encontrada uma única divergência de timestamp: o arquivo local da Central da Família usava `20261206160000`, enquanto o histórico remoto registrou a aplicação como `20261207213907`. A branch `chore/reconcile-family-migration-version` renomeia o arquivo para alinhar o prefixo local ao registro remoto; não altera SQL nem executa comandos no banco.
- [ ] Após merge da correção de nome, confirmar correspondência exata 53/53 por versão e executar `supabase migration list --remote` com CLI em ambiente de desenvolvimento.
- [ ] Executar `supabase db reset` somente em banco local descartável e conferir schema/testes antes de liberar qualquer operação de sincronização.
- [ ] Validar checkout de assinatura exclusivamente no Sandbox com comprador de teste e sessão autenticada do Shiqi. Não iniciar cobrança real.
- [ ] Validar Family Center com duas contas reais (adulto e adolescente) e autenticação AAL2; não expor dados de mensagens/atividade.
- [ ] Notificações: a PR #45 cobre permissão e notificação de teste em primeiro plano. Web Push/background delivery ainda não existe; requer service worker, assinatura push, entrega server-side e gestão segura das chaves.
- [ ] Testes funcionais reais pendentes: autenticação/MFA, DMs e anexos, voz/SFU, pagamentos Sandbox e conferência visual da loja Marvel Rivals.
- [ ] Revisar e encerrar PRs antigos que foram superados por entregas posteriores (#40, #29 e #31), após conferir diffs e histórico; não mesclar versões duplicadas.

## Situação consolidada em 03/12/2026

### Repositório, publicação e infraestrutura
- Repositório: `steamconnectalex-collab/square`; a `main` é a linha principal.
- Domínio oficial: `https://shiqi.com.br`; Vercel project `square-chat`; Supabase principal `square` (`vjkqyqdabypdylhoupha`).
- O deploy Vercel de produção associado ao commit `a48d3523fea494ffc4a8e835a2be14a9460ce05d` está `READY` e inclui aliases `shiqi.com.br` e `www.shiqi.com.br`. Esse deploy comprova o frontend daquele commit; não comprova publicação de Edge Functions.
- Preferência vigente: evitar novos trabalhos que dependam de Railway por limite/custo. Priorizar GitHub Actions, Vercel e Supabase.
- O workflow `.github/workflows/site-smoke.yml` executa smoke/contratos no GitHub Actions, sem depender da Vercel ou Railway. Sempre conferir a execução específica do commit em análise.

### Mercado Pago — código integrado à main
- PR #19 (`fix/mercadopago-test-payer-subscribe-button`): comprador Sandbox dedicado e botão Inscrever-se preservado durante requisição.
- PR #20 (`feat/auto-create-mercadopago-sandbox-buyer`): criação/reutilização automática de usuário comprador de teste; persiste somente ID/e-mail em tabela restrita, não senha.
- PR #21 (`fix/mercadopago-test-user-endpoint-and-button`): endpoint documentado `POST /users/test` e campo `description`.
- PR #25 (`fix/unique-active-subscription-per-user`): índice único parcial impede múltiplas assinaturas pendentes/autorizadas/pausadas por usuário; migration aplicada e índice confirmado no Supabase principal.
- PR #26 (`fix/mercadopago-webhook-atomic-claim`): webhook concorrente seguro, claim/lease atômico por evento, deduplicação e retomada após falha/expiração; RPC restrita a `service_role`.
- PR #27 (`fix/mercadopago-simulator-404`): evento assinado cujo recurso referenciado retorna 404 definitivo é concluído como ignorado; demais erros preservam retry; não concede plano nem entrega item.
- Todos os PRs acima foram mesclados em `main`. PRs #19–#21 tratam Sandbox e identidade de teste; não significam habilitação de pagamentos reais.
- **Pendente crítico:** confirmar que a Edge Function `mercadopago` publicada no Supabase contém as mudanças dos PRs #26 e #27. Merge de código e deploy da Vercel não publicam automaticamente Edge Functions. Não declarar o backend Mercado Pago integralmente atualizado antes dessa verificação.
- Credenciais de teste `MERCADOPAGO_ACCESS_TOKEN_TEST` e `MERCADOPAGO_WEBHOOK_SECRET_TEST` foram configuradas pelo usuário no Supabase. Nunca registrar seus valores em arquivos.
- Não iniciar cobrança real nem trocar credenciais para live sem pedido explícito e validação integral.

### Banco, segurança e configurações
- PR #23 (`fix/settings-account-save-isolation`) foi mesclado: snapshots de preferências associados ao UID, cancelamento de gravações pendentes ao trocar conta/fazer logout e proteção contra respostas atrasadas de leitura sobrescreverem a conta atual. O teste de fumaça cobre logout antes do salvamento agendado.
- PR #24 (`fix/database-fk-indexes-rate-hits-pk`) foi mesclado: índices para 11 FKs e chave primária identity em `public.rate_hits`; migration aplicada ao Supabase principal e `rate_hits_pkey` verificada.
- PR #25 também protege a unicidade de assinatura aberta por usuário; migration aplicada e índice verificado.
- As correções de privacidade de DMs pendentes e transparência da tela Atividades já estão registradas acima no histórico. Não reintroduzir compartilhamento de atividade sem integração real nem enfraquecer RLS/grants.
- Proteção nativa contra senhas vazadas no Supabase permanece pendente por requisito de plano; não fazer upgrade sem autorização.

### Administração e antifraude
- PR #28 (`Build Shiqi exclusive antifraud review dashboard`) foi mesclado: histórico cronológico de pagamentos, alertas de prazo administrativo excedido, detalhes de auditoria e consulta de eventos limitada às solicitações carregadas.
- PR #30 (`Move Shiqi administration into private in-app modal`) foi mesclado: administração integrada ao app autenticado em modal; remove páginas administrativas independentes e redireciona rotas antigas para `/app`. A URL/botão não substitui autorização; backend valida a conta proprietária.
- PR #32 (`Redesign Shiqi administration dashboard and add signup origin analytics`) foi mesclado: modal administrativo escuro e responsivo, abas Visão geral/Antifraude/Origem dos usuários; origem declarada opcionalmente no cadastro, contadores agregados sem IP/coordenadas e leitura administrativa protegida. Dados históricos não são retroativos.
- Regra de produto: toda decisão antifraude é exclusiva do administrador e inegociável. Não criar recurso jurídico separado ou exceção automática. Reembolso financeiro só é iniciado depois de aprovação.

### Loja de jogos — Marvel Rivals
- PR #34 foi mesclado em 03/12/2026 (merge commit `a48d3523fea494ffc4a8e835a2be14a9460ce05d`); PR #33, duplicado/alternativo, foi fechado sem merge.
- Página Loja > Lojas do jogo > Marvel Rivals reconstruída com banner panorâmico, 34 recortes de itens da captura de referência, grade de quatro colunas, filtros New/Hot/Todos e responsividade.
- Smoke tests cobrem 34 cards, atlas AVIF, banner, grade e ausência de cards genéricos. GitHub CI e Site smoke tests foram aprovados antes do merge; Vercel production deployment do merge ficou READY.
- Nomes/preços reproduzem a captura enviada, não consulta atual ao parceiro. Nenhum checkout/cobrança foi ativado.
- **Pendente:** conferência visual humana em `shiqi.com.br` (Loja → Lojas do jogo → Marvel Rivals).

### Outras regras de produto vigentes
- Itens comprados na loja podem ser equipados e permanecem permanentemente mesmo sem Turbo/Turbo Basic; assinatura não libera automaticamente todo o catálogo.
- Turbo Basic: R$ 8,90 mensal / R$ 89,90 anual. Turbo: R$ 24,99 mensal / R$ 249,99 anual.
- Resend é o canal preferido para e-mails transacionais. O usuário desativou as sete notificações de e-mail do Supabase para evitar mensagens duplicadas; não reativar sem pedido.
- Upload de imagem de perfil foi aprovado com limite de 15 MB.
- 2FA com Google Authenticator foi testado e aprovado pelo usuário em duas contas; não assumir que todos os demais fluxos de autenticação foram validados.

### Registro das entregas recentes
- [x] 2026-12-03 — PRs #24, #25, #26 e #27 integrados à main; migrations #24/#25 verificadas no Supabase; correções de concorrência/idempotência e simulador Mercado Pago integradas no código.
- [x] 2026-12-03 — PR #28 integrado: central de análise antifraude com histórico e trilha de auditoria.
- [x] 2026-12-03 — PR #30 integrado: central administrativa movida para modal dentro do app autenticado.
- [x] 2026-12-03 — PR #32 integrado: redesign administrativo e analytics agregado de origem dos cadastros.
- [x] 2026-12-03 — PR #34 integrado e publicado na Vercel: loja Marvel Rivals baseada na captura; deployment `dpl_CETWh4YxACuQFt5Go7Z42XShHVdr` READY.
- [x] 2026-12-04 — Correção do checkout de assinatura integrada pelo PR #36 (`14348046`) e publicada no Supabase: Edge Function `mercadopago` v12, `ACTIVE`, `verify_jwt=false`; código publicado conferido byte a byte com a `main`, usando exclusivamente `MERCADOPAGO_ACCESS_TOKEN_TEST`. O fluxo real com comprador Sandbox ainda precisa de validação funcional; nenhuma cobrança real foi iniciada.
- [x] 2026-12-04 — Inventário somente de leitura do histórico de migrations (46 arquivos locais × 51 registros remotos) documentado em `docs/MIGRATION_RECONCILIATION.md`; nenhum SQL remoto foi executado.
- [ ] 2026-12-03 — Conferência visual humana da loja Marvel Rivals em produção e testes funcionais ponta a ponta restantes.

---

## Consolidação da produção (02/12/2026)

- A `main` passa a ser a linha permanente, com `square-chat` na Vercel e o Supabase `square` em produção.
- O tema aprovado do paralelo foi aplicado sobre os componentes da `main`; as quatro referências estão em [design/reference](design/reference). A configuração web aponta para os serviços de produção nos domínios oficiais.
- Valide localmente com os testes simulados. Preserve os testes, as migrações e os fluxos atuais de Auth, SFU e cobrança. O histórico abaixo registra as decisões anteriores à consolidação.
- O desligamento de recursos de teste ocorre após conferir a publicação e confirmar os recursos a excluir, incluindo dependências e dados existentes.

## Prioridades imediatas — 2026-12-04

### A — Reconciliação do histórico de migrations

- [x] Inventário somente de leitura: 46 arquivos SQL locais antigos e 51 registros no histórico remoto.
- [x] Recuperado o SQL original dos 51 registros diretamente de `supabase_migrations.schema_migrations.statements` (51/51 preenchidos; um bloco SQL por migration).
- [x] Reconstruídos 51 arquivos ativos em `supabase/migrations/` usando os 14 dígitos da versão remota como prefixo; versões únicas e alinhadas 51/51.
- [x] Os 46 arquivos locais anteriores foram preservados em `docs/archive/supabase-migrations-before-recovery/`; o arquivo `0027_restringir_execucao_aal2.sql`, exclusivo do projeto paralelo, ficou somente no arquivo histórico.
- [ ] Confirmar com `supabase migration list --remote` em checkout com Supabase CLI e validar `db reset` apenas em banco local descartável antes do próximo push.
- **Segurança:** nenhuma migration, DDL ou registro de histórico foi alterado no Supabase de produção. Não executar `db push` nem `migration repair` até concluir a validação local/CLI.
### B — Checkout de assinatura Mercado Pago (Sandbox)

- [x] Confirmado que a Edge Function publicada v11 usava `sandbox_init_point` incorretamente no endpoint `POST /preapproval`.
- [x] Corrigido e integrado pelo PR #36: a assinatura usa `init_point` e valida HTTPS, domínio oficial, rota `/subscriptions/checkout`, ausência de credenciais na URL e correspondência do `preapproval_id`.
- [x] Teste de contrato atualizado; checkout de itens da loja permanece inalterado.
- [x] Edge Function `mercadopago` publicada como versão 12; status `ACTIVE`, `verify_jwt=false`, código ativo idêntico à `main` e token exclusivamente `MERCADOPAGO_ACCESS_TOKEN_TEST`.
- [x] Confirmado que existe um comprador Sandbox em `billing_test_accounts`; a função usa esse e-mail automaticamente quando `MERCADOPAGO_TEST_PAYER_EMAIL` não está definido. A variável é apenas uma substituição opcional, não um bloqueio.
- [ ] Validar o botão de assinatura ponta a ponta com comprador e uma sessão autenticada do Shiqi. A senha do comprador fica no painel do Mercado Pago Developers e não é armazenada no banco; nenhuma cobrança real deve ser iniciada.

## Em andamento agora (2026-12-10)

- [x] **Cartão do próprio perfil:** no menu do usuário no canto inferior esquerdo, o avatar interno agora é clicável e abre o próprio cartão (incluindo as conexões externas). O primeiro toque continua abrindo o menu normalmente; o segundo toque no avatar dentro do menu abre o cartão.
- [x] **Perfil próprio nas mensagens:** os nomes e avatares de autores já usam a ação de perfil com o ID do autor; como `findPerson(myId())` resolve para `A.me`, o clique no próprio nome/avatares das mensagens abre o mesmo cartão. Incluído teste automatizado do acesso pelo menu.
- [ ] Executar smoke/CI e validar no Preview em celular e desktop. Nenhuma alteração na produção.
## Em andamento agora (2026-12-08)
- [~] **Integrações externas — arquitetura OAuth segura:** branch `feat/secure-external-oauth-foundation`. Primeira implementação criada: migration com tabelas isoladas por RLS e privilégios apenas para `service_role`, consumo atômico de state de uso único, Edge Function com validação de sessão no servidor, PKCE S256 para Spotify/YouTube, Steam OpenID verificado no endpoint oficial, criptografia AES-256-GCM dos tokens e tela inicial de conexão/desconexão. Nenhuma credencial cadastrada, migration aplicada, conta conectada ou integração ativada. Pendente: revisão de segurança, completar/validar fluxo e refresh/revogação, testes Deno/contratos/CI e PR. Só depois de arquitetura aprovada começa cadastro de credenciais.
- [x] **Filtros de conteúdo:** PR #67 integrada pelo merge commit `5c41ab4d4ff025ed3cb0ccb0f4fd2abc6f451f94`; CI `Shiqi CI` e `Site smoke tests` aprovados no commit `5afba2c5e35b7243f6bd75a314be51d8dbba2041`. O estado de Vercel do preview foi aprovado; nenhuma publicação manual em produção, aplicação de migration ou deploy Supabase foi feita.


- [x] **Configurações de servidor — permissão `view_audit_log` no editor de cargos concluída:** PR #62 integrada à `main` (merge commit `bd0cb57063533d9b16ef6c372be6047f0dcde94b`). Editor libera a permissão conforme a autoridade do ator, remove o aviso obsoleto e explica sua finalidade. Shiqi CI e Site smoke tests aprovados, incluindo testes de navegador e integração PostgreSQL. Nenhuma migration, alteração no Supabase ou deploy manual foi executado.
- [x] **Aparência — sincronização de tema:** PR #64 integrada à `main` pelo merge commit `ad50008f5c053e81479ba39c0c378b1fc82ecc3f`. CI `Shiqi CI` e `Site smoke tests` aprovados no commit `9cd8ce1b974442293ce23448be784eb71b1b3829` (runs `48128922348` e `48128922557`); nenhum deploy manual, migration ou alteração no Supabase.
- [x] **Acessibilidade:** PR #65 integrada à `main` pelo merge commit `2235e3d3e7ea86dd991eb15711961f8793fbabaa`; CI `Shiqi CI` e `Site smoke tests` aprovados no commit `1e2b6340207bb18294df5c358bcdd8ef53c465ba` (runs `48130716407` e `48130716282`). Check Vercel limitado por `build-rate-limit`; sem deploy manual, migration ou alteração no Supabase.

- [x] 2026-12-06 — **Confiabilidade de desativação/exclusão de conta:** PR #42 integrado à `main` (commit `34fed2f`), com revogação de sessões antes da desativação e limpeza recursiva/loteada do Storage antes da limpeza relacional. CI aprovado e deploy Vercel Production `READY`; nenhuma migration ou alteração no banco.

- [ ] **A — validar a sequência recuperada com Supabase CLI** (`migration list --remote`) e testar `db reset` somente em banco local descartável; 51/51 arquivos ativos já foram reconstruídos do histórico remoto.
- [ ] **B — teste ponta a ponta do checkout** com o comprador Sandbox já registrado; falta usar a senha mostrada no painel Mercado Pago e uma sessão autenticada do Shiqi. A Edge Function v12 já foi publicada e conferida. Testar somente no Sandbox.
- [ ] **Auditoria global de erros e validação funcional** — executar testes reais com duas contas para autenticação/MFA, mensagens/DMs, anexos, voz/vídeo, compartilhamento de tela e pagamentos Sandbox.
- [x] 2026-12-06 — **C — privacidade de DMs antigas:** PR #43 integrado à `main` pelo commit `588ed959`; checks de CI e smoke aprovados. Vercel Production `READY` no deployment `dpl_7vqBqLe9BSEBCevCC17Jjax9zGu8`, com aliases oficiais. A migration `20261205200000` ainda NÃO consta no histórico do Supabase de produção; Supabase Preview foi ignorado por ausência de branch vinculada. A aplicação da migration permanece pendente de validação isolada; não marcar a regra como ativa em produção.
- [x] 2026-12-05 — **D — filtros de spam:** descrição corrigida e heurísticas conservadoras fortalecidas no cliente pelo PR #41 (merge `218896e`); smoke test, Rust/Clippy/build e contratos passaram.
- [ ] **Validação visual da loja Marvel Rivals em produção** — conferir manualmente no domínio oficial e corrigir diferenças em relação à captura de referência.
- [ ] **Validação de produção das funcionalidades recentes** — conferir fluxos administrativos, analytics agregado de origem dos cadastros, isolamento de configurações e webhooks no ambiente de teste, sem iniciar cobrança real.
- [ ] **Central da Família — PR #44 aberto** em `feat/family-center-settings`: convite aleatório de 128 bits, armazenado somente como hash, validade de 20 minutos, uso único e limite de 5 convites/hora; vínculo somente entre adulto (18+) e adolescente (13–17), aprovação obrigatória do adolescente e revogação por qualquer participante. O vínculo é voluntário e não comprova parentesco nem guarda legal. Mensagens, DMs, anexos, contatos, presença e atividade não são compartilhados. Teste PostgreSQL descartável passou; JS, Rust, Clippy, release e tipos das Edge Functions passaram. Smoke test do site e contrato estático de família passaram; contratos Mercado Pago/DM/Família, sintaxe JS, Rust, Clippy, release e tipos das Edge Functions também passaram. Não criar branch Supabase remota sem aprovação de custo; nenhuma migration aplicada à produção.

### 2026-12-04 — Continuidade das prioridades A/B
- **Mercado Pago Sandbox:** confirmado por consulta somente de leitura que há um comprador de teste em `billing_test_accounts`. O checkout busca esse e-mail se `MERCADOPAGO_TEST_PAYER_EMAIL` estiver ausente; portanto, não é necessário configurar esse segredo para o fluxo atual. A senha não é persistida (corretamente) e deve ser consultada no painel de Contas de teste do Mercado Pago. O teste ponta a ponta ainda exige uma sessão válida de usuário do Shiqi e o login interativo do comprador; não foi simulado nem declarado aprovado.
- **Migrations:** recuperados os 51 SQLs originais da coluna `statements` de `supabase_migrations.schema_migrations` (193.765 caracteres SQL armazenados no histórico; um bloco por registro). Criados 51 arquivos ativos com os 14 dígitos de versão exatos do Supabase. Os 46 arquivos locais anteriores foram preservados em `docs/archive/supabase-migrations-before-recovery/`; `0027_restringir_execucao_aal2.sql`, que só pertencia ao projeto paralelo, não está na pasta ativa. Nenhuma SQL/DDL foi executada e nenhum registro remoto foi alterado.
- **Próximo passo:** validar a lista local/remota com `supabase migration list --remote` e executar `supabase db reset` apenas em um banco local descartável antes do próximo push; em paralelo, realizar o checkout Sandbox com a conta compradora já registrada e uma sessão Shiqi autenticada. Não executar `db push` ou `migration repair` antes dessas validações.

## O que estamos construindo

**Square.** — uma plataforma de chat e comunidade em português (estilo Discord), com design próprio: interface clara e translúcida, com servidores, canais de texto e de voz, lista de membros e chat.

Quem constrói: uma pessoa iniciante, que fala português do Brasil. Explique tudo de forma simples.

**Como o projeto está montado**

| Parte | Onde está | Onde roda |
|---|---|---|
| Site (HTML/CSS/JS puros, sem build) | `site/` | Vercel, projeto `square-chat` — https://square-chat-silk.vercel.app |
| Publicação do site na Vercel | automática pelo GitHub (push na `main`) | Root Directory `site` (ver "Como publicar" abaixo) |
| Backend de acesso à conta | `supabase/functions/auth/` (`index.ts`, `mail.ts`) | Supabase Edge Function `auth` |
| Banco de dados | `supabase/migrations/0001_acesso_a_conta.sql` | Supabase, projeto `square` (ref `vjkqyqdabypdylhoupha`, São Paulo) |
| E-mails (códigos e recuperação de senha) | `supabase/functions/auth/mail.ts` | Resend (chave `RESEND_API_KEY` guardada nos segredos do Supabase) |
| Código-fonte e versões | https://github.com/steamconnectalex-collab/square (branch `main`) | GitHub |
| Design original (protótipos) | `design/` (Home, App, Auth) | Canvas do Claude; só protótipo, não chama o backend |
| Teste do site | `tests/smoke.js` | Playwright, com o Supabase simulado |
| Gerador da home | `tools/build-home.js` (lê `design/Main.dc.html`, gera `site/home.js`) | Node; rode de novo se o design da home mudar |

Função do backend: `https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/auth` — rotas `/signup`, `/verify`, `/resend`, `/login`, `/forgot`, `/reset`, `/qr/create`, `/qr/info`, `/qr/approve`, `/qr/poll` e `GET /health`.

Fluxo de acesso: Home → "Entrar" → login (com painel de QR Code) → "Registre-se" → formulário → "Criar conta" envia um código de 6 caracteres (letras e números) por e-mail → digitar o código libera o acesso. "Esqueceu sua senha?" pede só o e-mail, que recebe o código e um botão de redefinir; o botão leva a "nova senha + confirmar" e o acesso volta.

---

## Liberação para clientes (02/12/2026)

- A auditoria pelo ECC encontrou 404 em `/app` e `/download`, navegação pública com ações sem destino e download automático. O pacote da main corrige as rotas, publica a Central de ajuda e oferece download explícito para Windows e Linux.
- A função de autenticação respondeu com e-mail configurado e o serviço principal respondeu pronto. Esses sinais não verificam entrega de e-mail, recuperação com conta real ou comunicação entre duas contas.
- Antes de abrir a clientes, validar cadastro, recuperação, MFA e teste de chat, anexos e voz com duas contas autorizadas. Definir atendimento privado e contato do controlador, revisar Termos e Política de Privacidade.
- A cobrança usa credenciais de sandbox. Validar compra, ativação, cancelamento e reembolso antes de migrar credenciais ou aceitar pagamentos reais.

## Concluído

- [x] 2026-12-02 — **Correção de transparência e privacidade em Atividades:** removidos controles que pareciam habilitar compartilhamento sem existir um fluxo real de publicação. A tela agora informa que a integração ainda não está ativa e que nenhuma atividade é transmitida; o perfil também deixou de sugerir conexões/jogos já disponíveis. Não foi criada tabela órfã nem permissões de leitura sem origem de dados.

- [x] 2026-12-02 — **Backend de privacidade das DMs pendentes:** migração `20261202164653_enforce_dm_recipient_privacy.sql` aplicada no Supabase de produção. A política de envio agora revalida a preferência atual `dm_allow` e a exceção por servidor `dm_over[server].allow` enquanto a conversa ainda está como solicitação (`state='request'`); pedidos antigos não permitem continuar enviando se a pessoa destinatária desativou DMs. Conversas aceitas continuam preservadas. Funções privadas mantêm `search_path` vazio; `anon` não pode executar `private.can_post`. Verificado por leitura das definições no banco e privilégios. Advisors não mostraram alerta novo específico desta migração; os avisos gerais de SECURITY DEFINER e tabelas internas sem políticas já existiam e precisam de auditoria separada. **Falta teste funcional com duas contas reais** (solicitação pendente, alternar permissão global/por servidor, aceitar e responder).

- [x] 2026-12-02 — Mídia do chat com cantos suaves e sombra leve, texto sem bolha, artes originais por categoria na loja e encaixes corrigidos para decoração de avatar e moldura do perfil. O aviso de captura de tela da imagem é do navegador.

- [x] 2026-12-02 — Chat agrupa mensagens por autor e intervalo de cinco minutos. Divisórias marcam mudança de dia e pausas de dez minutos. Horário e atalhos aparecem ao passar o mouse, anexos têm menos espaçamento, e o tema claro usa superfícies neutras do Shiqi.

- [x] 2026-12-02 — Ajustada a densidade do aplicativo para 80% por padrão, com texto de chat menor, limite para anexos, mensagens à direita, reações sobrepostas e preservação da rolagem ao enviar. Ocultado o acesso à lista de banidos no painel e reservado o contorno de foco para teclado.

- [x] 2026-12-02 — Refinamento do chat na main: anexos sem legenda sem moldura, zoom por roda diretamente sobre a imagem, ícone de fechar centralizado, menu contextual para mensagens e amigos e ajustes de quebra e alinhamento em botões e grades.

- [x] 2026-11-15 — Design da home, da tela principal e do fluxo de acesso (canvas em `design/`).
- [x] 2026-11-15 — Projeto Supabase criado em São Paulo; banco com perfis, códigos de e-mail, sessões de QR e limite de tentativas (RLS ligado em tudo).
- [x] 2026-11-16 — Backend `auth`: cadastro com código, login (e-mail ou usuário), recuperação de senha, login por QR Code. Códigos com validade de 15 min, 5 tentativas, reenvio a cada 30 s.
- [x] 2026-11-16 — Site real: login, cadastro, verificação do código, recuperação de senha, nova senha, QR Code, tela principal (conversas de demonstração).
- [x] 2026-11-16 — E-mails reais via Resend (código de cadastro; código + botão de redefinir senha). Chave configurada.
- [x] 2026-11-16 — Site publicado na Vercel. **Login testado pela pessoa e funcionando 100%.**
- [x] 2026-11-16 — Criados `agents.md` e `task.md` (este arquivo).
- [x] 2026-11-16 — Home (landing) levada para o site real (`site/home.js`, gerada do design): abre na raiz, "Entrar" e "Abrir no navegador" levam ao login, links ainda sem destino mostram "Em breve". Testes de fumaça passando (27 verificações, desktop e celular).
- [x] 2026-11-16 — Repositório GitHub criado pela pessoa (`steamconnectalex-collab/square`, público) e conectado ao Claude.
- [x] 2026-11-16 — **Etapa 3:** projeto completo enviado ao GitHub (branch `main`, 22 arquivos, nenhum segredo dentro). A pasta de trabalho `/home/claude/square` agora também é um repositório git ligado ao GitHub.

- [x] 2026-11-17 — Regra nova no `agents.md` (item 8): enviar ao GitHub a cada tarefa concluída, para não perder trabalho se o limite da conta acabar.
- [x] 2026-11-17 — Painel novo publicado na Vercel (deployment `dpl_263Yo2vj7L6gGfL1BAK36CRQkV77`, commit `21be78c`); `app.js` no ar confere com o do GitHub (sha1 `c149e389…`).
- [x] 2026-11-17 — **Tela principal nova** (layout da foto + animações dos vídeos, no design claro do Square): depois do login/cadastro abre o **painel inicial** (amigos online, conversa, festas fixadas, mais jogados, player de música, notícias/jogos grátis, barra do usuário que expande nos três pontinhos). Barra de cima com ícone de conversa (volta ao painel), os servidores (abrem o servidor de antes, com canais e chat) e busca animada. Dados ainda de demonstração. Testes de fumaça: 40 verificações OK. Código: `appView`/`hubHTML` em `site/app.js`, estilos "painel inicial" em `site/style.css`.
- [x] 2026-11-17 — **Fotos de teste nos perfis** (pedido da pessoa, só para ter ideia do visual): a foto que a pessoa mandou do Playboi Carti é o avatar da conta (barra do usuário e lista de voz); as outras 8 imagens são avatares dos amigos (Lia, Salma, Marina, Theo, Bruno, Camila, Rodrigo, Tati); a faixa "Magnolia — Playboi Carti" é a primeira do player, com a outra foto dele como capa. Imagens recortadas em `site/img/` (10 arquivos de ~10 KB); `deploy/fetch.sh` agora baixa essa pasta. **PROVISÓRIO:** antes do lançamento trocar por ícone de boneco (basta `USE_TEST_PHOTOS = false` em `site/app.js` e apagar `site/img/`). Publicado na Vercel (deployment `dpl_3VtJwv3iXsMGkt7X2N7ECeAAJNJY`, commit `c046ed5`; `img/eu.jpg` no ar confere: 10108 bytes). Testes de fumaça OK. Atenção: o repositório e o site são públicos, então as fotos ficam visíveis a quem tiver o link.
- [x] 2026-11-17 — Barra do usuário: tirado o espaço em branco entre a foto e os ícones (fone, microfone, engrenagem, três pontinhos), no computador e no celular (`.ubar .pic` em `site/style.css`). Publicado na Vercel (deployment `dpl_93wM9DrCtcdLT8kzrdPPjzyKQy19`, commit `4606d80`).
- [x] 2026-11-17 — **Capas dos servidores, notícias reais e fotos para todos os usuários:** (1) as 5 imagens enviadas viraram a capa dos servidores, que agora se chamam Dream Cup, Foroz City, Sleepy Community, Unity PVP e Sociaxs (os dois últimos são servidores novos, com canais, membros e conversa de exemplo); (2) "Notícias" e "Jogos grátis" do painel usam manchetes reais pesquisadas em 17/11/2026 (Game Over Drive, Canaltech, Olhar Digital), cada card abre a matéria na fonte; as artes dos cards continuam degradês, porque não dá baixar imagens de sites daqui; (3) todos os usuários de exemplo (amigos, offline e membros dos canais de voz) têm foto de teste (`PHOTO_OF` em `site/app.js`); como só havia 10 fotos, algumas se repetem em outro recorte, espelhadas ou em preto e branco. Tudo provisório (`USE_TEST_PHOTOS`). Testes de fumaça: 40 OK. Publicado na Vercel (deployment `dpl_5hv3xBtGmhh6UWheTbZpDAbef5yZ`, commit `6a69ed9`; `img/dream.jpg` no ar confere: 8166 bytes). Obs.: na pasta `site/img/` existem outros arquivos soltos de hoje (`srv1-5`, `srv-*`, `chapeu`, `guarda`, `amigo3d` etc.) que não estão no GitHub nem no site; não foram usados nem apagados.
- [x] 2026-11-17 — **Base do banco para chat e perfil** (migração `0002_chat_e_perfil.sql` aplicada no Supabase): tabela `messages` com regras de segurança e tempo real, campos de perfil, funções auxiliares no schema `private`. Testado com transação desfeita: membro lê/envia, estranho não vê nem envia, autor não pode ser forjado, `birth_date` protegido.
- [x] 2026-11-18 — **Etapa 2 + núcleo da 3 + perfil (plano 2, 3 e 4 em parte):** migração `0003_convites_canais_presenca.sql` aplicada (funções `create_channel`, `create_invite`, `join_server`; tabela `server_invites`; `last_seen` para presença). O site agora lê e grava no banco de verdade: servidores, canais, membros, mensagens; criar servidor, criar canal (só o dono), convite por link/código e "entrar com convite" (`#join?c=CÓDIGO`), conta nova com tela vazia, histórico de 50 mensagens, envio, recebimento automático (consulta a cada 3 s), editar/apagar a própria mensagem (dono do servidor apaga qualquer uma), cartão de perfil ao clicar no nome/avatar, editar perfil (nome, status, bio, cor), online/offline por presença (batimento a cada 60 s). Dados falsos de servidores/amigos/mensagens removidos (só música, jogos e notícias seguem estáticos). Testes de fumaça: 47 OK (`tests/smoke.js` com banco simulado). Publicado na Vercel (deployment `dpl_7Tvuz4LDyUUaLJ8JAhTwqBcaTaRN`, commit `eef39ee`; `app.js` no ar tem o código novo). Obs.: as duas primeiras tentativas deram 404 no download do GitHub (commit recém-enviado ainda não liberado); a terceira, após ~2 min, funcionou. O `fetch.sh` guardado no repositório continua o antigo (sem novas tentativas automáticas).
- [x] 2026-11-18 — **Tempo real, "digitando…" e histórico:** decisão da pessoa ("pode incluir"). Como não dá baixar o `supabase-js` daqui (sem rede para pacotes), a conexão de tempo real foi escrita à mão no `site/app.js` (WebSocket do Supabase Realtime: novas mensagens, edições e exclusões chegam na hora; aviso "fulano está digitando…" por broadcast). Se a conexão cair, volta sozinha a consultar a cada 3 s e tenta reconectar. CSP em `site/vercel.json` liberou `wss://vjkqyqdabypdylhoupha.supabase.co`. Botão "Ver mensagens mais antigas" testado. Testes de fumaça com WebSocket simulado. Publicado na Vercel (deployment `dpl_7nGEgcwjPEVqMxvgnY1pRNM9xnqS`, commit `1872b2b`; fetch.sh com novas tentativas automáticas só no comando enviado, não no repositório). **Ainda não testado contra o Supabase real** (a pessoa precisa conferir com duas contas); se o tempo real não conectar, o chat segue funcionando pela consulta.
- [x] 2026-11-18 — **Foto de perfil:** migração `0004_fotos_de_perfil.sql` aplicada (bucket público `avatars`, até 1 MB, JPG/PNG/WebP; cada pessoa só grava/apaga na própria pasta `<id>/`). Em "Editar perfil": escolher/trocar/remover foto; o navegador reduz para 256x256 antes de enviar. A foto aparece no cartão, na barra do usuário, na lista de membros e nas mensagens. CSP liberou imagens de `https://vjkqyqdabypdylhoupha.supabase.co`. A foto de teste do Playboi Carti deixou de ser o avatar da conta (agora é a foto real ou a inicial); `USE_TEST_PHOTOS` só controla a capa da música. Testes de fumaça: 60 OK. Publicado na Vercel (deployment `dpl_9jgVQZeoM7AvUKTs9HJ55SrGLtTa`, commit `8ec61fc`).
- [x] 2026-11-18 — **Etapa 5 (parte 1): amigos e conversas privadas.** Migração `0005_amigos_e_mensagens_diretas.sql` aplicada (tabelas `friendships` e `dm_members`, canal tipo `dm` sem servidor; funções `send_friend_request`, `respond_friend_request`, `remove_friend`, `open_dm`; pedidos em tempo real). A conversa 1 a 1 reaproveita o chat que já existe (histórico, tempo real, "digitando…"). Segurança testada no banco (transação desfeita): estranho não vê amizades, perfis, canais nem mensagens; ninguém aceita pedido alheio nem forja autor; depois de remover a amizade ninguém escreve mais. No site: "Adicionar amigo" (barra do usuário, painel e cartão de perfil), pedidos recebidos no sino com Aceitar/Recusar, cartão de perfil com Adicionar/Cancelar pedido/Enviar mensagem/Remover amigo, lista "Amigos" real (online primeiro), abas de conversa privada no painel (últimas 30 mensagens). Testes de fumaça: 71 OK. Publicado na Vercel (deployment `dpl_2y69UbKFG1yaoR533Lt6iMc5mAQm`, commit `ad76311`; `app.js` no ar tem o código novo).
- [x] 2026-11-18 — **Etapa 5 (parte 2): tela cheia, não lidas e bloquear.** Migração `0006_bloqueios.sql` aplicada (tabela `blocks`; funções `block_user` e `unblock_user`; bloquear desfaz a amizade; quem bloqueou não escreve e o bloqueado não consegue mandar pedido). No site: conversa privada em tela cheia (lista de amigos à esquerda, botão de expandir no painel, "Voltar ao painel"), bolinha vermelha de não lidas (no ícone do painel, nas abas e na lista; guarda "última lida" no navegador), "Bloquear" no cartão de perfil com confirmação e "Desbloquear"; mensagens e "digitando…" de bloqueados somem da tela. Testes de fumaça: 76 OK. Publicado na Vercel (deployment `dpl_G4iz6zp3YGMP6g6BnFUjAgjmYxNH`, commit `f97e59d`; `app.js` no ar tem o código novo). Limites: o filtro de mensagens de bloqueados é só na tela; para desbloquear é preciso abrir o perfil da pessoa.
- [x] 2026-11-18 — **Etapa 6: menções, imagens, busca.** Migração `0007_anexos_de_imagem.sql` aplicada (coluna `attachment_path` em `messages`; bucket público `attachments`, até 3 MB, JPG/PNG/WebP, cada pessoa só grava/apaga na própria pasta). No site: botão de clipe/“+” envia imagem (reduzida a 1280 px no navegador, com legenda opcional), `@usuário` fica destacado (mais forte se for você) e avisa na hora quando alguém menciona você, painel "Menções" (últimas 20), painel "Buscar mensagens" (no canal aberto ou na conversa privada). Presença online/offline já era real (batimento a cada 60 s). **Fora do escopo por limitação:** GIFs (não há como chamar serviço externo de GIF sem chave e sem liberar no CSP) e presentes continuam "em breve"; emojis são os 8 que já existiam. Testes de fumaça: 80 OK.
- [x] 2026-11-19 — **Etapa 7: voz (WebRTC).** Migração `0008_voz.sql` aplicada (tabela `voice_members` = quem está em cada sala, com `seen_at` renovado a cada 15 s; funções `voice_join` (máx. 6 pessoas, só membro do servidor, uma sala por vez), `voice_ping`, `voice_leave`; canal privado do Realtime `voice:<id do canal>` liberado por regra de segurança só para membros). Testado no banco (transação desfeita): membro entra e vê a sala; estranho não vê, não entra, não escreve e não acessa o canal privado. No site: clicar no canal de voz pede o microfone e entra; o áudio vai direto entre as pessoas (malha P2P, servidores STUN do Google); a sinalização (oferta/resposta/ICE) passa pelo canal privado; lista de quem está em cada sala na barra lateral (atualiza em tempo real); barra "Voz conectada" com botão Sair; mudo e ensurdecer funcionam na chamada; `Permissions-Policy` do microfone liberada para o próprio site. Testes de fumaça: 86 OK (microfone falso do Chromium; confere entrada, canal privado, criação da oferta de áudio, mudo e saída). **Não testado com duas pessoas de verdade** (o teste automático simula o outro lado). **Limites conhecidos:** sem servidor TURN, quem está atrás de rede muito restrita (alguns 4G/empresas) pode não ouvir/ser ouvido; sala até 6 pessoas; sem indicador de "falando"; sem compartilhamento de tela/vídeo.
- [x] 2026-11-19 — **Etapa 8 (parte feita por mim):** (1) **Limite de mensagens:** migração `0009_limite_e_banimentos.sql` aplicada; no banco, no máximo 5 mensagens a cada 5 s e 40 por minuto por pessoa (erro "Calma! Você está enviando mensagens rápido demais"). (2) **Expulsar e banir:** só o dono do servidor; funções `kick_member`, `ban_member`, `unban_member`, `list_bans`; quem foi banido não entra de novo por convite (erro `banned`); no site: "Expulsar" e "Banir" no cartão de perfil de um membro (dono) e "Ver banidos" (com Desbanir) na lista de membros. Testado no banco (transação desfeita). (3) **Termos e idade mínima:** migração `aceite_dos_termos` (coluna `profiles.terms_accepted_at`); função `auth` publicada na versão 5 exigindo `accept_terms` e **idade mínima de 13 anos** (constante `MIN_AGE` em `supabase/functions/auth/index.ts`; é uma escolha minha, mude se quiser outra idade); caixa "Li e aceito os Termos de Uso e a Política de Privacidade" no cadastro; páginas `site/termos.html` e `site/privacidade.html` (**texto-modelo sem revisão de advogado; falta colocar o contato oficial**). (4) **Fotos de teste desligadas** (`USE_TEST_PHOTOS = false`); `deploy/fetch.sh` não baixa mais `site/img/` (a pasta continua no repositório, sem uso; pode ser apagada quando você quiser) e agora tem novas tentativas automáticas. Testes de fumaça: 93 OK. Etapas 6, 7 e 8 publicadas na Vercel (deployment `dpl_2NAYyp77mAMKDiQzXszme4RYaBo2`, commit `bf8ce0d`; `app.js` e `/termos` no ar conferem). A função `auth` nova **não foi testada ao vivo** (não consigo chamá-la daqui): confira criando uma conta.
- [x] 2026-11-19 — **App de Música** (nota manuscrita de 18/11: lupa de busca, lista de reprodução, mover para cima/baixo, playlists, compartilhar, favoritar). Banco: tabelas `music_favorites`, `playlists`, `playlist_tracks` (feitas na sessão que travou; ver `0011_musica_base.sql`) + migração `0012_musica_compartilhar_e_ordem.sql` (coluna `playlists.shared`, leitura de playlist compartilhada, funções `playlist_move` e `playlist_copy`); testado no banco (transação desfeita): ordem muda, estranho não vê playlist privada, vê a compartilhada só para leitura, não escreve nem move, cópia funciona. Também foi guardada como `0010_aceite_dos_termos.sql` a migração que só existia no banco. No site: o player do painel agora toca **de verdade** (prévia de 30 s, busca pública do iTunes, sem chave); lupa abre a janela "Música" (abas Buscar / Playlists / Favoritas); cada música tem tocar, **adicionar à fila**, **favoritar** (coração), **adicionar a playlist** e **compartilhar na conversa aberta**; a lista de reprodução (fila) do painel tem subir/descer/tirar e é lembrada no navegador; playlists: criar, abrir, tocar tudo, adicionar à fila, subir/descer/tirar faixa, excluir, compartilhar (gera mensagem com botão "Abrir playlist"; quem abre pode "Salvar cópia"); música compartilhada vira mensagem com botão "▶ Ouvir prévia". CSP em `site/vercel.json` liberou `itunes.apple.com` (busca), `*.mzstatic.com` (capas) e `*.itunes.apple.com` (áudio). Testes de fumaça: 107 OK (iTunes e áudio simulados). Publicado na Vercel (deployment `dpl_5CWK5fBpta2Bz8fQ3BitjKHE1PaV`, commit `a97eac8`; tamanhos de `app.js` 162095 e `style.css` 42971 conferem com o repositório). **Limites:** só prévia de 30 s (não há como tocar a música inteira sem acordo com gravadoras); compartilhar vai para a conversa aberta no painel (sem conversa aberta o site avisa); não testado com o iTunes real daqui (sem rede) — se a busca falhar no site, avise.
- [x] 2026-11-20 — **Card de servidores no painel (nota "TÓPICO CARD SERVIDOR"):** migração `0013_explorar_e_fixados.sql` aplicada (tabela `server_pins`, `servers.is_public`, funções `pin_server` (máx. 4), `list_public_servers`, `join_public_server`, `set_server_public`). No site: o card do painel abre na aba de servidores (ícone de grade; as conversas ficam nas abas ao lado) com carrossel dos seus servidores (celular: arrastar; computador: roda do mouse gira para a esquerda e para cima volta ao início; máximo de 10 no carrossel (corrigido de 50 em 2026-11-20, conforme a nota), o resto só na barra de cima); botões **Criar servidor** e **Explorar** (no lugar de "Entrar com convite", que continua como aba "Convite" dentro da janela); criar/entrar mantém você no painel; ao criar dá para marcar "Servidor público" (aparece no Explorar); "Festas fixadas" virou **Servidores fixados** (plano grátis: até 4; ainda não existe sistema de planos de verdade). Testes de fumaça: 121 OK. **Limites:** só dá para marcar público na criação (sem tela para mudar depois); o limite do banco hoje é 10 servidores criados / 20 entrados, então o corte de 10 aparece quando houver mais de 10 servidores.
- [x] 2026-11-20 — **Card "Servidores destaque" (nota "TÓPICO CARD SERVIDORES DESTAQUE"):** migração `0014_servidores_destaque.sql` aplicada (`servers.level` 1–10, padrão 1; `profiles.plan`, padrão `free`; funções `my_plan` e `featured_servers`). O card "Mais jogados" do painel virou **Servidores destaque**: mostra 4 servidores públicos de nível 3 ou mais, os mesmos para todo mundo, e troca sozinho a cada 48 h (rodízio por janela de 48 h, sem tabela nova); cada linha tem "Entrar" ou "Abrir". **Plano grátis não consegue remover o card** (o botão dos três pontinhos avisa que é de plano pago); **plano pago** pode trocar o card por servidores de YouTube, Prime Video, Netflix ou Disney+ (lista os servidores públicos com esse nome; a escolha fica guardada no navegador). Ninguém muda nível nem plano pelo app (sem permissão de escrita; só pelo painel do Supabase). Testes de fumaça: 125 OK. **Limites / a definir pela pessoa:** nível mínimo está em 3 (a nota diz "3 ou 5"; mudar em `featured_servers`, trocar `>= 3`); não existe sistema que suba o nível do servidor nem que venda plano (qual é o "plano X" ainda não foi definido); a troca a cada 48 h é por rodízio, não por sorteio.
- [x] 2026-11-21 — **Configurações (a partir das 15 fotos da pessoa):** migrações `0015_configuracoes.sql` (coluna `profiles.settings`, funções `get_my_settings`, `save_my_settings`, `my_age_group`, `unsubscribe_marketing`) e `0016_trocar_nome_de_usuario.sql` (`change_username`), ambas já aplicadas. Código novo: `site/settings.js` (janela, menu, controles, sons, notificações), `site/settings-pages.js` e `site/settings-pages2.js` (as telas) e `site/settings.css` (design claro da Square); ligados em `index.html` e `app.js` (`window.SQ_API`). Abre pela engrenagem > Configurações. Telas: Conta (+ subitens que acompanham a rolagem), Dados e privacidade, Permissões de mensagens, Notificações, Square Plus, Impulso de servidor, Assinaturas, Inventário de presentes, Cobrança, Voz e vídeo, Aparência, Acessibilidade, Sistema (atalhos), Idioma e Horário, Privacidade nas atividades, Apps conectados, Desenvolvedor, Sair; busca no menu; telas compridas rolam para baixo; no celular o menu e a tela aparecem uma de cada vez. **Mudanças de nome por não poder usar marcas de terceiros:** Discord → Square, Nitro → Square Plus, Krisp removido (ruído usa o do navegador). **Funciona de verdade:** trocar @usuário, trocar senha, encerrar outros dispositivos, mostrar/ocultar e-mail, preferências salvas na conta e no navegador, modo compacto/avatares/anexos/tamanho da fonte/zoom/saturação/espaço entre mensagens, movimento reduzido, formato 12/24 h nas mensagens, perfil de entrada do microfone (eco/ruído/ganho), dispositivo e volume de saída da voz, sons de voz (mudo, entrar, sair etc.) e som de entrada, notificações da área de trabalho e som de mensagem, bolinha no título, leitura em voz alta (prévia), ícone do app (aba do navegador), modo streamer (borra e-mail/convite). **Só guardado, ainda sem efeito:** filtros de conteúdo sensível, spam, permissões de DM e de pedido de amizade, privacidade do perfil, e-mails de recomendação (exceto cancelar marketing), "Apertar para falar", compartilhar atividade. **Ainda não existe (avisa na tela):** pagamentos/planos, trocar e-mail, telefone, verificação em duas etapas, desativar/excluir conta, outros idiomas, tema escuro, conexões com outros apps. Telas sem foto de referência (Inventário, Privacidade nas atividades, Desenvolvedor) são simples. Testes de fumaça: 138 OK.
- [x] 2026-11-21 — **Novo menu principal (16 fotos de 20/11, estilo Discord, no design claro da Square):** substitui o painel inicial. Migração `0017_status_e_pedido_com_mensagem.sql` aplicada (status Disponível/Ausente/Não perturbe/Invisível com `set_my_presence`; pedido de amizade com mensagem de até 120 letras que vira a 1ª mensagem da conversa ao aceitar). Layout: barra de título com caixa de entrada e ajuda; trilho de servidores (ícone da Square, servidores, Criar, Explorar, Baixar); coluna "Encontre ou comece uma conversa" + Amigos, Square Plus, Loja, Missões (NOVO), Mensagens diretas (com a DM oficial da Square); página Amigos (Disponível / Todos / Adicionar amigo, busca, três pontinhos, "Ativo agora"); Adicionar amigo (campo, mensagem opcional com contador 120, Explorar Servidores Públicos); criar servidor em 3 passos com molde, "Conte-nos mais" e "Personalize o seu servidor"; servidor com "Bem-vindo(a)" e 6 dicas, canais de texto/voz, membros e busca; barra do usuário com cartão (Editar perfil, status com durações, Insígnias, Pontos, Mudar de conta), menus de microfone e fone (dispositivo, perfil, volume, Configurações de voz); busca de conversa. Código: `appView` e funções `x*` em `site/app.js`, estilos em `site/shell.css`. Celular: botão de menu abre a gaveta. `tests/smoke.js` reescrito para o menu novo: 130 verificações OK. **Mudanças de nome:** Discord → Square, Nitro → Square Plus, Orbs → Pontos. **Ficaram sem lugar no novo menu (as fotos não têm):** player de música, card Servidores destaque, carrossel/Servidores fixados, notícias e jogos grátis. O código deles continua em `app.js` (sem uso na tela) e os testes desses cards foram retirados; a música só abre pelo "compartilhar". Diga onde quer cada um. Loja e Missões são páginas "em breve". Sem foto do que acontece em Insígnias, Eventos, Tópicos, GIF/figurinhas.
- [x] 2026-11-22 — **Loja, Missões, Square Plus e Perfil do usuário (fotos de 20/11, design claro da Square) + limpeza de código morto.** Arquivos novos: `site/loja.js`+`loja.css` (Loja com abas Destaques / Navegar com filtros e paginação / Loja de Pontos / Lojas do jogo, busca, lista de desejos guardada no navegador, janela do item; página Missões; página Square Plus com planos e comparação) e `site/perfil.js`+`perfil.css` (editor de perfil aberto por "Editar perfil": placa, avatar e decorações, cor da faixa com seletor, efeitos e molduras, cartão com nome/status/bio/pronomes/nota, abas Mural/Atividade/Lista de desejos, janelas "Selecione uma imagem" e "Editar imagem" com recorte, zoom e girar, barra "alterações não salvas"). **Grava no banco:** nome exibido, status, bio, cor da faixa e foto. **Só no navegador (por conta):** pronomes, última música, nota, widgets do mural, 6 fotos recentes, desejos da loja. **Itens de Loja (decoração/efeito/moldura/placa) aparecem bloqueados** ("Ir para a Loja"), pois ainda não existe compra/pagamento; planos e Pontos não existem de verdade (saldo 0). Catálogo é demonstração gerado em código (sem marcas de terceiros). **Limpeza:** removido o menu antigo (hub), player de música, Servidores destaque, fixados/carrossel, notícias e jogos grátis, e CSS/JS sem uso (auditoria por script: 0 classes e 0 funções sem uso); `app.js` 222 KB → 158 KB; `deploy/fetch.sh` e `site/img/` apagados do projeto. **Atenção:** as tabelas de música/fixados/destaque continuam no Supabase (não mexi no banco). Testes de fumaça: 152 OK.
- [x] 2026-11-22 — **Responsividade (celular, tablet, tudo mobile):** o menu em gaveta (botão hambúrguer) agora vale até 900 px (antes 760); o painel de membros vira camada sobre o chat até 1100 px (no tablet antigo ele espremia as mensagens a 1 letra por linha); cabeçalho da Loja/Missões/Plus numa linha só com rolagem lateral e menus fixos; no perfil o botão de recolher some no celular (ficava sobre o X); enfeite do Plus some no celular. Novo `site/mobile.js`: se o celular estiver em "Site para computador" (o navegador ignora o ajuste à tela e mostra o site minúsculo, como nos prints da pessoa), aparece um aviso para desmarcar essa opção. Testes: 360 px e 768 px sem rolagem horizontal na Início, Loja, Missões e Plus (+ capturas `tests/out/m*.png`). Testes de fumaça: 160 OK.
- [x] 2026-11-23 — **Decoração de avatar + Skeleton UI:** (1) na janela "Mudar decoração de avatar" a prévia agora desenha só o anel em volta da foto (proporcional, também nos avatares pequenos), em vez de um boneco cinza grande por cima (`art(it,'ov')` em `site/loja.js`, `.ja.ov` em `loja.css`, `previewOf` em `perfil.js`). (2) **Skeleton UI** (blocos cinza com brilho, respeitam movimento reduzido, com `aria-busy`): app abrindo (coluna + chat), histórico do chat, Explorar, banidos, menções, QR e aprovação de QR (`.sk*` em `site/style.css`, `skRows/skMsgs/skMain` em `app.js`). Testes de fumaça: 162 OK.
- [x] 2026-11-23 — **Configurações ligadas de verdade (parte 1):** (1) **Permissões de pedido de amizade:** migração `0018_permissoes_de_amizade.sql` aplicada (se a pessoa desligar "Todos", só recebe pedido de quem tem amigo em comum ou servidor em comum, conforme as caixas; erro "Esta pessoa não está aceitando pedidos de amizade de você"). (2) **Filtro de spam** (Permissões de mensagens): mensagens com 2+ links ou link encurtado ficam recolhidas com "Mostrar mesmo assim" ("todos" / "só desconhecidos" / "não filtrar"); é uma regra simples, não um detector inteligente. (3) **Apertar para Falar:** com a opção ligada o microfone só transmite enquanto se segura **Ctrl direito** numa sala de voz. Testes de fumaça: 164 OK. **Continuam só guardados (sem efeito):** filtros de conteúdo sensível (precisa de serviço externo de detecção de imagens), permissões de DM (conversa privada só existe entre amigos, então não há o que filtrar), privacidade do perfil, e-mails de recomendação, compartilhar atividade. **Ainda não existem:** trocar e-mail, telefone, 2 etapas, excluir conta, tema escuro, outros idiomas.
- [x] 2026-11-23 — **Tema escuro (Aparência):** opções Claro / Escuro / Automático (acompanha o aparelho) e "Sincronizar tema" (desligado = escolha vale só neste aparelho). Feito por inversão de cores da página com fotos, avatares, capas e artes da Loja protegidos (`html[data-theme=dark]` em `style.css`; lógica em `settings.js`). Aplicado antes de carregar para não piscar claro. Testes: 166 OK.
- [x] 2026-11-23 — **Etapa B (configurações do navegador):** spoilers `||texto||` (clicar / sempre / modero), links clicáveis com selo do site, enviar imagem só quando clicar ("Quando o envio é feito diretamente"), GIF animado ou parado (primeiro quadro), botão de enviar sempre visível, entrada de chat simples (esconde botões extras), modo desenvolvedor (Copiar ID do usuário e do servidor), servidores favoritos (menu do servidor; ficam no topo do trilho), busca em todas as DMs, duração mínima dos avisos, atraso das notificações, sensibilidade do microfone (Personalizado/Isolamento/Estúdio) e detecção de voz avançada, aviso ao trocar de canal de voz, som de entrada por servidor, emojis sem animação. Testes: 169 OK. **GIF** ainda precisa liberar `image/gif` no bucket (migração da Etapa C).
- [x] 2026-11-16 — **Etapa 2:** site completo (home + login + app) publicado na Vercel em https://square-chat-silk.vercel.app (deployment `dpl_2wsLZ3h1f7CT3kGt3w8N5rdQS6KS`, commit `495cab0` do GitHub). Conferido: `index.html`, `app.js` e `home.js` no ar são idênticos, byte a byte, aos do repositório.
- **Segurança antes de liberar para amigos (2026-11-26):** análise feita. **Blindagem aplicada:** (1) migração `0024_seguranca_grants.sql` aplicada: `anon`/`authenticated` perderam todo acesso a `mfa_recovery`, `email_codes`, `qr_sessions`, `rate_hits` (só o backend usa); (2) função `auth` v8: recusa senhas que apareceram em vazamentos (consulta anônima ao Have I Been Pwned; no cadastro e na redefinição), limite real de 10 KB no corpo, usuários criados marcados `via: square`, rotas de QR Code removidas do backend (e o código morto do QR no backend apagado); (3) `site/vercel.json`: `Strict-Transport-Security` e `Cross-Origin-Opener-Policy`; (4) `app.js` mostra o erro `pwned_password` no campo senha. Testes 201 OK. **Pendências para os amigos testarem:** domínio verificado no Resend (hoje o e-mail só chega ao dono da conta Resend — amigos NÃO recebem o código de cadastro), depois definir o segredo `RESEND_FROM`; verificar se o cadastro direto pela API do Supabase Auth (sem passar pela função `auth`) burla idade/termos e, se sim, desligar "Allow new users to sign up" não serve (a função usa admin) — checar no painel; proteção contra senhas vazadas nativa do Supabase exige plano Pro (a função já cobre o cadastro e a redefinição).
- **Download do app sem expor o projeto (2026-11-26):** todos os botões "Baixar" (home, "Baixar para Windows", barra do app) abrem `/baixar` (`site/baixar.html` + `baixar.js`), que detecta o sistema (Windows → `Shiqi-Setup.exe`, Linux → `Shiqi.AppImage`; Mac/celular recebem aviso) e começa o download sozinho. O arquivo vem de um repositório público **separado só com instaladores** (`steamconnectalex-collab/shiqi-downloads`), não do repositório do projeto. `desktop/package.json` (versão 1.0.1) publica lá e usa nomes fixos; o workflow usa o segredo `DOWNLOADS_TOKEN`. **Feito pela pessoa em 26/11: repositório `shiqi-downloads` criado, segredo `DOWNLOADS_TOKEN` guardado e repositório `square` agora PRIVADO.** (Era o que faltava:) (1) criar o repositório público `shiqi-downloads` (não consegui criar daqui: sem permissão); (2) criar uma chave do GitHub (fine-grained, só esse repositório, Contents: Read and write) e guardar como segredo `DOWNLOADS_TOKEN` no repositório do projeto; (3) **deixar o repositório `square` PRIVADO** (Settings → Danger Zone → Change visibility) e conferir que a Vercel continua publicando. Até lá o download da v1.0.0 antiga continua no repositório público do projeto. Testes 201 OK.

## Análise do projeto (2026-11-17)

**O que funciona de verdade (ligado ao banco):** cadastro com código por e-mail, login (e-mail ou usuário), recuperar senha, login por QR Code, sessão segura (Supabase Auth), leitura do próprio nome/usuário, publicação na Vercel, testes de fumaça.

**Banco de dados hoje:** perfis, códigos, QR e limite de tentativas; `servers`, `server_members`, `channels` com regras de segurança e a função `create_server` (feitas em outra sessão, agora documentadas em `supabase/migrations/0002_chat_e_perfil.sql`); **novo:** tabela `messages` (mensagens) com tempo real ligado, campos de perfil (bio, status, foto, cor) e leitura de perfis de quem divide servidor com você. Segurança testada: só membro lê/envia, ninguém forja autor, `birth_date` e e-mail de marketing ficam privados.

**O que ainda é só demonstração (dados falsos dentro do `site/app.js`):** amigos, conversas do painel, servidores, canais, mensagens, lista de membros, voz, jogos, música. São 58 ações no site; cerca de 12 só mostram "chega em breve".

**O que falta para ser app de verdade:** o site ainda não lê nem grava servidores/mensagens no banco; não há tempo real; não dá para editar perfil, trocar foto nem abrir o card de outro usuário; não há convites, amigos nem mensagens diretas; presença (online/offline) e voz são só visuais; sem moderação.

## Plano (ordem de execução)

1. [x] **Base do banco (2026-11-17):** mensagens, campos de perfil, regras de segurança testadas, tempo real habilitado.
2. [x] **Servidores e canais reais (2026-11-18):** o site lê do banco; criar servidor; criar canal (função nova `create_channel`, só o dono); tela para conta nova sem servidor; convites por código e "entrar num servidor"; remover os servidores de demonstração.
3. [x] **Chat real (2026-11-18): histórico com "ver mensagens mais antigas", enviar, receber em tempo real, editar/apagar, "digitando…", reserva por consulta se a conexão cair. Falta só tratar melhor a queda de internet (aviso na tela).** carregar histórico (com "ver mais antigas"), enviar, receber em tempo real, editar e apagar a própria mensagem, "digitando…", tratar queda de internet. **Decisão da pessoa:** para o tempo real, incluir no site a biblioteca oficial `supabase-js` (um arquivo, sem build) ou escrever a conexão à mão (mais trabalho, mais frágil). Recomendo a biblioteca.
4. [x] **Perfil (2026-11-18: editar nome/bio/status/cor, foto via Storage, cartão ao clicar, lista de membros real):** editar perfil (nome, bio, status, cor), foto (Supabase Storage + liberar no CSP), **card ao clicar no nome ou avatar** (nome, @usuário, bio, status, "membro desde"), lista de membros real.
5. [x] **Amigos e mensagens diretas (2026-11-18: pedido por @usuário, aceitar/recusar/remover, lista real, conversa 1 a 1 em tempo real e em tela cheia com "ver mais antigas", bolinha de não lidas, bloquear/desbloquear; "festas fixadas" e "mais jogados" do painel seguem de demonstração):** pedido de amizade, conversa 1 a 1, painel inicial com dados reais, notificações.
6. [x] **Presença e extras (2026-11-18: imagens, menções, busca; GIFs/presentes ficam para depois):** online/offline real, imagens/anexos, emojis e GIFs, menções, busca de mensagens.
7. [x] **Voz** (2026-11-19, WebRTC em malha até 6 pessoas; falta teste real com duas pessoas e, se preciso, servidor TURN).
8. [~] **Antes de lançar (2026-11-19):** feitos — limite de mensagens, expulsar/banir, termos e idade mínima, fotos de teste desligadas. **Faltam, e dependem de você:** proteção contra senhas vazadas, domínio verificado no Resend, ligar Vercel ↔ GitHub, contato oficial nos termos (ver "O que ainda falta fazer").

## Em andamento agora

- **2026-12-02 — Notificações desktop:** `site/settings.js` atualizado em `36c6567`. O motor de notificações agora valida a preferência de evento, verifica novamente se a aba continua em segundo plano e se a opção permanece ativa no momento de exibir, respeita o atraso configurado e a ocultação de prévia, agrupa avisos com `tag` sem repetir alerta e invalida notificações atrasadas ao trocar/sair da conta (`SET.forget`). Som de mensagem continua respeitando `n_mute_all` e modo streamer. O armazenamento central continua sendo `profiles.settings` via RPC AAL2; nenhuma tabela duplicada foi criada. Revisão estática concluída; falta teste funcional no navegador com permissão de notificação concedida/negada, aba em foco/segundo plano e alternância de preferências.


- **2026-12-02 — Configurações: auditoria e backend (produção apenas).** Escopo confirmado pela pessoa: trabalhar exclusivamente na branch `main`, Supabase `square` (`vjkqyqdabypdylhoupha`) e Vercel `square-chat`; branches/projetos paralelos estão abandonados e não devem ser usados. Auditoria inicial: as 17 telas e suas preferências estão em `site/settings.js`, `site/settings-pages.js` e `site/settings-pages2.js`; persistência genérica já existe em `profiles.settings` via `get_my_settings`/`save_my_settings` (wrappers AAL2). Já há enforcement no banco para permissões de DM por servidor, solicitações de DM, filtros de pedido de amizade (`fr_all/fr_fof/fr_server`) e visibilidade do perfil (`profile_share` em `profiles_full`). Não recriar esses mecanismos; auditar e completar as lacunas: opções guardadas sem efeito, compartilhamento de atividade, spam/conteúdo, notificações e recursos externos. Próxima etapa: mapear cada controle a comportamento existente, RPC/tabela/trigger e teste; depois implementar em lotes pequenos com migração, smoke tests e verificação no Supabase de produção. Não executar mudanças destrutivas nem desativar recursos de teste sem revisar dependências e dados.

- **Pedido da pessoa (2026-11-23): fazer TODAS as funções das configurações.** Ordem: A tema escuro (feito) → B configurações rápidas do navegador → C backend de conta (e-mail, 2 etapas, desativar/excluir, privacidade do perfil) → D filtro sensível, Impulso, Inventário, atividades etc. Tudo que exigir conta em app externo (pagamentos, serviço de imagens, apps conectados, SMS) vai para a lista "Pendências externas" no fim deste arquivo, para fazer por último.

- **Etapa C (2026-11-24, em andamento):** feito — migração `0019_conta_privacidade_dm.sql` aplicada; função `auth` publicada na versão 6 (trocar e-mail, desativar/excluir conta, 2 etapas com códigos de recuperação); site passou a ler bio/status/cor/"membro desde" pela função `profiles_full` (respeita a privacidade do perfil). telas de Conta ligadas (trocar e-mail com código, 2 etapas com QR e 8 códigos de recuperação, desativar e excluir conta) e login com código de 2 etapas (testes 175 OK). Também feito: DMs com membros de servidor (permissões por servidor, "Solicitações de mensagens" com Aceitar/Recusar, "Enviar mensagem" no cartão de não-amigos) e texto alternativo de imagem (pergunta ao enviar quando "Mostrar descrições" está ligado). Testes 177 OK. Avisos de amigos ligados (ficou online, aniversário de amizade, perfil atualizado; checados a cada 60 s). GIF já é aceito no bucket `attachments`. Em Dados e privacidade há um aviso honesto: sem anúncios/análise hoje, as opções ficam guardadas como escolha. **Etapa C concluída** (falta só conferir ao vivo com contas reais: 2 etapas, e-mail, privacidade do perfil e DMs). Próximo: Etapa D.

- **Etapa D (2026-11-24, em andamento):** feito — **reações em mensagens** (migração `0020_reacoes.sql`: tabela `message_reactions` + função `toggle_reaction`, testada no banco; no site: botão de carinha ao passar o mouse, 8 emojis, contadores, atualiza a cada 4 s; respeita "Reações" em Configurações). Testes 179 OK. **Figurinhas** (24 figurinhas de emoji grandes, animação conforme a configuração) e **Eventos de servidor** (migração `0021_eventos.sql` testada no banco: só o dono cria/exclui, membros veem e marcam "Tenho interesse"; aviso 15 min antes respeitando "Eventos" em Notificações). Testes 182 OK. **Tópicos (respostas em fio):** migração `0022_topicos_e_alt.sql` aplicada (coluna `messages.thread_of`; só um nível; a resposta precisa ser no mesmo canal; testado no banco). No site: botão de responder em tópico ao passar o mouse, "N respostas em tópico" sob a mensagem, janela com o fio (atualiza a cada 3 s e em tempo real); as respostas não aparecem no chat principal. Também corrigido: a descrição de imagem (`attachment_alt`) não tinha permissão de gravação. Testes 184 OK. **Falta na D:** Impulso, Inventário, privacidade nas atividades, Central da Família, filtro de conteúdo sensível (provável pendência externa), GIF (seletor), e a seção "Pendências externas" no fim deste arquivo.

- **Foco atual (pedido da pessoa, 2026-11-24 noite): 100% na CHAMADA DE VOZ** (as etapas D restantes ficam em espera). **Feito:** (1) **Tela 1 – painel do canal de voz** (clicar no canal não entra mais direto): celular = folha de baixo, computador = cartão no meio; mostra "Ainda não tem ninguém aqui!" (ou quem já está) e o botão verde **Entrar na chamada de voz**, com microfone e atalho para o chat. (2) **Tela 2 – chamada:** um bloco por pessoa (foto, nome, ícone de mudo/sem áudio), borda verde de quem está falando, vídeo da câmera/tela no bloco, faixa "Adicionar pessoas ao bate-papo em voz" (avisa o grupo no canal de texto ou cria convite), barra com **câmera, microfone, compartilhar tela, efeitos sonoros (8, sintetizados, todos ouvem) e desligar**; botão de voltar ao chat mantém a chamada (barra "Voz conectada" com Abrir/Sair). Mesmo componente no celular (tela cheia) e no computador (grade + barra flutuante); **a versão de computador foi feita pelo mesmo layout, sem foto de referência: a pessoa pode mandar um print para ajustarmos.** (3) **Backend:** migração `0023_estado_da_chamada.sql` aplicada (`voice_members.muted/deafened/video/screen`, função `voice_set_state`; só a própria pessoa muda o próprio estado; testado no banco). Renegociação WebRTC (perfect negotiation) para ligar/desligar câmera e tela no meio da chamada. Testes 193 OK. **Não testado com duas pessoas reais** (câmera, tela e efeitos entre pessoas; o teste simula o outro lado). **Limites:** compartilhar tela não existe em navegador de celular (avisa); sem servidor TURN (ver Pendências externas); sala até 6 pessoas; "falando" é detectado no navegador de cada um.

- **Chamada de voz – versão PC (2026-11-25, a partir de 2 prints do Discord no computador):** no computador, clicar no canal de voz **entra direto** (sem painel de "ninguém aqui"); em cima da barra do usuário aparece o cartão **"Voz conectada"** (nome do canal / servidor, botão de desconectar e 4 botões: câmera, compartilhar tela, atividades, efeitos sonoros); no canal aparecem o **cronômetro** e, ao passar o mouse, atalhos de chat, convidar e editar. **Clicar no canal conectado (ou no cartão) abre a tela da chamada:** título com o nome do canal, blocos das pessoas, **cartão "Convidar para voz / Escolher atividade" só quando você está sozinho (some quando entra mais gente)**, barra central (microfone com seta, câmera, compartilhar tela | atividades, efeitos, mais | desligar), convidar no canto esquerdo, janela separada e tela cheia no direito. Celular continua com painel + tela cheia (o site escolhe pelo tamanho da tela e muda sozinho ao redimensionar). "Atividades", "Mais opções" e "Abrir em outra janela" mostram "chegam em breve". Testes 195 OK.

- **App para computador (2026-11-25, opção A — Electron):** pasta `desktop/` (`main.js`, `preload.js`, `picker.html` + `picker-preload.js` = seletor de tela/janela, `offline.html`, ícones em `build/`). O programa abre o site da Vercel numa janela própria (atualizações do site chegam sozinhas); ícone na bandeja (fechar a janela esconde, "Sair" fecha), só abre uma cópia, lembra tamanho/posição, links externos abrem no navegador, permissões de microfone/câmera/tela só para o site da Square, atualização automática do programa (`electron-updater`). **Instalador automático:** `.github/workflows/desktop.yml` gera `.exe` (Windows) e `.AppImage` (Linux) e publica em GitHub Releases quando se cria uma tag `v1.0.0` (ou "Run workflow" na aba Actions; também roda sozinho quando algo em `desktop/` muda na `main` — para uma versão nova, aumente `version` em `desktop/package.json`). Botão "Baixar apps" (e card de boas-vindas) agora abre a página de Releases; some dentro do app de computador. Corrigido `site/vercel.json`: `Permissions-Policy` bloqueava câmera e compartilhar tela (agora `camera`, `microphone`, `display-capture` liberados). Testes 195 OK. **Não testado em Windows de verdade** (aqui é Linux sem tela). **Limites:** o instalador do Windows sem assinatura digital mostra o aviso azul do SmartScreen ("Windows protegeu seu PC" → Mais informações → Executar assim mesmo); macOS não incluído.

- **Correções de 2026-11-25 (pedido da pessoa):** (1) **barra do usuário** (canto inferior esquerdo) agora está presa ao fim da coluna esquerda, em vez de flutuar (acompanha zoom e tamanho da janela); botões e textos longos quebram linha em vez de passar para fora (`site/shell.css`). (2) **Volta de onde parou:** o site lembra tela/servidor/canal/conversa por conta (`sq.nav.<id>` no navegador) e reabre nela, no PC e no celular (`saveNav`/`fixSelection` em `app.js`). (3) **Foto em branco em Configurações** corrigida (usava o caminho em vez da imagem). (4) **Prévia do Square Plus** no editor de perfil: botão libera os itens da Loja só para ver (decoração, efeito, moldura, placa; "Aplicar" mostra no cartão); nada é salvo; ao tentar salvar aparece "Assinar o Square Plus" ou "Sair do modo prévia"; fechar o editor/configurações apaga a prévia. Testes 199 OK. Textos que passam do botão: apliquei uma regra geral; se ainda houver algum, mande print.

- **Login novo (2026-11-25):** a tela de login perdeu o QR Code (agora só e-mail/usuário + senha). Nova opção discreta "Entrar com o código do autenticador": a pessoa digita e-mail/usuário + código de 6 números do Google Authenticator e entra sem senha, **só se a conta já ligou a verificação em duas etapas** (qualquer falha dá a mesma mensagem, para ninguém descobrir se há conta). Backend: rota `/login/totp` na função `auth` (versão 7 publicada; limites de tentativas). A ativação da 2FA (QR uma vez + 8 códigos de recuperação) já existia e agora aparece em Configurações > **Privacidade e segurança** > Segurança da conta (também continua em Conta). O login/aprovação por QR no backend e em `app.js` (`qr*`) ficaram sem uso na tela (podem ser apagados depois). Testes 201 OK. **Não testado ao vivo** (precisa de uma conta com 2FA ligada).

- **2026-11-26 (tarde) — Domínio shiqi.com.br no ar + correções:** (1) DNS liberado: Vercel enxerga o registro A (`misconfigured: false`) e o Resend marcou o domínio como **verified** (DKIM, rsend, send). Função `auth` **v9** publicada com remetente padrão `Shiqi <nao-responda@shiqi.com.br>`, `SITE_URL` padrão `https://shiqi.com.br` e origens `shiqi.com.br`/`www` liberadas (CORS); e-mails agora saem com o nome Shiqi. (2) **Arquivo `supabase/functions/auth/index.ts` estava CORTADO no GitHub** (50 linhas, desde o commit 656d18c; o Supabase tinha a versão completa): restaurado a partir da versão publicada (v8) e conferido. (3) **Celular:** a lista de membros agora começa FECHADA (só abre no ícone de membros; no computador continua aberta); o site já lembrava a última tela/servidor/canal. (4) `desktop/main.js` e `offline.html` apontam para `https://shiqi.com.br/`; versão do app 1.0.2. Testes 201 OK. **Falta:** conferir o site em https://shiqi.com.br e testar cadastro com e-mail de amigo.

- **2026-11-26 (noite) — Conferência para o teste com amigos:** `https://shiqi.com.br` carrega (título "Shiqi"); `GET /functions/v1/auth/health` responde `ok`, `site: https://shiqi.com.br`, `email_configured: true` (então não há segredo `SITE_URL` antigo sobrescrevendo). **Login da branch do ChatGPT:** analisado — na `shiqi-parallel-dev` o `auth/index.ts` é o arquivo cortado (stub) e o verificador de JWT em Rust (`services/core/src/auth.rs`) ainda não está ligado a nenhuma tela/rota; **nada de login para trazer à `main` por enquanto**. O login que vale é o da função `auth` v9 (já no ar). Comparação visual (51 telas, computador/tablet/celular) branch × `main`: idêntico; 201 testes OK nos dois.

- **2026-11-26 (23h40) — Erro "Algo deu errado" no cadastro (amigo):** causa: o Supabase Auth exige senha com minúscula, maiúscula, número **e símbolo**, mas o site/função só pediam 8 caracteres; a senha do amigo (sem símbolo/maiúscula) era recusada pelo Supabase e a função devolvia erro 500 genérico. Correção: função `auth` **v10** valida a mesma regra e responde erro claro (`weak_password`: "A senha precisa ter letra maiúscula, minúscula, número e símbolo (ex.: !@#)."); `site/app.js` valida no formulário (`passStrongOk`) e a dica do campo senha agora diz a regra (só texto, sem mudar layout). Testes 201 OK. **Ainda pedir à pessoa:** conferir a tela "Mudar senha" em Configurações (usa o Supabase direto; vale a mesma regra).

## Grande atualização da branch `shiqi-parallel-dev` (ChatGPT) — preparação (2026-11-26)

**O que a branch tem hoje** (62 arquivos, 10.261 linhas, 36 commits, tudo de `alexssnw`; só mexe em `shiqi-parallel/` + 1 workflow): cópia do site em `shiqi-parallel/apps/web/` (apontando para o Supabase paralelo `ujdosskjycrdkcgsswfa`, CSP própria), serviço novo em **Rust** (`services/core`: verificador de JWT do Supabase, validação de anexos, Dockerfile), cópia das migrações 0001–0025 (sem as de música 0011/0012; **0025 é nova: salas de voz de 6 → 10 pessoas** com trava contra entradas simultâneas), e 6 documentos de auditoria (`docs/`). O `.github/workflows/shiqi-core.yml` só roda na própria branch (não dispara na `main`). Requisito dela: **mudar a tecnologia sem mudar design nem funções**; música saiu do escopo só da cópia.

**Pontos de atenção antes de juntar com a `main`:**
- [ ] A cópia do site é um **retrato antigo**: `app.js` e `shell.css` já diferem da `main` (a `main` ganhou a lista de membros fechada no celular, domínio shiqi.com.br, etc.). Nada dela deve sobrescrever `site/`.
- [ ] O `index.ts` da função `auth` na branch é o **arquivo cortado (50 linhas)**; o correto é o da `main` (restaurado em 2026-11-26, função v9).
- [ ] A migração **0025 (voz com 10)** não existe na `main`/Supabase original; a `main` e o app dizem 6. Decidir com a pessoa se sobe para 10 (e testar).
- [ ] O banco paralelo tem schema experimental de 5 tabelas, incompatível; a base de servidores/canais/eventos (migração inicial) nunca esteve no Git — a pessoa pode precisar exportar só a **estrutura** do Supabase original (sem dados).
- [ ] Nenhuma migração/função deve ser aplicada no Supabase original pela outra IA; Claude revisa e aplica.
- [ ] **Teste de design idêntico:** capturas de tela (celular e computador) do preview da branch × site original, lado a lado; qualquer diferença visual bloqueia o merge.
- [ ] Ao receber: `git diff --stat main...origin/shiqi-parallel-dev`, rodar `node tests/smoke.js`, abrir preview da Vercel e comparar telas; só depois decidir o merge com a pessoa.

**Decisão da pessoa (2026-11-26) — regra máxima:** é **inegociável** mudar o design, o layout ou qualquer coisa visível. O Rust entra para a plataforma ficar mais fluida, leve e rápida; o ChatGPT trabalha no projeto paralelo para **agregar** ao projeto principal, sem alterar visual nem funções. O `agents.md` e o `task.md` da raiz mandam; o ChatGPT segue.

**Divisão combinada:** Claude = produção (`main`, Supabase/Vercel originais, domínio, e-mails, app de PC, testes); ChatGPT = migração paralela (`shiqi-parallel/`, Rust, auditorias). Regras completas em `agents.md` ("Trabalho em dupla").

- **Leitura da branch `shiqi-parallel-dev` (2026-11-27 noite, só leitura, nada mesclado):** 348 commits novos (92fa3cf), todos do ChatGPT. **O que tem de novo:** (1) serviço Rust `services/core` com verificador de login (`auth.rs`), proxy de upload de anexos que repassa o JWT do usuário ao Storage (mantém as regras de segurança), CORS restrito, Dockerfile, CI e guia de deploy; já publicado num serviço Railway paralelo; (2) banco paralelo: cutover canônico aplicado no Supabase `ujdosskjycrdkcgsswfa` (tabelas antigas viraram `legacy_*`), com SQLs canônicos, relatório de segurança, plano de rollback e matriz de paridade de funções em `shiqi-parallel/docs/`; (3) frontend paralelo (`shiqi-parallel/apps/web`): anexos agora privados com link assinado de 60 s, envio de imagem pelo Rust, mensagens de erro novas (só textos de erro; sem mudança de layout). Upload real de imagem e testes com duas contas (RLS/Realtime) **ficaram adiados/pendentes**. **ATENÇÃO antes de qualquer merge:** (a) a branch também alterou arquivos FORA da pista dela: `site/config.js` aponta para o Supabase PARALELO (mesclar derrubaria o site de produção), `site/app.js` é versão antiga (sem a regra de senha forte e sem lista de membros fechada no celular), `agents.md`, `task.md`, `.github/workflows/shiqi-core.yml`; nada disso pode entrar. (b) a `main` tem 5 commits que a branch não tem. (c) Para trazer só o que vale: copiar seletivamente `services/core` e, se a pessoa autorizar, as mudanças de anexos do `apps/web/app.js` reaplicadas em cima do `site/app.js` atual; anexo privado exige mudar o bucket e a política no Supabase ORIGINAL (migração a revisar por mim). Rust ainda não está ligado ao login em produção.

- **2026-11-29 (noite) — Descoberta: o ChatGPT (conta `alexssnw`) já integrou na `main` e aplicou no banco de PRODUÇÃO, sem registro neste arquivo.** Na `main` (33 commits, até `dc41cf4`): serviço Rust em `services/core` + workflow `rust-core.yml`; `site/core-client.js` (envio de anexos pelo Rust, `https://shiqi-core-production.up.railway.app`); `site/config.js` agora escolhe o ambiente pelo endereço (produção `shiqi.com.br`, previews paralelos, e **qualquer outro endereço fica sem banco, de propósito**); rotas limpas (`/configuracoes` etc.) em `vercel.json`; voz com botão "assistir transmissão" e recuperação de WebRTC; perfil/avatar corrigidos; nome de usuário com maiúsculas; e-mail de aviso ao ativar 2FA; validação da sessão guardada antes de abrir o app. **Banco de produção (migrações já aplicadas em 29/11 à noite):** `dm_member_visibility_guard`, `shiqi_aal2_wrappers_production`, `shiqi_aal2_execute_rls_guard_production` (exige 2ª etapa/AAL2 nas funções sensíveis), `shiqi_private_attachments_production` (anexos privados), `mfa_resend_security_notifications`, `username_case_sensitive_identity`, `friend_request_profile_visibility` (arquivos 0027–0032 no repositório). **Problemas vistos por mim:** (1) `tests/smoke.js` quebrou: roda em `localhost:3100`, e o novo `config.js` não dá banco para esse endereço, então o teste não passa do login; **os 201 testes não são mais confiáveis até o teste ser ajustado**; (2) este `task.md` não tinha nada disso; (3) ainda não conferi no ar se login, anexos privados e 2FA funcionam para contas antigas. Próximo: ajustar os testes, conferir o site no ar, revisar as migrações 0027–0032 e atualizar o resto deste arquivo.

## Como publicar o site

**Desde 2026-11-19 a Vercel está ligada ao GitHub:** cada `git push` na `main` publica sozinho. Configuração do projeto `square-chat` (Vercel): Root Directory = `site`, sem Build Command e sem Output Directory. O `vercel.json` usado é o de `site/vercel.json`.
1. Mude os arquivos em `site/`, rode `node tests/smoke.js`, faça commit e `git push origin main`.
2. Espere ~1 min e confira no ar (`https://square-chat-silk.vercel.app/`), por exemplo se o `app.js` novo está lá. Se precisar forçar: `create_deployment` com `gitSource` (`type: github`, org `steamconnectalex-collab`, repo `square`, ref `main`, sha do commit) e `target: production`.
- `deploy/fetch.sh` ficou sem uso (era o método antigo, sem a ligação com o GitHub). **Não** coloque `buildCommand = sh fetch.sh …` de novo: com a ligação ativa, isso gera 404 (aconteceu em 2026-11-19, ver "Registro de sessões").

## O que ainda falta fazer

- [ ] Ativação externa da etapa Presentes/GIFs: configurar `GIPHY_API_KEY`, publicar `gif-search` com JWT e republicar `mercadopago` para a caixa de presentes. O botão de presente do chat abre a Loja; o envio é concluído no fluxo de presentear um item já adquirido. Configurações: conferir efeitos restantes na validação geral. Painel inicial: notícias e jogos grátis ainda são demonstração (a música agora é real).
- [ ] Contato oficial (e-mail) nas páginas `termos.html` e `privacidade.html` e revisão por um advogado antes do lançamento.
- [ ] Voz: testar com duas pessoas reais; se alguém não ouvir, adicionar servidor TURN (serviço pago/externo).
- [ ] Verificar um domínio no Resend e trocar o remetente (hoje `onboarding@resend.dev`, que só entrega para o e-mail da conta Resend e pode cair no spam).
- [ ] Ligar a proteção contra senhas vazadas no painel do Supabase (Authentication → Sign In / Providers → Password security; costuma exigir o plano Pro). O alerta aparece no verificador de segurança do Supabase.
- [ ] Decidir sobre login por telefone (hoje não existe). Idade mínima já é 13 anos (pode mudar).

## Erros a corrigir

- Nenhum erro conhecido no momento. 

## Próximo passo

(2026-11-26) **Renomear para Shiqi:** a pessoa decidiu que o nome da plataforma será **Shiqi** e o domínio **shiqi.com.br** (compra pelo Registro.br, feita pela própria pessoa). Depois da compra: (1) verificar o domínio no Resend (registros DNS no Registro.br) e definir o segredo `RESEND_FROM` (ex.: `Shiqi <nao-responda@shiqi.com.br>`) + `BRAND_NAME`; (2) apontar o domínio para o projeto da Vercel e atualizar `SITE_URL`/`EXTRA_ORIGINS` na função `auth`; (3) ~~trocar o nome "Square." por Shiqi~~ **feito em 2026-11-26** (site, termos, home, app de PC, e-mails em `mail.ts`, testes 201 OK). Ficaram com o nome antigo só coisas internas (nomes de variáveis, repositório `square`, projeto Vercel `square-chat`, chave interna `square-v1`, `SquareQR`) para não quebrar nada. **A função `auth` publicada ainda tem o nome antigo nos e-mails: publicar de novo quando o domínio estiver pronto.** (4) Domínio `shiqi.com.br` já foi adicionado ao projeto da Vercel (com `www` redirecionando); falta a pessoa criar os registros DNS no Registro.br (A `216.198.79.1` e CNAME `www` → `459d5dd4f98e02cc.vercel-dns-017.com.`); o Registro.br estava com os DNS "em transição" por ~2h45 em 26/11 07:00.

(2026-11-22) Pessoa conferir Loja/Perfil no ar. Depois: decidir onde (ou se) voltam música, destaques e notícias; sistema de planos/Pontos/compras para liberar itens da Loja; remover do Supabase as tabelas de música se não voltarem.

Pessoa conferir o novo menu principal no ar (desktop e celular) e dizer onde ficam música, servidores destaque, fixados e notícias. Pendente da pessoa: testar com duas contas reais (amizade, conversa privada, tempo real, foto, imagem, voz, banir) e os passos do painel (Vercel ↔ GitHub, senhas vazadas, domínio no Resend). Depois: GIFs/presentes, configurações, painel inicial com dados reais, servidor TURN se a voz falhar.

## Pendências externas (fazer por último — exigem conta/serviço fora da Square)
- [ ] **Certificado de assinatura de código (Windows)** (~US$100–300/ano) para tirar o aviso do SmartScreen; **conta Apple Developer** (US$99/ano) se quiser versão para Mac.

Combinado com a pessoa em 2026-11-23: o que precisa de conta em aplicativo externo fica aqui.
- [ ] **Pagamentos, planos (Square Plus), Pontos, Impulso pago, Assinaturas, Cobrança, compra de itens da Loja e presentes:** precisa de um processador de pagamento (ex.: Stripe, Mercado Pago) e conta de empresa.
- [ ] **Filtro de conteúdo sensível em imagens:** precisa de um serviço de moderação de imagem (ex.: Google Vision SafeSearch, AWS Rekognition).
- [ ] **GIPHY:** código do seletor já integrado; falta cadastrar uma chave de desenvolvedor e guardar `GIPHY_API_KEY` nos secrets do Supabase, publicar a Edge Function `gif-search` com JWT obrigatório e validar busca real. O CSP já libera o CDN `*.giphy.com`.
- [ ] **Apps conectados (Spotify, Twitch, YouTube, Steam etc.):** precisa registrar app de desenvolvedor em cada serviço (OAuth).
- [ ] **Telefone / verificação por SMS:** precisa de serviço de SMS (ex.: Twilio).
- [ ] **Servidor TURN para voz:** serviço externo (ex.: Twilio/Cloudflare TURN) se alguém não conseguir ouvir.
- [ ] **E-mail com domínio próprio (Resend):** verificar domínio para enviar a qualquer pessoa.
- [ ] **Proteção contra senhas vazadas (Supabase, plano Pro).**
- [ ] **Auditoria de funções SECURITY DEFINER:** o advisor lista 42 RPCs autenticadas; inspeção confirmou `search_path` vazio e ausência de execução por `anon`. Não revogar em lote: são operações usadas pelo app e precisam de revisão individual do corpo/autorizações antes de qualquer alteração.\n- [ ] **Proteção contra senhas vazadas:** advisor confirma desativada. A documentação atual do Supabase informa que a verificação nativa via Pwned Passwords está disponível apenas no plano Pro ou superior; não fazer upgrade nem alterar plano sem autorização.\n- [ ] **Outros idiomas:** precisa de traduções revisadas (pode ser feito por mim, mas a revisão é humana).
- [ ] **Revisão jurídica dos Termos/Privacidade e e-mail de contato.**

---

### 2026-12-10 — Cartão do próprio perfil
- Implementado no Preview: segundo toque no avatar dentro do menu inferior esquerdo abre o cartão do próprio usuário; o primeiro toque no botão inferior segue abrindo o menu. O cartão reutiliza a tela de perfil existente e carrega conexões externas como no perfil de terceiros.
- Nomes e avatares nas mensagens já apontavam para a ação `profile`; confirmado que `findPerson(myId())` retorna `A.me`, portanto o próprio cartão também abre ao clicar no nome/avatar nas mensagens.
- Atualizados `site/app.js`, `site/shell.css` e `tests/smoke.js`; teste cobre o fluxo de abrir menu e tocar no avatar próprio.
- **Pendente:** executar smoke/CI e conferir o fluxo no Preview em celular e desktop. Produção não foi alterada.
## Registro de sessões

### 2026-11-16
- **Feito:** backend e banco criados e testados; site real publicado; e-mails reais ligados; login confirmado pela pessoa; criados `agents.md` e `task.md`; projeto organizado em pasta única; home levada para o site real; repositório GitHub conectado.
- **Problemas:** a primeira publicação na Vercel saiu sem dois arquivos (`app.js` e `qr.js`); foi corrigida com uma nova publicação completa. Depois, o envio direto do GitHub para a Vercel foi recusado 3 vezes (limite de consultas do GitHub, erro 429); resolvido com `deploy/fetch.sh` (a Vercel baixa os arquivos do GitHub durante a publicação).
- **Feito (final do dia):** etapas 2 e 3 concluídas: site completo no ar na Vercel e projeto completo no GitHub (`main`).
- **Próximo passo:** a pessoa testa o site; ligar Vercel ↔ GitHub pelo painel da Vercel (passo da pessoa); depois, chat com dados reais.

### 2026-11-18
- **Feito:** migração 0003; site ligado ao banco (servidores, canais, chat, convites, perfil, presença); testes atualizados (47 OK).
- **Problemas:** no meio do caminho faltavam ligar os campos das janelas, o envio com Enter e o carregamento do histórico ao abrir o canal; corrigidos e cobertos pelos testes.
- **Próximo passo:** ver "Próximo passo" acima.
- **Feito (tarde):** foto de perfil publicada; migração 0005 e site de amigos/conversas privadas prontos e testados (71 OK). **Problema:** repositório ficou privado e a publicação falhou (404). Próximo passo: ver acima.
- **2026-11-19:** etapas 6, 7 e 8 feitas (migrações 0007, 0008, 0009, `aceite_dos_termos`; função `auth` v5). Testes 93 OK. Sem erros pendentes. Próximo passo: ver acima.
- **Resolvido:** repositório voltou a ser público e a etapa 5 foi publicada (`dpl_2y69UbKFG1yaoR533Lt6iMc5mAQm`).
- **2026-11-19 (tarde):** app de música (migrações 0010 registro, 0011 registro, 0012 aplicada). A pasta de trabalho tinha sido reiniciada: o repositório foi clonado de novo do GitHub. Testes 107 OK.
- **2026-11-19 (noite):** a pessoa abriu o site e deu 404. Causa: ela tinha ligado a Vercel ao GitHub; a publicação automática usou as configurações antigas do projeto (`sh fetch.sh …`, pasta `out`), que não existem na raiz do repositório, e o site ficou sem arquivos. Correção: Root Directory = `site`, comandos de build apagados, nova publicação (`dpl_DBdm7AFBXtkKS9xu81qbg5h8ACAe`, commit `d44b852`); a raiz voltou a responder 200 com os cabeçalhos de segurança novos.
- **2026-11-20:** card de servidores (migração 0013, carrossel, Explorar, Servidores fixados). Testes 121 OK. Próximo passo: ver acima.
- **2026-11-20 (tarde):** card Servidores destaque (migração 0014; a pasta tinha trabalho sem commit de uma sessão travada: o arquivo local 0014 estava desatualizado e foi trocado pelo SQL realmente aplicado). Testes 125 OK. Próximo passo: ver acima.
- **2026-11-21:** Configurações (migrações 0015 e 0016, 4 arquivos novos em `site/`). A pasta tinha trabalho sem commit de uma sessão travada (telas prontas, sem estilo nem ligação): conferi, escrevi o estilo e liguei ao app. Testes 138 OK. Próximo passo: a pessoa conferir no ar; depois aplicar de verdade as permissões de DM e de pedido de amizade.
- **2026-11-21 (tarde):** novo menu principal (migração 0017, `site/shell.css`, `app.js`, testes reescritos: 130 OK). A pasta tinha trabalho sem commit de uma sessão travada (JS e CSS prontos, testes ainda no painel antigo): conferi, ajustei os testes e publiquei. Código morto do painel antigo (`hubHTML` e ajudantes) ainda está em `app.js`; pode ser apagado depois que a pessoa decidir onde ficam música/destaques. Próximo passo: ver acima.

### 2026-11-22
- **Feito:** Loja, Missões, Plus, editor de perfil, limpeza de código morto, testes (152 OK). A pasta tinha trabalho sem commit de uma sessão travada (limpeza do `app.js`, `loja.js` sem estilo e com erro de carregamento): corrigi, estilizei e liguei. **Problema achado:** índice negativo no `loja.js` (`>>` em vez de `>>>`) impedia o arquivo de carregar. Próximo passo: ver acima.

### 2026-11-24
- **Feito:** Etapa C completa (conta, 2 etapas, DMs por servidor), reações, figurinhas, eventos, tópicos (migrações 0019 a 0022; função `auth` v6). Testes 184 OK. **Pendente da pessoa:** conferir ao vivo com contas reais (2 etapas, troca de e-mail, privacidade do perfil, DMs, tópicos). **Próximo passo:** resto da Etapa D (Impulso, Inventário, privacidade nas atividades, Central da Família); o que depender de serviço externo está em "Pendências externas".

- **2026-11-24 (noite):** chamada de voz nova (migração 0023, telas 1 e 2, câmera/tela/efeitos). Testes 193 OK (195 após a versão PC). Próximo passo: a pessoa testar com duas contas (celular + computador); mandar print do computador se quiser outro visual; depois voltar à Etapa D.

- **2026-11-25:** app para computador (Electron) em `desktop/` + workflow do GitHub; botão Baixar; Permissions-Policy corrigida. Próximo passo: esperar o GitHub Actions gerar o instalador (a tag não pôde ser enviada daqui), baixar o instalador na página de Releases e testar no Windows.

### 2026-11-23
- **Feito:** decoração de avatar corrigida; skeleton UI; permissões de amizade (migração 0018), filtro de spam e Apertar para Falar. Testes 164 OK. **Próximo passo:** a pessoa conferir no ar; decidir sobre tema escuro, trocar e-mail, 2 etapas e excluir conta (precisam de backend novo).

### 2026-12-02 (continuação)
- **Feito na `main`:** correção da tela Privacidade nas atividades e da aba Atividade do perfil. Os controles falsos foram substituídos por informação clara de que a integração de publicação ainda não existe; preferência padrão de compartilhamento ajustada para desligada e resumo de privacidade corrigido. Commits: `4a8f98f`, `58880dd`, `edee312`; registro: `fdef687`.
- **Auditoria Supabase:** todas as tabelas públicas observadas estão com RLS habilitado. 13 tabelas internas sem políticas seguem inacessíveis diretamente (não adicionar políticas permissivas). As 42 funções SECURITY DEFINER observadas usam `search_path` vazio e não são executáveis por `anon`; os RPCs autenticados não foram revogados em lote porque isso quebraria funcionalidades. A proteção nativa contra senhas vazadas está desativada e requer Supabase Pro segundo a documentação atual; manter como pendência sem upgrade.
- **Ainda falta:** executar `node tests/smoke.js` no ambiente de desenvolvimento e fazer teste real com duas contas; publicar somente quando o limite diário gratuito da Vercel permitir.

### 2026-12-02 — Continuidade: testes automatizados
- [x] Adicionados dois checks ao smoke browser para confirmar que a tela de privacidade não apresenta controles de compartilhamento de atividade inexistentes e informa que nenhuma atividade é transmitida.
- [x] Criado workflow GitHub Actions `.github/workflows/site-smoke.yml`: executa Playwright/Chromium e o contrato do Mercado Pago em push/PR na `main`, sem depender da Vercel nem de Railway.
- [ ] Aguardar a execução do workflow após os commits e corrigir qualquer falha antes de considerar a rodada validada.
- [x] Corrigida a configuração de publicação na raiz: criado `vercel.json` com `outputDirectory: "site"`, preservando cabeçalhos de segurança e rewrites existentes. A configuração anterior estava apenas em `site/vercel.json`, enquanto os logs da Vercel mostravam build pela raiz `.` e saída vazia em 52 ms.
- [ ] Validar a próxima publicação Vercel verificando arquivos estáticos e resposta das rotas antes de considerar o domínio oficial atualizado. A implantação anterior `dpl_2GdquRkxzXQVaAC2vEUdphURQR5a` está `READY`, mas os logs indicam que nenhum arquivo foi preparado; não tratar `READY` como publicação funcional.
- [ ] Confirmar execução do workflow `Site smoke tests` na Actions; a consulta ao commit `e2122590a623d8d8d4ef440821c69bddb71f3a41` não retornou runs associados.

### 2026-12-06 — PR #43 e próxima configuração
- PR #43 integrado à `main` pelo commit `588ed959`; checks de código e smoke aprovados. Vercel Production deployment `dpl_7vqBqLe9BSEBCevCC17Jjax9zGu8` está `READY` com aliases `shiqi.com.br` e `www.shiqi.com.br`.
- A migration `20261205200000_enforce_dm_preferences_for_existing_conversations.sql` agora consta no histórico do Supabase de produção. Consulta somente de leitura confirmou as funções `dm_allowed`, `is_channel_member`, `can_post` e `aal2_impl__open_dm` com as regras novas; `can_post` preserva a proteção do estado `request`. O check Supabase Preview do PR foi `skipped`, mas a migration acabou aplicada após o merge. A privacidade de DMs está ativa em produção.
- Iniciada a Central da Família na branch `feat/family-center-settings`: auditoria encontrou apenas o botão `family` que exibia `SOON`, sem tabelas ou RPCs. Implementados na branch e PR #44 aberto: tabelas isoladas com RLS e sem grants diretos, convites de 128 bits (hash, uso único, 20 min, rate limit), vínculo adulto/adolescente, aprovação do adolescente, revogação, listagem restrita ao participante, revogação automática após bloqueio, wrappers AAL2 e UI transparente sobre limites de privacidade. Teste PostgreSQL descartável passou após correções de sintaxe; JS, Rust, Clippy, release e tipos Edge Functions passaram. Smoke do site e contrato estático de família passaram. Sem Supabase Preview vinculado, sem migration aplicada, sem deploy e sem teste com contas reais.

### 2026-12-06 — Continuidade e privacidade
- PR #42 integrado à `main` pelo commit `34fed2f`; CI passou e o deploy de produção da Vercel foi confirmado como `READY`. Nenhuma migration ou alteração no Supabase foi aplicada nesta entrega.
- Retomada da correção de privacidade das DMs existentes. O PR #40 estava em conflito com a `main` após os merges recentes; será reaberto em branch atualizada, com os contratos cobrindo leitura, envio, anexos e preferências recíprocas. A migration não será aplicada automaticamente.

### 2026-12-05 — Filtros de spam e continuidade
- PR #41 integrado à `main` pelo merge `218896e66efecfedd99aaf20e1eeb5e92a3a468d`; todos os checks passaram. Nenhuma migration, alteração no banco ou deploy manual de produção foi executado.
- Iniciada a melhoria de confiabilidade do ciclo de vida da conta: não declarar desativação/exclusão concluída quando a revogação de sessões ou a remoção de arquivos falhar. Branch `fix/account-lifecycle-reliability`; sem alteração de banco.

### 2026-12-05 — Filtros de spam
- Iniciada auditoria do filtro existente em `site/app.js` e da opção `spam` em `site/settings-pages.js`. O filtro atual recolhe mensagens com dois ou mais links ou encurtadores conhecidos; a interface promete uma caixa de spam que não existe. A próxima alteração vai alinhar a descrição ao comportamento real e acrescentar sinais conservadores com cobertura no smoke test. Branch `fix/spam-filter-protection`.
- PR #40 permanece aberto com CI e smoke tests aprovados; a migration não foi aplicada e o merge está separado para evitar disparar uma aplicação de banco não autorizada.
- **Implementação de spam preparada:** `site/app.js` agora recolhe mensagens com 2+ links, encurtadores conhecidos ou um único link acompanhado de frases típicas de isca promocional; mensagens próprias e amigos no modo `unknown` continuam fora do filtro. A descrição da configuração foi corrigida: não existe caixa de spam separada, a mensagem fica recolhida no chat e pode ser revelada. `tests/smoke.js` cobre link legítimo, isca com link e encurtador. Aguardando CI; nenhuma mensagem é apagada e nenhuma alteração de backend/banco foi feita.

- [ ] **Web Push:** implementação na branch `feat/web-push-background-notifications`; migration e Edge Function adicionadas ao repositório, sem aplicação no projeto Supabase nem deploy. Secrets VAPID ainda não configurados.

- [ ] **Web Push — ativação de ambiente:** migration `20261208190000_web_push_subscriptions.sql` e Edge Function `web-push` estão versionadas na branch `feat/web-push-background-notifications`; não foram aplicadas/deployadas no projeto Supabase/Vercel. Configurar `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `APP_ORIGINS` como secrets antes da ativação.

- [x] **Revisão de segurança Web Push:** envio não depende mais da assinatura do dispositivo remetente; notificações por cargo só atingem membros daquele cargo; ledger privado impede replay por par mensagem/destinatário e permite retomada de falhas ou leases expiradas.


### 2026-12-12 — Remoção do Liquid Glass
- **Solicitado:** rollback completo do recurso Liquid Glass porque o usuário não gostou do resultado.
- **Escopo:** remover a opção de Aparência, o valor padrão persistido no cliente, a classe CSS global, todos os estilos e prévia exclusivos, e as asserções do smoke. Preservar configurações do servidor em página inteira e demais estilos/correções compartilhados.
- **Ambiente:** somente `preview/isolated-paralelo`; nenhuma alteração em `main`, produção ou Supabase.
- **Validação:** pendente após o commit de remoção.

## 2026-12-12 — ECC no Preview

- Commit `af9aab02` em `preview/isolated-paralelo`. Nove guias do ECC 2.2.3 e licença MIT incorporados ao repositório.
- Validação local com Codex app-server, método skills/list. Os nove guias apareceram habilitados, sem erros. Metadados YAML e git diff --check aprovados.
- Mudança exclusiva de documentação e guias. Sem alterações no aplicativo, migrações ou Edge Functions. CI e deploy não verificados. Uso interativo em nova sessão ainda não testado.

## 2026-12-12 — Hook e MCP do ECC 2.2.3

- Configuração de projeto em preview/isolated-paralelo. O hook SessionStart retornou JSON válido em execução direta. Codex o detectou como pendente de confiança local.
- MCP chrome-devtools 1.10.1 habilitado em projeto confiável. Foram listadas 30 ferramentas. O teste list_pages retornou about:blank usando Chromium temporário com caminho explícito. Chrome estável ausente no ambiente padrão.
- Sem mudança no app, banco ou funções. CI e deploy não verificados. Pendente aprovação do hook e teste em nova sessão no computador de uso.

## 2026-12-12 — OpenDesign MCP no Preview

- Configuração de projeto e instalador automático do OpenDesign 0.27.4. O Chrome DevTools e o hook ECC permanecem configurados.
- Linux x64, Node 24.24.0. Download da revisão verificado no GitHub. Compilação limpa com espelho Git local da mesma revisão. Codex listou os dois servidores habilitados. Duas execuções do teste MCP encontraram 22 ferramentas e confirmaram list_projects. Windows ainda sem teste.
- Sem alterações no site, banco do Shiqi ou funções. CI e deploy não verificados. A integração fica no Git e os dados do OpenDesign ficam no computador.

## 2026-12-12 — Auditoria técnica e visual do Preview

- Base d4ce1bf. Centralização em Amigos, título duplicado no celular, nome da conexão em linha própria, largura do download e texto de Atividade. Comparação de telas no OpenDesign e revisão pelos guias ECC.
- Ajustes na validação de Steam com e sem vínculo, sessão de voz, alinhamento do chat, carregamento de imagem e espera do convite. O processo falha quando há FAIL ou erro de página. Novas verificações de geometria e dos submenus de áudio. O teste SQL de convites agora cria os papéis e a tabela mínima de perfis antes de usá-los.
- Local em Linux com Chromium e serviços simulados. 312 verificações aprovadas em cada fator de escala do navegador (1, 1.25 e 1.5), 21 contratos JS e 6 testes SQL em PostgreSQL 17.12 isolado. O teste de voz cobre troca de sessão e saída tardia do dispositivo anterior.
- Supabase Preview conferido em leitura. 73 nomes de migração correspondem ao repositório. Funções ativas auth v6, external-oauth v12, web-push v4 e mercadopago v1. gif-search continua pendente. Nenhuma alteração de banco ou função nesta entrega.
- Conferir CI Windows, implantação Vercel e validação com dois aparelhos reais antes da promoção. Nenhuma autorização de produção nesta etapa.

### Reações no chat e validação de c33a94a

- A Vercel publicou o Preview dpl_DGvTtZFfaHK5VbjqoVmpQSTgECtH. As rotas /app e /download responderam 200. GitHub Actions aprovou os grupos de banco, mas falhou na verificação de reação em Windows e Ubuntu.
- A regra antiga deslocava os botões de reação para a lateral. A lista agora ocupa o fluxo abaixo da mensagem ou imagem. O teste mantém o mesmo ID durante a rolagem e mede posição do botão visível, espaço vertical e altura do balão. Verificar a nova rodada do CI antes de promover.

## 2026-12-12 — Rascunho nas configurações do servidor

- O commit anterior cedbc26 passou nas seis combinações Windows de Chrome e Edge e nos testes do site. O Preview dpl_AUiBCXGn2FfFW25gT6cTmsK7vyPe serviu o CSS das reações atualizado.
- Agora o rodapé indica alterações não salvas. Voltar, Cancelar e Esc preservam o rascunho até o usuário escolher sair. A confirmação prioriza continuar editando. O navegador recebe um aviso de saída se a aba for fechada durante a edição. O controle de visibilidade tem nome acessível e largura própria.
- Revisão com os guias ECC e comparação de capturas de computador e celular no OpenDesign local. A revisão automática impediu uma instalação pelo npm. Foi usada a compilação já disponível do OpenDesign 0.27.4.
- Acompanhar a validação do novo commit na Vercel e no GitHub Actions. Não há mudanças no banco, Edge Functions ou produção.
- Validação local em Chromium no Linux com serviços simulados. 321 verificações de navegador e 21 testes de contrato aprovados. Sem erros de página.

- O primeiro ciclo Windows do commit 89f8dbe teve falha no Edge 100% ao verificar a cor do perfil após 300 ms. O teste agora aguarda a cor exata por até 5 segundos. O código da interface permanece igual.

## 2026-12-14 — Avatares no Preview

- Chat de 42 para 48 px, menu inferior de 38 para 42 px. Editar perfil preservado. Recuo calculado pelo diâmetro e espaçamento do avatar. Ajustados contador e testes de navegador.
- ECC com nove guias e SessionStart verificados. Revisão pelo guia design-review do OpenDesign com capturas locais antes e depois em 360 e 1366 px. Aplicativo OpenDesign ainda em instalação durante a revisão.
- Chromium com componentes isolados e CSS do site passou nas quatro larguras (360, 390, 768 e 1366 px) em modo normal, compacto e sem avatar. Sintaxe do smoke.js válida. Conferir CI e Preview autenticado.

## 2026-12-14 — Estabilização dos testes de Preview

- O banco temporário de server-invites agora inclui messages.thread_of e event_interest. A advertência anterior à regra recebe horário explícito para evitar empate de timestamps. PGlite executou 881 instruções incluindo rollback. Sem alteração de migrations ou dos bancos hospedados.
- A faixa de abas móvel reserva 10 px na rolagem horizontal. O arredondamento antes deixava a aba até 0,47 px fora da tela na reprodução local. Conferidas 32 combinações de larguras e posições com a correção. O teste original permanece sem tolerância extra.
- ECC verificado e OpenDesign com comparação antes/depois de Comunidade no Chromium em 360 px. A borda direita passou de 359,92 para 349,92 px. Conferir workflows do commit no Preview.

- 4861bfe passou nos cinco jobs de banco e segurança e no navegador Linux, incluindo Comunidade. A etapa seguinte revelou o contrato de chat ainda preso ao recuo de 57 px. Contrato atualizado e aprovado localmente para o cálculo com 5 px de margem, avatar de 48 px e intervalo de 10 px. Nenhuma alteração adicional no aplicativo.

## 2026-12-14 — Prévia local de imagem no chat

- Canais e DMs compartilham o compositor. Selecionar arquivo cria uma miniatura local. Remover conserva o texto. Enviar ou Enter inicia a classificação e o envio com legenda opcional. Troca de conversa ou sessão descarta a imagem. A lista de membros sobreposta recolhe ao anexar.
- ECC verificado e OpenDesign com capturas de 1440 e 375 px. Testes de chat passaram localmente com serviços simulados, incluindo ausência de upload antes do envio, remoção e legenda. Rota de download indisponível no início da execução local. Conferir CI completo.
- Supabase Preview consultado em leitura. Ícone e banner existentes vinculados a servidores, ambos não vazios. Pendente novo envio HTTP de ícone e banner via sessão autenticada. Sem alteração de banco ou produção.
