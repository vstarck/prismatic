// Wizard form of "Entity Subsidiary Mapping" (a jsonForm data source, run when the wizard shows the page): rows of
// DealHub entity (typed: DealHub has no entity list) → Rillet subsidiary, from the connection's legal entities.
const HOSTS = { sandbox: "https://sandbox.api.rillet.com", production: "https://api.rillet.com" };

module.exports = async (context, { connection }) => {
  const { subsidiaries, problem } = await listLegalEntities(connection?.fields ?? {});
  const subsidiary = subsidiaries.length
    ? {
        type: "string",
        title: "Rillet Subsidiary",
        oneOf: subsidiaries.map((s) => ({ title: `${s.legal_name || s.trade_name} (${s.currency})`, const: s.id })),
      }
    : { type: "string", title: "Rillet Subsidiary", description: `Rillet subsidiary id. ${problem}` };

  const schema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        "DealHub Entity": { type: "string", description: "The DealHub entity id (ENT-…) or display id (ENT-1)." },
        "Rillet Subsidiary": subsidiary,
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
