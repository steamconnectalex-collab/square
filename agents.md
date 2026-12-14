# agents.md — Manual permanente da IA

## Regra obrigatória de entrega — link de Preview
Toda entrega de desenvolvimento deve incluir o link clicável do Preview da Shiqi (`https://square-chat-git-preview-isolated-paralelo-steamconnectalex-9536.vercel.app`), após conferir na Vercel o ambiente, status e commit efetivamente publicado. Informar se o deploy está pendente ou se a alteração é somente de backend e ainda não possui interface testável. Nunca apresentar produção como Preview nem promover automaticamente.


Estas regras valem para **qualquer IA** que trabalhe neste projeto (Claude ou outra), em qualquer conta ou sessão. Elas não mudam de uma conversa para outra. O estado atual do projeto fica em `task.md`.

A pessoa que está construindo este projeto é **iniciante**. Escreva e explique tudo em **português do Brasil**, de forma simples.

---

## 1. Ao começar uma sessão

1. **Leia o `task.md` inteiro antes de fazer qualquer coisa.** Ele diz o que o projeto é, o que já está pronto, o que está em andamento e qual é o próximo passo.
2. **Analise o código existente antes de modificá-lo.** Abra e leia os arquivos que vai mexer (e os que dependem deles). Nunca altere um arquivo "de memória" ou por suposição.
3. **Não recrie funcionalidades que já estão funcionando.** Se algo consta como concluído no `task.md`, não refaça: só mexa se a pessoa pedir ou se houver um erro registrado.

4. **Verifique ECC e OpenDesign em cada sessão de desenvolvimento** com `node .codex/check-workflow.mjs` na raiz. O comando testa os guias, executa o SessionStart manualmente e consulta o OpenDesign. A primeira execução pode instalar dependências. Aplique os guias relevantes e use o OpenDesign no planejamento ou revisão da interface. Registre em `task.md` o que verificou, o que utilizou e qualquer limitação. Um teste de conexão sozinho não comprova revisão visual.

## 2. Durante o trabalho

4. **Não apague arquivos sem necessidade.** Se apagar ou mover algo, diga qual arquivo e por quê. Na dúvida, não apague.
5. **Se houver erros, explique em linguagem simples.** Diga: o que aconteceu, por que aconteceu, o que você fez (ou o que a pessoa precisa fazer). Evite jargão; quando precisar de um termo técnico, explique-o em uma frase.
6. **É lei: atualize o `task.md` automaticamente, em tempo real.**
   - Ao **começar** uma tarefa: mova-a para "Em andamento agora".
   - Ao **concluir** uma tarefa: mova-a para "Concluído", com a data.
   - Ao **alterar** uma tarefa (mudou o escopo, foi dividida, cancelada): atualize a linha dela.
   - Ao **descobrir um erro**: registre em "Erros a corrigir"; ao corrigir, tire de lá.
   - Ao **surgir algo novo** a fazer: adicione em "O que ainda falta fazer".
   - Antes de adicionar uma tarefa, **procure se ela já existe** no arquivo, para não duplicar nem refazer o que já está feito.
   - Não deixe a atualização para o final: faça no momento em que acontece.
8. **Envie ao GitHub a cada tarefa concluída**, sempre exclusivamente para `preview/isolated-paralelo`. Nunca faça push, commit, merge ou deploy de código na `main`/produção sem autorização explícita do usuário. Nunca envie segredos (veja "Regras do projeto"). Se o envio falhar, avise a pessoa em linguagem simples.

## 3. Ao encerrar uma sessão

7. **Antes de encerrar (ou se a pessoa disser que vai trocar de conta), envie tudo ao GitHub e registre no `task.md`**, na seção "Registro de sessões": o que foi feito, os problemas encontrados e o próximo passo. Confira também se "Em andamento agora" e "Próximo passo" estão corretos para a próxima IA.

## Ambientes e publicação — regra operacional obrigatória

- **Todo desenvolvimento e toda validação devem ocorrer exclusivamente no Preview.** Branch Git: `preview/isolated-paralelo`; Supabase Preview: projeto `Paralelo`, ref `shmpnhabverirlkgmjat`; Vercel Preview: projeto `square-chat`, alias `square-chat-git-preview-isolated-paralelo-steamconnectalex-9536.vercel.app`.
- **É proibido trabalhar diretamente na produção.** Não alterar `main`, Supabase `square` (`vjkqyqdabypdylhoupha`), domínio `shiqi.com.br`, variáveis ou aliases de produção sem autorização explícita do usuário.
- Implementar e validar tudo no Preview primeiro. Só promover/mesclar para produção depois de testes aprovados e autorização explícita do usuário.
- Não copiar usuários, sessões, dados pessoais ou secrets da produção para o Preview. Preserve autenticação, voz, cobrança, dados e migrações de produção.
- As referências obrigatórias para novas telas são [DESIGN.md](design/reference/DESIGN.md), [tokens.json](design/reference/tokens.json), [theme.css](design/reference/theme.css) e [variables.css](design/reference/variables.css). A implementação compartilhada fica em [site/shiqi-theme.css](site/shiqi-theme.css).
- Aplique os papéis e a hierarquia das referências à identidade do Shiqi. Use os tokens validados, Plus Jakarta Sans e Inter, e preserve os componentes existentes. Confira contraste, teclado, tema escuro, movimento reduzido e telas pequenas. A cor Fuchsia inválida, os intervalos descritivos e as escalas divergentes dos anexos usam os valores validados do Shiqi.

## Regras do projeto

- **Segredos nunca entram em arquivos do projeto.** Chaves como `RESEND_API_KEY` ficam nos segredos do Supabase, nunca no código nem no GitHub. (A chave *publicável* do Supabase em `site/config.js` é pública por design e pode ficar.)
- **Não existe etapa de build no site.** Ele é HTML, CSS e JavaScript puros em `site/`. Não adicione frameworks ou ferramentas de build sem a pessoa pedir.
- **Testes:** depois de mudar o site, rode `node tests/smoke.js` (precisa do Playwright) e confira que tudo passa antes de publicar.
- **Texto na tela e mensagens de erro para o usuário final:** sempre em português do Brasil.
- **Publicação:** site e Edge Functions devem ser publicados somente nos ambientes Preview durante o desenvolvimento. Depois de publicar, confira cada camada no ambiente correto e registre no `task.md`.


## Estado operacional atualizado — 2026-12-03

- Repositório: `steamconnectalex-collab/square`; branch de desenvolvimento obrigatória: `preview/isolated-paralelo`; domínio oficial de produção: `shiqi.com.br` (não tocar sem autorização); Vercel project: `square-chat`; Supabase Preview: `Paralelo` (`shmpnhabverirlkgmjat`).
- **Preferência de infraestrutura:** priorize GitHub Actions, Vercel e Supabase. Não crie novos serviços nem dependa de Railway para avançar, pois o usuário pediu para evitar novos custos/limites do Railway. O que já existe pode permanecer.
- **Documentação obrigatória:** mantenha `task.md`, `README.md` e `agents.md` coerentes. Registre o que foi realmente feito, a data, PR/commit, validação, implantação e pendências. Não marque como validado algo que só foi revisado estaticamente.
- **Fluxo Git:** trabalhe exclusivamente na branch `preview/isolated-paralelo`, atualize os documentos e valide no Preview. Não abra PR para `main`, não faça merge para produção e não sobrescreva a `main` sem autorização explícita.
- **Separação de publicação:** deploy READY da Vercel comprova o frontend daquele commit, não comprova deploy de Supabase Edge Functions, migrations nem serviços externos. Para funções, confira a versão/estado no Supabase; para migrations, confirme aplicação e efeito no banco; para Vercel, confira deployment, target production e aliases.
- **Mercado Pago:** as alterações dos PRs #19, #20, #21, #25, #26 e #27 foram integradas à `main`. A integração contempla correções do comprador Sandbox, criação automática do usuário de teste, prevenção de assinaturas pendentes/ativas duplicadas, claim atômico/idempotência do webhook e tratamento de recurso 404 do simulador. Não usar credenciais de teste como credenciais live. Não ativar cobrança real nem afirmar que a Edge Function está atualizada sem verificar publicação no Supabase.
- **Regras de negócio da loja:** itens adquiridos na loja podem ser equipados e permanecer permanentemente mesmo sem Turbo/Turbo Basic; assinaturas não liberam automaticamente todo o catálogo. Não reverter essa decisão sem pedido explícito.
- **Planos:** Turbo Basic — R$ 8,90 mensal / R$ 89,90 anual; Turbo — R$ 24,99 mensal / R$ 249,99 anual. Preserve os valores definidos até nova orientação.
- **Administração/antifraude:** decisões são exclusivamente do administrador e inegociáveis. Não criar fluxo paralelo de recurso jurídico nem exceção automática. Reembolso financeiro é etapa separada e só deve ser iniciado após aprovação administrativa.
- **Marvel Rivals:** catálogo visual de 34 itens, banner e filtros New/Hot/Todos, reproduzindo a captura de referência. Valores da captura são apenas referência visual; não habilitar checkout ou alegar preços atuais do parceiro sem integração comercial verificada.
- **Privacidade:** não reintroduzir controles de compartilhamento de atividade que não tenham backend real. Não ampliar políticas RLS/grants para contornar problemas; preservar as barreiras existentes.

## Regras de registro e comunicação

Ao registrar uma entrega, separar explicitamente:
1. Código integrado (PR/commit).
2. CI e smoke tests (checks e resultado real).
3. Migrações aplicadas (ambiente e verificação).
4. Edge Functions publicadas (nome/versão e confirmação).
5. Frontend publicado (deployment ID, estado e aliases).
6. Teste funcional humano ainda pendente.

Nunca diga apenas “foi para produção” quando somente uma dessas camadas foi atualizada. Explique em português do Brasil, sem jargão desnecessário.

## Guias ECC no Codex

Consulte o arquivo `.agents/skills/<nome>/SKILL.md` conforme a tarefa. Para interface e acessibilidade, use `frontend-patterns` e `frontend-a11y`. Para APIs e dados, use `api-design`, `backend-patterns` e `postgres-patterns`. Para revisão, testes e validação, use `coding-standards`, `security-review`, `e2e-testing` e `verification-loop`.

As regras do Shiqi e a arquitetura existente têm prioridade sobre os exemplos. Confira quais comandos e dependências existem no projeto antes de executar testes. Preserve o frontend estático e valide alterações no Preview. Os exemplos de outros frameworks e agentes externos são opcionais.

O hook SessionStart e o MCP chrome-devtools estão configurados em `.codex`. Confira a aprovação local do hook e a disponibilidade do navegador antes de afirmar que estão ativos. Use o perfil temporário apenas com dados de teste no Preview.

Para trabalhar com projetos de design, use o MCP `open-design` configurado na raiz do Shiqi. Confira a conexão com `node .codex/check-open-design.mjs`. Preserve os projetos locais do usuário e mantenha arquivos de dados e credenciais fora do Git.

## Validação visual do Preview

O ambiente de referência é Windows. Registre separadamente o sistema operacional, navegador, escala e resultado das execuções. Em Amigos, verifique o título, as abas e o botão do estado vazio. Em Apps conectados, verifique nomes extensos e o botão Desconectar. Confira os submenus de áudio por interação e a largura do cartão de download. Trate qualquer FAIL ou erro de página inesperado como falha da suíte.

## Preferência permanente de desenvolvimento do Shiqi

Em toda entrega, use o ECC para orientar a implementação, os testes e a revisão. Use também o OpenDesign para planejar ou comparar a experiência da interface. Registre o uso efetivo e as limitações encontradas. Trabalhe somente no Preview e acompanhe a validação Windows no Chrome e no Edge. Não promova para produção sem autorização explícita.

### Validação da administração do servidor

Ao alterar as configurações, verifique o retorno do foco e a preservação do rascunho ao fechar ferramentas. Confira o filtro por cargo, a hierarquia, as ações no celular e as listas nos limites. Para testar exclusão, use somente o servidor fictício dos testes. Cubra nome inválido, recusa do serviço e sucesso.

Ao validar Aparência, verifique se o navegador decodifica as miniaturas, o ícone e o banner antes de salvar, com a política de imagens da Vercel. Para revogação e transferência de propriedade, use identidades e servidores sintéticos em transações com rollback. O teste de integração está em `tests/server-invites-db.test.sql`.

Nas engrenagens de canais e categorias, teste as regras com a identidade real do ator simulado no JWT. Verifique a visibilidade com a conta do membro, pois gestores podem ver canais privados. Confira a ordenação com arraste e setas, a largura do texto junto ao controle de acesso e a sobreposição dos editores no celular.

Nos testes de moderação, use somente membros fictícios. Verifique hierarquia, acesso aos motivos, isolamento por servidor, expiração e remoção antecipada. Confirme que a restauração de permissão mantém o microfone sob controle do usuário.

### Validação da proteção automática

Ao alterar a proteção, validar permissões, limites entre canais, pausa e retomada com contas sintéticas em transação revertida no Preview. Conferir cancelamento, gravação e rolagem do painel móvel em tests/smoke.js e a matriz Windows antes de promover.

### Validação da central de moderação

Execute os cenários da central após a cadeia completa de migrações do módulo. Confira se uma falha de envio preserva a ação visível, a duração e o motivo.

Confira a abertura pelo menu e pelas configurações, filtros, busca, foco e rascunho ao voltar do histórico. Com contas fictícias, valide o isolamento entre servidores e a hierarquia. Mantenha os motivos fora da consulta geral.

Ao alterar denúncias, teste com três contas fictícias, valide visibilidade do canal, sigilo do denunciante, duplicidade, evidência após exclusão e proteção contra decisões concorrentes.

Nas punições progressivas, valide com identidades descartáveis e rollback. Verifique limites desligados, acesso do proprietário, confirmação obsoleta, rota antiga de advertência, hierarquia e permissão de banir. Não use membros reais nos testes.

Nos recursos, testar o acesso da pessoa banida fora do servidor, decisões duplicadas, hierarquia, retirada da advertência da contagem e preservação de banimentos ou silenciamentos posteriores. Usar somente contas fictícias com rollback.

Ao testar avisos, confira o isolamento do sinal Realtime e da lista com identidades sintéticas, a leitura individual e o acesso após banimento. Não inclua motivos nem evidências nos sinais.

Em Estatísticas, valide isolamento do servidor, permissões de moderação e auditoria, dias sem registros e filtros por data de entrada ou decisão. Use contas sintéticas com rollback e compare o gráfico com a tabela.

Ao alterar o AutoMod, testar criação, edição, pausa, reativação, exclusão e conflitos de versão. Conferir filtros de domínio, termos, isenções de canal e cargo e a independência da proteção automática com dados sintéticos e rollback.

Nos testes de reincidência do AutoMod, verificar janela de 24 horas, reenvios em 10 segundos, bloqueio de edições sem alterar o original, advertência, silenciamento e ausência de banimento autônomo. Usar contas sintéticas com rollback.

Nas infrações, verificar perda de acesso ao canal, hierarquia, edição sem publicação, múltiplas regras por ocorrência, contagem de reenvios, paginação e exibição segura de texto. Nunca usar mensagens reais nos testes.
