import { DataTypes, type Model, type ModelStatic, type Sequelize } from 'sequelize';

/**
 * User table model. Models are created per Sequelize instance (factory
 * pattern) so tests can build independent in-memory databases.
 */

export interface UserAttributes {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  /** Set only for users that can log in; null for API-only records. */
  readonly passwordHash?: string | null;
}

/** Full row shape including Sequelize-managed timestamps. */
export interface UserRow extends UserAttributes {
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type UserModel = Model<UserAttributes, UserAttributes>;
export type UserModelStatic = ModelStatic<UserModel>;

export function defineUserModel(sequelize: Sequelize): UserModelStatic {
  return sequelize.define<UserModel>(
    'User',
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING(254),
        allowNull: false,
        unique: true,
      },
      name: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },
      passwordHash: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: 'password_hash',
      },
    },
    {
      tableName: 'users',
      underscored: true,
      timestamps: true,
    },
  );
}
