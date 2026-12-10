import type { QueryInterface } from 'sequelize';

import type {
  AuthRepository,
  AuthUserRecord,
  CreateSessionInput,
  CreateUserWithRoleInput,
  SessionRecord,
} from '../../../../features/auth/auth.repository.js';
import type {
  PermissionModel,
  RoleModel,
  SessionModel,
} from '../models/rbac.js';
import type { UserModel, UserModelStatic } from '../models/user.js';

/**
 * Sequelize implementation of the auth repository. It owns the SQL shapes of
 * sessions, roles and permissions; the auth service stays persistence-blind.
 */

interface SessionRow {
  readonly user_id: string;
  readonly expires_at: Date | string;
  readonly user?:
    | {
        readonly roles?:
          | readonly {
              readonly name: string;
              readonly permissions?: readonly { readonly code: string }[];
            }[]
          | undefined;
      }
    | undefined;
}

export interface SequelizeAuthRepositoryDeps {
  readonly userModel: UserModelStatic;
  readonly roleModel: RoleModel;
  readonly permissionModel: PermissionModel;
  readonly sessionModel: SessionModel;
  readonly queryInterface: QueryInterface;
}

export class SequelizeAuthRepository implements AuthRepository {
  constructor(private readonly deps: SequelizeAuthRepositoryDeps) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const row = await this.deps.userModel.findOne({ where: { email } });
    if (row === null) return null;
    const data = row.get() as unknown as {
      id: string;
      email: string;
      name: string;
      passwordHash?: string | null;
    };
    return { id: data.id, email: data.email, name: data.name, passwordHash: data.passwordHash ?? null };
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    await this.deps.sessionModel.create({
      tokenHash: input.tokenHash,
      userId: input.userId,
      expiresAt: input.expiresAt,
    });
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const row = await this.deps.sessionModel.findOne({
      where: { tokenHash },
      include: [
        {
          model: this.deps.userModel,
          as: 'user',
          include: [
            {
              model: this.deps.roleModel,
              as: 'roles',
              include: [{ model: this.deps.permissionModel, as: 'permissions' }],
            },
          ],
        },
      ],
    });
    if (row === null) return null;

    const data = row.get({ plain: true }) as unknown as SessionRow;
    const roleList = data.user?.roles ?? [];
    const roles = [...new Set(roleList.map((role) => role.name))];
    const permissions = [
      ...new Set(roleList.flatMap((role) => (role.permissions ?? []).map((perm) => perm.code))),
    ];
    const expiresAt = data.expires_at instanceof Date ? data.expires_at : new Date(data.expires_at);

    return { userId: data.user_id, expiresAt, roles, permissions };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.deps.sessionModel.destroy({ where: { tokenHash } });
  }

  async createUserWithRole(input: CreateUserWithRoleInput): Promise<void> {
    const user = await this.deps.userModel.create({
      id: input.id,
      email: input.email,
      name: input.name,
      passwordHash: input.passwordHash,
    });
    const role = await this.deps.roleModel.findOne({ where: { name: input.roleName } });
    if (role === null) {
      throw new Error(`role not found: ${input.roleName}`);
    }
    await this.deps.queryInterface.bulkInsert('user_roles', [
      { user_id: user.get('id') as string, role_id: role.get('id') as string },
    ]);
  }
}

export type { UserModel };
