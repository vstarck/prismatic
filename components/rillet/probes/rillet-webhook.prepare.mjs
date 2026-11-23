// Probe prepare hook for trigger.rilletWebhook (tools/builder README, Probe files). Runs inside the probe child:
// "{{NOW}}" becomes the current ISO timestamp, then "{{SIGN}}" becomes Rillet's signature (docs/apps/rillet.md,
// Webhooks), keyed by the Base64-decoded Webhook Token, which the probe sets to its canary credential.
import { createHmac } from 'node:crypto';

export default ({ payload, connectionFields }) => {
  const headers = { ...payload.headers };
  if (headers['X-Rillet-Timestamp'] === '{{NOW}}') headers['X-Rillet-Timestamp'] = new Date().toISOString();
  if (headers['X-Rillet-Signature'] === '{{SIGN}}') {
    const prefix = ['X-Rillet-Timestamp', 'X-Rillet-Id', 'X-Rillet-Entity', 'X-Rillet-Event'].map((h) => headers[h]).join('.');
    headers['X-Rillet-Signature'] = createHmac('sha256', Buffer.from(connectionFields.webhookToken, 'base64'))
      .update(`${prefix}.`)
      .update(String(payload.rawBody.data))
      .digest('base64');
  }
  return { ...payload, headers };
};
