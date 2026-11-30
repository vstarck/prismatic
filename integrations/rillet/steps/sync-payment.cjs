// Posts one missing Rillet payment to DealHub. Never throws: "Build Response" fails the run at the end. Unlike Xero, a
// failure never deletes the ERP payment. DealHub's payments are re-read first: invoice_balance = Rillet total minus
// DealHub's payments right now (no balance endpoint), whatever happened to earlier payments in this run.
const crypto = require("crypto");

const DECIMAL = /^-?\d+(\.\d+)?$/;

// Exact sum of decimal strings: "0.10" + "0.20" = 0.3, where floats give 0.30000000000000004.
function addDecimals(values) {
  const scale = Math.max(...values.map((v) => v.split(".")[1]?.length ?? 0));
  let total = 0n;
  for (const v of values) {
    const [whole, fraction = ""] = v.replace("-", "").split(".");
    const units = BigInt(whole + fraction.padEnd(scale, "0"));
    total += v.startsWith("-") ? -units : units;
  }
  const sign = total < 0n ? "-" : "";
  const digits = (total < 0n ? -total : total).toString().padStart(scale + 1, "0");
  return Number(scale ? `${sign}${digits.slice(0, -scale)}.${digits.slice(-scale)}` : `${sign}${digits}`);
}

const negate = (v) => (v.startsWith("-") ? v.slice(1) : `-${v}`);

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
  const post = (path, body) =>
    fetch(`${baseUrl.replace(/\/+$/, "")}/prismatic/${path}?tenantId=${encodeURIComponent(tenantId)}`, {
      method: "POST",
      headers: buildHmacHeaders({ body, secret: secretKey, timestamp: Math.floor(Date.now() / 1000).toString(), tenantId }),
      body,
    });

  const read = "getPaymentsByInvoiceInternalId";
  let listed;
  try {
    listed = await post(read, JSON.stringify({ invoiceInternalId: invoiceId }));
  } catch {
    return fail("dealhub_unreachable", `${read}: network error`);
  }
  if (!listed.ok) return fail(`dealhub_http_${listed.status}`, `${read}: HTTP ${listed.status}`);
  const dealhubPayments = await listed.json().catch(() => null);
  if (!Array.isArray(dealhubPayments)) return fail("dealhub_bad_payments", `${read}: unexpected response`);

  const known = dealhubPayments.find((d) => d?.paymentInternalId === payment.id);
  if (known) {
    logger.info(`Rillet payment ${payment.id} is already in DealHub (${known.id}): not sent again`);
    return { data: { shouldContinue: true, reason: null, paymentId: payment.id } };
  }
  const amounts = [];
  for (const d of dealhubPayments) {
    const amount = String(d?.amount);
    if (!Number.isFinite(Number(d?.amount)) || !DECIMAL.test(amount)) {
      return fail("dealhub_bad_payments", `DealHub payment ${d?.id} has a malformed amount`);
    }
    amounts.push(amount);
  }
  const invoiceBalance = addDecimals([String(stepResults.checkInvoice.results.total), ...amounts.map(negate)]);
  // TARGET Q22 (interim): one DealHub bank account (BANK-…) for every payment. Empty: none sent, as Xero.
  const bankAccountId = (configVars["DealHub Bank Account Id"] ?? "").trim();

  const body = JSON.stringify({
    invoiceInternalId: invoiceId,
    ...(bankAccountId && { payment_bank_account_id: bankAccountId }),
    externalId: payment.id,
    internalId: payment.id,
    amount: Number(payment.amount),
    invoice_balance: invoiceBalance,
    currency: payment.currency,
    // Rillet gives a date only; noon UTC shows the same day in DealHub from UTC-11 to UTC+11.
    payment_date: `${payment.date}T12:00:00Z`,
    payment_type: "EXTERNAL",
    note: `Imported from Rillet payment ${payment.id}`,
  });

  let response;
  try {
    response = await post("syncPayment", body);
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
