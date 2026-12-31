import { PillarKey, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const FIXED_PILLARS: readonly PillarKey[] = [
  PillarKey.saude_corpo,
  PillarKey.carreira_trabalho,
  PillarKey.estudos_habilidades,
  PillarKey.financas_patrimonio,
  PillarKey.vida_pessoal,
  PillarKey.projetos_criacao,
];

async function main() {
  let owner = await prisma.user.findFirst({
    orderBy: { createdAt: 'asc' },
  });

  if (!owner) {
    owner = await prisma.user.create({
      data: {
        name: 'Owner',
        timezone: 'America/Sao_Paulo',
      },
    });
    console.log(`Seed: usuário Owner criado (${owner.id}).`);
  } else {
    console.log(`Seed: usuário Owner reutilizado (${owner.id}).`);
  }

  for (const pillarKey of FIXED_PILLARS) {
    await prisma.track.upsert({
      where: {
        userId_pillarKey: {
          userId: owner.id,
          pillarKey,
        },
      },
      // Não sobrescreve isActive/maxActiveNodes se o usuário já configurou a trilha.
      update: {},
      create: {
        userId: owner.id,
        pillarKey,
        isActive: false,
        maxActiveNodes: 1,
      },
    });
  }

  console.log(`Seed: ${FIXED_PILLARS.length} pilares fixos garantidos.`);
}

main()
  .catch((error) => {
    console.error('Seed falhou:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
