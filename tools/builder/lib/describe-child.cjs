// Child process for loadDefinition: runs on the component's Node.
// Usage: node describe-child.cjs <bundle/index.js>
// Requires the bundle, drops functions (and cycles), prints the definition as JSON on stdout.
'use strict';

const path = require('node:path');

function strip(value, seen) {
  if (typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return undefined;
  seen.add(value);
  let out;
  if (Array.isArray(value)) {
    out = value.map((v) => strip(v, seen)).filter((v) => v !== undefined);
  } else {
    out = {};
    for (const [k, v] of Object.entries(value)) {
      const s = strip(v, seen);
      if (s !== undefined) out[k] = s;
    }
  }
  seen.delete(value);
  return out;
}

const file = process.argv[2];
if (!file) {
  process.stderr.write('usage: describe-child.cjs <bundle/index.js>\n');
  process.exit(2);
}
const mod = require(path.resolve(file));
const def = mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod;
if (!def || typeof def !== 'object') {
  process.stderr.write('the bundle has no default export object\n');
  process.exit(1);
}
process.stdout.write(JSON.stringify(strip(def, new WeakSet())));
