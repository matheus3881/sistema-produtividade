'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  createBrainDumpItemAction,
  deleteBrainDumpItemAction,
  updateBrainDumpItemAction,
} from '@/actions/setup';
import { EASE_OUT } from '@/lib/motion';
import { MAX_BRAIN_DUMP_ITEMS, MIN_ACTIVE_PILLARS } from '@/lib/validators';
import type { InitialBrainDumpItem } from './types';

interface BrainDumpStepProps {
  items: InitialBrainDumpItem[];
  onItemsChange: (items: InitialBrainDumpItem[]) => void;
  onNext: () => void;
}

export function BrainDumpStep({ items, onItemsChange, onNext }: BrainDumpStepProps) {
  const reduce = useReducedMotion();
  const [newContent, setNewContent] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isFull = items.length >= MAX_BRAIN_DUMP_ITEMS;
  const canProceed = items.length >= MIN_ACTIVE_PILLARS;
  const progressPercent = Math.min(100, Math.round((items.length / MAX_BRAIN_DUMP_ITEMS) * 100));

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newContent.trim();
    if (!trimmed) return;

    setError(null);
    setIsAdding(true);
    try {
      const result = await createBrainDumpItemAction({ content: trimmed });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      onItemsChange([
        ...items,
        {
          id: result.data.id,
          content: result.data.content,
          position: result.data.position,
          suggestedPillar: result.data.suggestedPillar,
        },
      ]);
      setNewContent('');
    } finally {
      setIsAdding(false);
    }
  }

  function startEditing(item: InitialBrainDumpItem) {
    setError(null);
    setEditingId(item.id);
    setEditingValue(item.content);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditingValue('');
  }

  async function handleSaveEdit(id: string) {
    const trimmed = editingValue.trim();
    if (trimmed.length < 2) {
      setError('Escreva pelo menos 2 caracteres.');
      return;
    }

    setError(null);
    setBusyId(id);
    try {
      const result = await updateBrainDumpItemAction({ id, content: trimmed });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      onItemsChange(
        items.map((item) =>
          item.id === id ? { ...item, content: result.data.content } : item,
        ),
      );
      setEditingId(null);
      setEditingValue('');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setBusyId(id);
    try {
      const result = await deleteBrainDumpItemAction({ id });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      onItemsChange(items.filter((item) => item.id !== id));
      if (editingId === id) {
        cancelEditing();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-zinc-100">Despejo rápido de metas e ideias</h2>
          <p className="text-sm text-zinc-400">
            Escreva tudo que quer evoluir neste ciclo (até {MAX_BRAIN_DUMP_ITEMS} itens). Tudo é salvo automaticamente.
          </p>
        </div>

        <div className="w-full max-w-44 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">Capacidade</span>
            <span className="font-mono font-semibold text-zinc-100 tabular-nums">
              {items.length}/{MAX_BRAIN_DUMP_ITEMS}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="progress-fill h-full w-full rounded-full bg-zinc-200"
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressPercent / 100))})` }}
            />
          </div>
        </div>
      </div>

      <form onSubmit={handleAdd} className="flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor="brain-dump-input" className="sr-only">
          Nova ideia ou meta
        </label>
        <input
          id="brain-dump-input"
          type="text"
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          disabled={isFull || isAdding}
          maxLength={160}
          placeholder={
            isFull
              ? 'Limite de 25 itens atingido. Remova um item para adicionar outro.'
              : 'Ex.: Correr 3x por semana, Ler 12 livros, Montar reserva...'
          }
          className="input-obsidian min-h-11 flex-1 rounded-lg px-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isFull || isAdding || newContent.trim().length < 2}
          className="btn-primary flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isAdding ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          Adicionar
        </button>
      </form>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-base)]/60 p-8 text-center">
          <p className="text-sm font-medium text-slate-300">Nenhuma ideia adicionada ainda</p>
          <p className="mt-1 text-xs text-slate-500">
            Adicione pelo menos {MIN_ACTIVE_PILLARS} ideias acima e pressione Enter para avançar.
          </p>
        </div>
      ) : (
        <ul className="relative space-y-2" aria-label="Lista de ideias do brain dump">
          <AnimatePresence mode="popLayout" initial={false}>
            {items.map((item, idx) => {
              const isEditing = editingId === item.id;
              const isBusy = busyId === item.id;

              return (
                <motion.li
                  layout
                  key={item.id}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2.5"
                >
                <span className="w-6 shrink-0 text-right text-xs font-medium text-slate-500 tabular-nums">
                  {idx + 1}.
                </span>

                {isEditing ? (
                  <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveEdit(item.id);
                        } else if (e.key === 'Escape') {
                          cancelEditing();
                        }
                      }}
                      autoFocus
                      maxLength={160}
                      aria-label="Editar texto da ideia"
                      className="min-h-9 flex-1 rounded-lg border border-white/30 bg-[#111114] px-2.5 text-sm text-zinc-100 focus:outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(item.id)}
                        disabled={isBusy}
                        aria-label="Salvar edição"
                        className="pressable flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={isBusy}
                        aria-label="Cancelar edição"
                        className="pressable flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-400 hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 break-words text-sm text-slate-100">
                      {item.content}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        disabled={isBusy}
                        aria-label={`Editar "${item.content}"`}
                        className="pressable flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-[var(--bg-elevated)] hover:text-slate-100 disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        disabled={isBusy}
                        aria-label={`Remover "${item.content}"`}
                        className="pressable flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </>
                )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center">
        <p className="text-xs text-zinc-400">
          {canProceed
            ? 'Pronto para selecionar de 3 a 5 pilares para este ciclo.'
            : `Adicione pelo menos ${MIN_ACTIVE_PILLARS} ideias (mínimo 1 por pilar ativo).`}
        </p>

        <button
          type="button"
          onClick={onNext}
          disabled={!canProceed}
          className="btn-primary flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>Avançar para Pilares</span>
          <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
