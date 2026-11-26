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

const negate = (v) => (v.startsWith("-") ? v.slice(1) : `-${v}`);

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

  // Oldest first. invoiceBalance is DealHub's balance just before each payment, which syncPayment checks (409 "refresh
  // first" otherwise): the total minus every DealHub payment and every earlier missing one. Rillet's amount_due would
  // differ once a synced payment is deleted or edited in Rillet. Credits in DealHub aren't counted (UNVERIFIED).
  const missing = rilletPayments
    .filter((p) => SYNCED_STATUSES.includes(p.status) && !syncedIds.has(p.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  // Checked only when a balance is sent: a run with nothing to sync never fails on them.
  if (missing.length && !DECIMAL.test(total)) throw new Error(`Rillet invoice ${invoiceId} has a malformed total`);
  const dealhubAmounts = missing.length
    ? dealhubPayments.map((d) => {
        const amount = String(d.amount);
        if (!Number.isFinite(d.amount) || !DECIMAL.test(amount)) throw new Error(`DealHub payment ${d.id} has a malformed amount`);
        return amount;
      })
    : [];
  const missingPayments = missing.map((p, i) => ({
    id: p.id,
    date: p.date,
    amount: p.amount.amount,
    currency: p.amount.currency,
    invoiceBalance: addDecimals([total, ...[...dealhubAmounts, ...missing.slice(0, i).map((m) => m.amount.amount)].map(negate)]),
  }));

  logger.info(`Found ${missingPayments.length} Rillet payment(s) missing in DealHub for invoice ${invoiceId}`);
  return { data: { missingPayments } };
};
