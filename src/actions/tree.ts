'use server';

import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { assertTreeEditable, requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { sortNodesByLinearInvariant, swapLockedNodePosition } from '@/lib/tree-order';
import {
  buildActionPhrase,
  calculateTargetUnits,
  createTreeNodeSchema,
  deleteTreeNodeSchema,
  MAX_BRAIN_DUMP_ITEMS,
  MAX_GLOBAL_ACTIVE_NODES,
  reorderTrackNodeSchema,
  setTrackMaxActiveSchema,
  swapActiveNodeSchema,
  updateTreeNodeSchema,
  type ActionResult,
  type DurationMonths,
  type DurationWeeks,
  type HabitCadenceValue,
} from '@/lib/validators';

const TREE_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;

type TxClient = Prisma.TransactionClient;

/**
 * Regrava `position` em duas fases (negativas -> positivas) para nunca colidir
 * com a constraint `UNIQUE (track_id, position)` não-deferível no PostgreSQL.
 */
async function applyTrackPositions(tx: TxClient, orderedNodeIds: string[]): Promise<void> {
  for (let i = 0; i < orderedNodeIds.length; i += 1) {
    await tx.node.update({
      where: { id: orderedNodeIds[i] },
      data: { position: -(i + 1) },
    });
  }
  for (let i = 0; i < orderedNodeIds.length; i += 1) {
    await tx.node.update({
      where: { id: orderedNodeIds[i] },
      data: { position: i + 1 },
    });
  }
}

async function applyStepPositions(tx: TxClient, orderedStepIds: string[]): Promise<void> {
  for (let i = 0; i < orderedStepIds.length; i += 1) {
    await tx.nodeStep.update({
      where: { id: orderedStepIds[i] },
      data: { position: -(i + 1) },
    });
  }
  for (let i = 0; i < orderedStepIds.length; i += 1) {
    await tx.nodeStep.update({
      where: { id: orderedStepIds[i] },
      data: { position: i + 1 },
    });
  }
}

function revalidateTreeRoutes() {
  revalidatePath('/arvore');
  revalidatePath('/hoje');
  revalidatePath('/revisao');
}

export async function reorderTrackNodeAction(raw: unknown): Promise<ActionResult<{ trackId: string }>> {
  const user = await requireAuth();
  const lock = await assertTreeEditable(user.id);
  if (!lock.ok) return lock;

  const parsed = reorderTrackNodeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.node.findUnique({
      where: { id: parsed.data.nodeId },
      select: {
        id: true,
        trackId: true,
        status: true,
        track: { select: { userId: true } },
      },
    });

    if (!target || target.track.userId !== user.id) {
      return { ok: false as const, error: 'Nó não encontrado.', code: 'NOT_FOUND' as const };
    }

    if (target.status !== 'locked') {
      return {
        ok: false as const,
        error: 'Apenas nós bloqueados na fila podem ser reordenados.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    const siblings = await tx.node.findMany({
      where: { trackId: target.trackId },
      orderBy: { position: 'asc' },
      select: { id: true, status: true, position: true },
    });

    const reordered = swapLockedNodePosition(siblings, target.id, parsed.data.direction);
    if (!reordered) {
      return {
        ok: false as const,
        error: 'Não é possível mover este nó nessa direção.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    await applyTrackPositions(
      tx,
      reordered.map((n) => n.id),
    );

    return { ok: true as const, data: { trackId: target.trackId } };
  }, TREE_TX_OPTIONS);

  if (!result.ok) return result;
  revalidateTreeRoutes();
  return result;
}

export async function createTreeNodeAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireAuth();
  const lock = await assertTreeEditable(user.id);
  if (!lock.ok) return lock;

  const parsed = createTreeNodeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const { trackId, node: nodeInput } = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    const track = await tx.track.findFirst({
      where: { id: trackId, userId: user.id, isActive: true },
      select: { id: true, maxActiveNodes: true },
    });

    if (!track) {
      return { ok: false as const, error: 'Trilha ativa não encontrada.', code: 'NOT_FOUND' as const };
    }

    const nonMasteredCount = await tx.node.count({
      where: {
        status: { in: ['active', 'locked'] },
        track: { userId: user.id, isActive: true },
      },
    });

    if (nonMasteredCount >= MAX_BRAIN_DUMP_ITEMS) {
      return {
        ok: false as const,
        error: `Limite máximo de ${MAX_BRAIN_DUMP_ITEMS} metas em andamento/fila atingido.`,
        code: 'RULE_VIOLATION' as const,
      };
    }

    const trackNodes = await tx.node.findMany({
      where: { trackId: track.id },
      orderBy: { position: 'asc' },
      select: { id: true, status: true, position: true },
    });

    const trackActiveCount = trackNodes.filter((n) => n.status === 'active').length;
    const globalActiveCount = await tx.node.count({
      where: { status: 'active', track: { userId: user.id, isActive: true } },
    });

    const shouldActivate =
      trackActiveCount < track.maxActiveNodes && globalActiveCount < MAX_GLOBAL_ACTIVE_NODES;

    const isMonthlyHabit = nodeInput.type === 'habit' && nodeInput.cadence === 'monthly';
    const cadence: HabitCadenceValue =
      nodeInput.type === 'habit' ? nodeInput.cadence : 'weekly';
    const weeklyFrequency =
      nodeInput.type === 'habit' && !isMonthlyHabit ? (nodeInput.weeklyFrequency ?? 1) : null;
    const durationWeeks: DurationWeeks | null =
      nodeInput.type === 'habit' && isMonthlyHabit ? null : (nodeInput.durationWeeks ?? 12);
    const monthlyFrequency = isMonthlyHabit ? (nodeInput.monthlyFrequency ?? 1) : null;
    const durationMonths: DurationMonths | null = isMonthlyHabit
      ? (nodeInput.durationMonths ?? 12)
      : null;

    const targetUnits =
      nodeInput.type === 'habit'
        ? isMonthlyHabit
          ? calculateTargetUnits({
              type: 'habit',
              cadence: 'monthly',
              monthlyFrequency: monthlyFrequency ?? 1,
              durationMonths: durationMonths ?? 12,
            })
          : calculateTargetUnits({
              type: 'habit',
              cadence: 'weekly',
              weeklyFrequency: weeklyFrequency ?? 1,
              durationWeeks: durationWeeks ?? 12,
            })
        : calculateTargetUnits({
            type: 'mission',
            stepsCount: nodeInput.steps.length,
          });

    const actionPhrase = buildActionPhrase({
      title: nodeInput.title,
      type: nodeInput.type,
      cadence,
      weeklyFrequency,
      durationWeeks,
      monthlyFrequency,
      durationMonths,
      stepsCount: nodeInput.type === 'mission' ? nodeInput.steps.length : undefined,
    });

    const maxPosition = trackNodes.reduce((max, n) => Math.max(max, n.position), 0);

    const created = await tx.node.create({
      data: {
        trackId: track.id,
        position: maxPosition + 1,
        title: nodeInput.title,
        actionPhrase,
        type: nodeInput.type,
        cadence,
        weeklyFrequency,
        durationWeeks,
        monthlyFrequency,
        durationMonths,
        targetUnits,
        completedUnits: 0,
        status: shouldActivate ? 'active' : 'locked',
        activatedAt: shouldActivate ? now : null,
        masteredAt: null,
      },
      select: { id: true, status: true, position: true },
    });

    if (nodeInput.type === 'mission') {
      const stepsToCreate =
        nodeInput.steps.length > 0
          ? nodeInput.steps.map((label, idx) => ({
              nodeId: created.id,
              label,
              isDone: false,
              isImplicit: false,
              position: idx + 1,
            }))
          : [
              {
                nodeId: created.id,
                label: nodeInput.title,
                isDone: false,
                isImplicit: true,
                position: 1,
              },
            ];
      await tx.nodeStep.createMany({ data: stepsToCreate });
    }

    const ordered = sortNodesByLinearInvariant([...trackNodes, created]);
    await applyTrackPositions(
      tx,
      ordered.map((n) => n.id),
    );

    return { ok: true as const, data: { id: created.id } };
  }, TREE_TX_OPTIONS);

  if (!result.ok) return result;
  revalidateTreeRoutes();
  return result;
}

export async function updateTreeNodeAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireAuth();
  const lock = await assertTreeEditable(user.id);
  if (!lock.ok) return lock;

  const parsed = updateTreeNodeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const input = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.node.findUnique({
      where: { id: input.nodeId },
      select: {
        id: true,
        type: true,
        status: true,
        completedUnits: true,
        track: { select: { userId: true } },
        steps: {
          orderBy: { position: 'asc' },
          select: { id: true, isDone: true, isImplicit: true, position: true },
        },
      },
    });

    if (!existing || existing.track.userId !== user.id) {
      return { ok: false as const, error: 'Nó não encontrado.', code: 'NOT_FOUND' as const };
    }

    if (existing.status === 'mastered') {
      return {
        ok: false as const,
        error: 'Nós dominados são somente leitura e não podem ser editados.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    if (existing.type !== input.type) {
      return {
        ok: false as const,
        error: 'Não é permitido alterar o tipo (hábito/missão) de um nó existente.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    if (input.type === 'habit') {
      const isMonthlyHabit = input.cadence === 'monthly';
      const weeklyFrequency = isMonthlyHabit ? null : (input.weeklyFrequency ?? 1);
      const durationWeeks: DurationWeeks | null = isMonthlyHabit
        ? null
        : (input.durationWeeks ?? 12);
      const monthlyFrequency = isMonthlyHabit ? (input.monthlyFrequency ?? 1) : null;
      const durationMonths: DurationMonths | null = isMonthlyHabit
        ? (input.durationMonths ?? 12)
        : null;

      const nextTargetUnits = isMonthlyHabit
        ? calculateTargetUnits({
            type: 'habit',
            cadence: 'monthly',
            monthlyFrequency: monthlyFrequency ?? 1,
            durationMonths: durationMonths ?? 12,
          })
        : calculateTargetUnits({
            type: 'habit',
            cadence: 'weekly',
            weeklyFrequency: weeklyFrequency ?? 1,
            durationWeeks: durationWeeks ?? 12,
          });

      if (nextTargetUnits < existing.completedUnits) {
        return {
          ok: false as const,
          error: `A nova meta (${nextTargetUnits} XP) não pode ser menor que o XP já acumulado (${existing.completedUnits}).`,
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (existing.status === 'active' && nextTargetUnits === existing.completedUnits) {
        return {
          ok: false as const,
          error: `A meta de um hábito ativo deve ser maior que ${existing.completedUnits} XP.`,
          code: 'RULE_VIOLATION' as const,
        };
      }

      const actionPhrase = buildActionPhrase({
        title: input.title,
        type: 'habit',
        cadence: input.cadence,
        weeklyFrequency,
        durationWeeks,
        monthlyFrequency,
        durationMonths,
      });

      await tx.node.update({
        where: { id: existing.id },
        data: {
          title: input.title,
          actionPhrase,
          cadence: input.cadence,
          weeklyFrequency,
          durationWeeks,
          monthlyFrequency,
          durationMonths,
          targetUnits: nextTargetUnits,
        },
      });

      return { ok: true as const, data: { id: existing.id } };
    }

    // Missão: preserva todas as sub-etapas já concluídas.
    const doneSteps = existing.steps.filter((s) => s.isDone);
    const incomingIds = new Set(input.steps.map((s) => s.id).filter((id): id is string => Boolean(id)));

    for (const doneStep of doneSteps) {
      if (!incomingIds.has(doneStep.id)) {
        return {
          ok: false as const,
          error: 'Sub-etapas já concluídas não podem ser removidas.',
          code: 'RULE_VIOLATION' as const,
        };
      }
    }

    const existingIds = new Set(existing.steps.map((s) => s.id));
    for (const stepId of incomingIds) {
      if (!existingIds.has(stepId)) {
        return {
          ok: false as const,
          error: 'Referência de sub-etapa inválida.',
          code: 'VALIDATION' as const,
        };
      }
    }

    const nextTargetUnits = calculateTargetUnits({
      type: 'mission',
      stepsCount: input.steps.length,
    });

    if (nextTargetUnits < existing.completedUnits) {
      return {
        ok: false as const,
        error: `A missão precisa ter ao menos ${existing.completedUnits} etapa(s) para preservar o XP acumulado.`,
        code: 'RULE_VIOLATION' as const,
      };
    }

    if (existing.status === 'active' && nextTargetUnits === existing.completedUnits) {
      return {
        ok: false as const,
        error: 'Adicione ao menos uma sub-etapa pendente ou conclua a missão pela tela Hoje.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    // Remove apenas etapas pendentes excluídas.
    const toDeleteIds = existing.steps
      .filter((s) => !s.isDone && !incomingIds.has(s.id))
      .map((s) => s.id);

    if (toDeleteIds.length > 0) {
      await tx.nodeStep.deleteMany({ where: { id: { in: toDeleteIds } } });
    }

    const finalStepIds: string[] = [];

    if (input.steps.length === 0) {
      const implicit = await tx.nodeStep.create({
        data: {
          nodeId: existing.id,
          label: input.title,
          isDone: false,
          isImplicit: true,
          position: existing.steps.length + 1,
        },
        select: { id: true },
      });
      finalStepIds.push(implicit.id);
    } else {
      let nextTempPos = existing.steps.reduce((max, s) => Math.max(max, s.position), 0) + 1;

      for (const stepInput of input.steps) {
        if (stepInput.id) {
          await tx.nodeStep.update({
            where: { id: stepInput.id },
            data: { label: stepInput.label, isImplicit: false },
          });
          finalStepIds.push(stepInput.id);
        } else {
          const createdStep = await tx.nodeStep.create({
            data: {
              nodeId: existing.id,
              label: stepInput.label,
              isDone: false,
              isImplicit: false,
              position: nextTempPos,
            },
            select: { id: true },
          });
          nextTempPos += 1;
          finalStepIds.push(createdStep.id);
        }
      }
    }

    await applyStepPositions(tx, finalStepIds);

    const actionPhrase = buildActionPhrase({
      title: input.title,
      type: 'mission',
      durationWeeks: input.durationWeeks,
      stepsCount: input.steps.length,
    });

    await tx.node.update({
      where: { id: existing.id },
      data: {
        title: input.title,
        actionPhrase,
        durationWeeks: input.durationWeeks,
        targetUnits: nextTargetUnits,
      },
    });

    return { ok: true as const, data: { id: existing.id } };
  }, TREE_TX_OPTIONS);

  if (!result.ok) return result;
  revalidateTreeRoutes();
  return result;
}

export async function deleteTreeNodeAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireAuth();
  const lock = await assertTreeEditable(user.id);
  if (!lock.ok) return lock;

  const parsed = deleteTreeNodeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Identificador inválido.',
      code: 'VALIDATION',
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.node.findUnique({
      where: { id: parsed.data.nodeId },
      select: {
        id: true,
        trackId: true,
        status: true,
        completedUnits: true,
        track: { select: { userId: true } },
      },
    });

    if (!target || target.track.userId !== user.id) {
      return { ok: false as const, error: 'Nó não encontrado.', code: 'NOT_FOUND' as const };
    }

    if (target.status !== 'locked' || target.completedUnits > 0) {
      return {
        ok: false as const,
        error: 'Apenas nós bloqueados e sem XP acumulado podem ser removidos.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    await tx.node.delete({ where: { id: target.id } });

    const remaining = await tx.node.findMany({
      where: { trackId: target.trackId },
      orderBy: { position: 'asc' },
      select: { id: true, status: true, position: true },
    });

    const ordered = sortNodesByLinearInvariant(remaining);
    await applyTrackPositions(
      tx,
      ordered.map((n) => n.id),
    );

    return { ok: true as const, data: { id: target.id } };
  }, TREE_TX_OPTIONS);

  if (!result.ok) return result;
  revalidateTreeRoutes();
  return result;
}

export async function swapActiveNodeAction(raw: unknown): Promise<ActionResult<{ trackId: string }>> {
  const user = await requireAuth();
  const lock = await assertTreeEditable(user.id);
  if (!lock.ok) return lock;

  const parsed = swapActiveNodeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const [activeNode, lockedNode] = await Promise.all([
      tx.node.findUnique({
        where: { id: parsed.data.activeNodeId },
        select: {
          id: true,
          trackId: true,
          status: true,
          track: { select: { userId: true } },
        },
      }),
      tx.node.findUnique({
        where: { id: parsed.data.targetLockedNodeId },
        select: {
          id: true,
          trackId: true,
          status: true,
          activatedAt: true,
          track: { select: { userId: true } },
        },
      }),
    ]);

    if (
      !activeNode ||
      !lockedNode ||
      activeNode.track.userId !== user.id ||
      lockedNode.track.userId !== user.id
    ) {
      return { ok: false as const, error: 'Nó não encontrado.', code: 'NOT_FOUND' as const };
    }

    if (activeNode.trackId !== lockedNode.trackId) {
      return {
        ok: false as const,
        error: 'A substituição deve ocorrer entre nós da mesma trilha.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    if (activeNode.status !== 'active' || lockedNode.status !== 'locked') {
      return {
        ok: false as const,
        error: 'Escolha um nó ativo e um nó bloqueado para substituir.',
        code: 'RULE_VIOLATION' as const,
      };
    }

    // Preserva integralmente completedUnits, checkins e activatedAt do nó pausado.
    await tx.node.update({
      where: { id: activeNode.id },
      data: { status: 'locked' },
    });

    await tx.node.update({
      where: { id: lockedNode.id },
      data: { status: 'active', activatedAt: lockedNode.activatedAt ?? now },
    });

    const trackNodes = await tx.node.findMany({
      where: { trackId: activeNode.trackId },
      orderBy: { position: 'asc' },
      select: { id: true, status: true, position: true },
    });

    const ordered = sortNodesByLinearInvariant(trackNodes);
    await applyTrackPositions(
      tx,
      ordered.map((n) => n.id),
    );

    return { ok: true as const, data: { trackId: activeNode.trackId } };
  }, TREE_TX_OPTIONS);

  if (!result.ok) return result;
  revalidateTreeRoutes();
  return result;
}

export async function setTrackMaxActiveAction(
  raw: unknown,
): Promise<ActionResult<{ trackId: string; maxActiveNodes: 1 | 2 }>> {
  const user = await requireAuth();
  const lock = await assertTreeEditable(user.id);
  if (!lock.ok) return lock;

  const parsed = setTrackMaxActiveSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const { trackId, maxActiveNodes } = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    const track = await tx.track.findFirst({
      where: { id: trackId, userId: user.id, isActive: true },
      select: { id: true, maxActiveNodes: true },
    });

    if (!track) {
      return { ok: false as const, error: 'Trilha não encontrada.', code: 'NOT_FOUND' as const };
    }

    const trackNodes = await tx.node.findMany({
      where: { trackId: track.id },
      orderBy: { position: 'asc' },
      select: { id: true, status: true, position: true, activatedAt: true },
    });

    const activeNodes = trackNodes.filter((n) => n.status === 'active');
    const lockedNodes = trackNodes.filter((n) => n.status === 'locked');

    if (maxActiveNodes === 2) {
      const globalActiveCount = await tx.node.count({
        where: { status: 'active', track: { userId: user.id, isActive: true } },
      });

      if (activeNodes.length < 2 && lockedNodes.length > 0 && globalActiveCount >= MAX_GLOBAL_ACTIVE_NODES) {
        return {
          ok: false as const,
          error: `Regra 5/25: o teto global de ${MAX_GLOBAL_ACTIVE_NODES} nós ativos simultâneos foi atingido.`,
          code: 'RULE_VIOLATION' as const,
        };
      }

      await tx.track.update({
        where: { id: track.id },
        data: { maxActiveNodes: 2 },
      });

      if (activeNodes.length < 2 && lockedNodes.length > 0) {
        const nextToActivate = lockedNodes[0];
        await tx.node.update({
          where: { id: nextToActivate.id },
          data: { status: 'active', activatedAt: nextToActivate.activatedAt ?? now },
        });
      }
    } else {
      await tx.track.update({
        where: { id: track.id },
        data: { maxActiveNodes: 1 },
      });

      // Ao reduzir para 1, pausa o ativo de maior position preservando XP.
      if (activeNodes.length > 1) {
        const toDemote = activeNodes[activeNodes.length - 1];
        await tx.node.update({
          where: { id: toDemote.id },
          data: { status: 'locked' },
        });
      }
    }

    const refreshed = await tx.node.findMany({
      where: { trackId: track.id },
      orderBy: { position: 'asc' },
      select: { id: true, status: true, position: true },
    });
    const ordered = sortNodesByLinearInvariant(refreshed);
    await applyTrackPositions(
      tx,
      ordered.map((n) => n.id),
    );

    return { ok: true as const, data: { trackId: track.id, maxActiveNodes } };
  }, TREE_TX_OPTIONS);

  if (!result.ok) return result;
  revalidateTreeRoutes();
  return result;
}
