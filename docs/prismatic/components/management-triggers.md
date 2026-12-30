<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Management Trigger (`management-triggers`)

| | |
|---|---|
| Component key | `management-triggers` |
| Versions in our exports | v5 (1 step) |
| Used in | dealhub-dev/xero-export.yml |
| Docs | https://prismatic.io/docs/components/management-triggers · `pdocs show '#522'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `instanceDeploy` ("Instance Deploy"): used in 1 step (trigger)

> Executes a Flow when an Instance is deployed

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L103–112</summary>

```yaml
- action:
    component:
      isPublic: true
      key: management-triggers
      version: 5
    key: instanceDeploy
  description: ''
  inputs: {}
  isTrigger: true
  name: Instance Deployment Trigger
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `instanceRemove` "Instance Remove"
- `userLevelConfigDeploy` "User Level Config Deploy"
- `userLevelConfigRemove` "User Level Config Remove"

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

Not used in our exports.

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `instanceDeploy` (trigger) | Instance Deploy | none | Runs on **every** deploy, including after a config change or a version bump, so it must be idempotent ("create or update" webhooks). |
| `instanceRemove` (trigger) | Instance Remove | none | Runs when an instance is deleted. Use it to clean up what deploy set up. |
| `userLevelConfigDeploy` (trigger) | User Level Config Deploy | none | Runs when a user-level config is completed. |
| `userLevelConfigRemove` (trigger) | User Level Config Remove | none | Runs when a user-level config is removed. |

Source: https://prismatic.io/docs/components/management-triggers.md ; https://prismatic.io/docs/integrations/triggers/management (page header)
