import { Type, type Static } from '@sinclair/typebox';

/**
 * JSON Schema definitions for the users API (TypeBox). One schema feeds
 * request validation now and OpenAPI generation later.
 */

export const createUserBodySchema = Type.Object(
  {
    email: Type.String({ format: 'email', maxLength: 254 }),
    name: Type.String({ minLength: 1, maxLength: 120 }),
  },
  { additionalProperties: false },
);

export type CreateUserBody = Static<typeof createUserBodySchema>;

export const userIdParamsSchema = Type.Object({
  id: Type.String({ minLength: 1 }),
});

export const listUsersQuerySchema = Type.Object(
  {
    page: Type.Optional(Type.Integer({ minimum: 1 })),
    pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
  },
  { additionalProperties: false },
);

export const userResponseSchema = Type.Object({
  id: Type.String(),
  email: Type.String(),
  name: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
});

export type UserResponse = Static<typeof userResponseSchema>;
