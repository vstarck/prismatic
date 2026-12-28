// Semantic comparison of two parsed integration YAML documents. Reports where they differ, never the values
// (exports carry config var defaults, code and connection inputs), except for paths the caller chose to ignore.

const isObject = (v) => v !== null && typeof v === 'object';
const kindOf = (v) => (Array.isArray(v) ? 'array' : isObject(v) ? 'object' : 'value');

/** `[i "name"]` for array items named by `name` (flows, steps, config pages) or `key` (config vars), else `[i]`. */
const label = (item, i) => {
  const name = isObject(item) ? (typeof item.name === 'string' ? item.name : item.key) : undefined;
  return typeof name === 'string' ? `[${i} ${JSON.stringify(name)}]` : `[${i}]`;
};
const join = (path, key) => (path ? `${path}.${key}` : key);

/**
 * @param {unknown} baseline @param {unknown} draft
 * @param {{ ignore?: string[] }} [opts] ignore: plain paths (`configuration.instance.version`, arrays as `[i]`)
 * @returns {{ differences: Array<{ path: string, kind: 'changed'|'added'|'removed' }>,
 *             ignored: Array<{ path: string, baseline: unknown, draft: unknown }> }}
 */
export function compare(baseline, draft, { ignore = [] } = {}) {
  const skip = new Set(ignore);
  const differences = [];
  const ignored = [];

  const walk = (a, b, shown, plain) => {
    if (skip.has(plain)) {
      if (JSON.stringify(a) !== JSON.stringify(b)) ignored.push({ path: plain, baseline: a, draft: b });
      return;
    }
    if (a === undefined) return void differences.push({ path: shown, kind: 'added' });
    if (b === undefined) return void differences.push({ path: shown, kind: 'removed' });
    const ka = kindOf(a);
    if (ka !== kindOf(b)) return void differences.push({ path: shown, kind: 'changed' });
    if (ka === 'value') {
      if (a !== b) differences.push({ path: shown, kind: 'changed' });
      return;
    }
    if (ka === 'array') {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const item = i < a.length ? a[i] : b[i];
        walk(a[i], b[i], `${shown}${label(item, i)}`, `${plain}[${i}]`);
      }
      return;
    }
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const k of keys) {
      walk(Object.hasOwn(a, k) ? a[k] : undefined, Object.hasOwn(b, k) ? b[k] : undefined, join(shown, k), join(plain, k));
    }
  };

  walk(baseline, draft, '', '');
  return { differences, ignored };
}
