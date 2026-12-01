// Recorded as issued by another system (REVENUE_RECOGNITION_ONLY), with one CUSTOMER_CUSTOM reference (Rillet rejects
// other types here). Items are the "Loop Over Items" results, one per line in order; this step checks they all came
// back. No invoice-level tax_amount: tax is on the lines, and Rillet would count it twice.
const REFERENCE_TYPE = "CUSTOMER_CUSTOM";
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const { invoice, invoiceId } = stepResults.getInvoicePayload.results;
  const number = invoice.invoiceNumber;
  assert(number, "MAPPING_INCOMPLETE: the invoice has no invoiceNumber.");

  const customerId = stepResults.getCustomerId.results.customerId;
  assert(customerId, `CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer came back for invoice ${number}.`);
  const subsidiaryId = configVar(configVars, "Rillet Subsidiary Id");

  const lines = invoice.invoiceItems || [];
  assert(lines.length > 0, `MAPPING_INCOMPLETE: invoice ${number} has no lines.`);

  // Every line must have come back from the loop, in order.
  const results = stepResults.loopOverItems.results;
  const items = Array.isArray(results) ? results : [];
  assert(
    items.length === lines.length,
    `INVOICE_CREATE_FAILED: invoice ${number}: ` +
      `the line loop returned ${items.length} item(s) for ${lines.length} line(s).`,
  );
  items.forEach((item, i) => {
    const lineNo = lines[i].invoiceLineNumber || i + 1;
    assert(
      item?.external_references?.[0]?.id === lines[i].id,
      `INVOICE_CREATE_FAILED: invoice ${number}: loop item ${i + 1} is not line ${lineNo}.`,
    );
  });

  const body = {
    scope: "REVENUE_RECOGNITION_ONLY",
    customer_id: customerId,
    subsidiary_id: subsidiaryId,
    invoice_number: number,
    invoice_date: toDate(invoice.invoiceDate),
    external_references: [{ type: REFERENCE_TYPE, id: invoiceId }],
    items,
  };
  if (invoice.dueDate) body.due_date = toDate(invoice.dueDate);

  logger.info(`Mapped invoice ${number}: ${items.length} line(s), ${invoice.currency}`);
  return { data: body };
};

function configVar(configVars, name) {
  const value = String(configVars[name] || "").trim();
  assert(value, `MAPPING_INCOMPLETE: config var "${name}" is empty.`);
  return value;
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
