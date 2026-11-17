// Code step "Get Payload". Paste this whole file into the code step.
// Maps a Subskribe invoice (from "Get Dummy Payload", later the trigger) into the Rillet POST /invoices body
// (scope REVENUE_RECOGNITION_ONLY). "Create Rillet Invoice" sends what this step returns.
//
// Iteration 1: everything in this block, mappings as constants below. Next: the lines move into a loop step,
// and the mappings become config vars (the PRD's mapping pages).
// Failures throw with the PRD's typed reasons (MAPPING_INCOMPLETE, PRODUCT_NOT_MAPPED, …) as message prefix.

const SOURCE_STEP = "getDummyPayload"; // step that returns { invoice: {...} }

// Subskribe dates are Unix seconds at local midnight of the tenant (sample: US Pacific). Converted in this zone.
const TENANT_TIMEZONE = "America/Los_Angeles";

// Subskribe's periodEndDate looks EXCLUSIVE (term start one year later at 00:00). Rillet's period end is taken as the
// last day INCLUDED, so one day is subtracted. UNCONFIRMED: check with finance/Subskribe, flip if wrong.
const PERIOD_END_IS_EXCLUSIVE = true;

// Rillet external reference type for DealHub/Subskribe ids. Must exist in the Rillet org.
const EXTERNAL_REFERENCE_TYPE = "CUSTOMER_CUSTOM";

// --- Mappings (sandbox values; become config vars later) ---
const CUSTOMERS = {
  // Subskribe accountId → Rillet customer id
  "rh-account-MOCK00000001": "01a10f29-27a2-779b-9e25-7bf58721ef12",
};
const SUBSIDIARIES = {
  // Subskribe entityId → Rillet subsidiary id ("Dealhub Sandbox", USD legal entity)
  "ENT-MOCK0001": "01a10f22-87ae-77a6-b339-e91fe501ab05",
};
const CHARGES = {
  // Subskribe chargeId → Rillet product + line description (+ optional revenue pattern / account code)
  "CHRG-MOCK0001": {
    productId: "01a10f29-39f9-72e8-92b1-75b34d7338fc",
    description: "Enterprise SaaS subscription",
    pattern: "DAILY", // DAILY | EVEN_PERIOD | PROGRESS; omit to use the product's default
  },
};

module.exports = async ({ logger, configVars }, stepResults) => {
  const source = stepResults[SOURCE_STEP] && stepResults[SOURCE_STEP].results;
  const invoice = source && source.invoice;
  assert(invoice && typeof invoice === "object", `MAPPING_INCOMPLETE: no "invoice" in step "${SOURCE_STEP}".`);

  const number = invoice.invoiceNumber;
  const currency = invoice.currency;
  assert(number, "MAPPING_INCOMPLETE: invoice has no invoiceNumber.");
  assert(invoice.status === "POSTED", `Invoice ${number} is ${invoice.status}, only POSTED invoices sync.`);
  assert(currency, `MAPPING_INCOMPLETE: invoice ${number} has no currency.`);
  assert(invoice.total >= 0, `NEGATIVE_INVOICE_TOTAL: invoice ${number} totals ${invoice.total}. Issue a credit memo instead.`);
  assert(invoice.total !== 0, `Invoice ${number} totals zero; zero-total invoices do not sync.`);

  const customerId = CUSTOMERS[invoice.accountId];
  assert(customerId, `CUSTOMER_NOT_FOUND_IN_ERP: account ${invoice.accountId} has no Rillet customer. Sync the account first.`);
  const subsidiaryId = SUBSIDIARIES[invoice.entityId];
  assert(subsidiaryId, `SUBSIDIARY_NOT_MAPPED: entity ${invoice.entityId} has no Rillet subsidiary.`);

  const lines = invoice.invoiceItems || [];
  assert(lines.length > 0, `MAPPING_INCOMPLETE: invoice ${number} has no lines.`);

  const items = lines.map((line, i) => {
    const n = line.invoiceLineNumber || String(i + 1);
    const charge = CHARGES[line.chargeId];
    assert(charge, `PRODUCT_NOT_MAPPED: line ${n} (${line.chargeId}) has no Rillet product.`);
    assert(line.id, `MAPPING_INCOMPLETE: line ${n} has no id.`);
    assert(line.quantity >= 0, `VALIDATION_ERROR: line ${n} has a negative quantity (${line.quantity}).`);

    const item = {
      product_id: charge.productId,
      description: charge.description || line.chargeId,
      quantity: line.quantity,
      total_amount: money(line.amount, currency), // after discount, before tax
      tax_amount: money(line.taxAmount || 0, currency),
      external_references: [{ type: EXTERNAL_REFERENCE_TYPE, id: line.id }],
    };

    if (line.periodStartDate && line.periodEndDate) {
      const start = toDate(line.periodStartDate);
      const end = toDate(line.periodEndDate - (PERIOD_END_IS_EXCLUSIVE ? 86400 : 0));
      assert(start <= end, `VALIDATION_ERROR: line ${n} service period ${start} → ${end} ends before it starts.`);
      item.revenue = { period: { start, end } };
      if (charge.pattern) item.revenue.pattern = charge.pattern;
      if (charge.accountCode) item.revenue.account_code = charge.accountCode;
    }
    return item;
  });

  // Totals must match what DealHub billed, or Rillet's AR drifts from DealHub's.
  const decimals = currencyDecimals(currency);
  const sum = (field) => lines.reduce((acc, l) => acc + toMinor(l[field] || 0, decimals), 0);
  assert(sum("taxAmount") === toMinor(invoice.taxTotal || 0, decimals), `VALIDATION_ERROR: invoice ${number} line taxes don't add up to taxTotal ${invoice.taxTotal}.`);
  assert(sum("amount") + toMinor(invoice.taxTotal || 0, decimals) === toMinor(invoice.total, decimals), `VALIDATION_ERROR: invoice ${number} lines + tax don't add up to total ${invoice.total}.`);

  const body = {
    scope: "REVENUE_RECOGNITION_ONLY",
    customer_id: customerId,
    subsidiary_id: subsidiaryId,
    invoice_number: number,
    invoice_date: toDate(invoice.invoiceDate),
    ...(invoice.dueDate ? { due_date: toDate(invoice.dueDate) } : {}),
    tax_amount: money(invoice.taxTotal || 0, currency),
    external_references: [{ type: EXTERNAL_REFERENCE_TYPE, id: number }],
    items,
  };

  logger.info(`Mapped invoice ${number}: ${items.length} line(s), total ${invoice.total} ${currency}`);
  return { data: body };
};

// Rillet money: { amount: "1234.50", currency }, rounded to the currency's decimals (2 for USD, 0 for JPY).
function money(value, currency) {
  const decimals = currencyDecimals(currency);
  return { amount: (toMinor(value, decimals) / 10 ** decimals).toFixed(decimals), currency };
}

// Amount in minor units (cents) as an integer, so sums don't suffer from floating point.
function toMinor(value, decimals) {
  return Math.round(Number(value) * 10 ** decimals);
}

function currencyDecimals(currency) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
}

// Unix seconds → "YYYY-MM-DD" in the tenant's timezone (en-CA formats as ISO date).
function toDate(seconds) {
  assert(Number.isFinite(seconds), `MAPPING_INCOMPLETE: "${seconds}" is not a Unix timestamp.`);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TENANT_TIMEZONE }).format(new Date(seconds * 1000));
}

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
