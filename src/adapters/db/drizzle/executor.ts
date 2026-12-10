import type { SQL } from 'drizzle-orm';

/**
 * Query surface shared by the Drizzle adapter's repositories, migrations and
 * seeders. Driver differences (sync better-sqlite3, node-postgres result
 * shapes, mysql2 tuples) live in the adapter's executor implementations.
 */

export interface QueryExecutor {
  run(query: SQL): Promise<void>;
  rows<T>(query: SQL): Promise<T[]>;
  transaction<T>(work: (executor: QueryExecutor) => Promise<T>): Promise<T>;
}
