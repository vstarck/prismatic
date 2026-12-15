// Test helpers for the code-step files in this folder (not pasted into Prismatic).
// A step file is `module.exports = async ({ logger, configVars }, stepResults) => ({ data })`.
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';

export const CONFIG_VARS = {
  'External Reference Type': 'dealhub',
  'Entity Subsidiary Mapping': [{ 'DealHub Entity': 'ENT-0001', 'Rillet Subsidiary': 'SUB-1' }],
  'Rillet SKU Field': 'DealHub SKU',
  'Invoice Custom Field Map': [],
  'Account Custom Field Map': {},
};

const silent = { info() {}, warn() {}, error() {}, debug() {} };

/** Loads a step file (CommonJS), relative to this folder, as written: the code rillet.yml ships. */
export const loadStep = (relPath) => {
  const file = fileURLToPath(new URL(`./${relPath}`, import.meta.url));
  const step = new Module(file);
  step.filename = file;
  step.paths = Module._nodeModulePaths(file);
  step._compile(readFileSync(file, 'utf8'), file);
  return step.exports;
};

/** A deep copy of `../fixtures/<name>.json`, so tests can change it freely. */
export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));

/** Runs a step with the given step results and config vars; returns its `data`. */
export const run = async (step, stepResults, configVars = CONFIG_VARS) => {
  const result = await step({ logger: silent, configVars }, stepResults);
  return result.data;
};

/** Runs a loop body the way "Loop Over Items" does: once per item, in order, with { currentItem, index } (0-based).
 * Returns what each iteration returned (Prismatic: the loop's results = its last step's result per iteration). */
export const runLoop = async (items, iterate) => {
  const results = [];
  for (const [index, currentItem] of items.entries()) results.push(await iterate({ currentItem, index }));
  return results;
};
