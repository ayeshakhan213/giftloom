import assert from 'node:assert/strict';
const raw = process.env.STAGING_URL;
if (!raw) throw new Error('Set STAGING_URL to the deployed application origin.');
const base = new URL(raw);
if (base.username || base.password || !['', '/'].includes(base.pathname) || base.search || base.hash) throw new Error('Use an application origin without paths or credentials.');
if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('Remote staging must use HTTPS.');
const roles = ['customer', 'vendor', 'admin'];
for (const role of roles) {
  const prefix = `SMOKE_${role.toUpperCase()}`;
  if (!process.env[`${prefix}_EMAIL`] || !process.env[`${prefix}_PASSWORD`]) throw new Error(`Set ${prefix}_EMAIL and ${prefix}_PASSWORD privately. Use test accounts whose initial passwords have already been changed.`);
}
async function get(path) {
  return fetch(new URL(path, base), { redirect: 'error', signal: AbortSignal.timeout(15000) });
}
try {
  assert.equal((await get('/api/health/ready')).status, 200);
  const frontend = await get('/auth'); assert.equal(frontend.status, 200); assert.match(frontend.headers.get('content-type'), /text\/html/);
  for (const role of roles) {
    let cookie = ''; let csrf;
    const send = async (path, method = 'GET', body) => {
      const headers = { Origin: base.origin };
      if (cookie) headers.Cookie = cookie;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (method !== 'GET') headers['X-CSRF-Token'] = csrf;
      const res = await fetch(new URL(`/api/v1${path}`, base), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(20000) });
      for (const value of res.headers.getSetCookie()) if (value.includes('giftloom.sid=')) cookie = value.split(';')[0];
      const data = res.status === 204 ? null : await res.json();
      if (data?.csrfToken) csrf = data.csrfToken;
      return { status: res.status, data };
    };
    assert.equal((await send('/auth/csrf')).status, 200);
    const prefix = `SMOKE_${role.toUpperCase()}`;
    const signed = await send('/auth/login', 'POST', { email: process.env[`${prefix}_EMAIL`], password: process.env[`${prefix}_PASSWORD`], portal: role });
    assert.equal(signed.status, 200, `${role} login`); assert.ok(signed.data.user.roles.includes(role));
    assert.equal(signed.data.user.mustChangePassword, false, `${role} must complete its initial password change`);
    assert.equal((await send('/auth/me')).status, 200);
    assert.equal((await send(role === 'admin' ? '/admin/overview' : `/${role}/workspace`)).status, 200);
    if (role !== 'admin') assert.equal((await send('/admin/overview')).status, 403);
    if (role === 'customer') assert.equal((await send('/vendor/workspace')).status, 403);
    assert.equal((await send('/auth/logout', 'POST')).status, 204);
    assert.equal((await send('/auth/me')).status, 401);
    console.log(`${role}: sign-in, session, role boundary and logout passed.`);
  }
  console.log('Staging authentication verification passed for all three roles.');
} catch (error) {
  console.error(`Staging smoke test failed: ${error.message}. No credentials are printed.`); process.exitCode = 1;
}
