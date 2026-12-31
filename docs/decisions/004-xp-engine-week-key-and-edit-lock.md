# ADR-004: Motor de XP atômico, chave semanal `YYYYWW` e trava de edição server-side

## Status
Accepted

## Date
2026-12-28

## Context
O sistema combina dois tipos de nós (`habit` e `mission`) em uma fórmula única de XP, além de relatórios semanais, Gráfico Radar comparando pilares distintos e uma trava de edição estrutural para evitar autossabotagem durante a semana. Escolhas ambíguas aqui geram bugs sutis (virada de ano, dupla contagem, distorção do radar ou burla da trava apenas na UI).

## Decision
1. **Contador atômico:** `nodes.completed_units` é mantido desnormalizado, mas atualizado exclusivamente dentro do mesmo `prisma.$transaction` que altera `checkins`/`node_steps`, dispara maestria (`mastered`) e promove o próximo nó `locked`.
2. **Sub-etapa implícita:** missões sem sub-etapas recebem 1 `node_step` automática (`is_implicit = true`, `target_units = 1`), unificando toda lógica de check-in de missão em `step_id`.
3. **Chave semanal `YYYYWW`:** `week_number` usa inteiro ISO `YYYYWW` (semana Seg–Dom no `timezone` do usuário) para ordenação cronológica sem colisão na virada de ano (ex.: `202652 → 202701`).
4. **Radar normalizado `0–100%`:** tanto *Aderência da Semana* quanto *XP Acumulado* são expressos em `0–100%` por pilar para permitir comparação justa entre hábitos e missões.
5. **Trava de edição server-side:** `users.edit_unlocked_until` guarda a expiração da janela de 30 min aberta via Revisão Semanal; `assertTreeEditable()` bloqueia mutações estruturais em `src/actions/tree.ts` fora dessa janela.

## Alternatives Considered

### `week_number` relativo ao início do ciclo (`1, 2, 3...`)
- Pros: leitura intuitiva ("Semana 4").
- Cons: quebra quando nós são criados/ativados em momentos diferentes ou quando o fuso muda.
- Rejected: `YYYYWW` é determinístico, indexável e ordenável globalmente (o rótulo visual pode mostrar a data `DD/MM–DD/MM`).

### Gráfico Radar por soma bruta de unidades (`checkins` totais)
- Pros: cálculo direto.
- Cons: hábitos de 5x/sem (60–240 unidades) esmagam visualmente missões de 3 etapas no mesmo gráfico.
- Rejected: escala `0–100%` mantém equilíbrio visual e leitura acionável entre pilares.

### Trava de edição apenas no frontend (botão escondido)
- Pros: dispensa coluna `edit_unlocked_until` no banco.
- Cons: frágil e inconsistente entre abas/dispositivos (ex.: desbloquear no celular e abrir no desktop).
- Rejected: persistir no servidor mantém estado sincronizado e regra de negócio íntegra.

## Consequences
- Leituras de `/hoje` e `/arvore` evitam `COUNT(*)` pesado em `checkins` graças a `completed_units` consistente.
- Viradas de ano exigem atenção e testes unitários dedicados em `src/lib/dates.ts`.
- O usuário pode desbloquear a edição no desktop ou celular e manter o mesmo estado por 30 minutos (com banner visível e botão para retravar imediatamente).
