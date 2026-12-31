'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react';
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { loginAction, type LoginFormState } from '@/actions/auth';
import { EASE_OUT } from '@/lib/motion';

const INITIAL_STATE: LoginFormState = { error: null };

interface LoginFormProps {
  nextPath?: string;
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const reduce = useReducedMotion();
  const [scope, animate] = useAnimate<HTMLFormElement>();
  const [state, formAction, isPending] = useActionState(loginAction, INITIAL_STATE);
  const [showPassword, setShowPassword] = useState(false);
  const wasPendingRef = useRef(false);

  useEffect(() => {
    const justFailed = wasPendingRef.current && !isPending && Boolean(state.error);
    wasPendingRef.current = isPending;

    if (justFailed && !reduce && scope.current) {
      void animate(
        scope.current,
        { x: [0, -7, 6, -4, 2, 0] },
        { duration: 0.34, ease: EASE_OUT },
      );
    }
  }, [isPending, state.error, reduce, animate, scope]);

  return (
    <form ref={scope} action={formAction} className="space-y-4">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      <div className="space-y-2">
        <label htmlFor="password" className="block text-xs font-medium tracking-wide text-zinc-300">
          Senha de acesso
        </label>
        <div className="group relative">
          <KeyRound
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500 transition-colors duration-150 group-focus-within:text-zinc-200"
            aria-hidden="true"
          />
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            autoFocus
            placeholder="Digite sua senha pessoal"
            aria-invalid={state.error ? 'true' : undefined}
            aria-describedby={state.error ? 'login-error' : undefined}
            className={`input-obsidian min-h-11 w-full rounded-xl py-2.5 pr-11 pl-10 text-sm text-zinc-100 placeholder:text-zinc-600 ${
              state.error ? '!border-rose-500/50 focus:!shadow-[0_0_0_3px_rgba(244,63,94,0.14)]' : ''
            }`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={showPassword}
            className="pressable absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={showPassword ? 'eye-off' : 'eye'}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, filter: 'blur(2px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, filter: 'blur(2px)' }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="flex items-center justify-center"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {state.error ? (
          <motion.p
            id="login-error"
            role="alert"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{state.error}</span>
          </motion.p>
        ) : null}
      </AnimatePresence>

      <button
        type="submit"
        disabled={isPending}
        className="btn-primary flex min-h-11 w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-65"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {isPending ? (
            <motion.span
              key="pending"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="inline-flex items-center gap-2"
            >
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Entrando...</span>
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(2px)' }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="inline-flex items-center gap-2"
            >
              <span>Acessar sistema</span>
              <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
            </motion.span>
          )}
        </AnimatePresence>
      </button>
    </form>
  );
}
