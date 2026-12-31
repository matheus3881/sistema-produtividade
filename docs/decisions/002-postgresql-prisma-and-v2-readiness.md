# ADR-002: PostgreSQL + Prisma com preparação para multiusuário e partial unique indexes

## Status
Accepted

## Date
2026-12-28

## Context
O modelo é fortemente relacional (usuário → trilhas → nós → sub-etapas → check-ins) e exige transações ACID para atualizar `completed_units`, promover nós para `mastered` e desbloquear o próximo nó. Embora a V1 seja single-user, o produto deve evoluir para multiusuário na V2 sem reescrever o schema.

## Decision
Usar **PostgreSQL (Neon ou Supabase) + Prisma**, incluindo desde a V1:
1. Tabela **`users`** com 1 registro seedado (`Owner`), contendo `timezone`, `setup_completed_at` e `edit_unlocked_until`, e `user_id` nas tabelas raiz (`tracks`, `brain_dump_items`, `weekly_reviews`).
2. Tabela **`weekly_reviews`** para histórico de semanas fechadas e notas da revisão.
3. **Partial unique indexes** adicionados via SQL na migration inicial do Prisma para garantir integridade distinta entre hábitos (`(node_id, date) WHERE step_id IS NULL`) e missões (`(step_id) WHERE step_id IS NOT NULL`).

## Alternatives Considered

### Schema sem tabela `users` (tudo implícito single-user)
- Pros: 1 tabela a menos na V1.
- Cons: exige migration destrutiva/backfill e reescrita de todas as queries e constraints únicas ao abrir para multiusuário na V2.
- Rejected: o custo de manter 1 registro seedado na V1 é irrisório frente à segurança de evolução.

### SQLite / Turso ou MongoDB
- Pros: setup local imediato (SQLite) ou flexibilidade documental (MongoDB).
- Cons: SQLite limita concorrência/recursos de check constraints; MongoDB complica transações relacionais e constraints de unicidade parcial.
- Rejected: PostgreSQL oferece ACID completo, partial unique indexes nativos e hosting gerenciado gratuito (Neon/Supabase).

## Consequences
- Migração para multiusuário na V2 resume-se a substituir a resolução de sessão por `user_id` real, sem alterar tabelas centrais.
- Como o Prisma não expressa `WHERE` em `@@unique`, a primeira migration contém SQL manual que deve ser preservado no repositório.
- O deploy exige duas variáveis (`DATABASE_URL` pooled + `DIRECT_URL` direta para migrations).
