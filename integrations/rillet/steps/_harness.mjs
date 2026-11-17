// Test helpers for the code-step files in this folder (not pasted into Prismatic).
// A step file is `module.exports = async ({ logger, configVars }, stepResults) => ({ data })`.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const CONFIG_VARS = {
  'External Reference Type': 'dealhub',
  'Rillet Subsidiary Id': 'SUB-1',
  'Rillet Product Id': 'PROD-1',
};

const silent = { info() {}, warn() {}, error() {}, debug() {} };

/** Loads a step file (CommonJS), relative to this folder. */
export const loadStep = (relPath) => require(`./${relPath}`);

/** A deep copy of `../fixtures/<name>.json`, so tests can change it freely. */
export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));

/** Runs a step with the given step results and config vars; returns its `data`. */
export const run = async (step, stepResults, configVars = CONFIG_VARS) => {
  const result = await step({ logger: silent, configVars }, stepResults);
  return result.data;
};
