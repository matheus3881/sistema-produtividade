'use client';

import { useActionState } from 'react';
import { ArrowRight, KeyRound, Loader2 } from 'lucide-react';
import { loginAction, type LoginFormState } from '@/actions/auth';

const INITIAL_STATE: LoginFormState = { error: null };

interface LoginFormProps {
  nextPath?: string;
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(loginAction, INITIAL_STATE);

  return (
    <form action={formAction} className="space-y-4">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      <div className="space-y-2">
        <label htmlFor="password" className="block text-sm font-medium text-zinc-200">
          Senha de acesso
        </label>
        <div className="relative">
          <KeyRound
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            placeholder="Digite sua senha pessoal"
            aria-invalid={state.error ? 'true' : undefined}
            aria-describedby={state.error ? 'login-error' : undefined}
            className="w-full rounded-lg border border-white/[0.1] bg-[#09090b] py-2.5 pr-3 pl-10 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-white/30 focus:outline-none focus:ring-2 focus:ring-white/15"
          />
        </div>
      </div>

      {state.error ? (
        <p
          id="login-error"
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="pressable flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Entrando...
          </>
        ) : (
          <>
            Acessar sistema
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}
