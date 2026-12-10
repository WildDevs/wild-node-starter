import { DataTypes } from 'sequelize';

import type { Migration } from './types.js';

/**
 * RBAC tables: credential column on users, roles, permissions, their join
 * tables and server-side sessions. Portable across sqlite, postgres, mysql
 * and mariadb (UUID columns, no dialect-specific SQL).
 */

export const migration: Migration = {
  async up({ context }) {
    const qi = context.queryInterface;

    await qi.addColumn('users', 'password_hash', {
      type: DataTypes.STRING(255),
      allowNull: true,
    });

    await qi.createTable('roles', {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      name: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      description: { type: DataTypes.STRING(255), allowNull: true },
    });

    await qi.createTable('permissions', {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      code: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      description: { type: DataTypes.STRING(255), allowNull: true },
    });

    await qi.createTable('user_roles', {
      user_id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      role_id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        references: { model: 'roles', key: 'id' },
        onDelete: 'CASCADE',
      },
    });

    await qi.createTable('role_permissions', {
      role_id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        references: { model: 'roles', key: 'id' },
        onDelete: 'CASCADE',
      },
      permission_id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        references: { model: 'permissions', key: 'id' },
        onDelete: 'CASCADE',
      },
    });

    await qi.createTable('sessions', {
      token_hash: { type: DataTypes.STRING(64), primaryKey: true, allowNull: false },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      expires_at: { type: DataTypes.DATE, allowNull: false },
      created_at: { type: DataTypes.DATE, allowNull: false },
    });

    await qi.addIndex('sessions', ['expires_at']);
    await qi.addIndex('user_roles', ['user_id']);
  },

  async down({ context }) {
    const qi = context.queryInterface;
    await qi.removeIndex('sessions', ['expires_at']);
    await qi.removeIndex('user_roles', ['user_id']);
    await qi.dropTable('sessions');
    await qi.dropTable('role_permissions');
    await qi.dropTable('user_roles');
    await qi.dropTable('permissions');
    await qi.dropTable('roles');
    await qi.removeColumn('users', 'password_hash');
  },
};
