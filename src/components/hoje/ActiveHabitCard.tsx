'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CalendarRange, Loader2, Plus, Undo2 } from 'lucide-react';
import {
  recordMonthlyHabitCheckinAction,
  toggleHabitCheckinAction,
  type CheckinActionData,
} from '@/actions/checkins';
import { AnimatedCheck } from '@/components/ui/AnimatedCheck';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { EASE_OUT } from '@/lib/motion';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { calculateProgressPercent } from '@/lib/xp';
import type { HojeNodeItem } from './types';

interface ActiveHabitCardProps {
  node: HojeNodeItem;
  onResult: (data: CheckinActionData) => void;
}

export function ActiveHabitCard({ node, onResult }: ActiveHabitCardProps) {
  const pillar = PILLAR_BY_KEY[node.pillarKey];
  const reduce = useReducedMotion();

  const [doneToday, setDoneToday] = useState(node.doneToday);
  const [completedUnits, setCompletedUnits] = useState(node.completedUnits);
  const [weekCount, setWeekCount] = useState(node.weekCheckinsCount);
  const [monthCount, setMonthCount] = useState(node.monthCheckinsCount);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [showFloatXp, setShowFloatXp] = useState(false);

  useEffect(() => {
    setDoneToday(node.doneToday);
    setCompletedUnits(node.completedUnits);
    setWeekCount(node.weekCheckinsCount);
    setMonthCount(node.monthCheckinsCount);
  }, [node.doneToday, node.completedUnits, node.weekCheckinsCount, node.monthCheckinsCount]);

  const progressPercent = calculateProgressPercent(completedUnits, node.targetUnits);
  const isMonthly = node.cadence === 'monthly';
  const monthlyGoal = node.monthlyFrequency ?? 1;
  const monthGoalReached = isMonthly && monthCount >= monthlyGoal;

  function triggerXpFeedback() {
    setFlashKey((k) => k + 1);
    setShowFloatXp(true);
    window.setTimeout(() => setShowFloatXp(false), 860);
  }

  async function handleMonthlyAction(action: 'add' | 'undo') {
    if (isPending) return;
    setError(null);

    const prevUnits = completedUnits;
    const prevMonth = monthCount;
    const delta = action === 'add' ? 1 : -1;

    setCompletedUnits(Math.max(0, Math.min(node.targetUnits, prevUnits + delta)));
    setMonthCount(Math.max(0, prevMonth + delta));
    if (action === 'add') {
      triggerXpFeedback();
    }

    setIsPending(true);
    try {
      const result = await recordMonthlyHabitCheckinAction({ nodeId: node.id, action });
      if (!result.ok) {
        setCompletedUnits(prevUnits);
        setMonthCount(prevMonth);
        setError(result.error);
        return;
      }

      setCompletedUnits(result.data.completedUnits);
      onResult(result.data);
    } finally {
      setIsPending(false);
    }
  }

  async function handleToggle() {
    if (isPending) return;
    setError(null);

    const prevDone = doneToday;
    const prevUnits = completedUnits;
    const prevWeek = weekCount;

    const nextDone = !prevDone;
    const nextUnits = Math.max(0, Math.min(node.targetUnits, prevUnits + (nextDone ? 1 : -1)));
    const nextWeek = Math.max(0, prevWeek + (nextDone ? 1 : -1));

    setDoneToday(nextDone);
    setCompletedUnits(nextUnits);
    setWeekCount(nextWeek);
    if (nextDone) {
      triggerXpFeedback();
    }

    setIsPending(true);
    try {
      const result = await toggleHabitCheckinAction({ nodeId: node.id });
      if (!result.ok) {
        setDoneToday(prevDone);
        setCompletedUnits(prevUnits);
        setWeekCount(prevWeek);
        setError(result.error);
        return;
      }

      setDoneToday(result.data.action === 'checked');
      setCompletedUnits(result.data.completedUnits);
      onResult(result.data);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <article className="surface-card surface-card-interactive relative rounded-xl p-4 sm:p-5">
      {flashKey > 0 ? (
        <span
          key={`flash-${flashKey}`}
          aria-hidden="true"
          className="card-check-flash pointer-events-none absolute inset-0 rounded-xl"
        />
      ) : null}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: pillar.accentHex }}
              />
              <PillarIcon icon={pillar.icon} className="h-3.5 w-3.5" color={pillar.accentHex} />
              <span>{pillar.shortLabel}</span>
            </span>

            {isMonthly ? (
              <span
                className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums ${
                  monthGoalReached ? 'text-emerald-400' : 'text-zinc-500'
                }`}
              >
                <span className="text-zinc-700" aria-hidden="true">·</span>
                <CalendarRange className="h-3 w-3 shrink-0" aria-hidden="true" />
                {monthCount}/{monthlyGoal} ({node.currentMonthLabel})
              </span>
            ) : node.weeklyFrequency ? (
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                <span className="mr-1.5 text-zinc-700" aria-hidden="true">·</span>
                {weekCount}/{node.weeklyFrequency} sem
              </span>
            ) : null}
          </div>

          <h2 className="text-base font-semibold leading-snug text-zinc-100">{node.title}</h2>
          <p className="text-xs leading-relaxed text-zinc-400">{node.actionPhrase}</p>
        </div>

        {!isMonthly ? (
          <div className="relative shrink-0">
            <AnimatePresence>
              {showFloatXp ? (
                <span
                  key={`float-${flashKey}`}
                  aria-hidden="true"
                  className="xp-float-up pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] font-bold text-emerald-400 tabular-nums"
                >
                  +1 XP
                </span>
              ) : null}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => void handleToggle()}
              disabled={isPending}
              aria-pressed={doneToday}
              aria-label={
                doneToday
                  ? `Desfazer check-in de hoje para ${node.title}`
                  : `Marcar check-in de hoje para ${node.title}`
              }
              className={`inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-lg px-4 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-wait ${
                doneToday ? 'btn-done' : 'btn-primary'
              }`}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {isPending ? (
                  <motion.span
                    key="pending"
                    initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)' }}
                    animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)' }}
                    transition={{ duration: 0.14, ease: EASE_OUT }}
                    className="inline-flex items-center"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  </motion.span>
                ) : doneToday ? (
                  <motion.span
                    key="done"
                    initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)' }}
                    animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)' }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <AnimatedCheck checked={true} className="h-3.5 w-3.5" strokeWidth={3} />
                    <span>Feito</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="todo"
                    initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)' }}
                    animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)' }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                    <span>1 XP</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        ) : null}
      </div>

      {isMonthly ? (
        <div className="relative mt-4 flex flex-wrap items-center gap-2">
          <div className="relative">
            {showFloatXp ? (
              <span
                aria-hidden="true"
                className="xp-float-up pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] font-bold text-emerald-400 tabular-nums"
              >
                +1 XP
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => void handleMonthlyAction('add')}
              disabled={isPending}
              className="btn-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-wait"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
              )}
              +1 no mês
            </button>
          </div>

          <AnimatePresence initial={false}>
            {monthCount > 0 ? (
              <motion.button
                key="undo-monthly"
                type="button"
                onClick={() => void handleMonthlyAction('undo')}
                disabled={isPending}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="btn-secondary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-medium text-zinc-300 disabled:opacity-50"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                Desfazer
              </motion.button>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span className="text-zinc-500">
            {completedUnits}/{node.targetUnits} XP
          </span>
          <span className="font-medium text-zinc-300">{progressPercent}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="progress-fill h-full w-full rounded-full"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, progressPercent / 100))})`,
              backgroundColor: pillar.accentHex,
            }}
          />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {!isMonthly && doneToday ? (
          <motion.p
            key="done-hint"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -3 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="mt-2.5 text-[11px] text-zinc-500"
          >
            Registrado hoje. Toque em &ldquo;Feito&rdquo; se precisar desfazer.
          </motion.p>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {error ? (
          <motion.p
            key="err"
            role="alert"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </article>
  );
}
