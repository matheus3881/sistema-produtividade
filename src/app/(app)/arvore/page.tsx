import Link from 'next/link';
import { ArrowRight, Database, ListTodo } from 'lucide-react';
import { SkillTreeView } from '@/components/arvore/SkillTreeView';
import type { TreeTrackItem } from '@/components/arvore/types';
import { requireSession } from '@/lib/auth';
import { formatDateOnly, getLocalDateString } from '@/lib/dates';
import { PILLAR_LIST } from '@/lib/pillars';
import { prisma } from '@/lib/prisma';
import { buildMonthlyHistory, buildWeeklyHistory } from '@/lib/xp';

export const dynamic = 'force-dynamic';

const PILLAR_ORDER = new Map(PILLAR_LIST.map((pillar, idx) => [pillar.key, idx]));

export default async function ArvorePage() {
  await requireSession();

  let dbUnavailable = false;
  let needsSetup = false;
  let isEditMode = false;
  let globalActiveCount = 0;
  let treeTracks: TreeTrackItem[] = [];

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
      isEditMode =
        owner.editUnlockedUntil !== null && owner.editUnlockedUntil.getTime() > now.getTime();

      const dbTracks = await prisma.track.findMany({
        where: {
          userId: owner.id,
          isActive: true,
        },
        select: {
          id: true,
          pillarKey: true,
          maxActiveNodes: true,
          nodes: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              position: true,
              title: true,
              actionPhrase: true,
              type: true,
              cadence: true,
              status: true,
              weeklyFrequency: true,
              durationWeeks: true,
              monthlyFrequency: true,
              durationMonths: true,
              targetUnits: true,
              completedUnits: true,
              activatedAt: true,
              masteredAt: true,
              steps: {
                orderBy: { position: 'asc' },
                select: {
                  id: true,
                  label: true,
                  isDone: true,
                  isImplicit: true,
                  position: true,
                  doneAt: true,
                  checkins: {
                    select: { date: true },
                  },
                },
              },
              checkins: {
                orderBy: { date: 'asc' },
                select: {
                  date: true,
                  weekNumber: true,
                  source: true,
                  stepId: true,
                },
              },
            },
          },
        },
      });

      treeTracks = dbTracks
        .map((track): TreeTrackItem => ({
          id: track.id,
          pillarKey: track.pillarKey,
          maxActiveNodes: track.maxActiveNodes === 2 ? 2 : 1,
          nodes: track.nodes.map((node) => {
            const activatedAtYmd = node.activatedAt
              ? getLocalDateString(node.activatedAt, owner.timezone)
              : null;
            const masteredAtYmd = node.masteredAt
              ? getLocalDateString(node.masteredAt, owner.timezone)
              : null;

            const doneToday =
              node.type === 'habit' &&
              node.checkins.some(
                (c) => c.stepId === null && formatDateOnly(c.date) === todayYmd,
              );

            const checkinEntries = node.checkins.map((c) => ({
              dateYmd: formatDateOnly(c.date),
              weekNumber: c.weekNumber,
              source: c.source,
            }));

            const isMonthlyHabit = node.type === 'habit' && node.cadence === 'monthly';

            const weeklyHistory = isMonthlyHabit
              ? []
              : buildWeeklyHistory({
                  type: node.type,
                  weeklyFrequency: node.weeklyFrequency,
                  activatedAtYmd,
                  masteredAtYmd,
                  todayYmd,
                  checkins: checkinEntries,
                });

            const monthlyHistory = isMonthlyHabit
              ? buildMonthlyHistory({
                  monthlyFrequency: node.monthlyFrequency ?? 1,
                  durationMonths: node.durationMonths,
                  activatedAtYmd,
                  masteredAtYmd,
                  todayYmd,
                  checkins: checkinEntries,
                })
              : [];

            return {
              id: node.id,
              pillarKey: track.pillarKey,
              position: node.position,
              title: node.title,
              actionPhrase: node.actionPhrase,
              type: node.type,
              cadence: node.cadence,
              status: node.status,
              weeklyFrequency: node.weeklyFrequency,
              durationWeeks: node.durationWeeks,
              monthlyFrequency: node.monthlyFrequency,
              durationMonths: node.durationMonths,
              targetUnits: node.targetUnits,
              completedUnits: node.completedUnits,
              doneToday,
              activatedDateYmd: activatedAtYmd,
              masteredDateYmd: masteredAtYmd,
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
                  position: step.position,
                  doneDateYmd,
                };
              }),
              weeklyHistory,
              monthlyHistory,
            };
          }),
        }))
        .sort((a, b) => {
          const orderA = PILLAR_ORDER.get(a.pillarKey) ?? 99;
          const orderB = PILLAR_ORDER.get(b.pillarKey) ?? 99;
          return orderA - orderB;
        });

      globalActiveCount = treeTracks.reduce(
        (sum, track) => sum + track.nodes.filter((n) => n.status === 'active').length,
        0,
      );
    }
  } catch (error) {
    console.warn('ArvorePage: erro ao carregar dados.', error instanceof Error ? error.message : 'unknown');
    dbUnavailable = true;
  }

  if (dbUnavailable) {
    return (
      <section className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Árvore de Habilidades
          </h1>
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
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Árvore de Habilidades
          </h1>
          <p className="text-sm text-zinc-400">
            Conclua o setup inicial para visualizar suas trilhas e nós.
          </p>
        </header>
        <div className="surface-card space-y-4 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <ListTodo className="mt-0.5 h-5 w-5 shrink-0 text-zinc-300" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-zinc-100">Setup inicial pendente</h2>
              <p className="text-sm text-zinc-400">
                Ative entre 3 e 5 pilares no Brain Dump 5/25 para gerar sua árvore linear.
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
    <SkillTreeView
      tracks={treeTracks}
      isEditMode={isEditMode}
      globalActiveCount={globalActiveCount}
    />
  );
}
