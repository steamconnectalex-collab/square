# Shiqi — auditoria de lançamento

Revisão de 02/12/2026. Produção analisada a partir de `main` em `3cc4195` e dos arquivos públicos de `shiqi.com.br`. Desenvolvimento analisado a partir de `shiqi-parallel-dev` em `1ec8b56` e do preview autenticado na Vercel. O ECC orientou a auditoria de produção e de consistência visual. O OpenDesign forneceu referências locais de Discord e Linear para conferir papéis de cor, contraste, foco e densidade. Os quatro arquivos aprovados estão em [design-reference](design-reference).

## Situação por área

| Área | Produção | Desenvolvimento | Critério antes de lançar |
| --- | --- | --- | --- |
| Publicação | O domínio respondeu e serviu `app.js` e `style.css` iguais ao pai de `3cc4195`. O PR #22 ainda não aparece nesses arquivos. | O último preview confirmado serve o tema e a rota de Auth do Supabase paralelo. | Conferir o commit publicado pelos arquivos servidos e registrar uma publicação anterior para reversão. |
| Acesso e conta | A suíte com Supabase simulado parou esperando `#login-code`. O teste abre `localhost`, rejeitado por `site/config.js`, portanto o mock nunca recebeu a chamada de login. | A suíte com mock passou 198/198 e cobre senha, MFA, cadastro e recuperação. O usuário confirmou acesso real ao preview. O health remoto expõe um `SITE_URL` terminado em `.vercel.ap`, usado na montagem dos links de redefinição. | Corrigir a validação automatizada de produção e o URL paralelo. Testar cadastro, recuperação por e-mail e MFA com contas reais de teste. |
| Chat, voz e anexos | A `main` tem as correções do PR #22 e integração SFU. | O preview inclui o tema e a trilha Rust/Supabase paralela. Upload real segue pendente no acompanhamento. | Validar com duas contas em redes diferentes: convite, DM, mensagens em tempo real, anexos, voz, reconexão e bloqueio. Confirmar permissões com uma conta de fora da conversa. |
| Loja e Turbo | O contrato estático passou 71/71. O código de checkout usa credencial de teste e contém tratamento de notificações no backend. | Planos e comparação são navegáveis. O botão de inscrição informa que pagamento ainda está indisponível. | Antes de vender, validar compra e assinatura no sandbox, falha, cancelamento, reembolso e entrega única quando chegar uma notificação repetida. |
| Atendimento e privacidade | Termos e privacidade ainda declaram que o contato será informado antes do lançamento. | As páginas equivalentes usam texto provisório. | Definir canal de atendimento, publicar contato oficial e revisar os textos e procedimentos de privacidade. |
| Experiência visual | O domínio usa a aparência anterior. | Home, chat, acesso, perfil, configurações, loja e Turbo usam a base aprovada. A revisão corrigiu seleção do canal, superfície do compositor e indicação de foco no seletor de planos. | Revisar capturas em celular e desktop, teclado, tema escuro e páginas auxiliares antes de integrar. |

## Ordem de trabalho

1. **Estabilizar acesso e operação.** Rodar a suíte da `main` com um hostname/configuração de teste isolado, preservando a rejeição de origens desconhecidas no site, conferir o deploy do PR #22, corrigir a origem usada em links de recuperação no ambiente paralelo e confirmar entrega de e-mails de cadastro e recuperação. Registrar como detectar uma falha e voltar a uma versão validada.
2. **Validar o produto com duas contas de teste.** Executar o roteiro de chat, voz, arquivos e permissões. Conferir também criação e exclusão de conta, contorno de foco e navegação móvel. Uma sessão confirmada isoladamente não cobre esses percursos.
3. **Integrar a camada visual seletivamente.** Criar um PR sobre a `main` atual com os tokens e as adaptações de interface. Adaptar seletores ao HTML da produção e preservar a lógica atual de Auth, chat, SFU, cobrança e loja. Evitar merge integral. As árvores divergem também em funções, migrações e código de cobrança.
4. **Abrir um piloto fechado.** Após validar acesso, chat, suporte e privacidade, convidar um grupo pequeno. Registrar problemas e um responsável pela triagem. Cobrança fica para depois da aprovação do sandbox.
5. **Liberar cobrança gradualmente.** Validar o ciclo completo no Mercado Pago e conferir status de assinatura e entrega de itens após confirmação. Aprovar o plano de rollback antes de habilitar cobrança real.

Prepare **um piloto fechado**, condicionado às etapas de acesso, comunicação, suporte e privacidade. A prontidão de cobrança depende de testes em sandbox com evidência de ponta a ponta.
