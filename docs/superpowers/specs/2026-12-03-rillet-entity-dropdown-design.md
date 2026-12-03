# Subsidiaries form: DealHub entities in a dropdown (design, short)

Arc 0005, TARGET Q11. Approach chosen by the maintainer 2026-12-03: the form goes back into the integration (a `code`
data source, as v17); "Rillet should only know about Rillet". **Demo/dev only:** the client demos the integration on
DEV; the DealHub API key is a demo/dev credential.

## Intent
The Subsidiaries page offers the tenant's DealHub entities in a dropdown instead of a typed id, for the demo.

Non-goals: a production design (the right home is a `dealhub-billy` data source: TODO "Later"); pre-filling rows from
the entities' `erpId`; any change to the rillet component (v20 keeps `subsidiaryMapping`, the integration stops using it)
or to Get Subsidiary.

## Facts
- `GET https://service-eu3-billy.dealhub.io/entities` with `X-API-Key: <key>` → 200, an array of `{ entityId,
  displayId, name, functionalCurrency, erpId, companyContact (personal data), … }` (2026-12-03,
  `docs/apps/dealhub-billy.md`). `api.app.subskribe.com` rejects an EU tenant's key. The key never expires.
- A `code` data source takes `code`, `connection` and `contextValue` inputs; DealHub's NetSuite export feeds
  `contextValue` from a (boolean) config var (`netsuite-v-1-export.yml`, "Address Mapping (Optional)"). A string config
  var there is UNVERIFIED but the same mechanism.
- v17's form (`git show 53b92f8:integrations/rillet/steps/subsidiary-form.cjs`) and its YAML (`jsonForm()` in
  `build-yaml.mjs` at `53b92f8`) are the starting point. Saved shape `[{ "DealHub Entity", "Rillet Subsidiary" }]`.

## Design
1. **Config var "DealHub API Key"**: string, empty default, org-only, hidden from the customer, visible to the org
   deployer, on the Configuration page (as "External Reference Type"). Description says demo/dev only.
2. **Form** `steps/subsidiary-form.cjs` (v17's, extended): inputs `connection` = Rillet Connection, `contextValue` =
   DealHub API Key. Rillet subsidiaries as in v17 (LEGAL_ENTITY only). DealHub entities: `GET <host>/entities` with
   `X-API-Key`, host a constant `https://service-eu3-billy.dealhub.io` (the DEV tenant's; demo only), 15 s timeout.
   "DealHub Entity" becomes `oneOf { title: "<name> (<displayId>)", const: <entityId> }`, `title: "DealHub Entity"`.
   No key, a failed call or no entities → the typed field of today, its description saying why (status only, never
   the key or a body). Only `entityId`, `displayId` and `name` are read (no contacts).
3. **Saved value unchanged** (`entityId`): the demo instance's saved row (`ENT-WNKGYB2` → US) stays valid; Get
   Subsidiary unchanged.

## Risks
- The string config var as `contextValue` is unverified: a designer check before publishing.
- Re-opening the Subsidiaries page with a saved row whose entity isn't in the list (never the case today: all 3 are).

## Tasks
Test-first (form: both lists, each fallback, no key or body in text, contacts never read); YAML (config var, jsonForm
from code, rillet data source no longer referenced), README, TARGET log; review; release (backup, import, publish) and a
designer check of the page with the key set and empty.
