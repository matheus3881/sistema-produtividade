import type {
  DurationMonths,
  DurationWeeks,
  HabitCadenceValue,
  PillarKeyValue,
} from '@/lib/validators';

export type SetupStepNumber = 1 | 2 | 3;

export interface InitialBrainDumpItem {
  id: string;
  content: string;
  position: number;
  suggestedPillar: PillarKeyValue | null;
}

export interface InitialTrackState {
  id: string;
  pillarKey: PillarKeyValue;
  isActive: boolean;
  maxActiveNodes: 1 | 2;
}

export interface DraftNodeConfig {
  localId: string;
  brainDumpItemId: string | null;
  pillarKey: PillarKeyValue;
  title: string;
  type: 'habit' | 'mission';
  cadence: HabitCadenceValue;
  weeklyFrequency: number;
  durationWeeks: DurationWeeks;
  monthlyFrequency: number;
  durationMonths: DurationMonths;
  steps: string[];
}
