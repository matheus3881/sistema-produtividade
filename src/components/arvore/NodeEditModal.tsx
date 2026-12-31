'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { createTreeNodeAction, updateTreeNodeAction } from '@/actions/tree';
import { EASE_OUT } from '@/lib/motion';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import {
  ALLOWED_DURATION_MONTHS,
  ALLOWED_DURATION_WEEKS,
  buildActionPhrase,
  calculateTargetUnits,
  formatDurationLabel,
  formatDurationMonthsLabel,
  MAX_MISSION_STEPS,
  MAX_MONTHLY_FREQUENCY,
  MAX_WEEKLY_FREQUENCY,
  MIN_MONTHLY_FREQUENCY,
  MIN_WEEKLY_FREQUENCY,
  type DurationMonths,
  type DurationWeeks,
  type HabitCadenceValue,
  type PillarKeyValue,
} from '@/lib/validators';
import type { TreeNodeItem } from './types';

interface EditableStepDraft {
  id?: string;
  label: string;
  isDone: boolean;
}

export type NodeEditModalState =
  | { mode: 'create'; trackId: string; pillarKey: PillarKeyValue }
  | { mode: 'edit'; node: TreeNodeItem };

interface NodeEditModalProps {
  state: NodeEditModalState | null;
  onClose: () => void;
  onSaved: () => void;
}

export function NodeEditModal({ state, onClose, onSaved }: NodeEditModalProps) {
  const reduce = useReducedMotion();
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'habit' | 'mission'>('habit');
  const [cadence, setCadence] = useState<HabitCadenceValue>('weekly');
  const [weeklyFrequency, setWeeklyFrequency] = useState(3);
  const [durationWeeks, setDurationWeeks] = useState<DurationWeeks>(12);
  const [monthlyFrequency, setMonthlyFrequency] = useState(1);
  const [durationMonths, setDurationMonths] = useState<DurationMonths>(12);
  const [steps, setSteps] = useState<EditableStepDraft[]>([]);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setError(null);
    setNewStepLabel('');

    if (state.mode === 'create') {
      setTitle('');
      setType('habit');
      setCadence('weekly');
      setWeeklyFrequency(3);
      setDurationWeeks(12);
      setMonthlyFrequency(1);
      setDurationMonths(12);
      setSteps([]);
    } else {
      const { node } = state;
      setTitle(node.title);
      setType(node.type);
      setCadence(node.cadence);
      setWeeklyFrequency(node.weeklyFrequency ?? 3);
      setDurationWeeks(
        node.durationWeeks === 12 || node.durationWeeks === 24 || node.durationWeeks === 48
          ? node.durationWeeks
          : 12,
      );
      setMonthlyFrequency(node.monthlyFrequency ?? 1);
      setDurationMonths(
        node.durationMonths === 3 || node.durationMonths === 6 || node.durationMonths === 12
          ? node.durationMonths
          : 12,
      );
      setSteps(
        node.steps
          .filter((s) => !(node.steps.length === 1 && s.isImplicit && !s.isDone))
          .map((s) => ({ id: s.id, label: s.label, isDone: s.isDone })),
      );
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [state, onClose]);

  const pillarKey = state ? (state.mode === 'create' ? state.pillarKey : state.node.pillarKey) : null;
  const pillar = pillarKey ? PILLAR_BY_KEY[pillarKey] : null;
  const minUnits = state?.mode === 'edit' ? state.node.completedUnits : 0;

  const isMonthlyHabit = type === 'habit' && cadence === 'monthly';

  const previewTarget =
    type === 'habit'
      ? isMonthlyHabit
        ? calculateTargetUnits({
            type: 'habit',
            cadence: 'monthly',
            monthlyFrequency,
            durationMonths,
          })
        : calculateTargetUnits({
            type: 'habit',
            cadence: 'weekly',
            weeklyFrequency,
            durationWeeks,
          })
      : calculateTargetUnits({ type: 'mission', stepsCount: steps.length });

  const previewPhrase = buildActionPhrase({
    title,
    type,
    cadence,
    weeklyFrequency: type === 'habit' && !isMonthlyHabit ? weeklyFrequency : null,
    durationWeeks: isMonthlyHabit ? null : durationWeeks,
    monthlyFrequency: isMonthlyHabit ? monthlyFrequency : null,
    durationMonths: isMonthlyHabit ? durationMonths : null,
    stepsCount: type === 'mission' ? steps.length : undefined,
  });

  function handleAddStep() {
    const clean = newStepLabel.trim();
    if (!clean || steps.length >= MAX_MISSION_STEPS) return;
    setSteps((prev) => [...prev, { label: clean, isDone: false }]);
    setNewStepLabel('');
  }

  function handleRemoveStep(index: number) {
    if (steps[index]?.isDone) return;
    setSteps((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state) return;

    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError('O título deve ter pelo menos 2 caracteres.');
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      if (state.mode === 'create') {
        const result = await createTreeNodeAction({
          trackId: state.trackId,
          node:
            type === 'habit'
              ? isMonthlyHabit
                ? {
                    type: 'habit',
                    cadence: 'monthly',
                    title: cleanTitle,
                    monthlyFrequency,
                    durationMonths,
                  }
                : {
                    type: 'habit',
                    cadence: 'weekly',
                    title: cleanTitle,
                    weeklyFrequency,
                    durationWeeks,
                  }
              : {
                  type: 'mission',
                  title: cleanTitle,
                  durationWeeks,
                  steps: steps.map((s) => s.label.trim()).filter(Boolean),
                },
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
      } else {
        const result = await updateTreeNodeAction(
          type === 'habit'
            ? isMonthlyHabit
              ? {
                  type: 'habit',
                  nodeId: state.node.id,
                  cadence: 'monthly',
                  title: cleanTitle,
                  monthlyFrequency,
                  durationMonths,
                }
              : {
                  type: 'habit',
                  nodeId: state.node.id,
                  cadence: 'weekly',
                  title: cleanTitle,
                  weeklyFrequency,
                  durationWeeks,
                }
            : {
                type: 'mission',
                nodeId: state.node.id,
                title: cleanTitle,
                durationWeeks,
                steps: steps.map((s) => ({ id: s.id, label: s.label.trim() })),
              },
        );
        if (!result.ok) {
          setError(result.error);
          return;
        }
      }

      onSaved();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AnimatePresence>
      {state && pillar ? (
        <div
          key="node-edit-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="node-edit-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.form
            onSubmit={(e) => void handleSubmit(e)}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="relative z-10 max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#111114] p-5 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)]"
          >
        <header className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3">
          <div>
            <p className="text-[11px] font-medium" style={{ color: pillar.accentHex }}>
              {pillar.label}
            </p>
            <h2 id="node-edit-modal-title" className="text-base font-semibold text-zinc-100">
              {state.mode === 'create' ? 'Adicionar novo nó na trilha' : 'Editar meta'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="pressable flex min-h-8 min-w-8 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-1.5">
          <label htmlFor="edit-node-title" className="block text-xs font-medium text-slate-300">
            Título curto
          </label>
          <input
            id="edit-node-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
            placeholder="Ex.: Correr 30 min"
            className="input-obsidian min-h-10 w-full rounded-lg px-3 text-sm text-zinc-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">Tipo</span>
            <div className="grid grid-cols-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-base)] p-0.5">
              <button
                type="button"
                disabled={state.mode === 'edit'}
                onClick={() => setType('habit')}
                aria-pressed={type === 'habit'}
                className={`pressable min-h-8 rounded text-xs font-medium disabled:cursor-not-allowed ${
                  type === 'habit'
                    ? 'bg-[var(--bg-elevated)] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Hábito
              </button>
              <button
                type="button"
                disabled={state.mode === 'edit'}
                onClick={() => setType('mission')}
                aria-pressed={type === 'mission'}
                className={`pressable min-h-8 rounded text-xs font-medium disabled:cursor-not-allowed ${
                  type === 'mission'
                    ? 'bg-[var(--bg-elevated)] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Missão
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-node-duration" className="block text-xs font-medium text-slate-300">
              Prazo
            </label>
            {isMonthlyHabit ? (
              <select
                id="edit-node-duration"
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value) as DurationMonths)}
                className="min-h-9 w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 text-sm text-zinc-100 transition-colors focus:border-white/30 focus:outline-none"
              >
                {ALLOWED_DURATION_MONTHS.map((months) => (
                  <option key={months} value={months}>
                    {formatDurationMonthsLabel(months)} ({months} meses)
                  </option>
                ))}
              </select>
            ) : (
              <select
                id="edit-node-duration"
                value={durationWeeks}
                onChange={(e) => setDurationWeeks(Number(e.target.value) as DurationWeeks)}
                className="min-h-9 w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 text-sm text-zinc-100 transition-colors focus:border-white/30 focus:outline-none"
              >
                {ALLOWED_DURATION_WEEKS.map((weeks) => (
                  <option key={weeks} value={weeks}>
                    {formatDurationLabel(weeks)} ({weeks} sem.)
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {type === 'habit' ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-300">Cadência</span>
              <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-base)] p-0.5">
                <button
                  type="button"
                  onClick={() => setCadence('weekly')}
                  aria-pressed={cadence === 'weekly'}
                  className={`pressable min-h-7 rounded px-2.5 text-xs font-medium ${
                    cadence === 'weekly'
                      ? 'bg-[var(--bg-elevated)] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Semanal
                </button>
                <button
                  type="button"
                  onClick={() => setCadence('monthly')}
                  aria-pressed={cadence === 'monthly'}
                  className={`pressable min-h-7 rounded px-2.5 text-xs font-medium ${
                    cadence === 'monthly'
                      ? 'bg-[var(--bg-elevated)] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Mensal
                </button>
              </div>
            </div>

            {isMonthlyHabit ? (
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-300">
                  Frequência mensal ({MIN_MONTHLY_FREQUENCY}–{MAX_MONTHLY_FREQUENCY}x/mês)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[1, 2, 3, 4].map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => setMonthlyFrequency(freq)}
                      aria-pressed={monthlyFrequency === freq}
                      className={`pressable min-h-9 min-w-10 rounded-lg border px-2 text-xs font-semibold tabular-nums ${
                        monthlyFrequency === freq
                          ? 'border-white/35 bg-zinc-100 text-zinc-950'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {freq}x
                    </button>
                  ))}
                  <input
                    type="number"
                    min={MIN_MONTHLY_FREQUENCY}
                    max={MAX_MONTHLY_FREQUENCY}
                    value={monthlyFrequency}
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      const clamped = Number.isFinite(parsed)
                        ? Math.max(
                            MIN_MONTHLY_FREQUENCY,
                            Math.min(MAX_MONTHLY_FREQUENCY, Math.round(parsed)),
                          )
                        : 1;
                      setMonthlyFrequency(clamped);
                    }}
                    aria-label="Frequência mensal personalizada"
                    className="min-h-9 w-16 rounded-lg border border-white/[0.1] bg-[#09090b] px-2 text-center font-mono text-xs font-semibold text-zinc-100 tabular-nums transition-colors focus:border-white/30 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-300">
                  Frequência semanal (1–7x/sem.)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(
                    { length: MAX_WEEKLY_FREQUENCY - MIN_WEEKLY_FREQUENCY + 1 },
                    (_, i) => i + MIN_WEEKLY_FREQUENCY,
                  ).map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => setWeeklyFrequency(freq)}
                      aria-pressed={weeklyFrequency === freq}
                      className={`pressable min-h-9 min-w-10 rounded-lg border px-2 text-xs font-semibold tabular-nums ${
                        weeklyFrequency === freq
                          ? 'border-white/35 bg-zinc-100 text-zinc-950'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {freq}x
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Sub-etapas (0–5)</span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {steps.length === 0 ? '1/1 implícita' : `${steps.length}/${MAX_MISSION_STEPS}`}
              </span>
            </div>

            {steps.length > 0 ? (
              <ul className="space-y-1.5">
                {steps.map((step, idx) => (
                  <li
                    key={step.id ?? `new-${idx}`}
                    className="flex items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1.5 text-xs"
                  >
                    <input
                      type="text"
                      value={step.label}
                      maxLength={120}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item,
                          ),
                        )
                      }
                      className="min-w-0 flex-1 bg-transparent text-slate-100 focus:outline-none"
                    />
                    {step.isDone ? (
                      <span className="shrink-0 text-[10px] text-emerald-300">Concluída</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRemoveStep(idx)}
                        aria-label={`Remover etapa ${idx + 1}`}
                        className="pressable rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}

            {steps.length < MAX_MISSION_STEPS ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStepLabel}
                  onChange={(e) => setNewStepLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddStep();
                    }
                  }}
                  maxLength={120}
                  placeholder="Nova sub-etapa..."
                  className="min-h-9 flex-1 rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-white/30 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddStep}
                  disabled={!newStepLabel.trim()}
                  className="btn-secondary inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Etapa
                </button>
              </div>
            ) : null}
          </div>
        )}

        <div className="space-y-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3 text-xs">
          <p className="text-slate-300">{previewPhrase}</p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            Meta resultante: <strong className="text-slate-200">{previewTarget} XP</strong>
            {minUnits > 0 ? ` (XP já acumulado: ${minUnits})` : ''}
          </p>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="btn-secondary min-h-9 rounded-lg px-4 text-xs font-medium"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="btn-primary inline-flex min-h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            {state.mode === 'create' ? 'Adicionar nó' : 'Salvar alterações'}
          </button>
        </div>
          </motion.form>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
