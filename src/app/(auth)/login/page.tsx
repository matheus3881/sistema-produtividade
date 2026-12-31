import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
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
    <main className="tree-schematic-canvas flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="surface-card w-full max-w-sm rounded-2xl p-6 sm:p-7">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-[#09090b] text-zinc-100">
            <BrandMark className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-zinc-100">
              Árvore de Habilidades
            </h1>
            <p className="text-xs text-zinc-500">Acesso pessoal</p>
          </div>
        </div>

        <LoginForm nextPath={safeNext} />

        <p className="mt-5 border-t border-white/[0.07] pt-4 text-center text-[11px] text-zinc-500">
          Sessão protegida via cookie HttpOnly assinado (30 dias).
        </p>
      </div>
    </main>
  );
}
