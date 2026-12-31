'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Loader2,
  Lock,
  LockOpen,
} from 'lucide-react';
import type { CheckinActionData } from '@/actions/checkins';
import {
  completeWeeklyReviewAction,
  lockTreeEditAction,
  unlockTreeEditAction,
} from '@/actions/review';
import { MasteryBanner } from '@/components/hoje/MasteryBanner';
import type { MasteryNotice } from '@/components/hoje/types';
import { EASE_OUT, SPRING_INDICATOR } from '@/lib/motion';
import { PillarRadarChart } from './PillarRadarChart';
import { RetroCheckinSection } from './RetroCheckinSection';
import type {
  ReviewHabitItem,
  ReviewMissionItem,
  ReviewPillarRadarDatum,
  ReviewSavedInfo,
  ReviewWeekOption,
  WeekDaySlot,
} from './types';

interface WeeklyReviewClientProps {
  selectedWeek: ReviewWeekOption;
  weekOptions: ReviewWeekOption[];
  weekDays: WeekDaySlot[];
  habits: ReviewHabitItem[];
  missions: ReviewMissionItem[];
  radarData: ReviewPillarRadarDatum[];
  savedReview: ReviewSavedInfo | null;
  unlockedUntilIso: string | null;
}

export function WeeklyReviewClient({
  selectedWeek,
  weekOptions,
  weekDays,
  habits,
  missions,
  radarData,
  savedReview,
  unlockedUntilIso,
}: WeeklyReviewClientProps) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [notes, setNotes] = useState(savedReview?.notes ?? '');
  const [isTogglingLock, setIsTogglingLock] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [masteryNotice, setMasteryNotice] = useState<MasteryNotice | null>(null);

  const isTreeUnlocked =
    unlockedUntilIso !== null && new Date(unlockedUntilIso).getTime() > Date.now();

  function handleActionResult(data: CheckinActionData) {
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

  async function handleUnlockTree() {
    setFeedback(null);
    setIsTogglingLock(true);
    try {
      const result = await unlockTreeEditAction();
      if (!result.ok) {
        setFeedback({ type: 'err', text: result.error });
        return;
      }
      setFeedback({
        type: 'ok',
        text: 'Edição da árvore liberada por 30 minutos. Acesse Árvore para reordenar, editar ou substituir metas.',
      });
      router.refresh();
    } finally {
      setIsTogglingLock(false);
    }
  }

  async function handleLockTree() {
    setFeedback(null);
    setIsTogglingLock(true);
    try {
      const result = await lockTreeEditAction();
      if (!result.ok) {
        setFeedback({ type: 'err', text: result.error });
        return;
      }
      setFeedback({ type: 'ok', text: 'Árvore travada novamente.' });
      router.refresh();
    } finally {
      setIsTogglingLock(false);
    }
  }

  async function handleCompleteReview() {
    setFeedback(null);
    setIsCompleting(true);
    try {
      const result = await completeWeeklyReviewAction({
        weekNumber: selectedWeek.weekNumber,
        notes: notes.trim() || undefined,
      });
      if (!result.ok) {
        setFeedback({ type: 'err', text: result.error });
        return;
      }
      setFeedback({
        type: 'ok',
        text: `Revisão da semana ${selectedWeek.rangeLabel} salva e árvore retravada.`,
      });
      router.refresh();
    } finally {
      setIsCompleting(false);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-0.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Revisão Semanal
          </h1>
          <p className="text-sm text-zinc-400 tabular-nums">{selectedWeek.rangeLabel}</p>
        </div>

        {/* Hairline segmented week switcher */}
        <div
          role="navigation"
          aria-label="Selecionar semana"
          className="inline-flex rounded-xl border border-white/[0.08] bg-[#111114] p-1"
        >
          {weekOptions.map((option) => {
            const isSelected = option.weekNumber === selectedWeek.weekNumber;
            return (
              <Link
                key={option.weekNumber}
                href={`/revisao?week=${option.weekNumber}`}
                className={`pressable relative flex min-h-9 flex-col justify-center rounded-lg px-3.5 py-1 text-center text-xs ${
                  isSelected
                    ? 'font-semibold text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {isSelected ? (
                  <motion.span
                    layoutId="review-week-pill"
                    transition={SPRING_INDICATOR}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg border border-white/[0.1] bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  />
                ) : null}
                <span className="relative z-10">{option.label}</span>
                <span className="relative z-10 font-mono text-[10px] font-normal text-zinc-500 tabular-nums">
                  {option.rangeLabel}
                </span>
              </Link>
            );
          })}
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

      {savedReview ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>
            Semana <strong>{selectedWeek.rangeLabel}</strong> já revisada. Você ainda pode complementar notas ou ajustar check-ins.
          </span>
        </div>
      ) : null}

      {/* Block 1: Retroactive check-ins */}
      <RetroCheckinSection
        weekNumber={selectedWeek.weekNumber}
        weekDays={weekDays}
        habits={habits}
        missions={missions}
        onActionResult={handleActionResult}
      />

      {/* Block 2: Pillar Radar Chart */}
      <PillarRadarChart data={radarData} weekRangeLabel={selectedWeek.rangeLabel} />

      {/* Block 3: Notes + Tree Edit Lock + Save */}
      <section className="surface-card space-y-5 rounded-xl p-4 sm:p-6">
        <div className="space-y-2">
          <label htmlFor="review-notes" className="block text-sm font-semibold text-zinc-100">
            Notas da semana (opcional)
          </label>
          <textarea
            id="review-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="O que funcionou bem? Qual ajuste simples melhora a próxima semana?"
            className="input-obsidian w-full rounded-lg px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600"
          />
        </div>

        {/* Tree Edit Lock */}
        <div
          className={`flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            isTreeUnlocked
              ? 'border-amber-400/30 bg-amber-400/[0.07]'
              : 'border-white/[0.08] bg-[#09090b]'
          }`}
        >
          <div className="flex items-start gap-3">
            {isTreeUnlocked ? (
              <LockOpen className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            ) : (
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500" aria-hidden="true" />
            )}
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-zinc-100">
                {isTreeUnlocked
                  ? 'Edição da árvore desbloqueada'
                  : 'Trava de edição ativa'}
              </h3>
              <p className="text-xs text-zinc-400">
                {isTreeUnlocked
                  ? 'Reordene nós na fila, edite metas ou substitua nós em /arvore. Ao concluir a revisão, ela retrava automaticamente.'
                  : 'Durante a semana a árvore fica protegida para manter foco. Libere por 30 minutos apenas se precisar ajustar o plano.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {isTreeUnlocked ? (
              <>
                <Link
                  href="/arvore"
                  className="link-arrow-nudge pressable inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                >
                  <span>Editar Árvore</span>
                  <ArrowRight className="btn-arrow h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLockTree()}
                  disabled={isTogglingLock}
                  className="btn-secondary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
                >
                  {isTogglingLock ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Travar agora
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleUnlockTree()}
                disabled={isTogglingLock}
                className="btn-amber inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
              >
                {isTogglingLock ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Desbloquear Edição
              </button>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {feedback ? (
            <motion.p
              key={`${feedback.type}-${feedback.text}`}
              role="status"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                feedback.type === 'ok'
                  ? 'border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {feedback.text}
            </motion.p>
          ) : null}
        </AnimatePresence>

        <div className="flex justify-end border-t border-white/[0.07] pt-4">
          <button
            type="button"
            onClick={() => void handleCompleteReview()}
            disabled={isCompleting}
            className="btn-primary inline-flex min-h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:opacity-50"
          >
            {isCompleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Salvando revisão...
              </>
            ) : (
              <>
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                Concluir Revisão Semanal
              </>
            )}
          </button>
        </div>
      </section>
    </section>
  );
}
