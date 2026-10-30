// Collects how components are actually used in our exports: actions, input keys, input types,
// example values, versions, result reference paths and a smallest-step YAML snippet.

import { readdirSync, readFileSync } from 'node:fs';
import { stringify } from 'yaml';
import { join, relative, sep } from 'node:path';
import { parseModel } from '../../core/model.mjs';
import { renderInput, isEmptyInput } from '../../core/render.mjs';
import { isSafeKey } from '../../core/check.mjs';
import { maskPii, redact, SECRET_NAME } from '../../core/secrets.mjs';

const YAML = /\.ya?ml$/i;

/** Repo-relative export paths under `sources`, minus `exclude` (and review sidecars). */
export function findExports(repo, sources, exclude = []) {
  const skip = new Set(exclude.map((e) => e.path));
  const out = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'fixtures') continue;
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (YAML.test(e.name) && !e.name.endsWith('.review.yaml')) {
        const rel = relative(repo, abs).split(sep).join('/');
        if (!skip.has(rel)) out.push(rel);
      }
    }
  };
  for (const s of sources) walk(join(repo, s));
  return out.sort();
}

function dedent(lines) {
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(Number.isFinite(ind) ? ind : 0));
}

/** A container step as YAML with nested steps replaced by a count (keeps conditions/inputs visible). */
function collapsed(raw) {
  const copy = { ...raw };
  const count = (steps) => `… ${steps.length} nested step${steps.length === 1 ? '' : 's'} omitted`;
  if (Array.isArray(copy.steps)) copy.steps = [count(copy.steps)];
  if (Array.isArray(copy.branches)) copy.branches = copy.branches.map((b) => ({ ...b, steps: [count(b.steps ?? [])] }));
  return stringify([copy], { lineWidth: 0 }).trimEnd();
}

const get = (map, key, make) => {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
};

/**
 * @returns {Map<string, Component>} keyed by component key
 */
export function collectUsage(repo, files) {
  const comps = new Map();
  const comp = (key) =>
    get(comps, key, () => ({ key, isPublic: null, versions: new Map(), files: new Set(), actions: new Map(), connections: new Set(), dataSources: new Set() }));

  for (const file of files) {
    const src = readFileSync(join(repo, file), 'utf8');
    const model = parseModel(src, file);

    for (const step of model.steps) {
      // Component keys become file names; odd keys are refused here and reported by `iview check`.
      if (!step.component || !isSafeKey(step.component)) continue;
      const c = comp(step.component);
      if (step.isPublic != null) c.isPublic = step.isPublic;
      c.versions.set(step.version, (c.versions.get(step.version) ?? 0) + 1);
      c.files.add(file);
      const a = get(c.actions, step.action, () => ({ key: step.action, count: 0, triggers: 0, files: new Set(), inputs: new Map(), resultRefs: new Set(), operators: new Map(), snippet: null }));
      a.count++;
      if (step.isTrigger) a.triggers++;
      a.files.add(file);
      // Branch condition operator ids (prefix arrays: [op, ...args]); the docs only give labels.
      if (step.inputs.conditions?.type === 'complex') {
        const walk = (x) => {
          if (!Array.isArray(x)) {
            if (x && typeof x === 'object' && Array.isArray(x.value)) walk(x.value);
            return;
          }
          if (typeof x[0] === 'string') a.operators.set(x[0], (a.operators.get(x[0]) ?? 0) + 1);
          x.forEach(walk);
        };
        walk(step.inputs.conditions.value);
      }
      for (const [k, v] of Object.entries(step.inputs)) {
        const inp = get(a.inputs, k, () => ({ key: k, types: new Set(), files: new Set(), example: null }));
        inp.types.add(v && typeof v === 'object' && 'type' in v ? v.type : typeof v);
        inp.files.add(file);
        if (!inp.example && !isEmptyInput(v)) {
          // Examples land in committed docs: never copy credentials or email addresses.
          inp.example = k === 'code' ? '<js code>' : redact(renderInput(v, 70), { heuristic: v?.type === 'value' && SECRET_NAME.test(k) });
        }
      }
      // Smallest step = most readable example. Ties → first in file order (deterministic).
      // Containers (loop/branch) are shown with their bodies collapsed, so size = own lines only.
      const isContainer = Array.isArray(step.raw.steps) || Array.isArray(step.raw.branches);
      const ownText = isContainer ? collapsed(step.raw) : null;
      const size = isContainer ? ownText.split('\n').length : step.lines ? step.lines[1] - step.lines[0] : Infinity;
      if (!a.snippet || size < a.snippet.size) {
        const raw = isContainer ? ownText.split('\n') : dedent(model.srcLines.slice(step.lines[0] - 1, step.lines[1]));
        a.snippet = { size, file, lines: step.lines, text: maskPii(raw.slice(0, 45).join('\n')), truncated: raw.length > 45, collapsed: isContainer };
      }
    }

    // How later steps read each action's results (input references only; code refs are opaque).
    for (const flow of model.flows) {
      const byId = new Map(flow.all.map((s) => [s.refId, s]));
      for (const st of flow.all) {
        for (const r of st.stepRefs) {
          if (!r.via.startsWith('input:')) continue;
          const target = byId.get(r.id);
          if (!target?.component) continue;
          const a = comps.get(target.component)?.actions.get(target.action);
          if (a) a.resultRefs.add(r.expr.replace(/^[^.[]+/, '<step>'));
        }
      }
    }

    for (const cv of model.configVars) {
      const conn = cv.raw.connection;
      if (isSafeKey(conn?.component?.key)) comp(conn.component.key).connections.add(`${conn.key} (config var "${cv.key}")`);
      const ds = cv.raw.dataSource;
      if (isSafeKey(ds?.component?.key)) comp(ds.component.key).dataSources.add(`${ds.key} (config var "${cv.key}")`);
    }
  }
  return comps;
}

/** Compact evidence map for `iview check`: "component/action" → { inputKey: [files] }. */
export function observedInputs(comps) {
  const out = {};
  for (const c of [...comps.values()].sort((a, b) => a.key.localeCompare(b.key))) {
    for (const a of [...c.actions.values()].sort((x, y) => x.key.localeCompare(y.key))) {
      const inputs = {};
      for (const i of [...a.inputs.values()].sort((x, y) => x.key.localeCompare(y.key))) inputs[i.key] = [...i.files].sort();
      out[`${c.key}/${a.key}`] = { files: [...a.files].sort(), inputs };
    }
  }
  return out;
}
