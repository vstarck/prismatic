// The router's answer for Credit Memo Sync: { id, tranId } = the Rillet memo id and the DealHub number (Campfire's
// shape), whether this run created the memo or found it (a re-sent event).
module.exports = async ({ logger }, stepResults) => {
  const { number } = stepResults.getCreditMemoPayload.results;
  const found = stepResults.findCreditMemo.results;
  if (found.found) {
    logger.info(`Credit memo ${number}: already in Rillet (${found.creditMemo.id}): not created again`);
    return { data: { response: { id: found.creditMemo.id, tranId: number, message: `Success. Rillet already had credit memo ${number}.` } } };
  }
  const created = stepResults.createCreditMemo?.results?.creditMemo;
  if (!created?.id) throw new Error(`CREDIT_MEMO_CREATE_FAILED: Rillet returned no credit memo for ${number}.`);
  logger.info(`Credit memo ${number}: created in Rillet (${created.id})`);
  return { data: { response: { id: created.id, tranId: number, message: `Success. Rillet created credit memo ${number}.` } } };
};
