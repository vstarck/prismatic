// Code step "Build Line" (flow "Invoice Posted", last step of "Loop Over Items"). Maps the loop's current Subskribe
// invoice line, already checked by "Validate Line", to one item of Rillet's POST /invoices body. The loop collects what
// this step returns; "Build Invoice" sends those items. Fixed mapping (MVP, option A): one product from a config var.
// - Reference: exactly one CUSTOMER_CUSTOM per line; Rillet rejects other types here (ADR 0009).
// - Tax: on the lines only. Rillet sums them; an invoice-level tax_amount as well counts it twice.
// - Dates: Subskribe sends Unix seconds at the tenant's local midnight (sample: 08:00 or 07:00 UTC for US Pacific).
//   Rounding to the nearest UTC midnight gives the tenant's date for any offset within ±12 h. Period ends are exclusive
//   in Subskribe and inclusive in Rillet, so one day is taken off (never before the start). UNVERIFIED on real tenants.
// - Code steps can't share modules: toDate, configVar and assert are copies of the ones in build-invoice.cjs.

const REFERENCE_TYPE = "CUSTOMER_CUSTOM";
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const { currentItem: line, index } = stepResults.loopOverItems;
  const { invoice, charges } = stepResults.getInvoicePayload.results;
  const number = invoice.invoiceNumber;
  const currency = invoice.currency;
  assert(currency, `MAPPING_INCOMPLETE: invoice ${number} has no currency.`);
  const n = line.invoiceLineNumber || String(index + 1);

  const item = {
    product_id: configVar(configVars, "Rillet Product Id"),
    description: (charges && charges[line.chargeId]) || `Line ${n}`,
    quantity: line.quantity,
    total_amount: money(line.amount, currency), // after discount, before tax
    tax_amount: money(line.taxAmount || 0, currency),
  };
  if (line.periodStartDate && line.periodEndDate) {
    const start = toDate(line.periodStartDate);
    const end = toDate(line.periodEndDate - DAY);
    item.revenue = { period: { start, end: end < start ? start : end } };
  }
  item.external_references = [{ type: REFERENCE_TYPE, id: line.id }];
  return { data: item };
};

function configVar(configVars, name) {
  const value = String(configVars[name] || "").trim();
  assert(value, `MAPPING_INCOMPLETE: config var "${name}" is empty.`);
  return value;
}

// Rillet money: { amount: "1234.50", currency }, rounded to the currency's decimals (2 for USD, 0 for JPY).
function money(value, currency) {
  const decimals = currencyDecimals(currency);
  return { amount: (toMinor(value, decimals) / 10 ** decimals).toFixed(decimals), currency };
}

// Amount in minor units (cents) as an integer, so float noise (0.1 + 0.2) rounds away.
function toMinor(value, decimals) {
  return Math.round(Number(value) * 10 ** decimals);
}

function currencyDecimals(currency) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
}

// Unix seconds at a local midnight → "YYYY-MM-DD": the nearest UTC midnight's date.
function toDate(seconds) {
  assert(Number.isFinite(seconds), "MAPPING_INCOMPLETE: a date is not a Unix timestamp.");
  return new Date(Math.round(seconds / DAY) * DAY * 1000).toISOString().slice(0, 10);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
