'use client';

import { motion, useReducedMotion } from 'motion/react';
import { EASE_OUT } from '@/lib/motion';

interface AnimatedCheckProps {
  checked: boolean;
  className?: string;
  strokeWidth?: number;
}

export function AnimatedCheck({
  checked,
  className = 'h-3.5 w-3.5',
  strokeWidth = 2.75,
}: AnimatedCheckProps) {
  const reduce = useReducedMotion();

  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <motion.path
        d="M3.25 8.4L6.5 11.65L12.75 4.75"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{
          pathLength: checked ? 1 : 0,
          opacity: checked ? 1 : 0,
        }}
        transition={
          reduce
            ? { duration: 0.12, ease: EASE_OUT }
            : {
                pathLength: { duration: checked ? 0.22 : 0.12, ease: EASE_OUT },
                opacity: { duration: checked ? 0.1 : 0.1, ease: EASE_OUT },
              }
        }
      />
    </svg>
  );
}
