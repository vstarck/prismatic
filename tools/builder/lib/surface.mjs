// Public surface of a component (what callers can see) and its diff against a published record.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSafeKey } from '../../core/check.mjs';
import { BuilderError } from './errors.mjs';

const KINDS = /** @type {const} */ ([
  ['actions', 'action'],
  ['dataSources', 'dataSource'],
  ['triggers', 'trigger'],
  ['connections', 'connection'],
]);

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** @param {import('./types.mjs').DefinitionSnapshot} def @returns {import('./types.mjs').Surface} */
export function describeSurface(def) {
  const inputsOf = (it) => sorted(Object.fromEntries((it.inputs ?? []).map((i) => [i.key, { type: i.type, required: i.required === true }])));
  const group = (items) => sorted(Object.fromEntries(items.map(([k, it]) => [k, { inputs: inputsOf(it) }])));
  return {
    actions: group(Object.entries(def.actions ?? {})),
    dataSources: group(Object.entries(def.dataSources ?? {})),
    triggers: group(Object.entries(def.triggers ?? {})),
    connections: group((def.connections ?? []).map((c) => [c.key, c])),
  };
}

/**
 * New items are listed once (not their inputs). Removed items likewise.
 * Breaking: removed item or input, input required false->true, input type change, new required input on an existing item.
 * @param {import('./types.mjs').Surface|null} prev @param {import('./types.mjs').Surface} next
 * @returns {import('./types.mjs').SurfaceDiff}
 */
export function diffSurface(prev, next) {
  const added = [], removed = [], changed = [], breaking = [];
  for (const [field, label] of KINDS) {
    const before = prev?.[field] ?? {};
    const after = next[field] ?? {};
    for (const key of Object.keys(after)) {
      const id = `${label}:${key}`;
      if (!(key in before)) { added.push(id); continue; }
      const bi = before[key].inputs ?? {};
      const ai = after[key].inputs ?? {};
      for (const ik of Object.keys(ai)) {
        const iid = `${id}.input:${ik}`;
        if (!(ik in bi)) {
          added.push(iid);
          if (ai[ik].required) breaking.push(iid);
        } else if (bi[ik].type !== ai[ik].type || bi[ik].required !== ai[ik].required) {
          changed.push(iid);
          if (bi[ik].type !== ai[ik].type || (!bi[ik].required && ai[ik].required)) breaking.push(iid);
        }
      }
      for (const ik of Object.keys(bi)) {
        if (!(ik in ai)) { removed.push(`${id}.input:${ik}`); breaking.push(`${id}.input:${ik}`); }
      }
    }
    for (const key of Object.keys(before)) {
      if (!(key in after)) { removed.push(`${label}:${key}`); breaking.push(`${label}:${key}`); }
    }
  }
  return { added: added.sort(), removed: removed.sort(), changed: changed.sort(), breaking: breaking.sort() };
}

/**
 * @param {{ dir: string }} config @param {string} org
 * @returns {{ surface: import('./types.mjs').Surface, version: number }|null}
 */
export function readRecord(config, org) {
  if (!isSafeKey(org)) throw new BuilderError('org name must be letters, digits, - and _ (max 100 chars)');
  const file = join(config.dir, 'published', `${org}.json`);
  if (!existsSync(file)) return null;
  let rec;
  try {
    rec = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new BuilderError(`published/${org}.json is not valid JSON`);
  }
  if (!rec || typeof rec !== 'object' || !rec.surface || typeof rec.surface !== 'object') throw new BuilderError(`published/${org}.json has no surface`);
  return rec;
}
