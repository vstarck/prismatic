// Renders component cards. Everything between the GENERATED markers is owned by the generator;
// everything after GENERATED:END (the "Notes" section) is hand-written and preserved.

import { camelCase } from '../../core/model.mjs';

export const BEGIN = '<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->';
export const END = '<!-- GENERATED:END -->';

const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const code = (s) => `\`${String(s).replace(/`/g, "'")}\``;
const fileList = (files) => [...files].sort().map((f) => f.split('/').slice(-2).join('/')).join(', ');

/**
 * Match docs input labels to observed YAML keys. Exact: camelCase(label) === key. Fuzzy (shown as ≈,
 * an inference): plural/singular or an `Input` suffix, e.g. "Condition" ≈ `conditions`, "Key" ≈ `keyInput`.
 */
function matchLabels(docInputs, observedKeys) {
  const byKey = new Map();
  const unmatchedLabels = [];
  const variants = (c) => [c, `${c}s`, c.replace(/s$/, ''), `${c}Input`];
  for (const inp of docInputs) {
    const c = camelCase(inp.label);
    if (observedKeys.has(c) && !byKey.has(c)) {
      byKey.set(c, { ...inp, fuzzy: false });
      continue;
    }
    let k = variants(c).slice(1).find((v) => observedKeys.has(v) && !byKey.has(v));
    if (!k) {
      // A label word equal to the key: "Log Level" ≈ `level`, "GraphQL Variables" ≈ `variables`. Only if unique.
      const words = new Set(inp.label.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
      const hits = [...observedKeys].filter((o) => !byKey.has(o) && words.has(o.toLowerCase()));
      if (hits.length === 1) k = hits[0];
    }
    if (k) byKey.set(k, { ...inp, fuzzy: true });
    else unmatchedLabels.push(inp);
  }
  return { byKey, unmatchedLabels };
}

export function cardTitle(c, docs) {
  const name = docs?.name?.replace(/ Connector$/, '') ?? c.key;
  return `${name} (\`${c.key}\`)`;
}

/**
 * @param c   usage from collectUsage (may be a stub for docs-only components)
 * @param docs parseConnector() result or null
 */
export function renderGenerated(c, docs, page) {
  const out = [BEGIN, `# ${cardTitle(c, docs)}`, ''];
  const versions = [...c.versions.entries()].sort((a, b) => a[0] - b[0]).map(([v, n]) => `v${v} (${n} step${n === 1 ? '' : 's'})`);
  out.push('| | |', '|---|---|');
  out.push(`| Component key | ${code(c.key)}${c.isPublic === false ? ' (**private** custom component)' : ''} |`);
  out.push(`| Versions in our exports | ${versions.join(', ') || '_not used in any export yet_'} |`);
  out.push(`| Used in | ${c.files.size ? fileList(c.files) : '—'} |`);
  out.push(`| Docs | ${docs ? `${docs.url ?? 'URL unknown'} · \`pdocs show '#${page.id}'\`` : c.isPublic === false ? 'none (private component)' : '_not found in the docs dump_'} |`);
  if (c.connections.size) out.push(`| Connections seen | ${[...c.connections].sort().map(esc).join('; ')} |`);
  if (c.dataSources.size) out.push(`| Data sources seen | ${[...c.dataSources].sort().map(esc).join('; ')} |`);
  out.push('');
  out.push(
    '**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key ' +
      '(UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ' +
      '≈ label matched to the key by name similarity (inference).',
    '',
  );

  const docActions = new Map((docs?.actions ?? []).map((a) => [a.key, a]));
  const used = [...c.actions.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));

  for (const a of used) {
    const d = docActions.get(a.key);
    out.push(`## \`${a.key}\`${d ? ` ("${esc(d.name)}")` : ''}: used in ${a.count} step${a.count === 1 ? '' : 's'}${a.triggers ? ' (trigger)' : ''}`, '');
    if (d?.description) out.push(`> ${esc(d.description)}`, '');
    const observed = new Set(a.inputs.keys());
    const { byKey, unmatchedLabels } = matchLabels(d?.inputs ?? [], observed);
    out.push('| | YAML key | Docs label | Types seen | Example |', '|---|---|---|---|---|');
    for (const i of [...a.inputs.values()].sort((x, y) => x.key.localeCompare(y.key))) {
      const m = byKey.get(i.key);
      const mark = !d || m ? '✅' : '⚠️';
      out.push(`| ${mark} | ${code(i.key)} | ${m ? `${m.fuzzy ? '≈ ' : ''}${esc(m.label)}` : '—'} | ${[...i.types].sort().join(', ')} | ${i.example ? code(esc(i.example)) : '—'} |`);
    }
    for (const u of unmatchedLabels) out.push(`| ❓ | UNVERIFIED | ${esc(u.label)} | — | ${u.example ? code(esc(u.example)) : '—'} |`);
    out.push('');
    if (a.operators?.size) {
      const ops = [...a.operators.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
      out.push(`**Condition operator ids seen in exports:** ${ops.map(([k, n]) => `${code(k)} ×${n}`).join(', ')}`, '');
    }
    if (a.resultRefs.size) {
      const refs = [...a.resultRefs].sort().slice(0, 10);
      out.push(`**Results read by other steps as:** ${refs.map(code).join(', ')}${a.resultRefs.size > 10 ? ', …' : ''}`, '');
    }
    if (a.snippet) {
      out.push(`<details><summary>Example from <code>${a.snippet.file}</code> L${a.snippet.lines[0]}–${a.snippet.lines[1]}${a.snippet.collapsed ? ' (nested steps collapsed)' : ''}</summary>`, '', '```yaml', a.snippet.text, ...(a.snippet.truncated ? ['# … truncated'] : []), '```', '', '</details>', '');
    }
  }

  const unused = [...docActions.values()].filter((d) => !c.actions.has(d.key));
  if (unused.length) {
    out.push(`## Other actions (docs only, input keys UNVERIFIED)`, '');
    const shown = unused.slice(0, 40);
    for (const d of shown) {
      out.push(`- ${code(d.key)} "${esc(d.name)}"${d.inputs.length ? `: inputs ${d.inputs.map((i) => esc(i.label)).join(', ')}` : ''}`);
    }
    if (unused.length > shown.length) out.push(`- … ${unused.length - shown.length} more: \`pdocs connector ${c.key}\``);
    out.push('');
  }
  out.push(END);
  return out.join('\n');
}

export const DEFAULT_NOTES = '\n\n## Notes\n\n_Hand-written. Add behavior, gotchas and decisions here, with sources._\n';

export function mergeCard(existing, generated, seedNotes) {
  if (existing) {
    const i = existing.indexOf(END);
    if (i !== -1) return generated + existing.slice(i + END.length);
  }
  return generated + (seedNotes ?? DEFAULT_NOTES);
}

export function renderIndex(rows, excluded) {
  const out = [
    '# Component cards',
    '',
    BEGIN,
    '',
    'One card per Prismatic component we use, or plan to use. Use them as the **YAML-authoring reference**:',
    'action keys, **YAML input keys seen in real exports** (✅) versus docs labels only (❓ UNVERIFIED), result',
    'paths, an example step copied from an export, and hand-written notes.',
    '',
    'Regenerate after adding or refreshing an export: `npm run cards` (CI-style check: `npm run cards -- --check`).',
    'Behavior docs: `../low-code/`. Evidence data for `iview check`: `_observed.json`.',
    '',
    '| Card | Versions | Actions used | Status |',
    '|---|---|---|---|',
  ];
  for (const r of rows) out.push(`| [${esc(r.title)}](${r.file}) | ${r.versions || '—'} | ${r.actions || '—'} | ${r.status} |`);
  if (excluded.length) {
    out.push('', '**Not used as evidence** (their keys don\'t count as observed):', '');
    for (const e of excluded) out.push(`- \`${e.path}\`: ${e.reason}`);
  }
  out.push('', END, '');
  return out.join('\n');
}
