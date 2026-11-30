---
name: refactor-vertical-slices
description: Refatora vertical slices existentes para interface, application, domain e infrastructure com arquitetura hexagonal, uma classe de request handler por endpoint e uma classe de use case por fluxo, com relação de entrada 1 para 1. Use quando o usuário pedir para encontrar desvios arquiteturais nas slices, padronizar controllers como request handlers, desacoplar use cases ou executar uma refatoração arquitetural completa. Delega diagnóstico, planejamento, implementação, quality gates, commit/push e abertura de PR a seis agentes sequenciais. Criar ou editar esta skill não executa a refatoração.
---

# Refactor Vertical Slices

Execute uma refatoração que preserve comportamento, organizada por capacidade de negócio e com dependências apontando para o núcleo. O resultado é código refatorado, diagnóstico rastreável, plano executado, evidências dos gates, commit publicado e PR aberto.

Invocação: `/refactor-vertical-slices [escopo]`. Sem escopo, inventarie todo o backend e refatore todas as slices e endpoints que violem o contrato abaixo. Aceite uma slice ou caminho existente para limitar o trabalho. Não migre o frontend para o modelo HTTP do backend.

Leia [references/architecture.md](references/architecture.md) antes do diagnóstico e da implementação; leia [references/handoffs.md](references/handoffs.md) para os contratos entre agentes e os artefatos obrigatórios.

## Contrato arquitetural

- Organize por capacidade: `<slice>/{interface,application,domain,infrastructure}`. Não crie quatro pastas globais reunindo todas as capacidades e não transforme cada endpoint em uma nova slice de negócio.
- `interface`: um `<Flow>RequestHandler` em `<flow>.request-handler.ts` para cada par método HTTP + rota, com um método público `handle`. Faça parsing, validação e mapeamento de entrada/saída e erros HTTP nesta camada.
- `application`: um `<Flow>UseCase` em `<flow>.use-case.ts` por fluxo, com um método público `execute`, entrada/saída próprias e orquestração da transação e dos ports necessários. Não agrupe fluxos em serviços genéricos nem faça um use case despachar outros fluxos por flags.
- Cada endpoint tem exatamente um handler e exatamente um use case de entrada exclusivo. Cada handler chama diretamente seu use case correspondente. Não compartilhe o mesmo use case de entrada entre handlers e não faça um handler orquestrar vários use cases.
- `domain`: regras, entidades, value objects, erros e ports do núcleo, sem HTTP, NestJS, ORM, configuração de ambiente ou SDKs de fornecedores.
- `infrastructure`: implementações dos ports, persistência, clientes externos e configuração técnica. O composition root conecta implementações e abstrações; o núcleo não importa os adapters.
- `application` depende do domínio e de abstrações internas, sem importar `interface`, adapters concretos, NestJS, `ConfigService`, objetos HTTP ou tipos de ORM. Resolva DI/configuração no composition root. Não basta mover arquivos ou trocar sufixos.
- Mantenha URL, método, status, payload, validação, autenticação, autorização, side effects, atomicidade, compensação e observabilidade. Mudanças de produto ficam fora desta refatoração.

## Orquestração e autorização

Você é o coordenador. Crie **seis agentes distintos**, um por etapa abaixo, e espere o handoff anterior antes de iniciar o próximo. Não delegue apenas diagnóstico e plano para depois executar as outras etapas silenciosamente no coordenador. Reutilize o agente responsável por uma etapa quando ela precisar de correção.

Use a API de subagentes disponível no ambiente, sem presumir ferramentas `opencode`, nomes de modelos ou IDs de sessões. Se delegação não estiver disponível, informe que o fluxo com agentes separados não pode ser cumprido; não simule agentes.

Passe para cada agente: caminho absoluto do worktree, escopo, SHA-base, caminhos desta skill e das referências, documentos aplicáveis, artefatos de entrada, arquivos que pode escrever, critério de saída e operações proibidas. Cada agente devolve caminhos, resumo, evidências e bloqueios. Somente o agente 5 faz commit/push; somente o agente 6 cria o PR. Nenhum faz merge do PR.

A invocação completa autoriza as seis etapas, inclusive commit, push e abertura do PR. Apresente o plano concreto antes de implementar e prossiga sem confirmação redundante quando a autorização já existir. Respeite pedidos como “só diagnosticar”, “somente plano”, “sem push” ou “sem PR”; nesses casos pare no limite solicitado e registre as etapas não executadas. Criar, revisar ou testar esta skill não autoriza executar suas ações no projeto real.

Mantenha atualizações breves ao usuário e um `status.md` com etapa, agente, resultado e próximo passo. Só interrompa por informação indispensável, conflito material com instruções aplicáveis ou operação que ultrapasse o escopo autorizado.

## Preparação pelo coordenador

1. Leia `AGENTS.md` da raiz até o escopo e `.docs/AGENTS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `RULES.md`, `QA.md`; leia ADRs e specs relevantes para preservar contratos. Verifique existência dos documentos e contraste com código/configuração. Não execute `implement-me` nem gere uma spec de produto por reflexo: este fluxo já fornece diagnóstico e plano de refatoração.
2. Registre `git status --short --untracked-files=all`, alterações staged, branch, remotes, SHA atual e base do PR. Descubra a branch padrão a partir do remote/provedor, em vez de presumir `main`. Uma branch de feature atual pode ser base quando solicitada; não inclua commits alheios silenciosamente.
3. Crie uma branch `refactor/vertical-slices-<id>` em um **worktree separado** com `git worktree add -b`, a partir da base acordada, fora do checkout original. Esse isolamento permite usar `commit-and-push`, que inclui todas as mudanças pendentes do seu worktree, sem incorporar trabalho alheio. Escolha um `<id>` único e registre branch, caminho e base. Nunca faça stash, reset, checkout destrutivo ou limpeza do trabalho do usuário.
4. Se o checkout original estiver sujo, determine se os arquivos pendentes afetam o escopo. Para mudanças alheias, trabalhe a partir da base commitada e informe a exclusão. Se o trabalho relevante só existir no checkout sujo, continue o diagnóstico em leitura, mas peça a decisão necessária sobre a base antes de implementar; não copie nem publique essas alterações por conta própria.
5. Use como `<run-dir>` o caminho `.plans/refactor-vertical-slices/<id>/` dentro do worktree. Grave `status.md` com o escopo, baseline, base do PR e limites autorizados. Todos os agentes trabalham sequencialmente nesse mesmo worktree, com `cwd` explícito. Nunca escrevem no checkout original.
6. Identifique os scripts de qualidade realmente instalados. Antes de mudar comandos/configuração do Turbo, resolva seu pacote no workspace pertinente e leia primeiro `docs/README.md` e depois as páginas relevantes dos docs do pacote instalado, conforme `AGENTS.md`.

## 1. Agente de diagnóstico — procurar falhas

Permita escrever somente `diagnosis.md` e evidências em `<run-dir>`; código é somente leitura.

- Inventarie todas as capacidades, endpoints, módulos e adapters no escopo, inclusive endpoints fora de slices. Classifique bootstrap, composição e componentes transversais separadamente, com justificativa; não os force a serem slices de negócio.
- Construa a matriz atual `método + rota → classe/método HTTP → use case → ports → adapters`, incluindo prefixos globais, guards e fluxos indiretos.
- Procure imports que atravessem fronteiras indevidas, lógica de negócio em handlers/adapters, controllers com vários endpoints, use cases que agrupem fluxos, acesso direto a banco/SDK/configuração no núcleo, acoplamento entre slices e ausência de testes de contrato.
- Siga aliases, reexports e injeções por factory/token. Busca textual ajuda a encontrar candidatos, mas não prova independência nem cardinalidade.
- Para cada achado, registre ID, slice, arquivo/linha/símbolo, regra violada, impacto, severidade, contrato a preservar e sugestão. Diferencie violações comprovadas de dúvidas e riscos; não invente problemas só pela ausência de uma pasta vazia.
- Registre baseline dos gates aplicáveis com comando, resultado e motivo de skip. Se os executar, use comandos não mutantes e o worktree isolado. Falhas pré-existentes permanecem explícitas.

Saída: `diagnosis.md` com inventário completo, matriz atual, achados rastreáveis e baseline. Se não houver violações confirmadas, entregue o diagnóstico e encerre sem alteração de código, commit vazio, push ou PR vazio.

## 2. Agente de planejamento — converter achados em plano

Leia o diagnóstico, código, contrato arquitetural e baseline. Escreva somente `plan.md`, `endpoint-map.md` e propostas de decisão em `<run-dir>`.

- Associe **cada** achado a uma tarefa ou a uma disposição justificada. Não descarte slices silenciosamente para reduzir trabalho.
- Defina árvore-alvo, responsabilidades, ports, factories/tokens de DI e sequência por slice com dependências. Preserve contratos compartilhados e fronteiras transacionais.
- Preencha a matriz-alvo `método + rota → RequestHandler → UseCase` com cardinalidade 1:1 verificável e arquivos esperados, inclusive endpoints hoje atendidos indiretamente por guards.
- Para `GET /auth/me`, por exemplo, defina quem valida o token e quem busca a sessão sem chamar o mesmo fluxo duas vezes. Guard de política pode existir; não use guard como substituto oculto da relação handler/use case.
- Liste testes de caracterização faltantes, testes unitários com ports substituíveis, testes HTTP de sucesso/erro/validação/autorização e verificação de DI em runtime. Liste os gates finais, comandos confirmados, rollback por tarefa e critérios de conclusão.
- Planeje atualização de `.docs/*` e ADR para decisões relevantes. Não descreva código futuro como estado atual nos documentos do projeto.
- Para falhas pré-existentes, planeje resolvê-las apenas dentro do escopo; marque gates obrigatórios indisponíveis ou bloqueados e seu impacto na entrega.

Saída: plano executável com IDs de achados e critérios observáveis. O coordenador apresenta caminho e resumo ao usuário; uma invocação completa já autoriza seguir. Se houver pedido explícito de aprovação do plano, espere essa aprovação.

## 3. Agente de implementação — executar o plano

Leia todos os handoffs e implemente somente as tarefas planejadas, por slice, preservando a suíte existente.

- Crie testes de caracterização onde o comportamento relevante não estiver coberto antes de alterar seu caminho de execução. Não substitua asserts de contrato por asserts que apenas confirmam a nova implementação.
- Extraia os use cases e os ports; introduza request handlers individuais; atualize módulos, factories, exports e testes; remova controllers e registros obsoletos. Preserve decorators HTTP no adapter NestJS conforme a referência de arquitetura.
- Substitua dependências técnicas do núcleo por abstrações ou valores de configuração fornecidos pelo composition root. Não adicione barramento CQRS, mediador ou dependências novas para fazer delegação direta.
- Após cada slice, execute verificações focadas e atualize `implementation.md` e os checkboxes do plano. Registre arquivos, testes, decisões e diferenças justificadas do plano.
- Atualize docs e ADRs aplicáveis. Se surgir descoberta que invalide o plano, devolva ao agente 2 e ajuste-o antes de continuar; decisões rotineiras que não mudem contratos não precisam de nova autorização.

Saída: implementação completa, `implementation.md`, matriz atualizada, docs e testes. Não faça commit, push ou PR.

## 4. Agente de qualidade — verificar os gates

Faça revisão independente do diff completo e compare com diagnóstico, plano e matriz de endpoints. Escreva `qa.md`; a correção de código volta ao agente 3.

Verifique:

1. Cada achado resolvido tem evidência; cada endpoint no escopo tem uma classe handler, um use case de entrada exclusivo e chamada direta. Não há rotas duplicadas, handlers órfãos ou fluxo mantido só no guard.
2. Imports e DI obedecem às quatro camadas, inclusive aliases/reexports; testes de arquitetura ou análise do grafo verificam dependências reais. Escolha tooling existente; se faltar, documente a revisão e adicione proteção automatizada adequada para os desvios corrigidos sem impor uma biblioteca nova.
3. Contratos HTTP e side effects permanecem iguais, com testes significativos de erro/sucesso/validação/autorização e aplicação inicializando com DI real. Rode unitários dos use cases e testes HTTP com adapters de teste nos ports.
4. Execute os gates confirmados em `.docs/QA.md` e manifests. Neste repositório, a sequência atual é `npm run lint`, `npm run check-types`, `npm run test`, `npm run build` e Prettier em modo `--check`. Para o check de formato, passe os arquivos alterados suportados pelo Prettier; reporte baseline alheia se o QA exigir também check global. Não rode o alias `types:check` como se fosse outro gate.
5. Execute integrações/DB/observabilidade aplicáveis quando a refatoração afetar esses adapters ou contratos. Um teste opt-in ignorado não prova integração. Não invente `test:e2e` nem declare um gate verde porque o comando não existe.
6. Registre comando, cwd, resultado, exit code, baseline e skip com motivo. Confira `git diff --check`, arquivos gerados, remoções e alterações fora do plano.

Use `approved`, `failed` ou `blocked` como veredito. Gate obrigatório falho ou não executado impede commit/push/PR; não reclassifique regressão como baseline. Um teste opcional não aplicável pode ser `skipped` com justificativa explícita.

Se reprovar, envie evidências ao coordenador; retome o agente 3 para corrigir e o mesmo agente 4 para verificar novamente os gates afetados. Alterações novas exigem atualizar as evidências pertinentes. Só prossiga após `approved` sobre o diff final.

## 5. Agente de entrega Git — commit e push

Leia `qa.md`, verifique o diff final e confirme que o worktree contém apenas arquivos desta execução e que a branch-base não receberá push direto. Nenhum outro agente escreve código nesta etapa.

- Use a skill local `commit-and-push`, lendo-a primeiro. Execute no worktree isolado com Conventional Commit, por exemplo `refactor(api): align vertical slices with hexagonal architecture`, e trailer `Co-authored-by: OpenCode Agent <opencode@opencode.ai>` conforme regras locais.
- Ao seguir `commit-and-push`, insira uma verificação entre os passos de commit e push: compare o conteúdo commitado com o conteúdo aprovado no QA. Não execute esse fluxo como uma caixa-preta que publique antes dessa comparação. Se hooks modificarem o conteúdo, retome o agente 4 para revalidá-lo antes do push; eventuais correções geram novo commit, sem amend.
- Inclua diagnóstico, plano, implementação, QA e ADRs no commit com o código. Revise secrets e artefatos gerados sem imprimir valores sensíveis.
- Não desabilite hooks, não faça amend, force push ou reset. Siga o limite de uma tentativa adicional para hook/push da skill local.
- Confirme SHA, arquivos, hooks, remote e branch realmente publicados. Em divergência remota, preserve histórico e reporte o impedimento se não puder resolvê-lo no escopo.

Saída: SHA e resultado real do push para o coordenador. Falha de push impede abertura do PR como entrega concluída. Não altere artefatos versionados após o commit só para registrar o próprio SHA; devolva esses dados na mensagem de handoff.

## 6. Agente de PR — abrir a revisão

Use integração do provedor quando disponível e suficiente; como alternativa, descubra `gh`, autenticação e repositório reais. Nunca invente URL nem presuma que um token existe.

- Verifique commit publicado, `head`, base registrada e diff do PR. Não publique commits alheios nem crie PR de branch contra ela mesma.
- Procure PR aberto com o mesmo repositório/base/head e atualize-o, evitando duplicação em retomadas. Se inexistente, abra um PR com título descritivo de refatoração.
- Descreva problema e comportamento resultante, slices e achados tratados, relação handler/use case, preservação dos contratos, testes e resultados, skips, ADRs e riscos reais.
- Ao usar `gh pr create`/`edit`, grave o corpo em arquivo temporário fora do repositório e passe `--body-file`; preserve o texto sem interpolação de shell.
- Confirme URL retornada pelo provedor. Não faça merge, deploy nem marque revisão/CI como aprovados sem evidência. Falta de credencial, permissão ou falha externa deve ser reportada com a etapa exata e o trabalho já publicado.

Saída: URL verificada do PR, base/head e SHA publicado.

## Encerramento e retomada

Entregue escopo, resumo das slices refatoradas, caminhos dos artefatos e ADRs, gates com resultados/skips, SHA, branch e URL real do PR. Se alguma etapa falhar, informe o ponto de retomada sem afirmar que as seis etapas terminaram.

Depois de commit/push, atualize o estado na mensagem de entrega ou em registro externo ao conjunto versionado; não deixe mudanças pendentes só para atualizar status. Mantenha o worktree disponível para revisão, salvo pedido explícito de limpeza. Em retomadas, confira SHA, diff, QA e PR existentes; não repita publicação nem abra PR duplicado.
