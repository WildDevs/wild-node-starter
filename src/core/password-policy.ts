import { AppError } from './errors.js';

/**
 * Password policy for operator-created accounts. It intentionally favours
 * length and variety over composition theatre: a 12+ character passphrase with
 * at least three character classes, no common/leaked candidates, and no
 * account-identifying substrings.
 */

export interface PasswordPolicy {
  readonly minLength: number;
  readonly maxLength: number;
  readonly minClasses: number;
}

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  minLength: 12,
  maxLength: 128,
  minClasses: 3,
};

const COMMON_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  'password1234',
  'password12345',
  'qwertyuiop12',
  'qwerty123456',
  'letmein12345',
  'welcome12345',
  'admin1234567',
  'changeme1234',
  'iloveyou1234',
  'monkey123456',
  'dragon123456',
  'football1234',
  'baseball1234',
  'sunshine1234',
  'princess1234',
  'trustno1',
  'correcthorsebatterystaple',
]);

export interface PasswordContext {
  readonly email?: string;
  readonly name?: string;
}

export function passwordProblems(
  password: string,
  context: PasswordContext = {},
  policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY,
): readonly string[] {
  const problems: string[] = [];
  if (password.length < policy.minLength) {
    problems.push(`must be at least ${policy.minLength} characters`);
  }
  if (password.length > policy.maxLength) {
    problems.push(`must be at most ${policy.maxLength} characters`);
  }

  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((pattern) =>
    pattern.test(password),
  ).length;
  if (classes < policy.minClasses) {
    problems.push(`must use at least ${policy.minClasses} of lowercase, uppercase, digit, symbol`);
  }

  const normalized = password.toLowerCase();
  if (COMMON_PASSWORDS.has(normalized)) {
    problems.push('must not be a common password');
  }
  if (/(.)\1{3,}/.test(password)) {
    problems.push('must not repeat the same character four or more times');
  }

  const identifiers = [context.email?.split('@')[0], context.name]
    .filter((value): value is string => value !== undefined)
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length >= 3);
  if (identifiers.some((identifier) => normalized.includes(identifier))) {
    problems.push('must not contain the account email or name');
  }

  return problems;
}

export function assertPassword(
  password: string,
  context: PasswordContext = {},
  policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY,
): void {
  const problems = passwordProblems(password, context, policy);
  if (problems.length > 0) {
    throw AppError.validation(`Password does not meet the policy: ${problems.join('; ')}`);
  }
}
