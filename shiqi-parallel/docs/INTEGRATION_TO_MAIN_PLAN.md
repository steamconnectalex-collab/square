# Plano de integração seletiva — SHIQI

Data da comparação: 2026-11-29

## Estado das branches

- main HEAD: abe6dd8c0c4fc950d67ee04f430571fcfcb35bf1
- shiqi-parallel-dev HEAD: d2ea3b2b347e176b0e305cbe8e62424a34aec129
- Comparação GitHub: 7 commits exclusivos da main; 556 commits exclusivos da branch paralela.
- As branches estão divergentes. Um merge integral da branch paralela levaria toda a árvore shiqi-parallel, histórico de desenvolvimento, arquivos de ambiente e versões paralelas de Auth/configuração. Não fazer merge integral.

## Sete commits exclusivos da main a preservar

1. 416043f2 — Domínio shiqi.com.br, remetente oficial, Auth restaurada, membros fechados no mobile e desktop 1.0.2.
2. d6567e18 — Regras de trabalho em dupla.
3. be1a597c — Design intocável, Rust como camada de desempenho e raiz como fonte de verdade.
4. 8e218185 — Revisão do domínio/Auth/login.
5. 225925f4 — Cadastro com senha forte e Auth v10.
6. 1a990749 — Resumo dos riscos do merge.
7. abe6dd8c — Planejamento do enforcement MFA AAL2.

Arquivos principais que devem permanecer como base da main:
- site/app.js
- desktop/main.js, desktop/offline.html e desktop/package.json
- supabase/functions/auth/index.ts (Auth v10)
- supabase/functions/auth/mail.ts (remetente oficial)
- agents.md e task.md da raiz

## Estratégia

Criar uma branch de integração a partir da main atual somente depois de o paralelo passar nos testes reais. Portar os componentes necessários por arquivo/patch, não por merge de histórico.

### A. Backend Rust
- Portar shiqi-parallel/services/core para services/core.
- Preservar validação JWT/JWKS, rotas de anexos, CORS estrito, health/readiness e Storage com JWT do usuário.
- Configurar CORE_URL e credenciais no ambiente de produção; nunca copiar secrets do paralelo.
- Integrar o workflow CI sem importar os artefatos de desenvolvimento da branch paralela.

### B. Frontend
- Usar site/ da main como fonte de verdade.
- Portar apenas a chamada de upload de attachments para o serviço Rust, preservando avatar via Supabase Storage e signed URLs de 60 segundos.
- Preservar config.js da main apontando para o projeto Supabase de produção; não copiar a configuração do projeto paralelo.
- Preservar integralmente design, navegação, mobile, desktop e recursos existentes.

### C. Auth Edge Function
- Partir da Auth v10 da main.
- Preservar validação de senha forte/HIBP, domínio, remetente oficial e SITE_URL de produção.
- Portar seletivamente do paralelo os recursos adicionais de revogação de sessões, limpeza de objetos do Storage na exclusão e signOut local, depois de revisar compatibilidade.
- Combinar origens permitidas de produção e preview somente quando necessário.
- Não substituir mail.ts da main pelo remetente de desenvolvimento do paralelo.

### D. Banco e MFA AAL2
- Portar migration 0026 e seu espelho canônico somente após aplicar e validar no Supabase paralelo.
- A migration exige 39 RPCs no ambiente real; CI testa as 39 assinaturas reais mais três funções auxiliares.
- Confirmar que private não está listado em Project Settings > API > Exposed schemas.
- Testar login/TOTP com conta de teste, AAL1/AAL2, duas identidades, RLS, Storage e Realtime.
- Nunca migrar para produção sem autorização expressa e rollback revisado.

### E. Ordem de integração
1. Confirmar private não exposto e obter aprovação para aplicar 0026 no Supabase paralelo.
2. Aplicar migration no paralelo e verificar wrappers, policies, ACLs e schema cache.
3. Testar Auth real com MFA e duas contas.
4. Concluir validação de /v1/me e RLS/Realtime; upload real continua adiado até o usuário liberar.
5. Criar branch de integração a partir da main atual.
6. Portar Rust e upload frontend seletivamente.
7. Mesclar Auth v3 adicional com Auth v10 da main, preservando domínio/remetente.
8. Executar CI, preview e smoke completo.
9. Só então preparar cutover de produção, com autorização expressa.

## Limites
- Não alterar main nem produção durante a fase paralela.
- Não substituir arquivos oficiais de domínio, remetente, desktop ou config.
- Não trazer a pasta shiqi-parallel inteira para produção.
- Não compartilhar JWT, service role key ou secrets em commits/logs.
- Upload real de imagem permanece adiado por decisão do usuário.


## Atualização — teste manual MFA (2026-11-29)

O usuário confirmou ativação do Google Authenticator, logout e novo login com e-mail/senha seguido de desafio TOTP obrigatório. O código de seis dígitos foi aceito e o login concluído no preview paralelo. O teste manual de login está aprovado. Restam confirmar JWT AAL2, testes AAL1/AAL2 de RPC/RLS, isolamento entre duas contas, Storage e Realtime. A UI ainda deve explicitar o estado MFA ativo e exigir reautenticação para desativar. Nenhuma alteração em main/produção. Códigos de recuperação exibidos em captura devem ser considerados comprometidos e regenerados.
