import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/core/errors.js';
import { assertPassword, passwordProblems } from '../../src/core/password-policy.js';

describe('password policy', () => {
  it('accepts a long passphrase with three character classes', () => {
    expect(passwordProblems('Correct-Horse-Battery-9')).toEqual([]);
    expect(() => assertPassword('Correct-Horse-Battery-9')).not.toThrow();
  });

  it('rejects short, single-class and repeated passwords', () => {
    expect(passwordProblems('short1!')).toContain('must be at least 12 characters');
    expect(passwordProblems('alllowercaseonly')).toContain(
      'must use at least 3 of lowercase, uppercase, digit, symbol',
    );
    expect(passwordProblems('Aaaa1111bbbb')).toContain(
      'must not repeat the same character four or more times',
    );
  });

  it('rejects common passwords and account identifiers', () => {
    expect(passwordProblems('password1234')).toContain('must not be a common password');
    expect(passwordProblems('Ada-Lovelace-2026!', { email: 'ada@example.com' })).toContain(
      'must not contain the account email or name',
    );
    expect(passwordProblems('Ray-Lovelace-2026!', { name: 'Ray' })).toContain(
      'must not contain the account email or name',
    );
  });

  it('throws a validation AppError with the problems as detail', () => {
    try {
      assertPassword('weak');
      expect.unreachable('weak password should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('VALIDATION_FAILED');
      expect((error as AppError).detail).toContain('at least 12 characters');
    }
  });
});
