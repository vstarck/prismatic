import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { OUT_FILE, render } from './build-yaml.mjs';

const stepFile = (name) => readFileSync(new URL(`./steps/${name}`, import.meta.url), 'utf8');

test('rillet.yml is up to date with build-yaml.mjs and steps/', () => {
  assert.equal(readFileSync(OUT_FILE, 'utf8'), render(), 'run: node integrations/rillet/build-yaml.mjs --write');
});

test('code steps carry the tested step files unchanged', () => {
  const doc = parse(render());
  const codeOf = (flow, name) => {
    const find = (steps) => {
      for (const s of steps) {
        if (s.name === name) return s.inputs.code.value;
        for (const b of s.branches ?? []) {
          const hit = find(b.steps);
          if (hit) return hit;
        }
      }
    };
    return find(doc.flows.find((f) => f.name === flow).steps);
  };
  assert.equal(codeOf('Create Account Rillet', 'Get Account Input'), stepFile('get-account-input.cjs'));
  assert.equal(codeOf('Create Account Rillet', 'Build Customer'), stepFile('build-customer.cjs'));
  assert.equal(codeOf('Create Account Rillet', 'Build Account Response'), stepFile('build-account-response.cjs'));
  assert.equal(codeOf('Invoice Posted', 'Get Invoice Payload'), stepFile('get-invoice-payload.cjs'));
  assert.equal(codeOf('Invoice Posted', 'Build Invoice'), stepFile('build-invoice.cjs'));
  assert.equal(codeOf('Invoice Posted', 'Build Invoice Response'), stepFile('build-invoice-response.cjs'));
  assert.equal(codeOf('Dealhub Callback', 'Parse Callback'), stepFile('parse-callback.cjs'));
});

// Prismatic parses YAML 1.1, where an unquoted Yes/No/On/Off is a boolean (validate-yaml: "name: 'True' is not a str").
test('branch names stay strings under YAML 1.1', () => {
  const doc = parse(render(), { version: '1.1' });
  const names = doc.flows.flatMap((f) => f.steps.flatMap((s) => [
    ...(s.branches ?? []).map((b) => b.name),
    ...(s.inputs.conditions?.value ?? []).map((c) => c.name),
  ]));
  assert.deepEqual(names, ['Yes', 'Else', 'Yes', 'Yes', 'Else', 'Yes']);
});

// A re-sent event for an invoice held for approval must not create a second proposal (TARGET §4).
test('Create Invoice uses the key derived from the DealHub invoice id as idempotency key', () => {
  const doc = parse(render());
  const exists = doc.flows[0].steps.find((s) => s.name === 'Invoice Exists');
  const create = exists.branches.find((b) => b.name === 'Else').steps.find((s) => s.name === 'Create Invoice');
  assert.deepEqual(create.inputs.idempotencyKey, { type: 'reference', value: 'getInvoicePayload.results.idempotencyKey' });
});

test('flows match the router contract', () => {
  const doc = parse(render());
  assert.deepEqual(doc.flows.map((f) => [f.name, f.isSynchronous, f.endpointSecurityType]), [
    ['Invoice Posted', false, 'customer_optional'],
    ['Create Account Rillet', true, 'customer_optional'],
    ['Dealhub Callback', false, 'customer_optional'],
  ]);
  assert.equal(doc.endpointType, 'flow_specific');
  // The router reads the last step's results: Invoice Posted must end on its response.
  const invoice = doc.flows[0].steps;
  assert.equal(invoice.at(-1).name, 'Return Invoice Response');
});
