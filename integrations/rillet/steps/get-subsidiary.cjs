// The Rillet subsidiary of the invoice's DealHub entity, from the wizard's "Entity Subsidiary Mapping" (PRD Story 1: no
// default; Story 8: SUBSIDIARY_NOT_MAPPED). A row names the entity by its id (ENT-…) or display id (ENT-1).
module.exports = async ({ logger, configVars }, stepResults) => {
  const { invoice, entity } = stepResults.getInvoicePayload.results;
  assert(entity, `MAPPING_INCOMPLETE: invoice ${invoice.invoiceNumber} has no entity.`);
  const label = entity.name || entity.displayId || entity.entityId;

  const keys = [entity.entityId, entity.displayId].filter(Boolean).map((k) => k.toLowerCase());
  const matches = rows(configVars["Entity Subsidiary Mapping"])
    .filter((row) => keys.includes(String(row["DealHub Entity"] ?? "").trim().toLowerCase()))
    .map((row) => String(row["Rillet Subsidiary"] ?? "").trim())
    .filter(Boolean);
  const subsidiaries = [...new Set(matches)];

  assert(
    subsidiaries.length > 0,
    `SUBSIDIARY_NOT_MAPPED: Entity ${label} has no Rillet subsidiary. Map it in the Prismatic wizard, then resync.`,
  );
  assert(
    subsidiaries.length === 1,
    `MAPPING_INCOMPLETE: entity ${label} is mapped to ${subsidiaries.length} Rillet subsidiaries in the wizard.`,
  );
  return { data: { subsidiaryId: subsidiaries[0] } };
};

// The saved table: an array of rows (as DealHub's other integrations read it), or the same as JSON text.
function rows(mapping) {
  if (typeof mapping !== "string" || !mapping.trim()) return Array.isArray(mapping) ? mapping : [];
  try {
    const value = JSON.parse(mapping);
    return Array.isArray(value) ? value : [];
  } catch {
    throw new Error('MAPPING_INCOMPLETE: config var "Entity Subsidiary Mapping" is not a valid table.');
  }
}

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
