import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import session from 'express-session';
import { randomUUID, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { MySqlSessionStore } from './session-store.mjs';
import { hashPassword, passwordSchema, verifyPassword } from './passwords.mjs';
import {
  HttpError, csrfToken, verifyCsrf, saveSession, regenerateSession, destroySession,
  requireAuth, requireRole, publicUser, responseUser, recordAuthEvent, rateLimit,
} from './security.mjs';

const email = z.string().trim().email().max(254).transform(value => value.toLowerCase());
const profile = z.object({ name: z.string().trim().min(2).max(100), email, password: passwordSchema }).strict();
const login = z.object({ email, password: z.string().min(1).max(1024), portal: z.enum(['customer', 'vendor', 'admin']).optional() }).strict();
const provision = profile.extend({ role: z.enum(['vendor', 'admin']), businessId: z.uuid().optional() })
  .refine(value => value.role !== 'vendor' || value.businessId, 'A vendor needs a business.');
const parse = (schema, value) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, 'VALIDATION_ERROR', result.error.issues[0]?.message || 'Invalid request.');
  return result.data;
};

export async function createApp(db, config, { authLimit = 50, loginLimit = 10 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.proxyHops) app.set('trust proxy', config.proxyHops);
  app.use(helmet({ contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': config.production ? [] : null } } }));
  app.use((req, res, next) => { req.requestId = randomUUID(); res.set('X-Request-ID', req.requestId); next(); });
  app.get('/api/health/live', (req, res) => res.json({ status: 'ok', service: 'giftloom-api' }));
  app.get('/api/health/ready', async (req, res) => {
    try { await db.raw('SELECT 1'); await db('roles').where({ code: 'admin' }).first().then(row => { if (!row) throw new Error(); }); }
    catch { throw new HttpError(503, 'NOT_READY', 'Database or migrations are not ready.'); }
    res.json({ status: 'ready' });
  });
  app.use('/api', cors({
    origin(origin, callback) { callback(null, !origin || config.allowedOrigins.includes(origin)); },
    credentials: true, methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  }));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('Origin');
    if (origin && !config.allowedOrigins.includes(origin)) throw new HttpError(403, 'ORIGIN_DENIED', 'This origin is not allowed.');
    next();
  });
  app.use('/api', express.json({ limit: '16kb', strict: true }));
  const store = new MySqlSessionStore(db, config.sessionMs);
  app.use('/api', session({
    name: config.cookieName, secret: config.secret, store, resave: false, saveUninitialized: false,
    rolling: true, cookie: { httpOnly: true, secure: config.production, sameSite: 'lax', maxAge: config.sessionMs, path: '/' },
  }));
  app.use('/api', verifyCsrf);
  const auth = express.Router();
  const authenticated = requireAuth(db);
  // Slow comparison for unknown emails reduces account-discovery timing differences.
  const dummyHash = await hashPassword(randomBytes(24).toString('hex'));
  const limited = rateLimit(db, config, { scope: 'auth-ip', max: authLimit });
  const accountLimited = rateLimit(db, config, { scope: 'login-email', max: loginLimit,
    key: req => typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'missing' });
  const establish = async (req, userId, verifiedVersion) => {
    const user = await publicUser(db, userId);
    if (!user || user.status !== 'active' || user.authVersion !== verifiedVersion) {
      throw new HttpError(401, 'SESSION_CHANGED', 'Your account changed. Please sign in again.');
    }
    await regenerateSession(req);
    req.session.userId = userId; req.session.authVersion = user.authVersion;
    req.session.issuedAt = Date.now(); req.session.csrfToken = csrfToken();
    await saveSession(req);
    return { user: responseUser(user), csrfToken: req.session.csrfToken };
  };
  auth.get('/csrf', limited, async (req, res) => {
    if (!req.session.csrfToken) req.session.csrfToken = csrfToken();
    await saveSession(req); res.json({ csrfToken: req.session.csrfToken });
  });
  auth.post('/register', limited, async (req, res) => {
    const input = parse(profile, req.body);
    const passwordHash = await hashPassword(input.password); const id = randomUUID();
    try {
      await db.transaction(async trx => {
        await trx('users').insert({ id, full_name: input.name, email: input.email, password_hash: passwordHash });
        const role = await trx('roles').where({ code: 'customer' }).first();
        await trx('user_roles').insert({ user_id: id, role_id: role.id });
        await recordAuthEvent(trx, id, 'customer_registered', id);
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'ACCOUNT_EXISTS', 'An account already uses this email. Please sign in.');
      throw error;
    }
    res.status(201).json(await establish(req, id, 1));
  });
  auth.post('/login', limited, accountLimited, async (req, res) => {
    const input = parse(login, req.body);
    const row = await db('users').where({ email: input.email }).first();
    const valid = Buffer.byteLength(input.password, 'utf8') <= 72 && await verifyPassword(input.password, row?.password_hash || dummyHash);
    if (!valid || !row || row.account_status !== 'active') {
      await recordAuthEvent(db, row?.id || null, 'login_failed');
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    const user = await publicUser(db, row.id);
    if (input.portal && !user.roles.includes(input.portal)) throw new HttpError(403, 'PORTAL_ACCESS_DENIED', 'This account does not have access to the selected portal.');
    if (input.portal === 'vendor' && user.businesses.length === 0) throw new HttpError(403, 'BUSINESS_ACCESS_REQUIRED', 'No active business is assigned to this account.');
    await recordAuthEvent(db, row.id, 'login_succeeded', row.id);
    res.json(await establish(req, row.id, row.auth_version));
  });
  auth.get('/me', authenticated, (req, res) => res.json({ user: responseUser(req.user) }));
  auth.post('/logout', async (req, res) => {
    await destroySession(req);
    res.clearCookie(config.cookieName, { httpOnly: true, secure: config.production, sameSite: 'lax', path: '/' });
    res.status(204).end();
  });
  auth.post('/logout-all', authenticated, async (req, res) => {
    await db.transaction(async trx => {
      await trx('users').where({ id: req.user.id }).increment('auth_version', 1);
      await trx('auth_sessions').where({ user_id: req.user.id }).delete();
      await recordAuthEvent(trx, req.user.id, 'all_sessions_revoked', req.user.id);
    });
    await destroySession(req);
    res.clearCookie(config.cookieName, { httpOnly: true, secure: config.production, sameSite: 'lax', path: '/' });
    res.status(204).end();
  });
  auth.post('/change-password', limited, authenticated, async (req, res) => {
    const input = parse(z.object({ currentPassword: z.string().min(1).max(1024), newPassword: passwordSchema }).strict(), req.body);
    const row = await db('users').where({ id: req.user.id }).first();
    if (Buffer.byteLength(input.currentPassword) > 72 || !await verifyPassword(input.currentPassword, row.password_hash)) {
      throw new HttpError(400, 'CURRENT_PASSWORD_INVALID', 'Current password is incorrect.');
    }
    if (input.currentPassword === input.newPassword) throw new HttpError(400, 'PASSWORD_UNCHANGED', 'Choose a different password.');
    const hash = await hashPassword(input.newPassword);
    await db.transaction(async trx => {
      const locked = await trx('users').where({ id: row.id }).forUpdate().first();
      if (locked.auth_version !== req.user.authVersion) throw new HttpError(409, 'SESSION_CHANGED', 'Sign in again before changing the password.');
      await trx('users').where({ id: row.id }).update({ password_hash: hash, must_change_password: false, auth_version: locked.auth_version + 1, updated_at: new Date() });
      await trx('auth_sessions').where({ user_id: row.id }).delete();
      await recordAuthEvent(trx, row.id, 'password_changed', row.id);
    });
    res.json(await establish(req, row.id, req.user.authVersion + 1));
  });
  app.use('/api/v1/auth', auth);

  app.get('/api/v1/customer/workspace', authenticated, requireRole('customer'), async (req, res) => {
    const [recipients, orders] = await Promise.all([
      db('recipients').where({ owner_user_id: req.user.id }).whereNull('archived_at').count('* as total').first(),
      db('orders').where({ buyer_user_id: req.user.id }).count('* as total').first(),
    ]);
    res.json({ user: responseUser(req.user), counts: { recipients: Number(recipients.total), orders: Number(orders.total) } });
  });
  app.get('/api/v1/vendor/workspace', authenticated, requireRole('vendor'), async (req, res) => {
    const businesses = await Promise.all(req.user.businesses.map(async business => {
      const result = await db('order_items').where({ business_id: business.id, active: true }).count('* as total').first();
      return { ...business, assignedItems: Number(result.total) };
    }));
    res.json({ user: responseUser(req.user), businesses });
  });
  const admin = express.Router();
  admin.use(authenticated, requireRole('admin'));
  admin.get('/overview', async (req, res) => {
    const [users, orders, businesses] = await Promise.all([
      db('users').count('* as total').first(), db('orders').count('* as total').first(), db('businesses').where({ active: true }).select('id', 'name'),
    ]);
    res.json({ counts: { users: Number(users.total), orders: Number(orders.total), businesses: businesses.length }, businesses });
  });
  admin.get('/users', async (req, res) => {
    const limit = 50; const pageNumber = Number(req.query.page || 1);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 10000) throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid page.');
    const rows = await db('users').select('id').orderBy('created_at', 'desc').limit(limit).offset((pageNumber - 1) * limit);
    const count = await db('users').count('* as total').first();
    const users = await Promise.all(rows.map(async row => responseUser(await publicUser(db, row.id))));
    res.json({ users, page: pageNumber, limit, total: Number(count.total) });
  });
  admin.get('/businesses', async (req, res) => res.json({ businesses: await db('businesses').where({ active: true }).select('id', 'name') }));
  admin.post('/users', async (req, res) => {
    const input = parse(provision, req.body); const id = randomUUID();
    const hash = await hashPassword(input.password);
    try {
      await db.transaction(async trx => {
        if (input.role === 'vendor' && !await trx('businesses').where({ id: input.businessId, active: true }).first()) throw new HttpError(400, 'BUSINESS_INVALID', 'Choose an active business.');
        await trx('users').insert({ id, full_name: input.name, email: input.email, password_hash: hash, must_change_password: true });
        for (const code of ['customer', input.role]) {
          const role = await trx('roles').where({ code }).first();
          await trx('user_roles').insert({ user_id: id, role_id: role.id, granted_by: req.user.id });
        }
        if (input.role === 'vendor') await trx('business_members').insert({ business_id: input.businessId, user_id: id, member_role: 'owner' });
        await recordAuthEvent(trx, id, 'staff_account_created', req.user.id);
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'ACCOUNT_EXISTS', 'An account already uses this email.');
      throw error;
    }
    res.status(201).json({ user: responseUser(await publicUser(db, id)), message: 'Account created. Share the initial password securely; it must be changed at first sign-in.' });
  });
  admin.patch('/users/:id/status', async (req, res) => {
    const id = parse(z.uuid(), req.params.id);
    const input = parse(z.object({ status: z.enum(['active', 'suspended']) }).strict(), req.body);
    if (id === req.user.id) throw new HttpError(400, 'SELF_STATUS_CHANGE', 'You cannot change your own account status.');
    await db.transaction(async trx => {
      // A stable lock serializes last-admin checks across simultaneous requests.
      const adminRole = await trx('roles').where({ code: 'admin' }).forUpdate().first();
      const user = await trx('users').where({ id }).forUpdate().first();
      if (!user) throw new HttpError(404, 'NOT_FOUND', 'Account not found.');
      if (user.account_status === 'anonymized') throw new HttpError(400, 'ACCOUNT_ARCHIVED', 'An anonymized account cannot be reactivated.');
      if (input.status === 'suspended' && await trx('user_roles').where({ user_id: id, role_id: adminRole.id }).first()) {
        const others = await trx('users as u').join('user_roles as ur', 'u.id', 'ur.user_id')
          .where({ 'ur.role_id': adminRole.id, 'u.account_status': 'active' }).whereNot('u.id', id).count('* as total').first();
        if (!Number(others.total)) throw new HttpError(400, 'LAST_ADMIN', 'Keep at least one active administrator.');
      }
      await trx('users').where({ id }).update({ account_status: input.status, auth_version: user.auth_version + 1, updated_at: new Date() });
      await trx('auth_sessions').where({ user_id: id }).delete();
      await recordAuthEvent(trx, id, `account_${input.status}`, req.user.id);
    });
    res.json({ user: responseUser(await publicUser(db, id)) });
  });
  app.use('/api/v1/admin', admin);
  app.use('/api', (req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } }));
  const staticRoot = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  if (existsSync(staticRoot)) {
    app.use(express.static(staticRoot, { index: false }));
    app.get('/{*path}', (req, res) => res.sendFile(`${staticRoot}/index.html`));
  }
  app.use((error, req, res, _next) => {
    const badJson = error.type === 'entity.parse.failed'; const tooLarge = error.type === 'entity.too.large';
    const status = error.status >= 400 && error.status < 500 ? error.status : badJson ? 400 : tooLarge ? 413 : 500;
    const code = error.code && error instanceof HttpError ? error.code : badJson ? 'INVALID_JSON' : tooLarge ? 'BODY_TOO_LARGE' : 'INTERNAL_ERROR';
    if (status >= 500) console.error(JSON.stringify({ level: 'error', requestId: req.requestId, code: 'REQUEST_FAILED' }));
    res.status(status).json({ error: { code, message: status < 500 && error instanceof HttpError ? error.message : status === 500 ? 'Something went wrong. Try again later.' : 'Invalid request.', requestId: req.requestId } });
  });
  return app;
}
