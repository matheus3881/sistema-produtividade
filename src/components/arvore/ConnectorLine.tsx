'use client';

interface ConnectorLineProps {
  targetStatus: 'locked' | 'active' | 'mastered';
  targetTitle: string;
  accentHex: string;
  fromOffsetX: number;
  toOffsetX: number;
  nodeIndex: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  onSelect: () => void;
  onHoverChange?: (hovering: boolean) => void;
}

export function ConnectorLine({
  targetStatus,
  targetTitle,
  accentHex,
  fromOffsetX,
  toOffsetX,
  nodeIndex,
  isHighlighted,
  isDimmed,
  onSelect,
  onHoverChange,
}: ConnectorLineProps) {
  const isLit = targetStatus === 'mastered' || targetStatus === 'active';
  const startX = 80 + fromOffsetX;
  const endX = 80 + toOffsetX;
  const isStraight = startX === endX;
  const pathD = isStraight
    ? `M ${startX} 0 L ${endX} 58`
    : `M ${startX} 0 L ${startX} 16 L ${endX} 42 L ${endX} 58`;

  const drawDelayMs = 160 + nodeIndex * 85;
  const pulseClass = isHighlighted
    ? 'tree-trace-pulse-fast'
    : targetStatus === 'active'
      ? 'tree-trace-pulse'
      : 'tree-trace-pulse-calm';

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      aria-label={`Ver relatório de "${targetTitle}"`}
      style={{ transition: 'opacity 200ms var(--ease-out)' }}
      className={`group relative flex h-[58px] w-[160px] shrink-0 items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/25 ${
        isDimmed ? 'opacity-35' : 'opacity-100'
      }`}
    >
      <svg
        viewBox="0 0 160 58"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {isLit ? (
          <>
            {/* Layer 1: Base subtle circuit rail */}
            <path
              d={pathD}
              fill="none"
              stroke={`${accentHex}35`}
              strokeWidth={isHighlighted ? '2.2' : '1.5'}
              strokeLinecap="square"
              className="transition-[stroke,stroke-width] duration-200"
            />

            {/* Layer 2: Choreographed draw-on trace */}
            <path
              d={pathD}
              pathLength="100"
              fill="none"
              stroke={accentHex}
              strokeOpacity={isHighlighted ? 1 : 0.72}
              strokeWidth={isHighlighted ? '2.1' : '1.5'}
              strokeLinecap="square"
              className="tree-trace-draw transition-[stroke-opacity,stroke-width] duration-200"
              style={{ animationDelay: `${drawDelayMs}ms` }}
            />

            {/* Layer 3: Traveling data-packet pulse */}
            <path
              d={pathD}
              pathLength="100"
              fill="none"
              stroke="#f4f4f5"
              strokeOpacity={isHighlighted ? 0.95 : targetStatus === 'active' ? 0.8 : 0.45}
              strokeWidth={isHighlighted ? '2.4' : '1.8'}
              strokeLinecap="round"
              className={pulseClass}
            />

            {/* Junction & terminal pads */}
            <circle cx={startX} cy={2} r="2" fill={accentHex} />
            {!isStraight ? (
              <>
                <rect x={startX - 1.75} y={14.25} width="3.5" height="3.5" fill={accentHex} />
                <rect x={endX - 1.75} y={40.25} width="3.5" height="3.5" fill={accentHex} />
              </>
            ) : null}
            <circle cx={endX} cy={56} r="2.2" fill={accentHex} />
          </>
        ) : (
          <>
            {/* Locked schematic dashed trace */}
            <path
              d={pathD}
              fill="none"
              stroke={isHighlighted ? 'rgba(244,244,245,0.42)' : 'rgba(255,255,255,0.11)'}
              strokeWidth={isHighlighted ? '1.6' : '1.25'}
              strokeDasharray="4 4"
              strokeLinecap="square"
              className="transition-[stroke,stroke-width] duration-200 group-hover:stroke-zinc-400"
            />
            {!isStraight ? (
              <>
                <rect
                  x={startX - 1.5}
                  y={14.5}
                  width="3"
                  height="3"
                  fill={isHighlighted ? '#a1a1aa' : 'rgba(255,255,255,0.16)'}
                  className="transition-[fill] duration-200"
                />
                <rect
                  x={endX - 1.5}
                  y={40.5}
                  width="3"
                  height="3"
                  fill={isHighlighted ? '#a1a1aa' : 'rgba(255,255,255,0.16)'}
                  className="transition-[fill] duration-200"
                />
              </>
            ) : null}
            <circle
              cx={endX}
              cy={56}
              r="2"
              fill={isHighlighted ? '#a1a1aa' : 'rgba(255,255,255,0.18)'}
              className="transition-[fill] duration-200"
            />
          </>
        )}
      </svg>
    </button>
  );
}
