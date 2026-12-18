# Notes on the Subsidiaries mapping rows: design (2026-12-18)

Arcs 0005/0010. Small change.

## Intent

An admin can write why a Subsidiaries row exists. Real case (maintainer, DEV): ENT-1 and DHUS both map to "Dealhub
Sandbox (USD)": ENT-1 still owns the existing invoices, DHUS was created to replace it. Nothing on the page says so.
The notes are for whoever opens the page next.

## Goals / non-goals / anti-goals

- Goal: an optional multi-line **Notes** box at the bottom of each Subsidiaries panel, as on the standard fields form.
- Non-goal: notes anywhere else (logs, errors, DealHub). The sync never reads them.
- Non-goal: a combined panel header (`<entity> • <subsidiary>`): JSON Forms' `elementLabelProp` names one property, and a
  computed label can't follow edits. The header stays the Rillet subsidiary (maintainer, option B: two entities on one
  subsidiary is an exception, not the integration's proper use).
- Anti-goal: an existing saved table becoming invalid (Notes is optional; old rows have none).

## Approaches

1. **Notes in the shared accordion helper** (chosen; one sensible way): `accordionLayout` gains an optional trailing
   multi-line Notes control; Subsidiary Mapping adds `Notes` (`{ type: "string", title: "Notes" }`, not required) to its
   item schema; Metadata Field Mapping's standard form uses the helper instead of its own copy (review minor, 2026-12-18).
2. An integration-side Extra Column "Notes". Rejected: extra columns are typed one-line text in the two-per-line grid.

## Design

- Component (rillet v35): `accordionLayout(header, titles, { notes?: string })` → when `notes` is set, the detail
  layout ends with `{ type: "Control", scope: "#/properties/<notes>", options: { multi: true } }` on its own line.
  Subsidiary Mapping: always on, title "Notes"; a Key Column, Extra Column or Header Column titled "Notes" is refused
  like the other duplicate titles. Standard form: same output as v34 (its tests stay green).
- Integration: pin v35. Get Subsidiary, Check Payment and Sync Payment ignore Notes (a test pins it: a row with Notes
  resolves as without).
- Release: with the standard field follow-ups (warning prefix, typed `generatedBy`) if ready, else on its own.

## Left to the builder

Test names; whether the follow-ups ride along.
