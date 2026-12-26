import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { readConfig } from '../src/config.mjs';
import { createDb } from '../src/db.mjs';
import { createApp } from '../src/app.mjs';

const url = process.env.TEST_DATABASE_URL;
if (!url || !/^giftloom_test_[a-zA-Z0-9_]+$/.test(new URL(url).pathname.slice(1))) {
  throw new Error('Set TEST_DATABASE_URL to a separate giftloom_test_* MySQL database. Tests never target the application database.');
}
const config = readConfig({ ...process.env, NODE_ENV: 'test', DATABASE_URL: url, SESSION_SECRET: randomBytes(32).toString('hex'), APP_ORIGIN: 'http://localhost:3000', ALLOWED_ORIGINS: 'http://localhost:5173', TRUST_PROXY_HOPS: '0' });
const db = createDb(config); let app;
const prefix = randomUUID().slice(0, 8);
const adminEmail = `admin-${prefix}@example.test`;
const customerEmail = `customer-${prefix}@example.test`;
const vendorEmail = `vendor-${prefix}@example.test`;
const password = randomBytes(20).toString('hex'); const updatedPassword = randomBytes(20).toString('hex');
let adminAgent, buyer, vendor, adminCsrf, buyerCsrf, vendorCsrf, buyerId, vendorId, business;
async function token(agent) { const res = await agent.get('/api/v1/auth/csrf').expect(200); return res.body.csrfToken; }
const post = (agent, path, csrf, body) => agent.post(`/api/v1${path}`).set('X-CSRF-Token', csrf).send(body);

before(async () => {
  await db.migrate.latest();
  const bootstrap = promisify(execFile);
  await bootstrap(process.execPath, ['scripts/bootstrap-admin.mjs'], { cwd: new URL('../', import.meta.url), env: {
    ...process.env, NODE_ENV: 'test', DATABASE_URL: url, SESSION_SECRET: config.secret,
    APP_ORIGIN: config.origin, ALLOWED_ORIGINS: '', BOOTSTRAP_ADMIN_EMAIL: adminEmail,
    BOOTSTRAP_ADMIN_NAME: 'Test Administrator', BOOTSTRAP_ADMIN_PASSWORD: password,
  } });
  app = await createApp(db, config, { authLimit: 500, loginLimit: 100 });
  adminAgent = request.agent(app); buyer = request.agent(app); vendor = request.agent(app);
}, { timeout: 60000 });
after(async () => { try { await db.migrate.rollback(undefined, true); } finally { await db.destroy(); } });

test('MySQL migrations create every ERD table and rerun without changes', async () => {
  const model = JSON.parse(readFileSync(new URL('../db/schema-v1.json', import.meta.url)));
  for (const table of model) assert.equal(await db.schema.hasTable(table.name), true, table.name);
  const [, changed] = await db.migrate.latest(); assert.equal(changed.length, 0);
  const roles = await db('roles').pluck('code'); assert.deepEqual(roles.sort(), ['admin', 'customer', 'vendor']);
  assert.equal((await db('businesses')).length, 3);
});
test('health checks and unauthenticated role boundaries', async () => {
  await request(app).get('/api/health/live').expect(200); await request(app).get('/api/health/ready').expect(200);
  for (const path of ['customer/workspace', 'vendor/workspace', 'admin/overview']) await request(app).get(`/api/v1/${path}`).expect(401);
});
test('registration enforces CSRF and refuses public role assignment', async () => {
  await request(app).post('/api/v1/auth/register').send({ name: 'Test Customer', email: customerEmail, password }).expect(403);
  buyerCsrf = await token(buyer);
  const bad = await post(buyer, '/auth/register', buyerCsrf, { name: 'Test Customer', email: customerEmail, password, role: 'admin' }).expect(400);
  assert.equal(bad.body.error.code, 'VALIDATION_ERROR');
  const res = await post(buyer, '/auth/register', buyerCsrf, { name: 'Test Customer', email: customerEmail.toUpperCase(), password }).expect(201);
  buyerCsrf = res.body.csrfToken; buyerId = res.body.user.id;
  assert.deepEqual(res.body.user.roles, ['customer']); assert.equal(res.body.user.email, customerEmail);
  assert.equal(res.body.user.password_hash, undefined); assert.equal(res.body.user.authVersion, undefined);
  assert.ok(res.headers['set-cookie'].some(c => c.includes('HttpOnly') && c.includes('SameSite=Lax')));
  const saved = await db('users').where({ id: buyerId }).first(); assert.notEqual(saved.password_hash, password);
  await post(buyer, '/auth/register', buyerCsrf, { name: 'Duplicate', email: customerEmail, password }).expect(409);
});
test('customer workspace works while customer cannot enter privileged portals', async () => {
  const data = await buyer.get('/api/v1/customer/workspace').expect(200);
  assert.deepEqual(data.body.counts, { recipients: 0, orders: 0 });
  await buyer.get('/api/v1/vendor/workspace').expect(403); await buyer.get('/api/v1/admin/overview').expect(403);
});
test('login rejects wrong passwords and selected roles; rotates the session', async () => {
  const a = request.agent(app); const before = await a.get('/api/v1/auth/csrf').expect(200); const oldCookie = before.headers['set-cookie'][0];
  await post(a, '/auth/login', before.body.csrfToken, { email: adminEmail, password: 'incorrect-password' }).expect(401);
  await post(a, '/auth/login', before.body.csrfToken, { email: customerEmail, password, portal: 'admin' }).expect(403);
  const res = await post(a, '/auth/login', before.body.csrfToken, { email: adminEmail, password, portal: 'admin' }).expect(200);
  assert.notEqual(res.headers['set-cookie'][0].split(';')[0], oldCookie.split(';')[0]);
  await a.get('/api/v1/admin/overview').expect(200);
  await request(app).post('/api/v1/auth/login').set('Origin', 'https://untrusted.example').send({ email: adminEmail, password }).expect(403);
});
test('admin can provision a vendor only with a real business', async () => {
  adminCsrf = await token(adminAgent);
  const logged = await post(adminAgent, '/auth/login', adminCsrf, { email: adminEmail, password, portal: 'admin' }).expect(200); adminCsrf = logged.body.csrfToken;
  const businesses = await adminAgent.get('/api/v1/admin/businesses').expect(200); business = businesses.body.businesses.find(b => b.name === 'Wallpost.pk');
  await post(adminAgent, '/admin/users', adminCsrf, { name: 'Vendor', email: vendorEmail, password, role: 'vendor', businessId: randomUUID() }).expect(400);
  const created = await post(adminAgent, '/admin/users', adminCsrf, { name: 'Wallpost Owner', email: vendorEmail, password, role: 'vendor', businessId: business.id }).expect(201);
  vendorId = created.body.user.id; assert.equal(created.body.user.mustChangePassword, true);
  assert.deepEqual(created.body.user.businesses.map(b => b.id), [business.id]);
  await buyer.post('/api/v1/admin/users').set('X-CSRF-Token', buyerCsrf).send({}).expect(403);
});
test('database sessions survive a fresh Express instance', async () => {
  const res = await adminAgent.get('/api/v1/auth/me').expect(200);
  const cookie = res.headers['set-cookie'].map(value => value.split(';')[0]).join('; ');
  const secondInstance = await createApp(db, config);
  const restored = await request(secondInstance).get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
  assert.equal(restored.body.user.id, res.body.user.id);
  await request(secondInstance).get('/api/v1/admin/overview').set('Cookie', cookie).expect(200);
});
test('vendor changes initial password before accessing only its assigned business', async () => {
  vendorCsrf = await token(vendor);
  const logged = await post(vendor, '/auth/login', vendorCsrf, { email: vendorEmail, password, portal: 'vendor' }).expect(200); vendorCsrf = logged.body.csrfToken;
  const locked = await vendor.get('/api/v1/vendor/workspace').expect(403); assert.equal(locked.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
  const changed = await post(vendor, '/auth/change-password', vendorCsrf, { currentPassword: password, newPassword: updatedPassword }).expect(200);
  vendorCsrf = changed.body.csrfToken; assert.equal(changed.body.user.mustChangePassword, false);
  const workspace = await vendor.get('/api/v1/vendor/workspace?businessId=another-business').expect(200);
  assert.deepEqual(workspace.body.businesses.map(b => b.id), [business.id]);
  await vendor.get('/api/v1/admin/users').expect(403);
});
test('database ownership foreign keys reject cross-customer recipient references', async () => {
  const recipientId = randomUUID();
  await db('recipients').insert({ id: recipientId, owner_user_id: buyerId, display_name: 'Friend', interests: '[]', preferred_colors: '[]' });
  await assert.rejects(db('gift_designs').insert({ id: randomUUID(), owner_user_id: vendorId, recipient_id: recipientId, title: 'Wrong owner', occasion: 'birthday', budget_amount: '6000.00', currency: 'PKR', state: 'draft' }), e => e.code === 'ER_NO_REFERENCED_ROW_2');
  await assert.rejects(db('contributions').insert({ id: randomUUID(), campaign_id: randomUUID(), business_id: business.id, kind: 'budget', committed_amount: '-1', currency: 'PKR', purpose: 'Invalid', state: 'proposed', committed_by: vendorId }), e => ['ER_CHECK_CONSTRAINT_VIOLATED', 'ER_NO_REFERENCED_ROW_2'].includes(e.code));
});
test('membership removal and role revocation take effect on existing sessions', async () => {
  await db('business_members').where({ user_id: vendorId }).update({ active: false });
  await vendor.get('/api/v1/vendor/workspace').expect(403);
  await db('business_members').where({ user_id: vendorId }).update({ active: true });
  const role = await db('roles').where({ code: 'vendor' }).first();
  await db('user_roles').where({ user_id: vendorId, role_id: role.id }).delete();
  await vendor.get('/api/v1/vendor/workspace').expect(403);
  await db('user_roles').insert({ user_id: vendorId, role_id: role.id });
  await vendor.get('/api/v1/vendor/workspace').expect(200);
});
test('password change invalidates other active sessions', async () => {
  const other = request.agent(app); const csrf = await token(other);
  await post(other, '/auth/login', csrf, { email: vendorEmail, password: updatedPassword, portal: 'vendor' }).expect(200);
  const newPassword = randomBytes(20).toString('hex');
  const changed = await post(vendor, '/auth/change-password', vendorCsrf, { currentPassword: updatedPassword, newPassword }).expect(200);
  vendorCsrf = changed.body.csrfToken;
  await other.get('/api/v1/auth/me').expect(401); await vendor.get('/api/v1/auth/me').expect(200);
});
test('suspension revokes sessions and admin cannot suspend itself', async () => {
  await adminAgent.patch(`/api/v1/admin/users/${buyerId}/status`).set('X-CSRF-Token', adminCsrf).send({ status: 'suspended' }).expect(200);
  await buyer.get('/api/v1/auth/me').expect(401);
  const logged = await adminAgent.get('/api/v1/auth/me').expect(200);
  await adminAgent.patch(`/api/v1/admin/users/${logged.body.user.id}/status`).set('X-CSRF-Token', adminCsrf).send({ status: 'suspended' }).expect(400);
});
test('logout and logout-all revoke server sessions', async () => {
  await post(vendor, '/auth/logout', vendorCsrf).expect(204); await vendor.get('/api/v1/auth/me').expect(401);
  await post(adminAgent, '/auth/logout-all', adminCsrf).expect(204); await adminAgent.get('/api/v1/admin/overview').expect(401);
});
test('durable rate limiting and production cookie flags', async () => {
  const limited = await createApp(db, { ...config, secret: randomBytes(32).toString('hex') }, { authLimit: 1 });
  const a = request.agent(limited); await token(a);
  const result = await a.get('/api/v1/auth/csrf').expect(429); assert.ok(result.headers['retry-after']);
  const secure = await createApp(db, { ...config, production: true, origin: 'https://staging.example', allowedOrigins: ['https://staging.example'], proxyHops: 1, cookieName: '__Host-giftloom.sid', secret: randomBytes(32).toString('hex') });
  const response = await request(secure).get('/api/v1/auth/csrf').set('X-Forwarded-Proto', 'https').expect(200);
  assert.ok(response.headers['set-cookie'].some(c => c.startsWith('__Host-giftloom.sid=') && c.includes('Secure') && c.includes('HttpOnly') && c.includes('SameSite=Lax')));
});
test('malformed requests return safe errors and unknown API routes stay JSON', async () => {
  await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{').expect(400);
  const res = await request(app).get('/api/v1/not-a-route').expect(404);
  assert.equal(res.body.error.code, 'NOT_FOUND'); assert.equal(res.body.stack, undefined);
});
