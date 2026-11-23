// Code step "Get Missing Payments" (flow "Update Invoice Payments").
// Compares Rillet's payments on the invoice with DealHub's. DealHub knows a Rillet payment when one of its payments has
// that id as paymentInternalId (payments recorded in DealHub itself have none and are left alone).
// Missing = Rillet SUCCESSFUL or UNCLEARED payments DealHub doesn't know, oldest first (date, then id). Everything else
// is logged, never acted on: FAILED payments, synced payments that turned FAILED, synced payments deleted in Rillet,
// synced payments whose amount changed in Rillet (an UNCLEARED payment can be edited; maintainer, 2026-11-23).
// payment_date: Rillet gives a date only; noon UTC keeps the same calendar day from UTC-11 to UTC+11 wherever DealHub
// displays it (midnight UTC would show the day before in the Americas).
// Returns { missing: [syncPayment body] }. invoice_balance = the balance before the payment, as Xero computes it:
// Rillet's amount_due plus this and every later missing payment, added exactly (decimal strings, no floats).

const DECIMAL = /^-?\d+(\.\d+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SYNCED_STATUSES = ["SUCCESSFUL", "UNCLEARED"];

module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const amountDue = stepResults.checkInvoice.results.amountDue;
  const rillet = stepResults.listInvoicePayments.results.payments || [];
  const dealhub = stepResults.getDealhubPayments.results.payments || [];

  if (!DECIMAL.test(String(amountDue))) throw new Error(`Rillet invoice ${invoiceId} has a malformed amount_due`);
  rillet.forEach((p, index) => {
    const valid =
      p &&
      typeof p.id === "string" &&
      p.id !== "" &&
      DATE.test(String(p.date)) &&
      p.amount &&
      DECIMAL.test(String(p.amount.amount)) &&
      typeof p.amount.currency === "string";
    if (!valid) throw new Error(`Rillet payment ${(p && p.id) || `#${index}`} is malformed`);
  });

  const known = new Set(dealhub.map((p) => p.paymentInternalId).filter((id) => typeof id === "string" && id !== ""));
  const inRillet = new Set(rillet.map((p) => p.id));

  for (const p of rillet) {
    if (p.status === "FAILED" && known.has(p.id)) logger.warn(`Rillet payment ${p.id} is FAILED but synced to DealHub`);
    else if (p.status === "FAILED") logger.info(`Skipped FAILED Rillet payment ${p.id}`);
    else if (!SYNCED_STATUSES.includes(p.status)) logger.info(`Skipped ${p.status} Rillet payment ${p.id}`);
  }
  const rilletById = new Map(rillet.map((p) => [p.id, p]));
  for (const d of dealhub) {
    const p = rilletById.get(d.paymentInternalId);
    if (p && SYNCED_STATUSES.includes(p.status) && Number.isFinite(d.amount) && Number(p.amount.amount) !== d.amount) {
      logger.warn(`Rillet payment ${p.id} is ${p.amount.amount} ${p.amount.currency} in Rillet but ${d.amount} in DealHub`);
    }
  }
  for (const id of known) {
    if (!inRillet.has(id)) logger.warn(`Rillet payment ${id} synced to DealHub no longer exists in Rillet`);
  }

  const missing = rillet
    .filter((p) => SYNCED_STATUSES.includes(p.status) && !known.has(p.id))
    .sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.date < b.date ? -1 : 1));

  return {
    data: {
      missing: missing.map((p, i) => ({
        invoiceInternalId: invoiceId,
        externalId: p.id,
        internalId: p.id,
        amount: Number(p.amount.amount),
        invoice_balance: addDecimals([amountDue, ...missing.slice(i).map((m) => m.amount.amount)]),
        currency: p.amount.currency,
        payment_date: `${p.date}T12:00:00Z`,
        payment_type: "EXTERNAL",
        note: `Imported from Rillet payment ${p.id}`,
      })),
    },
  };
};

// Exact sum of decimal strings ("0.10" + "0.20" = 0.3): scaled to the longest fraction and added as BigInt.
function addDecimals(values) {
  const scale = Math.max(0, ...values.map((v) => (String(v).split(".")[1] || "").length));
  const total = values.reduce((sum, v) => {
    const [whole, fraction = ""] = String(v).replace("-", "").split(".");
    const n = BigInt(whole + fraction.padEnd(scale, "0"));
    return String(v).startsWith("-") ? sum - n : sum + n;
  }, 0n);
  const digits = (total < 0n ? -total : total).toString().padStart(scale + 1, "0");
  const text = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits;
  return Number(total < 0n ? `-${text}` : text);
}
