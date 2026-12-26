import { readConfig } from '../server/src/config.mjs';
import { createDb } from '../server/src/db.mjs';
import { createApp } from '../server/src/app.mjs';

// Vercel invokes this handler without app.listen(). Reuse the pool on warm invocations.
let ready;
export default async function handler(req, res) {
  if (!ready) ready = (async () => {
    const config = readConfig();
    const db = createDb(config);
    try { return await createApp(db, config); }
    catch (error) { await db.destroy(); throw error; }
  })();
  try {
    const app = await ready;
    return app(req, res);
  } catch {
    ready = undefined;
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: { code: 'SERVICE_NOT_READY', message: 'Giftloom is not configured yet. Please try again shortly.' } }));
  }
}
