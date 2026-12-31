import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
import { LoginScene } from '@/components/auth/LoginScene';
import { BrandMark } from '@/components/ui/BrandMark';
import { isSessionAuthenticated } from '@/lib/auth';
import { sanitizeRedirectPath } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Entrar · Árvore de Habilidades',
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (await isSessionAuthenticated()) {
    redirect('/hoje');
  }

  const params = await searchParams;
  const safeNext = params.next ? sanitizeRedirectPath(params.next) : undefined;

  return (
    <main className="login-backdrop flex min-h-dvh items-center justify-center px-4 py-12 sm:px-6">
      <LoginScene>
        <div className="surface-card relative mx-auto w-full max-w-sm overflow-hidden rounded-2xl p-6 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-7">
          {/* Subtle top specular hairline */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />

          {/* Mobile corner registration ticks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-2.5 h-2 w-2 border-t border-l border-white/15 lg:hidden"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 right-2.5 h-2 w-2 border-t border-r border-white/15 lg:hidden"
          />

          <div className="mb-7 space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#09090b] text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_8px_20px_-8px_rgba(56,189,248,0.28)]">
                <BrandMark className="h-5 w-5" />
                <span
                  aria-hidden="true"
                  className="tree-core-breathe absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#111114] bg-sky-400"
                />
              </div>
              <div>
                <h1 className="text-base font-semibold tracking-tight text-zinc-100">
                  Árvore de Habilidades
                </h1>
                <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                  Acesso pessoal
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-sm font-medium text-zinc-200">
                Bem-vindo de volta
              </p>
              <p className="text-xs leading-relaxed text-zinc-400">
                Entre com sua senha para acompanhar hábitos, missões e progresso semanal.
              </p>
            </div>
          </div>

          <LoginForm nextPath={safeNext} />

          <p className="mt-6 border-t border-white/[0.07] pt-4 text-center font-mono text-[10px] tracking-wide text-zinc-500">
            Cookie HttpOnly assinado · Sessão de 30 dias
          </p>
        </div>
      </LoginScene>
    </main>
  );
}
