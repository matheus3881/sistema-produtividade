'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Lock, LockOpen } from 'lucide-react';
import {
  deleteTreeNodeAction,
  reorderTrackNodeAction,
  setTrackMaxActiveAction,
  swapActiveNodeAction,
} from '@/actions/tree';
import { EASE_OUT, SPRING_INDICATOR } from '@/lib/motion';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { calculateProgressPercent } from '@/lib/xp';
import { NodeEditModal, type NodeEditModalState } from './NodeEditModal';
import { NodeReportDrawer } from './NodeReportDrawer';
import { TrackColumn } from './TrackColumn';
import type { TreeNodeItem, TreeTrackItem } from './types';

interface SkillTreeViewProps {
  tracks: TreeTrackItem[];
  isEditMode: boolean;
  globalActiveCount: number;
}

const DESKTOP_GRID_COLS: Record<number, string> = {
  1: 'lg:grid-cols-1',
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-5',
};

const CORE_RING_RADIUS = 37;
const CORE_RING_CIRCUMFERENCE = 2 * Math.PI * CORE_RING_RADIUS;
const CORE_OUTER_OCTAGON_D =
  'M 52 5 L 76 5 L 99 28 L 99 76 L 76 99 L 28 99 L 5 76 L 5 28 L 28 5 Z';

function buildBusPathD(colCenterX: number): string {
  if (Math.abs(colCenterX - 500) < 10) {
    return 'M 500 0 L 500 88';
  }
  const dir = colCenterX > 500 ? 1 : -1;
  const bevel = Math.min(20, Math.abs(colCenterX - 500) / 2);
  return `M 500 0 L 500 24 L ${500 + dir * bevel} 44 L ${colCenterX - dir * bevel} 44 L ${colCenterX} 64 L ${colCenterX} 88`;
}

export function SkillTreeView({ tracks, isEditMode, globalActiveCount }: SkillTreeViewProps) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [activeTabId, setActiveTabId] = useState<string>(tracks[0]?.id ?? '');
  const [selectedNode, setSelectedNode] = useState<TreeNodeItem | null>(null);
  const [hoveredTarget, setHoveredTarget] = useState<{ trackId: string; nodeIndex: number } | null>(
    null,
  );
  const [editModal, setEditModal] = useState<NodeEditModalState | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const activeMobileTrack = tracks.find((t) => t.id === activeTabId) ?? tracks[0] ?? null;

  let selectedTarget: { trackId: string; nodeIndex: number } | null = null;
  if (selectedNode) {
    for (const track of tracks) {
      const idx = track.nodes.findIndex((n) => n.id === selectedNode.id);
      if (idx !== -1) {
        selectedTarget = { trackId: track.id, nodeIndex: idx };
        break;
      }
    }
  }
  const focusTarget = hoveredTarget ?? selectedTarget;

  let masteredTotal = 0;
  let activeTotal = 0;
  let lockedTotal = 0;
  let cycleCompletedXp = 0;
  let cycleTargetXp = 0;

  for (const track of tracks) {
    for (const node of track.nodes) {
      if (node.status === 'mastered') masteredTotal += 1;
      else if (node.status === 'active') activeTotal += 1;
      else lockedTotal += 1;
      cycleCompletedXp += Math.min(node.completedUnits, node.targetUnits);
      cycleTargetXp += node.targetUnits;
    }
  }

  const totalNodes = masteredTotal + activeTotal + lockedTotal;
  const overallPercent = calculateProgressPercent(cycleCompletedXp, cycleTargetXp);
  const coreLevel = masteredTotal + 1;
  const coreDashOffset = CORE_RING_CIRCUMFERENCE * (1 - overallPercent / 100);
  const desktopColsClass = DESKTOP_GRID_COLS[tracks.length] ?? 'lg:grid-cols-3';

  async function handleReorderNode(nodeId: string, direction: 'up' | 'down') {
    setEditError(null);
    setBusyKey(`reorder:${nodeId}`);
    try {
      const result = await reorderTrackNodeAction({ nodeId, direction });
      if (!result.ok) {
        setEditError(result.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteNode(nodeId: string) {
    setEditError(null);
    setBusyKey(`delete:${nodeId}`);
    try {
      const result = await deleteTreeNodeAction({ nodeId });
      if (!result.ok) {
        setEditError(result.error);
        return;
      }
      if (selectedNode?.id === nodeId) setSelectedNode(null);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSwapActiveNode(activeNodeId: string, targetLockedNodeId: string) {
    setEditError(null);
    setBusyKey(`swap:${targetLockedNodeId}`);
    try {
      const result = await swapActiveNodeAction({ activeNodeId, targetLockedNodeId });
      if (!result.ok) {
        setEditError(result.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSetMaxActive(trackId: string, maxActiveNodes: 1 | 2) {
    setEditError(null);
    setBusyKey(`max:${trackId}`);
    try {
      const result = await setTrackMaxActiveAction({ trackId, maxActiveNodes });
      if (!result.ok) {
        setEditError(result.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  const columnEditProps = isEditMode
    ? {
        isEditMode: true,
        globalActiveCount,
        busyKey,
        onEditNode: (node: TreeNodeItem) => setEditModal({ mode: 'edit', node }),
        onAddNode: (track: TreeTrackItem) =>
          setEditModal({ mode: 'create', trackId: track.id, pillarKey: track.pillarKey }),
        onReorderNode: (nodeId: string, direction: 'up' | 'down') =>
          void handleReorderNode(nodeId, direction),
        onDeleteNode: (nodeId: string) => void handleDeleteNode(nodeId),
        onSwapActiveNode: (activeNodeId: string, targetLockedNodeId: string) =>
          void handleSwapActiveNode(activeNodeId, targetLockedNodeId),
        onSetMaxActive: (trackId: string, value: 1 | 2) => void handleSetMaxActive(trackId, value),
      }
    : {};

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Árvore de Habilidades
          </h1>
          <p className="text-sm text-zinc-400 tabular-nums">
            <span className="text-zinc-200">{masteredTotal}</span> dominados ·{' '}
            <span className="text-zinc-200">{activeTotal}</span> ativos ·{' '}
            <span>{lockedTotal}</span> na fila
          </p>
        </div>

        <Link
          href="/revisao"
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
            isEditMode ? 'btn-amber' : 'btn-secondary'
          }`}
        >
          {isEditMode ? (
            <LockOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
          )}
          {isEditMode ? 'Edição liberada' : 'Desbloquear edição'}
        </Link>
      </header>

      {editError ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {editError}
        </p>
      ) : null}

      {/* Tactical schematic dot-matrix canvas */}
      <div className="tree-schematic-canvas relative overflow-x-clip rounded-2xl border border-white/[0.08] p-4 sm:p-6 lg:p-8">
        {/* Corner architectural registration ticks */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 h-2.5 w-2.5 border-t border-l border-white/15"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 h-2.5 w-2.5 border-t border-r border-white/15"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 h-2.5 w-2.5 border-b border-l border-white/15"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 bottom-3 h-2.5 w-2.5 border-r border-b border-white/15"
        />

        {/* Top subtle monospace telemetry & legend strip */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 px-1 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
          <span className="tabular-nums">SYS // {activeTotal} ATIVOS</span>
          <div className="flex items-center gap-3.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-sm bg-emerald-400" aria-hidden="true" />
              Dominado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" aria-hidden="true" />
              Ativo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-sm border border-zinc-600" aria-hidden="true" />
              Na fila
            </span>
          </div>
        </div>

        {/* Mobile (< lg): compact geometric core + tactile pillar tabs + vertical track */}
        <div className="space-y-5 lg:hidden">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#111114]/90 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden="true">
                <path
                  d="M 20 3 L 29 3 L 37 11 L 37 29 L 29 37 L 11 37 L 3 29 L 3 11 L 11 3 Z"
                  fill="#09090b"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1.2"
                />
                <circle
                  cx="20"
                  cy="20"
                  r="13"
                  fill="none"
                  stroke="rgba(56,189,248,0.28)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                  className="tree-orbit-cw"
                />
                <path
                  d="M 20 12 L 28 20 L 20 28 L 12 20 Z"
                  fill="rgba(56,189,248,0.1)"
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                />
                <circle
                  cx="20"
                  cy="20"
                  r="2"
                  fill="#38bdf8"
                  className="tree-core-breathe"
                />
              </svg>
              <div>
                <p className="font-mono text-[11px] font-semibold tracking-wider text-zinc-100 uppercase tabular-nums">
                  Core · LVL {coreLevel}
                </p>
                <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                  {masteredTotal}/{totalNodes} dominados
                </p>
              </div>
            </div>
            <span className="font-mono text-sm font-semibold text-zinc-100 tabular-nums">
              {overallPercent}%
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Pilares ativos"
            className="flex max-w-full gap-2 overflow-x-auto pb-1"
          >
            {tracks.map((track) => {
              const pillar = PILLAR_BY_KEY[track.pillarKey];
              const isSelected = activeMobileTrack?.id === track.id;
              const masteredCount = track.nodes.filter((n) => n.status === 'mastered').length;

              return (
                <button
                  key={track.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveTabId(track.id);
                    setHoveredTarget(null);
                  }}
                  className={`pressable relative flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25 ${
                    isSelected
                      ? 'border-transparent text-zinc-100'
                      : 'border-white/[0.08] bg-[#111114]/70 text-zinc-400 hover:border-white/[0.15] hover:text-zinc-200'
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="tree-mobile-tab"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg border bg-[#18181c]"
                      style={{ borderColor: `${pillar.accentHex}88` }}
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="relative z-10 h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: isSelected ? pillar.accentHex : 'rgba(255,255,255,0.2)',
                    }}
                  />
                  <span className="relative z-10">{pillar.shortLabel}</span>
                  <span className="relative z-10 font-mono text-[10px] text-zinc-500 tabular-nums">
                    {masteredCount}/{track.nodes.length}
                  </span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {activeMobileTrack ? (
              <motion.div
                key={activeMobileTrack.id}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="mx-auto flex w-full max-w-[360px] flex-col items-center pb-4"
              >
                <TrackColumn
                  track={activeMobileTrack}
                  trackIndex={0}
                  selectedNodeId={selectedNode?.id ?? null}
                  highlightNodeIndex={
                    focusTarget?.trackId === activeMobileTrack.id ? focusTarget.nodeIndex : null
                  }
                  isTrackHighlighted={focusTarget?.trackId === activeMobileTrack.id}
                  isTrackDimmed={false}
                  onSelectNode={setSelectedNode}
                  onHoverNode={(nodeIndex) =>
                    setHoveredTarget(
                      nodeIndex === null ? null : { trackId: activeMobileTrack.id, nodeIndex },
                    )
                  }
                  {...columnEditProps}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Desktop (>= lg): Central Core Emblem -> Chamfered SVG Circuit Bus -> Tracks */}
        <div className="hidden lg:block">
          {/* Central Core Emblem */}
          <div className="flex flex-col items-center">
            <div className="relative flex h-[104px] w-[104px] items-center justify-center">
              <svg
                viewBox="0 0 104 104"
                className="h-full w-full overflow-visible"
                aria-hidden="true"
              >
                {/* Outer chamfered octagon frame */}
                <path
                  d={CORE_OUTER_OCTAGON_D}
                  fill="#0c0c0f"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="1.2"
                />

                {/* Outer slow clockwise orbital ring */}
                <circle
                  cx="52"
                  cy="52"
                  r="43"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="1"
                  strokeDasharray="6 8 1 8"
                  className="tree-orbit-cw"
                />

                {/* Inner counter-clockwise orbital ring */}
                <circle
                  cx="52"
                  cy="52"
                  r="31"
                  fill="none"
                  stroke="rgba(56,189,248,0.28)"
                  strokeWidth="1"
                  strokeDasharray="12 10"
                  className="tree-orbit-ccw"
                />

                {/* Live XP circular progress track & arc */}
                <g transform="rotate(-90 52 52)">
                  <circle
                    cx="52"
                    cy="52"
                    r={CORE_RING_RADIUS}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="52"
                    cy="52"
                    r={CORE_RING_RADIUS}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={CORE_RING_CIRCUMFERENCE}
                    strokeDashoffset={coreDashOffset}
                    style={{ transition: 'stroke-dashoffset 550ms var(--ease-out)' }}
                  />
                </g>

                {/* Inner diamond reticle */}
                <path
                  d="M 52 28 L 76 52 L 52 76 L 28 52 Z"
                  fill="#111114"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="1"
                />
              </svg>

              {/* Center Level readout & breathing indicator */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
                <span
                  aria-hidden="true"
                  className="tree-core-breathe h-1.5 w-1.5 rounded-full bg-sky-400"
                />
                <span className="font-mono text-[10px] font-semibold tracking-wider text-zinc-100 uppercase tabular-nums">
                  LVL {coreLevel}
                </span>
              </div>
            </div>

            <p className="mt-2 font-mono text-[11px] text-zinc-400 tabular-nums">
              {masteredTotal}/{totalNodes} dominados · {overallPercent}%
            </p>
          </div>

          {/* Animated chamfered SVG circuit bus */}
          {tracks.length > 0 ? (
            <svg
              viewBox="0 0 1000 88"
              preserveAspectRatio="none"
              className="mt-2 block h-[88px] w-full overflow-visible"
              aria-hidden="true"
            >
              {tracks.map((track, idx) => {
                const pillar = PILLAR_BY_KEY[track.pillarKey];
                const colCenterX = ((idx + 0.5) / tracks.length) * 1000;
                const isTrackLit = track.nodes.some(
                  (n) => n.status === 'active' || n.status === 'mastered',
                );
                const isTrackFocused = focusTarget?.trackId === track.id;
                const isOtherTrackFocused = focusTarget !== null && !isTrackFocused;
                const d = buildBusPathD(colCenterX);
                const drawDelayMs = idx * 60;
                const pulseClass = isTrackFocused
                  ? 'tree-trace-pulse-fast'
                  : track.nodes.some((n) => n.status === 'active')
                    ? 'tree-trace-pulse'
                    : 'tree-trace-pulse-calm';

                return (
                  <g
                    key={track.id}
                    style={{
                      opacity: isOtherTrackFocused ? 0.28 : 1,
                      transition: 'opacity 200ms var(--ease-out)',
                    }}
                  >
                    {isTrackLit ? (
                      <>
                        {/* Base rail */}
                        <path
                          d={d}
                          fill="none"
                          stroke={`${pillar.accentHex}30`}
                          strokeWidth={isTrackFocused ? '2.2' : '1.4'}
                          vectorEffect="non-scaling-stroke"
                        />
                        {/* Animated draw-on line */}
                        <path
                          d={d}
                          pathLength="100"
                          fill="none"
                          stroke={pillar.accentHex}
                          strokeOpacity={isTrackFocused ? 1 : 0.72}
                          strokeWidth={isTrackFocused ? '2.2' : '1.5'}
                          vectorEffect="non-scaling-stroke"
                          className="tree-trace-draw"
                          style={{ animationDelay: `${drawDelayMs}ms` }}
                        />
                        {/* Continuous traveling data packet */}
                        <path
                          d={d}
                          pathLength="100"
                          fill="none"
                          stroke="#f4f4f5"
                          strokeOpacity={isTrackFocused ? 0.95 : 0.75}
                          strokeWidth={isTrackFocused ? '2.4' : '1.8'}
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                          className={pulseClass}
                        />
                      </>
                    ) : (
                      <path
                        d={d}
                        fill="none"
                        stroke={
                          isTrackFocused ? 'rgba(244,244,245,0.4)' : 'rgba(255,255,255,0.1)'
                        }
                        strokeWidth="1.25"
                        strokeDasharray="4 4"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          ) : null}

          {/* Track columns aligned with bus SVG centers */}
          <div className={`grid items-start gap-0 ${desktopColsClass}`}>
            {tracks.map((track, idx) => {
              const isFocused = focusTarget?.trackId === track.id;
              const isOtherFocused = focusTarget !== null && !isFocused;

              return (
                <TrackColumn
                  key={track.id}
                  track={track}
                  trackIndex={idx}
                  selectedNodeId={selectedNode?.id ?? null}
                  highlightNodeIndex={isFocused && focusTarget ? focusTarget.nodeIndex : null}
                  isTrackHighlighted={isFocused}
                  isTrackDimmed={isOtherFocused}
                  onSelectNode={setSelectedNode}
                  onHoverNode={(nodeIndex) =>
                    setHoveredTarget(nodeIndex === null ? null : { trackId: track.id, nodeIndex })
                  }
                  {...columnEditProps}
                />
              );
            })}
          </div>
        </div>
      </div>

      <NodeReportDrawer node={selectedNode} onClose={() => setSelectedNode(null)} />
      {isEditMode ? (
        <NodeEditModal
          state={editModal}
          onClose={() => setEditModal(null)}
          onSaved={() => {
            setEditModal(null);
            router.refresh();
          }}
        />
      ) : null}
    </section>
  );
}
