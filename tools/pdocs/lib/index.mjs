// Indexes Prismatic's llms-full.txt (one ~15 MB Markdown dump of all docs) into pages,
// so agents can read one page instead of the whole file.
//
// Structure (observed in the October 2026 dump):
//   - "### Section" groups (e.g. "Build Productized Integrations", "Logic Connectors")
//   - pages start at a heading WITHOUT a "Direct link" anchor:   "#### Looping"
//   - in-page headings carry one:  "#### Description[​](#description "Direct link to Description")"
//   - pages are separated by "---"; page bodies do not contain their own URL.

export const DUMP_URL = 'https://prismatic.io/docs/llms-full.txt';

const HEADING = /^(#{2,6}) (.+)$/;
const DOC_LINK = /\[([^\]\n]{2,120})\]\((https:\/\/prismatic\.io\/docs\/[^)#\s]+?\.md)(?:#[^)]*)?\)/g;
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** @param {string} src full text of llms-full.txt */
export function buildIndex(src) {
  const lines = src.split('\n');
  const pages = [];
  let inCode = false;
  let section = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith('```')) inCode = !inCode;
    if (inCode) continue;
    const m = HEADING.exec(l);
    if (!m || l.includes('Direct link')) continue;
    const level = m[1].length;
    const title = m[2].trim();
    if (level <= 3) section = title;
    pages.push({ id: pages.length, level, title, section, start: i + 1, end: 0, chars: 0, url: null });
  }
  pages.forEach((p, i) => {
    p.end = (pages[i + 1]?.start ?? lines.length + 1) - 1;
    let c = 0;
    for (let k = p.start - 1; k < p.end; k++) c += lines[k].length + 1;
    p.chars = c;
  });

  // Page bodies have no URL; recover it from links elsewhere in the dump whose text
  // matches the page title, or whose URL slug matches it.
  const byText = new Map();
  const bySlug = new Map();
  for (const m of src.matchAll(DOC_LINK)) {
    const text = m[1].trim().toLowerCase();
    const counts = byText.get(text) ?? new Map();
    counts.set(m[2], (counts.get(m[2]) ?? 0) + 1);
    byText.set(text, counts);
    const slug = norm(m[2].split('/').pop().replace(/\.md$/, '').replace(/-/g, ' '));
    bySlug.set(slug, (bySlug.get(slug) ?? new Set()).add(m[2]));
  }
  for (const p of pages) {
    const counts = byText.get(p.title.toLowerCase());
    if (counts) p.url = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].replace(/\.md$/, '');
    else {
      const s = bySlug.get(norm(p.title));
      if (s?.size === 1) p.url = [...s][0].replace(/\.md$/, '');
    }
  }
  const updated = /Documentation updated ([^\n]+)/.exec(src.slice(0, 2000))?.[1]?.trim() ?? null;
  return { lines, pages, updated };
}

/** Remove noise that costs tokens but carries no information. */
export function clean(text) {
  return text
    .replace(/\[​?\]\(#[^)]*\)/g, '') // "[​](#anchor "Direct link to …")"
    .split('\n')
    .filter((l) => !/^!\[[^\]]*\]\([^)]*\)\s*$/.test(l) && l.trim() !== '<!-- -->' && l.trim() !== '***')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function pageText(index, page) {
  return clean(index.lines.slice(page.start - 1, page.end).join('\n').replace(/\n---\s*$/, ''));
}

export class UsageError extends Error {}

/** Resolve "#12" / "12", an exact title (case-insensitive), or a unique title substring. */
export function findPage(index, sel, sectionRe) {
  const pool = sectionRe ? index.pages.filter((p) => sectionRe.test(p.section ?? '')) : index.pages;
  const s = String(sel).replace(/^#/, '');
  if (/^\d+$/.test(s)) {
    const p = index.pages[Number(s)];
    if (!p) throw new UsageError(`No page #${s}`);
    return p;
  }
  const lc = String(sel).toLowerCase();
  const exact = pool.filter((p) => p.title.toLowerCase() === lc);
  if (exact.length === 1) return exact[0];
  const partial = exact.length ? exact : pool.filter((p) => p.title.toLowerCase().includes(lc));
  if (partial.length === 1) return partial[0];
  if (!partial.length) throw new UsageError(`No page matches "${sel}". Try \`search\` or \`toc\`.`);
  throw new UsageError(
    `"${sel}" matches ${partial.length} pages; use the #id:\n` +
      partial.slice(0, 25).map((p) => `  #${p.id}  ${p.section} › ${p.title}`).join('\n'),
  );
}

/**
 * Parse a "<Name> Connector" reference page into actions. The docs give action KEYS but
 * only input LABELS (e.g. "Number of Iterations"), not the YAML input keys.
 */
export function parseConnector(index, page) {
  const text = index.lines.slice(page.start - 1, page.end).join('\n');
  const key = /^key: ([\w-]+)/m.exec(text)?.[1] ?? null;
  const actions = [];
  const parts = text.split(/\n(?=#{5} )/);
  let group = null;
  for (const part of parts) {
    const groupHead = [...part.matchAll(/^#### (Actions|Triggers|Data Sources|Connections)\[/gm)].pop();
    const h = /^#{5} ([^[\n]+)\[/.exec(part);
    if (h) {
      const k = /\*\*key: ([\w-]+)\*\*/.exec(part)?.[1] ?? null;
      const desc = /^[^\n]*\n\n([^\n|]+)/.exec(part)?.[1]?.trim() ?? '';
      const inputs = [];
      const table = /\| Input\s*\|[^\n]*\n\|[-\s|]+\|\n((?:\|[^\n]*\|\n?)+)/.exec(part);
      if (table) {
        for (const row of table[1].trim().split('\n')) {
          const cells = row.split('|').slice(1, -1).map((c) => c.trim());
          if (cells[0]) inputs.push({ label: cells[0], notes: cells[1] ?? '', example: cells[2] ?? '' });
        }
      }
      if (k) actions.push({ group: group ?? 'Actions', name: h[1].trim(), key: k, description: desc, inputs });
    }
    if (groupHead) group = groupHead[1];
  }
  return { name: page.title, key, url: page.url, actions };
}
