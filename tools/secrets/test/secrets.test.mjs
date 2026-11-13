import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../secrets.mjs';

// Fake values assembled at runtime so this file passes the scan itself.
const TOKEN = ['Bear', 'er ', 'k7Q2v9XwLm3Np8Rt5Yz1'].join('');
const EMAIL = ['jane.doe', '@', 'acme-corp.io'].join('');

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'secrets-scan-'));
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe' });
  git('init', '-q');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  mkdirSync(join(dir, 'tools', 'secrets'), { recursive: true });
  writeFileSync(join(dir, 'README.md'), 'clean\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return { dir, git };
}

const scan = (dir, ...args) => run([...args, '--repo', dir]);

test('--staged blocks a staged credential and never prints it', () => {
  const { dir, git } = repo();
  writeFileSync(join(dir, 'notes.md'), `call it with\nAuthorization: ${TOKEN}\n`);
  git('add', 'notes.md');
  const res = scan(dir, '--staged');
  assert.equal(res.code, 1);
  assert.match(res.text, /notes\.md:2 {2}possible credential: auth-header/);
  assert.ok(!res.text.includes('k7Q2v9XwLm3Np8Rt5Yz1'));
});

test('--staged passes clean changes; the allow marker and allow.json silence false positives', () => {
  const { dir, git } = repo();
  writeFileSync(join(dir, 'a.md'), `docs example: ${TOKEN} (secret-scan: allow)\nowner: ops@example.com\n`);
  writeFileSync(join(dir, 'b.md'), `contact ${EMAIL}\n`);
  writeFileSync(join(dir, 'tools', 'secrets', 'allow.json'), JSON.stringify({ emailDomains: ['acme-corp.io'] }));
  git('add', '.');
  assert.equal(scan(dir, '--staged').code, 0);
});

test('emails in exports are findings (personal data)', () => {
  const { dir, git } = repo();
  writeFileSync(join(dir, 'x.yaml'), `requiredConfigVars:\n  - key: Recipients\n    dataType: string\n    defaultValue: '["${EMAIL}"]'\n`);
  git('add', '.');
  const res = JSON.parse(scan(dir, '--staged', '--json').text);
  assert.deepEqual(res.findings.map((f) => [f.file, f.rule, f.level]), [['x.yaml', 'email', 'pii']]);
});

test('phone numbers, IBANs and webhook URLs are findings, reported by kind without the value', () => {
  const { dir, git } = repo();
  const phone = ['+1 415 ', '830 2741'].join('');
  const iban = ['DE44 5001 ', '0517 5407 3249 31'].join('');
  const hook = ['https://hooks.prismatic.io/trigger/', 'SW5zdGFuY2VGbG93Q29uZmlnOjNmMmI5YzFl'].join('');
  writeFileSync(join(dir, 'c.md'), `phone ${phone}\niban ${iban}\nhook ${hook}\n`);
  git('add', '.');
  const json = JSON.parse(scan(dir, '--staged', '--json').text);
  assert.deepEqual(json.findings.map((f) => [f.line, f.rule, f.level]).sort(), [[1, 'phone', 'pii'], [2, 'iban', 'pii'], [3, 'webhook-url', 'secret']]);
  const res = scan(dir, '--staged');
  assert.equal(res.code, 1);
  assert.match(res.text, /c\.md:1 {2}phone number \(personal data\)/);
  assert.match(res.text, /c\.md:2 {2}IBAN \(personal data\)/);
  assert.match(res.text, /c\.md:3 {2}possible credential: webhook-url/);
  for (const v of [phone, iban, 'SW5zdGFuY2VGbG93']) assert.ok(!res.text.includes(v), v);
});

test('exports: credential-looking connection inputs are caught even without a known format', () => {
  const { dir, git } = repo();
  const yaml = ['requiredConfigVars:', '  - key: Conn', '    dataType: connection', '    inputs:', '      apiKey:', '        type: value', '        value: aB3dE5fG7hJ9kL1mN3pQ5rS7', ''].join('\n');
  writeFileSync(join(dir, 'x.yaml'), yaml);
  git('add', '.');
  const res = JSON.parse(scan(dir, '--staged', '--json').text);
  assert.ok(res.findings.some((f) => f.rule === 'credential-field' || f.rule === 'high-entropy'));
});

test('--history finds a credential that was committed and later removed', () => {
  const { dir, git } = repo();
  writeFileSync(join(dir, 'leak.md'), `${TOKEN}\n`);
  git('add', '.');
  git('commit', '-q', '-m', 'oops');
  writeFileSync(join(dir, 'leak.md'), 'fixed\n');
  git('commit', '-qam', 'fix');
  assert.equal(scan(dir).code, 0); // working tree is clean now
  const res = scan(dir, '--history');
  assert.equal(res.code, 1);
  assert.match(res.text, /leak\.md \(blob [0-9a-f]{10}\):1/);
});

test('usage errors exit 2', () => {
  assert.equal(run(['--bogus']).code, 2);
  assert.equal(run(['--staged', '--history']).code, 2);
});
