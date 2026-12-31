'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { requireAuth, type OwnerShellState } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { buildSetupBatchData } from '@/lib/setup-batch';
import {
  completeSetupSchema,
  createBrainDumpItemSchema,
  deleteBrainDumpItemSchema,
  MAX_BRAIN_DUMP_ITEMS,
  PILLAR_KEYS,
  saveActivePillarsSchema,
  updateBrainDumpItemSchema,
  type ActionResult,
  type PillarKeyValue,
} from '@/lib/validators';

const INTERACTIVE_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const;

const SETUP_COMPLETE_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;

export interface BrainDumpItemDTO {
  id: string;
  content: string;
  position: number;
  status: 'draft' | 'scheduled' | 'archived';
  suggestedPillar: PillarKeyValue | null;
}

function assertSetupAllowed(
  user: OwnerShellState,
): { ok: true } | { ok: false; error: string; code: 'TREE_LOCKED' } {
  if (user.setupCompletedAt !== null) {
    return {
      ok: false,
      error: 'O setup inicial já foi concluído. Use a Revisão Semanal para editar a árvore.',
      code: 'TREE_LOCKED',
    };
  }
  return { ok: true };
}

export async function createBrainDumpItemAction(
  raw: unknown,
): Promise<ActionResult<BrainDumpItemDTO>> {
  const user = await requireAuth();
  const allowed = assertSetupAllowed(user);
  if (!allowed.ok) return allowed;

  const parsed = createBrainDumpItemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    const activeCount = await tx.brainDumpItem.count({
      where: { userId: user.id, status: { not: 'archived' } },
    });

    if (activeCount >= MAX_BRAIN_DUMP_ITEMS) {
      return {
        ok: false as const,
        error: `Limite máximo de ${MAX_BRAIN_DUMP_ITEMS} itens no brain dump atingido.`,
        code: 'RULE_VIOLATION' as const,
      };
    }

    const last = await tx.brainDumpItem.findFirst({
      where: { userId: user.id },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    const created = await tx.brainDumpItem.create({
      data: {
        userId: user.id,
        content: parsed.data.content,
        position: (last?.position ?? 0) + 1,
        status: 'draft',
      },
      select: {
        id: true,
        content: true,
        position: true,
        status: true,
        suggestedPillar: true,
      },
    });

    return { ok: true as const, data: created };
  }, INTERACTIVE_TX_OPTIONS);

  if (!result.ok) return result;

  revalidatePath('/setup');
  return result;
}

export async function updateBrainDumpItemAction(
  raw: unknown,
): Promise<ActionResult<BrainDumpItemDTO>> {
  const user = await requireAuth();
  const allowed = assertSetupAllowed(user);
  if (!allowed.ok) return allowed;

  const parsed = updateBrainDumpItemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const existing = await prisma.brainDumpItem.findFirst({
    where: { id: parsed.data.id, userId: user.id, status: 'draft' },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, error: 'Item não encontrado.', code: 'NOT_FOUND' };
  }

  const updated = await prisma.brainDumpItem.update({
    where: { id: existing.id },
    data: { content: parsed.data.content },
    select: {
      id: true,
      content: true,
      position: true,
      status: true,
      suggestedPillar: true,
    },
  });

  revalidatePath('/setup');
  return { ok: true, data: updated };
}

export async function deleteBrainDumpItemAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireAuth();
  const allowed = assertSetupAllowed(user);
  if (!allowed.ok) return allowed;

  const parsed = deleteBrainDumpItemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Identificador inválido.',
      code: 'VALIDATION',
    };
  }

  const existing = await prisma.brainDumpItem.findFirst({
    where: { id: parsed.data.id, userId: user.id, status: 'draft' },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, error: 'Item não encontrado.', code: 'NOT_FOUND' };
  }

  await prisma.brainDumpItem.delete({ where: { id: existing.id } });
  revalidatePath('/setup');
  return { ok: true, data: { id: existing.id } };
}

export async function saveActivePillarsAction(
  raw: unknown,
): Promise<ActionResult<{ activePillars: PillarKeyValue[] }>> {
  const user = await requireAuth();
  const allowed = assertSetupAllowed(user);
  if (!allowed.ok) return allowed;

  const parsed = saveActivePillarsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Seleção de pilares inválida.',
      code: 'VALIDATION',
    };
  }

  const selectedSet = new Set(parsed.data.pillarKeys);

  const result = await prisma.$transaction(async (tx) => {
    const tracks = await tx.track.findMany({
      where: { userId: user.id },
      select: { id: true, pillarKey: true },
    });

    if (tracks.length !== PILLAR_KEYS.length) {
      return {
        ok: false as const,
        error: 'Pilares fixos não encontrados. Execute `npx prisma db seed` antes de continuar.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    const activeTrackIds = tracks.filter((t) => selectedSet.has(t.pillarKey)).map((t) => t.id);
    const inactiveTrackIds = tracks.filter((t) => !selectedSet.has(t.pillarKey)).map((t) => t.id);

    if (activeTrackIds.length > 0) {
      await tx.track.updateMany({
        where: { id: { in: activeTrackIds } },
        data: { isActive: true },
      });
    }

    if (inactiveTrackIds.length > 0) {
      await tx.track.updateMany({
        where: { id: { in: inactiveTrackIds } },
        data: { isActive: false, maxActiveNodes: 1 },
      });
    }

    return { ok: true as const, data: { activePillars: parsed.data.pillarKeys } };
  }, INTERACTIVE_TX_OPTIONS);

  if (!result.ok) return result;

  revalidatePath('/setup');
  return result;
}

export async function completeSetupAction(raw: unknown): Promise<
  ActionResult<{
    activeTracksCount: number;
    activeNodesCount: number;
    lockedNodesCount: number;
  }>
> {
  const user = await requireAuth();
  const allowed = assertSetupAllowed(user);
  if (!allowed.ok) return allowed;

  const parsed = completeSetupSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Configuração das trilhas inválida.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const activeTrackInputs = parsed.data.tracks;
  const referencedItemIds = activeTrackInputs.flatMap((t) =>
    t.nodes
      .map((n) => n.brainDumpItemId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0),
  );

  const result = await prisma.$transaction(async (tx) => {
    const dbTracks = await tx.track.findMany({
      where: { userId: user.id },
      select: { id: true, pillarKey: true },
    });

    if (dbTracks.length !== PILLAR_KEYS.length) {
      return {
        ok: false as const,
        error: 'Pilares fixos não encontrados. Execute `npx prisma db seed`.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    if (referencedItemIds.length > 0) {
      const ownedCount = await tx.brainDumpItem.count({
        where: {
          id: { in: referencedItemIds },
          userId: user.id,
          status: 'draft',
        },
      });
      if (ownedCount !== referencedItemIds.length) {
        return {
          ok: false as const,
          error: 'Um ou mais itens do brain dump são inválidos ou não estão disponíveis.',
          code: 'VALIDATION' as const,
        };
      }
    }

    const existingCheckinsCount = await tx.checkin.count({
      where: { node: { track: { userId: user.id } } },
    });

    if (existingCheckinsCount > 0) {
      return {
        ok: false as const,
        error: 'Já existem check-ins registrados. Não é possível refazer o setup inicial.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    const batch = buildSetupBatchData(activeTrackInputs, dbTracks, now);

    // Limpa rascunhos residuais de nós sem check-ins antes de ativar o ciclo.
    await tx.node.deleteMany({
      where: { track: { userId: user.id } },
    });

    if (batch.inactiveTrackIds.length > 0) {
      await tx.track.updateMany({
        where: { id: { in: batch.inactiveTrackIds } },
        data: { isActive: false, maxActiveNodes: 1 },
      });
    }

    if (batch.activeTrackIdsMax1.length > 0) {
      await tx.track.updateMany({
        where: { id: { in: batch.activeTrackIdsMax1 } },
        data: { isActive: true, maxActiveNodes: 1 },
      });
    }

    if (batch.activeTrackIdsMax2.length > 0) {
      await tx.track.updateMany({
        where: { id: { in: batch.activeTrackIdsMax2 } },
        data: { isActive: true, maxActiveNodes: 2 },
      });
    }

    if (batch.nodesToCreate.length > 0) {
      await tx.node.createMany({ data: batch.nodesToCreate });
    }

    if (batch.stepsToCreate.length > 0) {
      await tx.nodeStep.createMany({ data: batch.stepsToCreate });
    }

    // Atualiza todos os vínculos de brain_dump_items em 1 único round-trip parametrizado
    // (evita estourar timeout de transação em bancos PostgreSQL remotos).
    if (batch.brainDumpLinks.length > 0) {
      const valueRows = batch.brainDumpLinks.map(
        (link) =>
          Prisma.sql`(${link.brainDumpItemId}::uuid, ${link.nodeId}::uuid, ${link.pillarKey}::"PillarKey")`,
      );

      await tx.$executeRaw(Prisma.sql`
        UPDATE "brain_dump_items" AS b
        SET
          "status" = 'scheduled'::"BrainDumpStatus",
          "node_id" = v."node_id",
          "suggested_pillar" = v."pillar_key",
          "updated_at" = ${now}
        FROM (VALUES ${Prisma.join(valueRows)}) AS v("id", "node_id", "pillar_key")
        WHERE b."id" = v."id" AND b."user_id" = ${user.id}::uuid
      `);
    }

    await tx.brainDumpItem.updateMany({
      where: {
        userId: user.id,
        status: 'draft',
      },
      data: {
        status: 'archived',
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { setupCompletedAt: now },
    });

    return {
      ok: true as const,
      data: batch.summary,
    };
  }, SETUP_COMPLETE_TX_OPTIONS);

  if (!result.ok) return result;

  revalidatePath('/');
  revalidatePath('/setup');
  revalidatePath('/hoje');
  revalidatePath('/arvore');
  revalidatePath('/revisao');

  return result;
}
