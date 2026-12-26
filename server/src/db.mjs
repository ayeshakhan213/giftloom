import knex from 'knex';
import { fileURLToPath } from 'node:url';

export function createDb(config) {
  return knex({
    client: 'mysql2', connection: config.database,
    pool: { min: 0, max: 8, afterCreate(connection, done) {
      connection.query("SET time_zone = '+00:00'", (error) => done(error, connection));
    } },
    acquireConnectionTimeout: 10000,
    migrations: { directory: fileURLToPath(new URL('../db/migrations/', import.meta.url)), loadExtensions: ['.cjs'] },
  });
}
