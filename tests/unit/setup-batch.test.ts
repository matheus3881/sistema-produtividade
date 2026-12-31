import { describe, expect, it } from 'vitest';
import { buildSetupBatchData, type DbTrackRef } from '@/lib/setup-batch';
import type { SetupTrackInput } from '@/lib/validators';

const DB_TRACKS: DbTrackRef[] = [
  { id: 't-saude', pillarKey: 'saude_corpo' },
  { id: 't-carreira', pillarKey: 'carreira_trabalho' },
  { id: 't-estudos', pillarKey: 'estudos_habilidades' },
  { id: 't-financas', pillarKey: 'financas_patrimonio' },
  { id: 't-vida', pillarKey: 'vida_pessoal' },
  { id: 't-projetos', pillarKey: 'projetos_criacao' },
];

describe('buildSetupBatchData', () => {
  it('prepara o pior caso de 25 nós em lote preservando invariantes e vínculos', () => {
    const now = new Date('2026-12-28T20:00:00.000Z');
    let seq = 0;
    const nextId = () => {
      seq += 1;
      return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
    };

    const makeFiveNodes = (prefix: string, includeImplicitMission = false): SetupTrackInput['nodes'] => [
      {
        type: 'habit',
        cadence: 'weekly',
        title: `${prefix} Hábito 1`,
        brainDumpItemId: `bd-${prefix}-1`,
        weeklyFrequency: 4,
        durationWeeks: 12,
      },
      includeImplicitMission
        ? {
            type: 'mission',
            title: `${prefix} Missão Implícita`,
            brainDumpItemId: `bd-${prefix}-2`,
            durationWeeks: 12,
            steps: [],
          }
        : {
            type: 'mission',
            title: `${prefix} Missão 5 etapas`,
            brainDumpItemId: `bd-${prefix}-2`,
            durationWeeks: 24,
            steps: ['E1', 'E2', 'E3', 'E4', 'E5'],
          },
      {
        type: 'habit',
        cadence: 'weekly',
        title: `${prefix} Hábito 3`,
        brainDumpItemId: `bd-${prefix}-3`,
        weeklyFrequency: 3,
        durationWeeks: 24,
      },
      {
        type: 'mission',
        title: `${prefix} Missão 4`,
        brainDumpItemId: `bd-${prefix}-4`,
        durationWeeks: 48,
        steps: ['A', 'B'],
      },
      {
        type: 'habit',
        cadence: 'weekly',
        title: `${prefix} Hábito 5`,
        brainDumpItemId: `bd-${prefix}-5`,
        weeklyFrequency: 5,
        durationWeeks: 48,
      },
    ];

    const activeInputs: SetupTrackInput[] = [
      { pillarKey: 'saude_corpo', maxActiveNodes: 1, nodes: makeFiveNodes('saude', true) },
      { pillarKey: 'carreira_trabalho', maxActiveNodes: 1, nodes: makeFiveNodes('carreira') },
      { pillarKey: 'estudos_habilidades', maxActiveNodes: 1, nodes: makeFiveNodes('estudos') },
      { pillarKey: 'financas_patrimonio', maxActiveNodes: 1, nodes: makeFiveNodes('financas') },
      { pillarKey: 'projetos_criacao', maxActiveNodes: 1, nodes: makeFiveNodes('projetos') },
    ];

    const batch = buildSetupBatchData(activeInputs, DB_TRACKS, now, nextId);

    expect(batch.inactiveTrackIds).toEqual(['t-vida']);
    expect(batch.activeTrackIdsMax1).toHaveLength(5);
    expect(batch.activeTrackIdsMax2).toEqual([]);
    expect(batch.nodesToCreate).toHaveLength(25);
    expect(batch.summary).toEqual({
      activeTracksCount: 5,
      activeNodesCount: 5,
      lockedNodesCount: 20,
    });

    const nodeIds = new Set(batch.nodesToCreate.map((n) => n.id));
    expect(nodeIds.size).toBe(25);
    expect(batch.brainDumpLinks).toHaveLength(25);
    for (const link of batch.brainDumpLinks) {
      expect(nodeIds.has(link.nodeId)).toBe(true);
    }

    const implicitNode = batch.nodesToCreate.find((n) => n.title === 'saude Missão Implícita');
    expect(implicitNode?.weeklyFrequency).toBeNull();
    expect(implicitNode?.targetUnits).toBe(1);
    const implicitSteps = batch.stepsToCreate.filter((s) => s.nodeId === implicitNode?.id);
    expect(implicitSteps).toEqual([
      {
        nodeId: implicitNode?.id,
        label: 'saude Missão Implícita',
        isDone: false,
        isImplicit: true,
        position: 1,
      },
    ]);

    const missionNodes = batch.nodesToCreate.filter((n) => n.type === 'mission');
    expect(missionNodes.every((n) => n.weeklyFrequency === null)).toBe(true);

    // 1 missão implícita (1 etapa) + 4 missões de 5 etapas + 5 missões de 2 etapas = 31 etapas
    expect(batch.stepsToCreate).toHaveLength(31);
  });

  it('particiona trilhas com maxActiveNodes = 2 e marca 2 nós iniciais como active', () => {
    const now = new Date('2026-12-28T20:00:00.000Z');
    const activeInputs: SetupTrackInput[] = [
      {
        pillarKey: 'saude_corpo',
        maxActiveNodes: 2,
        nodes: [
          { type: 'habit', cadence: 'weekly', title: 'A', weeklyFrequency: 3, durationWeeks: 12 },
          { type: 'habit', cadence: 'weekly', title: 'B', weeklyFrequency: 2, durationWeeks: 12 },
          { type: 'habit', cadence: 'weekly', title: 'C', weeklyFrequency: 1, durationWeeks: 12 },
        ],
      },
      {
        pillarKey: 'carreira_trabalho',
        maxActiveNodes: 1,
        nodes: [{ type: 'mission', title: 'D', durationWeeks: 12, steps: [] }],
      },
      {
        pillarKey: 'estudos_habilidades',
        maxActiveNodes: 1,
        nodes: [{ type: 'mission', title: 'E', durationWeeks: 12, steps: ['S1'] }],
      },
    ];

    const batch = buildSetupBatchData(activeInputs, DB_TRACKS, now);
    expect(batch.activeTrackIdsMax2).toEqual(['t-saude']);
    expect(batch.activeTrackIdsMax1).toEqual(['t-carreira', 't-estudos']);
    expect(batch.inactiveTrackIds).toEqual(['t-financas', 't-vida', 't-projetos']);
    expect(batch.summary).toEqual({
      activeTracksCount: 3,
      activeNodesCount: 4,
      lockedNodesCount: 1,
    });
    const saudeNodes = batch.nodesToCreate.filter((n) => n.trackId === 't-saude');
    expect(saudeNodes.map((n) => [n.position, n.status, n.activatedAt !== null])).toEqual([
      [1, 'active', true],
      [2, 'active', true],
      [3, 'locked', false],
    ]);
  });

  it('prepara hábito mensal garantindo campos semanais nulos e targetUnits exato', () => {
    const now = new Date('2026-12-28T20:00:00.000Z');
    const activeInputs: SetupTrackInput[] = [
      {
        pillarKey: 'estudos_habilidades',
        maxActiveNodes: 1,
        nodes: [
          {
            type: 'habit',
            cadence: 'monthly',
            title: 'Ler 12 livros no ano',
            monthlyFrequency: 1,
            durationMonths: 12,
          },
        ],
      },
      {
        pillarKey: 'saude_corpo',
        maxActiveNodes: 1,
        nodes: [{ type: 'mission', title: 'Checkup', durationWeeks: 12, steps: [] }],
      },
      {
        pillarKey: 'carreira_trabalho',
        maxActiveNodes: 1,
        nodes: [{ type: 'habit', cadence: 'weekly', title: 'Foco', weeklyFrequency: 5, durationWeeks: 12 }],
      },
    ];

    const batch = buildSetupBatchData(activeInputs, DB_TRACKS, now);
    const monthlyNode = batch.nodesToCreate.find((n) => n.title === 'Ler 12 livros no ano');

    expect(monthlyNode).toMatchObject({
      type: 'habit',
      cadence: 'monthly',
      weeklyFrequency: null,
      durationWeeks: null,
      monthlyFrequency: 1,
      durationMonths: 12,
      targetUnits: 12,
      actionPhrase: 'Eu vou Ler 12 livros no ano | 1x/mês | prazo: 12m',
      status: 'active',
    });

    const weeklyNode = batch.nodesToCreate.find((n) => n.title === 'Foco');
    expect(weeklyNode).toMatchObject({
      cadence: 'weekly',
      weeklyFrequency: 5,
      durationWeeks: 12,
      monthlyFrequency: null,
      durationMonths: null,
      targetUnits: 60,
    });
  });
});
