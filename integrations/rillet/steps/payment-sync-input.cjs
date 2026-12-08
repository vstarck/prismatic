// DealHub's "Payment Sync" event (real shape: docs/apps/dealhub-billy.md): one payment application on one invoice. Runs
// only when this instance's direction is Outbound (design 2026-12-08). A refusal is { valid: false, response: { error } }
// for "Return Input Error" (the router reads `error`); the amount is the one applied to this invoice.
const DIRECTIONS = { none: "None", outbound: "Outbound (DealHub -> Rillet)", inbound: "Inbound (Rillet -> DealHub)" };
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.paymentSyncTrigger.results.body.data;
  const dataPayload = (data && data.dataPayload) || {};
  const payment = dataPayload.payment || {};
  const application = dataPayload.settlementApplication || {};
  const paymentNumber = String(payment.paymentId || data?.entityId || payment.id || "unknown");
  const invoiceNumber = String(application.invoiceNumber || dataPayload.invoiceSyncData?.erpExternalId || "unknown");

  const stop = (error) => ({ data: { valid: false, response: { error } } });
  const direction = configVars["Payment Sync"] || DIRECTIONS.none;
  if (direction !== DIRECTIONS.outbound) {
    const known = Object.values(DIRECTIONS).includes(direction);
    return stop(
      known
        ? `PAYMENT_SYNC_OFF: DealHub → Rillet payments are off in this instance (Payment Sync = ${direction}).`
        : `PAYMENT_SYNC_OFF: Payment Sync has an unknown value (${direction}): expected ${Object.values(DIRECTIONS).join(", ").replace(/, ([^,]*)$/, " or $1")}.`,
    );
  }
  if (application.applicationType !== "PAYMENT") {
    return stop(`VALIDATION_ERROR: payment ${paymentNumber}: application type ${application.applicationType} is not supported.`);
  }
  if (payment.state !== "SUCCEED") {
    return stop(`VALIDATION_ERROR: payment ${paymentNumber} is ${payment.state}, not SUCCEED.`);
  }
  const invoiceId = String(dataPayload.invoiceSyncData?.erpInternalId ?? "").trim();
  if (!invoiceId) {
    return stop(
      `INVOICE_NOT_FOUND_IN_ERP: invoice ${invoiceNumber} is not in Rillet yet: sync the invoice, then resync the payment.`,
    );
  }

  const currency = typeof payment.currencyCode === "string" ? payment.currencyCode.trim().toUpperCase() : "";
  const fields = {
    amount: Number.isFinite(application.amount) && application.amount > 0,
    currency: /^[A-Z]{3}$/.test(currency),
    date: Number.isFinite(application.appliedOn),
    entity: typeof application.entityId === "string" && application.entityId.trim() !== "",
    "application id": typeof application.id === "string" && application.id.trim() !== "",
  };
  const invalid = Object.keys(fields).find((field) => !fields[field]);
  if (invalid) return stop(`VALIDATION_ERROR: payment ${paymentNumber} has no valid ${invalid}.`);

  logger.info(`Payment Sync: payment ${paymentNumber} on invoice ${invoiceNumber} (${invoiceId}).`);
  return {
    data: {
      valid: true,
      invoiceId,
      invoiceNumber,
      amount: money(application.amount, currency),
      currency,
      date: toDate(application.appliedOn),
      entityId: application.entityId.trim(),
      paymentNumber,
      idempotencyKey: `dealhub:payment:${application.id.trim()}`,
    },
  };
};

// "1234.50", rounded to the currency's decimals (2 for USD, 0 for JPY). Copy of build-line.cjs's, as a string.
function money(value, currency) {
  const decimals = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
  return (Math.round(Number(value) * 10 ** decimals) / 10 ** decimals).toFixed(decimals);
}

// Unix seconds at a local midnight → "YYYY-MM-DD": the nearest UTC midnight's date (as invoice dates).
function toDate(seconds) {
  return new Date(Math.round(seconds / DAY) * DAY * 1000).toISOString().slice(0, 10);
}
