import Link from 'next/link';
import { ArrowRight, Database, ListTodo } from 'lucide-react';
import { WeeklyReviewClient } from '@/components/revisao/WeeklyReviewClient';
import type {
  ReviewHabitItem,
  ReviewMissionItem,
  ReviewPillarRadarDatum,
  ReviewSavedInfo,
  ReviewWeekOption,
  WeekDaySlot,
} from '@/components/revisao/types';
import { requireSession } from '@/lib/auth';
import {
  formatDateOnly,
  formatMonthShortPtBr,
  formatShortDatePtBr,
  getIsoWeekBounds,
  getIsoWeekNumber,
  getLocalDateString,
  getMonthBounds,
  getMonthKey,
  getPreviousIsoWeekNumber,
  getWeekDays,
  parseDateOnlyToUtc,
} from '@/lib/dates';
import { PILLAR_BY_KEY, PILLAR_LIST } from '@/lib/pillars';
import { prisma } from '@/lib/prisma';
import { calculatePillarRadarScore } from '@/lib/xp';

export const dynamic = 'force-dynamic';

const PILLAR_ORDER = new Map(PILLAR_LIST.map((pillar, idx) => [pillar.key, idx]));

interface RevisaoPageProps {
  searchParams: Promise<{ week?: string }>;
}

function buildWeekOption(weekNumber: number, label: string, isCurrent: boolean): ReviewWeekOption {
  const bounds = getIsoWeekBounds(weekNumber);
  return {
    weekNumber,
    label,
    rangeLabel: `${formatShortDatePtBr(bounds.startYmd)}–${formatShortDatePtBr(bounds.endYmd)}`,
    isCurrent,
  };
}

export default async function RevisaoPage({ searchParams }: RevisaoPageProps) {
  await requireSession();
  const params = await searchParams;

  let dbUnavailable = false;
  let needsSetup = false;
  let selectedWeek: ReviewWeekOption | null = null;
  let weekOptions: ReviewWeekOption[] = [];
  let weekDays: WeekDaySlot[] = [];
  let habits: ReviewHabitItem[] = [];
  let missions: ReviewMissionItem[] = [];
  let radarData: ReviewPillarRadarDatum[] = [];
  let savedReview: ReviewSavedInfo | null = null;
  let unlockedUntilIso: string | null = null;

  try {
    const owner = await prisma.user.findFirst({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        timezone: true,
        setupCompletedAt: true,
        editUnlockedUntil: true,
      },
    });

    if (!owner || !owner.setupCompletedAt) {
      needsSetup = true;
    } else {
      const now = new Date();
      const todayYmd = getLocalDateString(now, owner.timezone);
      const currentWeekNumber = getIsoWeekNumber(todayYmd);
      const prevWeekNumber = getPreviousIsoWeekNumber(todayYmd);

      weekOptions = [
        buildWeekOption(prevWeekNumber, 'Semana anterior', false),
        buildWeekOption(currentWeekNumber, 'Semana atual', true),
      ];

      const requestedWeek = params.week ? Number(params.week) : NaN;
      selectedWeek =
        weekOptions.find((w) => w.weekNumber === requestedWeek) ??
        weekOptions[0];

      weekDays = getWeekDays(selectedWeek.weekNumber, todayYmd);
      const selectedBounds = getIsoWeekBounds(selectedWeek.weekNumber);
      const effectiveYmd = selectedBounds.endYmd <= todayYmd ? selectedBounds.endYmd : todayYmd;
      const targetMonthKey = getMonthKey(effectiveYmd);
      const targetMonthBounds = getMonthBounds(targetMonthKey);
      const targetMonthStartDate = parseDateOnlyToUtc(targetMonthBounds.startYmd);
      const targetMonthEndDate = parseDateOnlyToUtc(targetMonthBounds.endYmd);
      const targetMonthLabel = formatMonthShortPtBr(targetMonthKey);

      unlockedUntilIso =
        owner.editUnlockedUntil && owner.editUnlockedUntil.getTime() > now.getTime()
          ? owner.editUnlockedUntil.toISOString()
          : null;

      const dbTracks = await prisma.track.findMany({
        where: { userId: owner.id, isActive: true },
        select: {
          id: true,
          pillarKey: true,
          nodes: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              title: true,
              actionPhrase: true,
              type: true,
              cadence: true,
              status: true,
              weeklyFrequency: true,
              monthlyFrequency: true,
              targetUnits: true,
              completedUnits: true,
              steps: {
                orderBy: { position: 'asc' },
                select: {
                  id: true,
                  label: true,
                  isDone: true,
                  isImplicit: true,
                  doneAt: true,
                  checkins: { select: { date: true } },
                },
              },
              checkins: {
                where: {
                  OR: [
                    { weekNumber: selectedWeek.weekNumber },
                    { date: { gte: targetMonthStartDate, lte: targetMonthEndDate } },
                  ],
                },
                select: { date: true, source: true, stepId: true, weekNumber: true },
              },
            },
          },
        },
      });

      const sortedTracks = [...dbTracks].sort((a, b) => {
        const orderA = PILLAR_ORDER.get(a.pillarKey) ?? 99;
        const orderB = PILLAR_ORDER.get(b.pillarKey) ?? 99;
        return orderA - orderB;
      });

      habits = [];
      missions = [];
      radarData = [];

      for (const track of sortedTracks) {
        const pillar = PILLAR_BY_KEY[track.pillarKey];

        const radarNodes = track.nodes.map((node) => {
          const weekCheckinsCount = node.checkins.filter(
            (c) => c.weekNumber === selectedWeek!.weekNumber,
          ).length;
          const monthCheckinsCount = node.checkins.filter((c) => {
            if (c.stepId !== null) return false;
            const ymd = formatDateOnly(c.date);
            return ymd >= targetMonthBounds.startYmd && ymd <= targetMonthBounds.endYmd;
          }).length;

          return {
            type: node.type,
            cadence: node.cadence,
            status: node.status,
            weeklyFrequency: node.weeklyFrequency,
            monthlyFrequency: node.monthlyFrequency,
            targetUnits: node.targetUnits,
            completedUnits: node.completedUnits,
            weekCheckinsCount,
            monthCheckinsCount,
          };
        });

        radarData.push({
          pillarKey: track.pillarKey,
          label: pillar.label,
          shortLabel: pillar.shortLabel,
          accentHex: pillar.accentHex,
          weeklyAdherence: calculatePillarRadarScore(radarNodes, 'weekly_adherence'),
          cycleXp: calculatePillarRadarScore(radarNodes, 'cycle_xp'),
          masteredCount: track.nodes.filter((n) => n.status === 'mastered').length,
          activeCount: track.nodes.filter((n) => n.status === 'active').length,
          totalCount: track.nodes.length,
        });

        for (const node of track.nodes) {
          if (node.status !== 'active') continue;

          if (node.type === 'habit') {
            const weekHabitCheckins = node.checkins.filter(
              (c) => c.stepId === null && c.weekNumber === selectedWeek!.weekNumber,
            );
            const monthHabitCheckinsCount = node.checkins.filter((c) => {
              if (c.stepId !== null) return false;
              const ymd = formatDateOnly(c.date);
              return ymd >= targetMonthBounds.startYmd && ymd <= targetMonthBounds.endYmd;
            }).length;

            habits.push({
              id: node.id,
              pillarKey: track.pillarKey,
              title: node.title,
              actionPhrase: node.actionPhrase,
              cadence: node.cadence,
              weeklyFrequency: node.weeklyFrequency ?? 1,
              monthlyFrequency: node.monthlyFrequency,
              monthCheckinsCount: monthHabitCheckinsCount,
              monthLabel: targetMonthLabel,
              completedUnits: node.completedUnits,
              targetUnits: node.targetUnits,
              checkins: weekHabitCheckins.map((c) => ({
                ymd: formatDateOnly(c.date),
                source: c.source,
              })),
            });
          } else {
            missions.push({
              id: node.id,
              pillarKey: track.pillarKey,
              title: node.title,
              actionPhrase: node.actionPhrase,
              completedUnits: node.completedUnits,
              targetUnits: node.targetUnits,
              steps: node.steps.map((step) => {
                const checkin = step.checkins[0];
                const doneDateYmd = checkin
                  ? formatDateOnly(checkin.date)
                  : step.doneAt
                    ? getLocalDateString(step.doneAt, owner.timezone)
                    : null;
                return {
                  id: step.id,
                  label: step.label,
                  isDone: step.isDone,
                  isImplicit: step.isImplicit,
                  doneDateYmd,
                };
              }),
            });
          }
        }
      }

      const existingReview = await prisma.weeklyReview.findUnique({
        where: {
          userId_weekNumber: {
            userId: owner.id,
            weekNumber: selectedWeek.weekNumber,
          },
        },
        select: {
          weekNumber: true,
          notes: true,
          completedAt: true,
        },
      });

      if (existingReview) {
        savedReview = {
          weekNumber: existingReview.weekNumber,
          notes: existingReview.notes ?? '',
          completedAtIso: existingReview.completedAt.toISOString(),
        };
      }
    }
  } catch (error) {
    console.warn('RevisaoPage: erro ao carregar dados.', error instanceof Error ? error.message : 'unknown');
    dbUnavailable = true;
  }

  if (dbUnavailable) {
    return (
      <section className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Revisão Semanal</h1>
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

  if (needsSetup || !selectedWeek) {
    return (
      <section className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Revisão Semanal</h1>
          <p className="text-sm text-zinc-400">
            Conclua o setup inicial para liberar a revisão semanal e o gráfico de pilares.
          </p>
        </header>
        <div className="surface-card space-y-4 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <ListTodo className="mt-0.5 h-5 w-5 shrink-0 text-zinc-300" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-zinc-100">Setup inicial pendente</h2>
              <p className="text-sm text-zinc-400">
                Ative entre 3 e 5 pilares no Brain Dump 5/25 antes de usar a Revisão Semanal.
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
    <WeeklyReviewClient
      key={selectedWeek.weekNumber}
      selectedWeek={selectedWeek}
      weekOptions={weekOptions}
      weekDays={weekDays}
      habits={habits}
      missions={missions}
      radarData={radarData}
      savedReview={savedReview}
      unlockedUntilIso={unlockedUntilIso}
    />
  );
}
