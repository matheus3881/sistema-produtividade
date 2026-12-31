import Link from 'next/link';
import { ArrowRight, Database, ListTodo } from 'lucide-react';
import { HojeDashboard } from '@/components/hoje/HojeDashboard';
import type { HojeNodeItem } from '@/components/hoje/types';
import { requireSession } from '@/lib/auth';
import {
  formatDateOnly,
  formatHumanDatePtBr,
  formatMonthShortPtBr,
  getIsoWeekBounds,
  getIsoWeekNumber,
  getLocalDateString,
  getMonthBounds,
  getMonthKey,
  getPreviousIsoWeekNumber,
  parseDateOnlyToUtc,
} from '@/lib/dates';
import { PILLAR_LIST } from '@/lib/pillars';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const PILLAR_ORDER = new Map(PILLAR_LIST.map((pillar, idx) => [pillar.key, idx]));

export default async function HojePage() {
  await requireSession();

  let dbUnavailable = false;
  let needsSetup = false;
  let todayLabel = '';
  let initialTodayXp = 0;
  let hasPendingWeeklyReview = false;
  let activeNodes: HojeNodeItem[] = [];

  try {
    const owner = await prisma.user.findFirst({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        timezone: true,
        setupCompletedAt: true,
      },
    });

    if (!owner || !owner.setupCompletedAt) {
      needsSetup = true;
    } else {
      const now = new Date();
      const todayYmd = getLocalDateString(now, owner.timezone);
      const todayDate = parseDateOnlyToUtc(todayYmd);
      const currentWeekNumber = getIsoWeekNumber(todayYmd);
      const prevWeekNumber = getPreviousIsoWeekNumber(todayYmd);
      const prevWeekBounds = getIsoWeekBounds(prevWeekNumber);
      const currentMonthKey = getMonthKey(todayYmd);
      const currentMonthBounds = getMonthBounds(currentMonthKey);
      const monthStartDate = parseDateOnlyToUtc(currentMonthBounds.startYmd);
      const monthEndDate = parseDateOnlyToUtc(currentMonthBounds.endYmd);
      const currentMonthLabel = formatMonthShortPtBr(currentMonthKey);
      const setupDateYmd = getLocalDateString(owner.setupCompletedAt, owner.timezone);

      todayLabel = formatHumanDatePtBr(todayYmd);

      const dbNodes = await prisma.node.findMany({
        where: {
          status: 'active',
          track: {
            userId: owner.id,
            isActive: true,
          },
        },
        orderBy: [{ position: 'asc' }],
        select: {
          id: true,
          title: true,
          actionPhrase: true,
          type: true,
          cadence: true,
          weeklyFrequency: true,
          monthlyFrequency: true,
          targetUnits: true,
          completedUnits: true,
          track: {
            select: {
              pillarKey: true,
            },
          },
          steps: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              label: true,
              isDone: true,
              isImplicit: true,
              checkins: {
                select: { date: true },
              },
            },
          },
          checkins: {
            where: {
              OR: [
                { date: todayDate },
                { weekNumber: currentWeekNumber },
                { date: { gte: monthStartDate, lte: monthEndDate } },
              ],
            },
            select: {
              date: true,
              stepId: true,
              weekNumber: true,
            },
          },
        },
      });

      initialTodayXp = await prisma.checkin.count({
        where: {
          date: todayDate,
          node: { track: { userId: owner.id } },
        },
      });

      if (setupDateYmd <= prevWeekBounds.endYmd) {
        const existingReview = await prisma.weeklyReview.findUnique({
          where: {
            userId_weekNumber: {
              userId: owner.id,
              weekNumber: prevWeekNumber,
            },
          },
          select: { id: true },
        });
        hasPendingWeeklyReview = existingReview === null;
      }

      activeNodes = dbNodes
        .map((node): HojeNodeItem => {
          const habitCheckins = node.checkins.filter((c) => c.stepId === null);
          const doneToday = habitCheckins.some((c) => formatDateOnly(c.date) === todayYmd);
          const weekCheckinsCount = habitCheckins.filter(
            (c) => c.weekNumber === currentWeekNumber,
          ).length;
          const monthCheckinsCount = habitCheckins.filter((c) => {
            const ymd = formatDateOnly(c.date);
            return ymd >= currentMonthBounds.startYmd && ymd <= currentMonthBounds.endYmd;
          }).length;

          return {
            id: node.id,
            pillarKey: node.track.pillarKey,
            title: node.title,
            actionPhrase: node.actionPhrase,
            type: node.type,
            cadence: node.cadence,
            weeklyFrequency: node.weeklyFrequency,
            monthlyFrequency: node.monthlyFrequency,
            targetUnits: node.targetUnits,
            completedUnits: node.completedUnits,
            doneToday,
            weekCheckinsCount,
            monthCheckinsCount,
            currentMonthLabel,
            steps: node.steps.map((step) => {
              const firstCheckin = step.checkins[0];
              const doneDateYmd = firstCheckin ? formatDateOnly(firstCheckin.date) : null;
              return {
                id: step.id,
                label: step.label,
                isDone: step.isDone,
                isImplicit: step.isImplicit,
                doneDateYmd,
                canUndoToday: step.isDone && doneDateYmd === todayYmd,
              };
            }),
          };
        })
        .sort((a, b) => {
          const orderA = PILLAR_ORDER.get(a.pillarKey) ?? 99;
          const orderB = PILLAR_ORDER.get(b.pillarKey) ?? 99;
          return orderA - orderB;
        });
    }
  } catch (error) {
    console.warn('HojePage: erro ao carregar dados.', error instanceof Error ? error.message : 'unknown');
    dbUnavailable = true;
  }

  if (dbUnavailable) {
    return (
      <section className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Hoje</h1>
        </header>
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-6">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="space-y-1 text-sm text-amber-100">
              <h2 className="font-semibold">Banco de dados indisponível</h2>
              <p className="text-xs text-amber-200/85">
                Verifique a conexão em <code className="font-mono text-white">.env</code> e recarregue a página.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (needsSetup) {
    return (
      <section className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Hoje</h1>
          <p className="text-sm text-zinc-400">
            Configure sua Árvore de Habilidades antes de iniciar os check-ins diários.
          </p>
        </header>
        <div className="surface-card space-y-4 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <ListTodo className="mt-0.5 h-5 w-5 shrink-0 text-zinc-300" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-zinc-100">Setup inicial pendente</h2>
              <p className="text-sm text-zinc-400">
                Conclua o Brain Dump 5/25 para ativar seus pilares e liberar o rastreamento diário.
              </p>
            </div>
          </div>
          <Link
            href="/setup"
            className="pressable inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-100 px-4 text-sm font-semibold text-zinc-950 hover:bg-white"
          >
            Ir para Setup
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <HojeDashboard
      todayLabel={todayLabel}
      initialTodayXp={initialTodayXp}
      hasPendingWeeklyReview={hasPendingWeeklyReview}
      nodes={activeNodes}
    />
  );
}
