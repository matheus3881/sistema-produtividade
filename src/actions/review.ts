'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import type { CheckinActionData } from '@/actions/checkins';
import { requireAuth } from '@/lib/auth';
import {
  getIsoWeekBounds,
  getIsoWeekNumber,
  getLocalDateString,
  getMonthBounds,
  getMonthKey,
  parseDateOnlyToUtc,
} from '@/lib/dates';
import { prisma } from '@/lib/prisma';
import {
  completeWeeklyReviewSchema,
  recordRetroMonthlyHabitCheckinSchema,
  toggleRetroHabitCheckinSchema,
  toggleRetroMissionStepSchema,
  type ActionResult,
} from '@/lib/validators';
import { calculateProgressPercent, resolveCheckinOutcome } from '@/lib/xp';

const REVIEW_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const;

const EDIT_UNLOCK_MINUTES = 30;

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function revalidateAllAppRoutes() {
  revalidatePath('/');
  revalidatePath('/hoje');
  revalidatePath('/arvore');
  revalidatePath('/revisao');
}

export async function toggleRetroHabitCheckinAction(
  raw: unknown,
): Promise<ActionResult<CheckinActionData>> {
  const user = await requireAuth();
  const parsed = toggleRetroHabitCheckinSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const todayYmd = getLocalDateString(now, user.timezone);
  const { nodeId, dateYmd } = parsed.data;

  if (dateYmd > todayYmd) {
    return {
      ok: false,
      error: 'Não é permitido registrar check-ins em dias futuros.',
      code: 'VALIDATION',
    };
  }

  const targetDate = parseDateOnlyToUtc(dateYmd);
  const weekNumber = getIsoWeekNumber(dateYmd);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const node = await tx.node.findUnique({
        where: { id: nodeId },
        select: {
          id: true,
          trackId: true,
          title: true,
          type: true,
          cadence: true,
          status: true,
          targetUnits: true,
          completedUnits: true,
          track: {
            select: {
              userId: true,
              pillarKey: true,
              maxActiveNodes: true,
            },
          },
        },
      });

      if (!node || node.track.userId !== user.id) {
        return { ok: false as const, error: 'Hábito não encontrado.', code: 'NOT_FOUND' as const };
      }

      if (node.type !== 'habit') {
        return {
          ok: false as const,
          error: 'Ação inválida: este nó é uma missão.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.cadence === 'monthly') {
        return {
          ok: false as const,
          error: 'Este hábito é mensal. Use os controles "+1 / -1 no mês".',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status === 'mastered') {
        return {
          ok: false as const,
          error: 'Habilidade já dominada. Nós concluídos são imutáveis.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status !== 'active') {
        return {
          ok: false as const,
          error: 'Apenas hábitos ativos aceitam lançamento retroativo.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      const existing = await tx.checkin.findFirst({
        where: {
          nodeId: node.id,
          date: targetDate,
          stepId: null,
        },
        select: { id: true },
      });

      if (existing) {
        await tx.checkin.delete({ where: { id: existing.id } });
        const nextCompletedUnits = Math.max(0, node.completedUnits - 1);

        await tx.node.update({
          where: { id: node.id },
          data: { completedUnits: nextCompletedUnits },
        });

        return {
          ok: true as const,
          data: {
            action: 'undone' as const,
            nodeId: node.id,
            nodeTitle: node.title,
            pillarKey: node.track.pillarKey,
            completedUnits: nextCompletedUnits,
            targetUnits: node.targetUnits,
            progressPercent: calculateProgressPercent(nextCompletedUnits, node.targetUnits),
            mastered: false,
            unlockedNode: null,
            trackCompleted: false,
          },
        };
      }

      await tx.checkin.create({
        data: {
          nodeId: node.id,
          stepId: null,
          date: targetDate,
          entryIndex: 0,
          weekNumber,
          source: 'weekly_review',
        },
      });

      const willReachTarget = node.completedUnits + 1 >= node.targetUnits;

      let trackOtherActiveCount = 0;
      let globalOtherActiveCount = 0;
      let nextLockedNode: { id: string; title: string } | null = null;

      if (willReachTarget) {
        trackOtherActiveCount = await tx.node.count({
          where: { trackId: node.trackId, status: 'active', id: { not: node.id } },
        });
        globalOtherActiveCount = await tx.node.count({
          where: {
            status: 'active',
            id: { not: node.id },
            track: { userId: user.id, isActive: true },
          },
        });
        nextLockedNode = await tx.node.findFirst({
          where: { trackId: node.trackId, status: 'locked' },
          orderBy: { position: 'asc' },
          select: { id: true, title: true },
        });
      }

      const outcome = resolveCheckinOutcome({
        currentCompletedUnits: node.completedUnits,
        targetUnits: node.targetUnits,
        delta: 1,
        trackMaxActiveNodes: node.track.maxActiveNodes,
        trackOtherActiveCount,
        globalOtherActiveCount,
        nextLockedNode,
      });

      await tx.node.update({
        where: { id: node.id },
        data: {
          completedUnits: outcome.nextCompletedUnits,
          status: outcome.nextStatus,
          masteredAt: outcome.didMaster ? now : null,
        },
      });

      if (outcome.unlockedNode) {
        await tx.node.update({
          where: { id: outcome.unlockedNode.id },
          data: { status: 'active', activatedAt: now },
        });
      }

      return {
        ok: true as const,
        data: {
          action: 'checked' as const,
          nodeId: node.id,
          nodeTitle: node.title,
          pillarKey: node.track.pillarKey,
          completedUnits: outcome.nextCompletedUnits,
          targetUnits: node.targetUnits,
          progressPercent: calculateProgressPercent(outcome.nextCompletedUnits, node.targetUnits),
          mastered: outcome.didMaster,
          unlockedNode: outcome.unlockedNode,
          trackCompleted: outcome.trackCompleted,
        },
      };
    }, REVIEW_TX_OPTIONS);

    if (!result.ok) return result;

    revalidateAllAppRoutes();
    return result;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        error: 'Este dia já possui check-in registrado.',
        code: 'RULE_VIOLATION',
      };
    }
    throw error;
  }
}

export async function recordRetroMonthlyHabitCheckinAction(
  raw: unknown,
): Promise<ActionResult<CheckinActionData>> {
  const user = await requireAuth();
  const parsed = recordRetroMonthlyHabitCheckinSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const todayYmd = getLocalDateString(now, user.timezone);
  const weekBounds = getIsoWeekBounds(parsed.data.weekNumber);
  const effectiveYmd = weekBounds.endYmd <= todayYmd ? weekBounds.endYmd : todayYmd;
  const effectiveDate = parseDateOnlyToUtc(effectiveYmd);
  const effectiveWeekNumber = getIsoWeekNumber(effectiveYmd);
  const monthKey = getMonthKey(effectiveYmd);
  const monthBounds = getMonthBounds(monthKey);
  const monthStartDate = parseDateOnlyToUtc(monthBounds.startYmd);
  const monthEndDate = parseDateOnlyToUtc(monthBounds.endYmd);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const node = await tx.node.findUnique({
        where: { id: parsed.data.nodeId },
        select: {
          id: true,
          trackId: true,
          title: true,
          type: true,
          cadence: true,
          status: true,
          targetUnits: true,
          completedUnits: true,
          track: {
            select: {
              userId: true,
              pillarKey: true,
              maxActiveNodes: true,
            },
          },
        },
      });

      if (!node || node.track.userId !== user.id) {
        return { ok: false as const, error: 'Hábito não encontrado.', code: 'NOT_FOUND' as const };
      }

      if (node.type !== 'habit' || node.cadence !== 'monthly') {
        return {
          ok: false as const,
          error: 'Esta ação é exclusiva para hábitos mensais.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status === 'mastered') {
        return {
          ok: false as const,
          error: 'Habilidade já dominada. Nós concluídos são imutáveis.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status !== 'active') {
        return {
          ok: false as const,
          error: 'Apenas hábitos ativos aceitam lançamento retroativo.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (parsed.data.action === 'undo') {
        const latestInMonth = await tx.checkin.findFirst({
          where: {
            nodeId: node.id,
            stepId: null,
            date: {
              gte: monthStartDate,
              lte: monthEndDate,
            },
          },
          orderBy: [{ date: 'desc' }, { entryIndex: 'desc' }, { createdAt: 'desc' }],
          select: { id: true },
        });

        if (!latestInMonth) {
          return {
            ok: false as const,
            error: 'Nenhum lançamento neste mês para remover.',
            code: 'RULE_VIOLATION' as const,
          };
        }

        await tx.checkin.delete({ where: { id: latestInMonth.id } });
        const nextCompletedUnits = Math.max(0, node.completedUnits - 1);

        await tx.node.update({
          where: { id: node.id },
          data: { completedUnits: nextCompletedUnits },
        });

        return {
          ok: true as const,
          data: {
            action: 'undone' as const,
            nodeId: node.id,
            nodeTitle: node.title,
            pillarKey: node.track.pillarKey,
            completedUnits: nextCompletedUnits,
            targetUnits: node.targetUnits,
            progressPercent: calculateProgressPercent(nextCompletedUnits, node.targetUnits),
            mastered: false,
            unlockedNode: null,
            trackCompleted: false,
          },
        };
      }

      const latestOnDate = await tx.checkin.findFirst({
        where: {
          nodeId: node.id,
          date: effectiveDate,
          stepId: null,
        },
        orderBy: { entryIndex: 'desc' },
        select: { entryIndex: true },
      });

      const nextEntryIndex = (latestOnDate?.entryIndex ?? -1) + 1;

      await tx.checkin.create({
        data: {
          nodeId: node.id,
          stepId: null,
          date: effectiveDate,
          entryIndex: nextEntryIndex,
          weekNumber: effectiveWeekNumber,
          source: 'weekly_review',
        },
      });

      const willReachTarget = node.completedUnits + 1 >= node.targetUnits;

      let trackOtherActiveCount = 0;
      let globalOtherActiveCount = 0;
      let nextLockedNode: { id: string; title: string } | null = null;

      if (willReachTarget) {
        trackOtherActiveCount = await tx.node.count({
          where: { trackId: node.trackId, status: 'active', id: { not: node.id } },
        });
        globalOtherActiveCount = await tx.node.count({
          where: {
            status: 'active',
            id: { not: node.id },
            track: { userId: user.id, isActive: true },
          },
        });
        nextLockedNode = await tx.node.findFirst({
          where: { trackId: node.trackId, status: 'locked' },
          orderBy: { position: 'asc' },
          select: { id: true, title: true },
        });
      }

      const outcome = resolveCheckinOutcome({
        currentCompletedUnits: node.completedUnits,
        targetUnits: node.targetUnits,
        delta: 1,
        trackMaxActiveNodes: node.track.maxActiveNodes,
        trackOtherActiveCount,
        globalOtherActiveCount,
        nextLockedNode,
      });

      await tx.node.update({
        where: { id: node.id },
        data: {
          completedUnits: outcome.nextCompletedUnits,
          status: outcome.nextStatus,
          masteredAt: outcome.didMaster ? now : null,
        },
      });

      if (outcome.unlockedNode) {
        await tx.node.update({
          where: { id: outcome.unlockedNode.id },
          data: { status: 'active', activatedAt: now },
        });
      }

      return {
        ok: true as const,
        data: {
          action: 'checked' as const,
          nodeId: node.id,
          nodeTitle: node.title,
          pillarKey: node.track.pillarKey,
          completedUnits: outcome.nextCompletedUnits,
          targetUnits: node.targetUnits,
          progressPercent: calculateProgressPercent(outcome.nextCompletedUnits, node.targetUnits),
          mastered: outcome.didMaster,
          unlockedNode: outcome.unlockedNode,
          trackCompleted: outcome.trackCompleted,
        },
      };
    }, REVIEW_TX_OPTIONS);

    if (!result.ok) return result;

    revalidateAllAppRoutes();
    return result;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        error: 'Conflito ao registrar o lançamento mensal. Tente novamente.',
        code: 'RULE_VIOLATION',
      };
    }
    throw error;
  }
}

export async function toggleRetroMissionStepAction(
  raw: unknown,
): Promise<ActionResult<CheckinActionData>> {
  const user = await requireAuth();
  const parsed = toggleRetroMissionStepSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const todayYmd = getLocalDateString(now, user.timezone);
  const weekBounds = getIsoWeekBounds(parsed.data.weekNumber);
  const effectiveYmd = weekBounds.endYmd <= todayYmd ? weekBounds.endYmd : todayYmd;
  const effectiveDate = parseDateOnlyToUtc(effectiveYmd);
  const effectiveWeekNumber = getIsoWeekNumber(effectiveYmd);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const step = await tx.nodeStep.findUnique({
        where: { id: parsed.data.stepId },
        select: {
          id: true,
          isDone: true,
          node: {
            select: {
              id: true,
              trackId: true,
              title: true,
              type: true,
              status: true,
              targetUnits: true,
              completedUnits: true,
              track: {
                select: {
                  userId: true,
                  pillarKey: true,
                  maxActiveNodes: true,
                },
              },
            },
          },
        },
      });

      if (!step || step.node.track.userId !== user.id) {
        return { ok: false as const, error: 'Sub-etapa não encontrada.', code: 'NOT_FOUND' as const };
      }

      const { node } = step;

      if (node.type !== 'mission') {
        return {
          ok: false as const,
          error: 'Ação inválida: este nó é um hábito.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status === 'mastered') {
        return {
          ok: false as const,
          error: 'Missão já concluída. Nós dominados são imutáveis.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status !== 'active') {
        return {
          ok: false as const,
          error: 'Apenas missões ativas aceitam atualização retroativa.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (step.isDone) {
        await tx.checkin.deleteMany({ where: { stepId: step.id } });
        await tx.nodeStep.update({
          where: { id: step.id },
          data: { isDone: false, doneAt: null },
        });
        const nextCompletedUnits = Math.max(0, node.completedUnits - 1);
        await tx.node.update({
          where: { id: node.id },
          data: { completedUnits: nextCompletedUnits },
        });

        return {
          ok: true as const,
          data: {
            action: 'undone' as const,
            nodeId: node.id,
            nodeTitle: node.title,
            pillarKey: node.track.pillarKey,
            stepId: step.id,
            completedUnits: nextCompletedUnits,
            targetUnits: node.targetUnits,
            progressPercent: calculateProgressPercent(nextCompletedUnits, node.targetUnits),
            mastered: false,
            unlockedNode: null,
            trackCompleted: false,
          },
        };
      }

      await tx.checkin.create({
        data: {
          nodeId: node.id,
          stepId: step.id,
          date: effectiveDate,
          weekNumber: effectiveWeekNumber,
          source: 'weekly_review',
        },
      });

      await tx.nodeStep.update({
        where: { id: step.id },
        data: { isDone: true, doneAt: now },
      });

      const willReachTarget = node.completedUnits + 1 >= node.targetUnits;

      let trackOtherActiveCount = 0;
      let globalOtherActiveCount = 0;
      let nextLockedNode: { id: string; title: string } | null = null;

      if (willReachTarget) {
        trackOtherActiveCount = await tx.node.count({
          where: { trackId: node.trackId, status: 'active', id: { not: node.id } },
        });
        globalOtherActiveCount = await tx.node.count({
          where: {
            status: 'active',
            id: { not: node.id },
            track: { userId: user.id, isActive: true },
          },
        });
        nextLockedNode = await tx.node.findFirst({
          where: { trackId: node.trackId, status: 'locked' },
          orderBy: { position: 'asc' },
          select: { id: true, title: true },
        });
      }

      const outcome = resolveCheckinOutcome({
        currentCompletedUnits: node.completedUnits,
        targetUnits: node.targetUnits,
        delta: 1,
        trackMaxActiveNodes: node.track.maxActiveNodes,
        trackOtherActiveCount,
        globalOtherActiveCount,
        nextLockedNode,
      });

      await tx.node.update({
        where: { id: node.id },
        data: {
          completedUnits: outcome.nextCompletedUnits,
          status: outcome.nextStatus,
          masteredAt: outcome.didMaster ? now : null,
        },
      });

      if (outcome.unlockedNode) {
        await tx.node.update({
          where: { id: outcome.unlockedNode.id },
          data: { status: 'active', activatedAt: now },
        });
      }

      return {
        ok: true as const,
        data: {
          action: 'checked' as const,
          nodeId: node.id,
          nodeTitle: node.title,
          pillarKey: node.track.pillarKey,
          stepId: step.id,
          completedUnits: outcome.nextCompletedUnits,
          targetUnits: node.targetUnits,
          progressPercent: calculateProgressPercent(outcome.nextCompletedUnits, node.targetUnits),
          mastered: outcome.didMaster,
          unlockedNode: outcome.unlockedNode,
          trackCompleted: outcome.trackCompleted,
        },
      };
    }, REVIEW_TX_OPTIONS);

    if (!result.ok) return result;

    revalidateAllAppRoutes();
    return result;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        error: 'Esta sub-etapa já foi concluída.',
        code: 'RULE_VIOLATION',
      };
    }
    throw error;
  }
}

export async function unlockTreeEditAction(): Promise<ActionResult<{ unlockedUntilIso: string }>> {
  const user = await requireAuth();
  const unlockedUntil = new Date(Date.now() + EDIT_UNLOCK_MINUTES * 60_000);

  await prisma.user.update({
    where: { id: user.id },
    data: { editUnlockedUntil: unlockedUntil },
  });

  revalidateAllAppRoutes();
  return { ok: true, data: { unlockedUntilIso: unlockedUntil.toISOString() } };
}

export async function lockTreeEditAction(): Promise<ActionResult<{ locked: true }>> {
  const user = await requireAuth();

  await prisma.user.update({
    where: { id: user.id },
    data: { editUnlockedUntil: null },
  });

  revalidateAllAppRoutes();
  return { ok: true, data: { locked: true } };
}

export async function completeWeeklyReviewAction(
  raw: unknown,
): Promise<ActionResult<{ weekNumber: number; completedAtIso: string }>> {
  const user = await requireAuth();
  const parsed = completeWeeklyReviewSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const cleanNotes = parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null;

  await prisma.$transaction(async (tx) => {
    await tx.weeklyReview.upsert({
      where: {
        userId_weekNumber: {
          userId: user.id,
          weekNumber: parsed.data.weekNumber,
        },
      },
      update: {
        notes: cleanNotes,
        completedAt: now,
      },
      create: {
        userId: user.id,
        weekNumber: parsed.data.weekNumber,
        notes: cleanNotes,
        completedAt: now,
      },
    });

    // Retrava a árvore automaticamente ao concluir a revisão semanal.
    await tx.user.update({
      where: { id: user.id },
      data: { editUnlockedUntil: null },
    });
  }, REVIEW_TX_OPTIONS);

  revalidateAllAppRoutes();
  return {
    ok: true,
    data: {
      weekNumber: parsed.data.weekNumber,
      completedAtIso: now.toISOString(),
    },
  };
}
