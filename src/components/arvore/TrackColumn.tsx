'use client';

import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Pencil,
  Plus,
  Trash2,
  Trophy,
} from 'lucide-react';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { MAX_GLOBAL_ACTIVE_NODES } from '@/lib/validators';
import { calculateProgressPercent } from '@/lib/xp';
import { ConnectorLine } from './ConnectorLine';
import { SkillNodeCard } from './SkillNodeCard';
import type { TreeNodeItem, TreeTrackItem } from './types';

interface TrackColumnProps {
  track: TreeTrackItem;
  trackIndex: number;
  selectedNodeId: string | null;
  highlightNodeIndex: number | null;
  isTrackHighlighted: boolean;
  isTrackDimmed: boolean;
  onSelectNode: (node: TreeNodeItem) => void;
  onHoverNode?: (nodeIndex: number | null) => void;
  isEditMode?: boolean;
  globalActiveCount?: number;
  busyKey?: string | null;
  onEditNode?: (node: TreeNodeItem) => void;
  onAddNode?: (track: TreeTrackItem) => void;
  onReorderNode?: (nodeId: string, direction: 'up' | 'down') => void;
  onDeleteNode?: (nodeId: string) => void;
  onSwapActiveNode?: (activeNodeId: string, targetLockedNodeId: string) => void;
  onSetMaxActive?: (trackId: string, value: 1 | 2) => void;
}

function getNodeZigZagOffset(index: number): number {
  if (index === 0) return 0;
  return index % 2 === 1 ? -26 : 26;
}

export function TrackColumn({
  track,
  trackIndex,
  selectedNodeId,
  highlightNodeIndex,
  isTrackHighlighted,
  isTrackDimmed,
  onSelectNode,
  onHoverNode,
  isEditMode = false,
  globalActiveCount = 0,
  busyKey = null,
  onEditNode,
  onAddNode,
  onReorderNode,
  onDeleteNode,
  onSwapActiveNode,
  onSetMaxActive,
}: TrackColumnProps) {
  const pillar = PILLAR_BY_KEY[track.pillarKey];
  const totalCount = track.nodes.length;
  const masteredCount = track.nodes.filter((n) => n.status === 'mastered').length;
  const activeNodes = track.nodes.filter((n) => n.status === 'active');
  const lockedNodes = track.nodes.filter((n) => n.status === 'locked');
  const isTrackCompleted = totalCount > 0 && masteredCount === totalCount;

  let totalCompletedXp = 0;
  let totalTargetXp = 0;
  for (const node of track.nodes) {
    totalCompletedXp += Math.min(node.completedUnits, node.targetUnits);
    totalTargetXp += node.targetUnits;
  }
  const trackXpPercent = calculateProgressPercent(totalCompletedXp, totalTargetXp);

  const canEnableTwo =
    track.maxActiveNodes === 2 || globalActiveCount < MAX_GLOBAL_ACTIVE_NODES;

  const firstNode = track.nodes[0] ?? null;
  const isStemLit = firstNode !== null && firstNode.status !== 'locked';
  const isStemHighlighted = isTrackHighlighted && highlightNodeIndex !== null && highlightNodeIndex >= 0;

  return (
    <section
      aria-label={`Trilha ${pillar.label}`}
      className="flex min-w-0 flex-col items-center px-1 xl:px-2"
    >
      {/* Minimalist schematic pillar header */}
      <header
        style={{
          borderColor: isTrackHighlighted ? pillar.accentHex : undefined,
          transition: 'border-color 200ms var(--ease-out), opacity 200ms var(--ease-out)',
        }}
        className={`surface-card w-full max-w-[218px] space-y-2 rounded-xl px-3 py-2.5 ${
          isTrackDimmed ? 'opacity-45' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-2">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03]"
            aria-hidden="true"
          >
            <PillarIcon icon={pillar.icon} className="h-3.5 w-3.5" color={pillar.accentHex} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[11px] font-semibold tracking-wider text-zinc-100 uppercase">
              {pillar.shortLabel}
            </h2>
            <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
              {masteredCount}/{totalCount} · {trackXpPercent}%
            </p>
          </div>
          {isTrackCompleted ? (
            <Trophy
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: pillar.accentHex }}
              aria-label="Trilha completa"
            />
          ) : null}
        </div>

        <div className="h-[2px] overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="progress-fill h-full w-full rounded-full"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, trackXpPercent / 100))})`,
              backgroundColor: pillar.accentHex,
            }}
          />
        </div>

        {isEditMode && onSetMaxActive ? (
          <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2">
            <span className="text-[10px] text-zinc-400">Ativos</span>
            <div className="inline-flex rounded-md border border-white/[0.08] bg-[#09090b] p-0.5">
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => onSetMaxActive(track.id, 1)}
                aria-pressed={track.maxActiveNodes === 1}
                className={`pressable min-h-6 min-w-7 rounded px-1.5 text-[10px] font-semibold tabular-nums ${
                  track.maxActiveNodes === 1
                    ? 'bg-zinc-200 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                1
              </button>
              <button
                type="button"
                disabled={busyKey !== null || !canEnableTwo}
                onClick={() => onSetMaxActive(track.id, 2)}
                aria-pressed={track.maxActiveNodes === 2}
                title={
                  canEnableTwo
                    ? 'Permitir até 2 nós ativos nesta trilha'
                    : 'Teto global de 5 nós ativos atingido (Regra 5/25)'
                }
                className={`pressable min-h-6 min-w-7 rounded px-1.5 text-[10px] font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-40 ${
                  track.maxActiveNodes === 2
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                2
              </button>
            </div>
          </div>
        ) : null}
      </header>

      {/* Animated SVG circuit stem between header and first node */}
      {firstNode ? (
        <svg
          viewBox="0 0 32 24"
          className={`h-6 w-8 shrink-0 overflow-visible transition-opacity duration-200 ${
            isTrackDimmed ? 'opacity-35' : 'opacity-100'
          }`}
          aria-hidden="true"
        >
          {isStemLit ? (
            <>
              <path
                d="M 16 0 L 16 24"
                fill="none"
                stroke={`${pillar.accentHex}35`}
                strokeWidth="1.5"
              />
              <path
                d="M 16 0 L 16 24"
                pathLength="100"
                fill="none"
                stroke={pillar.accentHex}
                strokeOpacity={isStemHighlighted ? 1 : 0.72}
                strokeWidth={isStemHighlighted ? '2' : '1.5'}
                className="tree-trace-draw"
                style={{ animationDelay: `${100 + trackIndex * 50}ms` }}
              />
              <path
                d="M 16 0 L 16 24"
                pathLength="100"
                fill="none"
                stroke="#f4f4f5"
                strokeOpacity={isStemHighlighted ? 0.95 : 0.75}
                strokeWidth="1.8"
                strokeLinecap="round"
                className={
                  isStemHighlighted
                    ? 'tree-trace-pulse-fast'
                    : firstNode.status === 'active'
                      ? 'tree-trace-pulse'
                      : 'tree-trace-pulse-calm'
                }
              />
              <circle cx="16" cy="2" r="2" fill={pillar.accentHex} />
              <circle cx="16" cy="22" r="2" fill={pillar.accentHex} />
            </>
          ) : (
            <>
              <path
                d="M 16 0 L 16 24"
                fill="none"
                stroke={isStemHighlighted ? 'rgba(244,244,245,0.4)' : 'rgba(255,255,255,0.12)'}
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />
              <circle cx="16" cy="22" r="2" fill="rgba(255,255,255,0.18)" />
            </>
          )}
        </svg>
      ) : null}

      {/* Linear zigzag circuit nodes */}
      <div className="flex flex-col items-center">
        {track.nodes.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-white/[0.1] bg-[#111114]/60 px-4 py-5 text-center text-xs text-zinc-500">
            Nenhum nó nesta trilha.
          </p>
        ) : (
          track.nodes.map((node, idx) => {
            const offsetX = getNodeZigZagOffset(idx);
            const prevOffsetX = idx > 0 ? getNodeZigZagOffset(idx - 1) : 0;

            const isPathHighlighted =
              isTrackHighlighted && highlightNodeIndex !== null && idx <= highlightNodeIndex;
            const isNodeDimmed =
              isTrackDimmed || (highlightNodeIndex !== null && idx > highlightNodeIndex);

            const lockedIdx = lockedNodes.findIndex((n) => n.id === node.id);
            const canMoveUp = node.status === 'locked' && lockedIdx > 0;
            const canMoveDown =
              node.status === 'locked' && lockedIdx >= 0 && lockedIdx < lockedNodes.length - 1;
            const canDelete = node.status === 'locked' && node.completedUnits === 0;
            const canSwapIn = node.status === 'locked' && activeNodes.length > 0;

            return (
              <div key={node.id} className="flex flex-col items-center">
                {idx > 0 ? (
                  <ConnectorLine
                    targetStatus={node.status}
                    targetTitle={node.title}
                    accentHex={pillar.accentHex}
                    fromOffsetX={prevOffsetX}
                    toOffsetX={offsetX}
                    nodeIndex={idx}
                    isHighlighted={isPathHighlighted}
                    isDimmed={isNodeDimmed}
                    onSelect={() => onSelectNode(node)}
                    onHoverChange={(hovering) => onHoverNode?.(hovering ? idx : null)}
                  />
                ) : null}

                <div
                  className="flex flex-col items-center"
                  style={{ transform: `translateX(${offsetX}px)` }}
                >
                  <SkillNodeCard
                    node={node}
                    accentHex={pillar.accentHex}
                    nodeIndex={idx}
                    isSelected={selectedNodeId === node.id}
                    isPathHighlighted={isPathHighlighted}
                    isDimmed={isNodeDimmed}
                    onSelect={() => onSelectNode(node)}
                    onHoverChange={(hovering) => onHoverNode?.(hovering ? idx : null)}
                  />

                  {isEditMode && node.status !== 'mastered' ? (
                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                      {node.status === 'locked' && onReorderNode ? (
                        <>
                          <button
                            type="button"
                            disabled={!canMoveUp || busyKey !== null}
                            onClick={() => onReorderNode(node.id, 'up')}
                            aria-label={`Subir "${node.title}" na fila`}
                            className="pressable flex min-h-7 min-w-7 items-center justify-center rounded-md border border-white/[0.1] bg-[#111114] text-zinc-300 hover:border-white/[0.2] hover:bg-[#18181c] hover:text-white disabled:opacity-35"
                          >
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={!canMoveDown || busyKey !== null}
                            onClick={() => onReorderNode(node.id, 'down')}
                            aria-label={`Descer "${node.title}" na fila`}
                            className="pressable flex min-h-7 min-w-7 items-center justify-center rounded-md border border-white/[0.1] bg-[#111114] text-zinc-300 hover:border-white/[0.2] hover:bg-[#18181c] hover:text-white disabled:opacity-35"
                          >
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </>
                      ) : null}

                      {canSwapIn && onSwapActiveNode ? (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => onSwapActiveNode(activeNodes[0].id, node.id)}
                          title={`Substituir "${activeNodes[0].title}" por este nó`}
                          className="pressable inline-flex min-h-7 items-center gap-1 rounded-md border border-amber-400/35 bg-amber-400/10 px-2 text-[10px] font-medium text-amber-200 hover:bg-amber-400/20 disabled:opacity-40"
                        >
                          <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                          Ativar
                        </button>
                      ) : null}

                      {onEditNode ? (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => onEditNode(node)}
                          aria-label={`Editar "${node.title}"`}
                          className="pressable flex min-h-7 min-w-7 items-center justify-center rounded-md border border-white/[0.1] bg-[#111114] text-zinc-300 hover:border-white/[0.2] hover:bg-[#18181c] hover:text-white disabled:opacity-40"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}

                      {canDelete && onDeleteNode ? (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => onDeleteNode(node.id)}
                          aria-label={`Remover "${node.title}"`}
                          className="pressable flex min-h-7 min-w-7 items-center justify-center rounded-md border border-white/[0.1] bg-[#111114] text-zinc-400 hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}

        {isEditMode && onAddNode ? (
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => onAddNode(track)}
            className="pressable mt-5 flex min-h-9 w-40 items-center justify-center gap-1.5 rounded-lg border border-dashed border-amber-400/40 bg-amber-400/[0.08] text-xs font-medium text-amber-200 hover:bg-amber-400/[0.15] disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar nó
          </button>
        ) : null}
      </div>
    </section>
  );
}
