-- Upgrade V1.1: Frequência mensal para hábitos (migration estritamente aditiva)

-- CreateEnum
CREATE TYPE "HabitCadence" AS ENUM ('weekly', 'monthly');

-- AlterTable: nodes (valores padrão preservam 100% dos registros V1 como weekly)
ALTER TABLE "nodes"
  ADD COLUMN "cadence" "HabitCadence" NOT NULL DEFAULT 'weekly',
  ADD COLUMN "monthly_frequency" INTEGER,
  ADD COLUMN "duration_months" INTEGER;

-- AlterTable: checkins (entry_index = 0 mantém unicidade 1/dia para hábitos semanais
-- e permite múltiplos lançamentos no mesmo dia para hábitos mensais)
ALTER TABLE "checkins"
  ADD COLUMN "entry_index" INTEGER NOT NULL DEFAULT 0;

-- Recria constraint nodes_type_fields_chk suportando weekly, monthly e mission
ALTER TABLE "nodes"
  DROP CONSTRAINT IF EXISTS "nodes_type_fields_chk";

ALTER TABLE "nodes"
  ADD CONSTRAINT "nodes_monthly_frequency_chk"
  CHECK ("monthly_frequency" IS NULL OR "monthly_frequency" BETWEEN 1 AND 31),
  ADD CONSTRAINT "nodes_duration_months_chk"
  CHECK ("duration_months" IS NULL OR "duration_months" IN (3, 6, 12)),
  ADD CONSTRAINT "nodes_type_fields_chk"
  CHECK (
    (
      "type" = 'habit'
      AND "cadence" = 'weekly'
      AND "weekly_frequency" IS NOT NULL
      AND "duration_weeks" IS NOT NULL
      AND "monthly_frequency" IS NULL
      AND "duration_months" IS NULL
    )
    OR
    (
      "type" = 'habit'
      AND "cadence" = 'monthly'
      AND "monthly_frequency" IS NOT NULL
      AND "duration_months" IS NOT NULL
      AND "weekly_frequency" IS NULL
      AND "duration_weeks" IS NULL
    )
    OR
    (
      "type" = 'mission'
      AND "weekly_frequency" IS NULL
      AND "monthly_frequency" IS NULL
      AND "duration_months" IS NULL
    )
  );

ALTER TABLE "checkins"
  ADD CONSTRAINT "checkins_entry_index_chk"
  CHECK ("entry_index" >= 0);

-- Substitui índice único parcial para suportar entry_index
DROP INDEX IF EXISTS "checkins_habit_node_date_uq";

CREATE UNIQUE INDEX "checkins_habit_node_date_uq"
  ON "checkins" ("node_id", "date", "entry_index")
  WHERE "step_id" IS NULL;
