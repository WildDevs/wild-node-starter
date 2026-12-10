import { Type } from '@sinclair/typebox';

/**
 * Request schemas for the auth routes. Validation runs in the HTTP adapter
 * before handlers.
 */

export const loginBodySchema = Type.Object(
  {
    email: Type.String({ format: 'email', maxLength: 254 }),
    password: Type.String({ minLength: 8, maxLength: 128 }),
  },
  { additionalProperties: false },
);

export type LoginBody = {
  email: string;
  password: string;
};

export interface PrincipalResponse {
  readonly id: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}
