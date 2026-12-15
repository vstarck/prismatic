// DealHub account custom fields → Rillet customer metadata (design 2026-12-15): the page's mapping × the account's
// customFields. DealHub is the source of truth: a field it shows empty is cleared, but only from an account event (a
// copy carried by Invoice Posted or Credit Memo Sync may be older). Never fails the account: problems are warnings.
const MAX_LENGTH = 256;
const NONE = { hasMetadata: false, metadata: {}, cleared: [], warnings: [] };

module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults.getAccountInput.results;
  if (!stepResults.buildAccountResponse.results.customerId) return { data: NONE };

  const warnings = [];
  const rows = mappingRows(configVars["Account Custom Field Map"], warnings);
  const customFields = input.customFields;
  if (!rows.length || !customFields || typeof customFields !== "object") {
    if (rows.length) logger.info("Account custom fields: the account event carried none.");
    for (const warning of warnings) logger.warn(`Account custom fields: ${warning}`);
    return { data: { ...NONE, warnings } };
  }
  const fields = Object.values(customFields).filter((f) => f && typeof f === "object");

  const metadata = {};
  const source = {}; // Rillet key → the DealHub field that filled it
  const emptyKeys = new Map(); // Rillet key → true while every field mapped to it is present and empty
  for (const row of rows) {
    const field = findField(fields, row.dealhub);
    if (!field) {
      const sent = fields.map((f) => f.name).filter(Boolean);
      logger.info(`Account custom fields: DealHub sent no ${row.dealhub} (it sent ${sent.length ? sent.join(", ") : "none"}).`);
      emptyKeys.set(row.rillet, false);
      continue;
    }
    const text = valueOf(field);
    if (!text) {
      if (!emptyKeys.has(row.rillet)) emptyKeys.set(row.rillet, true);
      continue;
    }
    emptyKeys.set(row.rillet, false);
    if (text.length > MAX_LENGTH) {
      warnings.push(`${row.dealhub} is longer than ${MAX_LENGTH} characters`);
      continue;
    }
    if (row.rillet in metadata) {
      warnings.push(`${row.dealhub} not sent: ${row.rillet} already takes ${source[row.rillet]}`);
      continue;
    }
    metadata[row.rillet] = text;
    source[row.rillet] = row.dealhub;
  }

  const set = Object.keys(metadata);
  const cleared = input.calledFromInvoicePosted === true
    ? []
    : [...emptyKeys].filter(([key, empty]) => empty && !(key in metadata)).map(([key]) => key);
  for (const key of cleared) metadata[key] = null;

  if (set.length) logger.info(`Account custom fields to write: ${set.join(", ")}`);
  if (cleared.length) logger.info(`Account custom fields cleared: ${cleared.join(", ")}`);
  for (const warning of warnings) logger.warn(`Account custom fields: ${warning}`);
  return { data: { hasMetadata: Object.keys(metadata).length > 0, metadata, cleared, warnings } };
};

// The page's mapping as rows with both sides filled, in DealHub name order (as the page shows it): the object, or its
// JSON text. A `customFields.` prefix is tolerated.
function mappingRows(value, warnings) {
  let saved = value;
  if (typeof saved === "string") {
    if (!saved.trim()) return [];
    try {
      saved = JSON.parse(saved);
    } catch {
      warnings.push("the Account Custom Field Map is not valid JSON");
      return [];
    }
  }
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return [];
  return Object.entries(saved)
    .sort(([a], [b]) => a.toLowerCase().localeCompare(b.toLowerCase()))
    .map(([dealhub, rillet]) => ({
      dealhub: String(dealhub ?? "").trim().replace(/^customFields\./, ""),
      rillet: String(rillet ?? "").trim(),
    }))
    .filter((row) => row.dealhub && row.rillet);
}

// The DealHub field by name, else by label, case-insensitively.
function findField(fields, wanted) {
  const same = (n) => typeof n === "string" && n.toLowerCase() === wanted.toLowerCase();
  return fields.find((f) => same(f.name)) ?? fields.find((f) => same(f.label));
}

// DealHub's value; else the selections joined "; " (as DealHub joins them). Single line, trimmed; "" when empty.
function valueOf(field) {
  let text = typeof field.value === "string" ? field.value : field.value == null ? "" : String(field.value);
  if (!text.trim() && Array.isArray(field.selections)) text = field.selections.map(String).join("; ");
  return text.replace(/\s*[\r\n]+\s*/g, " ").trim();
}
