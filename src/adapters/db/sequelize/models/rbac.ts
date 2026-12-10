import { DataTypes, type Model, type ModelStatic, type Sequelize } from 'sequelize';

import type { UserModelStatic } from './user.js';

/**
 * RBAC models: roles, permissions, sessions and the two join tables. Models
 * are factories so every Sequelize instance (tests included) owns its own
 * definitions. Associations are wired in associateRbacModels().
 */

export interface RoleAttributes {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
}

export interface PermissionAttributes {
  readonly id: string;
  readonly code: string;
  readonly description: string | null;
}

export interface SessionAttributes {
  readonly tokenHash: string;
  readonly userId: string;
  readonly expiresAt: Date;
}

export type RoleInstance = Model<RoleAttributes, RoleAttributes>;
export type PermissionInstance = Model<PermissionAttributes, PermissionAttributes>;
export type SessionInstance = Model<SessionAttributes, SessionAttributes>;

export type RoleModel = ModelStatic<RoleInstance>;
export type PermissionModel = ModelStatic<PermissionInstance>;
export type SessionModel = ModelStatic<SessionInstance>;

export interface RbacModels {
  readonly role: RoleModel;
  readonly permission: PermissionModel;
  readonly session: SessionModel;
}

export function defineRbacModels(sequelize: Sequelize): RbacModels {
  const role = sequelize.define<RoleInstance>(
    'Role',
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      name: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      description: { type: DataTypes.STRING(255), allowNull: true },
    },
    { tableName: 'roles', underscored: true, timestamps: false },
  );

  const permission = sequelize.define<PermissionInstance>(
    'Permission',
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      code: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      description: { type: DataTypes.STRING(255), allowNull: true },
    },
    { tableName: 'permissions', underscored: true, timestamps: false },
  );

  const session = sequelize.define<SessionInstance>(
    'Session',
    {
      tokenHash: { type: DataTypes.STRING(64), primaryKey: true, allowNull: false, field: 'token_hash' },
      userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
      expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
    },
    { tableName: 'sessions', underscored: true, timestamps: true, updatedAt: false },
  );

  return { role, permission, session };
}

export function associateRbacModels(
  user: UserModelStatic,
  models: RbacModels,
): void {
  user.belongsToMany(models.role, {
    through: 'user_roles',
    as: 'roles',
    foreignKey: 'user_id',
    otherKey: 'role_id',
    timestamps: false,
  });
  models.role.belongsToMany(models.permission, {
    through: 'role_permissions',
    as: 'permissions',
    foreignKey: 'role_id',
    otherKey: 'permission_id',
    timestamps: false,
  });
  models.session.belongsTo(user, { foreignKey: 'user_id', as: 'user' });
}
