import type { ReactNode } from 'react';
import { Database } from 'lucide-react';
import { AppNavigation } from '@/components/layout/AppNavigation';
import { EditModeBanner } from '@/components/layout/EditModeBanner';
import { getOptionalOwnerState, requireSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSession();
  const { user, dbConnected } = await getOptionalOwnerState();

  const unlockedUntil = user?.editUnlockedUntil ?? null;
  const isTreeUnlocked = unlockedUntil !== null && unlockedUntil.getTime() > Date.now();

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] text-[var(--text-primary)]">
      <AppNavigation isTreeUnlocked={isTreeUnlocked} />

      <div className="flex min-h-dvh flex-col pt-14 pb-20 lg:pt-0 lg:pb-0 lg:pl-60">
        {isTreeUnlocked && unlockedUntil ? (
          <EditModeBanner unlockedUntilIso={unlockedUntil.toISOString()} />
        ) : null}

        {!dbConnected ? (
          <div
            role="status"
            className="flex items-center gap-2 border-b border-white/[0.07] bg-[#111114] px-4 py-2 text-xs text-zinc-400 lg:px-8"
          >
            <Database className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            <span>
              Banco PostgreSQL ainda não conectado. Configure{' '}
              <code className="font-mono text-zinc-200">.env</code> e rode migration + seed.
            </span>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
