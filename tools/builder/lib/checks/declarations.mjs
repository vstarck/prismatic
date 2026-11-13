import { SECRET_NAME, findSecrets, findPii } from '../../../core/secrets.mjs';

const KINDS = [['actions', 'action'], ['dataSources', 'dataSource'], ['triggers', 'trigger']];

/** Every item with its id, connections first. @returns {{ id: string, item: object }[]} */
function items(ship) {
  const out = (ship.connections ?? []).map((c) => ({ id: `connection:${c.key}`, item: c }));
  for (const [field, prefix] of KINDS) {
    for (const [k, item] of Object.entries(ship[field] ?? {})) out.push({ id: `${prefix}:${k}`, item });
  }
  return out;
}

/**
 * Secret-named inputs must be typed `password` (or `connection`).
 * @param {object} ship DefinitionSnapshot
 * @returns {import('../types.mjs').Finding[]}
 */
export function checkDeclarations(ship) {
  const findings = [];
  for (const { id, item } of items(ship)) {
    for (const i of item.inputs ?? []) {
      if (i.type === 'password' || i.type === 'connection') continue;
      if (SECRET_NAME.test(i.key ?? '') || SECRET_NAME.test(i.label ?? '')) {
        findings.push({
          stage: 'visibility',
          rule: 'secret-not-password',
          message: `input looks like a credential but has type "${i.type}"; use "password"`,
          item: `${id}.input:${i.key}`,
        });
      }
    }
  }
  return findings;
}

function scan(text, allow, item, findings) {
  for (const h of findSecrets(text)) {
    findings.push({ stage: 'visibility', rule: 'metadata-secret', message: `published metadata holds a credential (${h.rule})`, item });
  }
  for (const h of findPii(text, allow)) {
    findings.push({ stage: 'visibility', rule: 'metadata-pii', message: `published metadata holds personal data (${h.rule})`, item });
  }
}

/**
 * Scan what gets published (display, input label/comments/default, example payloads).
 * @param {object} ship DefinitionSnapshot
 * @param {object} allow allow-list (tools/secrets/allow.json format)
 * @returns {import('../types.mjs').Finding[]}
 */
export function checkMetadata(ship, allow) {
  const findings = [];
  for (const { id, item } of items(ship)) {
    scan(JSON.stringify({ display: item.display, label: item.label, comments: item.comments, examplePayload: item.examplePayload }), allow, id, findings);
    for (const i of item.inputs ?? []) {
      scan(JSON.stringify({ label: i.label, comments: i.comments, default: i.default }), allow, `${id}.input:${i.key}`, findings);
    }
  }
  return findings;
}
