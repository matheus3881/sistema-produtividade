'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import {
  sanitizeRedirectPath,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifyPasswordTimingSafe,
} from '@/lib/session';

export interface LoginFormState {
  error: string | null;
}

const loginSchema = z.object({
  password: z.string().min(1, 'Informe a senha de acesso.'),
  next: z.string().optional(),
});

export async function loginAction(
  _prevState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const parsed = loginSchema.safeParse({
    password: String(formData.get('password') ?? ''),
    next: typeof formData.get('next') === 'string' ? String(formData.get('next')) : undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Informe a senha de acesso.' };
  }

  const expectedPassword = process.env.APP_PASSWORD;
  const authSecret = process.env.AUTH_SECRET;

  if (!expectedPassword || !authSecret || authSecret.length < 16) {
    console.error('loginAction: APP_PASSWORD ou AUTH_SECRET não configurados corretamente.');
    return { error: 'Autenticação indisponível. Verifique as variáveis de ambiente do servidor.' };
  }

  const valid = await verifyPasswordTimingSafe(parsed.data.password, expectedPassword);
  if (!valid) {
    return { error: 'Senha incorreta.' };
  }

  const token = await signSessionToken(authSecret);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });

  redirect(sanitizeRedirectPath(parsed.data.next));
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  redirect('/login');
}
