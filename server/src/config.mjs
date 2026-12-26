import { readFileSync } from 'node:fs';

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const secret = env.SESSION_SECRET || '';
  if (Buffer.byteLength(secret) < 32 || /REPLACE|CHANGE_ME/.test(secret)) {
    throw new Error('SESSION_SECRET must contain at least 32 random bytes.');
  }
  let databaseUrl;
  try { databaseUrl = new URL(env.DATABASE_URL || ''); }
  catch { throw new Error('A valid MySQL DATABASE_URL is required.'); }
  if (databaseUrl.protocol !== 'mysql:' || !databaseUrl.hostname || !databaseUrl.pathname.slice(1)) {
    throw new Error('A MySQL DATABASE_URL including a database name is required.');
  }
  const origin = env.APP_ORIGIN || 'http://localhost:3000';
  const originUrl = new URL(origin);
  if (originUrl.origin !== origin || (production && originUrl.protocol !== 'https:')) {
    throw new Error('APP_ORIGIN must be an origin; HTTPS is required in production.');
  }
  const allowedOrigins = [...new Set([origin, ...(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean)])];
  for (const value of allowedOrigins) {
    const u = new URL(value);
    if (u.origin !== value || (production && u.protocol !== 'https:')) throw new Error('Invalid allowed origin.');
  }
  const proxyHops = Number(env.TRUST_PROXY_HOPS || 0);
  const sessionHours = Number(env.SESSION_HOURS || 8);
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5) throw new Error('Invalid proxy hop count.');
  if (!Number.isFinite(sessionHours) || sessionHours < 1 || sessionHours > 24) throw new Error('Invalid session duration.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');
  const ssl = env.DB_SSL === 'true' ? { rejectUnauthorized: true, verifyIdentity: true } : undefined;
  if (ssl && env.DB_SSL_CA_BASE64) ssl.ca = Buffer.from(env.DB_SSL_CA_BASE64, 'base64').toString();
  if (ssl && env.DB_SSL_CA_FILE) ssl.ca = readFileSync(env.DB_SSL_CA_FILE, 'utf8');
  // Railway encrypts this private, project-scoped connection with WireGuard.
  // mysql2 cannot detect that transport, so allow its auth-key exchange only here.
  const railwayPrivate = env.DB_PRIVATE_RAILWAY_NETWORK === 'true';
  if (railwayPrivate && (!env.RAILWAY_PROJECT_ID || !env.RAILWAY_ENVIRONMENT_ID ||
    !databaseUrl.hostname.endsWith('.railway.internal') || ssl)) {
    throw new Error('Private Railway mode requires a Railway runtime and an internal database hostname, without public TLS settings.');
  }
  return {
    production, secret, port, origin, allowedOrigins, proxyHops,
    sessionMs: sessionHours * 60 * 60 * 1000,
    cookieName: production ? '__Host-giftloom.sid' : 'giftloom.sid',
    database: {
      host: databaseUrl.hostname, port: Number(databaseUrl.port || 3306),
      user: decodeURIComponent(databaseUrl.username), password: decodeURIComponent(databaseUrl.password),
      database: databaseUrl.pathname.slice(1), charset: 'utf8mb4', timezone: 'Z', ssl,
      ...(railwayPrivate ? { allowPublicKeyRetrieval: true } : {}),
      multipleStatements: false, connectTimeout: 10000,
    },
  };
}
