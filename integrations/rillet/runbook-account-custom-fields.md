# Runbook: account custom fields live check and demo (2026-12-16)

Arc 0010. The goal is to show a DealHub account custom field arriving on the Rillet customer's metadata.

Setup: DEV instance "Rillet" on v39 (deployed 2026-12-15 17:27Z). The Account Custom Field Map is empty (`{}`). Rillet
already has a customer metadata field, "Segment" (`metadata.segment`).

**Status 2026-12-16: case C.** Newac22 (`JGhFRwpVYCdZIB7N`) carries the CPQ field, but its account event has no
`customFields` and billing's `GET /accounts/{id}` has `customFields: {}`. Asked DealHub to create the field as a
**billing** ACCOUNT custom field (arc 0010 log). Once `.tmp/acf-check.sh` lists it in §1, go on from §2.

**Status 2026-12-18: parked.** DealHub's developer: CPQ fields are Billy account *attributes*, which nothing
Prismatic reads exposes; support needs a Billy change (`docs/apps/dealhub-billy.md`). Keep this runbook for if they ship it.

## 0. Before their answer

- Ask DealHub's developer whether "Account Custom1" (a CPQ field filled from Salesforce) is copied onto the
  **billing** account, so it appears in `GET /prismatic/schema?object=ACCOUNT` and in the account event's
  `account.customFields` as `{ name, value }`, the same shape as invoice fields. Ask under which **name**.
- Suggest a readable source for the demo (Industry, Segment). Today it's filled from Salesforce `Account.Id`.

## 1. Find out which case we're in (read-only, about 1 minute)

```bash
.tmp/acf-check.sh            # schema, definitions, latest Account Sync runs (names only), the instance's map
```

| What it shows | Case | Next |
|---|---|---|
| The field is in **1. Billing schema** | A | §2 on the page |
| Not in the schema, but a recent Account Sync run's `customFields` has it | B, mapping only | §2 by API (`.tmp/acf-map.sh`) |
| The run's `customFields` has it, but in another shape (not keyed objects with `name` and `value`) | B, code change | Map Account Custom Fields / `customFieldsOf` change, test first, then import and publish (1–2 h, approvals) |
| Neither, after an account event that should carry it | C | Not solvable for tomorrow; show the designer runs (§4) |

A run only shows `customFields` on v39 runs, i.e. after 2026-12-15 17:27Z.

## 2. Map it

- **Case A:** instance → Custom Fields → Account section → pick the Rillet field next to the DealHub field → Finish.
  Use Chrome: Firefox shows the row gap.
- **Case B (mapping only):** run `.tmp/acf-map.sh <DealHub name> metadata.<key>`, which is a dry run. Then, **with
  approval**, run it again with `--apply`. It backs up the config vars to `.tmp/instance-cv-<stamp>.json`, writes the
  map and redeploys.
- **Rillet field:** reuse Segment, or create a field for the real meaning in Rillet Settings → Metadata (entity
  Customer). Its key is `metadata.<name in snake case>`; `.tmp/acf-check.sh` doesn't list Rillet keys, so read them
  with the `GET /metadata-definitions` call from arc 0010.

## 3. Trigger and show

DealHub account editing seems to be off while Salesforce is enabled, so trigger the sync one of these ways:
- **Post an invoice for the account.** Invoice Posted passes a copy of the account to Account Sync. A copy may
  **set** values, never clear them.
- **Execute an order.** The router sends Order Executed to Account Sync (a temporary remap). This is an account event,
  so it can also clear.

Then:
- `.tmp/acf-check.sh 1h`: the run's `customFields` names the field (has value), and Map shows `hasMetadata true` with
  the key.
- In Rillet, open the customer and look under Metadata. Or read it with `GET /customers/{id}/metadata` (read-only).

If nothing is written, Map Account Custom Fields' info logs say why: "carried none", or "DealHub sent no <name> (it
sent …)".

## 4. Fallback (case C)

Designer runs from 2026-12-15 (arc 0010 log) on the sandbox customer ACCT-1208: a body with
`customFields.segment = "Enterprise"` set `metadata.segment`, and the same field empty cleared it. The test instance's
map is `{"segment":"metadata.segment"}`, and the bodies are `.tmp/e2e/acct-set.json` and `acct-clear.json`. A rerun is
a Rillet sandbox write: it needs approval.
