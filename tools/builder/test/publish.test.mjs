import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { publish } from '../lib/publish.mjs';
import { PRISM_BIN, liveVersion, prism } from '../lib/prism.mjs';
import { status } from '../lib/publish.mjs';

// Built at runtime so the repo's secret scanner never sees a credential-shaped literal.
const FAKE_TOKEN = ['gh', 'p_', 'Z9y8X7w6'.repeat(5)].join('');
const COMPONENT_HEAD = 'c0ffee0000000000000000000000000000000001';
const REPO_HEAD = 'beef000000000000000000000000000000000002';

const surf = (inputs = { x: { type: 'string', required: false } }) => ({ actions: { a: { inputs } }, dataSources: {}, triggers: {}, connections: {} });

function setup({ record } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'builder-pub-'));
  const dir = join(root, 'components', 'acme');
  mkdirSync(dir, { recursive: true });
  if (record) {
    mkdirSync(join(dir, 'published'));
    writeFileSync(join(dir, 'published', 'dev.json'), JSON.stringify(record));
  }
  const config = { key: 'acme', dir, source: join(root, 'src'), orgs: { dev: { profile: 'acme-dev' } }, surface: { actions: ['a'], dataSources: [], triggers: [] }, hooks: [], allow: [] };
  return { root, dir, config };
}

/**
 * Fake spawn: git answers from `git`, prism answers from `prism` (keyed by subcommand). Records every call.
 */
function fakeDeps({ dirtySource = '', dirtyOurs = '', tracked = true, pushed = 'origin/main', publishResult, list, check, surface = surf() } = {}) {
  const calls = [];
  const spawn = (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    if (cmd === 'git') {
      const sub = args.slice(2).join(' ');
      if (sub.startsWith('status --porcelain')) return { status: 0, stdout: args.includes('components/acme') ? dirtyOurs : dirtySource, stderr: '' };
      if (sub === 'rev-parse HEAD') return { status: 0, stdout: `${args[1].endsWith('src') ? COMPONENT_HEAD : REPO_HEAD}\n`, stderr: '' };
      if (sub === 'ls-files --error-unmatch -- package.json') return tracked ? { status: 0, stdout: 'package.json\n', stderr: '' } : { status: 1, stdout: '', stderr: 'did not match' };
      if (sub.startsWith('branch -r --contains')) return { status: 0, stdout: pushed, stderr: '' };
      return { status: 1, stdout: '', stderr: 'unexpected git call' };
    }
    if (cmd === process.execPath && args[0] === PRISM_BIN) {
      const sub = args.slice(1, 3).join(' ');
      if (sub === 'components publish') return publishResult ?? { status: 0, stdout: JSON.stringify({ componentId: 'c1', label: 'Acme', versionNumber: 7, available: true }), stderr: '' };
      if (sub === 'components list') return list ?? { status: 0, stdout: JSON.stringify({ items: [{ key: 'acme', public: false, versionNumber: 7, customerId: '' }, { key: 'acme-other', public: false, versionNumber: 99, customerId: '' }], pageInfo: { hasNextPage: false } }), stderr: '' };
      if (sub === 'components signature') return { status: 0, stdout: JSON.stringify({ signature: 'sig123' }), stderr: '' };
    }
    return { status: 1, stdout: '', stderr: 'unexpected call' };
  };
  const runCheck = () => check ?? { ok: true, stages: [], ship: {}, surface, shipDist: '/x/ship/dist' };
  return { calls, spawn, runCheck, now: () => '2026-11-13T00:00:00.000Z' };
}

const prismCalls = (d, sub) => d.calls.filter((c) => c.cmd === process.execPath && c.args[0] === PRISM_BIN && (sub === undefined || c.args.slice(1, 3).join(' ') === sub));

test('publish: refuses without matching --confirm', () => {
  const { root, config } = setup();
  const d = fakeDeps();
  for (const confirm of [undefined, 'prod', 'Dev']) {
    const r = publish(config, { org: 'dev', confirm }, d, root);
    assert.equal(r.code, 2);
    assert.match(r.text, /confirm/);
  }
  const unknown = publish(config, { org: 'nope', confirm: 'nope' }, d, root);
  assert.equal(unknown.code, 2);
  assert.match(unknown.text, /unknown org/);
  assert.equal(prismCalls(d).length, 0);
});

test('publish: unknown org via inherited property name is refused', () => {
  const { root, config } = setup();
  const d = fakeDeps();
  const r = publish(config, { org: 'constructor', confirm: 'constructor' }, d, root);
  assert.equal(r.code, 2);
  assert.equal(prismCalls(d).length, 0);
});

test('publish: refuses on uncommitted component changes', () => {
  const { root, config } = setup();
  const d = fakeDeps({ dirtySource: ' M src/index.ts\n' });
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 1);
  assert.match(r.text, /uncommitted/);
  assert.equal(prismCalls(d).length, 0);
  const status = d.calls.find((c) => c.cmd === 'git');
  assert.deepEqual(status.args, ['-C', config.source, 'status', '--porcelain', '--', '.']);

  const ours = fakeDeps({ dirtyOurs: '?? components/acme/builder.json\n' });
  const r2 = publish(config, { org: 'dev', confirm: 'dev' }, ours, root);
  assert.equal(r2.code, 1);
  assert.match(r2.text, /components\/acme/);
  assert.equal(prismCalls(ours).length, 0);
});

test('publish: refuses when the checks fail', () => {
  const { root, config } = setup();
  const d = fakeDeps({ check: { ok: false, stages: [{ name: 'technical', findings: [{ stage: 'technical', rule: 'no-icon', message: 'no icon' }], allowed: [] }], ship: null, surface: null, shipDist: null } });
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 1);
  assert.match(r.text, /no-icon/);
  assert.equal(prismCalls(d).length, 0);
});

test('publish: refuses breaking changes unless allowed', () => {
  const { root, dir, config } = setup({ record: { version: 6, surface: surf() } });
  const breaking = surf({ x: { type: 'string', required: true } });
  const d = fakeDeps({ surface: breaking });
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 1);
  assert.match(r.text, /action:a\.input:x/);
  assert.equal(prismCalls(d).length, 0);

  const ok = fakeDeps({ surface: breaking });
  const r2 = publish(config, { org: 'dev', confirm: 'dev', allowBreaking: true }, ok, root);
  assert.equal(r2.code, 0, r2.text);
  assert.equal(prismCalls(ok, 'components publish').length, 1);
  assert.equal(JSON.parse(readFileSync(join(dir, 'published', 'dev.json'), 'utf8')).version, 7);
});

test('publish: prism args', () => {
  const { root, config } = setup();
  const d = fakeDeps();
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 0, r.text);
  const [call] = prismCalls(d, 'components publish');
  assert.deepEqual(call.args.slice(0, 3), [PRISM_BIN, 'components', 'publish']);
  const a = call.args;
  assert.equal(a[a.indexOf('--profile') + 1], 'acme-dev');
  assert.equal(a[a.indexOf('--commit-hash') + 1], COMPONENT_HEAD);
  assert.ok(a.includes('--skip-on-signature-match'));
  assert.ok(a.includes('--yes'), 'publish must not prompt');
  assert.ok(!a.includes('--commitHash') && !a.includes('--no-confirm'), 'prism 10 flag names');
  assert.ok(!a.includes('--read-only'), 'publish writes');
  const comment = a[a.indexOf('--comment') + 1];
  assert.ok(comment.includes(COMPONENT_HEAD.slice(0, 7)) && comment.includes(REPO_HEAD.slice(0, 7)));
  assert.ok(!comment.includes('\n'));
  assert.ok(!a.includes('--include-source'));
  assert.ok(call.opts.cwd.endsWith(`${sep}ship`), call.opts.cwd);
  assert.equal(call.opts.cwd, '/x/ship', 'publishes the folder runCheck checked');
});

test('prism: refuses --include-source', () => {
  const d = fakeDeps();
  assert.throws(() => prism(['components publish', '--include-source'], { cwd: '/x' }, d), /include-source/);
  assert.equal(prismCalls(d).length, 0);
});

test('publish: prism failure writes no record', () => {
  const { root, dir, config } = setup();
  const d = fakeDeps({ publishResult: { status: 1, stdout: '', stderr: `Error: request failed, Authorization: Bearer ${FAKE_TOKEN}` } });
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 2);
  assert.ok(!existsSync(join(dir, 'published', 'dev.json')));
  assert.ok(!r.text.includes(FAKE_TOKEN), 'token leaked into output');
  assert.match(r.text, /masked/);
  assert.equal(prismCalls(d, 'components list').length, 0);
});

test('publish: success writes the record', () => {
  const { root, dir, config } = setup();
  const d = fakeDeps({ pushed: '' });
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /v7/);
  assert.match(r.text, /warning.*pushed/i);
  const rec = JSON.parse(readFileSync(join(dir, 'published', 'dev.json'), 'utf8'));
  assert.deepEqual(rec, {
    version: 7,
    signature: 'sig123',
    date: '2026-11-13T00:00:00.000Z',
    componentCommit: COMPONENT_HEAD,
    repoCommit: REPO_HEAD,
    surface: surf(),
  });
});

test('liveVersion: components:list for the org profile, filtered to the key', () => {
  const { config } = setup();
  const d = fakeDeps();
  assert.deepEqual(liveVersion(config, 'dev', d), { version: 7, signature: '' });
  const [call] = prismCalls(d, 'components list');
  const a = call.args;
  assert.equal(a[a.indexOf('--profile') + 1], 'acme-dev');
  assert.ok(a.includes('--extended'));
  assert.ok(a.includes('--read-only'));
  assert.ok(!a.includes('--output'), 'prism 11: --output is ignored in agent mode; --format json is set by prism()');
  const none = fakeDeps({ list: { status: 0, stdout: JSON.stringify({ items: [], pageInfo: { hasNextPage: false } }), stderr: '' } });
  assert.equal(liveVersion(config, 'dev', none), null);
  const bad = fakeDeps({ list: { status: 1, stdout: '', stderr: `Bearer ${FAKE_TOKEN}` } });
  assert.throws(() => liveVersion(config, 'dev', bad), (e) => !e.message.includes(FAKE_TOKEN));
});

test('status: per org, record and live version, flags a mismatch', () => {
  const { config } = setup({ record: { version: 6, componentCommit: COMPONENT_HEAD, date: '2026-11-01T00:00:00.000Z', signature: 's', surface: surf() } });
  const r = status(config, fakeDeps());
  assert.equal(r.code, 1);
  assert.match(r.text, /dev/);
  assert.match(r.text, /v6/);
  assert.match(r.text, /v7/);
  assert.match(r.text, /mismatch/i);
  const same = setup({ record: { version: 7, componentCommit: COMPONENT_HEAD, date: '2026-11-01T00:00:00.000Z', signature: 's', surface: surf() } });
  const r2 = status(same.config, fakeDeps());
  assert.equal(r2.code, 0, r2.text);
  assert.doesNotMatch(r2.text, /mismatch/i);
});

function cliRepo() {
  const { root, dir } = setup();
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'package.json'), '{}');
  writeFileSync(join(dir, 'builder.json'), JSON.stringify({ source: 'src', orgs: { dev: { profile: 'acme-dev' } } }));
  return root;
}

test('cli: publish needs --org and a matching --confirm; nothing runs otherwise', async () => {
  const { run } = await import('../builder.mjs');
  const root = cliRepo();
  const d = fakeDeps();
  for (const argv of [['publish', 'acme'], ['publish', 'acme', '--org', 'dev'], ['publish', 'acme', '--org', 'dev', '--confirm', 'prod']]) {
    const r = await run(argv, { ...d, repoRoot: root });
    assert.equal(r.code, 2, argv.join(' '));
    assert.equal(r.stream, 'stderr');
  }
  assert.equal(d.calls.length, 0);
});

test('cli: status --json lists orgs', async () => {
  const { run } = await import('../builder.mjs');
  const root = cliRepo();
  const r = await run(['status', 'acme', '--json'], { ...fakeDeps(), repoRoot: root });
  assert.equal(r.code, 1);
  assert.deepEqual(JSON.parse(r.text).orgs, [{ org: 'dev', record: null, live: { version: 7 }, mismatch: true }]);
});

test('publish: refuses a component folder whose package.json git does not track (ignored path)', () => {
  const { root, config } = setup();
  const d = fakeDeps({ tracked: false });
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 1);
  assert.match(r.text, /not tracked/);
  assert.equal(prismCalls(d).length, 0);
  const ls = d.calls.find((c) => c.cmd === 'git' && c.args.includes('ls-files'));
  assert.deepEqual(ls.args, ['-C', config.source, 'ls-files', '--error-unmatch', '--', 'package.json']);
});

test('publish: version comes from prism publish output, components:list is the fallback', () => {
  const a = setup();
  const d = fakeDeps({ publishResult: { status: 0, stdout: JSON.stringify({ componentId: 'c1', label: 'Acme', versionNumber: 8, available: true }), stderr: '' } });
  assert.equal(publish(a.config, { org: 'dev', confirm: 'dev' }, d, a.root).code, 0);
  assert.equal(JSON.parse(readFileSync(join(a.dir, 'published', 'dev.json'), 'utf8')).version, 8);
  // A signature-match skip, or output that isn't the expected JSON: the version comes from components list.
  for (const stdout of [JSON.stringify({ success: true, messages: ['Package signatures match, skipping publish.'] }), 'Package signatures match, skipping publish.\n']) {
    const b = setup();
    const skipped = fakeDeps({ publishResult: { status: 0, stdout, stderr: '' } });
    assert.equal(publish(b.config, { org: 'dev', confirm: 'dev' }, skipped, b.root).code, 0);
    assert.equal(JSON.parse(readFileSync(join(b.dir, 'published', 'dev.json'), 'utf8')).version, 7);
  }
});

test('prism: personal values in stderr are masked', () => {
  const email = ['jane.doe', 'corp-mail.net'].join('@');
  const { root, dir, config } = setup();
  const d = fakeDeps({ publishResult: { status: 1, stdout: '', stderr: `Error: user ${email} has no access` } });
  const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
  assert.equal(r.code, 2);
  assert.ok(!r.text.includes(email), 'email leaked');
  assert.ok(!existsSync(join(dir, 'published', 'dev.json')));
});

test('publish: record write leaves no temp file', () => {
  const { root, dir, config } = setup();
  assert.equal(publish(config, { org: 'dev', confirm: 'dev' }, fakeDeps(), root).code, 0);
  assert.deepEqual(readdirSync(join(dir, 'published')), ['dev.json']);
});

test('cli: status errors go to stderr', async () => {
  const { run } = await import('../builder.mjs');
  const root = cliRepo();
  const r = await run(['status', 'acme'], { ...fakeDeps({ list: { status: 1, stdout: '', stderr: 'boom' } }), repoRoot: root });
  assert.equal(r.code, 2);
  assert.equal(r.stream, 'stderr');
});

test('publish: git cleanliness is checked again after the checks ran, before prism', () => {
  for (const which of ['source', 'ours']) {
    const { root, config } = setup();
    const base = fakeDeps();
    let checked = false;
    const spawn = (cmd, args, opts) => {
      if (checked && cmd === 'git' && args.includes('--porcelain')) {
        const ours = args.includes('components/acme');
        if ((which === 'ours') === ours) {
          base.calls.push({ cmd, args, opts });
          return { status: 0, stdout: ' M x\n', stderr: '' };
        }
      }
      return base.spawn(cmd, args, opts);
    };
    const d = { ...base, spawn, runCheck: (...a) => ((checked = true), base.runCheck(...a)) };
    const r = publish(config, { org: 'dev', confirm: 'dev' }, d, root);
    assert.equal(r.code, 1, which);
    assert.match(r.text, /changed while the checks ran|uncommitted/);
    assert.equal(prismCalls(base).length, 0, which);
  }
});

test('status: shows the record signature; --org filters to one org; unknown org is a code 2 error', () => {
  const { config } = setup({ record: { version: 7, componentCommit: COMPONENT_HEAD, date: '2026-11-01T00:00:00.000Z', signature: 'sigREC1', surface: surf() } });
  config.orgs = { dev: { profile: 'acme-dev' }, prod: { profile: 'acme-prod' } };
  const all = status(config, fakeDeps());
  assert.deepEqual(all.orgs.map((o) => o.org), ['dev', 'prod']);
  assert.match(all.text, /sigREC1/);
  const one = status(config, fakeDeps(), { org: 'dev' });
  assert.deepEqual(one.orgs.map((o) => o.org), ['dev']);
  assert.equal(one.code, 0, one.text);
  assert.doesNotMatch(one.text, /prod/);
  const d = fakeDeps();
  const bad = status(config, d, { org: 'nope' });
  assert.equal(bad.code, 2);
  assert.match(bad.text, /unknown org/);
  assert.equal(prismCalls(d).length, 0);
});

test('cli: status --org passes through; unknown org exits 2 on stderr', async () => {
  const { run } = await import('../builder.mjs');
  const root = cliRepo();
  const r = await run(['status', 'acme', '--org', 'dev', '--json'], { ...fakeDeps(), repoRoot: root });
  assert.deepEqual(JSON.parse(r.text).orgs.map((o) => o.org), ['dev']);
  const bad = await run(['status', 'acme', '--org', 'nope'], { ...fakeDeps(), repoRoot: root });
  assert.equal(bad.code, 2);
  assert.equal(bad.stream, 'stderr');
});

test('prism: runs the pinned local CLI on this Node, agent mode off, JSON output', () => {
  const d = fakeDeps();
  prism(['components', 'list'], { cwd: '/x' }, d);
  const [call] = prismCalls(d);
  assert.equal(call.cmd, process.execPath);
  assert.ok(PRISM_BIN.endsWith(join('node_modules', '@prismatic-io', 'prism', 'lib', 'run.js')), PRISM_BIN);
  const a = call.args;
  assert.ok(a.includes('--no-agent'), 'prism 11 switches to agent output inside AI tools');
  assert.equal(a[a.indexOf('--format') + 1], 'json');
  assert.equal(call.opts.env.NO_COLOR, '1');
});

test('prism: the installed CLI is the exact version pinned in package.json', () => {
  const root = join(import.meta.dirname, '..', '..', '..');
  const pin = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).devDependencies['@prismatic-io/prism'];
  assert.match(pin, /^\d+\.\d+\.\d+$/, 'pin an exact version: flags and output format change between releases');
  const installed = JSON.parse(readFileSync(join(root, 'node_modules', '@prismatic-io', 'prism', 'package.json'), 'utf8')).version;
  assert.equal(installed, pin);
});

test('liveVersion: refuses a list with more pages (a version could be missed)', () => {
  const { config } = setup();
  const d = fakeDeps({ list: { status: 0, stdout: JSON.stringify({ items: [{ key: 'acme', public: false, versionNumber: 7, customerId: '' }], pageInfo: { hasNextPage: true } }), stderr: '' } });
  assert.throws(() => liveVersion(config, 'dev', d), /more than one page/);
});

test('liveVersion: signature is read-only and parsed from JSON', () => {
  const { config } = setup();
  const d = fakeDeps();
  assert.deepEqual(liveVersion(config, 'dev', d, { cwd: '/x/ship' }), { version: 7, signature: 'sig123' });
  const [call] = prismCalls(d, 'components signature');
  assert.ok(call.args.includes('--read-only'));
  assert.equal(call.opts.cwd, '/x/ship');
});
