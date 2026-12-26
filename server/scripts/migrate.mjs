import { readConfig } from '../src/config.mjs';
import { createDb } from '../src/db.mjs';
const config = readConfig();
const db = createDb(config);
try {
  const command = process.argv[2] || 'up';
  if (command === 'up') {
    const [, applied] = await db.migrate.latest();
    console.log(`Applied ${applied.length} migration(s).`);
  } else if (command === 'status') {
    const [completed, pending] = await db.migrate.list();
    console.log(JSON.stringify({ completed: completed.map(x => x.name), pending: pending.map(x => x.file) }, null, 2));
  } else if (command === 'down') {
    if (process.env.ALLOW_DESTRUCTIVE_ROLLBACK !== 'yes') throw new Error('Rollback requires ALLOW_DESTRUCTIVE_ROLLBACK=yes. Back up the database first.');
    const [, removed] = await db.migrate.rollback();
    console.log(`Rolled back ${removed.length} migration(s).`);
  } else throw new Error('Use up, status or down.');
} catch (error) {
  // Driver errors may include connection strings or query parameters. Keep them private.
  console.error(`Migration failed (${error.code || 'CONFIG_OR_MIGRATION_ERROR'}). Check database access and migration state; MySQL DDL is not transactional.`);
  process.exitCode = 1;
} finally { await db.destroy(); }
