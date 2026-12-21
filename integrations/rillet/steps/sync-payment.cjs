// Posts one missing Rillet payment to DealHub. Never throws: "Build Response" fails the run at the end. Unlike Xero, a
// failure never deletes the ERP payment. DealHub's payments are re-read first: invoice_balance = Rillet total minus
// DealHub's payments right now (no balance endpoint), whatever happened to earlier payments in this run.
const crypto = require("crypto");

const DECIMAL = /^-?\d+(\.\d+)?$/;

module.exports = async ({ logger, configVars }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const payment = stepResults.loopOverItems.currentItem;
  const connection = configVars["Dealhub Billy Connection"]?.fields ?? {};

  const fail = (reason, detail) => {
    logger.error(`syncPayment failed for Rillet payment ${payment.id}: ${detail}`);
    return { data: { shouldContinue: false, reason, paymentId: payment.id } };
  };
  const synced = { data: { shouldContinue: true, reason: null, paymentId: payment.id } };

  const missingField = ["baseUrl", "secretKey", "tenantId"].find((field) => !connection[field]);
  if (missingField) return fail("billy_connection_incomplete", `Dealhub Billy Connection lacks ${missingField}`);
  const { bankAccountId, reason, error } = bankAccountFor(configVars, stepResults.checkInvoice.results.subsidiaryId);
  if (error) return fail(reason, error);
  const post = (path, payload) => postDealhub(connection, path, payload).catch(() => null); // null: network error

  const read = "getPaymentsByInvoiceInternalId";
  const listed = await post(read, { invoiceInternalId: invoiceId });
  if (!listed) return fail("dealhub_unreachable", `${read}: network error`);
  if (!listed.ok) return fail(`dealhub_http_${listed.status}`, `${read}: HTTP ${listed.status}`);
  const dealhubPayments = await listed.json().catch(() => null);
  if (!Array.isArray(dealhubPayments)) return fail("dealhub_bad_payments", `${read}: unexpected response`);

  const known = dealhubPayments.find((d) => d?.paymentInternalId === payment.id);
  if (known) {
    logger.info(`Rillet payment ${payment.id} is already in DealHub (${known.id}): not sent again`);
    return synced;
  }
  const malformed = dealhubPayments.filter((d) => !DECIMAL.test(String(d?.amount)));
  if (malformed.length) {
    return fail("dealhub_bad_payments", `DealHub payment ${malformed[0]?.id} has a malformed amount`);
  }
  const total = String(stepResults.checkInvoice.results.total);
  const invoiceBalance = subtract(total, dealhubPayments.map((d) => String(d.amount)));

  const body = {
    invoiceInternalId: invoiceId,
    payment_bank_account_id: bankAccountId || undefined, // undefined: left out of the JSON
    externalId: payment.id,
    internalId: payment.id,
    amount: Number(payment.amount),
    invoice_balance: invoiceBalance,
    currency: payment.currency,
    payment_date: paymentDate(payment.date),
    payment_type: "EXTERNAL",
    note: `Imported from Rillet payment ${payment.id}`,
  };

  const response = await post("syncPayment", body);
  if (!response) return fail("dealhub_unreachable", "network error");
  if (!response.ok) {
    // DealHub's error body is { code, message }: log the message only, never the rest of the body.
    const { message } = await response.json().catch(() => ({}));
    const detail = typeof message === "string" && message ? `: ${message.slice(0, 200)}` : "";
    return fail(`dealhub_http_${response.status}`, `HTTP ${response.status}${detail}`);
  }

  logger.info(`Synced Rillet payment ${payment.id} to DealHub invoice ${invoiceId}`);
  return synced;
};

// The DealHub bank account (BANK-…) for the invoice's Rillet subsidiary: DealHub refuses one of another entity.
// Temporary (design 2026-12-07, until DealHub's "bank account required" flag is off): the subsidiary's rows on the
// Subsidiaries page, else none (left out, as Xero). { bankAccountId } or { reason, error }.
function bankAccountFor(configVars, subsidiaryId) {
  const mapping = rows(configVars["Entity Subsidiary Mapping"]);
  if (!mapping) {
    return { reason: "mapping_invalid", error: 'config var "Entity Subsidiary Mapping" is not a valid table' };
  }

  const accounts = mapping
    .filter((row) => subsidiaryId && String(row?.["Rillet Subsidiary"] ?? "").trim() === subsidiaryId)
    .map((row) => String(row["DealHub Bank Account"] ?? "").trim())
    .filter(Boolean);
  const unique = [...new Set(accounts)];
  if (unique.length > 1) {
    const list = unique.join(", ");
    const error = `subsidiary ${subsidiaryId} has ${unique.length} DealHub bank accounts in the Subsidiaries page (${list})`;
    return { reason: "bank_account_ambiguous", error };
  }
  return { bankAccountId: unique[0] || null };
}

// The saved table, as Get Subsidiary reads it (an array, or JSON text from Prismatic's API); null when not valid JSON.
function rows(mapping) {
  if (Array.isArray(mapping)) return mapping;
  if (typeof mapping !== "string" || !mapping.trim()) return [];
  try {
    const value = JSON.parse(mapping);
    return Array.isArray(value) ? value : [];
  } catch {
    return null;
  }
}

// `from` minus `values` in integer units at the largest scale given: 0.3 − 0.1 − 0.1 is 0.1, not 0.09999999999999998.
function subtract(from, values) {
  const scale = 10 ** Math.max(...[from, ...values].map((v) => v.split(".")[1]?.length ?? 0));
  const units = (v) => Math.round(Number(v) * scale);
  return (units(from) - values.reduce((sum, v) => sum + units(v), 0)) / scale;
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

// Rillet gives a date only; noon UTC shows the same day in DealHub from UTC-11 to UTC+11. Never in the future (DealHub
// wants a past date, as Campfire clamps): a same-day payment synced before 12:00 UTC goes with the current time.
function paymentDate(date) {
  const noon = new Date(`${date}T12:00:00Z`);
  const now = new Date();
  return noon > now ? `${now.toISOString().slice(0, 19)}Z` : `${date}T12:00:00Z`;
}
