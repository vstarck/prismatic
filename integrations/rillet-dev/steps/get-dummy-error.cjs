// Code step "Get Dummy Error" (MOCK). Paste this whole file into the code step of the "Report Error" flow, right
// after the cross-flow trigger. Lets the flow be tested in the designer, where nothing invokes it.
// "Build Error Email" uses the trigger's data when a caller sent some, and this mock otherwise.
//
// Shape: the error contract, schemaVersion 1 (the structured shape the Xero integration is moving to, cut down).
// Callers send it as the Invoke Flow data:
//   { schemaVersion: 1, error: { code, sourceFlow, objectType, objectId, userMessage, action?, details?, lastAttempt } }
// Only ids and messages: never a whole payload (personal data), never config vars or keys.

module.exports = async ({ logger, configVars }, stepResults) => {
  const run = Date.now();
  const error = {
    schemaVersion: 1,
    error: {
      code: "PRODUCT_NOT_MAPPED",
      sourceFlow: "Invoice Posted",
      objectType: "Invoice",
      objectId: `INV-TEST-${run}`,
      userMessage: "Line 1 (CHRG-MOCK0001) has no Rillet product.",
      action: { message: "Map charge CHRG-MOCK0001 to a Rillet product, then resync the invoice." },
      details: { erpMessage: null, traceId: null },
      lastAttempt: new Date(run).toISOString(),
    },
  };
  logger.info(`Dummy error: ${error.error.code} on ${error.error.objectId}`);
  return { data: error };
};
