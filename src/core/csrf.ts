import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { parseCookies } from './cookies.js';

/**
 * CSRF protection with two layers:
 *
 * - Before login (no session cookie) the API uses a signed double-submit
 *   challenge: GET /api/v1/auth/csrf returns a random token, stores its HMAC
 *   signature in an HttpOnly cookie and returns the token to the client,
 *   which must echo it in x-csrf-token on unsafe methods.
 * - With a session cookie the required header is an HMAC of the opaque
 *   session token (session-bound synchronizer token). It cannot be replayed
 *   across sessions or forged without the server secret.
 *
 * Both variants are additionally guarded by Sec-Fetch-Site: cross-site
 * unsafe requests are rejected even before token verification.
 */

export const CSRF_COOKIE = 'csrf';
const HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function newCsrfToken(): string {
  return randomBytes(32).toString('base64url');
}

export function csrfForSession(secret: string, sessionToken: string): string {
  return createHmac('sha256', secret).update(`session:${sessionToken}`).digest('base64url');
}

export function signChallenge(secret: string, token: string): string {
  const signature = createHmac('sha256', secret).update(`challenge:${token}`).digest('base64url');
  return `${token}.${signature}`;
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function verifyChallenge(
  secret: string,
  cookieValue: string,
  headerToken: string,
): boolean {
  if (!TOKEN_PATTERN.test(headerToken)) return false;
  const separator = cookieValue.indexOf('.');
  if (separator === -1) return false;
  const token = cookieValue.slice(0, separator);
  const signature = cookieValue.slice(separator + 1);
  if (token !== headerToken) return false;
  return safeEqual(signature, signChallenge(secret, token).slice(separator + 1));
}

export function csrfRejected(
  method: string,
  headers: Readonly<Record<string, string | string[] | undefined>>,
  secret: string,
  required: boolean,
): boolean {
  if (!required) return false;
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  if (firstHeader(headers['sec-fetch-site']) === 'cross-site') return true;

  const header = firstHeader(headers[HEADER]);
  if (header === undefined || header === '') return true;

  const cookies = parseCookies(headers['cookie']);
  const session = cookies['sid'];
  if (session !== undefined && session !== '') {
    return !safeEqual(header, csrfForSession(secret, session));
  }

  const challenge = cookies[CSRF_COOKIE];
  if (challenge === undefined || challenge === '') return true;
  return !verifyChallenge(secret, challenge, header);
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}
