// paymentInternalId is the ERP payment id DealHub stored: the Rillet payment id for payments this flow synced, empty
// for payments recorded in DealHub itself.
const crypto = require("crypto");

// Signed as DealHub's ERP payment endpoints expect (same as Xero): hex HMAC-SHA256 of `timestamp.tenantId.body`.
function buildHmacHeaders({ body, secret, timestamp, tenantId }) {
  const signature = crypto.createHmac("sha256", secret).update(`${timestamp}.${tenantId}.${body}`).digest("hex");
  return {
    "Content-Type": "application/json",
    "X-Prismatic-Tenant-Id": tenantId,
    "X-Prismatic-Timestamp": timestamp,
    "X-Prismatic-Signature": signature,
  };
}

module.exports = async ({ logger, configVars }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const connection = configVars["Dealhub Billy Connection"]?.fields ?? {};

  const missingField = ["baseUrl", "secretKey", "tenantId"].find((field) => !connection[field]);
  if (missingField) throw new Error(`Dealhub Billy Connection lacks ${missingField}`);
  const { baseUrl, secretKey, tenantId } = connection;

  const body = JSON.stringify({ invoiceInternalId: invoiceId });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const path = "/prismatic/getPaymentsByInvoiceInternalId";
  const url = `${baseUrl.replace(/\/+$/, "")}${path}?tenantId=${encodeURIComponent(tenantId)}`;

  const response = await fetch(url, {
    method: "POST",
    headers: buildHmacHeaders({ body, secret: secretKey, timestamp, tenantId }),
    body,
  });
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
