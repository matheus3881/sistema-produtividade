# ARCHITECTURE — Arquitetura Técnica (V1)

> **Stack:** Next.js (App Router) + TypeScript + Tailwind CSS + Prisma + PostgreSQL + Recharts + Lucide Icons | **Deploy:** Vercel

## 1. Decisões Arquiteturais (ADRs)

- [`ADR-001`](./decisions/001-monolith-nextjs-and-css-tree.md): Monólito Next.js (App Router + Server Actions) e Árvore em CSS Grid/Flexbox.
- [`ADR-002`](./decisions/002-postgresql-prisma-and-v2-readiness.md): PostgreSQL + Prisma com tabela `users` seedada, `weekly_reviews` e partial unique indexes.
- [`ADR-003`](./decisions/003-single-user-auth-httponly-cookie.md): Autenticação single-user via env + cookie `HttpOnly` HMAC-SHA256 + `requireAuth()` nas Server Actions.
- [`ADR-004`](./decisions/004-xp-engine-week-key-and-edit-lock.md): Motor de XP atômico, `week_number` (`YYYYWW`), sub-etapa implícita e trava de edição server-side.

---

## 2. Estrutura de Pastas Prevista

```text
prisma/
├── schema.prisma              # Schema definitivo (baseado em docs/DATA_MODEL.md)
├── seed.ts                    # Idempotente: cria 1 User (Owner) + 6 Tracks
└── migrations/                # Inclui SQL de partial unique indexes e checks
public/
└── icons/                     # 192x192, 512x512 (normal + maskable), 180x180
src/
├── middleware.ts              # Valida cookie sp_session via Web Crypto API (Edge)
├── app/
│   ├── manifest.ts            # PWA Web App Manifest
│   ├── layout.tsx             # Fonte, viewport, metadados PWA e tema dark
│   ├── globals.css            # Tokens CSS e utilitários Tailwind
│   ├── api/health/route.ts    # Healthcheck público para deploy/monitoramento
│   ├── (auth)/login/page.tsx  # Tela de senha única
│   └── (app)/
│       ├── layout.tsx         # Shell autenticado (nav responsiva + banner edição)
│       ├── page.tsx           # Redirect: /setup (se pendente) ou /hoje
│       ├── setup/page.tsx     # Setup / Brain Dump (5/25)
│       ├── hoje/page.tsx      # Check-in diário mobile-first
│       ├── arvore/page.tsx    # Árvore de Habilidades + Drawer semanal
│       └── revisao/page.tsx   # Revisão Semanal + Radar + Desbloqueio de edição
├── actions/
│   ├── auth.ts                # login, logout
│   ├── setup.ts               # CRUD brain_dump_items, completeSetup
│   ├── checkins.ts            # toggleHabitCheckin, toggleMissionStep
│   ├── tree.ts                # reorder, updateNode, addNode, toggleActive, setMaxActive
│   └── review.ts              # unlockTreeEdit, lockTreeEdit, completeWeeklyReview
├── lib/
│   ├── prisma.ts              # Singleton globalThis para hot-reload/serverless
│   ├── auth.ts                # Hash/verify HMAC (Node + Web Crypto) e requireAuth()
│   ├── dates.ts               # Fuso do usuário, week_number YYYYWW, intervalo Seg–Dom
│   ├── xp.ts                  # Funções puras: progresso, status semanal, score do Radar
│   ├── pillars.ts             # Metadados estáticos dos 6 pilares (nome, cor, ícone)
│   └── validators.ts          # Schemas Zod compartilhados entre UI e Server Actions
└── components/
    ├── layout/                # BottomNav, Sidebar/TopBar, EditModeBanner
    ├── setup/                 # BrainDumpStep, PillarsStep, NodesBuilderStep
    ├── hoje/                  # ActiveHabitCard, ActiveMissionCard, MasteryToast
    ├── arvore/                # TrackColumn, SkillNodeCard, ConnectorLine, NodeDrawer
    ├── revisao/               # RetroWeekGrid, PillarRadarChart, UnlockEditButton
    └── ui/                    # Primitivos leves (Button, Badge, Drawer, Tabs)
```

---

## 3. Fluxo de Dados e Server Actions

- **Leituras:** Server Components consultam o Prisma diretamente (zero API REST intermediária na V1).
- **Mutações:** exclusivamente via Server Actions em `src/actions/*`, seguindo sempre o mesmo pipeline:
  1. `const user = await requireAuth();`
  2. Validação do input com `Zod`.
  3. Se a ação altera a estrutura da árvore: `await assertTreeEditable(user.id)` (verifica `edit_unlocked_until > now()`).
  4. Escrita atômica em `prisma.$transaction(...)`.
  5. `revalidatePath(...)` apenas nas rotas afetadas (`/hoje`, `/arvore`, `/revisao`, `/setup`).
  6. Retorno tipado: `{ ok: true, data: T } | { ok: false, error: string, code: ActionErrorCode }`.

### Contrato de Server Actions

| Módulo | Actions Principais | Regra de Trava |
|---|---|---|
| `auth.ts` | `loginAction`, `logoutAction` | Pública / Autenticada |
| `setup.ts` | `saveBrainDumpItem`, `deleteBrainDumpItem`, `completeSetupAction` | Apenas antes de `setupCompletedAt` (ou com modo edição) |
| `checkins.ts` | `toggleHabitCheckinAction`, `toggleMissionStepAction` | Sempre liberada para nós `active` (respeitando janela de undo) |
| `tree.ts` | `createNodeAction`, `updateNodeAction`, `deleteNodeAction`, `reorderTrackNodesAction`, `setTrackMaxActiveAction`, `swapActiveNodeAction` | **Exige `assertTreeEditable()`** |
| `review.ts` | `unlockTreeEditAction`, `lockTreeEditAction`, `completeWeeklyReviewAction` | Autenticada |

---

## 4. Autenticação (`HttpOnly` Cookie + Middleware)

### Variáveis de Ambiente
| Variável | Uso |
|---|---|
| `APP_PASSWORD` | Senha pessoal de acesso (mín. recomendado: 12 caracteres) |
| `AUTH_SECRET` | Segredo aleatório para assinatura HMAC-SHA256 (mín. 32 bytes hex) |
| `DATABASE_URL` | Connection string **pooled** (runtime serverless Vercel): **Neon** host `-pooler` com `?sslmode=require` · **Supabase** porta `6543` com `?pgbouncer=true` |
| `DIRECT_URL` | Connection string **direta** (`prisma migrate deploy`): **Neon** host sem `-pooler` com `?sslmode=require` · **Supabase** porta `5432` |

### Fluxo de Sessão
1. `loginAction` calcula SHA-256 da senha recebida e da `APP_PASSWORD`, comparando com `crypto.timingSafeEqual`.
2. Se válida, assina o cookie `sp_session`:
   - **Formato:** `v1.<iat_unix>.<exp_unix>.<hmac_sha256_base64url>`
   - **Flags:** `HttpOnly`, `Secure` (quando `NODE_ENV === "production"`), `SameSite=Lax`, `Path=/`, `Max-Age=2592000` (30 dias).
3. `src/middleware.ts` roda no Edge Runtime e valida assinatura e expiração usando **Web Crypto API (`crypto.subtle`)**.
4. **Rotas liberadas no matcher/middleware** (evita quebrar instalação PWA e assets):
   - `/login`
   - `/api/health`
   - `/manifest.webmanifest`
   - `/icons/*`
   - `/_next/*`
   - `/favicon.ico`
5. **Defesa em profundidade:** toda Server Action e rota autenticada executa `requireAuth()` novamente no runtime Node.js — nunca confiar apenas no middleware.

---

## 5. Trava de Edição Server-Side

- `users.edit_unlocked_until` controla a janela de edição estrutural.
- **`unlockTreeEditAction`:** define `edit_unlocked_until = now() + 30 min`.
- **`lockTreeEditAction` / `completeWeeklyReviewAction`:** define `edit_unlocked_until = null`.
- O layout autenticado lê esse campo no servidor e exibe um banner persistente com contagem regressiva e atalho **"Travar Árvore"** sempre que ativo.
- Mesmo que alguém altere o DOM/cliente, `src/actions/tree.ts` rejeita qualquer mutação com `code: "TREE_LOCKED"` se `edit_unlocked_until` for nulo ou expirado.

---

## 6. Configuração de PWA (V1)

- `src/app/manifest.ts` retorna `MetadataRoute.Manifest`:
  - `name`: `"Árvore de Habilidades"` / `short_name`: `"Skills"`
  - `start_url`: `"/hoje"`
  - `display`: `"standalone"`
  - `orientation`: `"portrait"`
  - `background_color`: `"#0B0F17"` / `theme_color`: `"#0B0F17"`
  - `icons`: `192x192` (`image/png`), `512x512` (`image/png`, normal e `purpose: "maskable"`).
- `public/icons/apple-touch-icon.png` (`180x180`) referenciado em `metadata.icons`.
- `viewport` com `viewportFit: "cover"` + `env(safe-area-inset-bottom)` na navegação inferior mobile.
- **Decisão V1:** a V1 **não** registra Service Worker com cache de escrita offline para evitar conflitos de `completed_units` e `checkins`. Suporte offline completo fica no Backlog V2.

---

## 7. Deploy na Vercel e Observabilidade Mínima

- **Build command sugerido na Vercel:** `npx prisma generate && npx prisma migrate deploy && next build` (usando `DIRECT_URL` nas migrations).
- **Singleton Prisma:** instância armazenada em `globalThis` fora de produção para evitar exaustão de conexões.
- **Healthcheck:** `GET /api/health` retorna `{ status: "ok", db: "up" }` após `SELECT 1` simples (sem expor segredos).
- **Logs:** erros de Server Actions são logados no servidor com contexto (`action`, `code`, `userId`, sem logar senha ou cookie) e retornam mensagens curtas ao cliente.

---

## 8. Convenções de Código, Comandos e Testes

### Versões e Pontos de Atenção
- **Next.js `15+` (App Router):** `cookies()` e `headers()` em `next/headers` são assíncronos (`await cookies()`).
- **Prisma `^6.x`:** manter na série 6 para compatibilidade direta com `url` e `directUrl` no `schema.prisma` (não subir para Prisma 7 sem migrar a configuração).
- **Zod `^3.x`** para validação compartilhada e **Vitest** para testes unitários.

### Comandos Padrão
| Ação | Comando |
|---|---|
| Desenvolvimento | `npm run dev` |
| Build de produção | `npm run build` |
| Lint | `npm run lint` |
| Testes unitários | `npm test` (`vitest run`) |
| Migration / Seed | `npx prisma migrate dev` · `npx prisma db seed` |

### Padrão Canônico de Server Action
```ts
'use server';

import { revalidatePath } from 'next/cache';
import { requireAuth, assertTreeEditable } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actionInputSchema } from '@/lib/validators';

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: 'UNAUTHORIZED' | 'VALIDATION' | 'TREE_LOCKED' | 'RULE_VIOLATION' | 'NOT_FOUND' };

export async function exampleTreeAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireAuth();
  const parsed = actionInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'Dados inválidos.', code: 'VALIDATION' };

  const lock = await assertTreeEditable(user.id);
  if (!lock.ok) return lock;

  const updated = await prisma.$transaction(async (tx) => tx.node.update({ where: { id: parsed.data.id }, data: {} }));
  revalidatePath('/arvore');
  return { ok: true, data: { id: updated.id } };
}
```

### Estratégia de Testes (`tests/unit/`)
- **`dates.test.ts`:** virada de ano ISO (`202652 → 202701`), intervalo Seg–Dom e conversão `@db.Date` em `America/Sao_Paulo` (ex.: `23:30 BRT` continua no mesmo dia).
- **`xp.test.ts`:** cálculo de `progress`, over-delivery em hábitos, missão com sub-etapa implícita (`1/1`), nó expirado sem punição e score `0–100%` do Radar.
- **`validators.test.ts`:** limites de brain dump (`<= 25`), pilares (`3..5`), sub-etapas (`1..5`) e frase de ação.
- **`auth.test.ts`:** geração/verificação HMAC, rejeição de cookie adulterado ou expirado.
