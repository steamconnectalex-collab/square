# Central de moderação do Shiqi

Auditoria de 13 de dezembro de 2026 no Preview isolado. A produção ficou fora do escopo.

| Área | O que foi verificado |
| --- | --- |
| Equipe e membros | Hierarquia, permissões por servidor, histórico, advertência, silenciamento e remoção do silenciamento |
| Denúncias | Evidência textual, análise, decisão, filas abertas e concluídas e navegação entre páginas |
| Recursos | Pedidos do membro, análise pela equipe e avisos dentro do aplicativo |
| Proteção automática | Limites, termos, domínios, exceções, reincidência e histórico em canais restritos |
| Indicadores | Agregação dos registros de moderação e controle de acesso |

## Correções

- Após uma falha, a central preserva ação, duração e motivo. Se o silenciamento expirar, a equipe precisa escolher outra ação.
- A fila permite voltar mesmo quando a última página fica vazia após a análise. Trocar de aba reinicia a paginação.
- A tela de recursos da equipe confere novamente o servidor e a permissão ao renderizar.

## Como reproduzir

Os dez cenários de moderação em `tests/server-invites-db.test.sql` rodam com todas as migrações do módulo instaladas. O AutoMod cancela a escrita de conteúdo bloqueado. Os testes conferem se nenhuma linha foi alterada e verificam os registros de incidentes. No Supabase Preview, os cenários usaram contas fictícias em uma transação revertida.

O navegador usa serviços simulados em `tests/smoke.js`. A fila de teste contém 31 denúncias. O teste de falha recusa uma tentativa de silenciamento por uma hora e verifica os campos antes de tentar de novo.

## Validação ainda necessária

Antes de promover para produção, usar duas sessões independentes no Preview. Denunciar uma mensagem como membro, revisar como moderador, aplicar uma medida e recorrer como membro. Conferir a chegada dos avisos em tempo real, a decisão e a atualização das duas telas. Repetir em celular físico. A simulação no navegador e os testes SQL separados não comprovam essa integração.
