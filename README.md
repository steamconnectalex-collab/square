# Shiqi

Plataforma de chat e comunidade em português, com frontend estático, backend Supabase e envio de e-mails pelo Resend.

- **Produção:** https://shiqi.com.br
- **Repositório:** https://github.com/steamconnectalex-collab/square
- **Estado e histórico de tarefas:** [`task.md`](task.md)
- **Regras para agentes de desenvolvimento:** [`agents.md`](agents.md)

## Arquitetura

| Camada | Local | Serviço |
|---|---|---|
| Frontend | `site/` | Vercel, projeto `square-chat`; HTML, CSS e JavaScript sem etapa de build |
| Banco e autenticação | `supabase/migrations/`, `supabase/functions/` | Supabase de produção, projeto `square` |
| E-mails transacionais | `supabase/functions/auth/mail.ts` | Resend; segredos mantidos no Supabase |
| Serviço Rust / núcleo | `services/core/` | Serviço separado já existente; não presumir disponibilidade nem alterar Railway sem necessidade |
| Aplicativo desktop | `desktop/` | Electron e workflows do GitHub Actions |
| Testes | `tests/` | Smoke tests Playwright e testes de contrato |
| Design compartilhado | `design/reference/`, `site/shiqi-theme.css` | Tokens, tema e referências visuais do Shiqi |

## Funcionalidades principais registradas

- Cadastro, login, recuperação de senha, MFA/2FA, sessões e controles de segurança.
- Servidores, canais, mensagens, presença, tempo real, amizades, solicitações, bloqueios, DMs e anexos.
- Chamadas de voz/vídeo e compartilhamento de tela, com infraestrutura de conectividade STUN/TURN/SFU já trabalhada; validar em chamadas reais antes de declarar qualidade garantida.
- Perfil, avatar, editor, configurações, loja, missões e planos.
- Central administrativa antifraude integrada em modal no aplicativo, com acesso exclusivo ao administrador.
- Integração Mercado Pago em modo Sandbox para fluxos de assinatura e webhooks; **não considerar pagamentos reais habilitados** sem validação e autorização explícitas.
- Loja de jogos Marvel Rivals reconstruída com base na referência visual enviada: banner panorâmico, 34 cards, filtros e layout responsivo. Os preços reproduzem a captura, não uma consulta atual ao parceiro; checkout não foi ativado.

Consulte `task.md` para detalhes, decisões, migrações, PRs, validações e pendências. Não inferir que uma funcionalidade está totalmente validada apenas porque seu código foi integrado.

## Desenvolvimento e validação

- Leia `agents.md` e `task.md` antes de alterar o projeto.
- Inspecione os arquivos e migrações existentes antes de editar.
- Rode `node tests/smoke.js` e os workflows pertinentes. Registre exatamente quais checks passaram e em qual commit.
- Frontend: merge na `main` pode disparar deploy automático da Vercel. Confirme o deployment e seus aliases antes de afirmar que está publicado.
- Backend: mudanças em Edge Functions Supabase precisam de publicação separada; merge no GitHub ou deploy da Vercel não publica funções Supabase.
- Nunca coloque tokens, senhas, chaves privadas ou dados pessoais no repositório.
- Prefira GitHub, Supabase e Vercel. Evite depender de novos recursos pagos no Railway enquanto essa restrição estiver vigente.

## Segredos

Nenhum segredo deve ser versionado. Exemplos de nomes de variáveis (não seus valores): `RESEND_API_KEY`, `RESEND_FROM`, `SITE_URL`, `MERCADOPAGO_ACCESS_TOKEN_TEST`, `MERCADOPAGO_WEBHOOK_SECRET_TEST` e demais credenciais. Guarde-os somente no gerenciador de segredos do serviço correspondente. Nunca copie valores secretos para documentação, logs ou PRs.

## Guias do ECC para o Codex

Os nove guias em [`.agents/skills`](.agents/skills) estão disponíveis ao abrir esta branch no Codex. Por exemplo, peça “Use $frontend-a11y para revisar a navegação por teclado no menu do servidor”. Veja a seleção por tarefa em [agents.md](agents.md).

Origem [ECC 2.2.3](https://github.com/affaan-m/ECC/tree/4adeee6732a12d1540f49a4d50a38ce8c97f9a53), sob [licença MIT](.agents/LICENSE-ECC). Foram copiados os arquivos SKILL.md de .agents/skills e, para frontend-a11y e postgres-patterns, de skills. A atualização é manual. A integração não instala hooks, servidores MCP ou o plugin global.
