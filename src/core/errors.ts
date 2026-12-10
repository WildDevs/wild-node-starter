/**
 * Application error taxonomy and RFC 9457 (problem+json) rendering.
 *
 * Adapters translate framework errors into AppError before rendering; the
 * renderer never exposes stack traces or driver internals.
 */

export type AppErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export type AppErrorStatus = 400 | 401 | 403 | 404 | 409 | 429 | 500;

const defaults: Record<AppErrorCode, { status: AppErrorStatus; title: string }> = {
  VALIDATION_FAILED: { status: 400, title: 'Validation failed' },
  UNAUTHORIZED: { status: 401, title: 'Unauthorized' },
  FORBIDDEN: { status: 403, title: 'Forbidden' },
  NOT_FOUND: { status: 404, title: 'Not found' },
  CONFLICT: { status: 409, title: 'Conflict' },
  RATE_LIMITED: { status: 429, title: 'Too many requests' },
  INTERNAL: { status: 500, title: 'Internal server error' },
};

export interface AppErrorOptions {
  status?: AppErrorStatus;
  detail?: string;
  cause?: unknown;
}

export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: AppErrorCode;
  readonly status: AppErrorStatus;
  readonly title: string;
  readonly detail: string | undefined;

  constructor(code: AppErrorCode, options: AppErrorOptions = {}) {
    super(options.detail ?? defaults[code].title, { cause: options.cause });
    this.code = code;
    this.status = options.status ?? defaults[code].status;
    this.title = defaults[code].title;
    this.detail = options.detail;
  }

  static validation(detail: string): AppError {
    return new AppError('VALIDATION_FAILED', { detail });
  }

  static unauthorized(detail?: string): AppError {
    return new AppError('UNAUTHORIZED', detail === undefined ? {} : { detail });
  }

  static forbidden(detail?: string): AppError {
    return new AppError('FORBIDDEN', detail === undefined ? {} : { detail });
  }

  static notFound(detail = 'The requested resource does not exist.'): AppError {
    return new AppError('NOT_FOUND', { detail });
  }

  static conflict(detail: string): AppError {
    return new AppError('CONFLICT', { detail });
  }

  static rateLimited(detail?: string): AppError {
    return new AppError('RATE_LIMITED', detail === undefined ? {} : { detail });
  }

  static internal(detail?: string, cause?: unknown): AppError {
    const options: AppErrorOptions = {};
    if (detail !== undefined) options.detail = detail;
    if (cause !== undefined) options.cause = cause;
    return new AppError('INTERNAL', options);
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly code: AppErrorCode;
  readonly detail?: string;
  readonly instance?: string;
  readonly requestId?: string;
}

export interface ProblemContext {
  readonly instance?: string;
  readonly requestId?: string;
}

function problemType(code: AppErrorCode): string {
  return `urn:wild:problem:${code.toLowerCase()}`;
}

export function toProblemDetails(error: AppError, context: ProblemContext = {}): ProblemDetails {
  return {
    type: problemType(error.code),
    title: error.title,
    status: error.status,
    code: error.code,
    ...(error.detail !== undefined ? { detail: error.detail } : {}),
    ...(context.instance !== undefined ? { instance: context.instance } : {}),
    ...(context.requestId !== undefined ? { requestId: context.requestId } : {}),
  };
}

/**
 * Maps any thrown value to a problem document. Unknown errors become a
 * generic INTERNAL problem; the original error goes to the logger, never to
 * the client.
 */
export function toProblemFromUnknown(
  value: unknown,
  context: ProblemContext = {},
): { problem: ProblemDetails; internal: boolean } {
  if (isAppError(value)) {
    return { problem: toProblemDetails(value, context), internal: value.status >= 500 };
  }
  return {
    problem: toProblemDetails(AppError.internal(), context),
    internal: true,
  };
}
