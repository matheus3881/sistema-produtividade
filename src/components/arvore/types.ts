import type { HabitCadenceValue, PillarKeyValue } from '@/lib/validators';
import type { MonthlyHistoryCell, WeeklyHistoryCell } from '@/lib/xp';

export interface TreeNodeStepItem {
  id: string;
  label: string;
  isDone: boolean;
  isImplicit: boolean;
  position: number;
  doneDateYmd: string | null;
}

export interface TreeNodeItem {
  id: string;
  pillarKey: PillarKeyValue;
  position: number;
  title: string;
  actionPhrase: string;
  type: 'habit' | 'mission';
  cadence: HabitCadenceValue;
  status: 'locked' | 'active' | 'mastered';
  weeklyFrequency: number | null;
  durationWeeks: number | null;
  monthlyFrequency: number | null;
  durationMonths: number | null;
  targetUnits: number;
  completedUnits: number;
  doneToday: boolean;
  activatedDateYmd: string | null;
  masteredDateYmd: string | null;
  steps: TreeNodeStepItem[];
  weeklyHistory: WeeklyHistoryCell[];
  monthlyHistory: MonthlyHistoryCell[];
}

export interface TreeTrackItem {
  id: string;
  pillarKey: PillarKeyValue;
  maxActiveNodes: 1 | 2;
  nodes: TreeNodeItem[];
}
