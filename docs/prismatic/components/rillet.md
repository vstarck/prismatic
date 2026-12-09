<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# rillet (`rillet`)

| | |
|---|---|
| Component key | `rillet` (**private** custom component) |
| Versions in our exports | v11 (1 step), v24 (20 steps) |
| Used in | rillet-webhook-capture/rillet-webhook-capture-export.yml, rillet/rillet-export.yml |
| Docs | none (private component) |
| Connections seen | rilletApiKey (config var "Rillet Connection") |
| Data sources seen | subsidiaryMapping (config var "Entity Subsidiary Mapping") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `findCustomerByExternalReference`: used in 3 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `externalReferenceId` | — | reference | `ref:getAccountInput.results.accountId` |
| ✅ | `externalReferenceType` | — | configVar | `cv:"External Reference Type"` |

**Results read by other steps as:** `<step>.results.error`, `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1256–1279</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: findCustomerByExternalReference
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
    externalReferenceId:
      type: reference
      value: getAccountInput.results.accountId
    externalReferenceType:
      type: configVar
      value: External Reference Type
  name: Find Customer
```

</details>

## `createCustomer`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customer` | — | reference | `ref:buildCustomer.results` |
| ✅ | `idempotencyKey` | — | reference | `ref:getAccountInput.results.idempotencyKey` |

**Results read by other steps as:** `<step>.results.error`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1395–1418</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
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

## `getCustomer`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customerId` | — | reference | `ref:getInput.results.customerId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2665–2679</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: getCustomer
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    customerId:
      type: reference
      value: getInput.results.customerId
  name: Get Customer
```

</details>

## `getInvoice`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `invoiceId` | — | reference | `ref:getInput.results.invoiceId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2042–2056</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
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

## `listInvoicePayments`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `invoiceId` | — | reference | `ref:getInput.results.invoiceId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2143–2157</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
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

## `addFieldValues`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `fieldName` | — | configVar | `cv:"Rillet SKU Field"` |
| ✅ | `values` | — | reference | `ref:getNewSkus.results.newSkus` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L659–676</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: addFieldValues
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    fieldName:
      type: configVar
      value: Rillet SKU Field
    values:
      type: reference
      value: getNewSkus.results.newSkus
  name: Add Field Values
```

</details>

## `createInvoice`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `idempotencyKey` | — | reference | `ref:getInvoicePayload.results.idempotencyKey` |
| ✅ | `invoice` | — | reference | `ref:buildInvoice.results` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1022–1039</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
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

## `createInvoicePayment`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `accountCode` | — | reference | `ref:checkPayment.results.create.accountCode` |
| ✅ | `amount` | — | reference | `ref:checkPayment.results.create.amount` |
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `currency` | — | reference | `ref:checkPayment.results.create.currency` |
| ✅ | `date` | — | reference | `ref:checkPayment.results.create.date` |
| ✅ | `idempotencyKey` | — | reference | `ref:checkPayment.results.create.idempotencyKey` |
| ✅ | `invoiceId` | — | reference | `ref:checkPayment.results.create.invoiceId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L4141–4170</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: createInvoicePayment
  description: ''
  inputs:
    accountCode:
      type: reference
      value: checkPayment.results.create.accountCode
    amount:
      type: reference
      value: checkPayment.results.create.amount
    connection:
      type: configVar
      value: Rillet Connection
    currency:
      type: reference
      value: checkPayment.results.create.currency
    date:
      type: reference
      value: checkPayment.results.create.date
    idempotencyKey:
      type: reference
      value: checkPayment.results.create.idempotencyKey
    invoiceId:
      type: reference
      value: checkPayment.results.create.invoiceId
  name: Create Invoice Payment
```

</details>

## `findInvoiceByExternalReference`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `externalReferenceId` | — | reference | `ref:getInvoicePayload.results.invoiceId` |
| ✅ | `externalReferenceType` | — | value | `"CUSTOMER_CUSTOM"` |

**Results read by other steps as:** `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L355–372</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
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

## `findProductsByFieldValues`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `fieldName` | — | configVar | `cv:"Rillet SKU Field"` |
| ✅ | `values` | — | reference | `ref:checkLines.results.skus` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L606–623</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: findProductsByFieldValues
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    fieldName:
      type: configVar
      value: Rillet SKU Field
    values:
      type: reference
      value: checkLines.results.skus
  name: Find Products
```

</details>

## `listBankAccounts`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L3938–3949</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: listBankAccounts
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
  name: List Banks
```

</details>

## `listPaymentsUpdatedSince`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `since` | — | reference | `ref:getInput.results.since` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L3637–3651</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: listPaymentsUpdatedSince
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    since:
      type: reference
      value: getInput.results.since
  name: List Payments
```

</details>

## `updateCustomerFields`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customerId` | — | reference | `ref:decideAccountSync.results.customerId` |
| ✅ | `fields` | — | reference | `ref:decideAccountSync.results.fields` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L3264–3287</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 24
    key: updateCustomerFields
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
    customerId:
      type: reference
      value: decideAccountSync.results.customerId
    fields:
      type: reference
      value: decideAccountSync.results.fields
  name: Update Customer Fields
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._
- **Update Customer Fields from a reference (observed, DEV designer, integration "Rillet" v23 draft, 2026-12-03):** `fields`
  = ref `decideAccountSync.results.fields` (an object, not JSON text) is accepted: `{ name, name_on_invoice }` renamed
  sandbox customer `01a23d9e-…` (`dealhub:ACCT-23`) and kept its billing address, email and reference (GET afterwards).
