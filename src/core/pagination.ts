import { AppError } from './errors.js';

/**
 * Shared list conventions: { data, meta } responses with a bounded page size.
 */

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PageQuery {
  readonly page: number;
  readonly pageSize: number;
}

export interface PageMeta {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface PageResult<T> {
  readonly data: readonly T[];
  readonly meta: PageMeta;
}

function describeValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return 'non-numeric value';
}

function toPositiveInt(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw AppError.validation(`Expected a positive integer, received "${describeValue(value)}".`);
  }
  return parsed;
}

export function parsePageQuery(input: { page?: unknown; pageSize?: unknown }): PageQuery {
  return Object.freeze({
    page: toPositiveInt(input.page, 1),
    pageSize: Math.min(toPositiveInt(input.pageSize, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  });
}

export function toOffset(query: PageQuery): number {
  return (query.page - 1) * query.pageSize;
}

export function toPageResult<T>(rows: readonly T[], total: number, query: PageQuery): PageResult<T> {
  return Object.freeze({
    data: rows,
    meta: Object.freeze({
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    }),
  });
}
