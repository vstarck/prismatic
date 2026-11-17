// The builder runs on the repo's Node (package.json engines.node): prism needs a recent Node, and an older one fails
// deep inside prism with an error that names neither the cause nor the fix.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BuilderError } from './errors.mjs';

const COMPARATOR = /^(>=|<=|>|<|=)?v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/;

/** @param {string} v @returns {number[]} */
function parts(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(v);
  if (!m) throw new BuilderError(`cannot read Node version ${JSON.stringify(v)}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** @param {number[]} a @param {number[]} b */
function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
}

/**
 * Whether a Node version satisfies a range of space-separated comparators (`>=26.13.0 <27`).
 * A partial version is read as npm does: `26` is every 26.x, so `>26` starts at 27.0.0 and `<=26` ends before it.
 * Other npm range forms (^, ~, x, ||) are a usage error.
 * @param {string} version e.g. process.version @param {string} range
 */
export function satisfies(version, range) {
  const v = parts(version);
  return range.trim().split(/\s+/).every((c) => {
    const m = COMPARATOR.exec(c);
    if (!m) throw new BuilderError(`unsupported engines.node range ${JSON.stringify(range)}: use comparators like ">=26.13.0 <27"`);
    const given = [m[2], m[3], m[4]].filter((x) => x !== undefined).map(Number);
    const low = [given[0], given[1] ?? 0, given[2] ?? 0];
    // First version past the partial: 26 → 27.0.0, 22.18 → 22.19.0; a full version is its own bound.
    const high = given.length === 3 ? low : [...given.slice(0, -1), given.at(-1) + 1, 0, 0].slice(0, 3);
    const op = m[1] ?? '=';
    if (op === '>=') return compare(v, low) >= 0;
    if (op === '<') return compare(v, low) < 0;
    if (op === '>') return given.length === 3 ? compare(v, low) > 0 : compare(v, high) >= 0;
    if (op === '<=') return given.length === 3 ? compare(v, low) <= 0 : compare(v, high) < 0;
    return given.length === 3 ? compare(v, low) === 0 : compare(v, low) >= 0 && compare(v, high) < 0;
  });
}

/**
 * Throws when the running Node is outside the repo's package.json engines.node. No engines.node, no check.
 * @param {string} repoRoot @param {string} version
 */
export function assertNodeVersion(repoRoot, version) {
  const file = join(repoRoot, 'package.json');
  if (!existsSync(file)) return;
  const range = JSON.parse(readFileSync(file, 'utf8')).engines?.node;
  if (!range) return;
  if (!satisfies(version, range)) {
    throw new BuilderError(`runs on Node ${range} (package.json engines), this is ${version}; run: nvm use`);
  }
}
