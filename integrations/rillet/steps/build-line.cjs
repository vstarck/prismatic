// One CUSTOMER_CUSTOM reference per line (Rillet rejects other types here). Tax goes on the lines only: Rillet sums
// them, so an invoice-level tax_amount would count it twice. Period ends are exclusive in Subskribe and inclusive in
// Rillet, so one day is taken off. toDate, configVar and assert are copies of build-invoice.cjs's.
const REFERENCE_TYPE = "CUSTOMER_CUSTOM";
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const { currentItem: line, index } = stepResults.loopOverItems;
  const { invoice, charges } = stepResults.getInvoicePayload.results;
  const currency = invoice.currency;
  assert(currency, `MAPPING_INCOMPLETE: invoice ${invoice.invoiceNumber} has no currency.`);
  const lineNo = line.invoiceLineNumber || String(index + 1);

  const item = {
    product_id: configVar(configVars, "Rillet Product Id"),
    description: charges?.[line.chargeId] || `Line ${lineNo}`,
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

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
