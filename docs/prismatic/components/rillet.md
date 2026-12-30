<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# rillet (`rillet`)

| | |
|---|---|
| Component key | `rillet` (**private** custom component) |
| Versions in our exports | v11 (1 step), v37 (29 steps) |
| Used in | rillet-webhook-capture/rillet-webhook-capture-export.yml, rillet/rillet-export.yml |
| Docs | none (private component) |
| Connections seen | rilletApiKey (config var "Rillet Connection") |
| Data sources seen | metadataMapping (config var "Account Custom Field Map"); metadataMapping (config var "Invoice Custom Field Map"); metadataMapping (config var "Invoice Standard Field Map"); subsidiaryMapping (config var "Entity Subsidiary Mapping") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `findCustomerByExternalReference`: used in 3 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `externalReferenceId` | — | reference | `ref:getAccountInput.results.accountId` |
| ✅ | `externalReferenceType` | — | configVar | `cv:"External Reference Type"` |

**Results read by other steps as:** `<step>.results.error`, `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1476–1499</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `getInvoice`: used in 3 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `invoiceId` | — | reference | `ref:getInput.results.invoiceId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2262–2276</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `addFieldValues`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `fieldName` | — | configVar | `cv:"Rillet SKU Field"` |
| ✅ | `values` | — | reference | `ref:getNewSkus.results.newSkus` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L782–799</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `createCustomer`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customer` | — | reference | `ref:buildCustomer.results` |
| ✅ | `idempotencyKey` | — | reference | `ref:getAccountInput.results.idempotencyKey` |

**Results read by other steps as:** `<step>.results.error`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1615–1638</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `findProductsByFieldValues`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `fieldName` | — | configVar | `cv:"Rillet SKU Field"` |
| ✅ | `values` | — | reference | `ref:checkLines.results.skus` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L729–746</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `getCustomer`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customerId` | — | reference | `ref:getInput.results.customerId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2897–2911</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `listInvoicePayments`: used in 2 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `invoiceId` | — | reference | `ref:getInput.results.invoiceId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L2363–2377</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `createCreditMemo`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `creditMemo` | — | reference | `ref:buildCreditMemo.results` |
| ✅ | `idempotencyKey` | — | reference | `ref:getCreditMemoPayload.results.idempotencyKey` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L5498–5515</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
    key: createCreditMemo
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    creditMemo:
      type: reference
      value: buildCreditMemo.results
    idempotencyKey:
      type: reference
      value: getCreditMemoPayload.results.idempotencyKey
  name: Create Credit Memo
```

</details>

## `createInvoice`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `idempotencyKey` | — | reference | `ref:getInvoicePayload.results.idempotencyKey` |
| ✅ | `invoice` | — | reference | `ref:buildInvoice.results` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1144–1161</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L4604–4633</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `findCreditMemoByExternalReference`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customerId` | — | reference | `ref:syncAccount.results.id` |
| ✅ | `externalReferenceId` | — | reference | `ref:getCreditMemoPayload.results.number` |
| ✅ | `externalReferenceType` | — | configVar | `cv:"External Reference Type"` |

**Results read by other steps as:** `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L5186–5206</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
    key: findCreditMemoByExternalReference
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    customerId:
      type: reference
      value: syncAccount.results.id
    externalReferenceId:
      type: reference
      value: getCreditMemoPayload.results.number
    externalReferenceType:
      type: configVar
      value: External Reference Type
  name: Find Credit Memo
```

</details>

## `findInvoiceByExternalReference`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `externalReferenceId` | — | reference | `ref:getInvoicePayload.results.invoiceId` |
| ✅ | `externalReferenceType` | — | value | `"CUSTOMER_CUSTOM"` |

**Results read by other steps as:** `<step>.results.found`

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L552–569</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `getCreditMemo`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `creditMemoId` | — | reference | `ref:getApplicationInput.results.creditMemoId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L5763–5777</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
    key: getCreditMemo
  description: ''
  inputs:
    connection:
      type: configVar
      value: Rillet Connection
    creditMemoId:
      type: reference
      value: getApplicationInput.results.creditMemoId
  name: Get Credit Memo
```

</details>

## `listBankAccounts`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L4401–4412</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L4100–4114</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `reconcileCreditMemoApplications`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `applications` | — | reference | `ref:checkApplication.results.applications` |
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `creditMemoId` | — | reference | `ref:checkApplication.results.creditMemoId` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L5967–5984</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
    key: reconcileCreditMemoApplications
  description: ''
  inputs:
    applications:
      type: reference
      value: checkApplication.results.applications
    connection:
      type: configVar
      value: Rillet Connection
    creditMemoId:
      type: reference
      value: checkApplication.results.creditMemoId
  name: Apply Credit Memo
```

</details>

## `updateCustomerFields`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customerId` | — | reference | `ref:decideAccountSync.results.customerId` |
| ✅ | `fields` | — | reference | `ref:decideAccountSync.results.fields` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L3507–3530</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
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

## `updateCustomerMetadata`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `customerId` | — | reference | `ref:buildAccountResponse.results.customerId` |
| ✅ | `metadata` | — | reference | `ref:mapAccountCustomFields.results.metadata` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L3908–3931</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
    key: updateCustomerMetadata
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
      value: buildAccountResponse.results.customerId
    metadata:
      type: reference
      value: mapAccountCustomFields.results.metadata
  name: Update Customer Metadata
```

</details>

## `updateInvoiceMetadata`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | — | configVar | `cv:"Rillet Connection"` |
| ✅ | `invoiceId` | — | reference | `ref:buildInvoiceResponse.results.response.id` |
| ✅ | `metadata` | — | reference | `ref:mapCustomFields.results.metadata` |

<details><summary>Example from <code>integrations/rillet/rillet-export.yml</code> L1282–1305</summary>

```yaml
- action:
    component:
      isPublic: false
      key: rillet
      version: 37
    key: updateInvoiceMetadata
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
    invoiceId:
      type: reference
      value: buildInvoiceResponse.results.response.id
    metadata:
      type: reference
      value: mapCustomFields.results.metadata
  name: Update Invoice Metadata
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._
- **Update Customer Fields from a reference (observed, DEV designer, integration "Rillet" v23 draft, 2026-12-03):** `fields`
  = ref `decideAccountSync.results.fields` (an object, not JSON text) is accepted: `{ name, name_on_invoice }` renamed
  sandbox customer `01a23d9e-…` (`dealhub:ACCT-23`) and kept its billing address, email and reference (GET afterwards).
