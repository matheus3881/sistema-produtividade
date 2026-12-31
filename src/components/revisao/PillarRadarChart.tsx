'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { SPRING_INDICATOR } from '@/lib/motion';
import { PILLAR_BY_KEY } from '@/lib/pillars';
import type { RadarScoreMode } from '@/lib/xp';
import type { ReviewPillarRadarDatum } from './types';

interface PillarRadarChartProps {
  data: ReviewPillarRadarDatum[];
  weekRangeLabel: string;
}

export function PillarRadarChart({ data, weekRangeLabel }: PillarRadarChartProps) {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<RadarScoreMode>('weekly_adherence');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const chartData = data.map((item) => ({
    label: item.shortLabel,
    score: mode === 'weekly_adherence' ? item.weeklyAdherence : item.cycleXp,
  }));

  const metricLabel = mode === 'weekly_adherence' ? 'Aderência semanal' : 'XP acumulado';

  return (
    <section className="surface-card space-y-5 rounded-xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-zinc-100">Equilíbrio dos Pilares</h2>
          <p className="text-xs text-zinc-400">
            {mode === 'weekly_adherence'
              ? `Aderência de ${weekRangeLabel} (0–100%)`
              : 'Progresso acumulado de XP em cada trilha ativa'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Modo do gráfico radar"
          className="inline-flex rounded-lg border border-white/[0.08] bg-[#09090b] p-0.5"
        >
          <button
            type="button"
            onClick={() => setMode('weekly_adherence')}
            aria-pressed={mode === 'weekly_adherence'}
            className={`pressable relative min-h-8 rounded-md px-3 text-xs font-medium ${
              mode === 'weekly_adherence'
                ? 'text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {mode === 'weekly_adherence' ? (
              <motion.span
                layoutId="radar-mode-pill"
                transition={SPRING_INDICATOR}
                aria-hidden="true"
                className="absolute inset-0 rounded-md bg-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
              />
            ) : null}
            <span className="relative z-10">Última semana</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('cycle_xp')}
            aria-pressed={mode === 'cycle_xp'}
            className={`pressable relative min-h-8 rounded-md px-3 text-xs font-medium ${
              mode === 'cycle_xp'
                ? 'text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {mode === 'cycle_xp' ? (
              <motion.span
                layoutId="radar-mode-pill"
                transition={SPRING_INDICATOR}
                aria-hidden="true"
                className="absolute inset-0 rounded-md bg-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
              />
            ) : null}
            <span className="relative z-10">Ciclo total</span>
          </button>
        </div>
      </div>

      <div className="h-72 w-full min-w-0 sm:h-80">
        {!mounted ? (
          <div
            aria-busy="true"
            className="flex h-full items-center justify-center rounded-lg border border-dashed border-white/[0.08] bg-[#09090b]/50 text-xs text-zinc-500"
          >
            Carregando gráfico...
          </div>
        ) : chartData.length < 3 ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-white/[0.08] bg-[#09090b]/50 text-xs text-zinc-400">
            Ative ao menos 3 pilares para visualizar o Radar.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={chartData} outerRadius="72%">
              <PolarGrid stroke="rgba(255,255,255,0.1)" />
              <PolarAngleAxis
                dataKey="label"
                tick={{ fill: '#d4d4d8', fontSize: 12 }}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                tickCount={5}
                tick={{ fill: '#71717a', fontSize: 10 }}
                axisLine={false}
              />
              <Tooltip
                formatter={(value: number | string) => [`${value}%`, metricLabel]}
                contentStyle={{
                  backgroundColor: '#09090b',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '0.625rem',
                  fontSize: '12px',
                  color: '#f4f4f5',
                }}
              />
              <Radar
                name={metricLabel}
                dataKey="score"
                stroke="#38bdf8"
                strokeWidth={1.75}
                fill="#38bdf8"
                fillOpacity={0.18}
                isAnimationActive={!reduce}
                animationDuration={420}
              />
            </RadarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Summary cards per pillar (no thick left border stripe) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((item) => {
          const pillar = PILLAR_BY_KEY[item.pillarKey];
          const value = mode === 'weekly_adherence' ? item.weeklyAdherence : item.cycleXp;

          return (
            <div
              key={item.pillarKey}
              className="surface-card-interactive flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#09090b] px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: pillar.accentHex }}
                />
                <PillarIcon icon={pillar.icon} className="h-4 w-4 shrink-0" color={pillar.accentHex} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-100">{pillar.shortLabel}</p>
                  <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                    {item.masteredCount}/{item.totalCount} dom · {item.activeCount} ativos
                  </p>
                </div>
              </div>
              <span
                className="shrink-0 font-mono text-sm font-semibold tabular-nums"
                style={{ color: pillar.accentHex }}
              >
                {value}%
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
