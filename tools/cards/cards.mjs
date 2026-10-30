#!/usr/bin/env node
// cards: generates component cards (docs/prismatic/components/*.md) from our exports + the docs dump.
// See tools/cards/README.md.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { isSafeKey } from '../core/check.mjs';
import { fileURLToPath } from 'node:url';
import { buildIndex, parseConnector } from '../pdocs/lib/index.mjs';
import { collectUsage, findExports, observedInputs } from './lib/collect.mjs';
import { mergeCard, renderGenerated, renderIndex, cardTitle } from './lib/render.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const HELP = `cards: generate component cards from exports + the Prismatic docs dump

Usage: node tools/cards/cards.mjs [--check] [--repo PATH] [--config PATH]

  (default)   write docs/prismatic/components/<key>.md, README.md and _observed.json
  --check     write nothing; exit 1 if any card is stale (run after editing exports)

Config: tools/cards/config.json: sources, exclude (hand-authored files that are not evidence),
extra (components to document even though no export uses them yet), outDir, dump.
Hand-written "Notes" (everything after the GENERATED:END marker) are always preserved.`;

export function generate({ repo = REPO, config } = {}) {
  const cfgPath = config ?? join(repo, 'tools', 'cards', 'config.json');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const dumpPath = join(repo, cfg.dump);
  if (!existsSync(dumpPath)) throw new Error(`Docs dump not found at ${cfg.dump}. Run: npm run docs:fetch`);

  const files = findExports(repo, cfg.sources, cfg.exclude);
  const comps = collectUsage(repo, files);
  for (const key of cfg.extra ?? []) {
    if (!comps.has(key)) comps.set(key, { key, isPublic: true, versions: new Map(), files: new Set(), actions: new Map(), connections: new Set(), dataSources: new Set() });
  }

  const dumpText = readFileSync(dumpPath, 'utf8');
  const idx = buildIndex(dumpText);
  const docsByKey = new Map();
  for (const p of idx.pages) {
    if (!/ Connector$/.test(p.title) || !/Connectors$/.test(p.section ?? '')) continue;
    const c = parseConnector(idx, p);
    if (!c.key || docsByKey.has(c.key)) continue;
    // Connector pages are linked as /docs/components/<key>.md; use that when the page URL wasn't recovered.
    if (!c.url && dumpText.includes(`https://prismatic.io/docs/components/${c.key}.md`)) c.url = `https://prismatic.io/docs/components/${c.key}`;
    docsByKey.set(c.key, { docs: c, page: p });
  }

  const outDir = join(repo, cfg.outDir);
  const seeds = cfg.seedNotes ? JSON.parse(readFileSync(join(repo, cfg.seedNotes), 'utf8')) : {};
  const outputs = new Map();
  const rows = [];
  for (const c of [...comps.values()].sort((a, b) => a.key.localeCompare(b.key))) {
    const d = docsByKey.get(c.key);
    // Keys come from exports and config: never let one choose where we write.
    if (!isSafeKey(c.key)) throw new Error(`Refusing component key ${JSON.stringify(c.key)}: not a plain identifier`);
    const rel = `${c.key}.md`;
    const path = join(outDir, rel);
    if (!resolve(path).startsWith(resolve(outDir) + sep)) throw new Error(`Refusing to write outside ${cfg.outDir}: ${rel}`);
    const existing = existsSync(path) ? readFileSync(path, 'utf8') : null;
    outputs.set(path, mergeCard(existing, renderGenerated(c, d?.docs ?? null, d?.page), seeds[c.key]));
    rows.push({
      title: cardTitle(c, d?.docs),
      file: rel,
      versions: [...c.versions.keys()].sort((a, b) => a - b).map((v) => `v${v}`).join(', '),
      actions: [...c.actions.keys()].sort().map((k) => `\`${k}\``).join(', '),
      status: c.files.size ? (c.isPublic === false ? 'used (private)' : 'used') : 'planned (docs only)',
    });
  }
  outputs.set(join(outDir, 'README.md'), renderIndex(rows, cfg.exclude ?? []));
  outputs.set(join(outDir, '_observed.json'), `${JSON.stringify({ sources: files, excluded: (cfg.exclude ?? []).map((e) => e.path), actions: observedInputs(comps) }, null, 2)}\n`);
  return { outputs, files, components: comps.size };
}

function main(argv) {
  if (argv.includes('-h') || argv.includes('--help')) return console.log(HELP);
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i === -1 ? undefined : argv[i + 1];
  };
  const { outputs, files, components } = generate({ repo: opt('--repo') ?? REPO, config: opt('--config') });
  if (argv.includes('--check')) {
    const stale = [...outputs].filter(([p, text]) => !existsSync(p) || readFileSync(p, 'utf8') !== text).map(([p]) => p);
    if (stale.length) {
      console.log(`Stale cards (${stale.length}); run \`npm run cards\`:\n${stale.map((p) => `  ${p}`).join('\n')}`);
      process.exitCode = 1;
    } else console.log(`Cards up to date (${components} components from ${files.length} exports).`);
    return;
  }
  let written = 0;
  for (const [p, text] of outputs) {
    mkdirSync(dirname(p), { recursive: true });
    if (!existsSync(p) || readFileSync(p, 'utf8') !== text) {
      writeFileSync(p, text);
      written++;
    }
  }
  console.log(`${components} component cards from ${files.length} export(s): ${files.join(', ')}. ${written} file(s) written.`);
}

if (process.argv[1]?.endsWith('cards.mjs')) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`cards: ${e.message}\n`);
    process.exitCode = 2;
  }
}
