import test from 'node:test';
import assert from 'node:assert';

process.env.NODE_ENV = 'test';
const { default: app } = await import('../src/server.js');

test('Admin Portal GET routes render cleanly in read-only demo mode', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    const routes = ['/', '/tournaments', '/servers', '/security', '/personnel', '/logs', '/login', '/api/health', '/css/portal.css'];
    for (const route of routes) {
      const res = await fetch(`${base}${route}`);
      assert.strictEqual(res.status, 200, `Expected 200 for ${route}`);
    }
    const homeHtml = await (await fetch(`${base}/`)).text();
    assert.ok(homeHtml.includes('Guest Viewer'), 'Anonymous visitor should see Guest Viewer, not SYS_ADMIN');
    assert.ok(!homeHtml.includes('Clearance L4'), 'Anonymous visitor should not see Clearance L4 badge');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Admin Portal gates mutating and probe endpoints behind operator auth', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const probeRes = await fetch(`${base}/api/security/probe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vector: 'SQL_INJECTION' }),
    });
    assert.strictEqual(probeRes.status, 401, 'Unauthenticated probe must return 401');

    const toggleRes = await fetch(`${base}/api/tournaments/trn-val-2026-inv/toggle`, { method: 'POST' });
    assert.strictEqual(toggleRes.status, 401, 'Unauthenticated toggle must return 401');

    const restartRes = await fetch(`${base}/api/servers/restart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverId: 'NODE-FRA-01' }),
    });
    assert.strictEqual(restartRes.status, 401, 'Unauthenticated server restart must return 401');

    const formRes = await fetch(`${base}/tournaments`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'title=Test&game=VALORANT',
    });
    assert.strictEqual(formRes.status, 302, 'Unauthenticated form POST must redirect to /login');
    assert.strictEqual(formRes.headers.get('location'), '/login');

    // Valid operator login sets HttpOnly cookie
    const loginRes = await fetch(`${base}/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'username=admin&password=nowhere-ops-2026',
    });
    assert.strictEqual(loginRes.status, 302);
    const cookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(cookie.includes('nw_admin_session='), 'Login must set signed nw_admin_session cookie');
    assert.ok(cookie.toLowerCase().includes('httponly'), 'Session cookie must be HttpOnly');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
