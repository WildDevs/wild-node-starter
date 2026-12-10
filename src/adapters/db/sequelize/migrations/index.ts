import { migration as m001 } from './001-create-users.js';
import { migration as m002 } from './002-rbac.js';
import { migration as m003 } from './003-audit.js';
import type { Migration } from './types.js';

/**
 * Explicit migration registry. Order is insertion order; names are unique.
 * Add new migrations here (do not glob the file system).
 */
export const migrations: Readonly<Record<string, Migration>> = {
  '001-create-users': m001,
  '002-rbac': m002,
  '003-audit': m003,
};
