// Code step "Sync Payment" (flow "Update Invoice Payments", inside "Loop Over Items").
// Posts one payment built by "Get Missing Payments" to DealHub (POST /prismatic/syncPayment), as is.
// Returns { ok, paymentId, error }. Never throws, so one failure doesn't stop the other payments; "Build Response"
// fails the run at the end. A failure never touches the Rillet payment (no delete-on-failure, unlike Xero).
const { createHmac } = require("crypto");

module.exports = async ({ logger, configVars }, stepResults) => {
  const payment = stepResults.loopOverItems.currentItem;
  let error = null;
  try {
    const response = await signedRequest(configVars["Dealhub Billy Connection"], "/prismatic/syncPayment", payment);
    if (!response.ok) error = `HTTP ${response.status}`;
  } catch (e) {
    error = String(e && e.message).startsWith("Dealhub Billy Connection") ? e.message : "network error";
  }
  if (error) logger.error(`syncPayment failed for Rillet payment ${payment.internalId}: ${error}`);

  return { data: { ok: error === null, paymentId: payment.internalId, error } };
};

// DealHub endpoints for ERP payments, signed as Xero does (docs/apps/dealhub-billy.md): hex HMAC-SHA256(secretKey,
// `timestamp.tenantId.body`), timestamp in Unix seconds. Same helper in get-dealhub-payments.cjs and sync-payment.cjs
// (code steps cannot share modules). Never logs the secret, the signature or a body.
async function signedRequest(connection, path, payload) {
  const fields = (connection && connection.fields) || {};
  for (const f of ["baseUrl", "secretKey", "tenantId"]) if (!fields[f]) throw new Error(`Dealhub Billy Connection lacks ${f}`);
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", fields.secretKey).update(`${timestamp}.${fields.tenantId}.${body}`).digest("hex");
  const url = `${fields.baseUrl.replace(/\/+$/, "")}${path}?tenantId=${encodeURIComponent(fields.tenantId)}`;
  const headers = {
    "Content-Type": "application/json",
    "X-Prismatic-Tenant-Id": fields.tenantId,
    "X-Prismatic-Timestamp": timestamp,
    "X-Prismatic-Signature": signature,
  };
  return fetch(url, { method: "POST", headers, body });
}
