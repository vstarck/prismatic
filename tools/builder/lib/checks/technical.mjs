// Technical checks: labels, icons and the surface list against the loaded definitions.
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';
import { distRelative } from './paths.mjs';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const KINDS = [
  ['action', 'actions'],
  ['dataSource', 'dataSources'],
  ['trigger', 'triggers'],
];

const find = (stage, rule, message, extra = {}) => ({ stage, rule, message, ...extra });

function checkIcon(out, shipDist, iconPath, item) {
  if (!iconPath) return;
  const rel = distRelative(iconPath);
  if (!rel) {
    out.push(find('technical', 'icon-path-outside-dist', 'icon path is absolute or escapes the bundle folder', { item }));
    return;
  }
  const file = join(shipDist, rel);
  let st = null;
  try {
    const root = realpathSync(shipDist);
    const real = realpathSync(file);
    if (real !== root && !real.startsWith(root + sep)) {
      out.push(find('technical', 'icon-path-outside-dist', 'icon path resolves outside the bundle folder', { item }));
      return;
    }
    st = lstatSync(file);
  } catch {
    /* missing */
  }
  if (!st?.isFile()) {
    out.push(find('technical', 'icon-missing', `icon file not found: ${rel}`, { item, file: rel }));
    return;
  }
  if (!readFileSync(file).subarray(0, 4).equals(PNG_MAGIC)) {
    out.push(find('technical', 'icon-not-png', `icon is not a PNG: ${rel}`, { item, file: rel }));
  }
}

/**
 * @param {{ config: import('../types.mjs').BuilderConfig, full: object, ship: object, shipDist: string }} args
 * @returns {import('../types.mjs').Finding[]}
 */
export function checkTechnical({ config, full, ship, shipDist }) {
  const out = [];
  const def = ship ?? full;

  // Prismatic publishes under the definition's key; it must be the folder's key (records, probes, status use it).
  if (typeof def.key !== 'string' || !def.key) out.push(find('technical', 'missing-key', 'component definition has no key', { item: 'component' }));
  else if (def.key !== config.key) out.push(find('technical', 'component-key-mismatch', 'component definition key differs from the components/<key>/ folder name', { item: 'component' }));

  if (!def.display?.label) out.push(find('technical', 'missing-label', 'component has no label', { item: 'component' }));
  if (!def.display?.description) out.push(find('technical', 'missing-description', 'component has no description', { item: 'component' }));
  checkIcon(out, shipDist, def.display?.iconPath, 'component');
  for (const c of def.connections ?? []) {
    const id = `connection:${c.key}`;
    if (!c.label) out.push(find('technical', 'missing-label', 'connection has no label', { item: id }));
    checkIcon(out, shipDist, c.iconPath, id);
    checkIcon(out, shipDist, c.avatarIconPath, id);
  }

  let listed = 0;
  for (const [kind, plural] of KINDS) {
    const keys = config.surface?.[plural] ?? [];
    listed += keys.length;
    const seen = new Set();
    for (const k of keys) {
      const item = `${kind}:${k}`;
      if (seen.has(k)) {
        out.push(find('technical', 'duplicate-surface-key', 'key is listed more than once', { item }));
        continue;
      }
      seen.add(k);
      if (!Object.hasOwn(full?.[plural] ?? {}, k)) out.push(find('technical', 'unknown-surface-key', 'listed key does not exist in the component', { item }));
    }
    for (const [k, it] of Object.entries(def[plural] ?? {})) {
      const item = `${kind}:${k}`;
      if (!seen.has(k)) out.push(find('technical', 'unlisted-item-shipped', 'item is in the shipped definition but not listed', { item }));
      if (!it.display?.label) out.push(find('technical', 'missing-label', 'item has no label', { item }));
      if (!it.display?.description) out.push(find('technical', 'missing-description', 'item has no description', { item }));
    }
  }
  if (listed === 0) out.push(find('technical', 'empty-surface', 'no action, data source or trigger is listed'));
  return out;
}
