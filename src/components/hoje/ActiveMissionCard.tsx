'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Loader2, Lock } from 'lucide-react';
import { toggleMissionStepAction, type CheckinActionData } from '@/actions/checkins';
import { AnimatedCheck } from '@/components/ui/AnimatedCheck';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { formatShortDatePtBr } from '@/lib/dates';
import { EASE_OUT } from '@/lib/motion';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { calculateProgressPercent } from '@/lib/xp';
import type { HojeMissionStep, HojeNodeItem } from './types';

interface ActiveMissionCardProps {
  node: HojeNodeItem;
  onResult: (data: CheckinActionData) => void;
}

export function ActiveMissionCard({ node, onResult }: ActiveMissionCardProps) {
  const pillar = PILLAR_BY_KEY[node.pillarKey];
  const reduce = useReducedMotion();

  const [steps, setSteps] = useState<HojeMissionStep[]>(node.steps);
  const [completedUnits, setCompletedUnits] = useState(node.completedUnits);
  const [busyStepId, setBusyStepId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSteps(node.steps);
    setCompletedUnits(node.completedUnits);
  }, [node.steps, node.completedUnits]);

  const progressPercent = calculateProgressPercent(completedUnits, node.targetUnits);
  const isSingleImplicit = steps.length === 1 && steps[0].isImplicit;

  async function handleToggleStep(step: HojeMissionStep) {
    if (busyStepId !== null) return;
    if (step.isDone && !step.canUndoToday) return;

    setError(null);
    const prevSteps = steps;
    const prevUnits = completedUnits;

    const nextIsDone = !step.isDone;
    const nextUnits = Math.max(0, Math.min(node.targetUnits, prevUnits + (nextIsDone ? 1 : -1)));

    setSteps((curr) =>
      curr.map((s) =>
        s.id === step.id
          ? { ...s, isDone: nextIsDone, canUndoToday: nextIsDone }
          : s,
      ),
    );
    setCompletedUnits(nextUnits);

    setBusyStepId(step.id);
    try {
      const result = await toggleMissionStepAction({ stepId: step.id });
      if (!result.ok) {
        setSteps(prevSteps);
        setCompletedUnits(prevUnits);
        setError(result.error);
        return;
      }

      setCompletedUnits(result.data.completedUnits);
      onResult(result.data);
    } finally {
      setBusyStepId(null);
    }
  }

  return (
    <article className="surface-card surface-card-interactive rounded-xl p-4 sm:p-5">
      <div className="space-y-1.5">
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
          <span className="text-zinc-700" aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-zinc-500 uppercase">Missão</span>
        </div>

        <h2 className="text-base font-semibold leading-snug text-zinc-100">{node.title}</h2>
        <p className="text-xs leading-relaxed text-zinc-400">{node.actionPhrase}</p>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span className="text-zinc-500">
            {completedUnits}/{node.targetUnits} {node.targetUnits === 1 ? 'etapa' : 'etapas'}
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

      {isSingleImplicit ? (
        <button
          type="button"
          onClick={() => void handleToggleStep(steps[0])}
          disabled={busyStepId !== null}
          className="btn-primary mt-4 flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-wait disabled:opacity-70"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {busyStepId === steps[0].id ? (
              <motion.span
                key="busy"
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="inline-flex items-center gap-2"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Concluindo...</span>
              </motion.span>
            ) : (
              <motion.span
                key="idle"
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="inline-flex items-center gap-2"
              >
                <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                <span>Concluir missão (+1 XP)</span>
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      ) : (
        <ul className="mt-4 space-y-2" aria-label={`Sub-etapas de ${node.title}`}>
          {steps.map((step) => {
            const isBusy = busyStepId === step.id;
            const lockedPreviousDay = step.isDone && !step.canUndoToday;

            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => void handleToggleStep(step)}
                  disabled={isBusy || lockedPreviousDay || busyStepId !== null}
                  aria-pressed={step.isDone}
                  className={`pressable flex min-h-11 w-full items-center gap-3 rounded-lg border px-3.5 py-2 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25 disabled:cursor-default ${
                    step.isDone
                      ? 'border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-100'
                      : 'border-white/[0.08] bg-[#09090b] text-zinc-200 hover:border-white/[0.18] hover:bg-white/[0.03]'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors duration-150 ${
                      step.isDone
                        ? 'border-emerald-400 bg-emerald-400 text-zinc-950'
                        : 'border-zinc-600 bg-transparent text-transparent'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-200" aria-hidden="true" />
                    ) : (
                      <AnimatedCheck checked={step.isDone} className="h-3.5 w-3.5" strokeWidth={3} />
                    )}
                  </span>

                  <span
                    className={`min-w-0 flex-1 break-words transition-opacity duration-150 ${
                      step.isDone ? 'line-through opacity-75' : ''
                    }`}
                  >
                    {step.label}
                  </span>

                  {lockedPreviousDay && step.doneDateYmd ? (
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-zinc-500 tabular-nums">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      {formatShortDatePtBr(step.doneDateYmd)}
                    </span>
                  ) : step.isDone && step.canUndoToday ? (
                    <span className="shrink-0 text-[11px] text-emerald-300/90">Desfazer</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}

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
