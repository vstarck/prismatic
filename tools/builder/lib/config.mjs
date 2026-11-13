// Loads components/<key>/builder.json and resolves its paths.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { isSafeKey } from '../../core/check.mjs';
import { BuilderError } from './errors.mjs';

/**
 * @param {string} repoRoot
 * @param {string} key
 * @returns {import('./types.mjs').BuilderConfig}
 */
export function loadConfig(repoRoot, key) {
  if (!isSafeKey(key)) throw new BuilderError('component key must be letters, digits, - and _ (max 100 chars)');
  const dir = resolve(repoRoot, 'components', key);
  const file = join(dir, 'builder.json');
  if (!existsSync(file)) throw new BuilderError(`no builder.json for component "${key}" (expected components/${key}/builder.json)`);
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new BuilderError(`components/${key}/builder.json is not valid JSON: ${e.message}`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BuilderError('builder.json must be an object');
  if (typeof raw.source !== 'string' || !raw.source) throw new BuilderError('builder.json: "source" must be a path string');
  const source = resolve(repoRoot, raw.source);
  if (!existsSync(join(source, 'package.json'))) throw new BuilderError('builder.json: "source" has no package.json');

  const orgs = raw.orgs ?? {};
  if (typeof orgs !== 'object' || Array.isArray(orgs)) throw new BuilderError('builder.json: "orgs" must be an object');
  for (const [name, o] of Object.entries(orgs)) {
    if (!isSafeKey(name)) throw new BuilderError(`builder.json: org name ${JSON.stringify(name.slice(0, 60))} is not a plain identifier`);
    if (!o || typeof o.profile !== 'string' || !o.profile) throw new BuilderError(`builder.json: org "${name}" needs a "profile"`);
  }

  const list = (v, what) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new BuilderError(`builder.json: ${what} must be an array of strings`);
    return [...v];
  };
  const s = raw.surface ?? {};
  const surface = { actions: list(s.actions, 'surface.actions'), dataSources: list(s.dataSources, 'surface.dataSources'), triggers: list(s.triggers, 'surface.triggers') };

  const hooks = list(raw.hooks, 'hooks').map((h) => {
    const abs = resolve(dir, h);
    if (!abs.startsWith(dir + sep)) throw new BuilderError(`builder.json: hook "${h}" is outside components/${key}/`);
    return abs;
  });

  const allow = raw.allow ?? [];
  if (!Array.isArray(allow)) throw new BuilderError('builder.json: "allow" must be an array');
  for (const [i, a] of allow.entries()) {
    for (const f of ['rule', 'item', 'reason']) {
      if (!a || typeof a !== 'object' || typeof a[f] !== 'string' || !a[f].trim()) throw new BuilderError(`builder.json: allow[${i}] needs a non-empty "${f}"`);
    }
  }

  return { key, dir, source, orgs: Object.fromEntries(Object.entries(orgs).map(([n, o]) => [n, { profile: o.profile }])), surface, hooks, allow: allow.map((a) => ({ rule: a.rule, item: a.item, reason: a.reason })) };
}
