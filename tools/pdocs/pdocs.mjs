#!/usr/bin/env node
// pdocs: page-level access to Prismatic's llms-full.txt, so agents never read the 15 MB dump whole.
// See tools/pdocs/README.md.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { stripControl } from '../core/render.mjs';
import { buildIndex, findPage, pageText, parseConnector, UsageError, DUMP_URL } from './lib/index.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_FILE = join(REPO, 'docs', 'prismatic', 'llms-full.txt');

const HELP = `pdocs: page-level access to Prismatic's llms-full.txt

Usage: node tools/pdocs/pdocs.mjs <command> [args] [options]

Commands
  toc [--section RE]          Sections with page counts; with --section, the pages in matching sections
  show <page> [--max N]       One page, cleaned (anchors/images stripped). <page> = #id, exact title,
                              or a unique title substring. Long pages are cut at --max chars (default 24000)
  search <regex> [--section RE] [--limit N]
                              Case-insensitive search; prints page #id, title and line for each hit
  connector <name>            A connector's actions: key + input labels (e.g. "loop", "persist data")
  fetch                       Download the latest dump from ${DUMP_URL}

Options
  --file PATH   dump location (default docs/prismatic/llms-full.txt; env PDOCS_FILE)
  --json        machine-readable output
  -h, --help

Notes
  The dump gives action KEYS but only input LABELS ("Number of Iterations"), not YAML input keys.
  YAML keys must come from real exports (see docs/prismatic/yaml-format.md).
Exit codes: 0 ok, 1 no results, 2 usage error or missing dump`;

function parseArgs(argv) {
  const o = { _: [] };
  const valued = new Set(['section', 'max', 'limit', 'file']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a.startsWith('--')) {
      const [k, inline] = a.slice(2).split(/=(.*)/s);
      if (valued.has(k)) {
        const v = inline ?? argv[++i];
        if (v === undefined) throw new UsageError(`--${k} needs a value`);
        o[k] = v;
      } else o[k] = true;
    } else o._.push(a);
  }
  return o;
}

const tok = (chars) => `${(chars / 4000).toFixed(1)}k tok`;
const re = (s, what) => {
  try {
    return new RegExp(s, 'i');
  } catch (e) {
    throw new UsageError(`Invalid ${what} regex: ${e.message}`);
  }
};

function loadIndex(file) {
  if (!existsSync(file)) {
    throw new UsageError(`Dump not found at ${relative(process.cwd(), file) || file}. Run: node tools/pdocs/pdocs.mjs fetch`);
  }
  return buildIndex(readFileSync(file, 'utf8'));
}

const MAX_DUMP_BYTES = 64 * 1024 * 1024; // the dump is ~15 MB; refuse anything absurd

async function fetchDump(file) {
  // Agents read this file, so its origin matters: follow redirects only over HTTPS within prismatic.io.
  let url = DUMP_URL;
  let res;
  for (let hops = 0; ; hops++) {
    res = await fetch(url, { redirect: 'manual' });
    if (res.status < 300 || res.status >= 400) break;
    const next = new URL(res.headers.get('location') ?? '', url);
    const trusted = next.protocol === 'https:' && (next.hostname === 'prismatic.io' || next.hostname.endsWith('.prismatic.io'));
    if (!trusted || hops >= 3) throw new Error(`GET ${url} redirected to ${next.href}; refusing (only https://*.prismatic.io, max 3 hops)`);
    url = next.href;
  }
  if (!res.ok) throw new Error(`GET ${url} → HTTP ${res.status}`);
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > MAX_DUMP_BYTES) throw new Error(`Dump is ${declared} bytes (limit ${MAX_DUMP_BYTES}); refusing`);
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_DUMP_BYTES) throw new Error(`Dump exceeds ${MAX_DUMP_BYTES} bytes; refusing`);
    chunks.push(chunk);
  }
  const buf = Buffer.concat(chunks);
  const text = buf.toString('utf8');
  const previous = existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : null;
  const sha = createHash('sha256').update(buf).digest('hex');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  const idx = buildIndex(text);
  const change = previous === null ? 'new' : previous === sha ? 'unchanged' : `changed, was sha256 ${previous.slice(0, 16)}…`;
  return `Saved ${(text.length / 1e6).toFixed(1)} MB to ${relative(process.cwd(), file)} (${idx.pages.length} pages, updated: ${idx.updated ?? '?'})\nsha256 ${sha} (${change})`;
}

export async function run(argv) {
  const o = parseArgs(argv);
  const [cmd, arg] = o._;
  if (o.help || !cmd) return { text: HELP, code: 0 };
  const file = o.file ?? process.env.PDOCS_FILE ?? DEFAULT_FILE;
  if (cmd === 'fetch') return { text: await fetchDump(file), code: 0 };

  const idx = loadIndex(file);
  const sectionRe = o.section ? re(o.section, '--section') : null;

  if (cmd === 'toc') {
    if (!sectionRe) {
      const secs = new Map();
      for (const p of idx.pages) {
        const s = secs.get(p.section) ?? { section: p.section, pages: 0, chars: 0 };
        s.pages++;
        s.chars += p.chars;
        secs.set(p.section, s);
      }
      const rows = [...secs.values()].filter((s) => s.pages > 1 || s.chars > 8000);
      if (o.json) return { text: JSON.stringify({ updated: idx.updated, sections: rows }, null, 2), code: 0 };
      return {
        text: [`llms-full.txt (updated ${idx.updated ?? '?'}): ${idx.pages.length} pages. Narrow with --section <regex>.`, ...rows.map((s) => `${String(s.pages).padStart(4)} pages  ${tok(s.chars).padStart(10)}  ${s.section}`)].join('\n'),
        code: 0,
      };
    }
    const pages = idx.pages.filter((p) => sectionRe.test(p.section ?? '') && p.level > 3);
    if (o.json) return { text: JSON.stringify(pages.map(({ id, title, section, chars, url }) => ({ id, title, section, tokens: Math.round(chars / 4), url })), null, 2), code: pages.length ? 0 : 1 };
    return { text: pages.map((p) => `#${String(p.id).padEnd(4)} ${p.title}  (${tok(p.chars)})${p.url ? `  ${p.url}` : ''}`).join('\n') || 'No pages.', code: pages.length ? 0 : 1 };
  }

  if (cmd === 'show') {
    if (!arg) throw new UsageError('show needs a page: #id, title, or unique title substring');
    const p = findPage(idx, o._.slice(1).join(' '), sectionRe);
    const max = o.max ? Number(o.max) : 24000;
    const body = pageText(idx, p);
    const cut = body.length > max;
    if (o.json) return { text: JSON.stringify({ id: p.id, title: p.title, section: p.section, url: p.url, lines: [p.start, p.end], truncated: cut, text: cut ? body.slice(0, max) : body }, null, 2), code: 0 };
    const head = `<!-- #${p.id} ${p.section} › ${p.title} | ${p.url ?? 'URL unknown'} | llms-full L${p.start}-${p.end} | ${tok(body.length)} -->`;
    return { text: `${head}\n${cut ? `${body.slice(0, max)}\n\n… truncated at ${max} chars of ${body.length} (use --max)` : body}`, code: 0 };
  }

  if (cmd === 'search') {
    if (!arg) throw new UsageError('search needs a regex');
    const r = re(o._.slice(1).join(' '), 'search');
    const limit = o.limit ? Number(o.limit) : 30;
    const pageAt = (line) => {
      let lo = 0;
      let hi = idx.pages.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (idx.pages[mid].start <= line) lo = mid;
        else hi = mid - 1;
      }
      return idx.pages[lo];
    };
    const hits = [];
    for (let i = 0; i < idx.lines.length && hits.length < limit + 1; i++) {
      if (!r.test(idx.lines[i])) continue;
      const p = pageAt(i + 1);
      if (sectionRe && !sectionRe.test(p.section ?? '')) continue;
      const line = idx.lines[i].replace(/\[​?\]\(#[^)]*\)/g, '').trim();
      const m = r.exec(line);
      const from = Math.max(0, (m?.index ?? 0) - 60);
      hits.push({ page: p.id, title: p.title, section: p.section, line: i + 1, text: `${from ? '…' : ''}${line.slice(from, from + 180)}` });
    }
    const more = hits.length > limit;
    const shown = hits.slice(0, limit);
    if (o.json) return { text: JSON.stringify({ hits: shown, more }, null, 2), code: shown.length ? 0 : 1 };
    if (!shown.length) return { text: 'No matches.', code: 1 };
    return { text: shown.map((h) => `#${h.page} ${h.title} L${h.line}: ${h.text}`).join('\n') + (more ? `\n… more (use --limit or --section)` : ''), code: 0 };
  }

  if (cmd === 'connector') {
    if (!arg) throw new UsageError('connector needs a name, e.g. `connector loop`');
    const name = o._.slice(1).join(' ');
    const pool = idx.pages.filter((p) => / Connector$/.test(p.title) && /Connectors$/.test(p.section ?? ''));
    const lc = name.toLowerCase();
    const hits = pool.filter((p) => p.title.toLowerCase() === `${lc} connector`);
    const cand = hits.length ? hits : pool.filter((p) => p.title.toLowerCase().includes(lc));
    if (cand.length !== 1) {
      if (!cand.length) throw new UsageError(`No connector matches "${name}".`);
      throw new UsageError(`"${name}" matches ${cand.length} connectors: ${cand.slice(0, 20).map((p) => p.title.replace(/ Connector$/, '')).join(', ')}`);
    }
    const c = parseConnector(idx, cand[0]);
    if (o.json) return { text: JSON.stringify(c, null, 2), code: 0 };
    const out = [`${c.name}  key: ${c.key ?? '?'}  ${c.url ?? ''}  (page #${cand[0].id})`];
    let group = null;
    for (const a of c.actions) {
      if (a.group !== group) out.push(`${(group = a.group)}:`);
      out.push(`  ${a.key ?? '?'}  "${a.name}"${a.description ? `: ${a.description.slice(0, 140)}` : ''}`);
      if (a.inputs.length) out.push(`      inputs (labels): ${a.inputs.map((i) => i.label).join(', ')}`);
    }
    out.push('Input LABELS are not YAML keys; take keys from a real export.');
    return { text: out.join('\n'), code: 0 };
  }

  throw new UsageError(`Unknown command "${cmd}". Run with --help.`);
}

const isMain = process.argv[1]?.endsWith('pdocs.mjs');
if (isMain) {
  run(process.argv.slice(2)).then(
    ({ text, code }) => {
      // Docs text is third-party content: strip terminal control sequences before printing.
      process.stdout.write(`${stripControl(text)}\n`);
      process.exitCode = code;
    },
    (e) => {
      process.stderr.write(`pdocs: ${e instanceof UsageError ? e.message : (e.stack ?? e)}\n`);
      process.exitCode = 2;
    },
  );
}
