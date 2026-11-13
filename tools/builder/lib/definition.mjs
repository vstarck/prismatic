// Loads a built component definition (functions dropped) by requiring the bundle on the component's Node.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BuilderError } from './errors.mjs';

const CHILD = fileURLToPath(new URL('./describe-child.cjs', import.meta.url));

/**
 * @param {string} distDir directory holding index.js
 * @param {string} nodePath
 * @param {import('./types.mjs').Deps} deps
 * @returns {import('./types.mjs').DefinitionSnapshot}
 */
export function loadDefinition(distDir, nodePath, deps) {
  const bundle = join(distDir, 'index.js');
  const r = deps.spawn(nodePath, [CHILD, bundle], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  // stderr is not echoed: a failing bundle's output could carry values.
  if (r.error || r.status !== 0) throw new BuilderError(`could not load the component definition from ${bundle} (exit ${r.status ?? 'none'})`);
  try {
    return JSON.parse(r.stdout);
  } catch {
    throw new BuilderError(`the definition loaded from ${bundle} is not valid JSON`);
  }
}
