import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/session';

export interface OwnerShellState {
  id: string;
  name: string;
  timezone: string;
  setupCompletedAt: Date | null;
  editUnlockedUntil: Date | null;
}

export async function isSessionAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token, process.env.AUTH_SECRET);
}

/**
 * Garante sessão válida em Server Components / Layouts protegidos.
 */
export async function requireSession(): Promise<void> {
  const authenticated = await isSessionAuthenticated();
  if (!authenticated) {
    redirect('/login');
  }
}

/**
 * Defesa em profundidade para Server Actions (Etapas 2–5):
 * revalida o cookie HttpOnly no runtime Node.js e retorna o Owner no banco.
 */
export async function requireAuth(): Promise<OwnerShellState> {
  await requireSession();

  const owner = await prisma.user.findFirst({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      timezone: true,
      setupCompletedAt: true,
      editUnlockedUntil: true,
    },
  });

  if (!owner) {
    throw new Error('Usuário Owner não encontrado. Execute `npx prisma db seed`.');
  }

  return owner;
}

/**
 * Verifica a Trava de Edição server-side da árvore (janela aberta via Revisão Semanal).
 */
export async function assertTreeEditable(
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string; code: 'TREE_LOCKED' }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { editUnlockedUntil: true },
  });

  if (!user?.editUnlockedUntil || user.editUnlockedUntil.getTime() <= Date.now()) {
    return {
      ok: false,
      error: 'A árvore está travada para edição. Desbloqueie na Revisão Semanal.',
      code: 'TREE_LOCKED',
    };
  }

  return { ok: true };
}

/**
 * Leitura resiliente para o layout autenticado: evita erro 500 se o banco ainda
 * não estiver acessível durante testes iniciais de autenticação.
 */
export async function getOptionalOwnerState(): Promise<{
  user: OwnerShellState | null;
  dbConnected: boolean;
}> {
  try {
    const user = await prisma.user.findFirst({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        timezone: true,
        setupCompletedAt: true,
        editUnlockedUntil: true,
      },
    });
    return { user, dbConnected: true };
  } catch (error) {
    console.warn('getOptionalOwnerState: banco indisponível no momento.', error instanceof Error ? error.message : 'unknown');
    return { user: null, dbConnected: false };
  }
}
