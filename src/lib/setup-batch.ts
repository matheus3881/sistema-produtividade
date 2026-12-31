import {
  buildActionPhrase,
  calculateTargetUnits,
  type DurationMonths,
  type DurationWeeks,
  type HabitCadenceValue,
  type PillarKeyValue,
  type SetupTrackInput,
} from '@/lib/validators';

export interface DbTrackRef {
  id: string;
  pillarKey: PillarKeyValue;
}

export interface BatchNodeCreateInput {
  id: string;
  trackId: string;
  position: number;
  title: string;
  actionPhrase: string;
  type: 'habit' | 'mission';
  cadence: HabitCadenceValue;
  weeklyFrequency: number | null;
  durationWeeks: DurationWeeks | null;
  monthlyFrequency: number | null;
  durationMonths: DurationMonths | null;
  targetUnits: number;
  completedUnits: number;
  status: 'active' | 'locked';
  activatedAt: Date | null;
  masteredAt: null;
}

export interface BatchNodeStepCreateInput {
  nodeId: string;
  label: string;
  isDone: boolean;
  isImplicit: boolean;
  position: number;
}

export interface BatchBrainDumpLink {
  brainDumpItemId: string;
  nodeId: string;
  pillarKey: PillarKeyValue;
}

export interface SetupBatchData {
  inactiveTrackIds: string[];
  activeTrackIdsMax1: string[];
  activeTrackIdsMax2: string[];
  nodesToCreate: BatchNodeCreateInput[];
  stepsToCreate: BatchNodeStepCreateInput[];
  brainDumpLinks: BatchBrainDumpLink[];
  summary: {
    activeTracksCount: number;
    activeNodesCount: number;
    lockedNodesCount: number;
  };
}

/**
 * Monta os payloads planos do setup em memória (com IDs de nó pré-gerados),
 * permitindo persistir tudo em operações em lote O(1) dentro da transação.
 */
export function buildSetupBatchData(
  activeTrackInputs: SetupTrackInput[],
  dbTracks: DbTrackRef[],
  now: Date,
  generateId: () => string = () => globalThis.crypto.randomUUID(),
): SetupBatchData {
  const activeByPillar = new Map(activeTrackInputs.map((track) => [track.pillarKey, track]));

  const inactiveTrackIds: string[] = [];
  const activeTrackIdsMax1: string[] = [];
  const activeTrackIdsMax2: string[] = [];
  const nodesToCreate: BatchNodeCreateInput[] = [];
  const stepsToCreate: BatchNodeStepCreateInput[] = [];
  const brainDumpLinks: BatchBrainDumpLink[] = [];

  let activeNodesCount = 0;
  let lockedNodesCount = 0;

  for (const dbTrack of dbTracks) {
    const input = activeByPillar.get(dbTrack.pillarKey);

    if (!input) {
      inactiveTrackIds.push(dbTrack.id);
      continue;
    }

    if (input.maxActiveNodes === 2) {
      activeTrackIdsMax2.push(dbTrack.id);
    } else {
      activeTrackIdsMax1.push(dbTrack.id);
    }

    for (let idx = 0; idx < input.nodes.length; idx += 1) {
      const nodeInput = input.nodes[idx];
      const position = idx + 1;
      const isInitiallyActive = position <= input.maxActiveNodes;
      const nodeId = generateId();

      const isMonthlyHabit = nodeInput.type === 'habit' && nodeInput.cadence === 'monthly';
      const cadence: HabitCadenceValue =
        nodeInput.type === 'habit' ? nodeInput.cadence : 'weekly';
      const weeklyFrequency =
        nodeInput.type === 'habit' && !isMonthlyHabit ? (nodeInput.weeklyFrequency ?? 1) : null;
      const durationWeeks: DurationWeeks | null =
        nodeInput.type === 'habit' && isMonthlyHabit ? null : (nodeInput.durationWeeks ?? 12);
      const monthlyFrequency =
        isMonthlyHabit ? (nodeInput.monthlyFrequency ?? 1) : null;
      const durationMonths: DurationMonths | null =
        isMonthlyHabit ? (nodeInput.durationMonths ?? 12) : null;

      const targetUnits =
        nodeInput.type === 'habit'
          ? isMonthlyHabit
            ? calculateTargetUnits({
                type: 'habit',
                cadence: 'monthly',
                monthlyFrequency: monthlyFrequency ?? 1,
                durationMonths: durationMonths ?? 12,
              })
            : calculateTargetUnits({
                type: 'habit',
                cadence: 'weekly',
                weeklyFrequency: weeklyFrequency ?? 1,
                durationWeeks: durationWeeks ?? 12,
              })
          : calculateTargetUnits({
              type: 'mission',
              stepsCount: nodeInput.steps.length,
            });

      const actionPhrase = buildActionPhrase({
        title: nodeInput.title,
        type: nodeInput.type,
        cadence,
        weeklyFrequency,
        durationWeeks,
        monthlyFrequency,
        durationMonths,
        stepsCount: nodeInput.type === 'mission' ? nodeInput.steps.length : undefined,
      });

      nodesToCreate.push({
        id: nodeId,
        trackId: dbTrack.id,
        position,
        title: nodeInput.title,
        actionPhrase,
        type: nodeInput.type,
        cadence,
        weeklyFrequency,
        durationWeeks,
        monthlyFrequency,
        durationMonths,
        targetUnits,
        completedUnits: 0,
        status: isInitiallyActive ? 'active' : 'locked',
        activatedAt: isInitiallyActive ? now : null,
        masteredAt: null,
      });

      if (isInitiallyActive) {
        activeNodesCount += 1;
      } else {
        lockedNodesCount += 1;
      }

      if (nodeInput.type === 'mission') {
        if (nodeInput.steps.length > 0) {
          for (let stepIdx = 0; stepIdx < nodeInput.steps.length; stepIdx += 1) {
            stepsToCreate.push({
              nodeId,
              label: nodeInput.steps[stepIdx],
              isDone: false,
              isImplicit: false,
              position: stepIdx + 1,
            });
          }
        } else {
          stepsToCreate.push({
            nodeId,
            label: nodeInput.title,
            isDone: false,
            isImplicit: true,
            position: 1,
          });
        }
      }

      if (nodeInput.brainDumpItemId) {
        brainDumpLinks.push({
          brainDumpItemId: nodeInput.brainDumpItemId,
          nodeId,
          pillarKey: dbTrack.pillarKey,
        });
      }
    }
  }

  return {
    inactiveTrackIds,
    activeTrackIdsMax1,
    activeTrackIdsMax2,
    nodesToCreate,
    stepsToCreate,
    brainDumpLinks,
    summary: {
      activeTracksCount: activeTrackInputs.length,
      activeNodesCount,
      lockedNodesCount,
    },
  };
}
