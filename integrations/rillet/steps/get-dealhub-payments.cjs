// paymentInternalId is the ERP payment id DealHub stored: the Rillet payment id for payments this flow synced, empty
// for payments recorded in DealHub itself.
const crypto = require("crypto");

module.exports = async ({ logger, configVars }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const connection = configVars["Dealhub Billy Connection"]?.fields ?? {};
  const missingField = ["baseUrl", "secretKey", "tenantId"].find((field) => !connection[field]);
  if (missingField) throw new Error(`Dealhub Billy Connection lacks ${missingField}`);

  const response = await postDealhub(connection, "getPaymentsByInvoiceInternalId", { invoiceInternalId: invoiceId });
  if (!response.ok) throw new Error(`DealHub getPaymentsByInvoiceInternalId failed: HTTP ${response.status}`);
  const payments = await response.json().catch(() => null);
  if (!Array.isArray(payments)) throw new Error("DealHub getPaymentsByInvoiceInternalId failed: unexpected response");

  logger.info(`Retrieved ${payments.length} DealHub payment(s) for invoice ${invoiceId}`);
  return {
    data: {
      payments: payments.map((p) => ({
        id: p.id,
        paymentInternalId: typeof p.paymentInternalId === "string" && p.paymentInternalId ? p.paymentInternalId : null,
        amount: Number(p.amount),
      })),
    },
  };
};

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
