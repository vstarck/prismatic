# Invoice Posted: PRD customer lookup, totals and line checks (design and plan, short)

Arc 0005. Approved by the maintainer 2026-12-02 (zero-total: option a). Sources: PRD Story 2 ("By the ERP internal id
first. If Rillet no longer has that customer: CUSTOMER_NOT_FOUND_IN_ERP, no new customer. With no ERP id, the flow
searches by the identifier. Found: the flow writes the Rillet ids to the account"), Story 8 ("Zero-total invoices do not
sync. Negative-total invoices do not sync: NEGATIVE_INVOICE_TOTAL"), Story 9 ("Quantity must be above zero");
NetSuite Subskribe's "Account Needs Update?" → ACCOUNT callback; the PRD review findings.

## Facts
- The event carries `dataPayload.accountSyncData` once the account synced: `{ objectType: "ACCOUNT", objectId,
  erpSyncStatus, erpInternalId: <Rillet customer id>, erpExternalId }` (real payload, INV-000003). `invoice.total` is a
  number.
- DealHub's router writes its own success message; a flow's success response carries only `{ id, tranId }`.

## Design
1. **Totals** (new step "Check Total" after Get Subsidiary, branch "Has Total", Else → stop "Return Not Synced"):
   total < 0 → `{ error: "NEGATIVE_INVOICE_TOTAL: invoice {n} has a negative total ({total}). Issue a credit memo
   instead." }`; total = 0 → `{ tranId: {n} }` (success, nothing created; logged "zero total: not recorded in Rillet").
2. **Customer lookup:** Get Invoice Payload also returns `customerErpId` (`accountSyncData.erpInternalId` when
   `objectType` is ACCOUNT). Branch "Has ERP Id": Yes → Get Customer (rillet, by id); Else → Find Customer and Customer
   Exists (Else → Sync Account), as today. Get Customer Id:
   - ERP id found → that customer; not found → `CUSTOMER_NOT_FOUND_IN_ERP: invoice {n}: Rillet no longer has the
     account's customer {id}.` (no new customer);
   - by reference found → that customer, `sendAccountCallback: true` with the ACCOUNT callback payload
     (`{ customerExternalId, status: SUCCESS, internalId, externalId: accountId, message: "Rillet customer found." }`);
   - created by Sync Account → as today.
   New branch "Account Ids Missing" after Has Customer: Yes → "Send Account Callback" (dealhub-billy, as Create
   Account's, errors ignored).
3. **Lines** (Validate Line): quantity must be a number above zero; a period needs both dates or neither. Messages:
   "has no valid quantity", "has no valid period" (`MAPPING_INCOMPLETE`).
4. **Get Subsidiary** simplified (named steps, a `normalize()` helper), same behaviour.

## Tasks
Test-first per step file; then YAML (flow structure, yaml tests), README build sheet, TARGET change log; review;
release (backup, import, publish) and DEV checks (an invoice for a synced account → found by ERP id).

## Decisions after review (2026-12-02)
- Zero total: option (a) confirmed by the maintainer after weighing the router's `ignoreCallback` (no callback; used by
  Xero for "not this instance's entity"; only in the DEV router version): success with an empty ERP internal id works
  with every router version and reads as "handled".
- Quantity: option (i). Rillet's current spec allows quantity 0 on revenue-recognition-only items ("Zero is accepted for
  a usage line whose metric saw no usage"), so zero is sent as is; a negative quantity stops the invoice with
  `VALIDATION_ERROR` and the value. Sending |quantity| with the signed total waits for a real negative line (and the
  `quantity` vs `precisionQuantity` answer).

