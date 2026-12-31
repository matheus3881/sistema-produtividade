# PRD — Árvore de Habilidades (V1)

> **Status:** Aprovado (V1 Congelada) | **Data:** 2026-12-28 | **Fonte única de verdade funcional**

## 1. Visão e Objetivo

Web App responsivo (com suporte a PWA) de produtividade gamificada no formato de **Árvore de Habilidades** (inspiração visual em *Watch Dogs*). O produto une:

- **Brain dump inicial + Regra 5/25 (Warren Buffett):** mantém o foco em poucas metas ativas enquanto o restante permanece visível e bloqueado com cadeado.
- **Pilares fixos:** trilhas estáveis para manter equilíbrio e comparabilidade de relatórios ao longo do tempo.
- **XP acumulativo sem punição:** progresso nunca regride e falhar dias/semanas não quebra streaks.
- **Revisão semanal:** momento único para registro retroativo, leitura de indicadores e ajustes estruturais na árvore.

**Escopo de uso:** pessoal (`single-user`) na V1, com modelagem pronta para evoluir para multiusuário na V2 (ver [`DATA_MODEL.md`](./DATA_MODEL.md) e [`ADR-002`](./decisions/002-postgresql-prisma-and-v2-readiness.md)).

---

## 2. Catálogo Fechado de Pilares (`pillar_key`)

O usuário ativa entre **3 e 5 pilares** por ciclo. Os 6 identificadores abaixo são fixos:

| `pillar_key` | Nome de Exibição | Cor de Acento (sugestão) |
|---|---|---|
| `saude_corpo` | Saúde & Corpo | Verde Esmeralda (`#10B981`) |
| `carreira_trabalho` | Carreira & Trabalho | Azul Ciano (`#06B6D4`) |
| `estudos_habilidades` | Estudos & Habilidades | Índigo (`#6366F1`) |
| `financas_patrimonio` | Finanças & Patrimônio | Âmbar (`#F59E0B`) |
| `vida_pessoal` | Vida Pessoal & Relações | Rosa (`#EC4899`) |
| `projetos_criacao` | Projetos & Criação | Violeta (`#8B5CF6`) |

---

## 3. Regras da Árvore e Regra 5/25

1. **Sequência linear:** cada trilha é uma fila vertical sem bifurcações na V1.
2. **Limite de Brain Dump:** até **25 itens** por ciclo no passo inicial de despejo.
3. **Nós ativos por trilha:** cada trilha ativa aceita **1 a 2 nós `active`** simultaneamente (padrão: `1`; configurável apenas na Revisão Semanal).
4. **Teto global de foco:** limite máximo de **5 nós `active` simultâneos somando todas as trilhas**, mesmo quando o usuário ativa 5 pilares (ex.: com 5 pilares ativos, cada um mantém 1 nó ativo; com 3 pilares, é possível elevar até 2 trilhas para 2 nós ativos sem passar de 5 no total). Quando as 5 vagas globais estão ocupadas, o toggle para ativar um 2º nó em qualquer trilha fica bloqueado até liberar vaga. Preserva a Regra 5/25 na prática.
5. **Fila visível (`locked`):** os demais nós ficam visíveis abaixo com cadeado como motivação visual e não aparecem na tela `Hoje`.
6. **Habilidade conquistada (`mastered`):** ao atingir 100%, o nó permanece aceso na árvore como habilidade passiva conquistada e sai da tela `Hoje`.
7. **Trilha vazia ou concluída:** cada trilha ativa exige ao menos **1 nó** ao concluir o setup. Se todos os nós de uma trilha atingirem `mastered`, a trilha entra em estado **Concluída** até que novos nós sejam adicionados na Revisão Semanal.
8. **Invariante de ordem linear na trilha:** as posições (`position`) seguem sempre a sequência `mastered` (topo) → `active` → `locked` (fila). Essa ordem é preservada automaticamente ao concluir nós ou ao pausar/substituir/reordenar na Revisão Semanal.

---

## 4. Motor de XP Unificado (Acumulativo)

- O XP **nunca regride automaticamente** e não existe punição por dias ou semanas zeradas.
- **Fórmula única de progresso:**
  ```text
  progress = min(1, completed_units / target_units)
  ```
- **Tipos de nó (`type`):**
  - **`habit` (Hábito Recorrente):**
    - `weekly_frequency`: inteiro de `1` a `7` dias/sessões por semana.
    - `duration_weeks`: `12` (3 meses), `24` (6 meses) ou `48` (12 meses).
    - `target_units = weekly_frequency * duration_weeks`.
    - Cada dia/sessão marcada soma `+1`.
  - **`mission` (Missão Pontual):**
    - `node_steps`: de `1` a `5` sub-etapas definidas pelo usuário.
    - Se o usuário não cadastrar sub-etapas, o sistema cria automaticamente **1 sub-etapa implícita** com o título do nó (`target_units = 1`).
    - `duration_weeks` (`12 | 24 | 48`) é opcional como horizonte de referência e **não altera** `target_units`.
    - Cada sub-etapa concluída soma `+1`.

### Edge Cases de XP e Desbloqueio

| Caso | Regra V1 |
|---|---|
| **Toque duplo no mesmo dia (`habit`)** | Bloqueado no banco via unicidade `(node_id, date)` quando `step_id IS NULL`. Máximo de 1 check-in/dia por hábito. |
| **Múltiplas sub-etapas no mesmo dia (`mission`)** | Permitido. A unicidade é por `step_id`, não por `(node_id, date)`. |
| **Desfazer toque acidental** | Permitido desmarcar apenas **no mesmo dia** (tela `Hoje`) ou **durante a Revisão Semanal aberta**, somente enquanto `status != 'mastered'`. Nós `mastered` são imutáveis. |
| **Over-delivery semanal (`habit`)** | Check-ins além de `weekly_frequency` na mesma semana somam `+1` normalmente (aceleram a maestria e marcam a semana como `perfeita`). |
| **Transição `active → mastered` e auto-desbloqueio** | Ocorre na mesma transação quando `completed_units >= target_units`: fixa `completed_units = target_units`, grava `mastered_at` e promove o próximo nó `locked` de menor `position` na mesma trilha para `active` (`activated_at = now()`), respeitando `max_active_nodes` e o teto global de 5 nós ativos. Sem próximo nó `locked`, encerra sem erro. |
| **Prazo expirado sem 100%** | Sem penalidade nem status de "falha". O nó permanece `active` e a grade semanal continua adicionando semanas até atingir 100% ou ser revisado. |
| **Edição/reordenação na Revisão Semanal** | Nós `mastered` são somente leitura; sub-etapas já concluídas (`is_done = true`) não podem ser removidas; `target_units` não pode cair abaixo de `completed_units`; rebaixar um nó `active` para `locked` preserva intactos `completed_units` e `checkins`. |

---

## 5. Criação de Nós (Frase de Ação)

Formulário guiado que aproveita o item do brain dump no padrão:

```text
Eu vou [item do brainstorm] | [frequência semanal OU 1–5 etapas] | [prazo: 3m / 6m / 12m]
```

- **`title`:** rótulo curto exibido no nó da árvore e no card da tela `Hoje`.
- **`action_phrase`:** frase completa montada pelo formulário e exibida no drawer/revisão.

---

## 6. Ritmo de Uso e Trava de Edição

- **Registro híbrido:**
  - `source: daily` — check-in rápido em 1 toque na tela `Hoje`.
  - `source: weekly_review` — preenchimento retroativo da semana fechada na tela `Revisão Semanal`.
- **Trava de Edição:** fora da Revisão Semanal, a árvore é **somente leitura estruturalmente** (bloqueia adicionar, editar, excluir, reordenar nós ou mudar `max_active_nodes`).
- **Desbloqueio temporário:** acionado apenas na tela `Revisão Semanal` pelo botão **"Desbloquear Edição da Árvore"**. Libera edição server-side por **30 minutos** (renovável na própria revisão) ou até o usuário clicar em **"Travar Árvore"** / concluir a revisão. Ver [`ADR-004`](./decisions/004-xp-engine-week-key-and-edit-lock.md).

---

## 7. Classificação Semanal (Drawer) e Gráfico Radar

### Grade Semana a Semana (Drawer do Nó)
Contada a partir da semana de `activated_at` até a semana atual (ou `mastered_at`), usando semanas ISO `YYYYWW` (Seg–Dom, fuso horário do usuário):

| Tipo | Classificação | Critério |
|---|---|---|
| `habit` | **Perfeita** | `checkins_na_semana >= weekly_frequency` |
| `habit` | **Parcial** | `0 < checkins_na_semana < weekly_frequency` |
| `habit` | **Zerada** | `checkins_na_semana == 0` |
| `mission` | **Concluída** | Semana em que a última etapa foi finalizada (`mastered_at`) |
| `mission` | **Progresso** | `>= 1` sub-etapa concluída na semana (sem finalizar o nó) |
| `mission` | **Zerada** | `0` sub-etapas concluídas na semana |

### Gráfico Radar (Revisão Semanal)
Escala normalizada **0–100%** por pilar ativo, evitando distorção entre hábitos (muitas unidades) e missões (1–5 unidades). Dois modos alternáveis:

1. **Aderência da Semana:** média de cumprimento dos nós ativos do pilar na semana revisada (`min(1, checkins_semana / weekly_frequency)` para hábitos; `100%` se houve avanço/conclusão de etapa na semana ou `0%` para missões).
2. **XP Acumulado no Ciclo:** `sum(completed_units) / sum(target_units)` de todos os nós (`mastered` + `active` + `locked`) do pilar.

---

## 8. Escopo V1 vs. Backlog V2

| Entra na V1 | Fora de Escopo (Backlog V2) |
|---|---|
| Single-user com senha via env + cookie `HttpOnly` | Multiusuário, cadastro completo, login OAuth e planos pagos |
| Trilhas lineares (3–5 pilares ativos, até 25 itens) | Bifurcações na árvore / modo exceção (pausar nó por imprevisto e avançar nó paralelo) |
| Sub-etapas manuais (1–5) em missões | Sugestão automática de sub-etapas com IA |
| PWA instalável (`manifest.json` + ícones) | Notificações push nativas e fila de escrita offline (Service Worker) |
| Check-in `daily` + retroativo `weekly_review` | Integrações externas (calendário, wearables, webhooks) |
| Gráfico Radar normalizado + grade semanal por nó | Relatórios anuais comparativos e exportação CSV/PDF |

---

## 9. Critérios de Sucesso e Fronteiras da V1

### Critérios de Sucesso Verificáveis
1. Setup 5/25 concluído em `< 3 min`, gerando entre 3 e 5 trilhas ativas e no máximo **5 nós `active` globais**.
2. Check-in diário em 1 toque sem duplicidade no mesmo dia para hábitos (`(node_id, date)` único) e com múltiplas sub-etapas/dia permitidas em missões.
3. Zero regressão automática de XP em semanas zeradas ou prazos expirados.
4. **100%** das mutações estruturais bloqueadas server-side (`TREE_LOCKED`) fora da janela da Revisão Semanal.

### Fronteiras para Implementação (Boundaries)
- **Sempre:** validar entradas com Zod, exigir `requireAuth()` em toda Server Action, atualizar `completed_units` e `checkins` na mesma `$transaction` e rodar testes + `npm run build` ao fechar cada etapa.
- **Perguntar antes:** alterar o `schema.prisma`, adicionar dependências fora da stack definida ou flexibilizar regras da trava de edição / Regra 5/25.
- **Nunca:** commitar segredos (`.env`), expor `APP_PASSWORD`/`AUTH_SECRET` ao cliente, deletar ou editar nós `mastered`, ou adicionar bibliotecas pesadas de grafo na V1.
