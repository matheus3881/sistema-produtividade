# IMPLEMENTATION_PLAN — Plano de Implementação V1

> **Regra de execução:** 5 etapas independentes e verificáveis. Não avançar para a próxima etapa antes de validar os critérios de aceite da etapa atual.

---

## Etapa 1 — Fundação, Schema Prisma, Auth & PWA

**Objetivo:** Subir o esqueleto Next.js com banco modelado, autenticação `HttpOnly`, shell responsivo e manifesto PWA.

**Dependências:** Nenhuma.

> **Nota prática:** a pasta `docs/` já existe na raiz. Ao inicializar o Next.js, rodar `create-next-app` em diretório temporário e mover os arquivos (ou preservar `docs/`) para não sobrescrever a documentação.

**Arquivos principais:** `package.json`, `prisma/schema.prisma`, `prisma/migrations/*`, `prisma/seed.ts`, `src/middleware.ts`, `src/lib/prisma.ts`, `src/lib/auth.ts`, `src/lib/pillars.ts`, `src/actions/auth.ts`, `src/app/manifest.ts`, `src/app/api/health/route.ts`, `src/app/(auth)/login/page.tsx`, `src/app/(app)/layout.tsx`.

- [ ] **(M)** Inicializar Next.js 15+ (App Router, TypeScript, Tailwind CSS) e instalar `prisma@^6`, `@prisma/client@^6`, `zod@^3`, `lucide-react`, `recharts` + devDependency `vitest`.
- [ ] **(S)** Copiar o schema de [`DATA_MODEL.md`](./DATA_MODEL.md#5-rascunho-do-prismaschemaprisma) para `prisma/schema.prisma`, gerar migration `--create-only` e anexar o SQL de partial unique indexes e check constraints.
- [ ] **(S)** Aplicar migration no PostgreSQL e criar `prisma/seed.ts` idempotente (1 `User` `Owner` + 6 `Tracks` inativas).
- [ ] **(M)** Implementar `src/lib/auth.ts` (HMAC-SHA256 Node + Web Crypto + `await cookies()`), `src/middleware.ts` (liberando `/login`, `/api/health`, `/manifest.webmanifest`, `/icons/*`, `/_next/*`), `src/actions/auth.ts` e tela `/login` (+ `tests/unit/auth.test.ts`).
- [ ] **(M)** Implementar `src/app/(app)/layout.tsx` (bottom nav mobile + nav desktop + tema dark base + `EditModeBanner`), `src/app/manifest.ts`, ícones PWA (`192`, `512` maskable, `180` apple-touch) e `/api/health`.

**Critérios de aceite:**
- Sem cookie válido, qualquer rota privada redireciona para `/login`, mas `/manifest.webmanifest`, `/icons/*` e `/api/health` respondem `200`.
- Login com senha errada falha; senha correta grava cookie `HttpOnly` e redireciona para `/setup`.
- Seed rodado 2x não duplica usuário nem trilhas.
- Partial unique index bloqueia 2º check-in de hábito no mesmo dia via SQL direto.

**Checkpoint da Etapa 1:** `npx prisma migrate status && npx prisma db seed && npm test && npm run build` + teste manual de `/login`, `/api/health` e `/manifest.webmanifest`.

---

## Etapa 2 — Setup / Brain Dump (5/25)

**Objetivo:** Permitir configurar o primeiro ciclo completo a partir do despejo de ideias até a ativação da árvore.

**Dependências:** Etapa 1.

**Arquivos principais:** `src/app/(app)/setup/page.tsx`, `src/app/(app)/page.tsx`, `src/actions/setup.ts`, `src/lib/validators.ts`, `src/components/setup/*`.

- [ ] **(M)** Passo 1: despejo de até 25 itens com persistência imediata em `brain_dump_items` (create/edit/delete) + `src/lib/validators.ts` e `tests/unit/validators.test.ts`.
- [ ] **(S)** Passo 2: seleção de 3 a 5 pilares fixos com bloqueio fora do intervalo.
- [ ] **(M)** Passo 3: vínculo item → trilha, ordenação linear (`position`), construtor guiado da Frase de Ação (`"Eu vou ... | ... | 3m/6m/12m"`) e escolha `habit` vs `mission`.
- [ ] **(S)** `completeSetupAction` em transação: ativa as trilhas escolhidas, cria `nodes`, gera 1 `node_step` implícita quando missão não tem etapas, promove o 1º nó de cada trilha para `active` (respeitando o teto global de 5 nós ativos), marca `setupCompletedAt` e redireciona para `/hoje`.

**Critérios de aceite:**
- Recarregar a página no meio do wizard preserva os itens do brain dump já digitados.
- Impossível concluir com `< 3` ou `> 5` pilares, `> 25` itens ou trilha ativa sem nó.
- Missão sem sub-etapas nasce com `target_units = 1` e 1 linha `is_implicit = true` em `node_steps`.
- Após concluir setup, `/` redireciona automaticamente para `/hoje`.

**Checkpoint da Etapa 2:** `npm test && npm run build` + fluxo E2E manual criando 3 pilares (hábito + missão com etapas + missão sem etapas) e conferência dos registros no Prisma Studio/SQL.

---

## Etapa 3 — Motor de XP & Tela Hoje (`/hoje`)

**Objetivo:** Tornar o check-in diário rápido, atômico, acumulativo e sem bugs de concorrência.

**Dependências:** Etapas 1 e 2.

**Arquivos principais:** `src/lib/xp.ts`, `src/lib/dates.ts`, `src/actions/checkins.ts`, `src/app/(app)/hoje/page.tsx`, `src/components/hoje/*`.

- [ ] **(S)** Implementar `src/lib/dates.ts` (conversão no `timezone` do usuário, `@db.Date` seguro via `en-CA` + UTC midnight, `week_number` `YYYYWW`, intervalo Seg–Dom) e `src/lib/xp.ts` (progresso, classificação semanal, score `0–100%` do Radar).
- [ ] **(S)** Escrever testes unitários em `tests/unit/dates.test.ts` (virada `202652 → 202701`, `23:30 BRT`) e `tests/unit/xp.test.ts` (over-delivery, missão sem etapas, nó expirado).
- [ ] **(M)** Implementar `toggleHabitCheckinAction` e `toggleMissionStepAction` em `prisma.$transaction`: proteção contra toque duplo, undo seguro apenas no mesmo dia (ou revisão aberta) enquanto `status != 'mastered'`, transição `active → mastered` e auto-desbloqueio do próximo nó `locked`.
- [ ] **(M)** Construir `/hoje` mobile-first exibindo somente nós `active`, com *optimistic UI*, feedback `+1 XP`, toast de maestria/desbloqueio e aviso discreto de revisão semanal pendente.

**Critérios de aceite:**
- Clique duplo rápido no botão de hábito não cria check-in duplicado nem soma `+2`.
- Marcar 2 sub-etapas de missão no mesmo dia soma `+2` normalmente.
- Atingir `completed_units == target_units` muda status para `mastered`, remove o nó de `/hoje` e ativa o próximo `locked` da trilha automaticamente.
- Tentar desmarcar um nó `mastered` ou um check-in de dia anterior fora da revisão é rejeitado pelo servidor.

**Checkpoint da Etapa 3:** `npm test && npm run build` + teste manual em viewport mobile (`375px`) cobrindo check-in, undo e maestria.

---

## Etapa 4 — Árvore de Habilidades & Drawer Semanal (`/arvore`)

**Objetivo:** Entregar a experiência visual central da Árvore (desktop colunas / mobile abas) com relatório semanal por nó.

**Dependências:** Etapa 3.

**Arquivos principais:** `src/app/(app)/arvore/page.tsx`, `src/components/arvore/*`.

- [ ] **(M)** Implementar layout responsivo em CSS Grid (`>= lg`: 3–5 colunas lado a lado) e abas horizontais por pilar (`< lg`: coluna única vertical).
- [ ] **(S)** Estilizar estados dos nós (`mastered`, `active`, `locked`) e conectores verticais (sólido colorido vs tracejado cinza) com Lucide Icons.
- [ ] **(S)** Tornar tanto o nó quanto a linha conectora clicáveis para abrir o Drawer lateral (desktop) / Bottom Sheet (mobile).
- [ ] **(M)** Exibir no Drawer: frase de ação, barra de XP, sub-etapas (para missões) e **Grade Semana a Semana** (`Perfeita` / `Parcial` / `Zerada`) desde `activated_at` com detalhes por semana (`daily` vs `weekly_review`).

**Critérios de aceite:**
- Sem scroll horizontal indesejado no mobile (`375px`) e sem libs externas de grafo no bundle.
- Todas as semanas desde `activated_at` aparecem na grade (incluindo semanas zeradas e semanas após prazo expirado sem punição).
- Nós `locked` exibem cadeado e abrem prévia no drawer sem permitir check-in.

**Checkpoint da Etapa 4:** `npm run build` + inspeção visual em `375px`, `768px` e `1280px` validando transições de estado e abertura do drawer.

---

## Etapa 5 — Revisão Semanal, Radar, Modo Edição & Deploy (`/revisao`)

**Objetivo:** Fechar o ciclo semanal completo com lançamento retroativo, Gráfico Radar, trava de edição server-side e deploy em produção.

**Dependências:** Etapas 3 e 4.

**Arquivos principais:** `src/app/(app)/revisao/page.tsx`, `src/actions/review.ts`, `src/actions/tree.ts`, `src/components/revisao/*`, controles de edição em `src/components/arvore/*`.

- [ ] **(M)** Implementar seletor da semana fechada e strip `S T Q Q S S D` de lançamento retroativo (`source: weekly_review`), diferenciando visualmente check-ins `daily` vs `weekly_review` e permitindo undo apenas dentro da revisão.
- [ ] **(S)** Implementar Gráfico Radar Recharts (escala `0–100%`, toggle *Aderência da Semana* vs *XP Acumulado*) + resumo numérico por pilar.
- [ ] **(S)** Implementar `unlockTreeEditAction` (`+30 min`), `lockTreeEditAction`, `completeWeeklyReviewAction` e helper `assertTreeEditable()`.
- [ ] **(M)** Implementar Server Actions estruturais em `src/actions/tree.ts` (criar, editar, excluir não-concluído, reordenar em 2 fases preservando `mastered → active → locked`, alternar `max_active_nodes` 1–2 com teto global de 5, swap `active ↔ locked`) e controles inline em `/arvore` quando desbloqueado.
- [ ] **(S)** Configurar projeto na Vercel + PostgreSQL gerenciado (Neon/Supabase), variáveis de ambiente (`APP_PASSWORD`, `AUTH_SECRET`, `DATABASE_URL`, `DIRECT_URL`), rodar build de produção e validar instalação PWA em celular real.

**Critérios de aceite:**
- Chamar qualquer action de `tree.ts` fora da janela `edit_unlocked_until` retorna erro `TREE_LOCKED`.
- Reordenar nós em uma trilha não gera erro de violação de `UNIQUE (track_id, position)` e mantém `mastered → active → locked`.
- Edição não permite excluir `node_steps` concluídas, editar nós `mastered` nem reduzir `target_units < completed_units`.
- App publicado na Vercel responde `/api/health = 200`, autentica com cookie `Secure` e pode ser instalado na tela inicial do celular.

**Checkpoint da Etapa 5:** `npm run lint && npm test && npm run build` + smoke test completo em produção (login → check-in → árvore/drawer → revisão/radar → desbloquear/editar/reordenar → concluir revisão e confirmar retravamento).

---

## Riscos Técnicos e Mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Colisão de `UNIQUE (track_id, position)` ao reordenar nós | Alto | Reordenação em duas fases dentro de `$transaction` (posições negativas temporárias → finais) mantendo `mastered → active → locked`. |
| Virada precoce de data em `@db.Date` após 21h BRT | Alto | Extrair `YYYY-MM-DD` com `Intl.DateTimeFormat('en-CA', { timeZone })` e gravar ``new Date(`${ymd}T00:00:00.000Z`)``; cobrir com `dates.test.ts`. |
| Breaking changes do Prisma 7 com `url`/`directUrl` | Médio | Fixar `prisma@^6` e `@prisma/client@^6` na Etapa 1. |
| Middleware bloquear instalação PWA | Médio | Liberar `/manifest.webmanifest`, `/icons/*`, `/_next/*`, `/favicon.ico` e `/api/health` no matcher do middleware e validar `200` sem cookie. |
