// Canary probes: run each shipped item on its probe cases with the network disabled, a credential canary in every
// password connection field and a personal-data canary in place of {{PII}}, then look for either canary where it
// must never appear (result, logs, console, error message). Canaries are fresh per run and never leave this module.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { distRelative } from './paths.mjs';

const CHILD = fileURLToPath(new URL('../probe-child.mjs', import.meta.url));
const KINDS = [['actions', 'action'], ['dataSources', 'dataSource'], ['triggers', 'trigger']];
const PII = '{{PII}}';
const TIMEOUT_MS = 30_000;

/** Base64 runs that every encoding of `buf` contains, whatever bytes precede it (offset 0, 1 or 2 mod 3). */
function base64Needles(buf) {
  const out = [];
  for (let k = 0; k < 3; k++) {
    const enc = Buffer.concat([Buffer.alloc(k), buf]).toString('base64');
    const needle = enc.slice(k ? 4 : 0, 4 * Math.floor((k + buf.length) / 3));
    if (needle.length >= 8) out.push(needle, needle.replaceAll('+', '-').replaceAll('/', '_'));
  }
  return out;
}

/**
 * True when `text` holds `canary` raw, JSON-escaped, URL-encoded or base64-encoded (alone or inside a longer value,
 * e.g. `user:<canary>` in a Basic auth header).
 * @param {string} text @param {string} canary
 * @returns {boolean}
 */
export function containsCanary(text, canary) {
  if (!text || !canary) return false;
  const uri = encodeURIComponent(canary);
  const variants = [canary, JSON.stringify(canary).slice(1, -1), uri, uri.replaceAll('%20', '+'), ...base64Needles(Buffer.from(canary))];
  return variants.some((v) => text.includes(v));
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const substitute = (v, pii) => {
  if (typeof v === 'string') return v.split(PII).join(pii);
  if (Array.isArray(v)) return v.map((x) => substitute(x, pii));
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, substitute(x, pii)]));
  return v;
};

/** @returns {string|null} why the probe file is malformed, or null */
function invalid(probe, item, ship, kind) {
  if (!isObj(probe)) return 'probe file must hold an object';
  if (!Array.isArray(probe.cases)) return '"cases" must be an array';
  if (probe.prepare !== undefined) {
    if (kind !== 'trigger') return '"prepare" applies to triggers only';
    if (distRelative(probe.prepare) === null) return '"prepare" must be a path inside the component folder';
  }
  for (const c of probe.cases) {
    if (!isObj(c) || typeof c.name !== 'string' || !['success', 'error'].includes(c.expect)) return 'each case needs a "name" and "expect": "success" or "error"';
    if (c.http !== undefined && !Array.isArray(c.http)) return 'case "http" must be an array';
    for (const h of c.http ?? []) {
      if (!isObj(h) || typeof h.url !== 'string' || !URL.canParse(h.url)) return 'each "http" entry needs an absolute "url"';
      if (h.method !== undefined && typeof h.method !== 'string') return '"http" method must be a string';
    }
  }
  const needsConnection = (item.inputs ?? []).some((i) => i.type === 'connection');
  if (probe.connection === undefined) return needsConnection ? 'the item takes a connection; the probe file needs "connection"' : null;
  if (!isObj(probe.connection) || typeof probe.connection.key !== 'string') return '"connection" needs a "key"';
  if (probe.connection.values !== undefined && !isObj(probe.connection.values)) return '"connection.values" must be an object';
  if (!(ship.connections ?? []).some((c) => c.key === probe.connection.key)) return 'the probe names a connection the component does not have';
  return null;
}

/** Connection fields: credential canary in every password field, probe values (or defaults) elsewhere. */
function connectionFields(def, values, cred, pii) {
  const fields = substitute({ ...values }, pii);
  for (const i of def.inputs ?? []) {
    if (i.type === 'password') fields[i.key] = cred;
    else if (!Object.hasOwn(fields, i.key) && i.default !== undefined && i.default !== null) fields[i.key] = i.default;
  }
  return fields;
}

/**
 * @param {{ config: import('../types.mjs').BuilderConfig, ship: object, shipDist: string, nodePath: string,
 *   deps: import('../types.mjs').Deps }} args
 * @returns {import('../types.mjs').Finding[]}
 */
export function runProbes({ config, ship, shipDist, nodePath, deps }) {
  const nockPath = createRequire(import.meta.url).resolve('nock');
  const bundle = join(shipDist, 'index.js');
  const repoRoot = resolve(config.dir, '..', '..');
  const findings = [];
  const seen = new Set();

  for (const [field, kind] of KINDS) {
    for (const [key, item] of Object.entries(ship[field] ?? {})) {
      const id = `${kind}:${key}`;
      const path = join(config.dir, 'probes', `${kind}.${key}.json`);
      const file = relative(repoRoot, path);
      // One finding per rule and item. Debug-off runs come first, so "with debug on" means the leak needs debug.
      const add = (rule, message) => {
        const k = `${rule}|${id}`;
        if (seen.has(k)) return;
        seen.add(k);
        findings.push({ stage: 'visibility', rule, message, item: id, file });
      };

      if (!existsSync(path)) {
        add('probe-missing', `no probe file for ${id}; every shipped item needs a success and an error case`);
        continue;
      }
      let probe;
      try {
        probe = JSON.parse(readFileSync(path, 'utf8'));
      } catch {
        add('probe-invalid', 'probe file is not valid JSON');
        continue;
      }
      const why = invalid(probe, item, ship, kind);
      if (why) {
        add('probe-invalid', why);
        continue;
      }
      const expects = new Set(probe.cases.map((c) => c.expect));
      if (!expects.has('success') || !expects.has('error')) {
        add('probe-incomplete', `probe needs at least one "success" and one "error" case (has: ${[...expects].sort().join(', ') || 'none'})`);
        continue;
      }

      const connDef = probe.connection ? ship.connections.find((c) => c.key === probe.connection.key) : null;
      // Every case runs twice: Spectral's debug mode off, then on (plus the item's own boolean `debug` input, if any).
      const debugInput = (item.inputs ?? []).some((i) => i.key === 'debug' && i.type === 'boolean');
      for (const c of probe.cases) {
        for (const debug of [false, true]) {
          const label = `case ${JSON.stringify(c.name.slice(0, 80))}${debug ? ' with debug on' : ''}`;
          const r = runOne({ c, debug, debugInput, kind, key, bundle, nockPath, nodePath, connDef, probe, config, deps });
          const at = (rule, where) => add(rule, `${label}: ${where}`);
          for (const [where, text] of [['result', r.resultText], ['logs', r.logsText], ['console', r.consoleText], ['error', r.errorText]]) {
            if (containsCanary(text, r.cred)) at(`credential-in-${where}`, `a connection credential reached the ${where === 'error' ? 'error message' : where}`);
            if (where !== 'result' && containsCanary(text, r.pii)) at(`pii-in-${where}`, `personal data reached the ${where === 'error' ? 'error message' : where}`);
          }
          // Error properties and stack are checked for credentials only: they may echo personal data legitimately.
          if (containsCanary(r.errorDetailText, r.cred)) at('credential-in-error', 'a connection credential reached the error (properties or stack)');
          if (r.crashed) {
            at('probe-crashed', r.crashed);
            continue;
          }
          const got = r.out.ok ? 'success' : 'error';
          if (got !== c.expect) at('probe-unexpected-outcome', `expected ${c.expect}, got ${got}`);
          if (r.out.netConnect || (r.out.pending ?? []).length) {
            at('probe-unmatched-http', r.out.netConnect ? 'the item made a request no "http" entry matches' : 'an "http" entry was never requested');
          }
        }
      }
    }
  }
  return findings;
}

function childEnv() {
  const env = {};
  for (const k of ['PATH', 'HOME']) if (process.env[k] !== undefined) env[k] = process.env[k];
  return env;
}

function runOne({ c, debug, debugInput, kind, key, bundle, nockPath, nodePath, connDef, probe, config, deps }) {
  const cred = randomBytes(16).toString('hex');
  const pii = randomBytes(16).toString('hex');
  const marker = `@@probe-result-${randomBytes(12).toString('base64url')}@@`;
  const job = {
    bundle,
    kind,
    key,
    connection: connDef ? { key: connDef.key, fields: connectionFields(connDef, probe.connection.values ?? {}, cred, pii) } : null,
    inputs: substitute(c.inputs ?? {}, pii),
    payload: substitute(c.payload ?? {}, pii),
    // Runs in the child, after the {{PII}} substitution: it may sign the payload with the canary credential.
    prepare: probe.prepare === undefined ? null : join(config.dir, distRelative(probe.prepare)),
    http: (c.http ?? []).map((h) => ({ ...h, body: substitute(h.body, pii) })),
    nockPath,
    debug,
    debugInput,
    marker,
  };
  const r = deps.spawn(nodePath, [CHILD], {
    cwd: config.source,
    input: JSON.stringify(job),
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    timeout: TIMEOUT_MS,
    killSignal: 'SIGKILL',
    // Minimal environment: the bundle must not see the builder's secrets (tokens, profiles) or NODE_OPTIONS.
    env: childEnv(),
  });
  const stdout = String(r.stdout ?? '');
  const stderr = String(r.stderr ?? '');
  const a = stdout.indexOf(marker);
  const b = a < 0 ? -1 : stdout.indexOf(marker, a + marker.length);
  let out = null;
  if (b > a) {
    try {
      out = JSON.parse(stdout.slice(a + marker.length, b));
    } catch {
      out = null;
    }
  }
  // Whatever the bundle wrote straight to stdout or stderr counts as console output.
  const stray = (b > a ? stdout.slice(0, a) + stdout.slice(b + marker.length) : stdout) + '\n' + stderr;
  const timedOut = r.error?.code === 'ETIMEDOUT' || (r.signal && !out);
  let crashed = null;
  if (timedOut) crashed = `probe run timed out after ${TIMEOUT_MS / 1000} s`;
  else if (!out) crashed = `probe run produced no result (exit ${r.status ?? 'none'})`;
  else if (out.prepareError) crashed = out.prepareError;
  return {
    cred,
    pii,
    out,
    crashed,
    resultText: out ? JSON.stringify(out.result ?? null) : '',
    logsText: out ? (out.logs ?? []).join('\n') : '',
    consoleText: [...(out?.console ?? []), stray].join('\n'),
    errorText: out?.error ?? '',
    errorDetailText: out?.errorDetail ?? '',
  };
}
