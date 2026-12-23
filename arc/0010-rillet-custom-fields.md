---
id: 0010
title: Rillet custom fields (DealHub invoice custom fields → Rillet metadata)
status: active
started: 2026-12-11
finished:
depends_on: [0005]
---

# 0010. Rillet custom fields

## Goal
An admin maps DealHub invoice custom fields to Rillet invoice metadata on a wizard page ("Custom Fields", Subsidiaries'
format, dropdowns on both sides), and posted invoices reach Rillet with those values. Design
`docs/superpowers/specs/2026-12-11-rillet-custom-fields-design.md`.

## Out of scope
Account custom fields (none in DealHub's UI yet; built generic for later), line custom fields, Rillet pick-list fields
(dimensions), DealHub standard fields, updates after posting.

## Exit criteria
- [x] The "Custom Fields" page lists DealHub's invoice custom fields and Rillet's invoice metadata fields as dropdowns (instance wizard, DEV)
- [x] A DEV invoice posted with mapped custom fields shows the values as Rillet invoice metadata
- [ ] A custom field problem never fails the invoice; DealHub's message says what wasn't written
- [x] Tests (`npm test`, component vitest), component published, build sheet and importable YAML committed

## Tasks
- [x] Spike: a page's data source sees the Billy connection in `context.configVars`; DealHub's schema lists the fields (2026-12-11)
- [x] Design approved (2026-12-11)
- [x] DEV event capture: STRING, PICKLIST and MULTISELECT values in a posted invoice's event (INV-000013, 2026-12-11)
- [x] Plans: `docs/superpowers/plans/2026-12-11-rillet-custom-fields-{component,integration}.md` (2026-12-11)
- [x] Component rillet v27 (DealHub module, Metadata Field Mapping, Update Invoice Metadata), published (2026-12-11)
- [x] Integration (page, Map/Note Custom Fields, write), release, end to end (v36 released 2026-12-11; end to end on v37, 2026-12-14)
- [x] Page layout B chosen in the playground; spec amended, plan written (2026-12-14)
- [x] rillet v29–v31 (layout B, page text, alignment) and integration v37 (new key), release, end to end (2026-12-14)

## Open questions
- ~~Will DealHub accounts carry custom fields for Rillet tenants, and from where? (Account section)~~ Not without a
  Billy change (2026-12-18, log).

## Log
- 2026-12-11: Arc opened. Maintainer picked approach A (dropdowns on both sides; the DealHub part behind a module with a contract; "the component knows only Rillet" is a guideline). Spike passed (approved imports; backup `d20114f`; draft restored, 0 diffs). Builder check raised four questions: event shape and picklist `selections` (to capture on DEV), Resync after SUCCESS (DealHub refuses it: values missed at Post are fixed by hand in Rillet, builder's call), instance wizard vs designer (checked at release; typed fallback).
- 2026-12-11: Design approved. Correction while planning: on success the router sends DealHub its own text (TARGET Q24), so custom field warnings live in the run's logs (and the response's `message`), not in DealHub. Plans written (component v27, integration).
- 2026-12-11: rillet v27 built (DealHub `8751630`..`4fea55f`): DealHub module, Update Invoice Metadata, Metadata Field Mapping; 277 tests, builder check PASS, surface +updateInvoiceMetadata +metadataMapping. Maintainer created `metadata.po_reference` (PO Reference, INVOICE) in the sandbox; live read PASS; approved live write on INV-TEST-1208 PASS (value with quotes, `<>`, `;` read back unchanged). Waiting: push + publish v27 (maintainer).
- 2026-12-11: Integration built and reviewed (Opus; one fix: Note Custom Fields never forwards a whole error object). Merged to main (`bcddb37`, 515 tests). DEV draft replace-imported (approved): backup == the restored v35 source (`d20114f`, unchanged), re-export == `rillet.yml` (0 diffs), the 11 flow test URLs unchanged. Next: designer checks (page, runs 4, 21, 21 with a bad key), publish v36.
- 2026-12-11: Designer checks on the DEV draft (approved). Custom Fields page: label shown, Rillet Field dropdown lists "PO Reference", a saved row reopens intact (panel headed `custom_field_1`). **DealHub column typed** ("The DealHub connection is not set up yet."), so no pre-filled rows: the component's data source didn't get the Billy connection from `context.configVars` (the spike's code data source did, but it also had an input wired to that connection). Run 21 (`INV-TEST-1208-cf`, Rillet `1dcbb0d3-…`): created; Map Custom Fields → `metadata.po_reference` = "wrtitten value", no warnings; Update Invoice Metadata `held: false`; Rillet `GET …/metadata` reads it back; response `{ id, tranId }` without `message`. Run 21 re-sent: Find Invoice found it, same response, written again, still one invoice (covers run 4's path). Next: rillet v28 (diagnostics + a Billy connection input).
- 2026-12-11: rillet v28 built (DealHub `0105e27`): Metadata Field Mapping takes a "DealHub Billy Connection" connection input (read first; the config var lookup stays as fallback) and, when DealHub can't be listed, its description says what the page saw (config var names, the connection's field names; never values). 281 tests, builder check PASS, surface + one input. Integration pinned to v28 on `feat/rillet-v28` (input wired to cv Dealhub Billy Connection; 515 tests). Waiting: push + publish v28.
- 2026-12-11: rillet v28 published (record committed). Merged to main (`1fbcc83`, 515 tests; validate-yaml valid). Backup `b03fcf9` (== `bcddb37` source), replace-import (approved): re-export == rillet.yml (0 diffs), flow test URLs unchanged. Next: maintainer reopens the Custom Fields page.
- 2026-12-11: Custom Fields page on v28 (maintainer screenshot): DealHub Custom Field is a dropdown (custom_field_1, multifield_1, pickfield_1); the saved custom_field_1 → PO Reference row kept. Exit criterion 1 met in the designer; the instance's own wizard checks after v36.
- 2026-12-11: v36 published to DEV (approved) from `2cdcdba` (draft == rillet.yml, 0 diffs; version id `SW50ZWdyYXRpb246NjMyZDE4YzItZTNhOS00MGExLTlkMjQtMGFlOWNmNTliMTI5`): custom fields, rillet v28. Next: maintainer updates the instance; instance wizard checks; end to end.
- 2026-12-11: Instance on v36 (maintainer): the instance's own Custom Fields page shows the DealHub dropdown (exit criterion 1 met). UI feedback: pre-filled but removable rows, and mapping one DealHub field several times, are wrong. Wanted: no accordion; two columns { DealHub field, read-only | Rillet dropdown or empty }. Playground variants in `.tmp/playground/custom-fields/` (git-ignored): **B** (recommended) an object with one property per DealHub field (stored `{ <dealhub name>: <metadata key> }`; Label | Control rows; no duplicates, new DealHub fields appear even with saved values; a stale key is a test case), **A** the array table with a read-only DealHub column and `disableAdd`/`disableRemove`. Prismatic's playground was down; to try later. B means rillet v29 + Map Custom Fields reading both shapes.
- 2026-12-14: Playground (maintainer screenshots). **A fails**: `disableAdd`/`disableRemove` ignored (add button and
  delete icons still show). **B works**: two columns, None clears a dropdown, no add/remove; the label sits slightly
  above the dropdown (cosmetic). The playground's Data pane is input only: what None stores, and whether a stale key
  survives a save, can't be seen there (checked in the designer at release). Maintainer: go with B; two DealHub fields
  to one Rillet field allowed (first in page order wins, warned, as v36). Spec amended (§2), plan
  `docs/superpowers/plans/2026-12-14-rillet-custom-fields-layout-b.md` (rillet v29, integration v37).
- 2026-12-14: Layout B built (plan executed inline; final review by a fresh reviewer: 1 Important fixed, unlisted DealHub
  no longer marks saved rows gone). rillet v29 published from DealHub `fdaf1a0` (record `3fe061f`); validate-yaml valid.
  Merged to main (`310a9f8`, 519 tests). Backup `363ded7` (draft == v36 source except the designer test configuration
  reference, moved again by Prismatic to `12fa8448…`; build-yaml follows it, `8a9fe6d`). Replace-import (approved):
  re-export == rillet.yml (0 diffs), 11 flow test URLs unchanged. Next: designer checks (page with v36's saved array,
  None, run 21 re-sent), publish v37.
- 2026-12-14: Page text in Campfire's format (maintainer: the form's bold Label couldn't be styled in the playground): rillet v30 (DealHub `13aaa53`, record `f8c9cb4`) drops the intro Label; the Custom Fields page carries h2/p/h3 HTML elements. Merged (`72e01ad`, 519 tests), backup `4512836` (draft == layout B source, 0 diffs), replace-import (approved): re-export 0 diffs, 11 test URLs unchanged. Next: maintainer checks the page and None; run 21 re-sent; publish v37.
- 2026-12-14: Names level with their dropdowns (maintainer picked playground variant D: a non-breaking-space Label above each name): rillet v31 (DealHub `c45c3e6`, record `75fae53`). Merged (`3cee891`, 519 tests), backup `4857033` (draft == page text source, 0 diffs), replace-import (approved): re-export 0 diffs, 11 test URLs unchanged. Next: maintainer checks the page and None; run 21 re-sent; publish v37.
- 2026-12-14: Designer wizard un-submittable on v31 (Finish disabled, no message). Root cause (approved experiment): the test instance still stored v36's array; cleared by API (`updateInstanceConfigVariables`, value ""; old value in `.tmp/sysinst-cv.json`) → Finish works; saved `{"pickfield_1":"metadata.po_reference"}` (untouched rows absent). The real instance has the same kind of array: decide before v37 (new config var key recommended).
- 2026-12-14: Config var renamed "Invoice Custom Fields" → "Invoice Custom Field Map" (maintainer: new key; no renameAttributes so no v36 array carries over). Merged (`26ad6d8`, 520 tests), backup `49302b0` (draft == alignment source), replace-import (approved; Prismatic warned the old var is gone, expected): re-export 0 diffs, 11 test URLs unchanged. Next: maintainer maps custom_field_1 → PO Reference and Finishes; run 21 re-sent; publish v37.
- 2026-12-14: Designer: Custom Fields page saved (Finish works) as `{"custom_field_1":"metadata.po_reference"}` under the new key. Run 21 re-sent (`flows test --yes`, INV-TEST-1208-cf): Map Custom Fields → `metadata.po_reference` = "wrtitten value", warnings []; Find Invoice found it (`1dcbb0d3-…`, no second invoice); Update Invoice Metadata `held: false`; response 200 `{ id, tranId }` without `message`; Rillet `GET …/metadata` reads the value back. (The CLI ends with `status: timed-out` after the last step: its tail, not the flow.) Next: publish v37 (approval).
- 2026-12-14: v37 published to DEV (approved) from `4b06c49` (draft == rillet.yml, 0 diffs; version id `SW50ZWdyYXRpb246NzliMzA3MWItZjEyYy00Y2M4LWEwOTQtOTliNDkyODZjYTI3`): layout B, page text, rillet v31, config var Invoice Custom Field Map. Next: maintainer updates the instance and maps custom_field_1 → PO Reference (new key, nothing carried over); end to end with CF1 filled before Post.
- 2026-12-14: **End to end on the instance (v37)**, exit criteria 1, 2 and 4 met. INV-000014–16 posted with CF1 empty: the events carry `custom_field_1` with no `value` key, Map Custom Fields `hasMetadata: false`, no warnings (by design; but nothing in the logs says a mapped field arrived empty, so it looked like a failure). INV-000017 with CF1 = "test": three Invoice Posted runs (14:53:18 created it, 14:53:25 and 14:56:35 found it), each Map Custom Fields → `metadata.po_reference` = "test", Update Invoice Metadata `held: false`, warnings []; Rillet shows PO Reference = "test" (maintainer screenshot). Open: criterion 3 (a problem never fails the invoice; since 2026-12-11 the warning lives in the run's logs, not DealHub's message) has unit tests but no live run with a bad key.
- 2026-12-14: Realistic fields for the feature screenshot (the maintainer deleted CF1/multifield_1/pickfield_1; PO dropped because DealHub's invoice has a native `purchaseOrderNumber` and Rillet's full invoice a `purchase_order_number`, out of scope here). With no field defined, DealHub's schema `customFields` has no `properties` (`docs/apps/dealhub-billy.md`). New: DealHub `project_code` (STRING), `sales_channel` (PICKLIST), `product_lines` (MULTISELECT); Rillet metadata Project Code, Sales Channel, Product Lines. DH-UK0000000006, posted before the mapping was saved: SUCCESS, nothing written, warning "DealHub sent no custom_field_1 (it sent …)" in the logs (a live run for criterion 3). Two of its runs created it 7 s apart and both got the same Rillet id (`6287b4b2-…`): one invoice. DH-UK0000000007 with the mapping saved: `metadata.project_code` = "pz2", `metadata.sales_channel` = "Marketplace", `metadata.product_lines` = "Platform; Add-ons; Support", Update Invoice Metadata `held: false` (two runs: created, found). The saved mapping still holds `custom_field_1 → metadata.po_reference`, so every run warns about it.
- 2026-12-14: **Ghost row.** On the instance's page the `custom_field_1 (not in DealHub now)` row showed as an empty gap
  (after `product_lines`) with no label or dropdown, so it couldn't be set to None. Finish saved it again, because the
  page's `data` carries it (maintainer saw it in Prismatic's save request). The data source, run locally against the real
  DealHub schema and Rillet sandbox (reads only), returns the four rows correctly, so the gap is Prismatic's rendering
  (not investigated further). Maintainer approved dropping stale DealHub names instead (spec §2 amendment, rillet v32).
  rillet v32 (DealHub `74bc890`): when DealHub lists names, the rows and `data` hold only those; when it lists none,
  every saved row stays. 284 tests, builder check PASS, surface unchanged. Integration pinned to v32 on
  `feat/rillet-custom-fields-stale` (520 tests). Waiting: push and publish v32.
- 2026-12-14: rillet v32 published (record `5b586d8`); validate-yaml valid. Prismatic moved the designer test configuration reference again (`8c5c1f2e…`; build follows it, `3447b14`). Backup `fdb920d` (draft == v37 source except that reference), merged (`b708268`, 520 tests), replace-import (approved): re-export 0 diffs, 11 test URLs unchanged. Next: designer page check (three rows, no gap), publish v38, instance update and Finish.
- 2026-12-14: v38 published to DEV (approved) from `b708268` (draft == rillet.yml, 0 diffs; version id `SW50ZWdyYXRpb246NTA5OTY2MzMtNzkwMC00MDdjLWE3YjEtNGMxMzUwZDRjMzVh`): rillet v32. Designer check skipped (its test instance has no stale key). Next: maintainer updates the instance, opens Custom Fields (three rows, no gap), Finish; mapping read back without `custom_field_1`.
- 2026-12-14: The gap survived v38, so `custom_field_1` was not its cause. Maintainer's devtools: the wizard's
  VerticalLayout is a MUI Grid `column wrap` container whose `grid-xs-true` rows (flex-grow 1) stretch to 151px around
  107px of content. Turning off the select's `nowrap` removes it. **Firefox only** (Chrome shows no gap): ignored
  (maintainer). The v31 "ghost" was probably the same layout: the hidden fourth row fits a wrapped column, UNVERIFIED.
  v32 stays: a stale DealHub name is still a row an admin can't act on, and dropping it ends the warning. Notes in
  `docs/prismatic/low-code/config-and-connections.md` §4.2.
- 2026-12-14: **v32 didn't remove the key.** The instance on v38, saved by the maintainer in Chrome (23:47Z), still held
  `custom_field_1`. Prismatic's docs ("Configuring data source reset behavior"): with customer data saved, Prismatic
  "ignores the default `data` … in favor of the customer's previous selections" (Data Source Reset **Never**, the
  default). Spec amendment corrected. Cleared by API (approved: `updateInstanceConfigVariables`, old values in
  `.tmp/instance-cv-before.json`): the stored mapping is now the three keys only; redeployed on v38 (approved, 2026-12-15T00:01Z). Planned for 2026-12-15 (maintainer):
  C, the sync logs a mapped name DealHub didn't send as info instead of a warning. Optional: try
  `meta.dataSourceReset: always` (the key is in Xero's export) in the designer.
- 2026-12-15: Account custom fields (open question): DealHub enabled the Salesforce integration on DEV and mapped one
  field in its "Account Input Mapping" ("Account Custom1" ← `Account.Id`, type id; maintainer screenshot of their
  backend). Tenant 1526 still has **no** account custom field: `/prismatic/schema?object=ACCOUNT` lists no
  `customFields` properties and `GET /customFieldDefinition/ACCOUNT` is empty (both read-only). Enabling Salesforce
  seems to have turned off account editing in DealHub (asked their developer). To learn: whether a CRM-mapped field
  becomes a custom field definition or reaches the account event (`account.customFields`?), only after an account
  syncs from Salesforce.
- 2026-12-15: Account custom fields are not the invoice kind: they're defined in the DealHub CPQ project (publishing a
  new project version) and filled from the CRM, while invoice ones are made in the billing UI (maintainer). Our page
  reads billing's definitions, so a CPQ field won't show there unless billing carries it. Next question for DealHub:
  does a CPQ account field reach the billing account / account event, and under which name?
- 2026-12-15: How DealHub's other ERP integrations take account custom fields (read-only reviews). Campfire v12
  ("Customer Custom Fields") and NetSuite (DealHub `origin/DealHub` 74987d9, "Account Field Mapping") both list them
  from billing's `/prismatic/schema?object=ACCOUNT` (`Account.customFields.properties`). Both read the value from the
  account event's `customFields`, keyed by id and matched by `name` → `value` (the invoice shape). Campfire falls back
  to a typed name when none are listed. Neither has a CPQ or Salesforce path (NetSuite only matches accounts by
  `crmId`). So a CPQ account field reaches any ERP only if billing carries it: the question for DealHub stands.
- 2026-12-15: Account custom fields design approved (`docs/superpowers/specs/2026-12-15-rillet-account-custom-fields-design.md`,
  `e0eb9bd`). DealHub is the source of truth (their developer), so a value cleared in DealHub is cleared in Rillet, but
  only from account events (option B). rillet v33 published (DealHub `7e77ef0`, `cd13901`; record on
  `feat/rillet-account-custom-fields`): Update Customer Metadata, and the page says plainly when DealHub answered with
  no field. 295 tests, builder check PASS, surface `+updateCustomerMetadata`; final review (opus): 0 Critical/Important,
  4 minors in TODO. Next: the integration plan (page section, Map Account Custom Fields, flows).
- 2026-12-15: Account custom fields, integration part built natively (plan `docs/superpowers/plans/2026-12-15-rillet-account-custom-fields-integration.md`): Account Sync input + Invoice Posted/Credit Memo Sync carry `customFields`; Map Account Custom Fields (clears only from account events), Note Account Custom Fields; Account section on Custom Fields (config var Account Custom Field Map); rillet v33 pin. 540 tests, validate-yaml valid; final review (opus): 0 Critical/Important, minors in TODO. Prismatic moved the designer test configuration reference again (`ee0151ce…`, `f38237f`). Backup `adf14a2`, merged (`819e6e3`), replace-import (approved): re-export 0 diffs, 11 test URLs unchanged. Next: a CUSTOMER metadata field in Rillet Settings (maintainer), designer runs (set, then clear; approval), publish v39.
- 2026-12-15: Designer checks (approved). Account section renders: "(DealHub has no custom field on this record yet.)", no diagnostic (rillet v33). Maintainer created Rillet metadata `metadata.segment` ("Segment", CUSTOMER). Test instance's Account Custom Field Map set by API to `{"segment":"metadata.segment"}` (old values in `.tmp/testinst-cv-before.json`). Account Sync with an Order Executed body for ACCT-1208 (sandbox customer `01a25666-…`, "Acme Test Inc."): run A `segment = "Enterprise"` → "Account custom fields to write: metadata.segment", Rillet `GET …/metadata` reads `{"metadata.segment":"Enterprise"}`; run B `segment` present without value → "Account custom fields cleared: metadata.segment", Rillet reads `{}`. So a `null` inside the ref'd metadata reaches Rillet intact (the review's open point). Account answer unchanged ("changed: nothing"). Next: publish v39 (approval).
- 2026-12-15: v39 published to DEV (approved) from `819e6e3` (draft == rillet.yml, 0 diffs; version id `SW50ZWdyYXRpb246ZjcxNDA2YmItZDE4Yy00ZmI4LWE3ODItYWZkZTE1N2IyMWUx`): account custom fields, rillet v33. Instance deployed on v39 (maintainer Finish, 17:27Z): invoice mapping kept, Account Custom Field Map saved as `{}` (no rows: Account Sync writes nothing, silently). A live run waits on DealHub (an account custom field in billing, and the answer whether CPQ account fields reach it).
- 2026-12-15: Demo prep for 2026-12-16 (DealHub's demo): `.tmp/acf-check.sh [since]` (read-only: billing ACCOUNT
  schema and definitions, the latest Account Sync runs' custom field names and Map's result, the instance's map) and
  `.tmp/acf-map.sh <DealHub name> <metadata.key> [--apply]` (dry run unless `--apply`; backs up config vars, writes
  the map, redeploys). Both git-ignored. Runbook `integrations/rillet/runbook-account-custom-fields.md` (`b9bffc1`).
- 2026-12-16: Live check with **Newac22** (`JGhFRwpVYCdZIB7N`, DealHub's developer made it editable with the CPQ
  field filled): case C. Its account event reached Account Sync (12:13Z, SUCCESS, `calledFromInvoicePosted` false)
  with no `customFields` anywhere in the body; billing's `GET /accounts/{id}` has `customFields: {}` (still after an
  edit at 12:18Z, which fired no new run); `/customFieldDefinition/ACCOUNT` `[]`; schema without properties. Re-read
  NetSuite (`origin/DealHub` 74987d9 "Create Customer Account NS": "Get Account" is a code step returning
  `body.data.account`; `DEV-52862` Account Sync: `readAccountSyncEnvelope` → `dataPayload.account`): both read the
  event's `account.customFields`, so NetSuite wouldn't see the field either. Our build matches DealHub's
  integrations; the gap is DealHub configuration. Sent the maintainer the curls for DealHub's developer
  (`/customFieldDefinition/ACCOUNT` → `[]`, the schema, `/accounts/{id}`). Waiting: the field created as a **billing**
  ACCOUNT custom field and filled on Newac22 → then case A (map on the page, save the account, show it in Rillet,
  15–30 min). Demo fallback: the 2026-12-15 designer runs.
- 2026-12-18: **Account custom fields off the table** (maintainer). DealHub's developer, from their code: a CPQ field
  ("Account Custom1") is stored on the Billy account as *attributes*, which neither the Subskribe account API, `/schema`
  nor the sync to Prismatic exposes; supporting it needs a Billy change plus a CPQ endpoint for the field list (details
  in `docs/apps/dealhub-billy.md`). Case C was right: nothing to fix on our side. v39's Account section and Account Sync
  wiring stay dormant (map `{}`, writes nothing); their deferred minors parked under Later in TODO.
- 2026-12-18: **Invoice standard fields** (maintainer): PO number (seen in INV-000015/16 events) and other DealHub invoice
  fields → Rillet invoice metadata. Design `docs/superpowers/specs/2026-12-18-rillet-standard-fields-design.md`
  (approach 2: a second form "Invoice Standard Field Map" below the custom one, rows added by the admin, dropdowns both
  sides; one metadata write). Account version later, if the format holds.
- 2026-12-18: Playground (maintainer screenshots, 24 DealHub options from DEV's schema): the table renders well (two
  dropdowns, None, delete icons); **accordion chosen** (consistent with Subsidiaries, room per row), header = the DealHub
  field's title. New: an optional multi-line **Notes** per row (admin comment, never synced); spec amended. `options.multi`
  variant sent to the playground.
- 2026-12-18: **Invoice standard fields built** (plan `docs/superpowers/plans/2026-12-18-rillet-standard-fields.md`, native
  execution; final review (fable): ready, 0 Critical/Important, 10 minors in the plan ledger). rillet v34 published
  (DealHub `7d903d5`, `750485f`; record `c04cf3d`): Metadata Field Mapping `rows: standard` (accordion, DealHub/Rillet
  dropdowns, multi-line Notes). Integration: "Invoice Standard Field Map" below the custom form; Map Custom Fields reads
  it (custom first) and checks taken keys by own property. Prismatic moved the test configuration reference again
  (`34cf5b27…`, `81c9733`). Backup `5ef6914`, merged (`60f30d1`, 552 tests, validate-yaml valid), replace-import
  (approved): re-export 0 diffs, 11 test URLs unchanged. Next: designer check, publish v40, instance, PO end to end.
- 2026-12-18: Designer checks (approved). Custom Fields page: custom rows, the new text, the "Invoice Standard Field Map"
  accordion; Purchase Order Number → PO Number (`metadata.po_number`, created by the maintainer) with a note; Finish saved,
  reopened intact; Notes grows with its lines. Run 21 + `purchaseOrderNumber: "PO-TEST-1218"` (INV-TEST-1208-cf, found
  `1dcbb0d3-…`): "Invoice fields to write: metadata.po_reference, metadata.po_number", held false; Rillet reads back
  `metadata.po_number` = "PO-TEST-1218". Run 21 without a PO: only `metadata.po_reference`, no warning, PO untouched.
  Side finding: Rillet accepts writes to an ARCHIVED definition (`docs/apps/rillet.md`). Not checked: Finish with an
  empty added row (no required fields; component-tested). Next: publish v40 (approval), instance, end to end.
- 2026-12-18: v40 published to DEV (approved) from `61e5601` (draft == rillet.yml, 0 diffs; version id
  `SW50ZWdyYXRpb246ODZkMGUzN2ItZTFiNC00MTU0LTkyNzEtNDExMThjMzlkNmQw`): invoice standard fields, rillet v34. Next:
  maintainer updates the instance, maps Purchase Order Number → PO Number (and tries Finish with an empty added row);
  end to end with a DealHub invoice carrying a PO.
- 2026-12-18: Subsidiaries **Notes** (design `docs/superpowers/specs/2026-12-18-rillet-mapping-notes-design.md`; maintainer's
  case: ENT-1 and DHUS both → "Dealhub Sandbox (USD)"; panel header stays the subsidiary, option B) + standard field
  follow-ups ("Invoice fields" wording, typed `generatedBy` refused). Built natively (plan
  `docs/superpowers/plans/2026-12-18-rillet-mapping-notes.md`): DealHub `d107054` (rillet v35, not yet published), ours
  `754f9a2` (557 tests). Final review (fable): ready, 6 minors. Next: push + publish v35, validate-yaml, merge, release v41.
- 2026-12-18: rillet v35 published (record `9c62603`), validate-yaml valid. Prismatic moved the test configuration
  reference again (`bdd25fc6…`, `f68d317`). Backup `e0b35b0`, merged (`6670666`, 557 tests), replace-import (approved):
  re-export 0 diffs, 11 test URLs unchanged. Next: designer check (Subsidiaries Notes; the saved table opens and saves),
  publish v41, instance, the ENT-1/DHUS note.
- 2026-12-18: Designer: Subsidiaries panels end with Notes (multi-line), saved rows reopened intact, a note saved
  (maintainer). v41 published to DEV (approved) from `f98363f` (draft == rillet.yml, 0 diffs; version id
  `SW50ZWdyYXRpb246MjVhYzdmNTktMGEzNy00ZWM1LWJjODYtOTEyNTY5MjM1Zjcx`): Subsidiaries notes, invoice field warnings, no
  personal data in metadata (rillet v35). Next: maintainer updates the instance (v39 → v41), maps PO, writes the
  ENT-1/DHUS note; PO end to end.
- 2026-12-21: Instance updated to v41 (maintainer): Purchase Order Number → PO Number mapped, an empty added row saves
  (last open designer check, done). PO end to end waits: DEV sandbox can't generate invoices
  since DealHub's Salesforce integration (TODO, Waiting on DealHub).
- 2026-12-21: Option C shipped in v42 (published from `c1ed322`, 0 diffs): a mapped custom field the invoice doesn't
  carry is one info line, not a warning. Live check waits for the DEV sandbox.
- 2026-12-21: Account custom field section hidden from the wizard (var kept, on no page) and the marketplace
  description replaced (maintainer's four lines): v43 published. Line custom fields "like NetSuite": evidence that it
  can't be done (DealHub lines have no custom fields, Rillet lines take no metadata; charge custom fields → line
  dimension is the only buildable variant) in `docs/outbox/2026-12-21-line-custom-fields.draft.md`; the maintainer
  reviews it with Lucio before docs and reply.
- 2026-12-21: DH-US0000000002/3 missing in Rillet: Account Sync got Rillet's 400 `conflicting_customer_address_fields`
  (update sent `address` with `billing_addresses`). Fixed in v44 (billing_addresses only); both re-synced by the
  maintainer, in Rillet with metadata `product_lines`, `project_code`, `sales_channel`.
- 2026-12-22: Subsidiaries rows lost their Notes (rillet v36, DealHub didn't find them useful): v45. Named add buttons
  (DealHub's developer asked "Add Subsidiary"/"Add Field"; the renderer only allows "Add to <label>"): rillet v37 List
  Label input, "Add to Subsidiaries" and "Add to Invoice Fields": v46. Instance on v46, labels confirmed (maintainer).
