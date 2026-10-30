// Parses a Prismatic integration YAML export into an indexed, line-aware model.
// Shared by tools/iview (Node) and tools/viewer (browser): keep this file free of `node:` imports.
// Node callers that start from a path use ./node.mjs `load(file)`.

import { parseDocument, LineCounter } from 'yaml';

/**
 * Step reference id as Prismatic derives it from the step name. Words are split ONLY on
 * non-alphanumerics, then each word is lowercased and capitalized (NOT lodash camelCase:
 * inner capitals are not word boundaries):
 *   "Build Credit Memo URL"        -> "buildCreditMemoUrl"
 *   "Get TaxCode From QueryResult" -> "getTaxcodeFromQueryresult"
 *   "Is TaxCode Mapped?"           -> "isTaxcodeMapped"
 * Observed in a real export (examples/dacodes-stm/netsuite-v1.yaml, 2026-10-29); `iview check`
 * re-verifies it on every file, since every `reference` input must resolve to one of these ids.
 */
export function camelCase(name) {
  const words = String(name ?? '')
    .replace(/['’]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  return words
    .map((w, i) => {
      const l = w.toLowerCase();
      return i === 0 ? l : l.charAt(0).toUpperCase() + l.slice(1);
    })
    .join('');
}

// Heuristic scanners (regex, not a JS parser). `(?<![\w$.])` skips `foo.stepResults.x`
// (a property of some other object), and the destructuring form only counts
// `{ a, b } = stepResults` itself, not `{ a } = stepResults.someStep.results`.
const CODE_STEP_RESULTS = /(?<![\w$.])stepResults\s*(?:\??\.\s*([A-Za-z_$][\w$]*)|\[\s*(['"`])([^'"`]+)\2\s*\])/g;
const CODE_STEP_RESULTS_DESTRUCT = /\{([^{}]*)\}\s*=\s*stepResults\b(?!\s*\??\s*[.[])/g;
const CODE_CONFIG_VARS = /(?<![\w$.])configVars\s*(?:\??\.\s*([A-Za-z_$][\w$]*)|\[\s*(['"`])([^'"`]+)\2\s*\])/g;

/** Identifiers referenced from JS code (code steps, jsonForm data sources). */
export function scanCode(code) {
  const steps = new Set();
  const vars = new Set();
  if (typeof code !== 'string') return { steps: [], vars: [] };
  for (const m of code.matchAll(CODE_STEP_RESULTS)) steps.add(m[1] ?? m[3]);
  for (const m of code.matchAll(CODE_STEP_RESULTS_DESTRUCT)) {
    for (const part of m[1].split(',')) {
      const id = part.split(':')[0].trim().replace(/^\.\.\./, '');
      if (/^[A-Za-z_$][\w$]*$/.test(id)) steps.add(id);
    }
  }
  for (const m of code.matchAll(CODE_CONFIG_VARS)) vars.add(m[1] ?? m[3]);
  return { steps: [...steps], vars: [...vars] };
}

/** Walks an input value (including nested `complex` values) and calls fn for every typed leaf. */
export function walkInput(input, fn) {
  if (Array.isArray(input)) {
    input.forEach((x) => walkInput(x, fn));
    return;
  }
  if (!input || typeof input !== 'object') return;
  if (typeof input.type === 'string') fn(input);
  if (input.name && typeof input.name === 'object') walkInput(input.name, fn);
  if (input.value && typeof input.value === 'object') walkInput(input.value, fn);
}

export function isCodeString(v) {
  return typeof v === 'string' && /module\.exports\s*=|=>\s*\{|function\s*\(/.test(v) && v.includes('\n');
}

/**
 * @param {string} src  YAML source text
 * @param {string} [file]  display name/path, used in messages only
 */
export function parseModel(src, file = '<input>') {
  const lineCounter = new LineCounter();
  const doc = parseDocument(src, { lineCounter, prettyErrors: true });
  if (doc.errors.length) {
    const e = doc.errors[0];
    throw new Error(`YAML parse error in ${file}: ${e.message}`);
  }
  // Keep the yaml library's alias-expansion limit (default 100): exports don't use anchors, and
  // unbounded expansion lets a tiny file hang every tool ("billion laughs").
  const data = doc.toJS() ?? {};
  const srcLines = src.split('\n');

  const linesOf = (path) => {
    const node = doc.getIn(path, true);
    if (!node || !node.range) return null;
    const start = lineCounter.linePos(node.range[0]).line;
    let end = lineCounter.linePos(Math.max(node.range[0], node.range[2] - 1)).line;
    while (end > start && srcLines[end - 1]?.trim() === '') end--;
    return [start, end];
  };

  const model = {
    file,
    src,
    srcLines,
    doc,
    data,
    linesOf,
    totalLines: srcLines.length - (src.endsWith('\n') ? 1 : 0),
    flows: [],
    steps: [],
    configVars: [],
    pages: [],
  };

  (data.flows ?? []).forEach((f, fi) => {
    const flow = {
      index: fi + 1,
      name: f.name,
      refId: camelCase(f.name),
      path: ['flows', fi],
      lines: linesOf(['flows', fi]),
      raw: f,
      steps: [],
      all: [],
    };
    walkSteps(model, flow, f.steps ?? [], ['flows', fi, 'steps'], null, null, 0, flow.steps, '');
    model.flows.push(flow);
  });

  (data.requiredConfigVars ?? []).forEach((cv, i) => {
    const codeInput = cv.inputs?.code?.value;
    model.configVars.push({
      index: i,
      key: cv.key,
      dataType: cv.dataType,
      orgOnly: cv.orgOnly ?? null,
      path: ['requiredConfigVars', i],
      lines: linesOf(['requiredConfigVars', i]),
      raw: cv,
      code: isCodeString(codeInput) ? codeInput : null,
      codeRefs: scanCode(codeInput),
      pages: [],
    });
  });

  (data.configPages ?? []).forEach((p, i) => {
    const page = {
      index: i + 1,
      name: p.name,
      userLevelConfigured: p.userLevelConfigured ?? null,
      path: ['configPages', i],
      lines: linesOf(['configPages', i]),
      elements: (p.elements ?? []).map((e) => ({ type: e.type, value: e.value })),
    };
    for (const el of page.elements) {
      if (el.type === 'configVar') {
        const cv = model.configVars.find((c) => c.key === el.value);
        if (cv) cv.pages.push(page.name);
      }
    }
    model.pages.push(page);
  });

  computeDependencies(model);
  return model;
}

function walkSteps(model, flow, arr, basePath, parent, branch, depth, out, addrPrefix) {
  arr.forEach((s, i) => {
    const path = [...basePath, i];
    const comp = s.action?.component ?? {};
    const addr = `${addrPrefix}${i + 1}`;
    const step = {
      flow,
      parent,
      branch,
      depth,
      path,
      addr,
      name: s.name,
      refId: camelCase(s.name),
      component: comp.key ?? null,
      version: comp.version ?? null,
      isPublic: comp.isPublic ?? null,
      action: s.action?.key ?? null,
      isTrigger: !!s.isTrigger,
      description: s.description || '',
      inputs: s.inputs ?? {},
      errorConfig: s.errorConfig ?? null,
      lines: model.linesOf(path),
      raw: s,
      branches: null,
      loopSteps: null,
      kind: 'action',
    };
    if (step.isTrigger) step.kind = 'trigger';
    else if (Array.isArray(s.branches)) step.kind = 'branch';
    else if (Array.isArray(s.steps)) step.kind = 'loop';
    else if (comp.key === 'code') step.kind = 'code';

    const code = s.inputs?.code?.value;
    step.code = step.kind === 'code' || isCodeString(code) ? (code ?? '') : null;

    out.push(step);
    flow.all.push(step);
    model.steps.push(step);

    if (Array.isArray(s.branches)) {
      step.branches = s.branches.map((b, bi) => {
        const bpath = [...path, 'branches', bi];
        const br = { name: b.name, lines: model.linesOf(bpath), steps: [] };
        walkSteps(model, flow, b.steps ?? [], [...bpath, 'steps'], step, b.name, depth + 1, br.steps, `${addr}.${b.name}.`);
        return br;
      });
    }
    if (Array.isArray(s.steps)) {
      step.loopSteps = [];
      walkSteps(model, flow, s.steps, [...path, 'steps'], step, null, depth + 1, step.loopSteps, `${addr}.`);
    }
  });
}

function computeDependencies(model) {
  for (const step of model.steps) {
    const stepRefs = []; // { id, via: 'input:<name>' | 'code', expr }
    const varRefs = []; // { key, via }
    const flowCalls = []; // flow names invoked via cross-flow
    for (const [name, input] of Object.entries(step.inputs)) {
      walkInput(input, (leaf) => {
        if (leaf.type === 'reference' && typeof leaf.value === 'string') {
          stepRefs.push({ id: leaf.value.split('.')[0], via: `input:${name}`, expr: leaf.value });
        } else if (leaf.type === 'configVar' && typeof leaf.value === 'string' && leaf.value !== '') {
          varRefs.push({ key: leaf.value, via: `input:${name}` });
        } else if (leaf.type === 'template' && typeof leaf.value === 'string') {
          // Template placeholders: {{$<stepId>.results.<path>}} (verified in generic-router-export.yml).
          for (const m of leaf.value.matchAll(/\{\{\s*[#$]?([A-Za-z_$][\w$]*)[^}]*\}\}/g)) {
            stepRefs.push({ id: m[1], via: `input:${name}`, expr: m[0] });
          }
        }
      });
    }
    if (step.code) {
      const { steps, vars } = scanCode(step.code);
      steps.forEach((id) => stepRefs.push({ id, via: 'code', expr: `stepResults.${id}` }));
      vars.forEach((key) => varRefs.push({ key, via: 'code' }));
    }
    if (step.component === 'cross-flow' && step.inputs.flowName?.type === 'value') {
      flowCalls.push(step.inputs.flowName.value);
    }
    // A loop's result is the array of its LAST body step's results, one per iteration
    // (https://prismatic.io/docs/integrations/low-code-integration-designer/looping/).
    // Model that as an implicit dependency so lineage flows body → loop → later steps.
    if (step.loopSteps?.length) {
      const lastStep = step.loopSteps[step.loopSteps.length - 1];
      stepRefs.push({ id: lastStep.refId, via: 'loop-result', expr: `${lastStep.refId}.results (collected per iteration)` });
    }
    step.stepRefs = stepRefs;
    step.varRefs = varRefs;
    step.flowCalls = flowCalls;
  }

  // Config vars can reference other config vars (e.g. a jsonForm data source using a connection).
  for (const cv of model.configVars) {
    const refs = [];
    for (const [name, input] of Object.entries(cv.raw.inputs ?? {})) {
      walkInput(input, (leaf) => {
        if (leaf.type === 'configVar' && typeof leaf.value === 'string' && leaf.value !== '') refs.push({ key: leaf.value, via: `input:${name}` });
      });
    }
    cv.codeRefs.vars.forEach((key) => refs.push({ key, via: 'code' }));
    cv.varRefs = refs;
  }
}

/** Resolve a flow by 1-based index, refId, exact name, or unique case-insensitive substring. */
export function findFlow(model, sel) {
  if (sel == null) return null;
  const s = String(sel);
  if (/^\d+$/.test(s)) return model.flows[Number(s) - 1] ?? fail(`No flow #${s} (have ${model.flows.length}).`);
  const lc = s.toLowerCase();
  const exact = model.flows.filter((f) => f.refId === s || f.name?.toLowerCase() === lc || f.refId.toLowerCase() === lc);
  if (exact.length === 1) return exact[0];
  const partial = model.flows.filter((f) => f.name?.toLowerCase().includes(lc));
  if (partial.length === 1) return partial[0];
  fail(
    partial.length ? `Flow "${s}" is ambiguous: ${partial.map((f) => `#${f.index} ${f.name}`).join(', ')}` : `No flow matches "${s}". Run \`summary\` to list flows.`,
  );
}

/** Resolve a step by refId, exact name, address (e.g. "5.Exist.2"), or unique substring. */
export function findStep(model, sel, flowSel) {
  const pool = flowSel != null ? findFlow(model, flowSel).all : model.steps;
  const s = String(sel);
  const lc = s.toLowerCase();
  const tiers = [
    (st) => st.refId === s,
    (st) => st.name?.toLowerCase() === lc || st.refId.toLowerCase() === lc,
    (st) => flowSel != null && st.addr === s,
    (st) => st.name?.toLowerCase().includes(lc) || st.refId.toLowerCase().includes(lc),
  ];
  for (const t of tiers) {
    const hits = pool.filter(t);
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) {
      fail(
        `Step "${s}" is ambiguous (${hits.length} matches); narrow it with --flow:\n` +
          hits.slice(0, 20).map((h) => `  flow #${h.flow.index} "${h.flow.name}"  ${h.addr}  ${h.refId}`).join('\n'),
      );
    }
  }
  fail(`No step matches "${s}"${flowSel != null ? ` in flow ${flowSel}` : ''}. Run \`tree\` to list steps.`);
}

export function findConfigVar(model, key) {
  const lc = String(key).toLowerCase();
  const exact = model.configVars.filter((c) => c.key === key || c.key?.toLowerCase() === lc);
  if (exact.length === 1) return exact[0];
  const partial = model.configVars.filter((c) => c.key?.toLowerCase().includes(lc));
  if (partial.length === 1) return partial[0];
  fail(
    partial.length
      ? `Config var "${key}" is ambiguous: ${partial.map((c) => `"${c.key}"`).join(', ')}`
      : `No config var matches "${key}". Run \`vars\` to list them.`,
  );
}

/** Parse "flows.2.steps[0].inputs" or "flows[2].steps.0" into a YAML path. */
export function parsePath(p) {
  return String(p)
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean)
    .map((k) => (/^\d+$/.test(k) ? Number(k) : k));
}

/** Steps in the same flow that reference `step` (inputs or code). */
export function usersOf(step) {
  const users = [];
  for (const other of step.flow.all) {
    if (other === step) continue;
    const vias = [...new Set(other.stepRefs.filter((r) => r.id === step.refId).map((r) => r.via))];
    if (vias.length) users.push({ step: other, via: vias });
  }
  return users;
}

/** Steps (same flow) that `step` references, resolved; unresolved ids are returned separately. */
export function dependenciesOf(step) {
  const byId = new Map(step.flow.all.map((s) => [s.refId, s]));
  const deps = new Map();
  const unresolved = [];
  for (const r of step.stepRefs) {
    const target = byId.get(r.id);
    if (!target) unresolved.push(r);
    else deps.set(target, [...new Set([...(deps.get(target) ?? []), r.via])]);
  }
  return { steps: [...deps.entries()].map(([s, via]) => ({ step: s, via })), unresolved };
}

/** Where a config var is used: steps, other config vars, pages. */
export function varUsages(model, cv) {
  const steps = model.steps
    .filter((s) => s.varRefs.some((r) => r.key === cv.key))
    .map((s) => ({ step: s, via: [...new Set(s.varRefs.filter((r) => r.key === cv.key).map((r) => r.via))] }));
  const configVars = model.configVars
    .filter((o) => o.varRefs?.some((r) => r.key === cv.key))
    .map((o) => ({ configVar: o, via: [...new Set(o.varRefs.filter((r) => r.key === cv.key).map((r) => r.via))] }));
  return { steps, configVars, pages: cv.pages };
}

export class UsageError extends Error {}
function fail(msg) {
  throw new UsageError(msg);
}
