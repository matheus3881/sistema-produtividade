'use client';

import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { EASE_OUT } from '@/lib/motion';

interface MotionProviderProps {
  children: ReactNode;
}

export function MotionProvider({ children }: MotionProviderProps) {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: EASE_OUT, duration: 0.2 }}>
      {children}
    </MotionConfig>
  );
}
