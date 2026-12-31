import { describe, expect, it } from 'vitest';
import {
  sanitizeRedirectPath,
  signSessionToken,
  verifyPasswordTimingSafe,
  verifySessionToken,
} from '@/lib/session';

const TEST_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('session token HMAC', () => {
  it('assina e valida um token válido dentro da validade', async () => {
    const now = 1_700_000_000;
    const token = await signSessionToken(TEST_SECRET, now, 3600);

    expect(token.startsWith('v1.')).toBe(true);
    expect(await verifySessionToken(token, TEST_SECRET, now + 60)).toBe(true);
  });

  it('rejeita token expirado', async () => {
    const now = 1_700_000_000;
    const token = await signSessionToken(TEST_SECRET, now, 60);

    expect(await verifySessionToken(token, TEST_SECRET, now + 60)).toBe(false);
    expect(await verifySessionToken(token, TEST_SECRET, now + 120)).toBe(false);
  });

  it('rejeita token adulterado ou assinado com outro segredo', async () => {
    const now = 1_700_000_000;
    const token = await signSessionToken(TEST_SECRET, now, 3600);
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${Number(parts[2]) + 999}.${parts[3]}`;

    expect(await verifySessionToken(tampered, TEST_SECRET, now)).toBe(false);
    expect(await verifySessionToken(token, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', now)).toBe(false);
  });

  it('rejeita formatos inválidos sem lançar erro', async () => {
    expect(await verifySessionToken(undefined, TEST_SECRET)).toBe(false);
    expect(await verifySessionToken('', TEST_SECRET)).toBe(false);
    expect(await verifySessionToken('v2.1.2.abc', TEST_SECRET)).toBe(false);
    expect(await verifySessionToken('v1.abc.def.ghi', TEST_SECRET)).toBe(false);
    expect(await verifySessionToken('token-qualquer', TEST_SECRET)).toBe(false);
  });
});

describe('verifyPasswordTimingSafe', () => {
  it('valida senha correta e rejeita incorretas ou vazias', async () => {
    expect(await verifyPasswordTimingSafe('minha-senha-forte', 'minha-senha-forte')).toBe(true);
    expect(await verifyPasswordTimingSafe('minha-senha-fort', 'minha-senha-forte')).toBe(false);
    expect(await verifyPasswordTimingSafe('outra-senha-qualquer-maior', 'minha-senha-forte')).toBe(false);
    expect(await verifyPasswordTimingSafe('', 'minha-senha-forte')).toBe(false);
  });
});

describe('sanitizeRedirectPath', () => {
  it('permite apenas rotas internas seguras', () => {
    expect(sanitizeRedirectPath('/arvore')).toBe('/arvore');
    expect(sanitizeRedirectPath('/revisao?week=202652')).toBe('/revisao?week=202652');
    expect(sanitizeRedirectPath('//evil.com')).toBe('/hoje');
    expect(sanitizeRedirectPath('https://evil.com')).toBe('/hoje');
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/hoje');
    expect(sanitizeRedirectPath('/login')).toBe('/hoje');
    expect(sanitizeRedirectPath(undefined)).toBe('/hoje');
  });
});
