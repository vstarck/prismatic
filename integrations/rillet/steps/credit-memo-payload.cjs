// Credit Memo Sync (design 2026-12-09, as Campfire's): a posted, standalone DealHub credit memo. Checks the memo and hands
// on what later steps read, plus Account Sync's request (Invoice Posted's shape). { valid: false, response: { error } }
// feeds "Return Input Error" (the router reads `error` as FAILURE).
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const stop = (error) => ({ data: { valid: false, response: { error } } });
  const data = stepResults.creditMemoSyncTrigger.results.body?.data;
  if (!data || typeof data !== "object") return stop("MAPPING_INCOMPLETE: the credit memo event has no body.");

  const dataPayload = data.dataPayload || {};
  const creditMemo = dataPayload.creditMemo;
  if (!creditMemo || typeof creditMemo !== "object") return stop("MAPPING_INCOMPLETE: the event has no credit memo.");
  const number = String(creditMemo.creditMemoNumber || "").trim();
  if (!number) return stop("MAPPING_INCOMPLETE: the credit memo has no creditMemoNumber.");
  const document = `credit memo ${number}`;
  if (creditMemo.status !== "POSTED") {
    return stop(`VALIDATION_ERROR: ${document} is ${creditMemo.status || "without a status"}, not POSTED.`);
  }
  const account = dataPayload.account || data.account;
  if (!account || !account.id) return stop(`MAPPING_INCOMPLETE: ${document} has no account id.`);
  const currency = String(creditMemo.currencyCode || "").trim().toUpperCase();
  if (!currency) return stop(`MAPPING_INCOMPLETE: ${document} has no currency.`);
  const lineItems = (creditMemo.lineItems || []).filter(Boolean);
  if (lineItems.length === 0) return stop(`MAPPING_INCOMPLETE: ${document} has no lines.`);
  const when = Number(creditMemo.creditMemoDate ?? creditMemo.postedDate);
  if (!Number.isFinite(when)) return stop(`MAPPING_INCOMPLETE: ${document} has no date.`);

  // Memo lines carry only chargeId: charge → plan → product → sku. fromEntries keeps odd keys ("__proto__") as data.
  const plans = Object.entries(dataPayload.plans || {}).filter(([, plan]) => plan && typeof plan === "object");
  const charges = plans.flatMap(([, plan]) => (plan.charges || []).filter((charge) => charge && charge.id));
  const products = Object.entries(dataPayload.products || {}).filter(([, product]) => product && typeof product === "object");

  return {
    data: {
      valid: true,
      number,
      document,
      date: notAfterToday(toDay(when)),
      currency,
      entity: dataPayload.entity ? pick(dataPayload.entity, ["entityId", "displayId", "name"]) : null,
      customerExternalId: data.customerExternalId || null,
      lineItems,
      charges: Object.fromEntries(charges.map((charge) => [charge.id, charge.displayName || charge.name || null])),
      catalog: {
        planOfCharge: Object.fromEntries(
          plans.flatMap(([planId, plan]) => (plan.charges || []).filter((c) => c && c.id).map((c) => [c.id, planId])),
        ),
        plans: Object.fromEntries(plans.map(([planId, plan]) => [planId, plan.productId ?? null])),
        products: Object.fromEntries(products.map(([productId, product]) => [productId, product.sku ?? null])),
      },
      idempotencyKey: `dealhub:credit-memo:${number}`,
      accountSyncRequest: {
        calledFromInvoicePosted: true,
        eventType: "Credit Memo Sync",
        entityId: account.id,
        customerExternalId: data.customerExternalId || null,
        syncSourceId: number,
        syncSourceDocument: document, // Account Sync's failure names the memo, not an invoice
        dataPayload: {
          account: { ...pick(account, ["id", "name", "updatedOn"]), customFields: customFieldsOf(dataPayload.account, data.account) },
          accountSyncData: pick(dataPayload.accountSyncData || {}, ["objectType", "erpInternalId"]),
          billingAddress: null,
          billingEmail: null,
        },
      },
    },
  };
};

// The account's custom fields (account custom fields design 2026-12-15): dataPayload.account's, else the envelope's.
function customFieldsOf(...accounts) {
  const found = accounts.find((a) => a?.customFields && typeof a.customFields === "object");
  return found ? found.customFields : null;
}

function pick(object, keys) {
  return Object.fromEntries(keys.map((key) => [key, object[key] ?? null]));
}

// DealHub dates are Unix seconds. A whole hour is a local midnight: the nearest UTC midnight's date, as invoice dates.
// Anything else is a timestamp (memo dates are, 2026-12-08): its UTC day. Known gap: a memo made in the last hours of a
// local day west of UTC gets the next day.
function toDay(seconds) {
  const day = seconds % 3600 === 0 ? Math.round(seconds / DAY) : Math.floor(seconds / DAY);
  return new Date(day * DAY * 1000).toISOString().slice(0, 10);
}

function notAfterToday(date) {
  const today = new Date().toISOString().slice(0, 10);
  return date > today ? today : date;
}
