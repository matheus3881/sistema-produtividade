export const SESSION_COOKIE_NAME = 'sp_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 dias

const SESSION_VERSION = 'v1';
const UINT_REGEX = /^\d+$/;
const encoder = new TextEncoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  try {
    const binary = atob(padded);
    const buffer = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string, usage: KeyUsage[]): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usage,
  );
}

/**
 * Assina um token de sessão no formato `v1.<iat>.<exp>.<hmac_sha256_base64url>`.
 * Compatível com Edge Runtime e Node.js 20+ via Web Crypto API.
 */
export async function signSessionToken(
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
  ttlSec = SESSION_TTL_SECONDS,
): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error('AUTH_SECRET ausente ou muito curto.');
  }
  const iat = Math.floor(nowSec);
  const exp = iat + Math.floor(ttlSec);
  const payload = `${SESSION_VERSION}.${iat}.${exp}`;
  const key = await importHmacKey(secret, ['sign']);
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return `${payload}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

/**
 * Verifica integridade e expiração do token usando `crypto.subtle.verify` (tempo constante).
 * Nunca lança exceção em tokens malformados.
 */
export async function verifySessionToken(
  token: string | undefined | null,
  secret: string | undefined,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!token || !secret || secret.length < 16) return false;

  const parts = token.split('.');
  if (parts.length !== 4) return false;

  const [version, iatRaw, expRaw, signatureRaw] = parts;
  if (version !== SESSION_VERSION) return false;
  if (!UINT_REGEX.test(iatRaw) || !UINT_REGEX.test(expRaw)) return false;

  const iat = Number(iatRaw);
  const exp = Number(expRaw);
  if (!Number.isSafeInteger(iat) || !Number.isSafeInteger(exp)) return false;
  if (iat > exp || exp <= nowSec) return false;

  const signatureBytes = base64UrlToBytes(signatureRaw);
  if (!signatureBytes || signatureBytes.byteLength !== 32) return false;

  try {
    const payload = `${version}.${iatRaw}.${expRaw}`;
    const key = await importHmacKey(secret, ['verify']);
    return await globalThis.crypto.subtle.verify('HMAC', key, signatureBytes, encoder.encode(payload));
  } catch {
    return false;
  }
}

/**
 * Compara a senha enviada com APP_PASSWORD via SHA-256 + XOR em tempo constante,
 * evitando vazamento por timing ou diferença de comprimento.
 */
export async function verifyPasswordTimingSafe(input: string, expected: string): Promise<boolean> {
  if (!input || !expected) return false;

  const [inputDigest, expectedDigest] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-256', encoder.encode(input)),
    globalThis.crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);

  const a = new Uint8Array(inputDigest);
  const b = new Uint8Array(expectedDigest);
  if (a.length !== b.length) return false;

  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * Garante redirecionamentos apenas para rotas internas seguras (evita Open Redirect).
 */
export function sanitizeRedirectPath(raw: string | undefined | null, fallback = '/hoje'): string {
  if (!raw || !raw.startsWith('/')) return fallback;
  if (raw.startsWith('//') || raw.includes('\\') || raw.includes('\r') || raw.includes('\n')) {
    return fallback;
  }
  if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login/')) {
    return fallback;
  }
  return raw;
}
