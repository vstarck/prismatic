// DealHub invoice custom fields → Rillet invoice metadata (design 2026-12-11). The rows come from the Custom Fields page
// ("Invoice Custom Fields": { "DealHub Custom Field", "Rillet Field" }); the values from the event's invoice.customFields,
// keyed by definition id, each { type, name, label, value, selections }. Every type goes as DealHub's own `value`, the
// text DealHub shows (a multi-select: choices joined "; "); Rillet takes single-line text up to 256 characters. Never
// fails the invoice: what can't be sent is a warning, and warnings name fields, never values.
const MAX_LENGTH = 256;

module.exports = async ({ logger, configVars }, stepResults) => {
  const warnings = [];
  const rows = mappingRows(configVars["Invoice Custom Fields"], warnings);
  const fields = Object.values(stepResults.getInvoicePayload.results.invoice?.customFields ?? {}).filter(
    (f) => f && typeof f === "object",
  );

  const metadata = {};
  const source = {}; // Rillet key → the DealHub field that filled it
  for (const row of rows) {
    const field = findField(fields, row.dealhub);
    if (!field) {
      const sent = fields.map((f) => f.name).filter(Boolean);
      warnings.push(`DealHub sent no ${row.dealhub} (it sent ${sent.length ? sent.join(", ") : "none"})`);
      continue;
    }
    const text = valueOf(field);
    if (!text) continue;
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

  const keys = Object.keys(metadata);
  if (keys.length) logger.info(`Custom fields to write: ${keys.join(", ")}`);
  for (const warning of warnings) logger.warn(`Custom fields: ${warning}`);
  return { data: { hasMetadata: keys.length > 0, metadata, warnings } };
};

// The page's rows with both sides filled (an array or its JSON text). A `customFields.` prefix is tolerated.
function mappingRows(value, warnings) {
  let rows = value;
  if (typeof rows === "string") {
    if (!rows.trim()) return [];
    try {
      rows = JSON.parse(rows);
    } catch {
      warnings.push("the Invoice Custom Fields mapping is not valid JSON");
      return [];
    }
  }
  return (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      dealhub: String(row?.["DealHub Custom Field"] ?? "").trim().replace(/^customFields\./, ""),
      rillet: String(row?.["Rillet Field"] ?? "").trim(),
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
