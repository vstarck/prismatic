// Credit Memo Application Sync (design 2026-12-09, as Campfire's): one DealHub settlement applies part or all of a
// synced credit memo to a synced invoice. Only CREDIT is applied (Campfire applies an unapply as a credit; we refuse it).
// { valid: false, response: { error } } feeds "Return Input Error" (the router reads `error` as FAILURE).
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const stop = (error) => ({ data: { valid: false, response: { error } } });
  const data = stepResults.creditMemoApplicationSyncTrigger.results.body?.data;
  if (!data || typeof data !== "object") return stop("MAPPING_INCOMPLETE: the credit memo application event has no body.");

  const p = data.dataPayload || {};
  const settlement = p.settlementApplication || {};
  const settlementId = String(settlement.id || data.entityId || "").trim();
  if (!settlementId) return stop("MAPPING_INCOMPLETE: the credit memo application has no id.");
  const name = `credit memo application ${settlementId}`;
  if (settlement.applicationType !== "CREDIT") {
    return stop(`VALIDATION_ERROR: ${name}: application type ${settlement.applicationType || "(none)"} is not supported.`);
  }
  const amount = Number(settlement.amount);
  if (settlement.amount === null || settlement.amount === "" || !Number.isFinite(amount) || amount <= 0) {
    return stop(`VALIDATION_ERROR: ${name} has no positive amount (${settlement.amount}).`);
  }
  const creditMemoNumber = String(settlement.creditMemoNumber || "").trim();
  const invoiceNumber = String(settlement.invoiceNumber || "").trim();
  if (!creditMemoNumber || !invoiceNumber) return stop(`MAPPING_INCOMPLETE: ${name} has no credit memo or invoice number.`);
  const creditMemoId = String(p.creditMemoSyncData?.erpInternalId || "").trim();
  if (!creditMemoId) {
    return stop(`CREDIT_MEMO_NOT_FOUND_IN_ERP: credit memo ${creditMemoNumber} is not in Rillet yet: sync it, then resync the application.`);
  }
  const invoiceId = String(p.invoiceSyncData?.erpInternalId || "").trim();
  if (!invoiceId) {
    return stop(`INVOICE_NOT_FOUND_IN_ERP: invoice ${invoiceNumber} is not in Rillet yet: sync it, then resync the application.`);
  }
  const when = Number(settlement.appliedOn ?? settlement.createdOn);
  if (!Number.isFinite(when)) return stop(`MAPPING_INCOMPLETE: ${name} has no date.`);

  return {
    data: {
      valid: true,
      settlementId,
      creditMemoId,
      invoiceId,
      creditMemoNumber,
      invoiceNumber,
      amount: cents(amount),
      date: notAfterToday(toDay(when)),
      expectedInvoiceBalance: balance(p.expectedInvoiceBalance),
      expectedCreditMemoBalance: balance(p.expectedCreditMemoBalance),
    },
  };
};

// Expected balances (before this application), when DealHub sends them (Campfire reads them; not seen yet).
function balance(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? cents(Math.abs(n)) : null;
}

// "50.00": rounded to cents through an integer, so float noise (0.1 + 0.2) rounds away.
function cents(value) {
  return (Math.round(Number(value) * 100) / 100).toFixed(2);
}

// As credit-memo-payload.cjs: a whole hour is a local midnight (nearest UTC midnight), anything else its UTC day.
function toDay(seconds) {
  const day = seconds % 3600 === 0 ? Math.round(seconds / DAY) : Math.floor(seconds / DAY);
  return new Date(day * DAY * 1000).toISOString().slice(0, 10);
}

function notAfterToday(date) {
  const today = new Date().toISOString().slice(0, 10);
  return date > today ? today : date;
}
