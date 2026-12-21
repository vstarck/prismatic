// DealHub invoice fields → Rillet invoice metadata, one write: custom fields (design 2026-12-11) from invoice.customFields,
// then the standard rows the admin added (2026-12-18) from the trigger's dataPayload.invoice (their Notes never read).
// A Rillet key already filled warns. Never fails the invoice: warnings name fields, never values.
const MAX_LENGTH = 256;
// Never sent, even typed while DealHub can't be listed: personal data (as the rillet component's dropdown leaves out).
const PERSONAL_FIELDS = new Set(["generatedBy"]);

module.exports = async ({ logger, configVars }, stepResults) => {
  const warnings = [];
  const fields = Object.values(stepResults.getInvoicePayload.results.invoice?.customFields ?? {}).filter(
    (f) => f && typeof f === "object",
  );
  const invoice = stepResults.invoicePostedTrigger?.results?.body?.data?.dataPayload?.invoice ?? {};

  const candidates = []; // { dealhub, rillet, text }: custom rows first, then standard rows
  const absent = []; // mapped custom fields the event didn't carry: info, not a warning (option C, 2026-12-15)
  for (const row of mappingRows(configVars["Invoice Custom Field Map"], warnings)) {
    const field = findField(fields, row.dealhub);
    if (field) candidates.push({ ...row, text: valueOf(field) });
    else absent.push(row.dealhub);
  }
  if (absent.length) {
    const sent = fields.map((f) => f.name).filter(Boolean);
    logger.info(`Invoice fields not on this invoice: ${absent.join(", ")} (DealHub sent ${sent.join(", ") || "none"})`);
  }
  for (const row of standardRows(configVars["Invoice Standard Field Map"], warnings)) {
    if (PERSONAL_FIELDS.has(row.dealhub)) warnings.push(`${row.dealhub} not sent: personal data`);
    else candidates.push({ ...row, text: standardValue(invoice, row.dealhub) });
  }

  // Null-prototype maps, checked by own key: inherited names (toString, __proto__) are ordinary keys here.
  const metadata = Object.create(null);
  const source = Object.create(null); // Rillet key → the DealHub field that filled it
  for (const { dealhub, rillet, text } of candidates) {
    if (!text) continue;
    if (text.length > MAX_LENGTH) {
      warnings.push(`${dealhub} is longer than ${MAX_LENGTH} characters`);
      continue;
    }
    if (Object.hasOwn(metadata, rillet)) {
      warnings.push(`${dealhub} not sent: ${rillet} already takes ${source[rillet]}`);
      continue;
    }
    metadata[rillet] = text;
    source[rillet] = dealhub;
  }

  const keys = Object.keys(metadata);
  if (keys.length) logger.info(`Invoice fields to write: ${keys.join(", ")}`);
  for (const warning of warnings) logger.warn(`Invoice fields: ${warning}`);
  // A plain object for the step result; spreading keeps `__proto__` as an own key.
  return { data: { hasMetadata: keys.length > 0, metadata: { ...metadata }, warnings } };
};

// The page's mapping as rows with both sides filled: the object (in DealHub name order, as the page shows it), v36's
// rows (in saved order), or the JSON text of either. A `customFields.` prefix is tolerated.
function mappingRows(value, warnings) {
  const saved = parsed(value, "Invoice Custom Field Map", warnings);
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

// The added standard rows, in saved order, with both sides filled: the list or its JSON text; anything else: none.
function standardRows(value, warnings) {
  const saved = parsed(value, "Invoice Standard Field Map", warnings);
  if (!Array.isArray(saved)) return [];
  return saved
    .map((row) => ({
      dealhub: String(row?.["DealHub Field"] ?? "").trim(),
      rillet: String(row?.["Rillet Field"] ?? "").trim(),
    }))
    .filter((row) => row.dealhub && row.rillet);
}

// A form's saved value, parsed when it's JSON text; "" or blank: null; malformed: null, warned.
function parsed(value, name, warnings) {
  if (typeof value !== "string") return value;
  if (!value.trim()) return null;
  try {
    return JSON.parse(value);
  } catch {
    warnings.push(`the ${name} is not valid JSON`);
    return null;
  }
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

// A standard field's value: the invoice's own property, text (single line) or a finite number (0 included); else "".
function standardValue(invoice, name) {
  if (!invoice || typeof invoice !== "object" || !Object.hasOwn(invoice, name)) return "";
  const value = invoice[name];
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.replace(/\s*[\r\n]+\s*/g, " ").trim() : "";
}
