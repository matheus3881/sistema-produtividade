# DATA_MODEL — Modelagem de Dados (V1.1)

> **Banco:** PostgreSQL (Neon ou Supabase) | **ORM:** Prisma | **Referências:** [`ADR-002`](./decisions/002-postgresql-prisma-and-v2-readiness.md), [`ADR-004`](./decisions/004-xp-engine-week-key-and-edit-lock.md)

## 1. Visão Geral e Prontidão para V2

Além das 5 tabelas centrais do domínio (`brain_dump_items`, `tracks`, `nodes`, `node_steps`, `checkins`), o modelo inclui **2 tabelas auxiliares enxutas**:

- **`users`:** recebe 1 único registro seedado na V1 (`Owner`), guardando `timezone`, `setup_completed_at` e `edit_unlocked_until`. Evita refatoração estrutural quando o produto evoluir para multiusuário na V2 (todas as raízes já carregam `user_id`).
- **`weekly_reviews`:** registra quais semanas já foram fechadas e guarda notas opcionais da revisão.

---

## 2. Diagrama Entidade-Relacionamento

```mermaid
erDiagram
    users ||--o{ brain_dump_items : owns
    users ||--o{ tracks : owns
    users ||--o{ weekly_reviews : logs
    tracks ||--o{ nodes : contains
    nodes ||--o{ node_steps : breaks_into
    nodes ||--o{ checkins : records
    node_steps o|--o{ checkins : completes
    brain_dump_items o|--o| nodes : converts_to

    users {
        uuid id PK
        string name
        string timezone
        datetime setup_completed_at
        datetime edit_unlocked_until
    }
    brain_dump_items {
        uuid id PK
        uuid user_id FK
        string content
        enum suggested_pillar
        uuid node_id FK
        enum status
        int position
    }
    tracks {
        uuid id PK
        uuid user_id FK
        enum pillar_key
        bool is_active
        int max_active_nodes
    }
    nodes {
        uuid id PK
        uuid track_id FK
        int position
        string title
        string action_phrase
        enum type
        enum cadence
        int weekly_frequency
        int duration_weeks
        int monthly_frequency
        int duration_months
        int target_units
        int completed_units
        enum status
        datetime activated_at
        datetime mastered_at
    }
    node_steps {
        uuid id PK
        uuid node_id FK
        string label
        bool is_done
        bool is_implicit
        int position
        datetime done_at
    }
    checkins {
        uuid id PK
        uuid node_id FK
        uuid step_id FK
        date date
        int entry_index
        int week_number
        enum source
    }
    weekly_reviews {
        uuid id PK
        uuid user_id FK
        int week_number
        string notes
        datetime completed_at
    }
```

---

## 3. Detalhamento das Tabelas e Índices

| Tabela | Propósito | Chaves / Unicidade | Índices & Deleção |
|---|---|---|---|
| `users` | Dono da conta (`Owner` na V1), timezone, status do setup e trava `edit_unlocked_until` | PK `id` (UUID) | Raiz da árvore; cascata ao remover usuário na V2 |
| `brain_dump_items` | Rascunhos do passo 1 (até 25 itens ativos por ciclo) antes/depois de virarem nós | PK `id`; `UNIQUE (node_id)` nullable | `INDEX (user_id, status, position)`; `node_id` usa `ON DELETE SET NULL` |
| `tracks` | 6 trilhas fixas pré-criadas no seed por usuário (`is_active` para 3–5) | PK `id`; `UNIQUE (user_id, pillar_key)` | `INDEX (user_id, is_active)`; `ON DELETE CASCADE` em `user_id` |
| `nodes` | Hábitos e missões lineares dentro de uma trilha | PK `id`; `UNIQUE (track_id, position)` | `INDEX (track_id, status)`; `ON DELETE CASCADE` em `track_id` |
| `node_steps` | Sub-etapas (`1..5`) de missões (ou 1 etapa implícita `is_implicit = true`) | PK `id`; `UNIQUE (node_id, position)` | `ON DELETE CASCADE` em `node_id` |
| `checkins` | Registro de cada `+1 XP` (diário ou retroativo) | PK `id` + 2 **partial unique indexes** (SQL) | `INDEX (node_id, week_number)`, `INDEX (week_number)`, `INDEX (date)`; `ON DELETE CASCADE` em `node_id` e `step_id` |
| `weekly_reviews` | Controle de semanas revisadas e nota qualitativa | PK `id`; `UNIQUE (user_id, week_number)` | `ON DELETE CASCADE` em `user_id` |

---

## 4. Regras de Integridade Críticas

### 4.1 Partial Unique Indexes em `checkins` (SQL na migration)
O Prisma não expressa índices únicos parciais (`WHERE`) via `@@unique`. Por isso, as migrations incluem explicitamente:

- **Hábitos (`step_id IS NULL`):** único por `(node_id, date, entry_index)` (atualizado na migration `20261228193000_v1_1_monthly_cadence`).
  - Hábitos `weekly` gravam sempre `entry_index = 0` (mantendo o limite estrito de 1 check-in/dia).
  - Hábitos `monthly` incrementam `entry_index` (`0, 1, 2...`) para permitir múltiplos lançamentos no mesmo dia quando necessário.
- **Missões (`step_id IS NOT NULL`):** cada sub-etapa pode gerar no máximo 1 check-in (múltiplas etapas no mesmo dia são válidas).

### 4.2 Consistência de `completed_units` e Transições
`nodes.completed_units` é mantido desnormalizado para leituras rápidas da árvore e da tela `Hoje`, mas **só pode ser alterado dentro do mesmo `prisma.$transaction`** que:
1. Insere ou remove a linha em `checkins` (e atualiza `node_steps.is_done`/`done_at` em missões);
2. Recalcula ou incrementa/decrementa `completed_units` respeitando `0 <= completed_units <= target_units`;
3. Se `completed_units >= target_units`, promove o nó para `mastered` (`mastered_at = now()`) e promove o próximo nó `locked` de menor `position` da trilha para `active` (`activated_at = now()`), respeitando `max_active_nodes` e o teto global de 5 nós ativos simultâneos.

### 4.3 Reordenação Segura com `UNIQUE (track_id, position)`
Constraints únicas no PostgreSQL não são deferíveis por padrão. Ao reordenar nós na Revisão Semanal, executar em **duas fases** dentro de `prisma.$transaction`:
1. Atualizar os nós afetados para posições negativas temporárias (`-1, -2, -3...`);
2. Atualizar para as posições finais (`1, 2, 3...`).

Toda reordenação ou troca `active ↔ locked` deve preservar a invariante de posição **`mastered → active → locked`** dentro da trilha, garantindo consistência do auto-desbloqueio (`ORDER BY position ASC` entre `locked`) e das linhas conectoras da UI.

### 4.4 Semântica de `week_number` (`YYYYWW`) e `@db.Date`
Armazenar `week_number` como inteiro ISO `YYYYWW` (ex.: `202652`, `202701`), calculado a partir de `date` no `timezone` do usuário (semana **Seg–Dom**). Garante ordenação cronológica simples (`ORDER BY week_number`) sem colisões na virada do ano.

**Atenção de fuso horário (`@db.Date`):** nunca passar `new Date()` bruto para colunas `@db.Date` (após 21h em `America/Sao_Paulo`, o timestamp UTC já virou o dia seguinte). Sempre extrair `YYYY-MM-DD` via `Intl.DateTimeFormat('en-CA', { timeZone: user.timezone })` e gravar ``new Date(`${ymd}T00:00:00.000Z`)``.

---

## 5. Schema Aplicado (`prisma/schema.prisma`)

> **Fonte de verdade:** `prisma/schema.prisma` + migrations `20261228000000_init` e `20261228193000_v1_1_monthly_cadence`.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

enum PillarKey {
  saude_corpo
  carreira_trabalho
  estudos_habilidades
  financas_patrimonio
  vida_pessoal
  projetos_criacao
}

enum NodeType {
  habit
  mission
}

enum HabitCadence {
  weekly
  monthly
}

enum NodeStatus {
  locked
  active
  mastered
}

enum CheckinSource {
  daily
  weekly_review
}

enum BrainDumpStatus {
  draft
  scheduled
  archived
}

model User {
  id                String          @id @default(uuid()) @db.Uuid
  name              String
  timezone          String          @default("America/Sao_Paulo")
  setupCompletedAt  DateTime?       @map("setup_completed_at")
  editUnlockedUntil DateTime?       @map("edit_unlocked_until")
  createdAt         DateTime        @default(now()) @map("created_at")
  updatedAt         DateTime        @updatedAt @map("updated_at")

  tracks         Track[]
  brainDumpItems BrainDumpItem[]
  weeklyReviews  WeeklyReview[]

  @@map("users")
}

model BrainDumpItem {
  id              String          @id @default(uuid()) @db.Uuid
  userId          String          @map("user_id") @db.Uuid
  content         String
  suggestedPillar PillarKey?      @map("suggested_pillar")
  nodeId          String?         @unique @map("node_id") @db.Uuid
  status          BrainDumpStatus @default(draft)
  position        Int
  createdAt       DateTime        @default(now()) @map("created_at")
  updatedAt       DateTime        @updatedAt @map("updated_at")

  user User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  node Node? @relation(fields: [nodeId], references: [id], onDelete: SetNull)

  @@index([userId, status, position])
  @@map("brain_dump_items")
}

model Track {
  id             String    @id @default(uuid()) @db.Uuid
  userId         String    @map("user_id") @db.Uuid
  pillarKey      PillarKey @map("pillar_key")
  isActive       Boolean   @default(false) @map("is_active")
  maxActiveNodes Int       @default(1) @map("max_active_nodes")
  createdAt      DateTime  @default(now()) @map("created_at")
  updatedAt      DateTime  @updatedAt @map("updated_at")

  user  User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  nodes Node[]

  @@unique([userId, pillarKey])
  @@index([userId, isActive])
  @@map("tracks")
}

model Node {
  id              String     @id @default(uuid()) @db.Uuid
  trackId         String     @map("track_id") @db.Uuid
  position        Int
  title           String
  actionPhrase    String     @map("action_phrase")
  type             NodeType
  cadence          HabitCadence @default(weekly)
  weeklyFrequency  Int?         @map("weekly_frequency")
  durationWeeks    Int?         @map("duration_weeks")
  monthlyFrequency Int?         @map("monthly_frequency")
  durationMonths   Int?         @map("duration_months")
  targetUnits      Int          @map("target_units")
  completedUnits  Int        @default(0) @map("completed_units")
  status          NodeStatus @default(locked)
  activatedAt     DateTime?  @map("activated_at")
  masteredAt      DateTime?  @map("mastered_at")
  createdAt       DateTime   @default(now()) @map("created_at")
  updatedAt       DateTime   @updatedAt @map("updated_at")

  track         Track          @relation(fields: [trackId], references: [id], onDelete: Cascade)
  steps         NodeStep[]
  checkins      Checkin[]
  brainDumpItem BrainDumpItem?

  @@unique([trackId, position])
  @@index([trackId, status])
  @@map("nodes")
}

model NodeStep {
  id         String    @id @default(uuid()) @db.Uuid
  nodeId     String    @map("node_id") @db.Uuid
  label      String
  isDone     Boolean   @default(false) @map("is_done")
  isImplicit Boolean   @default(false) @map("is_implicit")
  position   Int
  doneAt     DateTime? @map("done_at")
  createdAt  DateTime  @default(now()) @map("created_at")
  updatedAt  DateTime  @updatedAt @map("updated_at")

  node     Node      @relation(fields: [nodeId], references: [id], onDelete: Cascade)
  checkins Checkin[]

  @@unique([nodeId, position])
  @@map("node_steps")
}

model Checkin {
  id         String        @id @default(uuid()) @db.Uuid
  nodeId     String        @map("node_id") @db.Uuid
  stepId     String?       @map("step_id") @db.Uuid
  date       DateTime      @db.Date
  entryIndex Int           @default(0) @map("entry_index")
  weekNumber Int           @map("week_number")
  source     CheckinSource
  createdAt  DateTime      @default(now()) @map("created_at")

  node Node      @relation(fields: [nodeId], references: [id], onDelete: Cascade)
  step NodeStep? @relation(fields: [stepId], references: [id], onDelete: Cascade)

  @@index([nodeId, weekNumber])
  @@index([weekNumber])
  @@index([date])
  @@map("checkins")
}

model WeeklyReview {
  id          String   @id @default(uuid()) @db.Uuid
  userId      String   @map("user_id") @db.Uuid
  weekNumber  Int      @map("week_number")
  notes       String?
  completedAt DateTime @default(now()) @map("completed_at")
  createdAt   DateTime @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, weekNumber])
  @@map("weekly_reviews")
}
```

### SQL Complementar (Migrations Inicial + V1.1)

```sql
-- Unicidade parcial de check-ins (Prisma não suporta WHERE em @@unique)
CREATE UNIQUE INDEX checkins_habit_node_date_uq
  ON checkins (node_id, date, entry_index)
  WHERE step_id IS NULL;

CREATE UNIQUE INDEX checkins_mission_step_uq
  ON checkins (step_id)
  WHERE step_id IS NOT NULL;

-- Invariantes de domínio
ALTER TABLE tracks
  ADD CONSTRAINT tracks_max_active_nodes_chk
  CHECK (max_active_nodes IN (1, 2));

ALTER TABLE nodes
  ADD CONSTRAINT nodes_duration_weeks_chk
  CHECK (duration_weeks IS NULL OR duration_weeks IN (12, 24, 48)),
  ADD CONSTRAINT nodes_weekly_frequency_chk
  CHECK (weekly_frequency IS NULL OR weekly_frequency BETWEEN 1 AND 7),
  ADD CONSTRAINT nodes_monthly_frequency_chk
  CHECK (monthly_frequency IS NULL OR monthly_frequency BETWEEN 1 AND 31),
  ADD CONSTRAINT nodes_duration_months_chk
  CHECK (duration_months IS NULL OR duration_months IN (3, 6, 12)),
  ADD CONSTRAINT nodes_target_units_chk
  CHECK (target_units >= 1),
  ADD CONSTRAINT nodes_completed_units_chk
  CHECK (completed_units >= 0 AND completed_units <= target_units),
  ADD CONSTRAINT nodes_type_fields_chk
  CHECK (
    (
      type = 'habit'
      AND cadence = 'weekly'
      AND weekly_frequency IS NOT NULL
      AND duration_weeks IS NOT NULL
      AND monthly_frequency IS NULL
      AND duration_months IS NULL
    )
    OR
    (
      type = 'habit'
      AND cadence = 'monthly'
      AND monthly_frequency IS NOT NULL
      AND duration_months IS NOT NULL
      AND weekly_frequency IS NULL
      AND duration_weeks IS NULL
    )
    OR
    (
      type = 'mission'
      AND weekly_frequency IS NULL
      AND monthly_frequency IS NULL
      AND duration_months IS NULL
    )
  );

ALTER TABLE checkins
  ADD CONSTRAINT checkins_entry_index_chk
  CHECK (entry_index >= 0);
```
