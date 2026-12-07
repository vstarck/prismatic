// On demand (design 2026-12-07): { invoiceIds } syncs those Rillet invoices; else { since } (ISO date-time, default 3
// days ago) syncs every invoice whose payments changed after it. No body is {}. Catches up what the webhook missed, e.g.
// a payment DealHub refused on an invoice that gets no further payment.
const DAYS = 3;

module.exports = async ({ logger, configVars }, stepResults) => {
  const body = stepResults.rilletPaymentsSyncTrigger.results.body.data;
  const data = body === undefined || body === null || body === "" ? {} : body;
  if (typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Rillet Payments Sync expects { since } or { invoiceIds }");
  }

  if (data.invoiceIds !== undefined) {
    const ids = Array.isArray(data.invoiceIds) ? data.invoiceIds : [];
    const invoiceIds = [...new Set(ids.map((id) => (typeof id === "string" ? id.trim() : "")))];
    if (!invoiceIds.length || invoiceIds.includes("")) {
      throw new Error("Rillet Payments Sync: invoiceIds must be a non-empty list of Rillet invoice ids");
    }
    return { data: { since: null, invoiceIds, list: false } };
  }

  const given = typeof data.since === "string" ? data.since.trim() : data.since;
  const since = given === undefined ? new Date(Date.now() - DAYS * 86400000).toISOString() : given;
  if (typeof since !== "string" || Number.isNaN(Date.parse(since))) {
    throw new Error("Rillet Payments Sync: since must be an ISO 8601 date-time");
  }
  return { data: { since, invoiceIds: null, list: true } };
};
