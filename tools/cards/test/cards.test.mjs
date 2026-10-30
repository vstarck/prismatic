import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from '../cards.mjs';
import { parseModel } from '../../core/model.mjs';
import { check } from '../../core/check.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SAMPLE = join(here, '..', '..', 'iview', 'test', 'fixtures', 'sample.yaml');
const DUMP = join(here, '..', '..', 'pdocs', 'test', 'fixtures', 'mini-llms-full.txt');

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'cards-'));
  mkdirSync(join(root, 'examples', 'acme'), { recursive: true });
  mkdirSync(join(root, 'integrations', 'draft'), { recursive: true });
  mkdirSync(join(root, 'docs'), { recursive: true });
  cpSync(SAMPLE, join(root, 'examples', 'acme', 'export.yaml'));
  cpSync(SAMPLE, join(root, 'integrations', 'draft', 'integration.yaml')); // hand-authored: excluded
  cpSync(DUMP, join(root, 'docs', 'dump.txt'));
  writeFileSync(
    join(root, 'cards.json'),
    JSON.stringify({
      sources: ['examples', 'integrations'],
      exclude: [{ path: 'integrations/draft/integration.yaml', reason: 'hand-authored' }],
      extra: [],
      outDir: 'docs/components',
      dump: 'docs/dump.txt',
    }),
  );
  return root;
}
const run = (root) => generate({ repo: root, config: join(root, 'cards.json') });
const write = (outputs) => {
  for (const [p, t] of outputs) {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, t);
  }
};

test('excluded (hand-authored) files are not evidence', () => {
  const root = repo();
  const { files } = run(root);
  assert.deepEqual(files, ['examples/acme/export.yaml']);
});

test('loop card: observed key ✅ matched to docs label, docs-only action keys listed as UNVERIFIED', () => {
  const root = repo();
  const { outputs } = run(root);
  const loop = outputs.get(join(root, 'docs/components/loop.md'));
  assert.match(loop, /# Loop \(`loop`\)/);
  assert.match(loop, /\| ✅ \| `items` \| Items \| reference \| `ref:getOrderLines\.results\.data\.lines` \|/);
  assert.match(loop, /`loopNTimes` "Repeat X Times": inputs Number of Iterations/);
  assert.match(loop, /nested steps collapsed/);
  assert.match(loop, /… 1 nested step omitted/);
});

test('components without docs pages still get cards; results read by others are listed', () => {
  const root = repo();
  const { outputs } = run(root);
  const acme = outputs.get(join(root, 'docs/components/acme.md'));
  assert.match(acme, /_not found in the docs dump_/);
  assert.match(acme, /\| ✅ \| `id` \| — \| reference \|/);
  assert.match(acme, /Results read by other steps as:\*\* `<step>\.results`, `<step>\.results\.data`/);
});

test('hand-written notes survive regeneration; --check semantics (no diff after write)', () => {
  const root = repo();
  write(run(root).outputs);
  const p = join(root, 'docs/components/loop.md');
  writeFileSync(p, readFileSync(p, 'utf8').replace('_Hand-written. Add behavior', 'MY NOTE. Add behavior'));
  const again = run(root).outputs;
  assert.match(again.get(p), /MY NOTE\. Add behavior/);
  write(again);
  const third = run(root).outputs;
  for (const [file, text] of third) assert.equal(readFileSync(file, 'utf8'), text, `${file} not stable`);
});

test('_observed.json drives the evidence rules in check', () => {
  const root = repo();
  const { outputs } = run(root);
  const observed = JSON.parse(outputs.get(join(root, 'docs/components/_observed.json')));
  assert.deepEqual(observed.actions['loop/loopOverItems'].inputs.items, ['examples/acme/export.yaml']);

  // A hand-authored file using an observed action with a guessed key + an unobserved action.
  const src = readFileSync(SAMPLE, 'utf8')
    .replace('          items:\n', '          iterations:\n')
    .replace('key: getRecord', 'key: getRecordz');
  const res = check(parseModel(src, 'x.yaml'), { observed, file: 'integrations/draft/integration.yaml' });
  const codes = res.issues.map((i) => `${i.code}:${i.target?.step ?? ''}`);
  assert.ok(codes.includes('unverified-input-key:loopOverLines'), codes.join(','));
  assert.ok(codes.includes('unverified-action:getAcmeOrder'), codes.join(','));

  // The reference export itself is never flagged.
  const self = check(parseModel(readFileSync(SAMPLE, 'utf8'), 'e.yaml'), { observed, file: 'examples/acme/export.yaml' });
  assert.equal(self.issues.filter((i) => i.code.startsWith('unverified')).length, 0);
});

test('component keys from exports cannot choose where cards are written (path traversal)', () => {
  const root = repo();
  const evil = readFileSync(SAMPLE, 'utf8').replace('key: acme\n', 'key: ../../../AGENTS\n');
  writeFileSync(join(root, 'examples', 'acme', 'export.yaml'), evil);
  const { outputs } = run(root);
  for (const p of outputs.keys()) assert.ok(p.startsWith(join(root, 'docs', 'components')), p);
  assert.ok(![...outputs.keys()].some((p) => /AGENTS/.test(p)));
});

test('example values and snippets in cards never carry credentials or emails', () => {
  const root = repo();
  const email = ['jane.doe', '@', 'acme-corp.io'].join('');
  const token = ['Bear', 'er ', 'k7Q2v9XwLm3Np8Rt5Yz1'].join('');
  // Literal values on the acme step (the smallest acme step, so it is also the YAML snippet).
  const src = readFileSync(SAMPLE, 'utf8').replace(
    '          id:\n',
    `          owner:\n            type: value\n            value: ${email}\n          auth:\n            type: value\n            value: ${token}\n          id:\n`,
  );
  writeFileSync(join(root, 'examples', 'acme', 'export.yaml'), src);
  const acme = run(root).outputs.get(join(root, 'docs/components/acme.md'));
  assert.ok(!acme.includes(email) && !acme.includes('k7Q2v9XwLm3Np8Rt5Yz1'), acme);
  assert.match(acme, /<redacted>|<email>|<masked/);
});
