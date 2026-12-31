import {
  addMonthsToMonthKey,
  formatMonthShortPtBr,
  formatShortDatePtBr,
  getIsoWeekBounds,
  getIsoWeekNumber,
  getMonthKey,
  listIsoWeekNumbersBetween,
  listMonthKeysBetween,
} from '@/lib/dates';
import { MAX_GLOBAL_ACTIVE_NODES } from '@/lib/validators';

export type HabitWeekStatus = 'perfect' | 'partial' | 'zero';
export type MissionWeekStatus = 'completed' | 'progress' | 'zero';
export type MonthlyHistoryStatus = 'perfect' | 'partial' | 'zero' | 'upcoming';
export type RadarScoreMode = 'weekly_adherence' | 'cycle_xp';

export interface RadarNodeSnapshot {
  type: 'habit' | 'mission';
  cadence?: 'weekly' | 'monthly';
  status: 'locked' | 'active' | 'mastered';
  weeklyFrequency: number | null;
  monthlyFrequency?: number | null;
  targetUnits: number;
  completedUnits: number;
  weekCheckinsCount: number;
  monthCheckinsCount?: number;
}

export interface UnlockedNodeRef {
  id: string;
  title: string;
}

export interface CheckinOutcomeInput {
  currentCompletedUnits: number;
  targetUnits: number;
  delta: 1 | -1;
  trackMaxActiveNodes: number;
  trackOtherActiveCount: number;
  globalOtherActiveCount: number;
  nextLockedNode: UnlockedNodeRef | null;
}

export interface CheckinOutcome {
  nextCompletedUnits: number;
  didMaster: boolean;
  nextStatus: 'active' | 'mastered';
  unlockedNode: UnlockedNodeRef | null;
  trackCompleted: boolean;
}

export function calculateProgressPercent(completedUnits: number, targetUnits: number): number {
  if (targetUnits <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, completedUnits / targetUnits));
  return Math.round(ratio * 100);
}

export function classifyHabitWeek(checkinsCount: number, weeklyFrequency: number): HabitWeekStatus {
  if (checkinsCount <= 0) return 'zero';
  if (weeklyFrequency > 0 && checkinsCount >= weeklyFrequency) return 'perfect';
  return 'partial';
}

export function classifyMissionWeek(
  checkinsCount: number,
  masteredInWeek: boolean,
): MissionWeekStatus {
  if (masteredInWeek) return 'completed';
  if (checkinsCount > 0) return 'progress';
  return 'zero';
}

/**
 * Normaliza a pontuação de um pilar para `0–100%` no Gráfico Radar.
 */
export function calculatePillarRadarScore(
  nodes: RadarNodeSnapshot[],
  mode: RadarScoreMode,
): number {
  if (nodes.length === 0) return 0;

  if (mode === 'cycle_xp') {
    let totalCompleted = 0;
    let totalTarget = 0;
    for (const node of nodes) {
      totalCompleted += Math.max(0, Math.min(node.completedUnits, node.targetUnits));
      totalTarget += Math.max(0, node.targetUnits);
    }
    if (totalTarget <= 0) return 0;
    return Math.round(Math.min(1, totalCompleted / totalTarget) * 100);
  }

  const activeNodes = nodes.filter((node) => node.status === 'active');
  if (activeNodes.length === 0) return 0;

  let sumRatio = 0;
  for (const node of activeNodes) {
    if (node.type === 'habit') {
      if (node.cadence === 'monthly') {
        const freq =
          node.monthlyFrequency && node.monthlyFrequency > 0 ? node.monthlyFrequency : 1;
        sumRatio += Math.min(1, (node.monthCheckinsCount ?? 0) / freq);
      } else {
        const freq = node.weeklyFrequency && node.weeklyFrequency > 0 ? node.weeklyFrequency : 1;
        sumRatio += Math.min(1, node.weekCheckinsCount / freq);
      }
    } else {
      sumRatio += node.weekCheckinsCount > 0 ? 1 : 0;
    }
  }

  return Math.round((sumRatio / activeNodes.length) * 100);
}

/**
 * Resolve o resultado de um check-in ou desfazer de forma pura e determinística:
 * - Limita `completed_units` ao intervalo `[0, target_units]`.
 * - Promove para `mastered` ao atingir `target_units`.
 * - Destrava o próximo nó `locked` respeitando `max_active_nodes` e o teto global de 5.
 */
export function resolveCheckinOutcome(input: CheckinOutcomeInput): CheckinOutcome {
  const safeTarget = Math.max(1, input.targetUnits);
  const nextCompletedUnits = Math.max(
    0,
    Math.min(safeTarget, input.currentCompletedUnits + input.delta),
  );
  const didMaster = input.delta > 0 && nextCompletedUnits >= safeTarget;

  const canPromoteNext =
    didMaster &&
    input.nextLockedNode !== null &&
    input.trackOtherActiveCount < input.trackMaxActiveNodes &&
    input.globalOtherActiveCount < MAX_GLOBAL_ACTIVE_NODES;

  const unlockedNode = canPromoteNext ? input.nextLockedNode : null;
  const trackCompleted = didMaster && unlockedNode === null && input.trackOtherActiveCount === 0;

  return {
    nextCompletedUnits,
    didMaster,
    nextStatus: didMaster ? 'mastered' : 'active',
    unlockedNode,
    trackCompleted,
  };
}

export interface WeeklyCheckinEntry {
  dateYmd: string;
  weekNumber: number;
  source: 'daily' | 'weekly_review';
}

export interface WeeklyHistoryCell {
  index: number;
  weekNumber: number;
  rangeLabel: string;
  totalCount: number;
  dailyCount: number;
  weeklyReviewCount: number;
  targetForWeek: number | null;
  status: HabitWeekStatus | MissionWeekStatus;
}

export interface BuildWeeklyHistoryInput {
  type: 'habit' | 'mission';
  weeklyFrequency: number | null;
  activatedAtYmd: string | null;
  masteredAtYmd: string | null;
  todayYmd: string;
  checkins: WeeklyCheckinEntry[];
}

/**
 * Monta a grade semana a semana desde `activated_at` (ou check-in mais antigo)
 * até `mastered_at` (ou hoje), incluindo semanas zeradas e pós-prazo sem punição.
 */
export function buildWeeklyHistory(input: BuildWeeklyHistoryInput): WeeklyHistoryCell[] {
  if (!input.activatedAtYmd) {
    return [];
  }

  let startYmd = input.activatedAtYmd;
  const countsByWeek = new Map<number, { daily: number; weeklyReview: number }>();

  for (const checkin of input.checkins) {
    if (checkin.dateYmd < startYmd) {
      startYmd = checkin.dateYmd;
    }
    const existing = countsByWeek.get(checkin.weekNumber) ?? { daily: 0, weeklyReview: 0 };
    if (checkin.source === 'daily') {
      existing.daily += 1;
    } else {
      existing.weeklyReview += 1;
    }
    countsByWeek.set(checkin.weekNumber, existing);
  }

  const endYmd = input.masteredAtYmd ?? input.todayYmd;
  const weeks = listIsoWeekNumbersBetween(startYmd, endYmd);
  const masteredWeekNumber = input.masteredAtYmd ? getIsoWeekNumber(input.masteredAtYmd) : null;

  return weeks.map((weekNumber, idx) => {
    const counts = countsByWeek.get(weekNumber) ?? { daily: 0, weeklyReview: 0 };
    const totalCount = counts.daily + counts.weeklyReview;
    const bounds = getIsoWeekBounds(weekNumber);
    const rangeLabel = `${formatShortDatePtBr(bounds.startYmd)}–${formatShortDatePtBr(bounds.endYmd)}`;

    if (input.type === 'habit') {
      const targetForWeek = input.weeklyFrequency ?? 1;
      return {
        index: idx + 1,
        weekNumber,
        rangeLabel,
        totalCount,
        dailyCount: counts.daily,
        weeklyReviewCount: counts.weeklyReview,
        targetForWeek,
        status: classifyHabitWeek(totalCount, targetForWeek),
      };
    }

    return {
      index: idx + 1,
      weekNumber,
      rangeLabel,
      totalCount,
      dailyCount: counts.daily,
      weeklyReviewCount: counts.weeklyReview,
      targetForWeek: null,
      status: classifyMissionWeek(totalCount, masteredWeekNumber === weekNumber),
    };
  });
}

export interface MonthlyHistoryCell {
  index: number;
  monthKey: string;
  monthLabel: string;
  totalCount: number;
  dailyCount: number;
  weeklyReviewCount: number;
  targetForMonth: number;
  status: MonthlyHistoryStatus;
  isFuture: boolean;
}

export interface BuildMonthlyHistoryInput {
  monthlyFrequency: number;
  durationMonths: number | null;
  activatedAtYmd: string | null;
  masteredAtYmd: string | null;
  todayYmd: string;
  checkins: WeeklyCheckinEntry[];
}

/**
 * Monta a grade mês a mês para hábitos com cadência mensal:
 * - Nós bloqueados sem início e sem check-ins retornam lista vazia.
 * - Exibe do Mês 1 até `max(durationMonths, meses decorridos)` classificando meses futuros como `upcoming`.
 */
export function buildMonthlyHistory(input: BuildMonthlyHistoryInput): MonthlyHistoryCell[] {
  if (!input.activatedAtYmd && input.checkins.length === 0) {
    return [];
  }

  const currentMonthKey = getMonthKey(input.todayYmd);
  let startMonthKey = input.activatedAtYmd
    ? getMonthKey(input.activatedAtYmd)
    : getMonthKey(input.checkins[0].dateYmd);

  const countsByMonth = new Map<string, { daily: number; weeklyReview: number }>();

  for (const checkin of input.checkins) {
    const mk = getMonthKey(checkin.dateYmd);
    if (mk < startMonthKey) {
      startMonthKey = mk;
    }
    const existing = countsByMonth.get(mk) ?? { daily: 0, weeklyReview: 0 };
    if (checkin.source === 'daily') {
      existing.daily += 1;
    } else {
      existing.weeklyReview += 1;
    }
    countsByMonth.set(mk, existing);
  }

  const endReferenceYmd = input.masteredAtYmd ?? input.todayYmd;
  const elapsedEndMonthKey = getMonthKey(endReferenceYmd);
  const elapsedMonths = listMonthKeysBetween(startMonthKey, elapsedEndMonthKey);

  const plannedCount = input.durationMonths && input.durationMonths > 0 ? input.durationMonths : 1;
  const totalSlots = Math.max(plannedCount, elapsedMonths.length);
  const targetForMonth = Math.max(1, input.monthlyFrequency);

  const cells: MonthlyHistoryCell[] = [];
  for (let idx = 0; idx < totalSlots; idx += 1) {
    const monthKey = addMonthsToMonthKey(startMonthKey, idx);
    const counts = countsByMonth.get(monthKey) ?? { daily: 0, weeklyReview: 0 };
    const totalCount = counts.daily + counts.weeklyReview;
    const isFuture = monthKey > currentMonthKey && totalCount === 0;

    let status: MonthlyHistoryStatus;
    if (isFuture) {
      status = 'upcoming';
    } else if (totalCount <= 0) {
      status = 'zero';
    } else if (totalCount >= targetForMonth) {
      status = 'perfect';
    } else {
      status = 'partial';
    }

    cells.push({
      index: idx + 1,
      monthKey,
      monthLabel: formatMonthShortPtBr(monthKey),
      totalCount,
      dailyCount: counts.daily,
      weeklyReviewCount: counts.weeklyReview,
      targetForMonth,
      status,
      isFuture,
    });
  }

  return cells;
}
