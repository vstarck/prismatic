// The first failed check wins; { valid: false, response: { error } } feeds "Return Line Error" (the router reads
// `error` as FAILURE). Subskribe sends numbers. Rillet needs a quantity of zero or more, and both period dates or neither.
const REQUIRED_NUMBERS = ["amount", "quantity"];
const OPTIONAL_NUMBERS = ["taxAmount", "periodStartDate", "periodEndDate"];

module.exports = async ({ logger, configVars }, stepResults) => {
  const { currentItem: line, index } = stepResults.loopOverItems;
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const lineNo = line.invoiceLineNumber || String(index + 1);

  const stop = (error) => ({ data: { valid: false, response: { error } } });
  const invalid = firstInvalidField(line);
  if (invalid) return stop(`MAPPING_INCOMPLETE: line ${lineNo} of invoice ${number} has no valid ${invalid}.`);
  if (line.quantity < 0) {
    return stop(
      `VALIDATION_ERROR: line ${lineNo} of invoice ${number} has a negative quantity (${line.quantity}); Rillet needs zero or more.`,
    );
  }
  return { data: { valid: true } };
};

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
