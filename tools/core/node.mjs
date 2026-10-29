// Node-only helpers for the shared core.
import { readFileSync } from 'node:fs';
import { parseModel } from './model.mjs';

/** Read and parse an integration YAML export from disk. */
export function load(file) {
  return parseModel(readFileSync(file, 'utf8'), file);
}
