# Shiqi

Plataforma de chat e comunidade em português, com frontend estático, backend Supabase e envio de e-mails pelo Resend.

- **Produção:** https://shiqi.com.br
- **Repositório:** https://github.com/steamconnectalex-collab/square
- **Estado e histórico de tarefas:** [`task.md`](task.md)
- **Regras para agentes de desenvolvimento:** [`agents.md`](agents.md)
- [Auditoria da central de moderação](docs/auditoria-moderacao.md)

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

Origem [ECC 2.2.3](https://github.com/affaan-m/ECC/tree/4adeee6732a12d1540f49a4d50a38ce8c97f9a53), sob [licença MIT](.agents/LICENSE-ECC). Foram copiados os arquivos SKILL.md de .agents/skills e, para frontend-a11y e postgres-patterns, de skills. A atualização é manual. A integração é local ao projeto e dispensa a instalação global do plugin.

### Início de sessão e Chrome DevTools

Abra o Codex na raiz do repositório com Node.js 22.12+ e npm disponíveis. Revise o projeto e o comando `node .codex/session.cjs` antes de aprovar o hook em `/hooks`. Reinicie a sessão. A aprovação pertence ao usuário de cada ambiente.

O hook SessionStart usa o bootstrap e as dependências do ECC 2.2.3 em `.codex/ecc/scripts` (mesma revisão e licença MIT acima). O adaptador substitui a descoberta do diretório do plugin e separa os dados locais em `~/.shiqi-ecc`. Não instala hooks do Claude.

Confira `chrome-devtools` com `codex mcp list`. O primeiro uso requer acesso ao npm. O servidor usa Chrome estável instalado localmente, em modo headless e com perfil temporário. Para outro executável, adicione o argumento `--executablePath` seguido do caminho local em uma configuração privada. Não versione caminhos pessoais ou credenciais. Teste pedindo ao Codex para listar as páginas. Use apenas páginas de teste do Preview.

### OpenDesign no Codex

Abra a raiz do repositório como projeto confiável no Codex. A configuração em `.codex/config.toml` registra `open-design` e mantém `chrome-devtools`. O Codex inicia o OpenDesign automaticamente. A primeira execução baixa e compila o [OpenDesign 0.27.4](https://github.com/nexu-io/open-design/tree/5898d2fe6b4fe3696dac5b813a52a2ddeabbff45) com Git, Node.js 24, npm e pnpm 10.33.2 local. Reserve alguns minutos e espaço para o código e as dependências. É preciso acesso ao GitHub e ao npm. Se não houver binário do SQLite, a compilação requer Python e ferramentas C++ compatíveis com node-gyp.

O instalador verifica a revisão pelo Git, usa o lockfile congelado e carrega tsx pelo Node na compilação de packages/release. O código compilado fica em `~/.shiqi/open-design`. Os projetos ficam em `~/.shiqi/open-design/data`, separados por usuário do sistema operacional e locais a cada máquina. Uma sessão descartável pode perder esses dados. O Git preserva a integração. O serviço escuta apenas em 127.0.0.1, em porta dinâmica, e encerra com o cliente MCP.

Para conferir, execute `codex mcp list` e `node .codex/check-open-design.mjs` na raiz. O teste abre uma sessão MCP, lista ferramentas e consulta os projetos sem exibir seus dados. Se o cliente já registrou uma instância global com o mesmo nome, confira a origem com `codex mcp get open-design`. A configuração deste projeto usa `node .codex/open-design.mjs`.

### Validação visual do Preview no Windows

Na raiz, com Node 22 e Chrome ou Edge instalado, execute no PowerShell o exemplo abaixo. Use `chrome` ou `msedge` e os fatores de escala de navegador `1`, `1.25` e `1.5`. A suíte usa serviços simulados e grava capturas em tests/out. O fator do navegador não modifica a escala do monitor no Windows.

```powershell
npm install --no-save --no-package-lock playwright
$env:SHIQI_BROWSER = 'msedge'
$env:SHIQI_SCALE = '1.25'
node tests/smoke.js
```

### Alterações pendentes no servidor

Em Configurações do servidor, o rodapé avisa quando há mudanças. Voltar, Cancelar ou Esc abre uma confirmação se houver um rascunho. Continuar editando ou Esc na confirmação mantém os dados. Descartar e sair retorna ao servidor sem salvar. Redefinir continua restaurando os valores originais. Ao recarregar ou fechar a aba, o navegador pode exibir o próprio aviso. O rascunho fica em memória durante a edição.

### Administração nas configurações do servidor

Em **Membros**, pesquise pelo nome ou usuário e filtre por cargo. Ações de moderação respeitam a hierarquia. Em **Permissões**, selecione uma categoria ou canal para editar as exceções. Cargos, Registro de auditoria e Banimentos usam as ferramentas existentes conforme as permissões da conta. As ações administrativas têm confirmação ou salvamento próprio e não dependem do botão de salvar o perfil do servidor.

Em **Características**, o limite é de 12 características de até 32 caracteres e 20 jogos de até 48 caracteres. Se algum limite for excedido, o formulário mantém o texto para correção. O proprietário precisa informar o nome salvo do servidor para excluí-lo. Sair da aba limpa essa confirmação.

### Convites e propriedade

Em **Convites**, a pessoa com permissão para gerenciar convites pode consultar uso, validade e destino e confirmar a revogação de um link. Se tiver apenas essa permissão, use **Gerenciar convites** no menu do servidor. A lista é atualizada na abertura e pelo botão Atualizar lista.

Em **Transferir servidor**, o proprietário escolhe um membro permanente, digita o nome atual do servidor e confirma o destinatário. Antes disso, salve ou redefina as edições pendentes. A transferência altera os dois vínculos e o proprietário na mesma transação e registra a mudança no histórico.

A prévia de imagens depende de `blob:` em `img-src` nas duas configurações da Vercel. Preserve essa permissão ao atualizar os cabeçalhos.

### Configuração de canais e categorias

Use a engrenagem ou abra **Configurações do servidor → Canais e permissões**. Em Geral, edite nome, ícone de texto ou emoji e descrição. Canais de texto oferecem modo lento. Salas de voz aceitam de 1 a 10 participantes. Reduzir o limite preserva quem já está conectado e restringe novas entradas.

A opção de privacidade nega a visualização geral no nível selecionado. Exceções por cargo ou pessoa continuam valendo. Desativar a restrição local restaura a herança. Em Permissões, sincronizar remove as exceções do canal e passa a seguir a categoria. Mudar de categoria mantém as exceções locais.

Arraste dentro de um grupo ou use as setas para reordenar. Para trocar um canal de categoria, selecione a nova categoria em Geral. Duplicar copia as configurações e permissões salvas, sem histórico ou canais filhos. A exclusão exige o nome salvo e só é permitida para categorias vazias, salas sem participantes ativos e canais de texto que não sejam o último do servidor.

### Moderação de membros

Em Cargos, conceda **Advertir e silenciar membros** a um cargo acima do membro que será moderado. A opção não concede expulsão ou banimento. Administradores e o proprietário já têm acesso, respeitando a hierarquia. A duplicação cria um rascunho com a aparência e as permissões do cargo, sem copiar os membros ou a posição.

Em Membros ou no perfil do servidor, selecione **Moderar**. Informe o motivo e confirme. O silenciamento restringe mensagens e fala no servidor por 5 ou 15 minutos, 1 ou 6 horas, 1 ou 7 dias. A leitura e a escuta continuam disponíveis. A sala de voz atualiza a permissão na próxima verificação da chamada. Após o término, o usuário pode reativar o microfone.

O menu **Meus avisos** mostra as últimas 50 medidas. O aplicativo verifica novidades ao entrar no servidor e a cada minuto enquanto ele está visível. A auditoria registra a ação sem incluir o motivo.

## Proteção automática no Preview

Em **Configurações do servidor → Proteção automática**, quem pode gerenciar o servidor pode desativar cada regra ou pausar novas entradas por 15 minutos. Salvar registra a alteração na auditoria. É possível retomar as entradas antes do prazo.

Por padrão, o banco bloqueia a terceira cópia do mesmo texto em 30 segundos por autor no servidor, mesmo entre canais de texto. Ignora diferenças de espaços e maiúsculas. Também bloqueia mensagens com seis ou mais menções com @. Nos primeiros dez minutos de participação, cada membro pode enviar até duas mensagens com links por minuto (HTTP, HTTPS ou www).

São permitidas dez entradas em 30 segundos por servidor, incluindo reentradas. Quem já está no servidor mantém o acesso durante uma pausa. As regras limitam ações e não aplicam banimentos.

## Central de moderação no Preview

Abra o menu do servidor ou entre em **Configurações do servidor → Central de moderação**. É preciso ter a permissão **Advertir e silenciar membros**. Os contadores consideram somente pessoas que você pode moderar. Uma pessoa pode estar em **Silenciados** e **Advertidos** ao mesmo tempo.

Busque pelo nome ou usuário. Selecione **Moderar** para conferir os motivos no histórico individual e aplicar ou remover uma medida. Ao voltar, a central atualiza a lista e mantém a busca e o filtro. Silenciamentos vencidos saem do filtro automaticamente. Use **Atualizar** para consultar medidas aplicadas por outros moderadores.

## Denúncias de mensagens no Preview

Nas mensagens de outras pessoas em canais do servidor, abra **… → Denunciar mensagem** e explique o motivo. A evidência guarda os primeiros 4.000 caracteres no momento do envio e indica se havia anexo. A exclusão da mensagem preserva a evidência. A exclusão do canal ou servidor remove seus registros.

Em **Central de moderação → Denúncias**, consulte pendentes e concluídas. **Moderar** abre as medidas individuais. **Analisar** registra uma decisão com justificativa. A fila omite a identidade de quem denunciou. Só pode analisar quem tem acesso ao canal, permissão para moderar e cargo acima do autor, sem ser parte da denúncia. Sem revisor elegível a denúncia permanece pendente.

## Punições progressivas no Preview

O proprietário configura **Configurações do servidor → Punições progressivas**. Os dois limites começam desligados. Escolha 7, 30 ou 90 dias e defina quando silenciar e quando banir. Exemplo possível com 30 dias, silenciamento na segunda advertência e banimento na quarta.

Cada advertência mostra a consequência antes da confirmação. O banco verifica novamente a regra, a contagem e as permissões. No limite de banimento, um moderador sem permissão de banir precisa encaminhar a advertência a quem possa confirmar as duas medidas. Uma denúncia por si só não conta como advertência.

O silenciamento ocorre ao atingir o limite exato e não prolonga um silenciamento existente. A contagem usa a janela móvel, a entrada atual e a última alteração das regras. Alterar uma regra reinicia a contagem e mantém o histórico. Salvar sem alterações mantém a contagem.

## Recursos de penalidades no Preview

Abra seu avatar → **Minhas penalidades** mesmo fora do servidor. Em **Medidas**, escolha **Recorrer** e descreva o motivo. Só é possível enviar um pedido por medida. Em **Meus pedidos**, consulte a decisão e a resposta da equipe.

Na **Central de moderação → Recursos**, selecione o pedido e registre uma decisão justificada. Valem a hierarquia e a permissão de moderar. Para banimentos também é necessário poder banir. A equipe pode rever uma medida que aplicou, mas ninguém pode decidir o próprio pedido.

Uma advertência revogada deixa de contar nas regras progressivas. Aceitar o recurso de um silenciamento encerra apenas o silenciamento correspondente, sem ligar o microfone. A reversão de banimento permite entrar de novo pelas vias normais, sem restaurar a associação automaticamente. Outras medidas exigem pedidos separados.

## Avisos de moderação no Preview

Abra o avatar → **Avisos de moderação**. O contador mostra quantos dos 30 avisos mais recentes ainda estão sem leitura. Abrir um aviso marca a leitura na conta. **Marcar como lidos** abrange a lista exibida.

A equipe autorizada recebe denúncias pendentes de canais que pode consultar. O membro recebe advertências, mudanças de silenciamento, banimentos e decisões de recursos, inclusive fora do servidor. O histórico começa com a ativação desta versão.

O aplicativo aberto usa Supabase Realtime e confere a lista ao recuperar a conexão, voltar à tela e a cada minuto. Não perturbe preserva o contador sem exibir alertas temporários. Não há envio por e-mail ou notificação do sistema com o app fechado.

## Estatísticas de moderação no Preview

Em **Central de moderação → Estatísticas de moderação**, escolha 7, 30 ou 90 dias e selecione o indicador para consultar as barras e a tabela diária. O painel exige as permissões de moderar membros e consultar o registro de auditoria. Os dados abrangem o servidor inteiro e incluem hoje no horário de Brasília.

Denúncias e recursos contam pela data de entrada. Decisões contam pela data de conclusão, inclusive quando a solicitação é anterior ao período. Punições contam cada advertência, silenciamento e banimento registrado na auditoria, mesmo que revogado depois. A atividade da equipe soma punições e decisões atribuídas a cada pessoa. Os totais refletem registros preservados no servidor, sem motivos ou evidências.

## AutoMod avançado no Preview

Em **Configurações do servidor → AutoMod avançado**, quem pode gerenciar o servidor pode criar até 10 regras, editar, pausar, reativar ou excluir. A lista começa vazia. A regra entra em vigor ao salvar. Por padrão, o bloqueio não gera punição. O proprietário pode ativar a reincidência em Punições progressivas.

- Informe até 50 trechos de 80 caracteres, um por linha. A comparação ignora diferenças de caixa e espaços repetidos, inclusive em edições. Um trecho pode coincidir dentro de outra palavra.
- O filtro de links reconhece HTTP, HTTPS e www. Liste até 50 domínios sem caminho ou protocolo. Subdomínios estão incluídos. Uma lista de permitidos vazia bloqueia todos os links reconhecidos. Desligar o filtro e salvar remove a lista.
- Campos de inclusão vazios abrangem todos os canais de texto e cargos. Quando ambos são definidos, o canal e pelo menos um cargo precisam coincidir. Uma isenção prevalece apenas na própria regra.
- A proteção automática contra spam continua independente. Mensagens diretas e o conteúdo dos arquivos anexados ficam fora do AutoMod.

## Reincidência do AutoMod no Preview

Em **Configurações do servidor → Punições progressivas**, o proprietário pode escolher uma advertência a cada 2, 3, 5 ou 10 bloqueios em 24 horas. A opção começa desligada. Os bloqueios de todas as regras avançadas do servidor contam juntos por membro, inclusive edições. A proteção automática básica permanece independente. O contador guarda horários. O registro de infrações mantém uma cópia limitada do texto bloqueado.

Tentativas dentro de 10 segundos da última tentativa contabilizada não aumentam o contador. Ao emitir uma advertência, o AutoMod reinicia a contagem de bloqueios. O proprietário e quem pode gerenciar o servidor ou moderar membros continuam sujeitos aos filtros, mas não recebem medidas automáticas. As isenções de canais e cargos continuam valendo.

Advertências automáticas entram no mesmo histórico, contam para o silenciamento configurado e admitem recurso. O AutoMod nunca aplica banimento. Uma próxima advertência manual que alcance ou ultrapasse o limite de banimento continua exigindo permissão e confirmação. Alterar as configurações de punições progressivas reinicia as contagens sem apagar o histórico.

## Infrações do AutoMod no Preview

Na **Central de moderação → Infrações do AutoMod**, busque por nome de membro, usuário, canal ou regra. Filtre por termos, links ou ocorrências com punição. A lista mostra 20 ocorrências por página, da mais recente à mais antiga. A consulta exige permissão para moderar, acesso atual ao canal e posição superior à do autor.

Cada envio ou edição bloqueada pelas regras avançadas registra as regras acionadas, o resultado e até 4.000 caracteres do texto. O texto fica recolhido até a abertura. Anexos e mensagens diretas ficam fora do registro. A contagem por pessoa considera tentativas nas 24 horas anteriores incluindo a atual e reenvios em canais visíveis. A progressão de punições usa seu próprio contador.

A janela de consulta é de 30 dias a partir da implantação. Registros vencidos são removidos fisicamente no próximo bloqueio. A exclusão de um canal também exclui suas ocorrências.
