'use client';

import { useState } from 'react';
import { CalendarRange, Check, Loader2, Minus, Plus } from 'lucide-react';
import type { CheckinActionData } from '@/actions/checkins';
import {
  recordRetroMonthlyHabitCheckinAction,
  toggleRetroHabitCheckinAction,
  toggleRetroMissionStepAction,
} from '@/actions/review';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { formatShortDatePtBr } from '@/lib/dates';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { calculateProgressPercent } from '@/lib/xp';
import type { ReviewHabitItem, ReviewMissionItem, WeekDaySlot } from './types';

interface RetroCheckinSectionProps {
  weekNumber: number;
  weekDays: WeekDaySlot[];
  habits: ReviewHabitItem[];
  missions: ReviewMissionItem[];
  onActionResult: (data: CheckinActionData) => void;
}

export function RetroCheckinSection({
  weekNumber,
  weekDays,
  habits,
  missions,
  onActionResult,
}: RetroCheckinSectionProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleToggleHabitDay(nodeId: string, ymd: string) {
    const key = `habit:${nodeId}:${ymd}`;
    if (busyKey !== null) return;
    setError(null);
    setBusyKey(key);
    try {
      const result = await toggleRetroHabitCheckinAction({ nodeId, dateYmd: ymd });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onActionResult(result.data);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleMonthlyHabitDelta(nodeId: string, action: 'add' | 'undo') {
    const key = `monthly:${nodeId}:${action}`;
    if (busyKey !== null) return;
    setError(null);
    setBusyKey(key);
    try {
      const result = await recordRetroMonthlyHabitCheckinAction({
        nodeId,
        weekNumber,
        action,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onActionResult(result.data);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleMissionStep(stepId: string) {
    const key = `step:${stepId}`;
    if (busyKey !== null) return;
    setError(null);
    setBusyKey(key);
    try {
      const result = await toggleRetroMissionStepAction({ stepId, weekNumber });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onActionResult(result.data);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="surface-card space-y-5 rounded-xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-zinc-100">
            Lançamento Retroativo
          </h2>
          <p className="text-xs text-zinc-400">
            Marque dias realizados que esqueceu de registrar, ou desfaça toques acidentais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-emerald-400" aria-hidden="true" />
            Diário
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-sky-400" aria-hidden="true" />
            Revisão
          </span>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {habits.length === 0 && missions.length === 0 ? (
        <p className="rounded-lg border border-dashed border-white/[0.08] bg-[#09090b] p-6 text-center text-xs text-zinc-500">
          Não há hábitos ou missões ativas para lançamento retroativo neste momento.
        </p>
      ) : (
        <div className="space-y-3">
          {habits.map((habit) => {
            const pillar = PILLAR_BY_KEY[habit.pillarKey];
            const progressPercent = calculateProgressPercent(
              habit.completedUnits,
              habit.targetUnits,
            );

            if (habit.cadence === 'monthly') {
              const monthlyGoal = habit.monthlyFrequency ?? 1;
              const isGoalReached = habit.monthCheckinsCount >= monthlyGoal;
              const addKey = `monthly:${habit.id}:add`;
              const undoKey = `monthly:${habit.id}:undo`;

              return (
                <article
                  key={habit.id}
                  className="space-y-3 rounded-xl border border-white/[0.08] bg-[#09090b] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: pillar.accentHex }}
                          />
                          <PillarIcon
                            icon={pillar.icon}
                            className="h-3.5 w-3.5"
                            color={pillar.accentHex}
                          />
                          {pillar.shortLabel}
                        </span>
                        <span className="text-zinc-700" aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums ${
                            isGoalReached ? 'text-emerald-400' : 'text-zinc-400'
                          }`}
                        >
                          <CalendarRange className="h-3 w-3" aria-hidden="true" />
                          {habit.monthCheckinsCount}/{monthlyGoal} ({habit.monthLabel})
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-zinc-100">{habit.title}</h3>
                    </div>

                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {habit.completedUnits}/{habit.targetUnits} XP ({progressPercent}%)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleMonthlyHabitDelta(habit.id, 'undo')}
                      disabled={habit.monthCheckinsCount === 0 || busyKey !== null}
                      className="pressable inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#111114] px-3 text-xs font-medium text-zinc-300 hover:border-white/[0.18] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {busyKey === undoKey ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      -1 no mês
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleMonthlyHabitDelta(habit.id, 'add')}
                      disabled={busyKey !== null}
                      className="pressable inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {busyKey === addKey ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      +1 no mês
                    </button>
                  </div>
                </article>
              );
            }

            const checkinMap = new Map(habit.checkins.map((c) => [c.ymd, c.source]));
            const weekCount = habit.checkins.length;

            return (
              <article
                key={habit.id}
                className="space-y-3 rounded-xl border border-white/[0.08] bg-[#09090b] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: pillar.accentHex }}
                        />
                        <PillarIcon icon={pillar.icon} className="h-3.5 w-3.5" color={pillar.accentHex} />
                        {pillar.shortLabel}
                      </span>
                      <span className="text-zinc-700" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {weekCount}/{habit.weeklyFrequency} sem
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-100">{habit.title}</h3>
                  </div>

                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {habit.completedUnits}/{habit.targetUnits} XP ({progressPercent}%)
                  </span>
                </div>

                {/* Strip S T Q Q S S D */}
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {weekDays.map((day) => {
                    const source = checkinMap.get(day.ymd);
                    const cellKey = `habit:${habit.id}:${day.ymd}`;
                    const isBusy = busyKey === cellKey;
                    const disabled = day.isFuture || (busyKey !== null && !isBusy);

                    let cellClass =
                      'border-white/[0.08] bg-[#111114] text-zinc-400 hover:border-white/[0.2] hover:text-zinc-100';
                    if (source === 'daily') {
                      cellClass =
                        'border-emerald-400/40 bg-emerald-400/12 text-emerald-300 hover:bg-emerald-400/20';
                    } else if (source === 'weekly_review') {
                      cellClass =
                        'border-sky-400/45 bg-sky-400/12 text-sky-300 hover:bg-sky-400/20';
                    }

                    return (
                      <button
                        key={day.ymd}
                        type="button"
                        onClick={() => void handleToggleHabitDay(habit.id, day.ymd)}
                        disabled={disabled}
                        aria-pressed={Boolean(source)}
                        aria-label={`${habit.title} — ${day.weekdayName} ${day.shortDate}${
                          source ? ` (${source === 'daily' ? 'diário' : 'revisão'})` : ''
                        }`}
                        title={
                          day.isFuture ? 'Dia futuro' : `${day.weekdayName} ${day.shortDate}`
                        }
                        className={`pressable flex min-h-12 flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-35 ${cellClass} ${
                          day.isToday ? 'ring-1 ring-white/30' : ''
                        }`}
                      >
                        <span className="text-[11px] font-semibold leading-none">
                          {day.weekdayShort}
                        </span>
                        <span className="mt-1 flex h-3.5 items-center justify-center font-mono text-[9px] tabular-nums">
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : source ? (
                            <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                          ) : (
                            day.shortDate.slice(0, 2)
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}

          {missions.map((mission) => {
            const pillar = PILLAR_BY_KEY[mission.pillarKey];
            const progressPercent = calculateProgressPercent(
              mission.completedUnits,
              mission.targetUnits,
            );

            return (
              <article
                key={mission.id}
                className="space-y-3 rounded-xl border border-white/[0.08] bg-[#09090b] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: pillar.accentHex }}
                        />
                        <PillarIcon icon={pillar.icon} className="h-3.5 w-3.5" color={pillar.accentHex} />
                        {pillar.shortLabel}
                      </span>
                      <span className="text-zinc-700" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-zinc-500 uppercase">Missão</span>
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-100">{mission.title}</h3>
                  </div>

                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {mission.completedUnits}/{mission.targetUnits} etapas ({progressPercent}%)
                  </span>
                </div>

                <ul className="space-y-1.5">
                  {mission.steps.map((step) => {
                    const stepKey = `step:${step.id}`;
                    const isBusy = busyKey === stepKey;

                    return (
                      <li key={step.id}>
                        <button
                          type="button"
                          onClick={() => void handleToggleMissionStep(step.id)}
                          disabled={busyKey !== null && !isBusy}
                          aria-pressed={step.isDone}
                          className={`pressable flex min-h-10 w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25 disabled:opacity-50 ${
                            step.isDone
                              ? 'border-sky-400/30 bg-sky-400/10 text-sky-100'
                              : 'border-white/[0.08] bg-[#111114] text-zinc-300 hover:border-white/[0.18] hover:text-zinc-100'
                          }`}
                        >
                          <span
                            className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border ${
                              step.isDone
                                ? 'border-sky-400 bg-sky-400 text-zinc-950'
                                : 'border-zinc-600 bg-transparent text-transparent'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin text-zinc-200" aria-hidden="true" />
                            ) : (
                              <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                            )}
                          </span>
                          <span
                            className={`min-w-0 flex-1 break-words ${step.isDone ? 'line-through opacity-80' : ''}`}
                          >
                            {step.label}
                          </span>
                          {step.isDone && step.doneDateYmd ? (
                            <span className="shrink-0 font-mono text-[10px] text-zinc-500 tabular-nums">
                              {formatShortDatePtBr(step.doneDateYmd)}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
