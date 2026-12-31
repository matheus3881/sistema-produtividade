'use client';

import { Check, Lock, Trophy } from 'lucide-react';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import { calculateProgressPercent } from '@/lib/xp';
import type { TreeNodeItem } from './types';

interface SkillNodeCardProps {
  node: TreeNodeItem;
  accentHex: string;
  nodeIndex: number;
  isSelected: boolean;
  isPathHighlighted: boolean;
  isDimmed: boolean;
  onSelect: () => void;
  onHoverChange?: (hovering: boolean) => void;
}

// Chamfered octagon starting at top center (12 o'clock) for clean clockwise progress stroke.
const OUTER_OCTAGON_D =
  'M 48 8 L 68 8 L 88 28 L 88 68 L 68 88 L 28 88 L 8 68 L 8 28 L 28 8 Z';
const INNER_OCTAGON_D =
  'M 31 15 L 65 15 L 81 31 L 81 65 L 65 81 L 31 81 L 15 65 L 15 31 Z';
const INNER_HAIRLINE_D =
  'M 33 19 L 63 19 L 77 33 L 77 63 L 63 77 L 33 77 L 19 63 L 19 33 Z';

export function SkillNodeCard({
  node,
  accentHex,
  nodeIndex,
  isSelected,
  isPathHighlighted,
  isDimmed,
  onSelect,
  onHoverChange,
}: SkillNodeCardProps) {
  const pillar = PILLAR_BY_KEY[node.pillarKey];
  const progressPercent = calculateProgressPercent(node.completedUnits, node.targetUnits);
  const progressOffset = node.status === 'mastered' ? 0 : Math.max(0, 100 - progressPercent);
  const isLit = node.status !== 'locked';
  const enterDelayMs = 120 + nodeIndex * 65;

  const statusLabel =
    node.status === 'mastered'
      ? 'Dominado'
      : node.status === 'active'
        ? `Ativo (${progressPercent}%)`
        : 'Bloqueado';

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      onFocus={() => onHoverChange?.(true)}
      onBlur={() => onHoverChange?.(false)}
      aria-haspopup="dialog"
      aria-label={`${node.title} — ${statusLabel}. Clique para ver detalhes.`}
      data-selected={isSelected ? 'true' : undefined}
      data-active-node={node.status === 'active' ? 'true' : undefined}
      style={{
        animationDelay: `${enterDelayMs}ms`,
        transition: 'opacity 200ms var(--ease-out)',
      }}
      className={`tree-node-btn tree-node-enter group flex w-[138px] flex-col items-center gap-2 rounded-lg p-1 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
        isDimmed ? 'opacity-40' : 'opacity-100'
      }`}
    >
      <span className="tree-node-frame relative flex h-[92px] w-[92px] items-center justify-center">
        <svg
          viewBox="0 0 96 96"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {/* Active telemetry orbital ring */}
          {node.status === 'active' ? (
            <circle
              cx="48"
              cy="48"
              r="45"
              fill="none"
              stroke={accentHex}
              strokeOpacity={isPathHighlighted || isSelected ? 0.5 : 0.24}
              strokeWidth="1"
              strokeDasharray="10 14 2 14"
              className="tree-orbit-cw-node"
              style={{ transition: 'stroke-opacity 200ms var(--ease-out)' }}
            />
          ) : null}

          {/* Watch Dogs targeting corner brackets */}
          <g
            className="tree-node-brackets"
            stroke={isLit ? accentHex : '#d4d4d8'}
            strokeWidth="1.25"
            fill="none"
            strokeLinecap="square"
          >
            <path d="M 3 15 V 3 H 15" />
            <path d="M 81 3 H 93 V 15" />
            <path d="M 93 81 V 93 H 81" />
            <path d="M 15 93 H 3 V 81" />
          </g>

          {/* Outer chamfered octagon track */}
          <path
            d={OUTER_OCTAGON_D}
            fill="none"
            stroke={
              isLit
                ? `${accentHex}30`
                : isPathHighlighted || isSelected
                  ? 'rgba(255,255,255,0.34)'
                  : 'rgba(255,255,255,0.14)'
            }
            strokeWidth={isLit ? '1.5' : '1.2'}
            strokeDasharray={isLit ? undefined : '4 4'}
            style={{ transition: 'stroke 200ms var(--ease-out)' }}
          />

          {/* Outer chamfered progress perimeter */}
          {isLit ? (
            <path
              d={OUTER_OCTAGON_D}
              pathLength="100"
              fill="none"
              stroke={accentHex}
              strokeWidth={isSelected || isPathHighlighted ? '2.4' : node.status === 'mastered' ? '1.9' : '2.1'}
              strokeDasharray="100"
              strokeDashoffset={progressOffset}
              strokeLinecap="square"
              style={{
                transition:
                  'stroke-dashoffset 500ms var(--ease-out), stroke-width 180ms var(--ease-out)',
              }}
            />
          ) : null}

          {/* Inner matte octagonal face */}
          <path
            d={INNER_OCTAGON_D}
            fill={
              node.status === 'mastered'
                ? `${accentHex}20`
                : node.status === 'active'
                  ? '#111114'
                  : '#0c0c0f'
            }
            stroke={
              isSelected
                ? 'rgba(255,255,255,0.6)'
                : isLit
                  ? `${accentHex}45`
                  : isPathHighlighted
                    ? 'rgba(255,255,255,0.22)'
                    : 'rgba(255,255,255,0.07)'
            }
            strokeWidth="1"
            style={{ transition: 'stroke 200ms var(--ease-out), fill 200ms var(--ease-out)' }}
          />

          {/* Active subtle tint overlay */}
          {node.status === 'active' ? (
            <path d={INNER_OCTAGON_D} fill={`${accentHex}12`} stroke="none" />
          ) : null}

          {/* Mastered inner double-frame hairline */}
          {node.status === 'mastered' ? (
            <path
              d={INNER_HAIRLINE_D}
              fill="none"
              stroke={`${accentHex}52`}
              strokeWidth="0.9"
            />
          ) : null}
        </svg>

        {/* Node center glyph */}
        <span className="relative z-10 flex items-center justify-center">
          {node.status === 'locked' ? (
            <Lock
              className={`h-5 w-5 transition-colors duration-200 ${
                isPathHighlighted || isSelected
                  ? 'text-zinc-300'
                  : 'text-zinc-600 group-hover:text-zinc-400'
              }`}
              aria-hidden="true"
            />
          ) : node.status === 'mastered' ? (
            <Trophy
              className="h-5.5 w-5.5"
              style={{ color: accentHex }}
              aria-hidden="true"
            />
          ) : (
            <PillarIcon
              icon={pillar.icon}
              className="h-5.5 w-5.5"
              color={accentHex}
            />
          )}
        </span>

        {/* Corner state micro-chip */}
        {node.status === 'mastered' ? (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 z-20 flex h-5 w-5 items-center justify-center rounded-sm border-2 border-[#09090b] text-[#09090b]"
            style={{ backgroundColor: accentHex }}
          >
            <Check className="h-3 w-3 stroke-[3]" />
          </span>
        ) : node.status === 'active' ? (
          <span
            aria-hidden="true"
            className="absolute right-0 bottom-0 z-20 rounded-sm border bg-[#09090b] px-1.5 py-0.5 font-mono text-[9px] font-semibold leading-none tabular-nums"
            style={{
              borderColor: `${accentHex}75`,
              color: accentHex,
            }}
          >
            {progressPercent}%
          </span>
        ) : null}
      </span>

      {/* Title (max 2 lines) */}
      <span
        className={`line-clamp-2 max-w-[132px] break-words text-xs leading-snug transition-colors duration-200 ${
          node.status === 'mastered'
            ? 'font-medium text-zinc-100'
            : node.status === 'active'
              ? 'font-semibold text-white'
              : 'font-medium text-zinc-500 group-hover:text-zinc-300'
        }`}
      >
        {node.title}
      </span>
    </button>
  );
}
