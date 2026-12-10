import argon2 from 'argon2';
import { Op, QueryTypes } from 'sequelize';
import { uuidv7 } from 'uuidv7';

import type { Migration, MigrationArgs } from '../migrations/types.js';

/**
 * Baseline RBAC data: permission catalog, admin and member roles with their
 * grants, and a development admin account. The demo admin is never created
 * in production (context.environment).
 */

const PERMISSIONS: ReadonlyArray<{ code: string; description: string }> = [
  { code: 'users:read', description: 'List and read users' },
  { code: 'users:write', description: 'Create and modify users' },
  { code: 'roles:manage', description: 'Manage roles and permissions' },
  { code: 'audit:read', description: 'Read the audit trail' },
];

const ROLES: ReadonlyArray<{ name: string; description: string }> = [
  { name: 'admin', description: 'Full access' },
  { name: 'member', description: 'Read-only access to users' },
];

const ROLE_GRANTS: Readonly<Record<string, readonly string[]>> = {
  admin: PERMISSIONS.map((permission) => permission.code),
  member: ['users:read'],
};

const DEV_ADMIN_EMAIL = 'admin@example.com';
const DEV_ADMIN_PASSWORD = 'admin-dev-password';

async function existingCodes({ context }: MigrationArgs, table: 'roles' | 'permissions', column: 'name' | 'code'): Promise<Set<string>> {
  const rows = await context.sequelize.query<Record<string, string>>(
    `SELECT ${column} AS value FROM ${table}`,
    { type: QueryTypes.SELECT },
  );
  return new Set(rows.map((row) => row['value'] ?? ''));
}

export const migration: Migration = {
  async up({ context }: MigrationArgs) {
    const now = new Date();
    const permissionCodes = await existingCodes({ context }, 'permissions', 'code');
    for (const permission of PERMISSIONS) {
      if (permissionCodes.has(permission.code)) continue;
      await context.queryInterface.bulkInsert('permissions', [
        { id: uuidv7(), code: permission.code, description: permission.description },
      ]);
    }

    const roleNames = await existingCodes({ context }, 'roles', 'name');
    for (const role of ROLES) {
      if (roleNames.has(role.name)) continue;
      await context.queryInterface.bulkInsert('roles', [
        { id: uuidv7(), name: role.name, description: role.description },
      ]);
    }

    const roleRows = await context.sequelize.query<{ id: string; name: string }>(
      'SELECT id, name FROM roles',
      { type: QueryTypes.SELECT },
    );
    const permissionRows = await context.sequelize.query<{ id: string; code: string }>(
      'SELECT id, code FROM permissions',
      { type: QueryTypes.SELECT },
    );
    const roleByName = new Map(roleRows.map((row) => [row.name, row.id]));
    const permissionByCode = new Map(permissionRows.map((row) => [row.code, row.id]));

    const existingPairs = await context.sequelize.query<{ role_id: string; permission_id: string }>(
      'SELECT role_id, permission_id FROM role_permissions',
      { type: QueryTypes.SELECT },
    );
    const pairKeys = new Set(existingPairs.map((pair) => `${pair.role_id}:${pair.permission_id}`));

    const grants: Array<{ role_id: string; permission_id: string }> = [];
    for (const [roleName, codes] of Object.entries(ROLE_GRANTS)) {
      const roleId = roleByName.get(roleName);
      if (roleId === undefined) continue;
      for (const code of codes) {
        const permissionId = permissionByCode.get(code);
        if (permissionId === undefined) continue;
        if (pairKeys.has(`${roleId}:${permissionId}`)) continue;
        grants.push({ role_id: roleId, permission_id: permissionId });
      }
    }
    if (grants.length > 0) await context.queryInterface.bulkInsert('role_permissions', grants);

    if (context.environment === 'production') return;

    const adminRows = await context.sequelize.query<{ id: string }>(
      'SELECT id FROM users WHERE email = :email LIMIT 1',
      { type: QueryTypes.SELECT, replacements: { email: DEV_ADMIN_EMAIL } },
    );
    if (adminRows.length > 0) return;

    const adminId = uuidv7();
    const passwordHash = await argon2.hash(DEV_ADMIN_PASSWORD, { type: argon2.argon2id });
    await context.queryInterface.bulkInsert('users', [
      {
        id: adminId,
        email: DEV_ADMIN_EMAIL,
        name: 'Admin User',
        password_hash: passwordHash,
        created_at: now,
        updated_at: now,
      },
    ]);
    const adminRoleId = roleByName.get('admin');
    if (adminRoleId !== undefined) {
      await context.queryInterface.bulkInsert('user_roles', [
        { user_id: adminId, role_id: adminRoleId },
      ]);
    }
  },

  async down({ context }: MigrationArgs) {
    const emails = [DEV_ADMIN_EMAIL];
    const adminRows = await context.sequelize.query<{ id: string }>(
      'SELECT id FROM users WHERE email IN (:emails)',
      { type: QueryTypes.SELECT, replacements: { emails } },
    );
    const adminIds = adminRows.map((row) => row.id);
    if (adminIds.length > 0) {
      await context.queryInterface.bulkDelete('user_roles', { user_id: { [Op.in]: adminIds } });
      await context.queryInterface.bulkDelete('users', { id: { [Op.in]: adminIds } });
    }

    const roles = ROLES.map((role) => role.name);
    const roleRows = await context.sequelize.query<{ id: string }>(
      'SELECT id FROM roles WHERE name IN (:roles)',
      { type: QueryTypes.SELECT, replacements: { roles } },
    );
    const roleIds = roleRows.map((row) => row.id);
    if (roleIds.length > 0) {
      await context.queryInterface.bulkDelete('role_permissions', {
        role_id: { [Op.in]: roleIds },
      });
      await context.queryInterface.bulkDelete('roles', { id: { [Op.in]: roleIds } });
    }

    const codes = PERMISSIONS.map((permission) => permission.code);
    await context.queryInterface.bulkDelete('permissions', { code: { [Op.in]: codes } });
  },
};
