// Every line, before any Rillet call (an event that fails here writes nothing): the line's fields as Rillet needs them,
// then its SKU (plan → product → `sku`, from the event's catalog). The first failed check wins; { valid: false,
// response: { error } } feeds "Return Line Error" (the router reads `error` as FAILURE).
const REQUIRED_NUMBERS = ["amount", "quantity"];
const OPTIONAL_NUMBERS = ["taxAmount", "periodStartDate", "periodEndDate"];
const MAX_SKU_LENGTH = 100;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const MAX_SKUS = 100; // Find Products takes 1 to 100 values

module.exports = async ({ logger, configVars }, stepResults) => {
  const { invoice, charges, catalog } = stepResults.getInvoicePayload.results;
  const number = invoice.invoiceNumber;

  const lines = [];
  for (const [index, line] of (invoice.invoiceItems || []).entries()) {
    const lineNo = line.invoiceLineNumber || String(index + 1);
    const error = lineError(line, catalog, `line ${lineNo} of invoice ${number}`);
    if (error) return { data: { valid: false, response: { error } } };
    const sku = catalog.products[catalog.plans[line.planId]].trim();
    lines.push({ id: line.id, lineNo, charge: charges?.[line.chargeId] || line.chargeId || null, sku });
  }
  const skus = [...new Set(lines.map((line) => line.sku))];
  const stop = (error) => ({ data: { valid: false, response: { error } } });
  if (lines.length === 0) return stop(`MAPPING_INCOMPLETE: invoice ${number} has no lines.`);
  if (skus.length > MAX_SKUS) {
    return stop(
      `VALIDATION_ERROR: invoice ${number} has ${skus.length} distinct SKUs; Rillet product lookups take at most ${MAX_SKUS} per invoice.`,
    );
  }
  return { data: { valid: true, document: `invoice ${number}`, skus, lines } };
};

function lineError(line, catalog, name) {
  const invalid = firstInvalidField(line);
  if (invalid) return `MAPPING_INCOMPLETE: ${name} has no valid ${invalid}.`;
  if (line.quantity < 0) {
    return `VALIDATION_ERROR: ${name} has a negative quantity (${line.quantity}); Rillet needs zero or more.`;
  }
  // Own keys only: a planId such as "__proto__" must not reach an object's built-ins.
  if (typeof line.planId !== "string" || !Object.hasOwn(catalog.plans, line.planId)) {
    return `MAPPING_INCOMPLETE: ${name} has no plan in the event.`;
  }
  const productId = catalog.plans[line.planId];
  if (typeof productId !== "string" || !Object.hasOwn(catalog.products, productId)) {
    return `MAPPING_INCOMPLETE: ${name}: its plan's product is not in the event.`;
  }
  if (!isValidSku(catalog.products[productId])) {
    return `MAPPING_INCOMPLETE: ${name}: its DealHub product has no valid SKU.`;
  }
  return null;
}

function firstInvalidField(line) {
  if (!line.id) return "id";
  const required = REQUIRED_NUMBERS.find((field) => !isNumber(line[field]));
  if (required) return required;
  const optional = OPTIONAL_NUMBERS.find((field) => line[field] != null && !isNumber(line[field]));
  if (optional) return optional;
  if ((line.periodStartDate == null) !== (line.periodEndDate == null)) return "period";
  return null;
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidSku(sku) {
  if (typeof sku !== "string") return false;
  const trimmed = sku.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_SKU_LENGTH && !CONTROL_CHARACTERS.test(trimmed);
}
