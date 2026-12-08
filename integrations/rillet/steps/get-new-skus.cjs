// The invoice's SKUs that Rillet's SKU field lacks (Find Products found no value for them): "Add Field Values" adds
// them, so an admin can pick them on a Rillet product. None when the field itself is missing (Resolve Products says so).
module.exports = async ({ logger, configVars }, stepResults) => {
  const { fieldFound, results } = stepResults.findProducts.results;
  const newSkus = fieldFound ? results.filter((result) => result.valueId === null).map((result) => result.value) : [];
  if (newSkus.length > 0) logger.info(`Rillet SKU field lacks ${newSkus.length} SKU(s) of this invoice: adding them.`);
  return { data: { hasNewSkus: newSkus.length > 0, newSkus } };
};
