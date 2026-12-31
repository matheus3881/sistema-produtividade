'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { saveActivePillarsAction } from '@/actions/setup';
import { AnimatedCheck } from '@/components/ui/AnimatedCheck';
import { PillarIcon } from '@/components/ui/PillarIcon';
import { PILLAR_LIST } from '@/lib/pillars';
import { MAX_ACTIVE_PILLARS, MIN_ACTIVE_PILLARS, type PillarKeyValue } from '@/lib/validators';

interface PillarsStepProps {
  selectedPillars: PillarKeyValue[];
  onSaved: (pillarKeys: PillarKeyValue[]) => void;
  onBack: () => void;
}

export function PillarsStep({ selectedPillars, onSaved, onBack }: PillarsStepProps) {
  const [selected, setSelected] = useState<PillarKeyValue[]>(selectedPillars);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const count = selected.length;
  const isValidCount = count >= MIN_ACTIVE_PILLARS && count <= MAX_ACTIVE_PILLARS;
  const isMaxReached = count >= MAX_ACTIVE_PILLARS;

  function togglePillar(key: PillarKeyValue) {
    setError(null);
    setSelected((prev) => {
      if (prev.includes(key)) {
        return prev.filter((item) => item !== key);
      }
      if (prev.length >= MAX_ACTIVE_PILLARS) {
        setError(`Você já selecionou o máximo de ${MAX_ACTIVE_PILLARS} pilares neste ciclo.`);
        return prev;
      }
      return [...prev, key];
    });
  }

  async function handleSaveAndContinue() {
    if (!isValidCount) {
      setError(`Selecione entre ${MIN_ACTIVE_PILLARS} e ${MAX_ACTIVE_PILLARS} pilares.`);
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      const result = await saveActivePillarsAction({ pillarKeys: selected });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(result.data.activePillars);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-100">Escolha seus pilares do ciclo</h2>
          <p className="text-sm text-slate-400">
            Ative obrigatoriamente entre <strong className="text-slate-200">{MIN_ACTIVE_PILLARS} e {MAX_ACTIVE_PILLARS} trilhas</strong> fixas para manter foco consistente.
          </p>
        </div>

        <span
          className={`inline-flex items-center rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold tabular-nums ${
            isValidCount
              ? 'border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-300'
              : 'border-white/[0.09] bg-[#09090b] text-zinc-300'
          }`}
        >
          {count}/{MAX_ACTIVE_PILLARS} selecionados
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PILLAR_LIST.map((pillar) => {
          const isSelected = selected.includes(pillar.key);
          const disabledUnselected = !isSelected && isMaxReached;

          return (
            <button
              key={pillar.key}
              type="button"
              onClick={() => togglePillar(pillar.key)}
              aria-pressed={isSelected}
              className={`pressable group flex min-h-24 flex-col justify-between rounded-xl border p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25 ${
                isSelected
                  ? 'bg-[#18181c] text-zinc-100'
                  : disabledUnselected
                    ? 'border-white/[0.06] bg-[#09090b]/50 text-zinc-600 opacity-60 hover:opacity-80'
                    : 'border-white/[0.08] bg-[#09090b] text-zinc-300 hover:border-white/[0.18] hover:text-zinc-100'
              }`}
              style={isSelected ? { borderColor: `${pillar.accentHex}99` } : undefined}
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-md border"
                  style={{
                    borderColor: isSelected ? pillar.accentHex : 'var(--border-subtle)',
                    backgroundColor: isSelected ? `${pillar.accentHex}20` : 'var(--bg-surface)',
                  }}
                >
                  <PillarIcon
                    icon={pillar.icon}
                    className="h-4.5 w-4.5"
                    color={isSelected ? pillar.accentHex : '#94A3B8'}
                  />
                </div>

                <span
                  className={`flex h-5 w-5 items-center justify-center rounded border text-[10px] transition-colors duration-150 ${
                    isSelected
                      ? 'text-slate-950'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-transparent'
                  }`}
                  style={
                    isSelected
                      ? { backgroundColor: pillar.accentHex, borderColor: pillar.accentHex }
                      : undefined
                  }
                >
                  <AnimatedCheck checked={isSelected} className="h-3.5 w-3.5" strokeWidth={2.75} />
                </span>
              </div>

              <div className="mt-4">
                <p className="text-sm font-semibold">{pillar.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {isSelected ? 'Trilha ativa no ciclo' : 'Inativa neste ciclo'}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onBack}
          disabled={isSaving}
          className="btn-secondary flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-zinc-300 disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar ao Brain Dump
        </button>

        <button
          type="button"
          onClick={() => void handleSaveAndContinue()}
          disabled={!isValidCount || isSaving}
          className="btn-primary flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Salvando pilares...
            </>
          ) : (
            <>
              <span>Salvar e montar trilhas</span>
              <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
