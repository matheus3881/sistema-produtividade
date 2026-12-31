'use client';

import type { ReactNode } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { Check, Lock, Zap } from 'lucide-react';
import { EASE_OUT, SPRING_TILT } from '@/lib/motion';

interface LoginSceneProps {
  children: ReactNode;
}

const NODE_OCTAGON_D = 'M 22 4 L 38 4 L 56 22 L 56 38 L 38 56 L 22 56 L 4 38 L 4 22 Z';
const CORE_OCTAGON_D = 'M 36 4 L 64 4 L 96 36 L 96 64 L 64 96 L 36 96 L 4 64 L 4 36 Z';

export function LoginScene({ children }: LoginSceneProps) {
  const reduce = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const smoothX = useSpring(pointerX, SPRING_TILT);
  const smoothY = useSpring(pointerY, SPRING_TILT);

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-5.5, 5.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [4.5, -4.5]);
  const glowX = useTransform(smoothX, [-0.5, 0.5], [-16, 16]);
  const glowY = useTransform(smoothY, [-0.5, 0.5], [-12, 12]);

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (reduce || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
  }

  function handlePointerLeave() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <div
      className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Left showcase: interactive schematic preview (desktop) */}
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.06, ease: EASE_OUT }}
        className="relative hidden flex-col justify-center lg:col-span-7 lg:flex"
      >
        {/* Subtle interactive radial light */}
        <motion.div
          aria-hidden="true"
          style={reduce ? undefined : { x: glowX, y: glowY }}
          className="ambient-float pointer-events-none absolute top-1/2 left-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400/[0.08] blur-3xl"
        />

        {/* Tiltable schematic card */}
        <div style={{ perspective: '1000px' }}>
          <motion.div
            style={
              reduce
                ? undefined
                : {
                    rotateX,
                    rotateY,
                    transformStyle: 'preserve-3d',
                  }
            }
            className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0c0c0f]/80 p-8 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm"
          >
            {/* Corner registration ticks matching /arvore */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 left-3 h-2.5 w-2.5 border-t border-l border-white/20"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 right-3 h-2.5 w-2.5 border-t border-r border-white/20"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-3 h-2.5 w-2.5 border-b border-l border-white/20"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 bottom-3 h-2.5 w-2.5 border-r border-b border-white/20"
            />

            {/* Top telemetry bar */}
            <div className="mb-8 flex items-center justify-between font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400 tree-core-breathe" />
                REGRA 5/25 · ONLINE
              </span>
              <span className="tabular-nums">SYS // v1.0</span>
            </div>

            {/* Miniature schematic circuit */}
            <div className="relative mx-auto flex max-w-md flex-col items-center py-2">
              {/* Central core */}
              <div className="relative flex h-24 w-24 items-center justify-center">
                <svg
                  viewBox="0 0 100 100"
                  className="h-full w-full overflow-visible"
                  aria-hidden="true"
                >
                  <path
                    d={CORE_OCTAGON_D}
                    fill="#09090b"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="1"
                    strokeDasharray="6 8 1 8"
                    className="tree-orbit-cw"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="30"
                    fill="none"
                    stroke="rgba(56,189,248,0.38)"
                    strokeWidth="1.1"
                    strokeDasharray="14 10"
                    className="tree-orbit-ccw"
                  />
                  <path
                    d="M 50 28 L 72 50 L 50 72 L 28 50 Z"
                    fill="rgba(56,189,248,0.08)"
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="3"
                    fill="#38bdf8"
                    className="tree-core-breathe"
                  />
                </svg>
                <span className="sr-only">Núcleo da Árvore de Habilidades</span>
              </div>

              {/* SVG bus lines */}
              <svg
                viewBox="0 0 360 64"
                className="h-16 w-full overflow-visible"
                aria-hidden="true"
              >
                {/* Left trace (emerald mastered) */}
                <path
                  d="M 180 0 L 180 18 L 60 40 L 60 64"
                  fill="none"
                  stroke="rgba(52,211,153,0.28)"
                  strokeWidth="1.5"
                />
                <path
                  d="M 180 0 L 180 18 L 60 40 L 60 64"
                  pathLength="100"
                  fill="none"
                  stroke="#34d399"
                  strokeOpacity="0.85"
                  strokeWidth="1.6"
                  className="tree-trace-draw"
                  style={{ animationDelay: '180ms' }}
                />
                <path
                  d="M 180 0 L 180 18 L 60 40 L 60 64"
                  pathLength="100"
                  fill="none"
                  stroke="#f4f4f5"
                  strokeOpacity="0.8"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="tree-trace-pulse-calm"
                />

                {/* Center trace (cyan active) */}
                <path
                  d="M 180 0 L 180 64"
                  fill="none"
                  stroke="rgba(56,189,248,0.32)"
                  strokeWidth="1.5"
                />
                <path
                  d="M 180 0 L 180 64"
                  pathLength="100"
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity="0.92"
                  strokeWidth="1.8"
                  className="tree-trace-draw"
                  style={{ animationDelay: '250ms' }}
                />
                <path
                  d="M 180 0 L 180 64"
                  pathLength="100"
                  fill="none"
                  stroke="#f4f4f5"
                  strokeOpacity="0.95"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  className="tree-trace-pulse"
                />

                {/* Right trace (muted queued) */}
                <path
                  d="M 180 0 L 180 18 L 300 40 L 300 64"
                  fill="none"
                  stroke="rgba(255,255,255,0.13)"
                  strokeWidth="1.25"
                  strokeDasharray="4 4"
                />
              </svg>

              {/* 3 miniature schematic nodes */}
              <div className="grid w-full grid-cols-3 gap-4 text-center">
                <div className="tree-node-enter flex flex-col items-center gap-2" style={{ animationDelay: '220ms' }}>
                  <div className="relative flex h-14 w-14 items-center justify-center">
                    <svg viewBox="0 0 60 60" className="absolute inset-0 h-full w-full" aria-hidden="true">
                      <path
                        d={NODE_OCTAGON_D}
                        fill="rgba(52,211,153,0.12)"
                        stroke="#34d399"
                        strokeWidth="1.6"
                      />
                    </svg>
                    <Check className="relative h-4 w-4 stroke-[2.5] text-emerald-300" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-[10px] tracking-wide text-emerald-300 uppercase">
                    Dominado
                  </span>
                </div>

                <div className="tree-node-enter flex flex-col items-center gap-2" style={{ animationDelay: '290ms' }}>
                  <div className="relative flex h-14 w-14 items-center justify-center">
                    <svg viewBox="0 0 60 60" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                      <circle
                        cx="30"
                        cy="30"
                        r="28"
                        fill="none"
                        stroke="rgba(56,189,248,0.4)"
                        strokeWidth="1"
                        strokeDasharray="6 8"
                        className="tree-orbit-cw-node"
                      />
                      <path
                        d={NODE_OCTAGON_D}
                        fill="rgba(56,189,248,0.1)"
                        stroke="#38bdf8"
                        strokeWidth="1.8"
                      />
                    </svg>
                    <Zap className="relative h-4 w-4 text-sky-300" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-[10px] tracking-wide text-sky-300 uppercase">
                    Em foco
                  </span>
                </div>

                <div className="tree-node-enter flex flex-col items-center gap-2" style={{ animationDelay: '350ms' }}>
                  <div className="relative flex h-14 w-14 items-center justify-center">
                    <svg viewBox="0 0 60 60" className="absolute inset-0 h-full w-full" aria-hidden="true">
                      <path
                        d={NODE_OCTAGON_D}
                        fill="#0c0c0f"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth="1.25"
                        strokeDasharray="4 3"
                      />
                    </svg>
                    <Lock className="relative h-4 w-4 text-zinc-500" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-[10px] tracking-wide text-zinc-500 uppercase">
                    Na fila
                  </span>
                </div>
              </div>
            </div>

            {/* Editorial copy */}
            <div className="mt-9 space-y-2 border-t border-white/[0.07] pt-6">
              <h2 className="text-xl font-semibold tracking-tight text-zinc-100">
                Foco diário com progressão clara.
              </h2>
              <p className="max-w-md text-sm leading-relaxed text-zinc-400">
                Organize seus pilares fixos, conclua check-ins atômicos e acumule XP sem ruído visual.
              </p>
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Right column: crisp login card (Lead element on mobile & primary action on desktop) */}
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: EASE_OUT }}
        className="w-full lg:col-span-5"
      >
        {children}
      </motion.div>
    </div>
  );
}
