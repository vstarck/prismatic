// Each line's Rillet product: the one ACTIVE product carrying its SKU in the SKU field. Never guesses: every SKU that
// fails is listed, with its lines and why, in one PRODUCT_NOT_MAPPED, so the admin maps them all before one resync.
// { resolved: false, response: { error } } feeds "Return Product Error".
module.exports = async ({ logger, configVars }, stepResults) => {
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const { skus, lines } = stepResults.checkLines.results;
  const found = stepResults.findProducts.results;
  const adding = stepResults.addFieldValues?.results; // absent when no SKU was new
  const fieldName = String(configVars["Rillet SKU Field"] || "").trim();

  const stop = (error) => ({ data: { resolved: false, response: { error } } });
  if (!found.fieldFound) {
    return stop(
      `MAPPING_INCOMPLETE: Rillet has no field named "${fieldName}" (config var "Rillet SKU Field"): create it in Rillet, visible on Product.`,
    );
  }

  const productBySku = new Map();
  const failures = [];
  for (const sku of skus) {
    const result = found.results.find((candidate) => candidate.value === sku);
    const outcome = resolveSku(sku, result, adding, fieldName);
    if (outcome.productId) productBySku.set(sku, outcome.productId);
    else failures.push(`SKU "${sku}" on ${linesOf(lines, sku)}: ${outcome.reason}`);
  }
  if (failures.length > 0) return stop(`PRODUCT_NOT_MAPPED: invoice ${number}: ${failures.join("; ")}.`);

  const productByLine = Object.fromEntries(lines.map((line) => [line.id, productBySku.get(line.sku)]));
  return { data: { resolved: true, productByLine } };
};

function resolveSku(sku, result, adding, fieldName) {
  const clash = adding?.clashes.find((candidate) => candidate.value === sku);
  if (clash) {
    return {
      reason: `Rillet refused it as a duplicate of an existing value (${clash.detail}): change the SKU in DealHub or rename the Rillet value`,
    };
  }
  if (adding?.added.some((candidate) => candidate.value === sku)) {
    return { reason: `added to Rillet's "${fieldName}" field: choose it on a Rillet product, then resync` };
  }
  if (result?.deactivated) return { reason: `deactivated in Rillet's "${fieldName}" field` };

  const products = result?.products || [];
  const active = products.filter((product) => product.status === "ACTIVE");
  if (active.length === 1) return { productId: active[0].id };
  if (active.length > 1) {
    const names = active.map((product) => product.name).join(", ");
    return { reason: `${active.length} active Rillet products carry it (${names})` };
  }
  if (products.length > 0) return { reason: `its Rillet product ${products[0].name} is inactive` };
  return { reason: `no Rillet product carries it in "${fieldName}": choose it on a product, then resync` };
}

function linesOf(lines, sku) {
  return lines
    .filter((line) => line.sku === sku)
    .map((line) => (line.charge ? `line ${line.lineNo} (${line.charge})` : `line ${line.lineNo}`))
    .join(", ");
}
