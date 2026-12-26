import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readConfig } from '../src/config.mjs';
import { createDb } from '../src/db.mjs';

// Run in the provider runtime: its private network is unavailable during builds.
const db = createDb(readConfig());
let hasAdmin;
try {
  await db.migrate.latest();
  hasAdmin = Boolean(await db('user_roles').join('roles', 'roles.id', 'user_roles.role_id')
    .where('roles.code', 'admin').first('user_roles.user_id'));
  console.log('Hosted database migrations complete.');
} catch {
  console.error('Hosted database setup failed. Check the private connection settings and migration permissions.');
  process.exitCode = 1;
} finally { await db.destroy(); }

if (!process.exitCode) {
  if (!hasAdmin && process.env.BOOTSTRAP_ADMIN_EMAIL) {
    try {
      const result = await promisify(execFile)(process.execPath, ['scripts/bootstrap-admin.mjs'], {
        cwd: new URL('../', import.meta.url), env: process.env,
      });
      if (result.stdout) process.stdout.write(result.stdout);
    } catch {
      console.error('Initial admin setup failed; no account was overwritten. Check bootstrap settings.');
      process.exitCode = 1;
    }
  }
  if (!process.exitCode) await import('../src/index.mjs');
}
