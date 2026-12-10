import { DataTypes } from 'sequelize';

import type { Migration } from './types.js';

/**
 * Append-only audit events. No foreign keys on actor/target on purpose:
 * audit records must survive user and role deletion. integrity_hash is an
 * HMAC over the canonical event payload (AUDIT_SECRET / CSRF_SECRET).
 */

export const migration: Migration = {
  async up({ context }) {
    const qi = context.queryInterface;

    await qi.createTable('audit_events', {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      occurred_at: { type: DataTypes.DATE, allowNull: false },
      actor_id: { type: DataTypes.UUID, allowNull: true },
      actor_type: { type: DataTypes.STRING(16), allowNull: false },
      action: { type: DataTypes.STRING(64), allowNull: false },
      target_type: { type: DataTypes.STRING(64), allowNull: true },
      target_id: { type: DataTypes.STRING(36), allowNull: true },
      outcome: { type: DataTypes.STRING(16), allowNull: false },
      reason: { type: DataTypes.STRING(255), allowNull: true },
      request_id: { type: DataTypes.STRING(64), allowNull: true },
      ip: { type: DataTypes.STRING(64), allowNull: true },
      user_agent: { type: DataTypes.STRING(255), allowNull: true },
      metadata: { type: DataTypes.TEXT, allowNull: true },
      integrity_hash: { type: DataTypes.STRING(64), allowNull: false },
    });

    await qi.addIndex('audit_events', ['occurred_at']);
    await qi.addIndex('audit_events', ['actor_id']);
    await qi.addIndex('audit_events', ['action']);
  },

  async down({ context }) {
    await context.queryInterface.dropTable('audit_events');
  },
};
