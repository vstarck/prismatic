// Wizard form of "Entity Subsidiary Mapping" (a jsonForm data source, run when the wizard shows the page): rows of
// DealHub entity → Rillet subsidiary, from the connection's legal entities. The DealHub entities are a dropdown only
// with the demo/dev "DealHub API Key" (contextValue); otherwise the entity is typed. Temporary (design 2026-12-07): an
// optional DealHub bank account per row, used by Sync Payment, until DealHub's "bank account required" flag is off.
const HOSTS = { sandbox: "https://sandbox.api.rillet.com", production: "https://api.rillet.com" };
const DEALHUB_HOST = "https://service-eu3-billy.dealhub.io"; // demo/dev: the DEV tenant's host
const BANK_ACCOUNT = {
  type: "string",
  title: "DealHub Bank Account",
  description:
    "BANK-…: the DealHub bank account for payments on this subsidiary's invoices. " +
    "Empty: the DealHub Bank Account Id setting.",
};

module.exports = async (context, { connection, contextValue }) => {
  const [{ subsidiaries, problem }, dealhub] = await Promise.all([
    listLegalEntities(connection?.fields ?? {}),
    listEntities(String(contextValue ?? "").trim()),
  ]);
  const subsidiary = subsidiaries.length
    ? {
        type: "string",
        title: "Rillet Subsidiary",
        oneOf: subsidiaries.map((s) => ({ title: `${s.legal_name || s.trade_name} (${s.currency})`, const: s.id })),
      }
    : { type: "string", title: "Rillet Subsidiary", description: `Rillet subsidiary id. ${problem}` };
  const entity = dealhub.entities.length
    ? {
        type: "string",
        title: "DealHub Entity",
        oneOf: dealhub.entities.map((e) => ({ title: entityTitle(e), const: e.entityId })),
      }
    : {
        type: "string",
        title: "DealHub Entity",
        description: `The DealHub entity id (ENT-…) or display id (ENT-1). ${dealhub.problem}`.trim(),
      };

  const schema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        "DealHub Entity": entity,
        "Rillet Subsidiary": subsidiary,
        "DealHub Bank Account": BANK_ACCOUNT,
      },
      required: ["DealHub Entity", "Rillet Subsidiary"],
    },
  };
  const uiSchema = { type: "VerticalLayout", elements: [{ type: "Control", scope: "#" }] };
  return { schema, uiSchema, data: [] };
};

// Legal entities only: an ELIMINATION subsidiary consolidates and is never invoiced. `problem` never holds the key.
async function listLegalEntities({ environment, apiKey }) {
  const host = HOSTS[String(environment || "").toLowerCase()];
  if (!host || !apiKey) {
    return { subsidiaries: [], problem: "Fill in the Rillet Connection first to pick from a list." };
  }

  let response;
  try {
    response = await fetch(`${host}/subsidiaries`, {
      headers: { Accept: "application/json", Authorization: `Bearer ${apiKey}`, "X-Rillet-API-Version": "4" },
      signal: AbortSignal.timeout(15_000), // a hung call would hang the wizard page
    });
  } catch {
    return { subsidiaries: [], problem: "Couldn't list Rillet subsidiaries (network error)." };
  }
  if (!response.ok) {
    return { subsidiaries: [], problem: `Couldn't list Rillet subsidiaries (HTTP ${response.status}).` };
  }

  const { subsidiaries } = await response.json().catch(() => ({}));
  const legal = (subsidiaries ?? []).filter((s) => s?.type === "LEGAL_ENTITY" && s.id);
  return { subsidiaries: legal, problem: legal.length ? "" : "Rillet has no legal entity subsidiary to pick from." };
}

function entityTitle(entity) {
  return entity.name ? `${entity.name} (${entity.displayId})` : entity.displayId;
}

// The tenant's DealHub entities (GET /entities with X-API-Key). Only ids and names are read: an entity also carries a
// company contact. No key: no call, typed. `problem` never holds the key or a response body.
async function listEntities(apiKey) {
  if (!apiKey) return { entities: [], problem: "" };

  let response;
  try {
    response = await fetch(`${DEALHUB_HOST}/entities`, {
      headers: { Accept: "application/json", "X-API-Key": apiKey },
      signal: AbortSignal.timeout(15_000), // a hung call would hang the wizard page
    });
  } catch {
    return { entities: [], problem: "Couldn't list DealHub entities (network error)." };
  }
  if (!response.ok) {
    return { entities: [], problem: `Couldn't list DealHub entities (HTTP ${response.status}).` };
  }

  const list = await response.json().catch(() => null);
  const entities = (Array.isArray(list) ? list : [])
    .filter((e) => e?.entityId)
    .map((e) => ({ entityId: e.entityId, displayId: e.displayId || e.entityId, name: e.name || "" }));
  return { entities, problem: entities.length ? "" : "DealHub has no entity to pick from." };
}
