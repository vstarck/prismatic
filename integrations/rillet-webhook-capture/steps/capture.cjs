// Scratch (arc 0007 spike): records what one Rillet webhook delivery looks like in Prismatic, and which signature
// recipe matches it. Never throws: a capture that fails the check is still a capture.
// Signature per Rillet's guide: Base64 HMAC-SHA256 over `timestamp.id.entity.event.body`, keyed by the webhook token.
// Unsettled (docs/apps/rillet.md, Discrepancies): the token used as is or Base64-decoded; the raw body or Prismatic's
// parsed one. All four are tried; the step returns only which one matched, never the token or a computed signature.
const crypto = require('crypto');

const RILLET_HEADERS = ['x-rillet-entity', 'x-rillet-event', 'x-rillet-id', 'x-rillet-timestamp'];

// rawBody.data may arrive as a Buffer, a serialized Buffer ({ type: 'Buffer', data: [...] }) or a string.
const readRaw = (raw) => {
  const data = raw && raw.data;
  if (Buffer.isBuffer(data)) return { kind: 'buffer', text: data.toString('utf8') };
  if (data && data.type === 'Buffer' && Array.isArray(data.data)) return { kind: 'serialized-buffer', text: Buffer.from(data.data).toString('utf8') };
  if (typeof data === 'string') return { kind: 'string', text: data };
  return { kind: data === undefined ? 'missing' : typeof data, text: null };
};

const sameBytes = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);

module.exports = async ({ logger, configVars, webhookUrls, flow, instance }, stepResults) => {
  const trigger = stepResults.rilletWebhookTrigger.results;

  const headers = {};
  for (const [name, val] of Object.entries(trigger.headers || {})) headers[name.toLowerCase()] = val;
  const rillet = {};
  for (const name of RILLET_HEADERS) rillet[name] = headers[name] === undefined ? null : String(headers[name]);

  const signatures = String(headers['x-rillet-signature'] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const raw = readRaw(trigger.rawBody);
  const parsed = trigger.body ? trigger.body.data : undefined;
  const reserialized = parsed === undefined ? null : JSON.stringify(parsed);
  const bodies = { raw: raw.text, reserialized };

  const token = String(configVars['Rillet Webhook Token'] || '');
  const keys = token ? { token: Buffer.from(token, 'utf8'), base64Decoded: Buffer.from(token, 'base64') } : {};

  const prefix = [rillet['x-rillet-timestamp'], rillet['x-rillet-id'], rillet['x-rillet-entity'], rillet['x-rillet-event']].join('.');
  const matches = [];
  for (const [keyName, key] of Object.entries(keys)) {
    for (const [bodyName, body] of Object.entries(bodies)) {
      if (body === null) continue;
      const digest = crypto.createHmac('sha256', key).update(`${prefix}.${body}`).digest();
      for (const [encoding, expected] of [['base64', digest.toString('base64')], ['hex', digest.toString('hex')]]) {
        if (signatures.some((sig) => sameBytes(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8')))) {
          matches.push(`${keyName}/${bodyName}/${encoding}`);
        }
      }
    }
  }

  const ts = rillet['x-rillet-timestamp'];
  const tsNumber = Number(ts);
  const now = Date.now();
  const timestamp = {
    value: ts,
    ageIfSeconds: Number.isFinite(tsNumber) ? Math.round(now / 1000 - tsNumber) : null,
    ageIfMilliseconds: Number.isFinite(tsNumber) ? Math.round((now - tsNumber) / 1000) : null,
    ageIfIso: ts && !Number.isFinite(tsNumber) && !Number.isNaN(Date.parse(ts)) ? Math.round((now - Date.parse(ts)) / 1000) : null,
  };

  const object = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  const body = {
    type: Array.isArray(parsed) ? 'array' : typeof parsed,
    keys: object ? Object.keys(object).sort() : null,
    id: object ? object.id ?? null : null,
    status: object ? object.status ?? null : null,
    amountDue: object ? object.amount_due ?? null : null,
    externalReferences: object && Array.isArray(object.external_references) ? object.external_references : null,
  };

  const capture = {
    headerNames: Object.keys(trigger.headers || {}).sort(),
    rillet,
    signature: { count: signatures.length, lengths: signatures.map((s) => s.length) },
    rawBody: { kind: raw.kind, length: raw.text === null ? null : raw.text.length, equalsReserialized: raw.text === null ? null : raw.text === reserialized },
    verification: { tokenSet: Boolean(token), matches },
    timestamp,
    body,
    webhookUrl: webhookUrls && flow ? webhookUrls[flow.name] ?? null : null,
    instanceId: instance ? instance.id ?? null : null,
  };

  logger.info(`Rillet webhook ${rillet['x-rillet-entity']}/${rillet['x-rillet-event']} ${rillet['x-rillet-id']}: matches ${matches.join(', ') || 'none'}`);
  return { data: capture };
};
