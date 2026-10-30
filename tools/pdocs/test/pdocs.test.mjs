import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIndex, findPage, pageText, parseConnector } from '../lib/index.mjs';
import { run } from '../pdocs.mjs';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mini-llms-full.txt');
const idx = () => buildIndex(readFileSync(FIX, 'utf8'));
const pd = (...a) => run([...a, '--file', FIX]);

test('pages start at headings without "Direct link"; code fences are ignored', () => {
  const titles = idx().pages.map((p) => p.title);
  assert.deepEqual(titles, ['Start Here', 'Build Productized Integrations', 'Looping', 'Branching', 'Logic Connectors', 'Loop Connector']);
});

test('sections, urls and update date are recovered', () => {
  const i = idx();
  assert.equal(i.updated, 'October 2026');
  const looping = findPage(i, 'looping');
  assert.equal(looping.section, 'Build Productized Integrations');
  assert.equal(looping.url, 'https://prismatic.io/docs/integrations/low-code-integration-designer/looping');
});

test('pageText strips anchors, images and keeps in-page headings', () => {
  const i = idx();
  const t = pageText(i, findPage(i, 'Looping'));
  assert.match(t, /#### Example\n/);
  assert.doesNotMatch(t, /Direct link|!\[diagram\]/);
  assert.match(t, /#### Not a heading \(inside code\)/);
});

test('connector parsing yields action keys and input labels', () => {
  const i = idx();
  const c = parseConnector(i, findPage(i, 'Loop Connector'));
  assert.equal(c.key, 'loop');
  assert.deepEqual(c.actions.map((a) => [a.key, a.inputs.map((x) => x.label)]), [
    ['loopOverItems', ['Items']],
    ['loopNTimes', ['Number of Iterations']],
  ]);
});

test('CLI: toc, show, search, connector, errors', async () => {
  assert.match((await pd('toc')).text, /updated October 2026/);
  assert.match((await pd('toc', '--section', 'logic')).text, /#\d+\s+Loop Connector/);
  assert.match((await pd('show', 'branching')).text, /^<!-- #\d+ Build Productized Integrations › Branching/);
  const s = await pd('search', 'currentItem');
  assert.match(s.text, /Looping L\d+:/);
  assert.equal((await pd('search', 'zzzz-nothing')).code, 1);
  assert.match((await pd('connector', 'loop')).text, /loopNTimes\s+"Repeat X Times"[\s\S]*Number of Iterations/);
  await assert.rejects(pd('show', 'o'), /matches \d+ pages/);
  await assert.rejects(run(['toc', '--file', '/nope/llms-full.txt']), /Dump not found/);
});
