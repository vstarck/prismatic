// Probe child: runs one item of a built bundle on the component's Node with the network disabled.
// Job on stdin: { bundle, kind, key, connection, inputs, payload, prepare, http, nockPath, debug, debugInput, marker }.
// `prepare` (triggers): absolute path of a module whose default export turns the payload into the one to send.
// `debug` switches Spectral's debug mode on (context.globalDebug); `debugInput` also sets the item's own `debug` input.
// Result: one JSON line { ok, result, error, errorDetail, logs, console, pending, netConnect } on stdout, between two copies of
// `marker` (the bundle may write to stdout itself; the parent ignores everything outside the markers and scans it).
// Never prints anything else: the job holds canary values.
import { readFileSync, writeSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { formatWithOptions, inspect } from 'node:util';

const require = createRequire(import.meta.url);
const job = JSON.parse(readFileSync(0, 'utf8'));
const out = { ok: false, result: null, error: null, errorDetail: null, prepareError: null, logs: [], console: [], pending: [], netConnect: false };

// Deep, untruncated formatting so nested values cannot hide behind "[Object]" or "... more items".
const FULL = { depth: Infinity, maxArrayLength: Infinity, maxStringLength: Infinity, breakLength: Infinity };
const fmt = (args) => formatWithOptions(FULL, ...args);

const nockModule = require(job.nockPath);
const nock = nockModule.default ?? nockModule;
nock.disableNetConnect();
nock.emitter.on('no match', () => {
  out.netConnect = true;
});
for (const h of job.http ?? []) {
  const u = new URL(h.url);
  let scope = nock(u.origin)[String(h.method ?? 'GET').toLowerCase()](u.pathname);
  if (h.query === true) scope = scope.query(true);
  else if (h.query && typeof h.query === 'object') scope = scope.query(h.query);
  else if (u.search) scope = scope.query(Object.fromEntries(u.searchParams));
  scope.reply(h.status ?? 200, h.body ?? '', h.headers ?? {});
}

for (const m of Object.keys(console)) {
  if (typeof console[m] === 'function') console[m] = (...a) => out.console.push(fmt(a));
}
const log = (...a) => out.logs.push(fmt(a));
const logger = { metric: log, trace: log, debug: log, info: log, log, warn: log, error: log, section: () => {}, sectionEnd: () => {} };

/** Plain, JSON-safe copy of a result; binary turns into text so it can be scanned. Circular → formatted text. */
function plain(v) {
  try {
    const json = JSON.stringify(v, function (k, x) {
      const raw = this[k];
      if (raw instanceof Uint8Array) return Buffer.from(raw).toString('utf8');
      if (typeof x === 'bigint') return String(x);
      return x;
    });
    return json === undefined ? null : JSON.parse(json);
  } catch {
    return fmt([v]);
  }
}

function context() {
  return {
    logger,
    globalDebug: job.debug === true,
    instanceState: {},
    crossFlowState: {},
    executionState: {},
    integrationState: {},
    configVars: {},
    components: {},
    stepId: 'probe-step-id',
    executionId: 'probe-execution-id',
    webhookUrls: {},
    webhookApiKeys: {},
    invokeUrl: 'https://hooks.example.com/trigger/probe',
    customer: { id: 'probe-customer-id', name: 'Probe Customer', externalId: 'probe-customer' },
    instance: { id: 'probe-instance-id', name: 'Probe Instance' },
    user: { id: 'probe-user-id', email: 'probe.user@example.com', name: 'Probe User', externalId: 'probe-user' },
  };
}

try {
  const mod = require(job.bundle);
  const def = mod?.default ?? mod;
  const field = { action: 'actions', dataSource: 'dataSources', trigger: 'triggers' }[job.kind];
  const items = def?.[field] ?? {};
  if (!Object.hasOwn(items, job.key) || typeof items[job.key]?.perform !== 'function') throw new Error(`no ${job.kind} "${job.key}" with a perform function`);
  const item = items[job.key];
  const params = { ...(job.inputs ?? {}) };
  if (job.connection) {
    const value = { configVarKey: '', key: job.connection.key, fields: job.connection.fields, token: undefined };
    for (const i of item.inputs ?? []) if (i.type === 'connection') params[i.key] = value;
  }
  if (job.debugInput) params.debug = job.debug === true;
  let payload = job.payload ?? {};
  if (job.prepare) {
    try {
      const hook = (await import(pathToFileURL(job.prepare).href)).default;
      payload = await hook({ payload, inputs: params, connectionFields: job.connection?.fields ?? {} });
    } catch {
      // The hook's own message may hold the canary: report only that it failed.
      out.prepareError = 'prepare hook failed';
    }
  }
  if (!out.prepareError) {
    const res = job.kind === 'trigger' ? await item.perform(context(), payload, params) : await item.perform(context(), params);
    out.ok = true;
    out.result = plain(res);
  }
} catch (e) {
  out.ok = false;
  out.error = String(e?.message ?? e);
  // Stack, enumerable properties (e.g. an HTTP client's request config) and cause; a non-Error value in full.
  out.errorDetail = inspect(e, { ...FULL, showHidden: false });
}
// Let fire-and-forget work (a log in a timer, an unawaited promise) land before the result is taken.
await new Promise((done) => setTimeout(done, 50));
out.pending = nock.pendingMocks();
writeSync(1, `${job.marker}${JSON.stringify(out)}${job.marker}\n`);
process.exit(0);
