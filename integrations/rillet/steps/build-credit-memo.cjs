// Rillet's credit memo body (POST /credit-memos): DealHub's number, the customer Account Sync returned, the mapped
// subsidiary, one item per line (quantity 1, the line amount) with its resolved product. Memos carry the org reference
// type (config var "External Reference Type"): Rillet refuses CUSTOMER_CUSTOM on credit memos (probe, 2026-12-09).
module.exports = async ({ logger, configVars }, stepResults) => {
  const { number, date, currency } = stepResults.getCreditMemoPayload.results;
  const { lines } = stepResults.checkLines.results;
  const { productByLine } = stepResults.resolveProducts.results;
  const customerId = String(stepResults.syncAccount.results.id || "");
  const type = String(configVars["External Reference Type"] || "").trim();
  assert(customerId, `CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer came back for credit memo ${number}.`);
  assert(type, 'MAPPING_INCOMPLETE: config var "External Reference Type" is empty.');

  const items = lines.map((line) => {
    assert(
      Object.hasOwn(productByLine, line.id),
      `MAPPING_INCOMPLETE: line ${line.lineNo} of credit memo ${number} has no resolved product.`,
    );
    const item = {
      description: line.charge || `Line ${line.lineNo}`,
      price: { product_id: productByLine[line.id], quantity: 1, amount_per_unit: { amount: line.amount, currency } },
    };
    if (line.start && line.end) item.revenue = { period: { start: line.start, end: line.end } };
    return item;
  });

  return {
    data: {
      credit_memo_number: number,
      customer_id: customerId,
      subsidiary_id: stepResults.getSubsidiary.results.subsidiaryId,
      credit_memo_date: date,
      external_references: [{ type, id: number }],
      items,
    },
  };
};

// Throws with `message` when `condition` is falsy.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
