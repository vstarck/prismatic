// Static consistency checks over an integration model.
// Errors are things Prismatic would reject or that will certainly fail at runtime.
// Warnings are suspicious but possibly intentional.

import { lines } from './render.mjs';
import { walkInput } from './model.mjs';
import { findEmails, findSecrets, isPlaceholder, looksLikeSecret, SECRET_NAME } from './secrets.mjs';

/**
 * @param {object} model  parseModel() result
 * @param {object} [opts]
 * @param {object} [opts.observed]  docs/prismatic/components/_observed.json (evidence from real exports)
 * @param {string} [opts.file]      repo-relative path of this file (its own usage doesn't count as evidence)
 * @param {object} [opts.allow]     tools/secrets/allow.json (emails / domains that are not personal data)
 */
export function check(model, opts = {}) {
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
      if (st.component !== null && !isSafeKey(st.component)) {
        add('error', 'invalid-component-key', where, `component key ${JSON.stringify(String(st.component).slice(0, 60))} is not a plain identifier (letters, digits, - and _). Tools build file paths from it, so it is refused`, st.lines, { flow: flow.index, step: st.refId });
      }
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

  secretChecks(model, add, opts.allow);

  for (const cv of model.configVars) {
    if (!usedVars.has(cv.key)) add('warning', 'unused-config-var', `config var "${cv.key}"`, 'not referenced by any step input, code step or other config var', cv.lines, { configVar: cv.key });
    // Scoped connections (customer/org/user connections managed outside the integration) are
    // referenced via `useScopedConfigVar` and never appear on config pages: not an issue.
    if (!cv.pages.length && !cv.raw.useScopedConfigVar) add('warning', 'config-var-not-on-page', `config var "${cv.key}"`, 'not placed on any config page', cv.lines, { configVar: cv.key });
  }

  // Evidence check: flag actions / input keys that no *other* real export has shown us.
  // Catches guessed YAML keys in hand-authored YAML before Prismatic rejects (or silently drops) them.
  // Reference exports (observed.sources) ARE the evidence, so the rule only applies to other files
  // (hand-authored YAML, new work).
  if (opts.observed?.actions && !(opts.observed.sources ?? []).includes(opts.file)) {
    const self = opts.file ?? null;
    const others = (files) => (files ?? []).filter((f) => f !== self);
    for (const flow of model.flows) {
      for (const st of flow.all) {
        if (!st.component || !st.action || !isSafeKey(st.component)) continue;
        const ev = opts.observed.actions[`${st.component}/${st.action}`];
        const where = `flow #${flow.index} ${st.addr} ${st.refId}`;
        if (!others(ev?.files).length) {
          add('warning', 'unverified-action', where, `${st.component}/${st.action} is not used in any reference export; its input keys are UNVERIFIED (see docs/prismatic/components/${st.component}.md)`, st.lines, { flow: flow.index, step: st.refId });
          continue;
        }
        for (const k of Object.keys(st.inputs)) {
          if (!others(ev.inputs?.[k]).length) {
            add('warning', 'unverified-input-key', where, `input key "${k}" of ${st.component}/${st.action} has not been seen in any reference export (UNVERIFIED)`, st.lines, { flow: flow.index, step: st.refId });
          }
        }
      }
    }
  }

  return {
    errors: issues.filter((i) => i.level === 'error').length,
    warnings: issues.filter((i) => i.level === 'warning').length,
    issues,
  };
}

export { looksLikeSecret };

/** Component keys become file names (component cards); only plain identifiers are safe. */
export const isSafeKey = (k) => typeof k === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(k);

const SECRET_HINT = 'Replace it with a placeholder before committing, and rotate it if it ever left your machine';

/**
 * Exports carry connection values, config var defaults and code in plain text.
 * possible-secret (error): a credential format anywhere, or a credential-looking connection input.
 * possible-pii (warning): an email address outside reserved/allowed domains.
 * Messages never include the value itself.
 */
function secretChecks(model, add, allow = {}) {
  const seen = new Set();
  const report = (level, code, where, what, hit, range, target) => {
    const key = `${code}|${where}|${what}|${hit.rule}`;
    if (seen.has(key)) return;
    seen.add(key);
    const detail = hit.rule === 'email'
      ? `${what} contains an email address (personal data). Use a placeholder or a reserved domain (example.com), or allow it in tools/secrets/allow.json`
      : `${what} looks like a credential (${hit.rule}, ${hit.length} chars${hit.line > 1 ? `, line ${hit.line} of the value` : ''}). ${SECRET_HINT}`;
    add(level, code, where, detail, range, target);
  };
  const scanText = (text, where, what, range, target) => {
    if (typeof text !== 'string') return;
    for (const h of findSecrets(text)) report('error', 'possible-secret', where, what, h, range, target);
    for (const h of findEmails(text, allow)) report('warning', 'possible-pii', where, what, h, range, target);
  };
  const leaves = (input, fn) =>
    walkInput(input, (leaf) => {
      if (typeof leaf.value === 'string' && leaf.type !== 'reference' && leaf.type !== 'configVar') fn(leaf.value);
    });

  for (const cv of model.configVars) {
    const where = `config var "${cv.key}"`;
    const target = { configVar: cv.key };
    const dv = cv.raw.defaultValue;
    scanText(typeof dv === 'string' ? dv : dv == null ? null : JSON.stringify(dv), where, 'default value', cv.lines, target);
    for (const [name, input] of Object.entries(cv.raw.inputs ?? {})) {
      const what = `${cv.dataType === 'connection' ? 'connection ' : ''}input "${name}"`;
      leaves(input, (v) => {
        scanText(v, where, what, cv.lines, target);
        if (cv.dataType !== 'connection' || findSecrets(v).length) return;
        const named = SECRET_NAME.test(name) && !isPlaceholder(v) && v.trim().length >= 8;
        if (named || looksLikeSecret(v)) report('error', 'possible-secret', where, what, { rule: named ? 'credential-field' : 'high-entropy', line: 1, length: v.length }, cv.lines, target);
      });
    }
  }

  for (const flow of model.flows) {
    for (const st of flow.all) {
      const where = `flow #${flow.index} ${st.addr} ${st.refId}`;
      const target = { flow: flow.index, step: st.refId };
      for (const [name, input] of Object.entries(st.inputs)) leaves(input, (v) => scanText(v, where, `input "${name}"`, st.lines, target));
    }
  }

  for (const page of model.pages) {
    for (const el of page.elements) {
      if (el.type !== 'configVar') scanText(typeof el.value === 'string' ? el.value : JSON.stringify(el.value), `page "${page.name}"`, `${el.type} element`, page.lines, { page: page.name });
    }
  }
}

export function renderCheck(res) {
  const out = [`${res.errors} error(s), ${res.warnings} warning(s)`];
  for (const i of res.issues) out.push(`${i.level === 'error' ? 'E' : 'W'} ${i.code}  ${i.where}  ${lines(i.lines)}\n    ${i.message}`);
  return out.join('\n');
}
