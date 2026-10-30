// Static consistency checks over an integration model.
// Errors are things Prismatic would reject or that will certainly fail at runtime.
// Warnings are suspicious but possibly intentional.

import { lines } from './render.mjs';

export function check(model) {
  const issues = [];
  // `target` lets UIs attach an issue to an element: { flow, step } | { flow } | { configVar } | { page }
  const add = (level, code, where, msg, range, target = null) =>
    issues.push({ level, code, where, message: msg, lines: range ?? null, target });
  const varKeys = new Set(model.configVars.map((c) => c.key));
  const flowNames = new Set(model.flows.map((f) => f.name));
  const usedVars = new Set();

  for (const flow of model.flows) {
    const ids = new Map();
    for (const st of flow.all) {
      if (ids.has(st.refId)) {
        add('error', 'duplicate-step-id', `flow #${flow.index} ${st.addr}`, `step id "${st.refId}" also used by step ${ids.get(st.refId).addr} in the same flow`, st.lines, { flow: flow.index, step: st.refId });
      } else ids.set(st.refId, st);
    }
    if (!flow.steps.some((s) => s.isTrigger)) add('warning', 'no-trigger', `flow #${flow.index}`, `flow "${flow.name}" has no trigger step`, flow.lines, { flow: flow.index });

    for (const st of flow.all) {
      const where = `flow #${flow.index} ${st.addr} ${st.refId}`;
      for (const r of st.stepRefs) {
        if (ids.has(r.id)) continue;
        if (r.via === 'code') add('warning', 'unknown-step-in-code', where, `code reads stepResults.${r.id}, but no step in this flow has that id`, st.lines, { flow: flow.index, step: st.refId });
        else add('error', 'unresolved-reference', where, `${r.via} references "${r.expr}", but no step "${r.id}" exists in this flow`, st.lines, { flow: flow.index, step: st.refId });
      }
      for (const v of st.varRefs) {
        usedVars.add(v.key);
        if (!varKeys.has(v.key)) add('error', 'unknown-config-var', where, `${v.via} uses config var "${v.key}", which is not declared`, st.lines, { flow: flow.index, step: st.refId });
      }
      for (const target of st.flowCalls) {
        if (!flowNames.has(target)) add('error', 'unknown-flow', where, `invokes flow "${target}", which does not exist`, st.lines, { flow: flow.index, step: st.refId });
      }
    }
  }

  for (const cv of model.configVars) {
    for (const v of cv.varRefs) {
      usedVars.add(v.key);
      if (!varKeys.has(v.key)) add('error', 'unknown-config-var', `config var "${cv.key}"`, `${v.via} uses config var "${v.key}", which is not declared`, cv.lines, { configVar: cv.key });
    }
  }

  for (const page of model.pages) {
    for (const el of page.elements) {
      if (el.type === 'configVar' && !varKeys.has(el.value)) {
        add('error', 'page-unknown-config-var', `page "${page.name}"`, `element references config var "${el.value}", which is not declared`, page.lines, { page: page.name });
      }
    }
  }

  for (const cv of model.configVars) {
    if (!usedVars.has(cv.key)) add('warning', 'unused-config-var', `config var "${cv.key}"`, 'not referenced by any step input, code step or other config var', cv.lines, { configVar: cv.key });
    // Scoped connections (customer/org/user connections managed outside the integration) are
    // referenced via `useScopedConfigVar` and never appear on config pages: not an issue.
    if (!cv.pages.length && !cv.raw.useScopedConfigVar) add('warning', 'config-var-not-on-page', `config var "${cv.key}"`, 'not placed on any config page', cv.lines, { configVar: cv.key });
  }

  return {
    errors: issues.filter((i) => i.level === 'error').length,
    warnings: issues.filter((i) => i.level === 'warning').length,
    issues,
  };
}

export function renderCheck(res) {
  const out = [`${res.errors} error(s), ${res.warnings} warning(s)`];
  for (const i of res.issues) out.push(`${i.level === 'error' ? 'E' : 'W'} ${i.code}  ${i.where}  ${lines(i.lines)}\n    ${i.message}`);
  return out.join('\n');
}
