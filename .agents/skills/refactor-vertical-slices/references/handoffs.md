# Artefatos e passagem entre agentes

Use `<run-dir> = .plans/refactor-vertical-slices/<id>/` no worktree isolado. Os artefatos até o QA são versionados com o código para que o PR seja revisável. Resultados de publicação retornam ao coordenador fora desses arquivos, evitando um ciclo de commits para registrar o próprio SHA.

## Envelope de cada delegação

```text
Etapa e papel: <1..6 / papel>
Worktree absoluto e branch: <path / branch>
Escopo e limites autorizados: <paths/slices; diagnóstico/plano/completo; limites>
Base e SHA de origem: <base-ref / sha>
Skill e referências: <paths absolutos>
Instruções locais: <AGENTS e documentos aplicáveis>
Entradas: <artefatos das etapas anteriores>
Pode escrever: <arquivos/diretórios conforme papel>
Não pode executar: <operações fora do papel>
Saída esperada e critério de conclusão: <artefato + evidência>
```

Ordem: diagnóstico → plano → implementação → QA → commit/push → PR. Agentes 1 e 2 são distintos. Agentes 3 a 6 também têm identidades próprias. Quando uma etapa reprova a anterior, retome o responsável pela etapa correspondente; não lance publicações em paralelo.

## `status.md` — coordenador

```markdown
# Refatoração de vertical slices — <id>

- Escopo:
- Checkout original e alterações excluídas:
- Worktree e branch:
- SHA-base e base do PR:
- Limites de autorização:

| Etapa | Agente | Estado | Evidência | Próximo passo/bloqueio |
| ----- | ------ | ------ | --------- | ---------------------- |
```

Registre decisões de escopo e estado até QA. Não altere esse arquivo após o commit apenas para marcar publicação; o relatório final contém SHA e PR.

## `diagnosis.md` — agente 1

Inclua escopo, instruções lidas, inventário de capacidades/arquivos, componentes transversais e exceções justificadas, matriz atual de todos os endpoints e baseline de qualidade.

| ID  | Slice | Arquivo:linha/símbolo | Evidência | Regra | Severidade/impacto | Contrato preservado | Sugestão |
| --- | ----- | --------------------- | --------- | ----- | ------------------ | ------------------- | -------- |

Use IDs estáveis (`ARCH-001`, ...). Não use “falta hexagonal” sem evidência do acoplamento real. Registre dúvidas separadamente.

## `plan.md` — agente 2

```markdown
# Plano de refatoração — <id>

## Objetivo e escopo

## Diagnóstico, baseline e contratos preservados

## Árvore-alvo e dependências entre tarefas

## Decisões de ports, DI, guards e composição

## Tarefas por slice

- [ ] T-001 — <mudança>
  - Achados: ARCH-...
  - Arquivos:
  - Pré-requisitos:
  - Testes e critério de aceite:
  - Reversão sem destruir trabalho alheio:

## Gates obrigatórios e opcionais com comandos confirmados

## Documentos e ADRs

## Riscos, disposições dos achados e pendências
```

Todo achado tem tarefa ou disposição explícita. Adiamentos deixam claro que a execução não cobre integralmente os desvios; não declare todas as slices conformes com achados em aberto.

## `endpoint-map.md` — agente 2, atualizado pelo 3

| Slice | Método + rota completa | Handler atual | Use case atual/direto ou indireto | Handler alvo | Use case alvo | Port/adapter | Contrato/teste |
| ----- | ---------------------- | ------------- | --------------------------------- | ------------ | ------------- | ------------ | -------------- |

Uma linha por endpoint, incluindo prefixos e auth. As colunas alvo permitem verificar exclusividade 1:1 por classe, não apenas por nome de arquivo.

## `implementation.md` — agente 3

Registre por tarefa: IDs resolvidos, arquivos criados/movidos/removidos, composição atualizada, cobertura de contratos, testes focados e resultados, ADRs/docs e desvios justificados. Devolva descobertas que invalidem o plano ao agente 2.

## `qa.md` — agente 4

```markdown
# Qualidade — <id>

- Veredito: approved | failed | blocked
- Baseline: <SHA>
- Conteúdo revisado: <diff e arquivos, inclusive untracked>
- Matriz de endpoints revisada:
- Achados resolvidos/abertos com evidências:
- Análise de imports, aliases/reexports e DI:
- Contratos HTTP e side effects:

| Gate | Obrigatório? | Comando e cwd | Exit code | Resultado | Baseline/skip e motivo |
| ---- | ------------ | ------------- | --------- | --------- | ---------------------- |

## Regressões, correções e reexecuções

## QA manual executado ou necessário

## Riscos residuais
```

`approved` exige todos os gates obrigatórios executados e aprovados para o conteúdo final. O identificador do diff pode ser um hash ou descrição verificável; não peça SHA de commit que ainda não existe. Se hooks mudarem o conteúdo depois, reabra QA para esse conteúdo.

## Handoff de publicação — agentes 5 e 6

O agente 5 devolve assunto, SHA, número de arquivos, resultado real dos hooks, estado do worktree, remote/branch e resultado do push. O agente 6 recebe esses dados e devolve URL verificada, base/head, SHA e resultado de criação/atualização do PR.

Se houver bloqueio externo, devolva o erro sem credenciais e o comando/etapa de retomada. Não faça merge. Não apague worktrees com trabalho sem pedido do usuário.
