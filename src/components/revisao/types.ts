import type { WeekDaySlot } from '@/lib/dates';
import type { HabitCadenceValue, PillarKeyValue } from '@/lib/validators';

export interface ReviewWeekOption {
  weekNumber: number;
  label: string;
  rangeLabel: string;
  isCurrent: boolean;
}

export interface ReviewHabitCheckinState {
  ymd: string;
  source: 'daily' | 'weekly_review';
}

export interface ReviewHabitItem {
  id: string;
  pillarKey: PillarKeyValue;
  title: string;
  actionPhrase: string;
  cadence: HabitCadenceValue;
  weeklyFrequency: number;
  monthlyFrequency: number | null;
  monthCheckinsCount: number;
  monthLabel: string;
  completedUnits: number;
  targetUnits: number;
  checkins: ReviewHabitCheckinState[];
}

export interface ReviewMissionStepItem {
  id: string;
  label: string;
  isDone: boolean;
  isImplicit: boolean;
  doneDateYmd: string | null;
}

export interface ReviewMissionItem {
  id: string;
  pillarKey: PillarKeyValue;
  title: string;
  actionPhrase: string;
  completedUnits: number;
  targetUnits: number;
  steps: ReviewMissionStepItem[];
}

export interface ReviewPillarRadarDatum {
  pillarKey: PillarKeyValue;
  label: string;
  shortLabel: string;
  accentHex: string;
  weeklyAdherence: number;
  cycleXp: number;
  masteredCount: number;
  activeCount: number;
  totalCount: number;
}

export interface ReviewSavedInfo {
  weekNumber: number;
  notes: string;
  completedAtIso: string;
}

export type { WeekDaySlot };
