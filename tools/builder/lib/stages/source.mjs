// Source stage: the component's own lint, typecheck and test scripts must pass.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { runScript } from '../exec.mjs';

const SCRIPTS = ['lint', 'typecheck', 'test'];

/**
 * @param {import('../types.mjs').BuilderConfig} config
 * @param {string} nodePath
 * @param {import('../types.mjs').Deps} deps
 * @param {string} [stagingDir] defaults to <repo>/.tmp/builder/<key>
 * @returns {import('../types.mjs').Finding[]}
 */
export function sourceStage(config, nodePath, deps, stagingDir = join(dirname(dirname(config.dir)), '.tmp', 'builder', config.key)) {
  const pkg = JSON.parse(readFileSync(join(config.source, 'package.json'), 'utf8'));
  const available = pkg.scripts ?? {};
  const findings = [];
  for (const script of SCRIPTS) {
    if (typeof available[script] !== 'string') {
      findings.push({ stage: 'source', rule: 'missing-script', item: script, message: `package.json has no "${script}" script` });
      continue;
    }
    const r = runScript(config.source, script, nodePath, deps, join(stagingDir, 'logs'));
    if (!r.ok) {
      findings.push({ stage: 'source', rule: 'script-failed', item: script, message: `"${script}" failed (exit ${r.status}); see ${r.logFile}` });
    }
  }
  return findings;
}
