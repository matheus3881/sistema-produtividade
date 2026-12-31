'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { requireAuth } from '@/lib/auth';
import {
  formatDateOnly,
  getIsoWeekNumber,
  getLocalDateString,
  getMonthBounds,
  getMonthKey,
  parseDateOnlyToUtc,
} from '@/lib/dates';
import { prisma } from '@/lib/prisma';
import {
  recordMonthlyHabitCheckinSchema,
  toggleHabitCheckinSchema,
  toggleMissionStepSchema,
  type ActionResult,
  type PillarKeyValue,
} from '@/lib/validators';
import { calculateProgressPercent, resolveCheckinOutcome } from '@/lib/xp';

const CHECKIN_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const;

export interface CheckinActionData {
  action: 'checked' | 'undone';
  nodeId: string;
  nodeTitle: string;
  pillarKey: PillarKeyValue;
  stepId?: string;
  completedUnits: number;
  targetUnits: number;
  progressPercent: number;
  mastered: boolean;
  unlockedNode: { id: string; title: string } | null;
  trackCompleted: boolean;
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function revalidateCoreRoutes() {
  revalidatePath('/hoje');
  revalidatePath('/arvore');
  revalidatePath('/revisao');
}

export async function toggleHabitCheckinAction(
  raw: unknown,
): Promise<ActionResult<CheckinActionData>> {
  const user = await requireAuth();
  const parsed = toggleHabitCheckinSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const todayYmd = getLocalDateString(now, user.timezone);
  const todayDate = parseDateOnlyToUtc(todayYmd);
  const weekNumber = getIsoWeekNumber(todayYmd);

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
          error: 'Este hábito é mensal. Use o registro "+1 concluído no mês".',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status === 'mastered') {
        return {
          ok: false as const,
          error: 'Habilidade já dominada. Nós concluídos não podem ser alterados.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status !== 'active') {
        return {
          ok: false as const,
          error: 'Apenas nós ativos aceitam check-in diário.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      const existingToday = await tx.checkin.findFirst({
        where: {
          nodeId: node.id,
          date: todayDate,
          stepId: null,
        },
        select: { id: true },
      });

      if (existingToday) {
        await tx.checkin.delete({ where: { id: existingToday.id } });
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
          date: todayDate,
          entryIndex: 0,
          weekNumber,
          source: 'daily',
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
    }, CHECKIN_TX_OPTIONS);

    if (!result.ok) return result;

    revalidateCoreRoutes();
    return result;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        error: 'O check-in de hoje já foi registrado.',
        code: 'RULE_VIOLATION',
      };
    }
    throw error;
  }
}

export async function toggleMissionStepAction(
  raw: unknown,
): Promise<ActionResult<CheckinActionData>> {
  const user = await requireAuth();
  const parsed = toggleMissionStepSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const todayYmd = getLocalDateString(now, user.timezone);
  const todayDate = parseDateOnlyToUtc(todayYmd);
  const weekNumber = getIsoWeekNumber(todayYmd);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const step = await tx.nodeStep.findUnique({
        where: { id: parsed.data.stepId },
        select: {
          id: true,
          nodeId: true,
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
          checkins: {
            select: {
              id: true,
              date: true,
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
          error: 'Missão já concluída. Nós dominados não podem ser alterados.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status !== 'active') {
        return {
          ok: false as const,
          error: 'Apenas missões ativas aceitam atualização diária.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (step.isDone) {
        const doneTodayCheckin = step.checkins.find(
          (checkin) => formatDateOnly(checkin.date) === todayYmd,
        );

        if (!doneTodayCheckin) {
          return {
            ok: false as const,
            error: 'Só é possível desfazer na tela Hoje uma etapa concluída hoje.',
            code: 'RULE_VIOLATION' as const,
          };
        }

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
          date: todayDate,
          weekNumber,
          source: 'daily',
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
    }, CHECKIN_TX_OPTIONS);

    if (!result.ok) return result;

    revalidateCoreRoutes();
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

export async function recordMonthlyHabitCheckinAction(
  raw: unknown,
): Promise<ActionResult<CheckinActionData>> {
  const user = await requireAuth();
  const parsed = recordMonthlyHabitCheckinSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      code: 'VALIDATION',
    };
  }

  const now = new Date();
  const todayYmd = getLocalDateString(now, user.timezone);
  const todayDate = parseDateOnlyToUtc(todayYmd);
  const weekNumber = getIsoWeekNumber(todayYmd);
  const currentMonthKey = getMonthKey(todayYmd);
  const monthBounds = getMonthBounds(currentMonthKey);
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
          error: 'Esta ação é exclusiva para hábitos de frequência mensal.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status === 'mastered') {
        return {
          ok: false as const,
          error: 'Habilidade já dominada. Nós concluídos não podem ser alterados.',
          code: 'RULE_VIOLATION' as const,
        };
      }

      if (node.status !== 'active') {
        return {
          ok: false as const,
          error: 'Apenas nós ativos aceitam check-in mensal.',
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
            error: 'Nenhum registro neste mês para desfazer.',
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

      const latestToday = await tx.checkin.findFirst({
        where: {
          nodeId: node.id,
          date: todayDate,
          stepId: null,
        },
        orderBy: { entryIndex: 'desc' },
        select: { entryIndex: true },
      });

      const nextEntryIndex = (latestToday?.entryIndex ?? -1) + 1;

      await tx.checkin.create({
        data: {
          nodeId: node.id,
          stepId: null,
          date: todayDate,
          entryIndex: nextEntryIndex,
          weekNumber,
          source: 'daily',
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
    }, CHECKIN_TX_OPTIONS);

    if (!result.ok) return result;

    revalidateCoreRoutes();
    return result;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        error: 'Conflito ao registrar o check-in mensal. Tente novamente.',
        code: 'RULE_VIOLATION',
      };
    }
    throw error;
  }
}
