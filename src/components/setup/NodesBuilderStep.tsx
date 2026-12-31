'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Loader2,
  Lock,
  Plus,
  Rocket,
  Trash2,
  Undo2,
  Zap,
} from 'lucide-react';
import { completeSetupAction } from '@/actions/setup';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import {
  ALLOWED_DURATION_MONTHS,
  ALLOWED_DURATION_WEEKS,
  buildActionPhrase,
  calculateTargetUnits,
  formatDurationLabel,
  formatDurationMonthsLabel,
  MAX_GLOBAL_ACTIVE_NODES,
  MAX_MISSION_STEPS,
  MAX_MONTHLY_FREQUENCY,
  MAX_WEEKLY_FREQUENCY,
  MIN_MONTHLY_FREQUENCY,
  MIN_WEEKLY_FREQUENCY,
  type DurationMonths,
  type DurationWeeks,
  type PillarKeyValue,
} from '@/lib/validators';
import type { DraftNodeConfig, InitialBrainDumpItem } from './types';

interface NodesBuilderStepProps {
  brainDumpItems: InitialBrainDumpItem[];
  activePillars: PillarKeyValue[];
  nodesByPillar: Record<PillarKeyValue, DraftNodeConfig[]>;
  maxActiveByPillar: Record<PillarKeyValue, 1 | 2>;
  onAssignItem: (item: InitialBrainDumpItem, pillarKey: PillarKeyValue) => void;
  onUnassignNode: (pillarKey: PillarKeyValue, localId: string) => void;
  onMoveNode: (pillarKey: PillarKeyValue, localId: string, direction: 'up' | 'down') => void;
  onUpdateNode: (
    pillarKey: PillarKeyValue,
    localId: string,
    patch: Partial<DraftNodeConfig>,
  ) => void;
  onSetMaxActive: (pillarKey: PillarKeyValue, value: 1 | 2) => void;
  onBack: () => void;
}

export function NodesBuilderStep({
  brainDumpItems,
  activePillars,
  nodesByPillar,
  maxActiveByPillar,
  onAssignItem,
  onUnassignNode,
  onMoveNode,
  onUpdateNode,
  onSetMaxActive,
  onBack,
}: NodesBuilderStepProps) {
  const router = useRouter();
  const [stepInputs, setStepInputs] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assignedItemIds = new Set<string>();
  let totalNodes = 0;
  let totalInitialActive = 0;

  for (const pillarKey of activePillars) {
    const list = nodesByPillar[pillarKey] ?? [];
    totalNodes += list.length;
    totalInitialActive += Math.min(maxActiveByPillar[pillarKey] ?? 1, list.length);
    for (const node of list) {
      if (node.brainDumpItemId) assignedItemIds.add(node.brainDumpItemId);
    }
  }

  const totalLocked = Math.max(0, totalNodes - totalInitialActive);
  const unassignedItems = brainDumpItems.filter((item) => !assignedItemIds.has(item.id));
  const emptyPillars = activePillars.filter(
    (pillarKey) => (nodesByPillar[pillarKey]?.length ?? 0) === 0,
  );
  const overGlobalCap = totalInitialActive > MAX_GLOBAL_ACTIVE_NODES;

  function handleAddMissionStep(pillarKey: PillarKeyValue, node: DraftNodeConfig) {
    const raw = (stepInputs[node.localId] ?? '').trim();
    if (!raw || node.steps.length >= MAX_MISSION_STEPS) return;

    onUpdateNode(pillarKey, node.localId, { steps: [...node.steps, raw] });
    setStepInputs((prev) => ({ ...prev, [node.localId]: '' }));
  }

  function handleRemoveMissionStep(pillarKey: PillarKeyValue, node: DraftNodeConfig, index: number) {
    onUpdateNode(pillarKey, node.localId, {
      steps: node.steps.filter((_, i) => i !== index),
    });
  }

  async function handleActivateTree() {
    setError(null);

    if (emptyPillars.length > 0) {
      const names = emptyPillars.map((k) => PILLAR_BY_KEY[k].shortLabel).join(', ');
      setError(`Toda trilha ativa precisa de pelo menos 1 nó. Adicione um item em: ${names}.`);
      return;
    }

    if (overGlobalCap) {
      setError(
        `Regra 5/25: o total global de nós ativos iniciais (${totalInitialActive}) não pode passar de ${MAX_GLOBAL_ACTIVE_NODES}.`,
      );
      return;
    }

    const payload = {
      tracks: activePillars.map((pillarKey) => {
        const list = nodesByPillar[pillarKey] ?? [];
        const maxActiveNodes = list.length >= 2 && maxActiveByPillar[pillarKey] === 2 ? 2 : 1;

        return {
          pillarKey,
          maxActiveNodes,
          nodes: list.map((node) => {
            if (node.type === 'habit') {
              if (node.cadence === 'monthly') {
                return {
                  type: 'habit' as const,
                  cadence: 'monthly' as const,
                  title: node.title.trim(),
                  brainDumpItemId: node.brainDumpItemId,
                  monthlyFrequency: node.monthlyFrequency,
                  durationMonths: node.durationMonths,
                };
              }
              return {
                type: 'habit' as const,
                cadence: 'weekly' as const,
                title: node.title.trim(),
                brainDumpItemId: node.brainDumpItemId,
                weeklyFrequency: node.weeklyFrequency,
                durationWeeks: node.durationWeeks,
              };
            }
            return {
              type: 'mission' as const,
              title: node.title.trim(),
              brainDumpItemId: node.brainDumpItemId,
              durationWeeks: node.durationWeeks,
              steps: node.steps.map((s) => s.trim()).filter(Boolean),
            };
          }),
        };
      }),
    };

    setIsSubmitting(true);
    try {
      const result = await completeSetupAction(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      router.push('/hoje');
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-slate-100">Monte suas trilhas lineares</h2>
        <p className="text-sm text-slate-400">
          Puxe suas ideias para cada pilar, defina a ordem e configure cada nó no formato de frase de ação.
        </p>
      </div>

      {/* Resumo de foco (Regra 5/25) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#09090b] p-3">
          <p className="text-[11px] text-zinc-500">Pilares ativos</p>
          <p className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            {activePillars.length}
          </p>
        </div>
        <div
          className={`rounded-xl border p-3 ${
            overGlobalCap
              ? 'border-rose-500/35 bg-rose-500/10'
              : 'border-white/[0.12] bg-white/[0.04]'
          }`}
        >
          <p className="text-[11px] text-zinc-400">Ativos iniciais (5/25)</p>
          <p className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            {totalInitialActive}/{MAX_GLOBAL_ACTIVE_NODES}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#09090b] p-3">
          <p className="text-[11px] text-zinc-500">Na fila</p>
          <p className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            {totalLocked}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#09090b] p-3">
          <p className="text-[11px] text-zinc-500">Sem trilha</p>
          <p className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            {unassignedItems.length}
          </p>
        </div>
      </div>

      {/* Painel de itens do Brain Dump ainda não atribuídos */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">
            Ideias do Brain Dump disponíveis ({unassignedItems.length})
          </h3>
          {unassignedItems.length > 0 ? (
            <span className="text-[11px] text-slate-500">
              Itens não puxados ficam arquivados ao ativar a árvore.
            </span>
          ) : null}
        </div>

        {unassignedItems.length === 0 ? (
          <p className="text-xs text-slate-400">
            Todas as ideias já foram distribuídas nas trilhas abaixo.
          </p>
        ) : (
          <ul className="space-y-2">
            {unassignedItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 md:flex-row md:items-center md:justify-between"
              >
                <span className="min-w-0 break-words text-sm text-slate-100">{item.content}</span>
                <div className="flex flex-wrap gap-1.5">
                  {activePillars.map((pillarKey) => {
                    const pillar = PILLAR_BY_KEY[pillarKey];
                    return (
                      <button
                        key={pillarKey}
                        type="button"
                        onClick={() => onAssignItem(item, pillarKey)}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-slate-400 hover:bg-[var(--bg-elevated)]"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: pillar.accentHex }}
                          aria-hidden="true"
                        />
                        + {pillar.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Trilhas Ativas */}
      <div className="space-y-5">
        {activePillars.map((pillarKey) => {
          const pillar = PILLAR_BY_KEY[pillarKey];
          const nodes = nodesByPillar[pillarKey] ?? [];
          const currentMax = maxActiveByPillar[pillarKey] ?? 1;
          const canActivateTwo =
            nodes.length >= 2 && (currentMax === 2 || totalInitialActive < MAX_GLOBAL_ACTIVE_NODES);

          let twoDisabledReason = '';
          if (nodes.length < 2) {
            twoDisabledReason = 'Adicione ao menos 2 nós nesta trilha';
          } else if (currentMax === 1 && totalInitialActive >= MAX_GLOBAL_ACTIVE_NODES) {
            twoDisabledReason = 'Teto global de 5 nós ativos atingido (Regra 5/25)';
          }

          return (
            <section
              key={pillarKey}
              className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090b]"
            >
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#111114] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: pillar.accentHex }}
                  />
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#09090b]">
                    <PillarIcon icon={pillar.icon} className="h-4 w-4" color={pillar.accentHex} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">{pillar.label}</h3>
                    <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {nodes.length} {nodes.length === 1 ? 'nó' : 'nós'} na trilha
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-zinc-400">Ativos iniciais:</span>
                  <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#09090b] p-0.5">
                    <button
                      type="button"
                      onClick={() => onSetMaxActive(pillarKey, 1)}
                      aria-pressed={currentMax === 1}
                      className={`pressable min-h-7 min-w-8 rounded-md px-2 text-xs font-semibold tabular-nums ${
                        currentMax === 1
                          ? 'bg-zinc-200 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      1
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetMaxActive(pillarKey, 2)}
                      disabled={!canActivateTwo}
                      title={twoDisabledReason || 'Ativar os 2 primeiros nós desta trilha'}
                      aria-pressed={currentMax === 2}
                      className={`pressable min-h-7 min-w-8 rounded-md px-2 text-xs font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-40 ${
                        currentMax === 2
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      2
                    </button>
                  </div>
                </div>
              </header>

              <div className="space-y-3 p-4">
                {nodes.length === 0 ? (
                  <p className="rounded-md border border-dashed border-[var(--border-subtle)] px-4 py-6 text-center text-xs text-slate-500">
                    Nenhum nó ainda. Clique em <strong className="text-slate-300">+ {pillar.shortLabel}</strong> em uma ideia acima para puxá-la para cá.
                  </p>
                ) : (
                  nodes.map((node, idx) => {
                    const position = idx + 1;
                    const isInitiallyActive = position <= currentMax;
                    const isMonthlyHabit = node.type === 'habit' && node.cadence === 'monthly';
                    const targetUnits =
                      node.type === 'habit'
                        ? isMonthlyHabit
                          ? calculateTargetUnits({
                              type: 'habit',
                              cadence: 'monthly',
                              monthlyFrequency: node.monthlyFrequency,
                              durationMonths: node.durationMonths,
                            })
                          : calculateTargetUnits({
                              type: 'habit',
                              cadence: 'weekly',
                              weeklyFrequency: node.weeklyFrequency,
                              durationWeeks: node.durationWeeks,
                            })
                        : calculateTargetUnits({
                            type: 'mission',
                            stepsCount: node.steps.length,
                          });
                    const actionPhrase = buildActionPhrase({
                      title: node.title,
                      type: node.type,
                      cadence: node.cadence,
                      weeklyFrequency:
                        node.type === 'habit' && !isMonthlyHabit ? node.weeklyFrequency : null,
                      durationWeeks: isMonthlyHabit ? null : node.durationWeeks,
                      monthlyFrequency: isMonthlyHabit ? node.monthlyFrequency : null,
                      durationMonths: isMonthlyHabit ? node.durationMonths : null,
                      stepsCount: node.type === 'mission' ? node.steps.length : undefined,
                    });

                    return (
                      <article
                        key={node.localId}
                        className={`rounded-md border p-3.5 ${
                          isInitiallyActive
                            ? 'bg-[var(--bg-surface)]'
                            : 'border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/55'
                        }`}
                        style={isInitiallyActive ? { borderColor: `${pillar.accentHex}88` } : undefined}
                      >
                        {/* Cabeçalho do nó */}
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {isInitiallyActive ? (
                              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
                                <Zap className="h-3 w-3" aria-hidden="true" />
                                ATIVO #{position}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2 py-0.5 text-[10px] font-semibold text-slate-400 tabular-nums">
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                FILA #{position}
                              </span>
                            )}

                            <span className="rounded bg-[var(--bg-base)] px-2 py-0.5 text-[11px] font-medium text-slate-300 tabular-nums">
                              Meta: {targetUnits} XP
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onMoveNode(pillarKey, node.localId, 'up')}
                              disabled={idx === 0}
                              aria-label={`Subir posição de ${node.title}`}
                              className="flex min-h-8 min-w-8 items-center justify-center rounded border border-[var(--border-subtle)] text-slate-400 transition-colors hover:bg-[var(--bg-elevated)] hover:text-slate-100 disabled:opacity-35"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveNode(pillarKey, node.localId, 'down')}
                              disabled={idx === nodes.length - 1}
                              aria-label={`Descer posição de ${node.title}`}
                              className="flex min-h-8 min-w-8 items-center justify-center rounded border border-[var(--border-subtle)] text-slate-400 transition-colors hover:bg-[var(--bg-elevated)] hover:text-slate-100 disabled:opacity-35"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onUnassignNode(pillarKey, node.localId)}
                              aria-label={`Devolver ${node.title} ao Brain Dump`}
                              title="Devolver ao Brain Dump"
                              className="flex min-h-8 min-w-8 items-center justify-center rounded border border-[var(--border-subtle)] text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                            >
                              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Campos editáveis */}
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                          <div className="space-y-1 md:col-span-6">
                            <label
                              htmlFor={`title-${node.localId}`}
                              className="block text-[11px] font-medium text-slate-400"
                            >
                              Título curto (nó / tela Hoje)
                            </label>
                            <input
                              id={`title-${node.localId}`}
                              type="text"
                              value={node.title}
                              maxLength={120}
                              onChange={(e) =>
                                onUpdateNode(pillarKey, node.localId, { title: e.target.value })
                              }
                              className="min-h-9 w-full rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 text-sm text-zinc-100 transition-colors focus:border-white/30 focus:outline-none"
                            />
                          </div>

                          <div className="space-y-1 md:col-span-3">
                            <span className="block text-[11px] font-medium text-slate-400">
                              Tipo de nó
                            </span>
                            <div className="grid grid-cols-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-base)] p-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateNode(pillarKey, node.localId, { type: 'habit' })
                                }
                                aria-pressed={node.type === 'habit'}
                                className={`min-h-8 rounded text-xs font-medium transition-colors ${
                                  node.type === 'habit'
                                    ? 'bg-[var(--bg-elevated)] text-slate-100'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                Hábito
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateNode(pillarKey, node.localId, { type: 'mission' })
                                }
                                aria-pressed={node.type === 'mission'}
                                className={`min-h-8 rounded text-xs font-medium transition-colors ${
                                  node.type === 'mission'
                                    ? 'bg-[var(--bg-elevated)] text-slate-100'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                Missão
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1 md:col-span-3">
                            <label
                              htmlFor={`duration-${node.localId}`}
                              className="block text-[11px] font-medium text-slate-400"
                            >
                              Prazo
                            </label>
                            {isMonthlyHabit ? (
                              <select
                                id={`duration-${node.localId}`}
                                value={node.durationMonths}
                                onChange={(e) =>
                                  onUpdateNode(pillarKey, node.localId, {
                                    durationMonths: Number(e.target.value) as DurationMonths,
                                  })
                                }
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
                                id={`duration-${node.localId}`}
                                value={node.durationWeeks}
                                onChange={(e) =>
                                  onUpdateNode(pillarKey, node.localId, {
                                    durationWeeks: Number(e.target.value) as DurationWeeks,
                                  })
                                }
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

                        {/* Configuração específica por tipo */}
                        {node.type === 'habit' ? (
                          <div className="mt-3 space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-medium text-slate-400">
                                Frequência:
                              </span>
                              <div className="inline-flex rounded border border-[var(--border-subtle)] bg-[var(--bg-base)] p-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateNode(pillarKey, node.localId, { cadence: 'weekly' })
                                  }
                                  aria-pressed={node.cadence === 'weekly'}
                                  className={`min-h-7 rounded px-2.5 text-[11px] font-medium transition-colors ${
                                    node.cadence === 'weekly'
                                      ? 'bg-[var(--bg-elevated)] text-slate-100'
                                      : 'text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  Semanal
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateNode(pillarKey, node.localId, { cadence: 'monthly' })
                                  }
                                  aria-pressed={node.cadence === 'monthly'}
                                  className={`min-h-7 rounded px-2.5 text-[11px] font-medium transition-colors ${
                                    node.cadence === 'monthly'
                                      ? 'bg-[var(--bg-elevated)] text-slate-100'
                                      : 'text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  Mensal
                                </button>
                              </div>
                            </div>

                            {isMonthlyHabit ? (
                              <div className="space-y-1.5">
                                <span className="block text-[11px] font-medium text-slate-400">
                                  Vezes por mês ({MIN_MONTHLY_FREQUENCY}–{MAX_MONTHLY_FREQUENCY}x/mês)
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {[1, 2, 3, 4].map((freq) => (
                                    <button
                                      key={freq}
                                      type="button"
                                      onClick={() =>
                                        onUpdateNode(pillarKey, node.localId, {
                                          monthlyFrequency: freq,
                                        })
                                      }
                                      aria-pressed={node.monthlyFrequency === freq}
                                      className={`min-h-9 min-w-10 rounded border px-2 text-xs font-semibold tabular-nums transition-colors ${
                                        node.monthlyFrequency === freq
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
                                    value={node.monthlyFrequency}
                                    onChange={(e) => {
                                      const parsed = Number(e.target.value);
                                      const clamped = Number.isFinite(parsed)
                                        ? Math.max(
                                            MIN_MONTHLY_FREQUENCY,
                                            Math.min(MAX_MONTHLY_FREQUENCY, Math.round(parsed)),
                                          )
                                        : 1;
                                      onUpdateNode(pillarKey, node.localId, {
                                        monthlyFrequency: clamped,
                                      });
                                    }}
                                    aria-label="Frequência mensal personalizada"
                                    className="min-h-9 w-16 rounded-lg border border-white/[0.1] bg-[#09090b] px-2 text-center font-mono text-xs font-semibold text-zinc-100 tabular-nums transition-colors focus:border-white/30 focus:outline-none"
                                  />
                                  <span className="ml-auto self-center text-[11px] text-slate-400 tabular-nums">
                                    {node.monthlyFrequency} × {node.durationMonths} meses ={' '}
                                    <strong className="text-slate-200">{targetUnits} XP</strong>
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <span className="block text-[11px] font-medium text-slate-400">
                                  Frequência semanal (1–7x/semana)
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {Array.from(
                                    { length: MAX_WEEKLY_FREQUENCY - MIN_WEEKLY_FREQUENCY + 1 },
                                    (_, i) => i + MIN_WEEKLY_FREQUENCY,
                                  ).map((freq) => (
                                    <button
                                      key={freq}
                                      type="button"
                                      onClick={() =>
                                        onUpdateNode(pillarKey, node.localId, {
                                          weeklyFrequency: freq,
                                        })
                                      }
                                      aria-pressed={node.weeklyFrequency === freq}
                                      className={`min-h-9 min-w-10 rounded border px-2 text-xs font-semibold tabular-nums transition-colors ${
                                        node.weeklyFrequency === freq
                                          ? 'border-white/35 bg-zinc-100 text-zinc-950'
                                          : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-slate-400 hover:text-slate-200'
                                      }`}
                                    >
                                      {freq}x
                                    </button>
                                  ))}
                                  <span className="ml-auto self-center text-[11px] text-slate-400 tabular-nums">
                                    {node.weeklyFrequency} × {node.durationWeeks} sem. ={' '}
                                    <strong className="text-slate-200">{targetUnits} XP</strong>
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="mt-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-slate-400">
                                Sub-etapas opcionais (0 a {MAX_MISSION_STEPS})
                              </span>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {node.steps.length === 0
                                  ? 'Sem etapas = 1/1 (etapa implícita)'
                                  : `${node.steps.length} / ${MAX_MISSION_STEPS} etapas`}
                              </span>
                            </div>

                            {node.steps.length > 0 ? (
                              <ul className="space-y-1.5">
                                {node.steps.map((step, stepIdx) => (
                                  <li
                                    key={`${node.localId}-step-${stepIdx}`}
                                    className="flex items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1.5 text-xs text-slate-200"
                                  >
                                    <span className="text-slate-500 tabular-nums">
                                      {stepIdx + 1}.
                                    </span>
                                    <span className="min-w-0 flex-1 break-words">{step}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveMissionStep(pillarKey, node, stepIdx)
                                      }
                                      aria-label={`Remover sub-etapa ${stepIdx + 1}`}
                                      className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : null}

                            {node.steps.length < MAX_MISSION_STEPS ? (
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={stepInputs[node.localId] ?? ''}
                                  onChange={(e) =>
                                    setStepInputs((prev) => ({
                                      ...prev,
                                      [node.localId]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddMissionStep(pillarKey, node);
                                    }
                                  }}
                                  maxLength={120}
                                  placeholder="Ex.: Pesquisar opções, Comprar equipamento..."
                                  aria-label="Adicionar sub-etapa"
                                  className="min-h-9 flex-1 rounded-lg border border-white/[0.1] bg-[#09090b] px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-white/30 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddMissionStep(pillarKey, node)}
                                  disabled={(stepInputs[node.localId] ?? '').trim().length === 0}
                                  className="inline-flex min-h-9 items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-45"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Etapa
                                </button>
                              </div>
                            ) : null}
                          </div>
                        )}

                        {/* Preview da Frase de Ação */}
                        <p className="mt-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs text-slate-300">
                          <span className="mr-1.5 font-semibold text-slate-500 uppercase">
                            Frase:
                          </span>
                          {actionPhrase}
                        </p>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="pressable flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-transparent px-4 text-sm font-medium text-zinc-300 hover:bg-white/[0.04] hover:text-zinc-100 disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar aos Pilares
        </button>

        <button
          type="button"
          onClick={() => void handleActivateTree()}
          disabled={isSubmitting || emptyPillars.length > 0 || overGlobalCap}
          className="pressable flex min-h-11 items-center justify-center gap-2 rounded-lg bg-zinc-100 px-6 text-sm font-semibold text-zinc-950 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Ativando árvore...
            </>
          ) : (
            <>
              <Rocket className="h-4 w-4" aria-hidden="true" />
              Ativar Árvore
            </>
          )}
        </button>
      </div>
    </div>
  );
}
