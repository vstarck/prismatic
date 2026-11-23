<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# rillet (`rillet`)

| | |
|---|---|
| Component key | `rillet` (**private** custom component) |
| Versions in our exports | v7 (5 steps), v11 (1 step) |
| Used in | rillet-webhook-capture/rillet-webhook-capture-export.yml, rillet/rillet-export.yml |
| Docs | none (private component) |
| Connections seen | rilletApiKey (config var "Rillet Connection") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `findCustomerByExternalReference`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `externalReferenceId` | — | reference | `ref:getInvoicePayload.results.accountId` |
| ✅ | `externalReferenceType` | — | configVar | `cv:"External Reference Type"` |

**Results read by other steps as:** `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L106–123</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 7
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

## `createCustomer`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customer` | — | reference | `ref:buildCustomer.results` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L867–881</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 7
    key: createCustomer
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    customer:
      type: reference
      value: buildCustomer.results
  name: Create Customer
```

</details>

## `createInvoice`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `idempotencyKey` | — | reference | `ref:getInvoicePayload.results.idempotencyKey` |
| ✅ | `invoice` | — | reference | `ref:buildInvoice.results` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L576–593</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 7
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

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L238–255</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 7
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

## `rilletWebhook`: used in 1 step (trigger)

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

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._
