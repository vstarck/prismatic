# Rillet: DealHub bank account per subsidiary (temporary) — design

Date: 2026-12-07 · Arc 0007 · Status: approved (maintainer, 2026-12-07)

## Why

DealHub's `syncPayment` refuses a bank account of another entity: HTTP 400 "Payment bank account entity does not match
invoice entity". The instance sends one bank account ("DealHub Bank Account Id" = Test1, entity ENT-1) for every
payment, so every payment on a UK invoice fails (10 so far, DH-UK0000000001/2/3). DealHub may turn its "bank account
required" flag off (then no bank account is needed), but not soon. Until then the maintainer wants to test payments on
both subsidiaries (US and UK). Temporary: drop it if the flag goes off.

## Goals

- Each Subsidiaries row can name a DealHub bank account; payments on that subsidiary's invoices use it.
- Rows saved before this keep working, and so does an instance that only sets "DealHub Bank Account Id".

Non-goals: removing "DealHub Bank Account Id" (it stays as the fallback); reading DealHub's bank accounts (their public
API is for Subskribe platform customers only, `docs/apps/dealhub-billy.md`).

## Approaches

1. **A third column on the Subsidiaries rows (picked).** The rows already pair a DealHub entity with a Rillet
   subsidiary; the bank account belongs to the same entity. One page, no new config var.
2. A separate table "Rillet subsidiary → DealHub bank account". Cleaner keys, but a second page that repeats the
   subsidiaries.
3. Ask DealHub per invoice (`GET /settlements/applicablePaymentBankAccounts`): public API, ruled out.

## Design

- **Form** (`steps/subsidiary-form.cjs`): rows become DealHub Entity | Rillet Subsidiary | **DealHub Bank Account**, an
  optional string with the hint "BANK-…: the DealHub bank account for payments on this subsidiary's invoices. Empty: the
  DealHub Bank Account Id setting." Not in `required`.
- **Sync Payment** (`steps/sync-payment.cjs`), the bank account for a payment:
  1. the Rillet invoice's `subsidiary_id` (Get Invoice already read it);
  2. the rows of "Entity Subsidiary Mapping" whose "Rillet Subsidiary" equals it, and their non-empty bank accounts
     (trimmed, de-duplicated);
  3. one: use it; two or more different: fail that payment (logged, as other Sync Payment failures), naming the
     subsidiary; none: "DealHub Bank Account Id", and if that is empty, no bank account (today's behaviour).
- The mapping is read as Get Subsidiary reads it (array, or JSON text).
- **Docs:** README build sheet (form and Sync Payment rows), TARGET change log and Q22 (temporary, until DealHub's flag
  decision).
- **Release:** backup, replace-import, designer test, publish (maintainer approval at each step).

## Prerequisite (maintainer)

A DealHub bank account with Entities = DHUK, entered on the DHUK row.

## Left to the builder

Where the reading of the rows lives (Sync Payment, or a value Check Invoice passes on); test layout; exact messages.
