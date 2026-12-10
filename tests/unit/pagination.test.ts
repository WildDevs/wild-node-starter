import { describe, expect, it } from 'vitest';

import { AppError, isAppError } from '../../src/core/errors.js';
import { parsePageQuery, toOffset, toPageResult } from '../../src/core/pagination.js';

describe('pagination', () => {
  it('applies defaults', () => {
    expect(parsePageQuery({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('clamps the page size to the maximum', () => {
    expect(parsePageQuery({ pageSize: '500' }).pageSize).toBe(100);
  });

  it('accepts numeric input from query strings', () => {
    expect(parsePageQuery({ page: '3', pageSize: '25' })).toEqual({ page: 3, pageSize: 25 });
  });

  it('rejects non-numeric values with a validation error', () => {
    expect(() => parsePageQuery({ page: 'abc' })).toThrowError(AppError);
    try {
      parsePageQuery({ page: 'abc' });
    } catch (error) {
      expect(isAppError(error) && error.code).toBe('VALIDATION_FAILED');
    }
  });

  it('computes the offset and the page envelope', () => {
    const query = { page: 3, pageSize: 10 };
    expect(toOffset(query)).toBe(20);
    expect(toPageResult(['a', 'b'], 42, query)).toEqual({
      data: ['a', 'b'],
      meta: { page: 3, pageSize: 10, total: 42, totalPages: 5 },
    });
    expect(toPageResult([], 0, query).meta.totalPages).toBe(0);
  });
});
