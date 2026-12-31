-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PillarKey" AS ENUM ('saude_corpo', 'carreira_trabalho', 'estudos_habilidades', 'financas_patrimonio', 'vida_pessoal', 'projetos_criacao');

-- CreateEnum
CREATE TYPE "NodeType" AS ENUM ('habit', 'mission');

-- CreateEnum
CREATE TYPE "NodeStatus" AS ENUM ('locked', 'active', 'mastered');

-- CreateEnum
CREATE TYPE "CheckinSource" AS ENUM ('daily', 'weekly_review');

-- CreateEnum
CREATE TYPE "BrainDumpStatus" AS ENUM ('draft', 'scheduled', 'archived');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "setup_completed_at" TIMESTAMP(3),
    "edit_unlocked_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brain_dump_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "suggested_pillar" "PillarKey",
    "node_id" UUID,
    "status" "BrainDumpStatus" NOT NULL DEFAULT 'draft',
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brain_dump_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "pillar_key" "PillarKey" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "max_active_nodes" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nodes" (
    "id" UUID NOT NULL,
    "track_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "action_phrase" TEXT NOT NULL,
    "type" "NodeType" NOT NULL,
    "weekly_frequency" INTEGER,
    "duration_weeks" INTEGER,
    "target_units" INTEGER NOT NULL,
    "completed_units" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'locked',
    "activated_at" TIMESTAMP(3),
    "mastered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "node_steps" (
    "id" UUID NOT NULL,
    "node_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "is_done" BOOLEAN NOT NULL DEFAULT false,
    "is_implicit" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "done_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "node_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checkins" (
    "id" UUID NOT NULL,
    "node_id" UUID NOT NULL,
    "step_id" UUID,
    "date" DATE NOT NULL,
    "week_number" INTEGER NOT NULL,
    "source" "CheckinSource" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_reviews" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "week_number" INTEGER NOT NULL,
    "notes" TEXT,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weekly_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brain_dump_items_node_id_key" ON "brain_dump_items"("node_id");

-- CreateIndex
CREATE INDEX "brain_dump_items_user_id_status_position_idx" ON "brain_dump_items"("user_id", "status", "position");

-- CreateIndex
CREATE INDEX "tracks_user_id_is_active_idx" ON "tracks"("user_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "tracks_user_id_pillar_key_key" ON "tracks"("user_id", "pillar_key");

-- CreateIndex
CREATE INDEX "nodes_track_id_status_idx" ON "nodes"("track_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "nodes_track_id_position_key" ON "nodes"("track_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "node_steps_node_id_position_key" ON "node_steps"("node_id", "position");

-- CreateIndex
CREATE INDEX "checkins_node_id_week_number_idx" ON "checkins"("node_id", "week_number");

-- CreateIndex
CREATE INDEX "checkins_week_number_idx" ON "checkins"("week_number");

-- CreateIndex
CREATE INDEX "checkins_date_idx" ON "checkins"("date");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_reviews_user_id_week_number_key" ON "weekly_reviews"("user_id", "week_number");

-- AddForeignKey
ALTER TABLE "brain_dump_items" ADD CONSTRAINT "brain_dump_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brain_dump_items" ADD CONSTRAINT "brain_dump_items_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracks" ADD CONSTRAINT "tracks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "node_steps" ADD CONSTRAINT "node_steps_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "node_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_reviews" ADD CONSTRAINT "weekly_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =============================================================================
-- SQL complementar (docs/DATA_MODEL.md)
-- =============================================================================

-- Unicidade parcial de check-ins (Prisma não suporta WHERE em @@unique)
CREATE UNIQUE INDEX "checkins_habit_node_date_uq"
  ON "checkins" ("node_id", "date")
  WHERE "step_id" IS NULL;

CREATE UNIQUE INDEX "checkins_mission_step_uq"
  ON "checkins" ("step_id")
  WHERE "step_id" IS NOT NULL;

-- Invariantes de domínio
ALTER TABLE "tracks"
  ADD CONSTRAINT "tracks_max_active_nodes_chk"
  CHECK ("max_active_nodes" IN (1, 2));

ALTER TABLE "nodes"
  ADD CONSTRAINT "nodes_duration_weeks_chk"
  CHECK ("duration_weeks" IS NULL OR "duration_weeks" IN (12, 24, 48)),
  ADD CONSTRAINT "nodes_weekly_frequency_chk"
  CHECK ("weekly_frequency" IS NULL OR "weekly_frequency" BETWEEN 1 AND 7),
  ADD CONSTRAINT "nodes_target_units_chk"
  CHECK ("target_units" >= 1),
  ADD CONSTRAINT "nodes_completed_units_chk"
  CHECK ("completed_units" >= 0 AND "completed_units" <= "target_units"),
  ADD CONSTRAINT "nodes_type_fields_chk"
  CHECK (
    ("type" = 'habit' AND "weekly_frequency" IS NOT NULL AND "duration_weeks" IS NOT NULL)
    OR
    ("type" = 'mission' AND "weekly_frequency" IS NULL)
  );
