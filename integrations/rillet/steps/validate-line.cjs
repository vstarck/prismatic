// The first failed check wins; { valid: false, response: { error } } feeds "Return Line Error" (the router reads
// `error` as FAILURE). Subskribe sends numbers, never numeric strings.
const REQUIRED_NUMBERS = ["amount", "quantity"];
const OPTIONAL_NUMBERS = ["taxAmount", "periodStartDate", "periodEndDate"];

module.exports = async ({ logger, configVars }, stepResults) => {
  const { currentItem: line, index } = stepResults.loopOverItems;
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const lineNo = line.invoiceLineNumber || String(index + 1);

  const invalid = firstInvalidField(line);
  if (!invalid) return { data: { valid: true } };

  const error = `MAPPING_INCOMPLETE: line ${lineNo} of invoice ${number} has no valid ${invalid}.`;
  return { data: { valid: false, response: { error } } };
};

function firstInvalidField(line) {
  if (!line.id) return "id";
  const required = REQUIRED_NUMBERS.find((field) => !isNumber(line[field]));
  return required || OPTIONAL_NUMBERS.find((field) => line[field] != null && !isNumber(line[field]));
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
