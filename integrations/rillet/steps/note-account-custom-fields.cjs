// What the account custom fields write left undone (design 2026-12-15): one warning in the run's log. Never changes
// Account Sync's answer. Update Customer Metadata ignores its errors, so Prismatic puts an `error` on its result
// (shape unverified: both places read, as Note Custom Fields).
module.exports = async ({ logger }, stepResults) => {
  const mapped = stepResults.mapAccountCustomFields.results;
  const reasons = [...(mapped.warnings ?? [])];

  if (mapped.hasMetadata) {
    const step = stepResults.updateCustomerMetadata;
    const error = step?.error ?? step?.results?.error;
    if (error) reasons.push(`Rillet refused them (${errorText(error)})`);
    else if (!step?.results) reasons.push("Rillet gave no answer");
  }

  if (reasons.length) logger.warn(`Account custom fields not written: ${reasons.join("; ")}.`);
  return { data: { reasons } };
};

// The error's own text, or its HTTP status; never the whole object (it can carry headers and response bodies).
function errorText(error) {
  if (typeof error === "string" && error.trim()) return error.trim();
  if (typeof error?.message === "string" && error.message.trim()) return error.message.trim();
  return error?.status ? `HTTP ${error.status}` : "no reason given";
}
