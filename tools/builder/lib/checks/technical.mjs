// Technical checks: labels, icons and the surface list against the loaded definitions.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const KINDS = [
  ['action', 'actions'],
  ['dataSource', 'dataSources'],
  ['trigger', 'triggers'],
];

const find = (stage, rule, message, extra = {}) => ({ stage, rule, message, ...extra });

function checkIcon(out, shipDist, iconPath, item) {
  if (!iconPath) return;
  const file = isAbsolute(iconPath) ? iconPath : join(shipDist, iconPath);
  if (!existsSync(file) || !statSync(file).isFile()) {
    out.push(find('technical', 'icon-missing', `icon file not found: ${iconPath}`, { item, file: iconPath }));
    return;
  }
  if (!readFileSync(file).subarray(0, 4).equals(PNG_MAGIC)) {
    out.push(find('technical', 'icon-not-png', `icon is not a PNG: ${iconPath}`, { item, file: iconPath }));
  }
}

/**
 * @param {{ config: import('../types.mjs').BuilderConfig, full: object, ship: object, shipDist: string }} args
 * @returns {import('../types.mjs').Finding[]}
 */
export function checkTechnical({ config, full, ship, shipDist }) {
  const out = [];
  const def = ship ?? full;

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
