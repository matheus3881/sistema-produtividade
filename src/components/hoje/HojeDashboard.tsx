'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { ArrowRight, CalendarCheck, GitBranch } from 'lucide-react';
import type { CheckinActionData } from '@/actions/checkins';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { getStaggerDelayMs } from '@/lib/motion';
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
  const habitsRatio = habitNodes.length > 0 ? habitsDoneCount / habitNodes.length : 0;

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

        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 tabular-nums">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111114] px-3 py-1 font-medium text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            <span className="font-mono text-emerald-400">+</span>
            <AnimatedNumber value={todayXp} className="font-mono" />
            <span className="text-zinc-400">XP hoje</span>
          </span>

          {habitNodes.length > 0 ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#111114] px-3 py-1">
              <span>
                <span className="font-mono font-medium text-zinc-200">
                  <AnimatedNumber value={habitsDoneCount} />/{habitNodes.length}
                </span>{' '}
                hábitos
              </span>
              <span className="h-1.5 w-10 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
                <span
                  className="progress-fill block h-full w-full rounded-full bg-emerald-400"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, habitsRatio))})` }}
                />
              </span>
            </div>
          ) : null}
        </div>
      </header>

      <AnimatePresence initial={false}>
        {masteryNotice ? (
          <MasteryBanner
            key={masteryNotice.id}
            notice={masteryNotice}
            onDismiss={() => setMasteryNotice(null)}
          />
        ) : null}
      </AnimatePresence>

      {hasPendingWeeklyReview ? (
        <Link
          href="/revisao"
          className="link-arrow-nudge pressable flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-100 hover:border-amber-400/40 hover:bg-amber-400/[0.1]"
        >
          <span className="flex items-center gap-2.5">
            <CalendarCheck className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            A revisão da semana passada ainda está pendente.
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-300">
            <span>Revisar</span>
            <ArrowRight className="btn-arrow h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </Link>
      ) : null}

      {nodes.length === 0 ? (
        <div className="surface-card card-enter space-y-4 rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-zinc-100">
            Todas as metas ativas foram conquistadas
          </p>
          <p className="mx-auto max-w-md text-sm text-zinc-400">
            Abra a Revisão Semanal para adicionar novos nós às suas trilhas ou acompanhe seu progresso na Árvore.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              href="/revisao"
              className="btn-primary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Ir para Revisão
            </Link>
            <Link
              href="/arvore"
              className="btn-secondary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium"
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              Ver Árvore
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {nodes.map((node, index) => (
            <div
              key={node.id}
              className="card-enter"
              style={{ ['--enter-delay' as string]: `${getStaggerDelayMs(index)}ms` }}
            >
              {node.type === 'habit' ? (
                <ActiveHabitCard node={node} onResult={handleActionResult} />
              ) : (
                <ActiveMissionCard node={node} onResult={handleActionResult} />
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
