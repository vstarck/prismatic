// Takes exactly { invoiceId } (from Rillet Webhook, or a manual call): every fact is re-read from Rillet and DealHub.
// Then the instance's one payment direction "Payment Sync" (org-only, design 2026-12-08): Rillet → DealHub runs only
// on Inbound; None (the default) and Outbound stop here; any other value fails, so an upgrade forces a choice.
const DIRECTIONS = { none: "None", outbound: "Outbound (DealHub -> Rillet)", inbound: "Inbound (Rillet -> DealHub)" };

module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.updateInvoicePaymentsTrigger.results.body.data;
  const isPlainObject = data !== null && typeof data === "object" && !Array.isArray(data);
  const invoiceId = isPlainObject && typeof data.invoiceId === "string" ? data.invoiceId.trim() : "";
  if (!invoiceId || Object.keys(data).length !== 1) throw new Error("Update Invoice Payments expects { invoiceId }");

  const direction = configVars["Payment Sync"] || DIRECTIONS.none;
  if (direction === DIRECTIONS.inbound) return { data: { invoiceId, shouldContinue: true } };
  if (direction !== DIRECTIONS.none && direction !== DIRECTIONS.outbound) {
    throw new Error(
      `Payment Sync has an unknown value: expected ${DIRECTIONS.none}, ${DIRECTIONS.outbound} or ${DIRECTIONS.inbound}`,
    );
  }

  logger.info(
    `Rillet → DealHub payments are off in this instance (Payment Sync = ${direction}): invoice ${invoiceId} not synced.`,
  );
  return { data: { invoiceId, shouldContinue: false, reason: "inbound_switched_off" } };
};
