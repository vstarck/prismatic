// Posts one missing Rillet payment to DealHub. Never throws, so one failure doesn't stop the others: "Build Response"
// fails the run at the end. Unlike Xero, a failure never deletes the payment on the ERP side.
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
  const payment = stepResults.loopOverItems.currentItem;
  const connection = configVars["Dealhub Billy Connection"]?.fields ?? {};

  const fail = (reason, detail) => {
    logger.error(`syncPayment failed for Rillet payment ${payment.id}: ${detail}`);
    return { data: { shouldContinue: false, reason, paymentId: payment.id } };
  };

  const missingField = ["baseUrl", "secretKey", "tenantId"].find((field) => !connection[field]);
  if (missingField) return fail("billy_connection_incomplete", `Dealhub Billy Connection lacks ${missingField}`);
  const { baseUrl, secretKey, tenantId } = connection;
  if (!payment.bankAccountId) {
    return fail("bank_account_not_found", `no Rillet bank account with account_code ${payment.accountCode}`);
  }

  const body = JSON.stringify({
    invoiceInternalId: invoiceId,
    // Trial until DealHub answers TARGET Q22: Rillet's bank account id, as Xero once sent Xero's (commented out there).
    payment_bank_account_id: payment.bankAccountId,
    externalId: payment.id,
    internalId: payment.id,
    amount: Number(payment.amount),
    invoice_balance: payment.invoiceBalance,
    currency: payment.currency,
    // Rillet gives a date only; noon UTC shows the same day in DealHub from UTC-11 to UTC+11.
    payment_date: `${payment.date}T12:00:00Z`,
    payment_type: "EXTERNAL",
    note: `Imported from Rillet payment ${payment.id}`,
  });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const url = `${baseUrl.replace(/\/+$/, "")}/prismatic/syncPayment?tenantId=${encodeURIComponent(tenantId)}`;

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: buildHmacHeaders({ body, secret: secretKey, timestamp, tenantId }),
      body,
    });
  } catch {
    return fail("dealhub_unreachable", "network error");
  }
  if (!response.ok) {
    // DealHub's error body is { code, message }: log the message only, never the rest of the body.
    const { message } = await response.json().catch(() => ({}));
    const detail = typeof message === "string" && message ? `: ${message.slice(0, 200)}` : "";
    return fail(`dealhub_http_${response.status}`, `HTTP ${response.status}${detail}`);
  }

  logger.info(`Synced Rillet payment ${payment.id} to DealHub invoice ${invoiceId}`);
  return { data: { shouldContinue: true, reason: null, paymentId: payment.id } };
};
