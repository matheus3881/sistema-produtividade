'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CalendarCheck, GitBranch } from 'lucide-react';
import type { CheckinActionData } from '@/actions/checkins';
import { ActiveHabitCard } from './ActiveHabitCard';
import { ActiveMissionCard } from './ActiveMissionCard';
import { MasteryBanner } from './MasteryBanner';
import type { HojeNodeItem, MasteryNotice } from './types';

interface HojeDashboardProps {
  todayLabel: string;
  initialTodayXp: number;
  hasPendingWeeklyReview: boolean;
  nodes: HojeNodeItem[];
}

export function HojeDashboard({
  todayLabel,
  initialTodayXp,
  hasPendingWeeklyReview,
  nodes,
}: HojeDashboardProps) {
  const router = useRouter();
  const [masteryNotice, setMasteryNotice] = useState<MasteryNotice | null>(null);
  const [todayXp, setTodayXp] = useState(initialTodayXp);

  const habitNodes = nodes.filter((node) => node.type === 'habit');
  const habitsDoneCount = habitNodes.filter((node) => node.doneToday).length;

  function handleActionResult(data: CheckinActionData) {
    setTodayXp((prev) => Math.max(0, prev + (data.action === 'checked' ? 1 : -1)));

    if (data.mastered) {
      setMasteryNotice({
        id: `${data.nodeId}-${Date.now()}`,
        masteredTitle: data.nodeTitle,
        pillarKey: data.pillarKey,
        unlockedTitle: data.unlockedNode?.title ?? null,
        trackCompleted: data.trackCompleted,
      });
    }

    router.refresh();
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-0.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Hoje</h1>
          <p className="text-sm text-zinc-400">{todayLabel}</p>
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-400 tabular-nums">
          <span className="font-medium text-zinc-200">+{todayXp} XP hoje</span>
          {habitNodes.length > 0 ? (
            <>
              <span className="h-3.5 w-px bg-white/[0.12]" aria-hidden="true" />
              <span>
                <span className="font-medium text-zinc-200">
                  {habitsDoneCount}/{habitNodes.length}
                </span>{' '}
                hábitos
              </span>
            </>
          ) : null}
        </div>
      </header>

      {masteryNotice ? (
        <MasteryBanner notice={masteryNotice} onDismiss={() => setMasteryNotice(null)} />
      ) : null}

      {hasPendingWeeklyReview ? (
        <Link
          href="/revisao"
          className="pressable flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-100 hover:bg-amber-400/[0.1]"
        >
          <span className="flex items-center gap-2.5">
            <CalendarCheck className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            A revisão da semana passada ainda está pendente.
          </span>
          <span className="shrink-0 font-semibold text-amber-300">Revisar</span>
        </Link>
      ) : null}

      {nodes.length === 0 ? (
        <div className="surface-card space-y-4 rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-zinc-100">
            Todas as metas ativas foram conquistadas
          </p>
          <p className="mx-auto max-w-md text-sm text-zinc-400">
            Abra a Revisão Semanal para adicionar novos nós às suas trilhas ou acompanhe seu progresso na Árvore.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              href="/revisao"
              className="pressable inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-100 px-4 text-sm font-semibold text-zinc-950 hover:bg-white"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Ir para Revisão
            </Link>
            <Link
              href="/arvore"
              className="pressable inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/[0.1] bg-[#09090b] px-4 text-sm font-medium text-zinc-200 hover:border-white/[0.18] hover:bg-white/[0.04]"
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              Ver Árvore
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {nodes.map((node) =>
            node.type === 'habit' ? (
              <ActiveHabitCard key={node.id} node={node} onResult={handleActionResult} />
            ) : (
              <ActiveMissionCard key={node.id} node={node} onResult={handleActionResult} />
            ),
          )}
        </div>
      )}
    </section>
  );
}
