import test from 'node:test';
import assert from 'node:assert';

process.env.NODE_ENV = 'test';
const { default: app } = await import('../src/server.js');

test('Admin Portal routes render cleanly', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    const routes = ['/', '/tournaments', '/servers', '/security', '/personnel', '/logs', '/api/health', '/css/portal.css'];
    for (const route of routes) {
      const res = await fetch(`${base}${route}`);
      assert.strictEqual(res.status, 200, `Expected 200 for ${route}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
