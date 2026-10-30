import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findEmails, findSecrets, isPlaceholder, looksLikeSecret, maskPii, maskSecrets, redact } from '../secrets.mjs';
import { parseModel } from '../model.mjs';
import { check } from '../check.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SAMPLE = join(here, '..', '..', 'iview', 'test', 'fixtures', 'sample.yaml');

// Fake credentials are assembled at runtime so this file itself passes the repo secret scan.
const j = (...parts) => parts.join('');
const BODY = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7Zq3x';
export const FAKE = {
  pem: j('-----BEGIN ', 'PRIVATE KEY-----\n', BODY, '\n', BODY, '\n-----END ', 'PRIVATE KEY-----'),
  bearer: j('Bear', 'er ', 'k7Q2v9XwLm3Np8Rt5Yz1'),
  aws: j('AK', 'IA', 'Z7Q2V9XWLM3NP8RT'),
  urlCreds: j('https://svc', ':', 'Pa55w0rdZ9x', '@', 'db.internal.example.com/x'),
  assigned: j('const api', 'Key = "', 'k7Q2v9XwLm3Np8Rt', '";'),
  email: j('jane.doe', '@', 'acme-corp.io'),
};

test('findSecrets: known formats are found, with offsets but never the value', () => {
  for (const [name, rule] of [['pem', 'private-key'], ['bearer', 'auth-header'], ['aws', 'aws-access-key'], ['urlCreds', 'url-credentials'], ['assigned', 'assigned-secret']]) {
    const hits = findSecrets(`prefix\n${FAKE[name]}\nsuffix`);
    assert.deepEqual(hits.map((h) => h.rule), [rule], name);
    assert.equal(hits[0].line, 2, name);
    assert.ok(!JSON.stringify(hits).includes(FAKE[name].slice(-12)), `${name}: value leaked into the finding`);
  }
});

test('findSecrets: placeholders, docs prose and references are not flagged', () => {
  const clean = [
    'apiKey: PRISMATIC_API_KEY',
    'privateKey: YOUR_PRIVATE_KEY_FOR_JWT',
    'Paste the key, including the `-----BEGIN PRIVATE KEY-----` header line',
    '- `basic` "Basic Username/Password": inputs Password, Username',
    j('"tokenUrl": "https://api.dropboxapi.com/oauth2/', 'token"'),
    j('password = "', '<your password here>', '"'),
    j('Authorization: Bear', 'er {{$getToken.results.access_token}}'),
    'const token = connection.fields.accessToken;',
  ];
  for (const t of clean) assert.deepEqual(findSecrets(t), [], t);
  assert.equal(isPlaceholder('YOUR_CLIENT_ID'), true);
  assert.equal(isPlaceholder('aB3dE5fG7hJ9kL1m'), false);
});

test('maskSecrets hides whole PEM blocks (also JSON-escaped) and tokens', () => {
  const yaml = `k: |\n${FAKE.pem}\nnext: 1\nh: ${FAKE.bearer}`;
  const masked = maskSecrets(yaml);
  assert.ok(!masked.includes(BODY));
  assert.ok(!masked.includes('k7Q2v9XwLm3Np8Rt5Yz1'));
  assert.match(masked, /next: 1/);
  const json = maskSecrets(JSON.stringify({ k: FAKE.pem }));
  assert.ok(!json.includes(BODY));
});

test('looksLikeSecret: multi-line PEM and tokens now count; placeholders and URLs do not', () => {
  assert.equal(looksLikeSecret(FAKE.pem), true);
  assert.equal(looksLikeSecret(FAKE.bearer), true);
  assert.equal(looksLikeSecret('aB3dE5fG7hJ9kL1mN3pQ5rS7'), true);
  assert.equal(looksLikeSecret('SUPER_SECRET_VALUE'), false);
  assert.equal(looksLikeSecret('https://example.com/oauth/token'), false);
});

test('findEmails: reserved domains and the allow list are skipped', () => {
  assert.equal(findEmails(`to: ${FAKE.email}`).length, 1);
  assert.deepEqual(findEmails('ops@example.com a@b.test x@y.invalid'), []);
  assert.deepEqual(findEmails(`to: ${FAKE.email}`, { emailDomains: ['acme-corp.io'] }), []);
  assert.deepEqual(findEmails(`to: ${FAKE.email}`, { emails: [FAKE.email.toUpperCase()] }), []);
  assert.equal(maskPii(`to: ${FAKE.email}, auth ${FAKE.bearer}`), 'to: <email>, auth Bearer <masked, 20 chars>');
  assert.equal(redact('getInvoice.results.data.items'), 'getInvoice.results.data.items');
  assert.equal(redact('aB3dE5fG7hJ9kL1mN3pQ5rS7', { heuristic: true }), '<redacted>');
});

// ---------------------------------------------------------------- check integration

const sample = () => readFileSync(SAMPLE, 'utf8');
const issuesOf = (src, code) => check(parseModel(src, 'x.yaml')).issues.filter((i) => i.code === code);
const block = (text, indent) => `|\n${text.split('\n').map((l) => ' '.repeat(indent) + l).join('\n')}`;

test('check: a PEM private key in a connection input is an error (was missed by the old heuristic)', () => {
  const src = sample().replace('value: SUPER_SECRET_VALUE', `value: ${block(FAKE.pem, 10)}`);
  const issues = issuesOf(src, 'possible-secret');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].level, 'error');
  assert.deepEqual(issues[0].target, { configVar: 'Acme Connection' });
  assert.ok(!issues[0].message.includes(BODY));
});

test('check: credential-named connection inputs with a literal value are errors', () => {
  const src = sample().replace('value: SUPER_SECRET_VALUE', 'value: hunter2hunter');
  assert.match(issuesOf(src, 'possible-secret')[0].message, /credential-field/);
});

test('check: secrets in step inputs and code, emails in defaults', () => {
  let src = sample().replace('return { data: { lines: body.data.lines, mapping } };', `const apiKey = \\"${j('k7Q2v9XwLm3Np8Rt')}\\";\\n  return { data: { lines: body.data.lines, mapping } };`);
  src = src.replace('defaultValue: unused@example.com', `defaultValue: ${FAKE.email}`);
  const secrets = issuesOf(src, 'possible-secret');
  assert.equal(secrets.length, 1);
  assert.match(secrets[0].where, /getOrderLines/);
  const pii = issuesOf(src, 'possible-pii');
  assert.equal(pii.length, 1);
  assert.equal(pii[0].level, 'warning');
  assert.deepEqual(pii[0].target, { configVar: 'Unused Setting' });
  assert.ok(!pii[0].message.includes(FAKE.email));
});

test('check: unsafe component keys are errors (they would become file paths)', () => {
  const src = sample().replace('key: acme\n', 'key: ../../../AGENTS\n');
  const issues = issuesOf(src, 'invalid-component-key');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].level, 'error');
});

test('parseModel keeps the alias expansion limit (billion laughs)', () => {
  const lol = ['a: &a ["x","x","x","x","x","x","x","x","x","x"]'];
  for (let i = 1; i < 9; i++) lol.push(`${'b'.repeat(i)}: &${'b'.repeat(i)} [${Array(10).fill(i === 1 ? '*a' : `*${'b'.repeat(i - 1)}`).join(',')}]`);
  const started = Date.now();
  assert.throws(() => parseModel(lol.join('\n')), /alias/i);
  assert.ok(Date.now() - started < 2000);
});
