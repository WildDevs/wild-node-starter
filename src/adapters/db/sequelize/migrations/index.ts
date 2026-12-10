import { migration as m001 } from './001-create-users.js';
import type { Migration } from './types.js';

/**
 * Explicit migration registry. Order is insertion order; names are unique.
 * Add new migrations here (do not glob the file system).
 */
export const migrations: Readonly<Record<string, Migration>> = {
  '001-create-users': m001,
};
