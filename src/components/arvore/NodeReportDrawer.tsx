'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CalendarDays, Check, Circle, Lock, Trophy, X, Zap } from 'lucide-react';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { formatShortDatePtBr } from '@/lib/dates';
import { EASE_DRAWER, EASE_OUT } from '@/lib/motion';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { formatDurationLabel, formatDurationMonthsLabel, type DurationMonths, type DurationWeeks } from '@/lib/validators';
import { calculateProgressPercent, type MonthlyHistoryCell, type WeeklyHistoryCell } from '@/lib/xp';
import type { TreeNodeItem } from './types';

interface NodeReportDrawerProps {
  node: TreeNodeItem | null;
  onClose: () => void;
}

function getWeekStatusStyle(status: WeeklyHistoryCell['status']) {
  switch (status) {
    case 'perfect':
    case 'completed':
      return {
        label: status === 'completed' ? 'Concluída' : 'Perfeita',
        cellClass: 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200',
        dotClass: 'bg-emerald-400',
        badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
      };
    case 'partial':
    case 'progress':
      return {
        label: status === 'progress' ? 'Progresso' : 'Parcial',
        cellClass: 'border-amber-500/60 bg-amber-500/20 text-amber-200',
        dotClass: 'bg-amber-400',
        badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
      };
    default:
      return {
        label: 'Zerada',
        cellClass: 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-slate-400',
        dotClass: 'bg-slate-600',
        badgeClass: 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-slate-300',
      };
  }
}

function getMonthStatusStyle(status: MonthlyHistoryCell['status']) {
  switch (status) {
    case 'perfect':
      return {
        label: 'Perfeito',
        cellClass: 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200',
        dotClass: 'bg-emerald-400',
        badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
      };
    case 'partial':
      return {
        label: 'Parcial',
        cellClass: 'border-amber-500/60 bg-amber-500/20 text-amber-200',
        dotClass: 'bg-amber-400',
        badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
      };
    case 'upcoming':
      return {
        label: 'Futuro',
        cellClass: 'border-dashed border-slate-700/80 bg-slate-950/60 text-slate-500',
        dotClass: 'bg-slate-700',
        badgeClass: 'border-slate-700 bg-slate-900 text-slate-400',
      };
    default:
      return {
        label: 'Zerado',
        cellClass: 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-slate-400',
        dotClass: 'bg-slate-600',
        badgeClass: 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-slate-300',
      };
  }
}

export function NodeReportDrawer({ node, onClose }: NodeReportDrawerProps) {
  const reduce = useReducedMotion();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [selectedPeriodIndex, setSelectedPeriodIndex] = useState<number>(0);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!node) return;
    if (node.type === 'habit' && node.cadence === 'monthly') {
      const lastActiveIdx = node.monthlyHistory.reduce(
        (acc, cell, idx) => (!cell.isFuture ? idx : acc),
        0,
      );
      setSelectedPeriodIndex(lastActiveIdx);
    } else {
      setSelectedPeriodIndex(Math.max(0, node.weeklyHistory.length - 1));
    }
    closeButtonRef.current?.focus();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [node, onClose]);

  const pillar = node ? PILLAR_BY_KEY[node.pillarKey] : null;
  const progressPercent = node ? calculateProgressPercent(node.completedUnits, node.targetUnits) : 0;
  const isMonthlyHabit = Boolean(node && node.type === 'habit' && node.cadence === 'monthly');

  const selectedCell = node
    ? node.weeklyHistory[Math.min(selectedPeriodIndex, Math.max(0, node.weeklyHistory.length - 1))] ??
      null
    : null;

  const selectedMonthCell = node
    ? node.monthlyHistory[
        Math.min(selectedPeriodIndex, Math.max(0, node.monthlyHistory.length - 1))
      ] ?? null
    : null;

  const perfectCount = node
    ? node.weeklyHistory.filter((c) => c.status === 'perfect' || c.status === 'completed').length
    : 0;
  const partialCount = node
    ? node.weeklyHistory.filter((c) => c.status === 'partial' || c.status === 'progress').length
    : 0;
  const zeroCount = node ? node.weeklyHistory.filter((c) => c.status === 'zero').length : 0;

  const monthPerfectCount = node
    ? node.monthlyHistory.filter((c) => c.status === 'perfect').length
    : 0;
  const monthPartialCount = node
    ? node.monthlyHistory.filter((c) => c.status === 'partial').length
    : 0;
  const monthZeroCount = node
    ? node.monthlyHistory.filter((c) => c.status === 'zero').length
    : 0;
  const monthUpcomingCount = node
    ? node.monthlyHistory.filter((c) => c.status === 'upcoming').length
    : 0;

  const durationText = node
    ? isMonthlyHabit
      ? node.durationMonths === 3 || node.durationMonths === 6 || node.durationMonths === 12
        ? formatDurationMonthsLabel(node.durationMonths as DurationMonths)
        : null
      : node.durationWeeks === 12 || node.durationWeeks === 24 || node.durationWeeks === 48
        ? formatDurationLabel(node.durationWeeks as DurationWeeks)
        : null
    : null;

  const drawerHidden = isDesktop ? { x: '100%' } : { y: '100%' };
  const drawerVisible = isDesktop ? { x: 0 } : { y: 0 };

  return (
    <AnimatePresence>
      {node && pillar ? (
        <div
          key="node-report-drawer"
          className="fixed inset-0 z-50 flex items-end justify-center md:items-stretch md:justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="node-drawer-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Bottom Sheet mobile / Drawer lateral desktop */}
          <motion.div
            initial={reduce ? { opacity: 0 } : drawerHidden}
            animate={reduce ? { opacity: 1 } : drawerVisible}
            exit={reduce ? { opacity: 0 } : drawerHidden}
            transition={{ duration: reduce ? 0.16 : 0.28, ease: EASE_DRAWER }}
            className="relative z-10 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/[0.09] bg-[#111114] shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.85)] md:h-full md:max-h-none md:max-w-[440px] md:rounded-none md:border-y-0 md:border-r-0 md:shadow-[-20px_0_60px_-20px_rgba(0,0,0,0.85)]"
          >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <PillarIcon icon={pillar.icon} className="h-3.5 w-3.5" color={pillar.accentHex} />
                {pillar.shortLabel}
              </span>

              <span className="text-zinc-700" aria-hidden="true">·</span>

              {node.status === 'mastered' ? (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium"
                  style={{ color: pillar.accentHex }}
                >
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  Dominado
                </span>
              ) : node.status === 'active' ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400">
                  <Zap className="h-3 w-3" aria-hidden="true" />
                  Ativo
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Bloqueado
                </span>
              )}
            </div>

            <h2
              id="node-drawer-title"
              className="break-words text-lg font-semibold leading-snug text-zinc-100"
            >
              {node.title}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar relatório do nó"
            className="pressable flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Action phrase & dates */}
          <div className="space-y-2.5">
            <p className="rounded-lg border border-white/[0.08] bg-[#09090b] p-3 text-sm leading-relaxed text-zinc-200">
              {node.actionPhrase}
            </p>
            <div className="flex flex-wrap gap-3 text-[11px] text-zinc-400 tabular-nums">
              <span>Posição #{node.position} na trilha</span>
              {isMonthlyHabit && node.monthlyFrequency ? (
                <span>
                  Meta: {node.monthlyFrequency}x/mês{durationText ? ` · ${durationText}` : ''}
                </span>
              ) : node.type === 'habit' && node.weeklyFrequency ? (
                <span>
                  Meta: {node.weeklyFrequency}x/semana{durationText ? ` · ${durationText}` : ''}
                </span>
              ) : (
                <span>
                  Missão pontual{durationText ? ` · horizonte ${durationText}` : ''}
                </span>
              )}
              {node.activatedDateYmd ? (
                <span>Início: {formatShortDatePtBr(node.activatedDateYmd)}</span>
              ) : null}
              {node.masteredDateYmd ? (
                <span className="text-emerald-400">
                  Dominado: {formatShortDatePtBr(node.masteredDateYmd)}
                </span>
              ) : null}
            </div>
          </div>

          {/* XP block */}
          <section className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#09090b] p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-[11px] font-medium text-zinc-500 uppercase">
                XP Acumulado
              </span>
              <span
                className="font-mono text-2xl font-bold tabular-nums"
                style={{ color: node.status === 'locked' ? '#a1a1aa' : pillar.accentHex }}
              >
                {progressPercent}%
              </span>
            </div>

            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="progress-fill h-full w-full rounded-full"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, progressPercent / 100))})`,
                  backgroundColor: node.status === 'locked' ? '#52525b' : pillar.accentHex,
                }}
              />
            </div>

            <p className="text-xs text-zinc-400 tabular-nums">
              <strong className="text-zinc-100">{node.completedUnits}</strong> de{' '}
              <strong className="text-zinc-100">{node.targetUnits}</strong> XP concluídos
            </p>
          </section>

          {/* Sub-steps (mission only) */}
          {node.type === 'mission' ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                  Sub-etapas da missão
                </h3>
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {node.steps.filter((s) => s.isDone).length}/{node.steps.length}
                </span>
              </div>

              <ul className="space-y-2">
                {node.steps.map((step) => (
                  <li
                    key={step.id}
                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs ${
                      step.isDone
                        ? 'border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-100'
                        : 'border-white/[0.08] bg-[#09090b] text-zinc-300'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                        step.isDone
                          ? 'bg-emerald-400 text-zinc-950'
                          : 'border border-zinc-600 text-transparent'
                      }`}
                    >
                      {step.isDone ? (
                        <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                      ) : (
                        <Circle className="h-2.5 w-2.5" aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className={`break-words ${step.isDone ? 'line-through opacity-85' : ''}`}>
                        {step.label}
                      </p>
                      {step.isImplicit ? (
                        <p className="text-[10px] text-zinc-500">
                          Etapa única implícita (1/1)
                        </p>
                      ) : null}
                    </div>

                    <span className="shrink-0 font-mono text-[10px] text-zinc-500 tabular-nums">
                      {step.isDone && step.doneDateYmd
                        ? formatShortDatePtBr(step.doneDateYmd)
                        : 'Pendente'}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Grade Mês a Mês (mensal) ou Semana a Semana (semanal / missão) */}
          {isMonthlyHabit ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Grade Mês a Mês
                </h3>
                {node.monthlyHistory.length > 0 ? (
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {node.monthlyHistory.length}{' '}
                    {node.monthlyHistory.length === 1 ? 'mês' : 'meses'}
                  </span>
                ) : null}
              </div>

              {node.monthlyHistory.length === 0 ? (
                <div className="rounded-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-base)] p-4 text-xs text-slate-400">
                  Este hábito mensal ainda está bloqueado na fila. A grade mês a mês será iniciada automaticamente quando ele for desbloqueado.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" aria-hidden="true" />
                      Perfeito: {monthPerfectCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" aria-hidden="true" />
                      Parcial: {monthPartialCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-600" aria-hidden="true" />
                      Zerado: {monthZeroCount}
                    </span>
                    {monthUpcomingCount > 0 ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-600 bg-slate-900"
                          aria-hidden="true"
                        />
                        Futuro: {monthUpcomingCount}
                      </span>
                    ) : null}
                  </div>

                  <div
                    className="grid grid-cols-4 gap-2 sm:grid-cols-6"
                    role="listbox"
                    aria-label="Meses do ciclo"
                  >
                    {node.monthlyHistory.map((cell, idx) => {
                      const style = getMonthStatusStyle(cell.status);
                      const isCurrent = idx === selectedPeriodIndex;

                      return (
                        <button
                          key={cell.monthKey}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          onClick={() => setSelectedPeriodIndex(idx)}
                          title={`Mês ${cell.index} (${cell.monthLabel}) · ${style.label}`}
                          className={`pressable flex min-h-12 flex-col items-center justify-center rounded-md border px-1 text-[10px] font-semibold tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${style.cellClass} ${
                            isCurrent ? 'ring-2 ring-zinc-100/70' : 'hover:brightness-110'
                          }`}
                        >
                          <span>M{cell.index}</span>
                          <span className="text-[9px] font-normal opacity-90">
                            {cell.totalCount}/{cell.targetForMonth}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedMonthCell ? (
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={selectedMonthCell.monthKey}
                        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -3 }}
                        transition={{ duration: 0.14, ease: EASE_OUT }}
                        className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3 text-xs"
                      >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100 tabular-nums">
                          Mês {selectedMonthCell.index} · {selectedMonthCell.monthLabel}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            getMonthStatusStyle(selectedMonthCell.status).badgeClass
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              getMonthStatusStyle(selectedMonthCell.status).dotClass
                            }`}
                            aria-hidden="true"
                          />
                          {getMonthStatusStyle(selectedMonthCell.status).label}
                        </span>
                      </div>

                      <p className="text-slate-300 tabular-nums">
                        {selectedMonthCell.totalCount} de {selectedMonthCell.targetForMonth}{' '}
                        {selectedMonthCell.targetForMonth === 1 ? 'registro' : 'registros'} neste mês
                      </p>

                      {!selectedMonthCell.isFuture ? (
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          Origem: {selectedMonthCell.dailyCount} tela Hoje ·{' '}
                          {selectedMonthCell.weeklyReviewCount} revisão semanal
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Mês futuro planejado dentro do horizonte do hábito.
                        </p>
                      )}
                      </motion.div>
                    </AnimatePresence>
                  ) : null}
                </>
              )}
            </section>
          ) : (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Grade Semana a Semana
                </h3>
                {node.weeklyHistory.length > 0 ? (
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {node.weeklyHistory.length}{' '}
                    {node.weeklyHistory.length === 1 ? 'semana' : 'semanas'}
                  </span>
                ) : null}
              </div>

              {node.weeklyHistory.length === 0 ? (
                <div className="rounded-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-base)] p-4 text-xs text-slate-400">
                  Este nó ainda está bloqueado na fila. A grade semanal será iniciada automaticamente quando ele for desbloqueado.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" aria-hidden="true" />
                      {node.type === 'habit' ? 'Perfeita' : 'Concluída'}: {perfectCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" aria-hidden="true" />
                      {node.type === 'habit' ? 'Parcial' : 'Progresso'}: {partialCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-600" aria-hidden="true" />
                      Zerada: {zeroCount}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-6 gap-1.5 sm:grid-cols-8"
                    role="listbox"
                    aria-label="Semanas registradas"
                  >
                    {node.weeklyHistory.map((cell, idx) => {
                      const style = getWeekStatusStyle(cell.status);
                      const isCurrent = idx === selectedPeriodIndex;

                      return (
                        <button
                          key={cell.weekNumber}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          onClick={() => setSelectedPeriodIndex(idx)}
                          title={`S${cell.index} (${cell.rangeLabel}) · ${style.label}`}
                          className={`pressable flex min-h-10 flex-col items-center justify-center rounded-md border text-[10px] font-semibold tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${style.cellClass} ${
                            isCurrent ? 'ring-2 ring-zinc-100/70' : 'hover:brightness-110'
                          }`}
                        >
                          <span>S{cell.index}</span>
                          <span className="text-[9px] font-normal opacity-90">
                            {cell.targetForWeek !== null
                              ? `${cell.totalCount}/${cell.targetForWeek}`
                              : `${cell.totalCount}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedCell ? (
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={selectedCell.weekNumber}
                        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -3 }}
                        transition={{ duration: 0.14, ease: EASE_OUT }}
                        className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3 text-xs"
                      >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100 tabular-nums">
                          Semana {selectedCell.index} · {selectedCell.rangeLabel}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            getWeekStatusStyle(selectedCell.status).badgeClass
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              getWeekStatusStyle(selectedCell.status).dotClass
                            }`}
                            aria-hidden="true"
                          />
                          {getWeekStatusStyle(selectedCell.status).label}
                        </span>
                      </div>

                      <p className="text-slate-300 tabular-nums">
                        {selectedCell.targetForWeek !== null
                          ? `${selectedCell.totalCount} de ${selectedCell.targetForWeek} check-ins nesta semana`
                          : `${selectedCell.totalCount} ${
                              selectedCell.totalCount === 1 ? 'etapa concluída' : 'etapas concluídas'
                            } nesta semana`}
                      </p>

                      <p className="text-[11px] text-slate-400 tabular-nums">
                        Origem: {selectedCell.dailyCount} diário · {selectedCell.weeklyReviewCount}{' '}
                        revisão semanal
                      </p>
                      </motion.div>
                    </AnimatePresence>
                  ) : null}
                </>
              )}
            </section>
          )}
        </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
