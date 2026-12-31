import { z } from 'zod';

export const PILLAR_KEYS = [
  'saude_corpo',
  'carreira_trabalho',
  'estudos_habilidades',
  'financas_patrimonio',
  'vida_pessoal',
  'projetos_criacao',
] as const;

export const HABIT_CADENCES = ['weekly', 'monthly'] as const;
export const ALLOWED_DURATION_WEEKS = [12, 24, 48] as const;
export const ALLOWED_DURATION_MONTHS = [3, 6, 12] as const;

export const MAX_BRAIN_DUMP_ITEMS = 25;
export const MIN_ACTIVE_PILLARS = 3;
export const MAX_ACTIVE_PILLARS = 5;
export const MAX_GLOBAL_ACTIVE_NODES = 5;
export const MAX_MISSION_STEPS = 5;
export const MIN_WEEKLY_FREQUENCY = 1;
export const MAX_WEEKLY_FREQUENCY = 7;
export const MIN_MONTHLY_FREQUENCY = 1;
export const MAX_MONTHLY_FREQUENCY = 31;

export type HabitCadenceValue = (typeof HABIT_CADENCES)[number];
export type DurationWeeks = (typeof ALLOWED_DURATION_WEEKS)[number];
export type DurationMonths = (typeof ALLOWED_DURATION_MONTHS)[number];
export type PillarKeyValue = (typeof PILLAR_KEYS)[number];

export type ActionErrorCode =
  | 'UNAUTHORIZED'
  | 'VALIDATION'
  | 'TREE_LOCKED'
  | 'RULE_VIOLATION'
  | 'NOT_FOUND';

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: ActionErrorCode };

export function formatDurationLabel(weeks: DurationWeeks): '3m' | '6m' | '12m' {
  if (weeks === 12) return '3m';
  if (weeks === 24) return '6m';
  return '12m';
}

export function formatDurationMonthsLabel(months: DurationMonths): '3m' | '6m' | '12m' {
  if (months === 3) return '3m';
  if (months === 6) return '6m';
  return '12m';
}

export function calculateTargetUnits(
  input:
    | {
        type: 'habit';
        cadence?: 'weekly';
        weeklyFrequency: number;
        durationWeeks: DurationWeeks;
      }
    | {
        type: 'habit';
        cadence: 'monthly';
        monthlyFrequency: number;
        durationMonths: DurationMonths;
      }
    | { type: 'mission'; stepsCount: number },
): number {
  if (input.type === 'habit') {
    if (input.cadence === 'monthly') {
      return input.monthlyFrequency * input.durationMonths;
    }
    return input.weeklyFrequency * input.durationWeeks;
  }
  return input.stepsCount > 0 ? input.stepsCount : 1;
}

export function buildActionPhrase(input: {
  title: string;
  type: 'habit' | 'mission';
  cadence?: HabitCadenceValue;
  weeklyFrequency?: number | null;
  durationWeeks?: DurationWeeks | null;
  monthlyFrequency?: number | null;
  durationMonths?: DurationMonths | null;
  stepsCount?: number;
}): string {
  const cleanTitle = input.title.trim() || '[item]';

  if (input.type === 'habit') {
    if (input.cadence === 'monthly') {
      const freq = input.monthlyFrequency ?? 1;
      const durationLabel = formatDurationMonthsLabel(input.durationMonths ?? 12);
      return `Eu vou ${cleanTitle} | ${freq}x/mês | prazo: ${durationLabel}`;
    }
    const freq = input.weeklyFrequency ?? 1;
    const durationLabel = formatDurationLabel(input.durationWeeks ?? 12);
    return `Eu vou ${cleanTitle} | ${freq}x/semana | prazo: ${durationLabel}`;
  }

  const durationLabel = formatDurationLabel(input.durationWeeks ?? 12);
  const effectiveSteps = input.stepsCount && input.stepsCount > 0 ? input.stepsCount : 1;
  const stepsLabel = effectiveSteps === 1 ? '1 etapa' : `${effectiveSteps} etapas`;
  return `Eu vou ${cleanTitle} | ${stepsLabel} | prazo: ${durationLabel}`;
}

export const pillarKeySchema = z.enum(PILLAR_KEYS);

export const habitCadenceSchema = z.enum(HABIT_CADENCES);
export const durationWeeksSchema = z.union([z.literal(12), z.literal(24), z.literal(48)]);
export const durationMonthsSchema = z.union([z.literal(3), z.literal(6), z.literal(12)]);

const brainDumpContentSchema = z
  .string()
  .trim()
  .min(2, 'Escreva pelo menos 2 caracteres.')
  .max(160, 'Máximo de 160 caracteres por item.');

export const createBrainDumpItemSchema = z.object({
  content: brainDumpContentSchema,
});

export const updateBrainDumpItemSchema = z.object({
  id: z.string().uuid('Identificador de item inválido.'),
  content: brainDumpContentSchema,
});

export const deleteBrainDumpItemSchema = z.object({
  id: z.string().uuid('Identificador de item inválido.'),
});

export const saveActivePillarsSchema = z.object({
  pillarKeys: z
    .array(pillarKeySchema)
    .min(MIN_ACTIVE_PILLARS, `Escolha pelo menos ${MIN_ACTIVE_PILLARS} pilares.`)
    .max(MAX_ACTIVE_PILLARS, `Escolha no máximo ${MAX_ACTIVE_PILLARS} pilares.`)
    .refine((keys) => new Set(keys).size === keys.length, {
      message: 'Não é permitido repetir pilares.',
    }),
});

const nodeTitleSchema = z
  .string()
  .trim()
  .min(2, 'O título deve ter pelo menos 2 caracteres.')
  .max(120, 'O título deve ter no máximo 120 caracteres.');

const missionStepLabelSchema = z
  .string()
  .trim()
  .min(1, 'A sub-etapa não pode ficar vazia.')
  .max(120, 'Cada sub-etapa deve ter no máximo 120 caracteres.');

const weeklyFrequencySchema = z
  .number()
  .int('Frequência semanal deve ser um número inteiro.')
  .min(MIN_WEEKLY_FREQUENCY, 'Frequência mínima é 1x por semana.')
  .max(MAX_WEEKLY_FREQUENCY, 'Frequência máxima é 7x por semana.');

const monthlyFrequencySchema = z
  .number()
  .int('Frequência mensal deve ser um número inteiro.')
  .min(MIN_MONTHLY_FREQUENCY, 'Frequência mínima é 1x por mês.')
  .max(MAX_MONTHLY_FREQUENCY, 'Frequência máxima é 31x por mês.');

function refineHabitCadence(
  data: {
    type: 'habit' | 'mission';
    cadence?: HabitCadenceValue;
    weeklyFrequency?: number | null;
    durationWeeks?: DurationWeeks | null;
    monthlyFrequency?: number | null;
    durationMonths?: DurationMonths | null;
  },
  ctx: z.RefinementCtx,
) {
  if (data.type !== 'habit') return;

  if (data.cadence === 'monthly') {
    if (data.monthlyFrequency == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Informe a frequência mensal (1 a 31).',
        path: ['monthlyFrequency'],
      });
    }
    if (data.durationMonths == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Escolha o prazo em meses (3, 6 ou 12).',
        path: ['durationMonths'],
      });
    }
    return;
  }

  if (data.weeklyFrequency == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Informe a frequência semanal (1 a 7).',
      path: ['weeklyFrequency'],
    });
  }
  if (data.durationWeeks == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Escolha o prazo (3m, 6m ou 12m).',
      path: ['durationWeeks'],
    });
  }
}

const habitNodeInputSchema = z.object({
  type: z.literal('habit'),
  title: nodeTitleSchema,
  brainDumpItemId: z.string().uuid().nullable().optional(),
  cadence: habitCadenceSchema.default('weekly'),
  weeklyFrequency: weeklyFrequencySchema.nullable().optional(),
  durationWeeks: durationWeeksSchema.nullable().optional(),
  monthlyFrequency: monthlyFrequencySchema.nullable().optional(),
  durationMonths: durationMonthsSchema.nullable().optional(),
  steps: z.array(z.string()).max(0, 'Hábitos não usam sub-etapas.').optional(),
});

const missionNodeInputSchema = z.object({
  type: z.literal('mission'),
  title: nodeTitleSchema,
  brainDumpItemId: z.string().uuid().nullable().optional(),
  weeklyFrequency: z.null().optional(),
  durationWeeks: durationWeeksSchema.default(12),
  steps: z
    .array(missionStepLabelSchema)
    .max(MAX_MISSION_STEPS, `Máximo de ${MAX_MISSION_STEPS} sub-etapas por missão.`)
    .default([]),
});

export const setupNodeInputSchema = z
  .discriminatedUnion('type', [habitNodeInputSchema, missionNodeInputSchema])
  .superRefine(refineHabitCadence);

export const setupTrackInputSchema = z
  .object({
    pillarKey: pillarKeySchema,
    maxActiveNodes: z.union([z.literal(1), z.literal(2)]),
    nodes: z.array(setupNodeInputSchema).min(1, 'Cada trilha ativa precisa ter pelo menos 1 nó.'),
  })
  .refine((track) => track.maxActiveNodes <= track.nodes.length, {
    message: 'Para ativar 2 nós iniciais, a trilha precisa ter pelo menos 2 nós.',
    path: ['maxActiveNodes'],
  });

export const completeSetupSchema = z
  .object({
    tracks: z
      .array(setupTrackInputSchema)
      .min(MIN_ACTIVE_PILLARS, `Ative pelo menos ${MIN_ACTIVE_PILLARS} pilares.`)
      .max(MAX_ACTIVE_PILLARS, `Ative no máximo ${MAX_ACTIVE_PILLARS} pilares.`),
  })
  .superRefine((data, ctx) => {
    const seenPillars = new Set<string>();
    const seenBrainDumpIds = new Set<string>();
    let totalNodes = 0;
    let totalActiveNodes = 0;

    for (const track of data.tracks) {
      if (seenPillars.has(track.pillarKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Há pilares duplicados na configuração.',
          path: ['tracks'],
        });
      }
      seenPillars.add(track.pillarKey);

      totalNodes += track.nodes.length;
      totalActiveNodes += Math.min(track.maxActiveNodes, track.nodes.length);

      for (const node of track.nodes) {
        if (node.brainDumpItemId) {
          if (seenBrainDumpIds.has(node.brainDumpItemId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Um mesmo item do brain dump foi usado mais de uma vez.',
              path: ['tracks'],
            });
          }
          seenBrainDumpIds.add(node.brainDumpItemId);
        }
      }
    }

    if (totalNodes > MAX_BRAIN_DUMP_ITEMS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `O ciclo permite no máximo ${MAX_BRAIN_DUMP_ITEMS} nós distribuídos nas trilhas.`,
        path: ['tracks'],
      });
    }

    if (totalActiveNodes > MAX_GLOBAL_ACTIVE_NODES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Regra 5/25: o total global de nós ativos iniciais não pode passar de ${MAX_GLOBAL_ACTIVE_NODES}.`,
        path: ['tracks'],
      });
    }
  });

export const toggleHabitCheckinSchema = z.object({
  nodeId: z.string().uuid('Identificador de hábito inválido.'),
});

export const recordMonthlyHabitCheckinSchema = z.object({
  nodeId: z.string().uuid('Identificador de hábito inválido.'),
  action: z.enum(['add', 'undo']),
});

export const toggleMissionStepSchema = z.object({
  stepId: z.string().uuid('Identificador de sub-etapa inválido.'),
});

const ymdDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (esperado YYYY-MM-DD).');

const isoWeekNumberSchema = z
  .number()
  .int('Semana inválida.')
  .min(202001, 'Semana fora do intervalo permitido.')
  .max(210053, 'Semana fora do intervalo permitido.');

export const toggleRetroHabitCheckinSchema = z.object({
  nodeId: z.string().uuid('Identificador de hábito inválido.'),
  dateYmd: ymdDateSchema,
});

export const recordRetroMonthlyHabitCheckinSchema = z.object({
  nodeId: z.string().uuid('Identificador de hábito inválido.'),
  weekNumber: isoWeekNumberSchema,
  action: z.enum(['add', 'undo']),
});

export const toggleRetroMissionStepSchema = z.object({
  stepId: z.string().uuid('Identificador de sub-etapa inválido.'),
  weekNumber: isoWeekNumberSchema,
});

export const completeWeeklyReviewSchema = z.object({
  weekNumber: isoWeekNumberSchema,
  notes: z
    .string()
    .trim()
    .max(1000, 'A nota da revisão deve ter no máximo 1000 caracteres.')
    .optional(),
});

export const reorderTrackNodeSchema = z.object({
  nodeId: z.string().uuid('Identificador de nó inválido.'),
  direction: z.enum(['up', 'down']),
});

export const createTreeNodeSchema = z.object({
  trackId: z.string().uuid('Identificador de trilha inválido.'),
  node: setupNodeInputSchema,
});

const updateHabitTreeNodeSchema = z.object({
  type: z.literal('habit'),
  nodeId: z.string().uuid('Identificador de nó inválido.'),
  title: nodeTitleSchema,
  cadence: habitCadenceSchema.default('weekly'),
  weeklyFrequency: weeklyFrequencySchema.nullable().optional(),
  durationWeeks: durationWeeksSchema.nullable().optional(),
  monthlyFrequency: monthlyFrequencySchema.nullable().optional(),
  durationMonths: durationMonthsSchema.nullable().optional(),
});

const updateMissionStepItemSchema = z.object({
  id: z.string().uuid('Identificador de sub-etapa inválido.').optional(),
  label: missionStepLabelSchema,
});

const updateMissionTreeNodeSchema = z.object({
  type: z.literal('mission'),
  nodeId: z.string().uuid('Identificador de nó inválido.'),
  title: nodeTitleSchema,
  durationWeeks: durationWeeksSchema.default(12),
  steps: z
    .array(updateMissionStepItemSchema)
    .max(MAX_MISSION_STEPS, `Máximo de ${MAX_MISSION_STEPS} sub-etapas por missão.`)
    .default([]),
});

export const updateTreeNodeSchema = z
  .discriminatedUnion('type', [updateHabitTreeNodeSchema, updateMissionTreeNodeSchema])
  .superRefine(refineHabitCadence);

export const deleteTreeNodeSchema = z.object({
  nodeId: z.string().uuid('Identificador de nó inválido.'),
});

export const swapActiveNodeSchema = z.object({
  activeNodeId: z.string().uuid('Identificador de nó ativo inválido.'),
  targetLockedNodeId: z.string().uuid('Identificador de nó da fila inválido.'),
});

export const setTrackMaxActiveSchema = z.object({
  trackId: z.string().uuid('Identificador de trilha inválido.'),
  maxActiveNodes: z.union([z.literal(1), z.literal(2)]),
});

export type SetupNodeInput = z.infer<typeof setupNodeInputSchema>;
export type SetupTrackInput = z.infer<typeof setupTrackInputSchema>;
export type CompleteSetupInput = z.infer<typeof completeSetupSchema>;
export type ToggleHabitCheckinInput = z.infer<typeof toggleHabitCheckinSchema>;
export type ToggleMissionStepInput = z.infer<typeof toggleMissionStepSchema>;
export type UpdateTreeNodeInput = z.infer<typeof updateTreeNodeSchema>;
