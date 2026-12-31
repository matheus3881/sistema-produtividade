import type { HabitCadenceValue, PillarKeyValue } from '@/lib/validators';

export interface HojeMissionStep {
  id: string;
  label: string;
  isDone: boolean;
  isImplicit: boolean;
  doneDateYmd: string | null;
  canUndoToday: boolean;
}

export interface HojeNodeItem {
  id: string;
  pillarKey: PillarKeyValue;
  title: string;
  actionPhrase: string;
  type: 'habit' | 'mission';
  cadence: HabitCadenceValue;
  weeklyFrequency: number | null;
  monthlyFrequency: number | null;
  targetUnits: number;
  completedUnits: number;
  doneToday: boolean;
  weekCheckinsCount: number;
  monthCheckinsCount: number;
  currentMonthLabel: string;
  steps: HojeMissionStep[];
}

export interface MasteryNotice {
  id: string;
  masteredTitle: string;
  pillarKey: PillarKeyValue;
  unlockedTitle: string | null;
  trackCompleted: boolean;
}
