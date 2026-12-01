// Takes exactly { invoiceId } (from Rillet Webhook, or a manual call): every fact is re-read from Rillet and DealHub.
// Then the instance's lever "Payment Sync" (org-only): it can switch this direction off, never on; DealHub routes.
const ON = ["", "As DealHub", "Inbound only (Rillet -> DealHub)"];
const OFF = ["Outbound only (DealHub -> Rillet)", "Off"];

module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.updateInvoicePaymentsTrigger.results.body.data;
  const isPlainObject = data !== null && typeof data === "object" && !Array.isArray(data);
  const invoiceId = isPlainObject && typeof data.invoiceId === "string" ? data.invoiceId.trim() : "";
  if (!invoiceId || Object.keys(data).length !== 1) throw new Error("Update Invoice Payments expects { invoiceId }");

  const lever = configVars["Payment Sync"] ?? "";
  if (ON.includes(lever)) return { data: { invoiceId, shouldContinue: true } };
  if (!OFF.includes(lever)) {
    throw new Error(
      "Payment Sync has an unknown value: expected As DealHub, Inbound only (Rillet -> DealHub), " +
        "Outbound only (DealHub -> Rillet) or Off",
    );
  }

  logger.info(
    `Rillet → DealHub payments are switched off in this instance (Payment Sync = ${lever}): ` +
      `invoice ${invoiceId} not synced.`,
  );
  return { data: { invoiceId, shouldContinue: false, reason: "inbound_switched_off" } };
};
