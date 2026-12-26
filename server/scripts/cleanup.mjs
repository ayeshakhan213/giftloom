import { readConfig } from '../src/config.mjs';
import { createDb } from '../src/db.mjs';
const db = createDb(readConfig());
try {
  const now = new Date();
  const sessions = await db('auth_sessions').where('expires_at', '<', now).delete();
  const buckets = await db('auth_rate_limits').where('expires_at', '<', now).delete();
  console.log(`Removed ${sessions} expired sessions and ${buckets} expired rate-limit buckets.`);
} catch { console.error('Expired-record cleanup failed. Check the database connection.'); process.exitCode = 1; }
finally { await db.destroy(); }
