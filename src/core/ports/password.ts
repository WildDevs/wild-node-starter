/**
 * Password hashing port. The feature layer never imports argon2; adapters
 * provide the implementation.
 */

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(hash: string, plain: string): Promise<boolean>;
}
