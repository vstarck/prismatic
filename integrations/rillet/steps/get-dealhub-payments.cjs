// paymentInternalId is the ERP payment id DealHub stored: the Rillet payment id for payments this flow synced, empty
// for payments recorded in DealHub itself. DealHub answers 400 for an invoice it doesn't know (2026-12-07): a Rillet-only
// invoice, or one whose callback hasn't reached DealHub yet. That run stops quietly ("DealHub Knows Invoice").
const crypto = require("crypto");

module.exports = async ({ logger, configVars }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const connection = configVars["Dealhub Billy Connection"]?.fields ?? {};
  const missingField = ["baseUrl", "secretKey", "tenantId"].find((field) => !connection[field]);
  if (missingField) throw new Error(`Dealhub Billy Connection lacks ${missingField}`);

  const response = await postDealhub(connection, "getPaymentsByInvoiceInternalId", { invoiceInternalId: invoiceId });
  if (response.status === 400) {
    logger.warn(
      `DealHub does not know Rillet invoice ${invoiceId} (${await httpError(response)}). Skipped: a Rillet-only invoice, ` +
        "or one DealHub has not linked yet (its next payment syncs it).",
    );
    return { data: { shouldContinue: false, reason: "invoice_unknown_to_dealhub", invoiceId, payments: [] } };
  }
  if (!response.ok) throw new Error(`DealHub getPaymentsByInvoiceInternalId failed: ${await httpError(response)}`);
  const payments = await response.json().catch(() => null);
  if (!Array.isArray(payments)) throw new Error("DealHub getPaymentsByInvoiceInternalId failed: unexpected response");

  logger.info(`Retrieved ${payments.length} DealHub payment(s) for invoice ${invoiceId}`);
  return {
    data: {
      shouldContinue: true,
      reason: null,
      payments: payments.map((p) => ({
        id: p.id,
        paymentInternalId: typeof p.paymentInternalId === "string" && p.paymentInternalId ? p.paymentInternalId : null,
        amount: Number(p.amount),
      })),
    },
  };
};

// "HTTP <status>", plus DealHub's message when its error body is { code, message }: never the rest of the body, which
// can hold tenant data. Same rule as Sync Payment.
async function httpError(response) {
  const { message } = await response.json().catch(() => ({}));
  const detail = typeof message === "string" && message ? `: ${message.slice(0, 200)}` : "";
  return `HTTP ${response.status}${detail}`;
}

// POST to DealHub's /prismatic/<path>, signed as its ERP payment endpoints expect (same as Xero): hex HMAC-SHA256 of
// `timestamp.tenantId.body`. Resolves to the fetch Response; rejects on a network error.
function postDealhub({ baseUrl, secretKey, tenantId }, path, payload) {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = crypto.createHmac("sha256", secretKey).update(`${timestamp}.${tenantId}.${body}`).digest("hex");
  return fetch(`${baseUrl.replace(/\/+$/, "")}/prismatic/${path}?tenantId=${encodeURIComponent(tenantId)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Prismatic-Tenant-Id": tenantId,
      "X-Prismatic-Timestamp": timestamp,
      "X-Prismatic-Signature": signature,
    },
    body,
  });
}
