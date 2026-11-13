import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const BUILDER = join(ROOT, 'tools', 'builder');

function files(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') out.push(...files(p)); }
    else if (/\.(mjs|cjs|json)$/.test(e.name)) out.push(p);
  }
  return out;
}

test('agnostic: builder files name no consumer', () => {
  const comps = join(ROOT, 'components');
  const names = existsSync(comps)
    ? readdirSync(comps, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(comps, e.name, 'builder.json'))).map((e) => e.name)
    : [];
  const sources = files(BUILDER).map((f) => [f, readFileSync(f, 'utf8').toLowerCase()]);
  for (const n of names) {
    for (const [f, text] of sources) assert.ok(!text.includes(n.toLowerCase()), `${f} names consumer "${n}"`);
  }
});
