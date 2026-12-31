'use client';

import { motion, useReducedMotion } from 'motion/react';
import { Sparkles, Trophy, X } from 'lucide-react';
import { EASE_OUT, SPRING_POP } from '@/lib/motion';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import type { MasteryNotice } from './types';

interface MasteryBannerProps {
  notice: MasteryNotice;
  onDismiss: () => void;
}

export function MasteryBanner({ notice, onDismiss }: MasteryBannerProps) {
  const pillar = PILLAR_BY_KEY[notice.pillarKey];
  const reduce = useReducedMotion();

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="flex items-start gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.08] p-4 text-emerald-100 shadow-[inset_0_1px_0_rgba(52,211,153,0.16),0_12px_32px_-16px_rgba(52,211,153,0.28)]"
    >
      <motion.div
        initial={reduce ? false : { scale: 0.8, rotate: -8 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={SPRING_POP}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-400/15 text-emerald-300"
      >
        <Trophy className="h-4.5 w-4.5" aria-hidden="true" />
      </motion.div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-semibold text-emerald-200">
          Habilidade dominada (100%): <span className="text-white">{notice.masteredTitle}</span>
        </p>

        {notice.unlockedTitle ? (
          <p className="flex items-center gap-1.5 text-xs text-emerald-100/85">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>
              Desbloqueado em <strong>{pillar.shortLabel}</strong>:{' '}
              <strong className="text-white">{notice.unlockedTitle}</strong>
            </span>
          </p>
        ) : notice.trackCompleted ? (
          <p className="text-xs text-emerald-100/85">
            Todos os nós da trilha <strong>{pillar.label}</strong> foram conquistados.
          </p>
        ) : (
          <p className="text-xs text-emerald-100/85">
            O próximo nó de <strong>{pillar.shortLabel}</strong> permanece na fila respeitando o limite atual de nós ativos.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fechar aviso"
        className="pressable flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-lg text-emerald-200/75 hover:bg-emerald-400/15 hover:text-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </motion.div>
  );
}
