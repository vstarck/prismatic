// Runs component scripts on the Node pinned by the component's .nvmrc (resolved with nvm).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { BuilderError } from './errors.mjs';

/**
 * @param {string} dir component source directory containing .nvmrc
 * @param {import('./types.mjs').Deps} deps
 * @returns {string} absolute path of node
 */
export function resolveComponentNode(dir, deps) {
  const file = join(dir, '.nvmrc');
  if (!existsSync(file)) throw new BuilderError(`${file} not found: the component must pin its Node version in .nvmrc`);
  const version = readFileSync(file, 'utf8').trim();
  if (!version) throw new BuilderError(`${file} is empty`);
  const nvmDir = process.env.NVM_DIR || join(homedir(), '.nvm');
  // `npm run` exports npm_config_prefix; nvm.sh refuses to run when it points outside NVM_DIR (another Node manager).
  const { npm_config_prefix, NPM_CONFIG_PREFIX, ...env } = process.env;
  const r = deps.spawn('bash', ['-c', 'source "$NVM_DIR/nvm.sh" && nvm which "$1"', '_', version], {
    encoding: 'utf8',
    env: { ...env, NVM_DIR: nvmDir },
  });
  const out = (r.stdout ?? '').trim();
  if (r.error || r.status !== 0 || !out) {
    throw new BuilderError(`Node ${version} (from .nvmrc) is not available through nvm; run: nvm install ${version}`);
  }
  return out;
}

/**
 * @param {string} dir @param {string} script @param {string} nodePath
 * @param {import('./types.mjs').Deps} deps @param {string} logDir
 * @returns {{ ok: boolean, status: number|null, logFile: string }}
 */
export function runScript(dir, script, nodePath, deps, logDir) {
  const bin = dirname(nodePath);
  const r = deps.spawn(join(bin, 'npm'), ['run', script], {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ''}` },
  });
  mkdirSync(logDir, { recursive: true });
  const logFile = join(logDir, `${script}.log`);
  writeFileSync(logFile, `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}\n` : ''}`);
  return { ok: !r.error && r.status === 0, status: r.status ?? null, logFile };
}
