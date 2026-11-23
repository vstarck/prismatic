// The first failed check wins; { valid: false, response: { error } } feeds "Return Line Error" (the router reads
// `error` as FAILURE). Subskribe sends numbers, never numeric strings.
const REQUIRED_NUMBERS = ["amount", "quantity"];
const OPTIONAL_NUMBERS = ["taxAmount", "periodStartDate", "periodEndDate"];

module.exports = async ({ logger, configVars }, stepResults) => {
  const { currentItem: line, index } = stepResults.loopOverItems;
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const n = line.invoiceLineNumber || String(index + 1);

  const missing =
    (!line.id && "id") ||
    REQUIRED_NUMBERS.find((field) => !isNumber(line[field])) ||
    OPTIONAL_NUMBERS.find((field) => line[field] != null && !isNumber(line[field]));
  if (!missing) return { data: { valid: true } };

  return {
    data: {
      valid: false,
      response: { error: `MAPPING_INCOMPLETE: line ${n} of invoice ${number} has no ${missing}.` },
    },
  };
};

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
