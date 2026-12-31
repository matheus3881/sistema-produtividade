'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { MAX_ACTIVE_PILLARS, MIN_ACTIVE_PILLARS, PILLAR_KEYS, type PillarKeyValue } from '@/lib/validators';
import { BrainDumpStep } from './BrainDumpStep';
import { NodesBuilderStep } from './NodesBuilderStep';
import { PillarsStep } from './PillarsStep';
import type {
  DraftNodeConfig,
  InitialBrainDumpItem,
  InitialTrackState,
  SetupStepNumber,
} from './types';

interface SetupWizardProps {
  initialItems: InitialBrainDumpItem[];
  initialTracks: InitialTrackState[];
}

function createEmptyNodesMap(): Record<PillarKeyValue, DraftNodeConfig[]> {
  return Object.fromEntries(PILLAR_KEYS.map((key) => [key, []])) as unknown as Record<
    PillarKeyValue,
    DraftNodeConfig[]
  >;
}

function createInitialMaxActiveMap(tracks: InitialTrackState[]): Record<PillarKeyValue, 1 | 2> {
  const map = Object.fromEntries(PILLAR_KEYS.map((key) => [key, 1])) as Record<
    PillarKeyValue,
    1 | 2
  >;
  for (const track of tracks) {
    map[track.pillarKey] = track.maxActiveNodes;
  }
  return map;
}

const STEP_META: readonly { number: SetupStepNumber; label: string }[] = [
  { number: 1, label: 'Brain Dump' },
  { number: 2, label: 'Pilares' },
  { number: 3, label: 'Trilhas & Ativação' },
];

export function SetupWizard({ initialItems, initialTracks }: SetupWizardProps) {
  const initialActivePillars = initialTracks.filter((t) => t.isActive).map((t) => t.pillarKey);
  const hasValidInitialPillars =
    initialActivePillars.length >= MIN_ACTIVE_PILLARS &&
    initialActivePillars.length <= MAX_ACTIVE_PILLARS;

  const [step, setStep] = useState<SetupStepNumber>(
    initialItems.length >= MIN_ACTIVE_PILLARS && hasValidInitialPillars ? 3 : 1,
  );
  const [items, setItems] = useState<InitialBrainDumpItem[]>(initialItems);
  const [activePillars, setActivePillars] = useState<PillarKeyValue[]>(initialActivePillars);
  const [nodesByPillar, setNodesByPillar] = useState<Record<PillarKeyValue, DraftNodeConfig[]>>(
    createEmptyNodesMap,
  );
  const [maxActiveByPillar, setMaxActiveByPillar] = useState<Record<PillarKeyValue, 1 | 2>>(() =>
    createInitialMaxActiveMap(initialTracks),
  );

  function handleItemsChange(nextItems: InitialBrainDumpItem[]) {
    setItems(nextItems);
    const validIds = new Set(nextItems.map((i) => i.id));
    const itemContentById = new Map(nextItems.map((i) => [i.id, i.content]));

    setNodesByPillar((prev) => {
      const next = { ...prev };
      for (const pillarKey of PILLAR_KEYS) {
        next[pillarKey] = prev[pillarKey]
          .filter((node) => !node.brainDumpItemId || validIds.has(node.brainDumpItemId))
          .map((node) => {
            if (!node.brainDumpItemId) return node;
            const latestContent = itemContentById.get(node.brainDumpItemId);
            // Mantém o título atualizado apenas se ainda não tiver sido customizado.
            const prevItem = items.find((i) => i.id === node.brainDumpItemId);
            if (latestContent && prevItem && node.title === prevItem.content) {
              return { ...node, title: latestContent };
            }
            return node;
          });
      }
      return next;
    });

    setMaxActiveByPillar((prev) => {
      const next = { ...prev };
      for (const pillarKey of PILLAR_KEYS) {
        const remainingCount = (nodesByPillar[pillarKey] ?? []).filter(
          (node) => !node.brainDumpItemId || validIds.has(node.brainDumpItemId),
        ).length;
        if (remainingCount < 2) next[pillarKey] = 1;
      }
      return next;
    });
  }

  function handlePillarsSaved(nextActive: PillarKeyValue[]) {
    const activeSet = new Set(nextActive);
    setActivePillars(nextActive);
    setNodesByPillar((prev) => {
      const next = { ...prev };
      for (const pillarKey of PILLAR_KEYS) {
        if (!activeSet.has(pillarKey)) next[pillarKey] = [];
      }
      return next;
    });
    setMaxActiveByPillar((prev) => {
      const next = { ...prev };
      for (const pillarKey of PILLAR_KEYS) {
        if (!activeSet.has(pillarKey)) next[pillarKey] = 1;
      }
      return next;
    });
    setStep(3);
  }

  function handleAssignItem(item: InitialBrainDumpItem, pillarKey: PillarKeyValue) {
    const newNode: DraftNodeConfig = {
      localId: `node-${item.id}`,
      brainDumpItemId: item.id,
      pillarKey,
      title: item.content,
      type: 'habit',
      cadence: 'weekly',
      weeklyFrequency: 3,
      durationWeeks: 12,
      monthlyFrequency: 1,
      durationMonths: 12,
      steps: [],
    };
    setNodesByPillar((prev) => ({
      ...prev,
      [pillarKey]: [...prev[pillarKey], newNode],
    }));
  }

  function handleUnassignNode(pillarKey: PillarKeyValue, localId: string) {
    setNodesByPillar((prev) => {
      const updated = prev[pillarKey].filter((node) => node.localId !== localId);
      if (updated.length < 2) {
        setMaxActiveByPillar((m) => ({ ...m, [pillarKey]: 1 }));
      }
      return { ...prev, [pillarKey]: updated };
    });
  }

  function handleMoveNode(pillarKey: PillarKeyValue, localId: string, direction: 'up' | 'down') {
    setNodesByPillar((prev) => {
      const list = [...prev[pillarKey]];
      const index = list.findIndex((node) => node.localId === localId);
      if (index === -1) return prev;
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= list.length) return prev;
      [list[index], list[targetIndex]] = [list[targetIndex], list[index]];
      return { ...prev, [pillarKey]: list };
    });
  }

  function handleUpdateNode(
    pillarKey: PillarKeyValue,
    localId: string,
    patch: Partial<DraftNodeConfig>,
  ) {
    setNodesByPillar((prev) => ({
      ...prev,
      [pillarKey]: prev[pillarKey].map((node) =>
        node.localId === localId ? { ...node, ...patch } : node,
      ),
    }));
  }

  function handleSetMaxActive(pillarKey: PillarKeyValue, value: 1 | 2) {
    setMaxActiveByPillar((prev) => ({ ...prev, [pillarKey]: value }));
  }

  function canNavigateTo(target: SetupStepNumber): boolean {
    if (target === 1) return true;
    if (target === 2) return items.length >= MIN_ACTIVE_PILLARS;
    return (
      items.length >= MIN_ACTIVE_PILLARS &&
      activePillars.length >= MIN_ACTIVE_PILLARS &&
      activePillars.length <= MAX_ACTIVE_PILLARS
    );
  }

  return (
    <div className="space-y-6">
      {/* Stepper superior */}
      <nav aria-label="Etapas do Setup" className="grid grid-cols-3 gap-2">
        {STEP_META.map((meta) => {
          const isCurrent = step === meta.number;
          const isDone = step > meta.number;
          const navigable = canNavigateTo(meta.number);

          return (
            <button
              key={meta.number}
              type="button"
              onClick={() => navigable && setStep(meta.number)}
              disabled={!navigable}
              aria-current={isCurrent ? 'step' : undefined}
              className={`pressable flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25 disabled:cursor-not-allowed disabled:opacity-40 ${
                isCurrent
                  ? 'border-white/25 bg-[#18181c] text-zinc-100'
                  : isDone
                    ? 'border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-200 hover:bg-emerald-400/[0.12]'
                    : 'border-white/[0.08] bg-[#111114] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums ${
                  isCurrent
                    ? 'bg-zinc-100 text-zinc-950'
                    : isDone
                      ? 'bg-emerald-400 text-zinc-950'
                      : 'bg-white/[0.06] text-zinc-400'
                }`}
              >
                {isDone ? <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" /> : meta.number}
              </span>
              <span className="truncate text-xs font-medium sm:text-sm">{meta.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Conteúdo da etapa ativa */}
      <div className="surface-card rounded-xl p-4 sm:p-6">
        {step === 1 ? (
          <BrainDumpStep
            items={items}
            onItemsChange={handleItemsChange}
            onNext={() => setStep(2)}
          />
        ) : step === 2 ? (
          <PillarsStep
            selectedPillars={activePillars}
            onSaved={handlePillarsSaved}
            onBack={() => setStep(1)}
          />
        ) : (
          <NodesBuilderStep
            brainDumpItems={items}
            activePillars={activePillars}
            nodesByPillar={nodesByPillar}
            maxActiveByPillar={maxActiveByPillar}
            onAssignItem={handleAssignItem}
            onUnassignNode={handleUnassignNode}
            onMoveNode={handleMoveNode}
            onUpdateNode={handleUpdateNode}
            onSetMaxActive={handleSetMaxActive}
            onBack={() => setStep(2)}
          />
        )}
      </div>
    </div>
  );
}
