// A Rillet payment is in DealHub when a DealHub payment carries its id as paymentInternalId (payments recorded in
// DealHub itself have none). Only SUCCESSFUL and UNCLEARED payments are synced; the rest is logged, never acted on.
const SYNCED_STATUSES = ["SUCCESSFUL", "UNCLEARED"];
const DECIMAL = /^-?\d+(\.\d+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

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

const isValidPayment = (p) =>
  typeof p?.id === "string" &&
  p.id !== "" &&
  DATE.test(p.date) &&
  DECIMAL.test(p.amount?.amount) &&
  typeof p.amount.currency === "string";

module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const amountDue = String(stepResults.checkInvoice.results.amountDue);
  const rilletPayments = stepResults.listInvoicePayments.results.payments ?? [];
  const dealhubPayments = stepResults.getDealhubPayments.results.payments ?? [];
  const bankAccounts = stepResults.listBankAccounts.results.accounts ?? [];

  if (!DECIMAL.test(amountDue)) throw new Error(`Rillet invoice ${invoiceId} has a malformed amount_due`);
  rilletPayments.forEach((p, index) => {
    if (!isValidPayment(p)) throw new Error(`Rillet payment ${p?.id || `#${index}`} is malformed`);
  });

  const rilletById = new Map(rilletPayments.map((p) => [p.id, p]));
  const syncedIds = new Set(dealhubPayments.map((d) => d.paymentInternalId).filter(Boolean));

  for (const p of rilletPayments) {
    if (SYNCED_STATUSES.includes(p.status)) continue;
    if (syncedIds.has(p.id)) logger.warn(`Rillet payment ${p.id} is ${p.status} but synced to DealHub`);
    else logger.info(`Skipped ${p.status} Rillet payment ${p.id}`);
  }

  // Changes after a sync are only reported: deleted in Rillet, or amount edited (an UNCLEARED payment can be).
  for (const d of dealhubPayments) {
    if (!d.paymentInternalId) continue;
    const p = rilletById.get(d.paymentInternalId);
    if (!p) {
      logger.warn(`Rillet payment ${d.paymentInternalId} synced to DealHub no longer exists in Rillet`);
    } else if (
      SYNCED_STATUSES.includes(p.status) &&
      Number.isFinite(d.amount) &&
      Number(p.amount.amount) !== d.amount
    ) {
      logger.warn(`Rillet payment ${p.id} is ${p.amount.amount} ${p.amount.currency} in Rillet but ${d.amount} in DealHub`);
    }
  }

  // Trial until DealHub answers TARGET Q22: the Rillet bank account the payment went into, by its account_code.
  // None or several with that code: null, and Sync Payment fails that payment.
  const bankAccountId = (code) => {
    const matches = bankAccounts.filter((b) => code && b.account_code === code);
    return matches.length === 1 ? matches[0].id : null;
  };

  // Oldest first. invoiceBalance is the balance just before each payment: amount_due plus it and every later one.
  const missing = rilletPayments
    .filter((p) => SYNCED_STATUSES.includes(p.status) && !syncedIds.has(p.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const missingPayments = missing.map((p, i) => ({
    id: p.id,
    date: p.date,
    amount: p.amount.amount,
    currency: p.amount.currency,
    accountCode: p.account_code ?? null,
    bankAccountId: bankAccountId(p.account_code),
    invoiceBalance: addDecimals([amountDue, ...missing.slice(i).map((m) => m.amount.amount)]),
  }));

  logger.info(`Found ${missingPayments.length} Rillet payment(s) missing in DealHub for invoice ${invoiceId}`);
  return { data: { missingPayments } };
};
