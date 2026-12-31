import type { PillarKey } from '@prisma/client';

export interface PillarMeta {
  key: PillarKey;
  label: string;
  shortLabel: string;
  accentHex: string;
  icon: 'heart-pulse' | 'briefcase' | 'book-open' | 'wallet' | 'users' | 'rocket';
}

export const PILLAR_LIST: readonly PillarMeta[] = [
  {
    key: 'saude_corpo',
    label: 'Saúde & Corpo',
    shortLabel: 'Saúde',
    accentHex: '#34D399',
    icon: 'heart-pulse',
  },
  {
    key: 'carreira_trabalho',
    label: 'Carreira & Trabalho',
    shortLabel: 'Carreira',
    accentHex: '#60A5FA',
    icon: 'briefcase',
  },
  {
    key: 'estudos_habilidades',
    label: 'Estudos & Habilidades',
    shortLabel: 'Estudos',
    accentHex: '#38BDF8',
    icon: 'book-open',
  },
  {
    key: 'financas_patrimonio',
    label: 'Finanças & Patrimônio',
    shortLabel: 'Finanças',
    accentHex: '#FBBF24',
    icon: 'wallet',
  },
  {
    key: 'vida_pessoal',
    label: 'Vida Pessoal & Relações',
    shortLabel: 'Vida Pessoal',
    accentHex: '#F472B6',
    icon: 'users',
  },
  {
    key: 'projetos_criacao',
    label: 'Projetos & Criação',
    shortLabel: 'Projetos',
    accentHex: '#A78BFA',
    icon: 'rocket',
  },
] as const;

export const PILLAR_BY_KEY: Record<PillarKey, PillarMeta> = Object.fromEntries(
  PILLAR_LIST.map((pillar) => [pillar.key, pillar]),
) as Record<PillarKey, PillarMeta>;
