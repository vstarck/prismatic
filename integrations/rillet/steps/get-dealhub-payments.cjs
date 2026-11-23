// Code step "Get DealHub Payments" (flow "Update Invoice Payments").
// DealHub's payments on the invoice (POST /prismatic/getPaymentsByInvoiceInternalId; DealHub's invoice internal id is
// the Rillet invoice id). paymentInternalId is the ERP payment id DealHub stored: the Rillet payment id for payments
// this flow synced; null for payments recorded in DealHub itself.
// Returns { payments: [{ id, paymentInternalId, amount }] }. Throws on any non-2xx (status only, no body).
const { createHmac } = require("crypto");

module.exports = async ({ configVars }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const response = await signedRequest(configVars["Dealhub Billy Connection"], "/prismatic/getPaymentsByInvoiceInternalId", {
    invoiceInternalId: invoiceId,
  });
  if (!response.ok) throw new Error(`DealHub getPaymentsByInvoiceInternalId failed: HTTP ${response.status}`);
  const payments = await response.json().catch(() => null);
  if (!Array.isArray(payments)) throw new Error("DealHub getPaymentsByInvoiceInternalId failed: unexpected response");

  return {
    data: {
      payments: payments.map((p) => ({
        id: p.id,
        paymentInternalId: typeof p.paymentInternalId === "string" && p.paymentInternalId !== "" ? p.paymentInternalId : null,
        amount: Number(p.amount),
      })),
    },
  };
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
