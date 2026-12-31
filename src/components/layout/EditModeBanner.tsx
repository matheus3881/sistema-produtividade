'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Loader2, Lock } from 'lucide-react';
import { lockTreeEditAction } from '@/actions/review';

interface EditModeBannerProps {
  unlockedUntilIso: string;
}

export function EditModeBanner({ unlockedUntilIso }: EditModeBannerProps) {
  const router = useRouter();
  const [isLocking, setIsLocking] = useState(false);

  const remainingMinutes = Math.max(
    1,
    Math.ceil((new Date(unlockedUntilIso).getTime() - Date.now()) / 60_000),
  );

  async function handleLock() {
    setIsLocking(true);
    try {
      await lockTreeEditAction();
      router.refresh();
    } finally {
      setIsLocking(false);
    }
  }

  return (
    <div
      role="status"
      className="banner-enter flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/20 bg-amber-400/[0.07] px-4 py-2 text-xs text-amber-200 lg:px-8"
    >
      <div className="flex items-center gap-2">
        <span
          className="status-dot-pulse h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400 text-amber-400"
          aria-hidden="true"
        />
        <span>
          Edição da árvore liberada ·{' '}
          <span className="font-mono tabular-nums">~{remainingMinutes} min</span> restantes
        </span>
      </div>

      <div className="flex items-center gap-3">
        <Link
          href="/arvore"
          className="link-arrow-nudge inline-flex items-center gap-1 font-medium text-amber-200 underline decoration-amber-400/50 underline-offset-2 transition-colors hover:text-white"
        >
          <span>Abrir Árvore</span>
          <ArrowRight className="btn-arrow h-3 w-3" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => void handleLock()}
          disabled={isLocking}
          className="btn-amber inline-flex min-h-7 items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-medium disabled:opacity-50"
        >
          {isLocking ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : (
            <Lock className="h-3 w-3" aria-hidden="true" />
          )}
          Travar Árvore
        </button>
      </div>
    </div>
  );
}
