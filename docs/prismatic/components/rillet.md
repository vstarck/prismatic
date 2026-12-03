<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# rillet (`rillet`)

| | |
|---|---|
| Component key | `rillet` (**private** custom component) |
| Versions in our exports | v11 (1 step), v20 (10 steps) |
| Used in | rillet-webhook-capture/rillet-webhook-capture-export.yml, rillet/rillet-export.yml |
| Docs | none (private component) |
| Connections seen | rilletApiKey (config var "Rillet Connection") |
| Data sources seen | subsidiaryMapping (config var "Entity Subsidiary Mapping") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `findCustomerByExternalReference`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `externalReferenceId` | — | reference | `ref:getInvoicePayload.results.accountId` |
| ✅ | `externalReferenceType` | — | configVar | `cv:"External Reference Type"` |

**Results read by other steps as:** `<step>.results.error`, `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L315–332</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 20
    key: findCustomerByExternalReference
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    externalReferenceId:
      type: reference
      value: getInvoicePayload.results.accountId
    externalReferenceType:
      type: configVar
      value: External Reference Type
  name: Find Customer
```

</details>

## `getCustomer`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customerId` | — | reference | `ref:getInvoicePayload.results.customerErpId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L298–312</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 20
    key: getCustomer
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    customerId:
      type: reference
      value: getInvoicePayload.results.customerErpId
  name: Get Customer
```

</details>

## `rilletWebhook`: used in 2 steps (trigger)

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |

**Results read by other steps as:** `<step>.results.body.data`

<details><summary>Example from <code>integrations/rillet-webhook-capture/rillet-webhook-capture-export.yml</code> L175–187</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 11
    key: rilletWebhook
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
  isTrigger: true
  name: Probe Rillet Trigger Trigger
```

</details>

## `createCustomer`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customer` | — | reference | `ref:buildCustomer.results` |
| ✅ | `idempotencyKey` | — | reference | `ref:getAccountInput.results.idempotencyKey` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1370–1393</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 20
    key: createCustomer
  description: ''
  errorConfig:
    delaySeconds: null
    errorHandlerType: ignore
    ignoreFinalError: null
    maxAttempts: null
    usesExponentialBackoff: null
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    customer:
      type: reference
      value: buildCustomer.results
    idempotencyKey:
      type: reference
      value: getAccountInput.results.idempotencyKey
  name: Create Customer
```

</details>

## `createInvoice`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `idempotencyKey` | — | reference | `ref:getInvoicePayload.results.idempotencyKey` |
| ✅ | `invoice` | — | reference | `ref:buildInvoice.results` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L997–1014</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 20
    key: createInvoice
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    idempotencyKey:
      type: reference
      value: getInvoicePayload.results.idempotencyKey
    invoice:
      type: reference
      value: buildInvoice.results
  name: Create Invoice
```

</details>

## `findInvoiceByExternalReference`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `externalReferenceId` | — | reference | `ref:getInvoicePayload.results.invoiceId` |
| ✅ | `externalReferenceType` | — | value | `"CUSTOMER_CUSTOM"` |

**Results read by other steps as:** `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L590–607</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 20
    key: findInvoiceByExternalReference
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    externalReferenceId:
      type: reference
      value: getInvoicePayload.results.invoiceId
    externalReferenceType:
      type: value
      value: CUSTOMER_CUSTOM
  name: Find Invoice
```

</details>

## `getInvoice`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `invoiceId` | — | reference | `ref:getInput.results.invoiceId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2017–2031</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 20
    key: getInvoice
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    invoiceId:
      type: reference
      value: getInput.results.invoiceId
  name: Get Invoice
```

</details>

## `listInvoicePayments`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `invoiceId` | — | reference | `ref:getInput.results.invoiceId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2114–2128</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 20
    key: listInvoicePayments
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    invoiceId:
      type: reference
      value: getInput.results.invoiceId
  name: List Invoice Payments
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._
- **Update Customer Fields from a reference (observed, DEV designer, integration "Rillet" v23 draft, 2026-12-03):** `fields`
  = ref `decideAccountSync.results.fields` (an object, not JSON text) is accepted: `{ name, name_on_invoice }` renamed
  sandbox customer `01a23d9e-…` (`dealhub:ACCT-23`) and kept its billing address, email and reference (GET afterwards).
