import { describe, expect, it } from 'vitest';
import {
  buildMonthlyHistory,
  buildWeeklyHistory,
  calculatePillarRadarScore,
  calculateProgressPercent,
  classifyHabitWeek,
  classifyMissionWeek,
  resolveCheckinOutcome,
} from '@/lib/xp';

describe('calculateProgressPercent', () => {
  it('calcula percentual inteiro e aplica clamp entre 0 e 100', () => {
    expect(calculateProgressPercent(0, 10)).toBe(0);
    expect(calculateProgressPercent(1, 3)).toBe(33);
    expect(calculateProgressPercent(10, 10)).toBe(100);
    expect(calculateProgressPercent(15, 10)).toBe(100);
    expect(calculateProgressPercent(-2, 10)).toBe(0);
    expect(calculateProgressPercent(5, 0)).toBe(0);
  });
});

describe('classificação semanal', () => {
  it('trata over-delivery em hábitos como semana perfeita', () => {
    expect(classifyHabitWeek(0, 3)).toBe('zero');
    expect(classifyHabitWeek(2, 3)).toBe('partial');
    expect(classifyHabitWeek(3, 3)).toBe('perfect');
    expect(classifyHabitWeek(5, 3)).toBe('perfect');
  });

  it('classifica semanas de missão corretamente', () => {
    expect(classifyMissionWeek(0, false)).toBe('zero');
    expect(classifyMissionWeek(1, false)).toBe('progress');
    expect(classifyMissionWeek(1, true)).toBe('completed');
  });
});

describe('calculatePillarRadarScore', () => {
  it('normaliza aderência semanal e XP acumulado entre 0 e 100%', () => {
    const nodes = [
      {
        type: 'habit' as const,
        status: 'active' as const,
        weeklyFrequency: 4,
        targetUnits: 48,
        completedUnits: 12,
        weekCheckinsCount: 2, // 50%
      },
      {
        type: 'mission' as const,
        status: 'active' as const,
        weeklyFrequency: null,
        targetUnits: 1,
        completedUnits: 0,
        weekCheckinsCount: 1, // 100%
      },
    ];

    expect(calculatePillarRadarScore(nodes, 'weekly_adherence')).toBe(75);
    expect(calculatePillarRadarScore(nodes, 'cycle_xp')).toBe(24);
  });

  it('calcula aderência de hábito mensal usando check-ins do mês atual', () => {
    const nodes = [
      {
        type: 'habit' as const,
        cadence: 'monthly' as const,
        status: 'active' as const,
        weeklyFrequency: null,
        monthlyFrequency: 2,
        targetUnits: 24,
        completedUnits: 6,
        weekCheckinsCount: 0,
        monthCheckinsCount: 1, // 50%
      },
    ];

    expect(calculatePillarRadarScore(nodes, 'weekly_adherence')).toBe(50);
    expect(calculatePillarRadarScore(nodes, 'cycle_xp')).toBe(25);
  });
});

describe('resolveCheckinOutcome', () => {
  it('incrementa normalmente sem dominar quando ainda falta XP', () => {
    const out = resolveCheckinOutcome({
      currentCompletedUnits: 5,
      targetUnits: 36,
      delta: 1,
      trackMaxActiveNodes: 1,
      trackOtherActiveCount: 0,
      globalOtherActiveCount: 3,
      nextLockedNode: { id: 'n2', title: 'Próximo' },
    });

    expect(out).toEqual({
      nextCompletedUnits: 6,
      didMaster: false,
      nextStatus: 'active',
      unlockedNode: null,
      trackCompleted: false,
    });
  });

  it('desfaz check-in do dia sem deixar completedUnits negativo', () => {
    const out = resolveCheckinOutcome({
      currentCompletedUnits: 0,
      targetUnits: 12,
      delta: -1,
      trackMaxActiveNodes: 1,
      trackOtherActiveCount: 0,
      globalOtherActiveCount: 2,
      nextLockedNode: null,
    });

    expect(out.nextCompletedUnits).toBe(0);
    expect(out.didMaster).toBe(false);
    expect(out.nextStatus).toBe('active');
    expect(out.unlockedNode).toBeNull();
  });

  it('domina o nó e promove automaticamente o próximo nó locked quando há vaga', () => {
    const out = resolveCheckinOutcome({
      currentCompletedUnits: 35,
      targetUnits: 36,
      delta: 1,
      trackMaxActiveNodes: 1,
      trackOtherActiveCount: 0,
      globalOtherActiveCount: 4,
      nextLockedNode: { id: 'n2', title: 'Correr 5km' },
    });

    expect(out).toEqual({
      nextCompletedUnits: 36,
      didMaster: true,
      nextStatus: 'mastered',
      unlockedNode: { id: 'n2', title: 'Correr 5km' },
      trackCompleted: false,
    });
  });

  it('conclui o último nó da trilha sem erro quando não há próximo nó locked', () => {
    const out = resolveCheckinOutcome({
      currentCompletedUnits: 0,
      targetUnits: 1,
      delta: 1,
      trackMaxActiveNodes: 1,
      trackOtherActiveCount: 0,
      globalOtherActiveCount: 2,
      nextLockedNode: null,
    });

    expect(out).toEqual({
      nextCompletedUnits: 1,
      didMaster: true,
      nextStatus: 'mastered',
      unlockedNode: null,
      trackCompleted: true,
    });
  });

  it('respeita o teto global de 5 nós ativos ao promover próximo nó locked', () => {
    const out = resolveCheckinOutcome({
      currentCompletedUnits: 2,
      targetUnits: 3,
      delta: 1,
      trackMaxActiveNodes: 2,
      trackOtherActiveCount: 1,
      globalOtherActiveCount: 5,
      nextLockedNode: { id: 'n3', title: 'Avançado' },
    });

    expect(out.didMaster).toBe(true);
    expect(out.nextStatus).toBe('mastered');
    expect(out.unlockedNode).toBeNull();
    expect(out.trackCompleted).toBe(false);
  });
});

describe('buildWeeklyHistory', () => {
  it('retorna grade vazia para nó locked (ainda não ativado)', () => {
    expect(
      buildWeeklyHistory({
        type: 'habit',
        weeklyFrequency: 3,
        activatedAtYmd: null,
        masteredAtYmd: null,
        todayYmd: '2026-12-28',
        checkins: [],
      }),
    ).toEqual([]);
  });

  it('classifica semanas de hábito (perfeita com over-delivery, zerada e parcial) e separa origem', () => {
    const history = buildWeeklyHistory({
      type: 'habit',
      weeklyFrequency: 2,
      activatedAtYmd: '2026-12-14', // 202651
      masteredAtYmd: null,
      todayYmd: '2026-12-28', // 202653
      checkins: [
        { dateYmd: '2026-12-14', weekNumber: 202651, source: 'daily' },
        { dateYmd: '2026-12-15', weekNumber: 202651, source: 'daily' },
        { dateYmd: '2026-12-16', weekNumber: 202651, source: 'weekly_review' },
        { dateYmd: '2026-12-28', weekNumber: 202653, source: 'daily' },
      ],
    });

    expect(history).toHaveLength(3);
    expect(history[0]).toMatchObject({
      index: 1,
      weekNumber: 202651,
      totalCount: 3,
      dailyCount: 2,
      weeklyReviewCount: 1,
      targetForWeek: 2,
      status: 'perfect',
    });
    expect(history[1]).toMatchObject({
      index: 2,
      weekNumber: 202652,
      totalCount: 0,
      status: 'zero',
    });
    expect(history[2]).toMatchObject({
      index: 3,
      weekNumber: 202653,
      totalCount: 1,
      dailyCount: 1,
      weeklyReviewCount: 0,
      status: 'partial',
    });
  });

  it('classifica semanas de missão (progresso, zerada e concluída)', () => {
    const history = buildWeeklyHistory({
      type: 'mission',
      weeklyFrequency: null,
      activatedAtYmd: '2026-12-14', // 202651
      masteredAtYmd: '2026-12-29', // 202653
      todayYmd: '2027-01-05', // 202701 (deve parar em masteredAtYmd)
      checkins: [
        { dateYmd: '2026-12-15', weekNumber: 202651, source: 'daily' },
        { dateYmd: '2026-12-29', weekNumber: 202653, source: 'daily' },
      ],
    });

    expect(history.map((c) => [c.weekNumber, c.status, c.totalCount])).toEqual([
      [202651, 'progress', 1],
      [202652, 'zero', 0],
      [202653, 'completed', 1],
    ]);
  });

  it('mantém semanas após prazo expirado sem punição nem corte', () => {
    // 13 semanas entre 2026-09-28 e 2026-12-28 (maior que 12 semanas = 3m)
    const history = buildWeeklyHistory({
      type: 'habit',
      weeklyFrequency: 3,
      activatedAtYmd: '2026-09-28',
      masteredAtYmd: null,
      todayYmd: '2026-12-28',
      checkins: [],
    });

    expect(history.length).toBe(14);
    expect(history.every((c) => c.status === 'zero')).toBe(true);
  });
});

describe('buildMonthlyHistory', () => {
  it('retorna grade vazia para hábito mensal ainda bloqueado', () => {
    expect(
      buildMonthlyHistory({
        monthlyFrequency: 1,
        durationMonths: 12,
        activatedAtYmd: null,
        masteredAtYmd: null,
        todayYmd: '2026-12-28',
        checkins: [],
      }),
    ).toEqual([]);
  });

  it('monta grade de 12 meses classificando perfect, partial, zero e upcoming', () => {
    const history = buildMonthlyHistory({
      monthlyFrequency: 2,
      durationMonths: 12,
      activatedAtYmd: '2026-10-05',
      masteredAtYmd: null,
      todayYmd: '2026-12-28',
      checkins: [
        { dateYmd: '2026-10-10', weekNumber: 202641, source: 'daily' },
        { dateYmd: '2026-10-20', weekNumber: 202643, source: 'weekly_review' },
        { dateYmd: '2026-12-15', weekNumber: 202651, source: 'daily' },
      ],
    });

    expect(history).toHaveLength(12);
    expect(history[0]).toMatchObject({
      index: 1,
      monthKey: '2026-10',
      monthLabel: 'Out/26',
      totalCount: 2,
      dailyCount: 1,
      weeklyReviewCount: 1,
      targetForMonth: 2,
      status: 'perfect',
      isFuture: false,
    });
    expect(history[1]).toMatchObject({
      index: 2,
      monthKey: '2026-11',
      totalCount: 0,
      status: 'zero',
      isFuture: false,
    });
    expect(history[2]).toMatchObject({
      index: 3,
      monthKey: '2026-12',
      totalCount: 1,
      status: 'partial',
      isFuture: false,
    });
    expect(history[3]).toMatchObject({
      index: 4,
      monthKey: '2027-01',
      monthLabel: 'Jan/27',
      totalCount: 0,
      status: 'upcoming',
      isFuture: true,
    });
    expect(history[11].monthKey).toBe('2027-09');
  });

  it('expande além do prazo quando o ciclo passa dos meses planejados', () => {
    const history = buildMonthlyHistory({
      monthlyFrequency: 1,
      durationMonths: 3,
      activatedAtYmd: '2026-08-01',
      masteredAtYmd: null,
      todayYmd: '2026-12-28',
      checkins: [],
    });

    expect(history).toHaveLength(5);
    expect(history.every((c) => c.status === 'zero')).toBe(true);
  });
});
