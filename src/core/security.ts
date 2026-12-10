import type { AppConfig, CspMode } from './config/env.js';

/**
 * Platform-independent security policy shared by the HTTP adapters. The
 * adapters translate these values into helmet, CORS, rate-limit and
 * timeout settings; the rules themselves live here so both stacks behave
 * identically.
 */

export interface RateLimitOptions {
  readonly max: number;
  readonly windowMs: number;
}

export interface SecurityOptions {
  readonly corsOrigins: readonly string[];
  readonly trustProxy: boolean | number | string;
  readonly requestTimeoutMs: number;
  readonly rateLimit: RateLimitOptions;
  readonly loginRateLimit: RateLimitOptions;
  readonly cspMode: CspMode;
  readonly production: boolean;
  readonly csrf: { readonly required: boolean; readonly secret: string };
}

export function securityOptions(config: AppConfig): SecurityOptions {
  return Object.freeze({
    corsOrigins: config.corsOrigins,
    trustProxy: config.trustProxy,
    requestTimeoutMs: config.requestTimeoutMs,
    rateLimit: Object.freeze({ max: config.rateLimitMax, windowMs: config.rateLimitWindowMs }),
    loginRateLimit: Object.freeze({
      max: config.loginRateLimitMax,
      windowMs: config.loginRateLimitWindowMs,
    }),
    cspMode: config.cspMode,
    production: config.environment === 'production',
    csrf: Object.freeze({
      required: config.authMode === 'session',
      secret: config.csrfSecret,
    }),
  });
}

export const PERMISSIONS_POLICY =
  'accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=(), interest-cohort=()';

export function contentSecurityPolicy(production: boolean): Record<string, string[]> {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'base-uri': ["'none'"],
    'connect-src': ["'self'"],
    'font-src': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    'img-src': ["'self'", 'data:'],
    'object-src': ["'none'"],
    'script-src': ["'none'"],
    'script-src-attr': ["'none'"],
    'style-src': ["'self'"],
    'style-src-attr': ["'none'"],
  };
  if (production) directives['upgrade-insecure-requests'] = [];
  return directives;
}

function normalizeOrigin(value: string): string | undefined {
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

/**
 * True when the browser-supplied origin matches an allowlisted origin or the
 * request host itself. Host comparison is the same-origin fallback; the
 * allowlist covers explicit cross-origin frontends.
 */
export function originAllowed(
  candidate: string,
  host: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  const origin = normalizeOrigin(candidate);
  if (origin === undefined) return false;
  if (allowedOrigins.some((allowed) => normalizeOrigin(allowed) === origin)) return true;
  if (host === undefined) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Cross-origin guard for state-changing requests. Browsers send Origin on
 * unsafe methods; non-browser clients usually do not. A mismatching Origin
 * or Referer is rejected before validation or business logic runs.
 */
export function crossOriginRejected(
  method: string,
  headers: Readonly<Record<string, string | string[] | undefined>>,
  allowedOrigins: readonly string[],
): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())) return false;
  const origin = firstHeader(headers['origin']);
  const referer = firstHeader(headers['referer']);
  const candidate = origin ?? referer;
  if (candidate === undefined) return false;
  return !originAllowed(candidate, firstHeader(headers['host']), allowedOrigins);
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}
