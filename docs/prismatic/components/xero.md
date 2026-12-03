<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Xero (`xero`)

| | |
|---|---|
| Component key | `xero` |
| Versions in our exports | v10 (29 steps) |
| Used in | dealhub-dev/xero-export.yml |
| Docs | https://prismatic.io/docs/components/xero · `pdocs show '#463'` |
| Connections seen | oauth2 (config var "Xero Connection") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `rawRequest` ("Raw Request"): used in 20 steps

> Send a raw HTTP request to Xero.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Xero Connection"` |
| ✅ | `data` | Data | reference, value | `ref:buildTaxRatePayload.results` |
| ✅ | `fileData` | File Data | complex | — |
| ✅ | `fileDataFileNames` | File Data File Names | complex | — |
| ✅ | `formData` | Form Data | complex | — |
| ✅ | `headers` | ≈ Header | complex | `[Content-Type: "application/json"]` |
| ⚠️ | `maxRetries` | — | value | `"0"` |
| ✅ | `method` | Method | value | `"GET"` |
| ⚠️ | `queryParams` | — | complex | — |
| ✅ | `responseType` | Response Type | value | `"json"` |
| ⚠️ | `retryAllErrors` | — | value | `"false"` |
| ⚠️ | `retryDelayMS` | — | value | `"0"` |
| ✅ | `timeout` | Timeout | value | — |
| ✅ | `url` | URL | reference, template, value | `"/TaxRates"` |
| ✅ | `useExponentialBackoff` | Use Exponential Backoff | value | `"false"` |
| ❓ | UNVERIFIED | Max Retry Count | — | `0` |
| ❓ | UNVERIFIED | Query Parameter | — | — |
| ❓ | UNVERIFIED | Retry On All Errors | — | `false` |
| ❓ | UNVERIFIED | Retry Delay (ms) | — | `0` |

**Results read by other steps as:** `<step>.results.Contacts.0.ContactID`, `<step>.results.CreditNotes[0].CreditNoteID}}`, `<step>.results.Invoices`, `<step>.results.Invoices[0].InvoiceID`, `<step>.results.Items`, `<step>.results.Payments[0].PaymentID`

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L315–368</summary>

```yaml
- action:
    component:
      isPublic: true
      key: xero
      version: 10
    key: rawRequest
  description: ''
  inputs:
    connection:
      type: configVar
      value: Xero Connection
    data:
      type: value
      value: ''
    fileData:
      type: complex
      value: []
    fileDataFileNames:
      type: complex
      value: []
    formData:
      type: complex
      value: []
    headers:
      type: complex
      value: []
    maxRetries:
      type: value
      value: '0'
    method:
      type: value
      value: GET
    queryParams:
      type: complex
      value: []
    responseType:
      type: value
      value: json
    retryAllErrors:
      type: value
      value: 'false'
    retryDelayMS:
      type: value
      value: '0'
    timeout:
# … truncated
```

</details>

## `getInvoice` ("Get Invoice"): used in 3 steps

> Retrieve the information and metadata of an invoice by ID.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `invoiceId` | Invoice ID | reference | `ref:createInvoice.results.Invoices[0].InvoiceID` |
| ⚠️ | `xeroConnection` | — | configVar | `cv:"Xero Connection"` |
| ❓ | UNVERIFIED | Connection | — | — |

**Results read by other steps as:** `<step>.results.Invoices`, `<step>.results.Invoices.0.CreditNotes`

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L2369–2383</summary>

```yaml
- action:
    component:
      isPublic: true
      key: xero
      version: 10
    key: getInvoice
  description: ''
  inputs:
    invoiceId:
      type: reference
      value: createInvoice.results.Invoices[0].InvoiceID
    xeroConnection:
      type: configVar
      value: Xero Connection
  name: Get Record
```

</details>

## `getContact` ("Get Contact"): used in 2 steps

> Retrieve the information and metadata of a contact by ID.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `contactId` | Contact ID | reference | `ref:getAccountQuery.results.value` |
| ⚠️ | `xeroConnection` | — | configVar | `cv:"Xero Connection"` |
| ❓ | UNVERIFIED | Connection | — | — |

**Results read by other steps as:** `<step>.results.Contacts.0.ContactID`, `<step>.results.Status`

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L1161–1181</summary>

```yaml
- action:
    component:
      isPublic: true
      key: xero
      version: 10
    key: getContact
  description: ''
  errorConfig:
    delaySeconds: null
    errorHandlerType: ignore
    ignoreFinalError: null
    maxAttempts: null
    usesExponentialBackoff: null
  inputs:
    contactId:
      type: reference
      value: getAccountQuery.results.value
    xeroConnection:
      type: configVar
      value: Xero Connection
  name: Get Xero Account
```

</details>

## `getPayment` ("Get Payment"): used in 2 steps

> Retrieve the information and metadata of a payment by ID.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `paymentId` | Payment ID | reference | `ref:createPayment.results.Payments[0].PaymentID` |
| ⚠️ | `xeroConnection` | — | configVar | `cv:"Xero Connection"` |
| ❓ | UNVERIFIED | Connection | — | — |

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L3978–3992</summary>

```yaml
- action:
    component:
      isPublic: true
      key: xero
      version: 10
    key: getPayment
  description: ''
  inputs:
    paymentId:
      type: reference
      value: createPayment.results.Payments[0].PaymentID
    xeroConnection:
      type: configVar
      value: Xero Connection
  name: Get Record
```

</details>

## `listAccounts` ("List Accounts"): used in 1 step

> List all accounts.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `modifiedAfter` | Modified After | value | — |
| ✅ | `where` | Where | value | — |
| ⚠️ | `xeroConnection` | — | configVar | `cv:"Xero Connection"` |
| ❓ | UNVERIFIED | Connection | — | — |

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L3824–3841</summary>

```yaml
- action:
    component:
      isPublic: true
      key: xero
      version: 10
    key: listAccounts
  description: ''
  inputs:
    modifiedAfter:
      type: value
      value: ''
    where:
      type: value
      value: ''
    xeroConnection:
      type: configVar
      value: Xero Connection
  name: Get Bank Accounts
```

</details>

## `listConnections` ("List Connections"): used in 1 step

> List all connections.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ⚠️ | `xeroConnection` | — | configVar | `cv:"Xero Connection"` |
| ❓ | UNVERIFIED | Connection | — | — |

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L197–208</summary>

```yaml
- action:
    component:
      isPublic: true
      key: xero
      version: 10
    key: listConnections
  description: ''
  inputs:
    xeroConnection:
      type: configVar
      value: Xero Connection
  name: Get Connection Information
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `oauth2` "OAuth 2.0": inputs Authorize URL, Client ID, Client Secret, Scopes, Tenant Name, Token URL
- `xeroOAuthClientCredentials` "OAuth 2.0 Client Credentials": inputs Client ID, Client Secret, Scopes, Token URL
- `pollChangesTrigger` "New and Updated Records": inputs Look-back Date, Resource Type, Show New Records, Show Updated Records, Connection
- `webhook` "Webhook": inputs Webhook Key
- `selectAccount` "Select Account": inputs Connection
- `selectContact` "Select Contact": inputs Connection
- `selectInvoice` "Select Invoice": inputs Connection
- `selectItem` "Select Item": inputs Connection
- `selectPayment` "Select Payment": inputs Connection
- `addNoteToInvoice` "Add Note to Invoice": inputs Invoice ID, Notes, Connection
- `addNoteToItem` "Add Note to Item": inputs Item ID, Notes, Connection
- `archiveAccount` "Archive Account": inputs Account ID, Connection
- `archiveContact` "Archive Contact": inputs Contact ID, Connection
- `createAccount` "Create Account": inputs Account Code, Account Name, Account Type, Bank Account Number, Optional Values, Show In Expense Claims, Connection
- `createAttachment` "Create Attachment": inputs Content Type, File Data, File Name, Object ID, Object Type, Connection
- `createContact` "Create Contact": inputs Accounts Payable Tax Type, Accounts Receivable Tax Type, Additional Fields, Address, Address Type, Bank Account Details, City, Contact Name, Contact Status, Country, Default Currency, Email Address, First Name, Last Name, Postal Code, Region, Tax Number, Connection
- `createInvoice` "Create Invoice": inputs Additional Fields, Contact ID, Currency Code, Date, Date String, Due Date, Due Date String, Invoice Number, Invoice Status, Invoice Type, Line Amount Type, Line Items, Reference, Sent To Contact, URL, Connection
- `createItem` "Create Item": inputs Description, Inventory Asset Account Code, Is Purchased, Is Sold, Item Code, Item Name, Purchase Account Code, Purchase Description, Purchase Tax Type, Purchase Unit Price, Sales Account Code, Sales Tax Type, Sales Unit Price, Connection
- `deleteAccount` "Delete Account": inputs Account ID, Connection
- `deleteInvoice` "Delete Invoice": inputs Invoice ID, Connection
- `deleteItem` "Delete Item": inputs Item ID, Connection
- `getAccount` "Get Account": inputs Account ID, Connection
- `getAttachment` "Get Attachment": inputs File Name, Object ID, Object Type, Connection
- `getContactHistory` "Get Contact History": inputs Contact ID, Connection
- `getItem` "Get Item": inputs Item ID, Connection
- `getItemHistory` "Get Item History": inputs Item ID, Connection
- `getPaymentHistory` "Get Payment History": inputs Payment ID, Connection
- `listContacts` "List Contacts": inputs Fetch All, Modified After, Page Number, Where, Connection
- `listInvoices` "List Invoices": inputs Fetch All, Modified After, Page Number, Where, Connection
- `listItems` "List Items": inputs Modified After, Where, Connection
- `listPayments` "List Payments": inputs Fetch All, Modified After, Page Number, Where, Connection
- `payInvoice` "Pay Invoice": inputs Account ID, Date String, Invoice ID, Payment Amount, Connection
- `reversePayment` "Reverse Payment": inputs Payment ID, Connection
- `sendInvoice` "Send Invoice": inputs Invoice ID, Connection
- `updateAccount` "Update Account": inputs Account Code, Account ID, Account Name, Account Type, Description, Enable Payments To Account, Optional Values, Purchase Tax Type, Show In Expense Claims, Connection
- `updateContact` "Update Contact": inputs Accounts Payable Tax Type, Accounts Receivable Tax Type, Additional Fields, Address, Address Type, Bank Account Details, City, Contact ID, Contact Name, Contact Number, Contact Status, Country, Default Currency, Email Address, First Name, Last Name, Postal Code, Region, Tax Number, Connection
- `updateItem` "Update Item": inputs Description, Optional Values, Inventory Asset Account Code, Is Purchased, Is Sold, Item Code, Item ID, Item Name, Purchase Account Code, Purchase Description, Purchase Tax Type, Purchase Unit Price, Sales Account Code, Sales Tax Type, Sales Unit Price, Connection
- `voidInvoice` "Void Invoice": inputs Invoice ID, Connection

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._
