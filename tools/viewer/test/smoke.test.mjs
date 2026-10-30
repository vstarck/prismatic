// End-to-end smoke test: boots the real Vite dev server with the viewer config, so `npm test`
// proves the whole stack (Node version, Vite, React plugin, TS transform, API plugin) works.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const configFile = fileURLToPath(new URL('../vite.config.ts', import.meta.url));

test('viewer dev server: page, token-guarded API, app transform', { timeout: 60_000 }, async () => {
  const server = await createServer({ configFile, logLevel: 'silent', server: { port: 0, strictPort: false } });
  await server.listen();
  try {
    const base = server.resolvedUrls.local[0].replace(/\/$/, '');
    const html = await (await fetch(`${base}/`)).text();
    const token = /name="viewer-token" content="([0-9a-f]{64})"/.exec(html)?.[1];
    assert.ok(token, 'token injected into index.html');

    assert.equal((await fetch(`${base}/api/files`)).status, 403);
    const files = await fetch(`${base}/api/files`, { headers: { 'X-Viewer-Token': token } });
    assert.equal(files.status, 200);
    const body = await files.json();
    assert.ok(Array.isArray(body.files));
    assert.equal(files.headers.get('access-control-allow-origin'), null);

    // The React/TS entry compiles (exercises @vitejs/plugin-react and the TS transform).
    const main = await fetch(`${base}/src/main.tsx`);
    assert.equal(main.status, 200);
    assert.match(await main.text(), /createRoot|jsx/);
  } finally {
    await server.close();
  }
});
