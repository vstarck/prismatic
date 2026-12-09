// Every credit memo line, before any Rillet call (an event that fails here writes nothing): amount, no tax, its SKU
// (charge → plan → product `sku`) and period. Step "Check Lines", in Check Lines' shape, so Get New SKUs and Resolve
// Products work unchanged. { valid: false, response: { error } } feeds "Return Line Error".
const DAY = 86400;
const MAX_SKU_LENGTH = 100;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const MAX_SKUS = 100; // Find Products takes 1 to 100 values

module.exports = async ({ logger, configVars }, stepResults) => {
  const { document, currency, lineItems, charges, catalog } = stepResults.getCreditMemoPayload.results;
  const stop = (error) => ({ data: { valid: false, response: { error } } });

  const lines = [];
  let total = 0;
  for (const [index, line] of lineItems.entries()) {
    const lineNo = String(index + 1);
    const name = `${document} line ${lineNo}`;
    const amount = Number(line.amount);
    if (line.amount === null || line.amount === "" || !Number.isFinite(amount)) {
      return stop(`MAPPING_INCOMPLETE: ${name} has no valid amount.`);
    }
    if (amount < 0) return stop(`VALIDATION_ERROR: ${name} has a negative amount (${line.amount}).`);
    if (Number(line.taxAmount || 0) !== 0) {
      return stop(`TAX_NOT_SUPPORTED: ${name} has tax (${line.taxAmount}); Rillet credit memos need a tax rate DealHub doesn't send.`);
    }
    // Own keys only: a chargeId such as "__proto__" must not reach an object's built-ins.
    if (typeof line.chargeId !== "string" || !Object.hasOwn(catalog.planOfCharge, line.chargeId)) {
      return stop(`MAPPING_INCOMPLETE: ${name} has no plan for its charge.`);
    }
    const charge = Object.hasOwn(charges, line.chargeId) ? charges[line.chargeId] : null;
    const sku = skuOf(catalog, catalog.planOfCharge[line.chargeId]);
    if (!sku) return stop(`MAPPING_INCOMPLETE: ${name}${charge ? ` (${charge})` : ""} has no product SKU.`);

    const decimals = currencyDecimals(currency);
    total += toMinor(amount, decimals);
    lines.push({ id: lineNo, lineNo, charge, sku, amount: (toMinor(amount, decimals) / 10 ** decimals).toFixed(decimals), ...period(line) });
  }
  if (total === 0) return stop(`VALIDATION_ERROR: ${document} has a zero total.`);
  const skus = [...new Set(lines.map((line) => line.sku))];
  if (skus.length > MAX_SKUS) {
    return stop(
      `VALIDATION_ERROR: ${document} has ${skus.length} distinct SKUs; Rillet product lookups take at most ${MAX_SKUS} per credit memo.`,
    );
  }
  return { data: { valid: true, document, skus, lines } };
};

// The plan's product's SKU, trimmed, or null when any link is missing or the SKU is unusable (as Check Lines).
function skuOf(catalog, planId) {
  const productId = Object.hasOwn(catalog.plans, planId) ? catalog.plans[planId] : null;
  if (typeof productId !== "string" || !Object.hasOwn(catalog.products, productId)) return null;
  const sku = catalog.products[productId];
  const trimmed = typeof sku === "string" ? sku.trim() : "";
  return trimmed.length > 0 && trimmed.length <= MAX_SKU_LENGTH && !CONTROL_CHARACTERS.test(trimmed) ? trimmed : null;
}

// Period ends are exclusive in Subskribe and inclusive in Rillet, so one day is taken off; never before the start.
function period(line) {
  const start = Number(line.startDate);
  const end = Number(line.endDate);
  if (!line.startDate || !line.endDate || !Number.isFinite(start) || !Number.isFinite(end)) return { start: null, end: null };
  const first = toDay(start);
  const last = toDay(end - DAY);
  return { start: first, end: last < first ? first : last };
}

// As credit-memo-payload.cjs: a whole hour is a local midnight (nearest UTC midnight), anything else its UTC day.
function toDay(seconds) {
  const day = seconds % 3600 === 0 ? Math.round(seconds / DAY) : Math.floor(seconds / DAY);
  return new Date(day * DAY * 1000).toISOString().slice(0, 10);
}

// Amount in minor units (cents) as an integer, so float noise (0.1 + 0.2) rounds away.
function toMinor(value, decimals) {
  return Math.round(Number(value) * 10 ** decimals);
}

function currencyDecimals(currency) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
}
