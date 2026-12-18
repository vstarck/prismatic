// What the custom fields write left undone (design 2026-12-11): one sentence in the run's log and the response's
// `message` (DealHub shows the router's own success text, TARGET Q24). { id, tranId } never changes. Update Invoice
// Metadata ignores its errors, so Prismatic puts an `error` on its result (shape unverified: both places read).
module.exports = async ({ logger }, stepResults) => {
  const response = stepResults.buildInvoiceResponse.results.response;
  const mapped = stepResults.mapCustomFields.results;
  const reasons = [...(mapped.warnings ?? [])];

  if (mapped.hasMetadata) {
    const step = stepResults.updateInvoiceMetadata;
    const error = step?.error ?? step?.results?.error;
    if (error) reasons.push(`Rillet refused them (${errorText(error)})`);
    else if (step?.results?.held) reasons.push("they wait for approval in Rillet");
    else if (!step?.results) reasons.push("Rillet gave no answer");
  }

  if (!reasons.length) return { data: { response } };
  const message = `Invoice fields not written: ${reasons.join("; ")}.`;
  logger.warn(message);
  return { data: { response: { ...response, message } } };
};

// The error's own text, or its HTTP status; never the whole object (it can carry headers and response bodies).
function errorText(error) {
  if (typeof error === "string" && error.trim()) return error.trim();
  if (typeof error?.message === "string" && error.message.trim()) return error.message.trim();
  return error?.status ? `HTTP ${error.status}` : "no reason given";
}
