// DealHub invoice custom fields → Rillet invoice metadata (design 2026-12-11): the page's mapping (v29's object, or v36's
// rows) × the event's invoice.customFields. Each type goes as DealHub's own `value`, single line, ≤ 256 characters.
// Never fails the invoice: what can't be sent is a warning naming fields, never values.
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

// The page's mapping as rows with both sides filled: the object (in DealHub name order, as the page shows it), v36's
// rows (in saved order), or the JSON text of either. A `customFields.` prefix is tolerated.
function mappingRows(value, warnings) {
  let saved = value;
  if (typeof saved === "string") {
    if (!saved.trim()) return [];
    try {
      saved = JSON.parse(saved);
    } catch {
      warnings.push("the Invoice Custom Fields mapping is not valid JSON");
      return [];
    }
  }
  if (!saved || typeof saved !== "object") return [];
  const pairs = Array.isArray(saved)
    ? saved.map((row) => [row?.["DealHub Custom Field"], row?.["Rillet Field"]])
    : Object.entries(saved).sort(([a], [b]) => a.toLowerCase().localeCompare(b.toLowerCase()));
  return pairs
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
