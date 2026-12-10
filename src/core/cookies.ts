/**
 * Framework-free cookie helpers shared by the session auth adapter and the
 * auth routes. No adapter imports here.
 */

const COOKIE_NAME = 'sid';

export function sessionCookieName(): string {
  return COOKIE_NAME;
}

export function parseCookies(
  header: string | string[] | undefined,
): Readonly<Record<string, string>> {
  const raw = Array.isArray(header) ? header[0] : header;
  if (raw === undefined || raw.trim() === '') return Object.freeze({});

  const cookies: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    if (name === '') continue;
    try {
      cookies[name] = decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      cookies[name] = part.slice(separator + 1).trim();
    }
  }
  return Object.freeze(cookies);
}

export interface CookieOptions {
  readonly maxAgeSeconds?: number;
  readonly secure?: boolean;
  readonly sameSite?: 'Lax' | 'Strict' | 'None';
  readonly path?: string;
}

export function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path ?? '/'}`, 'HttpOnly'];
  parts.push(`SameSite=${options.sameSite ?? 'Lax'}`);
  if (options.secure === true) parts.push('Secure');
  if (options.maxAgeSeconds !== undefined) parts.push(`Max-Age=${String(options.maxAgeSeconds)}`);
  return parts.join('; ');
}
