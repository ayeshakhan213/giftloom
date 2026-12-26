import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readConfig } from '../src/config.mjs';
import { passwordSchema, hashPassword, verifyPassword } from '../src/passwords.mjs';
import { verifyCsrf, requireRole, responseUser } from '../src/security.mjs';

const base = { SESSION_SECRET: randomBytes(32).toString('hex'), DATABASE_URL: 'mysql://test:password@127.0.0.1/giftloom_test_unit' };
test('configuration rejects placeholder secrets and insecure production origins', () => {
  assert.throws(() => readConfig({ ...base, SESSION_SECRET: 'REPLACE_WITH_AT_LEAST_32_RANDOM_BYTES' }));
  assert.throws(() => readConfig({ ...base, NODE_ENV: 'production', APP_ORIGIN: 'http://example.com' }));
  assert.throws(() => readConfig({ ...base, TRUST_PROXY_HOPS: 'true' }));
  assert.throws(() => readConfig({ ...base, DATABASE_URL: 'postgres://test:pass@localhost/test' }));
  const config = readConfig({ ...base, NODE_ENV: 'production', APP_ORIGIN: 'https://giftloom.example', DB_SSL: 'true' });
  assert.equal(config.cookieName, '__Host-giftloom.sid'); assert.equal(config.database.ssl.rejectUnauthorized, true);
  assert.equal(config.database.ssl.verifyIdentity, true);
});
test('Railway private auth transport is limited to its internal runtime and hostname', () => {
  const privateEnv = { ...base, DB_PRIVATE_RAILWAY_NETWORK: 'true',
    RAILWAY_PROJECT_ID: 'test-project', RAILWAY_ENVIRONMENT_ID: 'test-environment',
    DATABASE_URL: 'mysql://test:password@mysql.railway.internal/giftloom_test_unit' };
  assert.equal(readConfig(privateEnv).database.allowPublicKeyRetrieval, true);
  assert.equal(readConfig(base).database.allowPublicKeyRetrieval, undefined);
  assert.throws(() => readConfig({ ...privateEnv, RAILWAY_PROJECT_ID: '' }));
  assert.throws(() => readConfig({ ...privateEnv, DATABASE_URL: base.DATABASE_URL }));
  assert.throws(() => readConfig({ ...privateEnv, DATABASE_URL: 'mysql://test:password@mysql.railway.internal.attacker.example/test' }));
  assert.throws(() => readConfig({ ...privateEnv, DB_SSL: 'true' }));
});
test('CSRF rejects missing, Unicode and mismatched tokens without throwing', () => {
  for (const value of ['', 'é'.repeat(64), '0'.repeat(64)]) {
    let error; verifyCsrf({ method: 'POST', get: () => value, session: { csrfToken: '1'.repeat(64) } }, {}, e => { error = e; });
    assert.equal(error.status, 403);
  }
  let passed = false;
  verifyCsrf({ method: 'POST', get: () => '1'.repeat(64), session: { csrfToken: '1'.repeat(64) } }, {}, e => { assert.equal(e, undefined); passed = true; });
  assert.equal(passed, true);
});
test('roles and business memberships are both required', () => {
  assert.throws(() => requireRole('admin')({ user: { roles: ['customer'] } }, {}, () => {}), e => e.code === 'FORBIDDEN');
  assert.throws(() => requireRole('vendor')({ user: { roles: ['vendor'], businesses: [], mustChangePassword: false } }, {}, () => {}), e => e.code === 'BUSINESS_ACCESS_REQUIRED');
  assert.throws(() => requireRole('admin')({ user: { roles: ['admin'], mustChangePassword: true } }, {}, () => {}), e => e.code === 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(responseUser({ id: 'test', roles: ['customer'], authVersion: 3 }).authVersion, undefined);
});
test('password validation prevents silent bcrypt truncation and hashes verify', async () => {
  assert.equal(passwordSchema.safeParse('short').success, false);
  assert.equal(passwordSchema.safeParse('😀'.repeat(6)).success, false);
  assert.equal(passwordSchema.safeParse('é'.repeat(37)).success, false);
  const pass = randomBytes(18).toString('hex'); const hash = await hashPassword(pass);
  assert.notEqual(pass, hash); assert.equal(await verifyPassword(pass, hash), true); assert.equal(await verifyPassword('wrong-password', hash), false);
});
