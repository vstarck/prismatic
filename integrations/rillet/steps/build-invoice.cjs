// Code step "Build Invoice" (flow "Invoice Posted"). Paste this whole file into the code step.
// Maps the Subskribe invoice into Rillet's POST /invoices body, recorded as issued by another system
// (scope REVENUE_RECOGNITION_ONLY). Fixed mapping (MVP, option A): one subsidiary and one product from config vars.
// "Create Invoice" sends what this step returns.
// - References: exactly one CUSTOMER_CUSTOM per invoice and per line; Rillet rejects other types here (ADR 0009).
// - Tax: on the lines only. Rillet sums them; an invoice-level tax_amount as well counts it twice.
// - Dates: Subskribe sends Unix seconds at the tenant's local midnight (sample: 08:00 or 07:00 UTC for US Pacific).
//   Rounding to the nearest UTC midnight gives the tenant's date for any offset within ±12 h. Period ends are exclusive
//   in Subskribe and inclusive in Rillet, so one day is taken off (never before the start). UNVERIFIED on real tenants.

const PAYLOAD_STEP = "getInvoicePayload";
const ACCOUNT_STEP = "syncAccount"; // Invoke Flow → "Create Account Rillet"
const REFERENCE_TYPE = "CUSTOMER_CUSTOM";
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const payload = stepResults[PAYLOAD_STEP] && stepResults[PAYLOAD_STEP].results;
  assert(payload && payload.invoice, `MAPPING_INCOMPLETE: no invoice in step "${PAYLOAD_STEP}".`);
  const { invoice, invoiceId, charges } = payload;
  const number = invoice.invoiceNumber;
  const currency = invoice.currency;
  assert(number, "MAPPING_INCOMPLETE: the invoice has no invoiceNumber.");
  assert(currency, `MAPPING_INCOMPLETE: invoice ${number} has no currency.`);

  const customerId = customerIdFrom(stepResults[ACCOUNT_STEP] && stepResults[ACCOUNT_STEP].results);
  assert(customerId, `CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer came back for invoice ${number}.`);
  const subsidiaryId = configVar(configVars, "Rillet Subsidiary Id");
  const productId = configVar(configVars, "Rillet Product Id");

  const lines = invoice.invoiceItems || [];
  assert(lines.length > 0, `MAPPING_INCOMPLETE: invoice ${number} has no lines.`);

  const items = lines.map((line, i) => {
    const n = line.invoiceLineNumber || String(i + 1);
    assert(line.id, `MAPPING_INCOMPLETE: line ${n} of invoice ${number} has no id.`);
    const item = {
      product_id: productId,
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
    return item;
  });

  const body = {
    scope: "REVENUE_RECOGNITION_ONLY",
    customer_id: customerId,
    subsidiary_id: subsidiaryId,
    invoice_number: number,
    invoice_date: toDate(invoice.invoiceDate),
    ...(invoice.dueDate ? { due_date: toDate(invoice.dueDate) } : {}),
    external_references: [{ type: REFERENCE_TYPE, id: invoiceId }],
    items,
  };

  logger.info(`Mapped invoice ${number}: ${items.length} line(s), ${currency}`);
  return { data: body };
};

// The account flow's Stop Execution body is { id, tranId }. Whether Invoke Flow returns it as is or wrapped in
// `data` is UNVERIFIED, so both are read.
function customerIdFrom(results) {
  if (!results || typeof results !== "object") return null;
  return results.id || (results.data && results.data.id) || null;
}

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
