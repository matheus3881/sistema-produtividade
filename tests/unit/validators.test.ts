import { describe, expect, it } from 'vitest';
import {
  buildActionPhrase,
  calculateTargetUnits,
  completeSetupSchema,
  saveActivePillarsSchema,
  toggleRetroHabitCheckinSchema,
  updateTreeNodeSchema,
} from '@/lib/validators';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';

function makeHabitNode(title: string, brainDumpItemId?: string) {
  return {
    type: 'habit' as const,
    title,
    brainDumpItemId: brainDumpItemId ?? null,
    weeklyFrequency: 3,
    durationWeeks: 12 as const,
  };
}

function makeMissionNode(title: string, steps: string[] = []) {
  return {
    type: 'mission' as const,
    title,
    brainDumpItemId: null,
    durationWeeks: 24 as const,
    steps,
  };
}

describe('calculateTargetUnits', () => {
  it('calcula corretamente hábitos semanais e mensais (3m, 6m e 12m)', () => {
    expect(calculateTargetUnits({ type: 'habit', weeklyFrequency: 3, durationWeeks: 12 })).toBe(36);
    expect(calculateTargetUnits({ type: 'habit', weeklyFrequency: 5, durationWeeks: 24 })).toBe(120);
    expect(calculateTargetUnits({ type: 'habit', weeklyFrequency: 7, durationWeeks: 48 })).toBe(336);
    expect(
      calculateTargetUnits({
        type: 'habit',
        cadence: 'monthly',
        monthlyFrequency: 1,
        durationMonths: 12,
      }),
    ).toBe(12);
    expect(
      calculateTargetUnits({
        type: 'habit',
        cadence: 'monthly',
        monthlyFrequency: 2,
        durationMonths: 6,
      }),
    ).toBe(12);
  });

  it('usa 1 quando missão não tem sub-etapas ou a contagem real de 1 a 5', () => {
    expect(calculateTargetUnits({ type: 'mission', stepsCount: 0 })).toBe(1);
    expect(calculateTargetUnits({ type: 'mission', stepsCount: 1 })).toBe(1);
    expect(calculateTargetUnits({ type: 'mission', stepsCount: 5 })).toBe(5);
  });
});

describe('buildActionPhrase', () => {
  it('gera a frase guiada no formato esperado', () => {
    expect(
      buildActionPhrase({
        title: 'correr 30 min',
        type: 'habit',
        weeklyFrequency: 4,
        durationWeeks: 12,
      }),
    ).toBe('Eu vou correr 30 min | 4x/semana | prazo: 3m');

    expect(
      buildActionPhrase({
        title: 'Ler 12 livros no ano',
        type: 'habit',
        cadence: 'monthly',
        monthlyFrequency: 1,
        durationMonths: 12,
      }),
    ).toBe('Eu vou Ler 12 livros no ano | 1x/mês | prazo: 12m');

    expect(
      buildActionPhrase({
        title: 'montar reserva',
        type: 'mission',
        durationWeeks: 24,
        stepsCount: 0,
      }),
    ).toBe('Eu vou montar reserva | 1 etapa | prazo: 6m');

    expect(
      buildActionPhrase({
        title: 'publicar portfólio',
        type: 'mission',
        durationWeeks: 48,
        stepsCount: 5,
      }),
    ).toBe('Eu vou publicar portfólio | 5 etapas | prazo: 12m');
  });
});

describe('saveActivePillarsSchema', () => {
  it('exige entre 3 e 5 pilares únicos', () => {
    expect(saveActivePillarsSchema.safeParse({ pillarKeys: ['saude_corpo', 'carreira_trabalho'] }).success).toBe(false);
    expect(
      saveActivePillarsSchema.safeParse({
        pillarKeys: [
          'saude_corpo',
          'carreira_trabalho',
          'estudos_habilidades',
          'financas_patrimonio',
          'vida_pessoal',
          'projetos_criacao',
        ],
      }).success,
    ).toBe(false);
    expect(
      saveActivePillarsSchema.safeParse({
        pillarKeys: ['saude_corpo', 'saude_corpo', 'carreira_trabalho'],
      }).success,
    ).toBe(false);
    expect(
      saveActivePillarsSchema.safeParse({
        pillarKeys: ['saude_corpo', 'carreira_trabalho', 'estudos_habilidades'],
      }).success,
    ).toBe(true);
  });
});

describe('completeSetupSchema', () => {
  it('aceita 3 pilares com distribuição 2 + 2 + 1 = 5 nós ativos', () => {
    const result = completeSetupSchema.safeParse({
      tracks: [
        {
          pillarKey: 'saude_corpo',
          maxActiveNodes: 2,
          nodes: [makeHabitNode('Treinar força', UUID_1), makeMissionNode('Fazer checkup')],
        },
        {
          pillarKey: 'carreira_trabalho',
          maxActiveNodes: 2,
          nodes: [makeMissionNode('Atualizar CV', ['Revisar', 'Exportar PDF']), makeHabitNode('Networking')],
        },
        {
          pillarKey: 'estudos_habilidades',
          maxActiveNodes: 1,
          nodes: [makeHabitNode('Estudar inglês', UUID_2)],
        },
      ],
    });

    expect(result.success).toBe(true);
  });

  it('rejeita trilha vazia, missão com 6 etapas e soma global > 5 ativos', () => {
    expect(
      completeSetupSchema.safeParse({
        tracks: [
          { pillarKey: 'saude_corpo', maxActiveNodes: 1, nodes: [] },
          { pillarKey: 'carreira_trabalho', maxActiveNodes: 1, nodes: [makeHabitNode('Foco')] },
          { pillarKey: 'estudos_habilidades', maxActiveNodes: 1, nodes: [makeHabitNode('Leitura')] },
        ],
      }).success,
    ).toBe(false);

    expect(
      completeSetupSchema.safeParse({
        tracks: [
          {
            pillarKey: 'saude_corpo',
            maxActiveNodes: 1,
            nodes: [makeMissionNode('Projeto grande', ['1', '2', '3', '4', '5', '6'])],
          },
          { pillarKey: 'carreira_trabalho', maxActiveNodes: 1, nodes: [makeHabitNode('Foco')] },
          { pillarKey: 'estudos_habilidades', maxActiveNodes: 1, nodes: [makeHabitNode('Leitura')] },
        ],
      }).success,
    ).toBe(false);

    expect(
      completeSetupSchema.safeParse({
        tracks: [
          {
            pillarKey: 'saude_corpo',
            maxActiveNodes: 2,
            nodes: [makeHabitNode('A1'), makeHabitNode('A2')],
          },
          {
            pillarKey: 'carreira_trabalho',
            maxActiveNodes: 2,
            nodes: [makeHabitNode('B1'), makeHabitNode('B2')],
          },
          {
            pillarKey: 'estudos_habilidades',
            maxActiveNodes: 2,
            nodes: [makeHabitNode('C1'), makeHabitNode('C2')],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejeita maxActiveNodes = 2 com apenas 1 nó e brainDumpItemId duplicado', () => {
    expect(
      completeSetupSchema.safeParse({
        tracks: [
          { pillarKey: 'saude_corpo', maxActiveNodes: 2, nodes: [makeHabitNode('Só um')] },
          { pillarKey: 'carreira_trabalho', maxActiveNodes: 1, nodes: [makeHabitNode('Foco')] },
          { pillarKey: 'estudos_habilidades', maxActiveNodes: 1, nodes: [makeHabitNode('Leitura')] },
        ],
      }).success,
    ).toBe(false);

    expect(
      completeSetupSchema.safeParse({
        tracks: [
          { pillarKey: 'saude_corpo', maxActiveNodes: 1, nodes: [makeHabitNode('A', UUID_1)] },
          { pillarKey: 'carreira_trabalho', maxActiveNodes: 1, nodes: [makeHabitNode('B', UUID_1)] },
          { pillarKey: 'estudos_habilidades', maxActiveNodes: 1, nodes: [makeHabitNode('C')] },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejeita mais de 25 nós somados no ciclo', () => {
    const manyNodes = Array.from({ length: 24 }, (_, idx) => makeHabitNode(`Meta ${idx + 1}`));
    const result = completeSetupSchema.safeParse({
      tracks: [
        { pillarKey: 'saude_corpo', maxActiveNodes: 1, nodes: manyNodes },
        { pillarKey: 'carreira_trabalho', maxActiveNodes: 1, nodes: [makeHabitNode('Meta 25')] },
        { pillarKey: 'estudos_habilidades', maxActiveNodes: 1, nodes: [makeHabitNode('Meta 26')] },
      ],
    });
    expect(result.success).toBe(false);
  });
});

describe('schemas da Etapa 5 (revisão e edição travada)', () => {
  it('valida data YYYY-MM-DD no lançamento retroativo', () => {
    expect(
      toggleRetroHabitCheckinSchema.safeParse({ nodeId: UUID_1, dateYmd: '2026-12-28' }).success,
    ).toBe(true);
    expect(
      toggleRetroHabitCheckinSchema.safeParse({ nodeId: UUID_1, dateYmd: '28/12/2026' }).success,
    ).toBe(false);
  });

  it('valida edição de hábito (semanal e mensal) e missão respeitando limite de 5 etapas', () => {
    expect(
      updateTreeNodeSchema.safeParse({
        type: 'habit',
        nodeId: UUID_1,
        title: 'Correr 5km',
        weeklyFrequency: 4,
        durationWeeks: 24,
      }).success,
    ).toBe(true);

    expect(
      updateTreeNodeSchema.safeParse({
        type: 'habit',
        nodeId: UUID_1,
        title: 'Ler 12 livros no ano',
        cadence: 'monthly',
        monthlyFrequency: 1,
        durationMonths: 12,
      }).success,
    ).toBe(true);

    expect(
      updateTreeNodeSchema.safeParse({
        type: 'habit',
        nodeId: UUID_1,
        title: 'Hábito mensal inválido',
        cadence: 'monthly',
        monthlyFrequency: null,
        durationMonths: 12,
      }).success,
    ).toBe(false);

    expect(
      updateTreeNodeSchema.safeParse({
        type: 'mission',
        nodeId: UUID_2,
        title: 'Publicar app',
        durationWeeks: 12,
        steps: [
          { label: '1' },
          { label: '2' },
          { label: '3' },
          { label: '4' },
          { label: '5' },
          { label: '6' },
        ],
      }).success,
    ).toBe(false);
  });
});
