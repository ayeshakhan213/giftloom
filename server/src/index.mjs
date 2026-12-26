import { readConfig } from './config.mjs';
import { createDb } from './db.mjs';
import { createApp } from './app.mjs';

const config = readConfig();
const db = createDb(config);
let server;
try {
  await db.raw('SELECT 1');
  if (!await db.schema.hasTable('auth_sessions')) throw new Error('Run database migrations before starting the server.');
  const app = await createApp(db, config);
  // Dual-stack binding also serves Railway's IPv6 readiness checks and private network.
  server = app.listen(config.port, '::', () => console.log(`Giftloom API listening on port ${config.port}`));
} catch {
  console.error('Giftloom startup failed. Check database connection, environment variables and migrations.');
  await db.destroy(); process.exitCode = 1;
}
const cleanup = setInterval(async () => {
  try {
    await db('auth_sessions').where('expires_at', '<', new Date()).delete();
    await db('auth_rate_limits').where('expires_at', '<', new Date()).delete();
  } catch { console.error('Session cleanup failed; retrying at next interval.'); }
}, 15 * 60 * 1000);
cleanup.unref();
async function shutdown() {
  clearInterval(cleanup);
  if (server) await new Promise(resolve => server.close(resolve));
  await db.destroy();
}
process.once('SIGTERM', shutdown); process.once('SIGINT', shutdown);
