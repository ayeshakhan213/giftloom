import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
export const csrfToken = () => randomBytes(32).toString('hex');
export const saveSession = req => new Promise((resolve, reject) => req.session.save(e => e ? reject(e) : resolve()));
export const regenerateSession = req => new Promise((resolve, reject) => req.session.regenerate(e => e ? reject(e) : resolve()));
export const destroySession = req => new Promise((resolve, reject) => req.session.destroy(e => e ? reject(e) : resolve()));

export function verifyCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const supplied = req.get('X-CSRF-Token') || '';
  const expected = req.session?.csrfToken || '';
  if (!expected || !/^[a-f0-9]{64}$/.test(supplied) || supplied.length !== expected.length ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
    return next(new HttpError(403, 'CSRF_INVALID', 'Your session changed. Refresh and try again.'));
  }
  next();
}

export async function publicUser(db, id) {
  const user = await db('users').select('id', 'full_name', 'email', 'phone', 'account_status', 'auth_version', 'must_change_password').where({ id }).first();
  if (!user) return null;
  const roles = await db('user_roles as ur').join('roles as r', 'r.id', 'ur.role_id').where('ur.user_id', id).pluck('r.code');
  const businesses = await db('business_members as bm').join('businesses as b', 'b.id', 'bm.business_id')
    .where({ 'bm.user_id': id, 'bm.active': true, 'b.active': true }).select('b.id', 'b.name', 'bm.member_role');
  return { id: user.id, name: user.full_name, email: user.email, phone: user.phone,
    status: user.account_status, roles, businesses, mustChangePassword: Boolean(user.must_change_password), authVersion: user.auth_version };
}

export function requireAuth(db) {
  return async (req, res, next) => {
    if (!req.session.userId) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in.');
    const user = await publicUser(db, req.session.userId);
    const absoluteExpired = !req.session.issuedAt || Date.now() - req.session.issuedAt > 24 * 60 * 60 * 1000;
    if (!user || user.status !== 'active' || user.authVersion !== req.session.authVersion || absoluteExpired) {
      await destroySession(req);
      throw new HttpError(401, 'SESSION_EXPIRED', 'Please sign in again.');
    }
    req.user = user;
    next();
  };
}
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.some(role => req.user.roles.includes(role))) {
      throw new HttpError(403, 'FORBIDDEN', 'This account does not have access to this portal.');
    }
    if (req.user.mustChangePassword) throw new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'Update your initial password first.');
    if (roles.includes('vendor') && !roles.includes('admin') && req.user.businesses.length === 0) {
      throw new HttpError(403, 'BUSINESS_ACCESS_REQUIRED', 'No active business is assigned to this account.');
    }
    next();
  };
}
export function responseUser(user) {
  const { authVersion: _private, ...result } = user;
  return result;
}
export async function recordAuthEvent(db, userId, event, actorId = null) {
  await db('auth_events').insert({ id: randomUUID(), user_id: userId, actor_id: actorId, event });
}

// Durable fixed-window buckets work across multiple API instances. Never log identifiers.
export function rateLimit(db, config, { scope, max, key = req => req.ip, windowMs = 15 * 60 * 1000 }) {
  return async (req, res, next) => {
    const window = Math.floor(Date.now() / windowMs);
    const bucket = createHmac('sha256', config.secret).update(`${scope}:${window}:${key(req)}`).digest('hex');
    await db('auth_rate_limits').insert({ bucket, hits: 1, expires_at: new Date((window + 1) * windowMs) })
      .onConflict('bucket').merge({ hits: db.raw('hits + 1') });
    const row = await db('auth_rate_limits').where({ bucket }).first();
    if (row.hits > max) {
      res.set('Retry-After', String(Math.ceil(((window + 1) * windowMs - Date.now()) / 1000)));
      throw new HttpError(429, 'RATE_LIMITED', 'Too many attempts. Please try again later.');
    }
    next();
  };
}
