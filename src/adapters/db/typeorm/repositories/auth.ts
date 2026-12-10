import { LessThan, Not, type DataSource } from 'typeorm';

import type {
  AuthRepository,
  AuthUserRecord,
  CreateSessionInput,
  CreateUserWithRoleInput,
  SessionRecord,
  SessionSummary,
} from '../../../../features/auth/auth.repository.js';
import { Permission, Role, RolePermission, Session, User, UserRole } from '../entities.js';

/**
 * TypeORM auth repository: sessions resolve roles and permissions through
 * query-builder joins on the explicit join entities.
 */

export class TypeOrmAuthRepository implements AuthRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const row = await this.dataSource.getRepository(User).findOne({ where: { email } });
    if (row === null) return null;
    return { id: row.id, email: row.email, name: row.name, passwordHash: row.passwordHash };
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    await this.dataSource.getRepository(Session).save({
      tokenHash: input.tokenHash,
      userId: input.userId,
      expiresAt: input.expiresAt.toISOString(),
      createdAt: new Date().toISOString(),
    });
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const session = await this.dataSource.getRepository(Session).findOne({ where: { tokenHash } });
    if (session === null) return null;
    const roles = await this.dataSource
      .createQueryBuilder()
      .select('r.name', 'name')
      .from(Role, 'r')
      .innerJoin(UserRole, 'ur', 'ur.role_id = r.id')
      .where('ur.user_id = :userId', { userId: session.userId })
      .getRawMany<{ name: string }>();
    const permissions = await this.dataSource
      .createQueryBuilder()
      .select('p.code', 'code')
      .from(Permission, 'p')
      .innerJoin(RolePermission, 'rp', 'rp.permission_id = p.id')
      .innerJoin(UserRole, 'ur', 'ur.role_id = rp.role_id')
      .where('ur.user_id = :userId', { userId: session.userId })
      .getRawMany<{ code: string }>();
    return {
      userId: session.userId,
      expiresAt: new Date(session.expiresAt),
      roles: [...new Set(roles.map((row) => row.name))],
      permissions: [...new Set(permissions.map((row) => row.code))],
    };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.dataSource.getRepository(Session).delete({ tokenHash });
  }

  async listSessions(userId: string): Promise<readonly SessionSummary[]> {
    const sessions = await this.dataSource.getRepository(Session).find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    return sessions.map((session) => ({
      id: session.tokenHash.slice(0, 16),
      createdAt: new Date(session.createdAt),
      expiresAt: new Date(session.expiresAt),
    }));
  }

  async revokeSessions(userId: string, exceptTokenHash?: string): Promise<number> {
    const result = await this.dataSource.getRepository(Session).delete({
      userId,
      ...(exceptTokenHash === undefined ? {} : { tokenHash: Not(exceptTokenHash) }),
    });
    return result.affected ?? 0;
  }

  async deleteExpiredSessions(now: Date): Promise<number> {
    const result = await this.dataSource.getRepository(Session).delete({
      expiresAt: LessThan(now.toISOString()),
    });
    return result.affected ?? 0;
  }

  async createUserWithRole(input: CreateUserWithRoleInput): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const now = new Date().toISOString();
      await manager.getRepository(User).save({
        id: input.id,
        email: input.email,
        name: input.name,
        passwordHash: input.passwordHash,
        createdAt: now,
        updatedAt: now,
      });
      const role = await manager.getRepository(Role).findOne({ where: { name: input.roleName } });
      if (role === null) throw new Error(`role not found: ${input.roleName}`);
      await manager.getRepository(UserRole).save({ userId: input.id, roleId: role.id });
    });
  }
}
