import Link from 'next/link';
import { ArrowRight, CheckCircle2, Database, GitBranch } from 'lucide-react';
import { SetupWizard } from '@/components/setup/SetupWizard';
import type { InitialBrainDumpItem, InitialTrackState } from '@/components/setup/types';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { requireSession } from '@/lib/auth';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

interface SetupSummaryTrack {
  id: string;
  pillarKey: InitialTrackState['pillarKey'];
  activeCount: number;
  lockedCount: number;
  masteredCount: number;
}

export default async function SetupPage() {
  await requireSession();

  let dbUnavailable = false;
  let needsSeed = false;
  let setupCompletedAt: Date | null = null;
  let draftItems: InitialBrainDumpItem[] = [];
  let initialTracks: InitialTrackState[] = [];
  let completedSummary: SetupSummaryTrack[] = [];

  try {
    const owner = await prisma.user.findFirst({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        setupCompletedAt: true,
      },
    });

    if (!owner) {
      needsSeed = true;
    } else {
      setupCompletedAt = owner.setupCompletedAt;

      const tracks = await prisma.track.findMany({
        where: { userId: owner.id },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          pillarKey: true,
          isActive: true,
          maxActiveNodes: true,
          nodes: {
            select: { status: true },
          },
        },
      });

      if (tracks.length < 6) {
        needsSeed = true;
      } else if (owner.setupCompletedAt) {
        completedSummary = tracks
          .filter((t) => t.isActive)
          .map((t) => ({
            id: t.id,
            pillarKey: t.pillarKey,
            activeCount: t.nodes.filter((n) => n.status === 'active').length,
            lockedCount: t.nodes.filter((n) => n.status === 'locked').length,
            masteredCount: t.nodes.filter((n) => n.status === 'mastered').length,
          }));
      } else {
        const items = await prisma.brainDumpItem.findMany({
          where: { userId: owner.id, status: 'draft' },
          orderBy: { position: 'asc' },
          select: {
            id: true,
            content: true,
            position: true,
            suggestedPillar: true,
          },
        });

        draftItems = items;
        initialTracks = tracks.map((t) => ({
          id: t.id,
          pillarKey: t.pillarKey,
          isActive: t.isActive,
          maxActiveNodes: t.maxActiveNodes === 2 ? 2 : 1,
        }));
      }
    }
  } catch (error) {
    console.warn('SetupPage: erro ao carregar dados.', error instanceof Error ? error.message : 'unknown');
    dbUnavailable = true;
  }

  return (
    <section className="space-y-6">
      <header className="space-y-0.5">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Setup</h1>
        <p className="text-sm text-zinc-400">
          Organize até 25 ideias, escolha de 3 a 5 pilares e ative sua árvore.
        </p>
      </header>

      {dbUnavailable || needsSeed ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-6">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="space-y-2 text-sm text-amber-100">
              <h2 className="font-semibold">
                {dbUnavailable
                  ? 'Banco de dados indisponível'
                  : 'Seed inicial ainda não executado'}
              </h2>
              <p className="text-xs text-amber-200/85">
                Configure <code className="font-mono text-white">.env</code> e rode os comandos abaixo antes de usar o Setup:
              </p>
              <pre className="overflow-x-auto rounded-lg border border-amber-400/20 bg-[#09090b] p-3 font-mono text-xs text-zinc-200">
                <code>npx.cmd prisma migrate deploy{'\n'}npx.cmd prisma db seed</code>
              </pre>
            </div>
          </div>
        </div>
      ) : setupCompletedAt ? (
        <div className="surface-card space-y-5 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-zinc-100">Árvore já ativada</h2>
              <p className="text-sm text-zinc-400">
                O setup inicial foi concluído. Para editar, reordenar ou substituir nós durante o ciclo, use o desbloqueio na{' '}
                <Link href="/revisao" className="text-zinc-200 underline decoration-white/30 underline-offset-2 hover:text-white">
                  Revisão Semanal
                </Link>
                .
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {completedSummary.map((track) => {
              const pillar = PILLAR_BY_KEY[track.pillarKey];
              return (
                <div
                  key={track.id}
                  className="rounded-lg border border-white/[0.08] bg-[#09090b] p-4"
                >
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: pillar.accentHex }}
                    />
                    <PillarIcon icon={pillar.icon} className="h-4 w-4" color={pillar.accentHex} />
                    <span className="text-sm font-semibold text-zinc-100">{pillar.label}</span>
                  </div>
                  <p className="mt-2 font-mono text-xs text-zinc-500 tabular-nums">
                    {track.activeCount} ativos · {track.lockedCount} fila · {track.masteredCount}{' '}
                    conquistados
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/hoje"
              className="pressable inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-100 px-4 text-sm font-semibold text-zinc-950 hover:bg-white"
            >
              Ir para Hoje
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/arvore"
              className="pressable inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/[0.1] bg-[#09090b] px-4 text-sm font-medium text-zinc-200 hover:border-white/[0.18] hover:bg-white/[0.04]"
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              Ver Árvore
            </Link>
          </div>
        </div>
      ) : (
        <SetupWizard initialItems={draftItems} initialTracks={initialTracks} />
      )}
    </section>
  );
}
