// Probe prepare hook for trigger.probeSigned: replaces "{{SIGN}}" with the hex HMAC of the raw body, keyed by the
// connection's apiKey (the probe's canary credential).
import { createHmac } from 'node:crypto';

export default ({ payload, connectionFields }) => {
  if (payload.headers?.['x-acme-signature'] !== '{{SIGN}}') return payload;
  const signature = createHmac('sha256', connectionFields.apiKey).update(String(payload.rawBody.data)).digest('hex');
  return { ...payload, headers: { ...payload.headers, 'x-acme-signature': signature } };
};
