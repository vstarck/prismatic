---
id: 0005
title: DealHub ⇄ Rillet integration
status: planned
started:
finished:
depends_on: [0002]
---

# 0005. DealHub ⇄ Rillet integration

## Goal
A low-code Prismatic integration that syncs ERP entities between DealHub and Rillet, with the same
contract towards DealHub as the existing NetSuite integration. The target is `integrations/rillet/TARGET.md`.

## Out of scope
Bills, vendors, journal entries, reports (unless the target doc changes).

## Exit criteria
- [ ] `integrations/rillet/TARGET.md` agreed (status `agreed`, open questions 1–4 answered)
- [ ] Integration imports cleanly (`prism integrations validate-yaml`, `iview check` with 0 errors)
- [ ] All P0 scenarios in TARGET §10 pass against Rillet sandbox + DealHub stage
- [ ] Sanitized fixtures for each DealHub event committed
- [ ] Export committed in `integrations/rillet/` with README (ids, region, status)

## Prep before kickoff (blockers have lead time)
- [ ] **Ask Rillet to enable API access** on a sandbox org, then create an API key (lead time unknown)
- [ ] Get DealHub stage access, and confirm with the DealHub config owner how events and `eventType` names are set
- [ ] Capture real DealHub payloads for customer, invoice-created and invoice-cancelled (listening mode on the NetSuite sandbox instance)
- [ ] Export the NetSuite sandbox **instance** config (mapping config var values) as the mapping baseline
- [ ] Download Rillet's OpenAPI spec into `docs/apps/rillet/` (or confirm the agent can use Rillet's MCP / `.md` docs)
- [ ] Send TARGET §11 questions 1, 2, 4, 6, 7, 9 to the client before kickoff

## Tasks (after kickoff)
- [ ] Fill TARGET §5 (field mapping) from OpenAPI + NetSuite mappings
- [ ] Shared Rillet request helper for code steps (auth, version, 429 backoff, idempotency, pagination)
- [ ] Router: replace the fixed 40 s sleep with a bounded poll-until-complete loop; single callback path (router only)
- [ ] Customer, Invoice Created, Invoice Cancelled flows
- [ ] (P1) Rillet webhook router with HMAC verification + dedup
- [ ] `iview check` rule ideas: flows calling Rillet without an idempotency key (heuristic), and synchronous agentic flows

## Log
- 2026-10-30: Planned. Prepared the target-doc template, a pre-filled draft, and app notes (`docs/apps/rillet.md`,
  `docs/apps/dealhub.md`). Key findings: no Prismatic connector for Rillet or DealHub; Rillet's webhook signature
  format is incompatible with Prismatic's HMAC trigger (verify in a code step); the existing router sleeps a fixed
  40 s then polls once. Keep polling, since it catches any callee failure, but loop until complete instead of a fixed wait (sync
  Invoke Flow is capped at ~30 s, too short for invoice flows). DealHub targets flows by **name**.
