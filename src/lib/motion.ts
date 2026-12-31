/**
 * Shared motion tokens matching CSS custom properties in src/app/globals.css.
 * Single source of truth for easing curves, durations, and spring physics.
 */

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

export const SPRING_INDICATOR = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.85,
};

export const SPRING_SOFT = {
  type: 'spring' as const,
  duration: 0.4,
  bounce: 0.15,
};

export const SPRING_POP = {
  type: 'spring' as const,
  duration: 0.26,
  bounce: 0.12,
};

export const SPRING_TILT = {
  stiffness: 140,
  damping: 22,
  mass: 0.6,
};

const NON_UNIFORM_STEPS_MS = [0, 42, 76, 102, 122, 138] as const;

/**
 * Returns non-uniform, shrinking stagger delays in milliseconds.
 * Caps after 6 items so long lists stay crisp and never block interaction.
 */
export function getStaggerDelayMs(index: number): number {
  if (index <= 0) return 0;
  if (index >= NON_UNIFORM_STEPS_MS.length) {
    return NON_UNIFORM_STEPS_MS[NON_UNIFORM_STEPS_MS.length - 1];
  }
  return NON_UNIFORM_STEPS_MS[index];
}
