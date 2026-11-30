// A Rillet payment is in DealHub when a DealHub payment carries its id as paymentInternalId (payments recorded in
// DealHub itself have none). Only SUCCESSFUL and UNCLEARED payments are synced; the rest is logged, never acted on.
const SYNCED_STATUSES = ["SUCCESSFUL", "UNCLEARED"];
const DECIMAL = /^-?\d+(\.\d+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isValidPayment = (p) =>
  typeof p?.id === "string" &&
  p.id !== "" &&
  DATE.test(p.date) &&
  DECIMAL.test(p.amount?.amount) &&
  typeof p.amount.currency === "string";

module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const total = String(stepResults.checkInvoice.results.total);
  const rilletPayments = stepResults.listInvoicePayments.results.payments ?? [];
  const dealhubPayments = stepResults.getDealhubPayments.results.payments ?? [];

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

  // Oldest first. Sync Payment re-reads DealHub's balance before each one (a refused payment must not shift the next).
  const missing = rilletPayments
    .filter((p) => SYNCED_STATUSES.includes(p.status) && !syncedIds.has(p.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  // Sync Payment computes the balance from it: fail early, and only when something is to be synced.
  if (missing.length && !DECIMAL.test(total)) throw new Error(`Rillet invoice ${invoiceId} has a malformed total`);
  const missingPayments = missing.map((p) => ({ id: p.id, date: p.date, amount: p.amount.amount, currency: p.amount.currency }));

  logger.info(`Found ${missingPayments.length} Rillet payment(s) missing in DealHub for invoice ${invoiceId}`);
  return { data: { missingPayments } };
};
