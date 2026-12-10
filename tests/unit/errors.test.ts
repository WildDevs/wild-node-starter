import { describe, expect, it } from 'vitest';

import {
  AppError,
  isAppError,
  toProblemDetails,
  toProblemFromUnknown,
} from '../../src/core/errors.js';

describe('AppError', () => {
  it('maps codes to statuses and titles', () => {
    const notFound = AppError.notFound();
    expect(notFound.status).toBe(404);
    expect(notFound.title).toBe('Not found');
    expect(notFound.code).toBe('NOT_FOUND');

    expect(AppError.validation('bad').status).toBe(400);
    expect(AppError.unauthorized().status).toBe(401);
    expect(AppError.forbidden().status).toBe(403);
    expect(AppError.conflict('dup').status).toBe(409);
    expect(AppError.rateLimited().status).toBe(429);
    expect(AppError.internal().status).toBe(500);
  });

  it('detects itself', () => {
    expect(isAppError(AppError.notFound())).toBe(true);
    expect(isAppError(new Error('nope'))).toBe(false);
  });
});

describe('problem documents', () => {
  it('renders an AppError with context', () => {
    const problem = toProblemDetails(AppError.conflict('Exists'), {
      instance: '/api/v1/users',
      requestId: 'req-1',
    });
    expect(problem).toMatchObject({
      type: 'urn:wild:problem:conflict',
      title: 'Conflict',
      status: 409,
      code: 'CONFLICT',
      detail: 'Exists',
      instance: '/api/v1/users',
      requestId: 'req-1',
    });
  });

  it('turns unknown errors into a generic internal problem', () => {
    const { problem, internal } = toProblemFromUnknown(new Error('secret internals'));
    expect(internal).toBe(true);
    expect(problem.code).toBe('INTERNAL');
    expect(problem.status).toBe(500);
    expect(problem.detail).toBeUndefined();
  });

  it('keeps AppError details intact', () => {
    const { problem, internal } = toProblemFromUnknown(AppError.validation('Email required'));
    expect(internal).toBe(false);
    expect(problem.code).toBe('VALIDATION_FAILED');
    expect(problem.detail).toBe('Email required');
  });
});
