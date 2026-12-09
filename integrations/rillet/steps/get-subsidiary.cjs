// The Rillet subsidiary of the invoice's (or credit memo's) DealHub entity, from the wizard's "Entity Subsidiary Mapping"
// (PRD Story 1: no default; Story 8: SUBSIDIARY_NOT_MAPPED). A row names the entity by its id (ENT-…) or display id (ENT-1).
module.exports = async ({ logger, configVars }, stepResults) => {
  const { entity, document } = (stepResults.getInvoicePayload ?? stepResults.getCreditMemoPayload).results;
  assert(entity, `MAPPING_INCOMPLETE: ${document} has no entity.`);

  const names = [entity.entityId, entity.displayId].filter(Boolean).map(normalize);
  const rowsForEntity = rows(configVars["Entity Subsidiary Mapping"]).filter((row) =>
    names.includes(normalize(row["DealHub Entity"])),
  );
  const subsidiaryIds = rowsForEntity.map((row) => String(row["Rillet Subsidiary"] ?? "").trim()).filter(Boolean);
  const subsidiaries = [...new Set(subsidiaryIds)];

  const label = entity.name || entity.displayId || entity.entityId;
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

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

// The saved table. Prismatic's API stores it as JSON text; DealHub's other integrations read it as an array: both work.
function rows(mapping) {
  if (Array.isArray(mapping)) return mapping;
  if (typeof mapping !== "string" || !mapping.trim()) return [];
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
