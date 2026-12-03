<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Sage Intacct (`sage-intacct`)

| | |
|---|---|
| Component key | `sage-intacct` |
| Versions in our exports | v15 (15 steps) |
| Used in | dealhub-dev/sage-native-export.yml |
| Docs | https://prismatic.io/docs/components/sage-intacct · `pdocs show '#430'` |
| Connections seen | sageIntacctConnection (config var "Sage Intacct Connection") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `rawRequest` ("Raw Request"): used in 7 steps

> Sends a raw HTTP request to Sage Intacct.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Sage Intacct Connection"` |
| ✅ | `data` | Data | reference, value | `ref:buildGetItemQuery.results` |
| ⚠️ | `explicitArray` | — | value | `"true"` |
| ✅ | `headers` | ≈ Header | complex | — |
| ⚠️ | `maxRetries` | — | value | `"0"` |
| ✅ | `responseType` | Response Type | value | `"json"` |
| ⚠️ | `retryAllErrors` | — | value | `"false"` |
| ⚠️ | `retryDelayMS` | — | value | `"0"` |
| ✅ | `timeout` | Timeout | value | — |
| ✅ | `useExponentialBackoff` | Use Exponential Backoff | value | `"false"` |
| ❓ | UNVERIFIED | Array JSON Nodes | — | `true` |
| ❓ | UNVERIFIED | Max Retry Count | — | `0` |
| ❓ | UNVERIFIED | Retry On All Errors | — | `false` |
| ❓ | UNVERIFIED | Retry Delay (ms) | — | `0` |

**Results read by other steps as:** `<step>.results.response.operation.0.result.0.data.0.$.totalcount`, `<step>.results.response.operation.0.result.0.key.0`, `<step>.results.response.operation.0.result.0.status.0`

<details><summary>Example from <code>examples/dealhub-dev/sage-native-export.yml</code> L491–529</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sage-intacct
      version: 15
    key: rawRequest
  description: ''
  inputs:
    connection:
      type: configVar
      value: Sage Intacct Connection
    data:
      type: reference
      value: buildGetItemQuery.results
    explicitArray:
      type: value
      value: 'true'
    headers:
      type: complex
      value: []
    maxRetries:
      type: value
      value: '0'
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
      type: value
      value: ''
    useExponentialBackoff:
      type: value
      value: 'false'
  name: Get Item
```

</details>

## `getInvoice` ("Get Invoice"): used in 3 steps

> Retrieves a single invoice.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Sage Intacct Connection"` |
| ⚠️ | `fieldsInput` | — | complex | `["*"]` |
| ✅ | `recordNoInput` | ≈ Record No | reference, value | `ref:createInvoice.results.response.operation.0.result.0.key.0` |
| ❓ | UNVERIFIED | Field | — | `\*` |

**Results read by other steps as:** `<step>.results._count`

<details><summary>Example from <code>examples/dealhub-dev/sage-native-export.yml</code> L1045–1064</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sage-intacct
      version: 15
    key: getInvoice
  description: ''
  inputs:
    connection:
      type: configVar
      value: Sage Intacct Connection
    fieldsInput:
      type: complex
      value:
        - type: value
          value: '*'
    recordNoInput:
      type: reference
      value: createInvoice.results.response.operation.0.result.0.key.0
  name: Get Invoice
```

</details>

## `getARAdjustment` ("Get AR Adjustment"): used in 2 steps

> Retrieves a single AR Adjustment.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Sage Intacct Connection"` |
| ⚠️ | `fieldsInput` | — | complex | `["*"]` |
| ✅ | `recordNoInput` | ≈ Record No | reference, value | `"1002"` |
| ❓ | UNVERIFIED | Field | — | `\*` |

<details><summary>Example from <code>examples/dealhub-dev/sage-native-export.yml</code> L1782–1801</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sage-intacct
      version: 15
    key: getARAdjustment
  description: ''
  inputs:
    connection:
      type: configVar
      value: Sage Intacct Connection
    fieldsInput:
      type: complex
      value:
        - type: value
          value: '*'
    recordNoInput:
      type: value
      value: '1002'
  name: Get AR Adjustment
```

</details>

## `createCustomer` ("Create Customer"): used in 1 step

> Creates a customer and specifies a display contact and a contact list (provided via customer contacts).

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ⚠️ | `activeInput` | — | value | — |
| ⚠️ | `addressLine1Input` | — | reference | `ref:buildCustomerPayload.results.Address Line 1` |
| ⚠️ | `addressLine2Input` | — | reference | `ref:buildCustomerPayload.results.Address Line 2` |
| ✅ | `attachmentsIdInput` | ≈ Attachments ID | value | — |
| ⚠️ | `billToContactNameInput` | — | value | — |
| ⚠️ | `cellularPhoneNoInput` | — | value | — |
| ⚠️ | `cityInput` | — | reference | `ref:buildCustomerPayload.results.City` |
| ✅ | `commentsInput` | ≈ Comments | value | — |
| ✅ | `companyNameInput` | ≈ Company Name | reference | `ref:buildCustomerPayload.results.Customer Name` |
| ✅ | `connection` | Connection | configVar | `cv:"Sage Intacct Connection"` |
| ⚠️ | `contactTaxGroupNameInput` | — | value | — |
| ⚠️ | `countryInput` | — | reference | `ref:buildCustomerPayload.results.Country` |
| ✅ | `creditLimitInput` | ≈ Credit Limit | value | — |
| ✅ | `customerIdInput` | ≈ Customer ID | reference | `ref:trigger.results.body.data.encodedId` |
| ✅ | `customerNameInput` | ≈ Customer Name | reference | `ref:buildCustomerPayload.results.Customer Name` |
| ✅ | `customerTypeIdInput` | ≈ Customer Type ID | value | — |
| ✅ | `customFieldsInput` | ≈ Custom Fields | value | — |
| ✅ | `defaultCurrencyInput` | ≈ Default Currency | value | — |
| ⚠️ | `defaultInvoiceMessageInput` | — | value | — |
| ⚠️ | `defaultRevenueGlAccountNoInput` | — | value | — |
| ⚠️ | `deliveryMethodInput` | — | value | — |
| ✅ | `excludedFromContactListInput` | ≈ Excluded From Contact List | value | — |
| ⚠️ | `faxNoInput` | — | value | — |
| ⚠️ | `firstNameInput` | — | reference | `ref:buildCustomerPayload.results.First Name` |
| ⚠️ | `glGroupNameInput` | — | value | — |
| ⚠️ | `isoCountryCodeInput` | — | value | — |
| ⚠️ | `lastNameInput` | — | reference | `ref:buildCustomerPayload.results.Last Name` |
| ⚠️ | `middleNameInput` | — | value | — |
| ⚠️ | `offsetArGlAccountNoInput` | — | value | — |
| ✅ | `oneTimeInput` | ≈ One Time | value | — |
| ✅ | `onHoldInput` | ≈ On Hold | value | — |
| ⚠️ | `pagerNoInput` | — | value | — |
| ✅ | `parentCustomerIdInput` | ≈ Parent Customer ID | value | — |
| ⚠️ | `paymentTermInput` | — | value | — |
| ⚠️ | `prefixInput` | — | value | — |
| ⚠️ | `primaryContactNameInput` | — | value | — |
| ⚠️ | `primaryEmailAddressInput` | — | reference | `ref:buildCustomerPayload.results.Primary Email Address` |
| ⚠️ | `primaryPhoneNoInput` | — | reference | `ref:buildCustomerPayload.results.Primary Phone Number` |
| ⚠️ | `primaryUrlInput` | — | value | — |
| ⚠️ | `printAsInput` | — | reference | `ref:buildCustomerPayload.results.Customer Name` |
| ⚠️ | `printOptionArInvoiceTemplateNameInput` | — | value | — |
| ⚠️ | `printOptionOeAdjustmentTemplateNameInput` | — | value | — |
| ⚠️ | `printOptionOeInvoiceTemplateNameInput` | — | value | — |
| ⚠️ | `printOptionOeListTemplateNameInput` | — | value | — |
| ⚠️ | `printOptionOeOrderTemplateNameInput` | — | value | — |
| ⚠️ | `printOptionOeOtherTemplateNameInput` | — | value | — |
| ⚠️ | `printOptionOeQuoteTemplateNameInput` | — | value | — |
| ✅ | `resaleNumberInput` | ≈ Resale Number | value | — |
| ⚠️ | `restrictedDepartmentsInput` | — | complex | — |
| ⚠️ | `restrictedLocationsInput` | — | complex | — |
| ✅ | `restrictionTypeInput` | ≈ Restriction Type | value | — |
| ✅ | `salesRepEmployeeIdInput` | ≈ Sales Rep Employee ID | value | — |
| ⚠️ | `secondaryEmailAddressInput` | — | value | — |
| ⚠️ | `secondaryPhoneNoInput` | — | value | — |
| ⚠️ | `secondaryUrlInput` | — | value | — |
| ⚠️ | `shippingMethodInput` | — | value | — |
| ⚠️ | `shipToContactNameInput` | — | value | — |
| ⚠️ | `stateProvinceInput` | — | reference | `ref:buildCustomerPayload.results.State` |
| ⚠️ | `taxableInput` | — | value | — |
| ⚠️ | `taxIdInput` | — | value | — |
| ✅ | `territoryIdInput` | ≈ Territory ID | value | — |
| ⚠️ | `zipPostalCodeInput` | — | reference | `ref:buildCustomerPayload.results.Zip` |
| ❓ | UNVERIFIED | Active Status | — | — |
| ❓ | UNVERIFIED | Billing and Delivery Preferences | — | — |
| ❓ | UNVERIFIED | Contact Details | — | — |
| ❓ | UNVERIFIED | Contact Roles | — | — |
| ❓ | UNVERIFIED | GL Accounts | — | — |
| ❓ | UNVERIFIED | Name | — | — |
| ❓ | UNVERIFIED | Print Name As | — | `John A. Doe` |
| ❓ | UNVERIFIED | Print Options | — | — |
| ❓ | UNVERIFIED | Restricted Department | — | — |
| ❓ | UNVERIFIED | Restricted Location | — | — |
| ❓ | UNVERIFIED | Tax Information | — | — |

**Results read by other steps as:** `<step>.results._count`

<details><summary>Example from <code>examples/dealhub-dev/sage-native-export.yml</code> L1282–1476</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sage-intacct
      version: 15
    key: createCustomer
  description: ''
  inputs:
    activeInput:
      type: value
      value: ''
    addressLine1Input:
      type: reference
      value: buildCustomerPayload.results.Address Line 1
    addressLine2Input:
      type: reference
      value: buildCustomerPayload.results.Address Line 2
    attachmentsIdInput:
      type: value
      value: ''
    billToContactNameInput:
      type: value
      value: ''
    cellularPhoneNoInput:
      type: value
      value: ''
    cityInput:
      type: reference
      value: buildCustomerPayload.results.City
    commentsInput:
      type: value
      value: ''
    companyNameInput:
      type: reference
      value: buildCustomerPayload.results.Customer Name
    connection:
      type: configVar
      value: Sage Intacct Connection
    contactTaxGroupNameInput:
      type: value
      value: ''
    countryInput:
      type: reference
      value: buildCustomerPayload.results.Country
    creditLimitInput:
# … truncated
```

</details>

## `getCustomer` ("Get Customer"): used in 1 step

> Retrieves a single customer.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Sage Intacct Connection"` |
| ⚠️ | `fieldsInput` | — | complex | `["*"]` |
| ✅ | `recordNoInput` | ≈ Record No | reference | `ref:getAccount.results.erpInternalId` |
| ❓ | UNVERIFIED | Field | — | `\*` |

**Results read by other steps as:** `<step>.results._count`, `<step>.results._data.0.CUSTOMERID`

<details><summary>Example from <code>examples/dealhub-dev/sage-native-export.yml</code> L206–225</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sage-intacct
      version: 15
    key: getCustomer
  description: ''
  inputs:
    connection:
      type: configVar
      value: Sage Intacct Connection
    fieldsInput:
      type: complex
      value:
        - type: value
          value: '*'
    recordNoInput:
      type: reference
      value: getAccount.results.erpInternalId
  name: Get Customer
```

</details>

## `queryAndList` ("Query and List Records"): used in 1 step

> Lists specified criteria based on a query.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Sage Intacct Connection"` |
| ⚠️ | `fieldsInput` | — | complex | `["*"]` |
| ✅ | `objectNameInput` | ≈ Object Name | value | `"CUSTOMER"` |
| ✅ | `queryInput` | ≈ Query | value | `"NAME = 'Test Customer'"` |
| ❓ | UNVERIFIED | Field | — | `\*` |

<details><summary>Example from <code>examples/dealhub-dev/sage-native-export.yml</code> L1950–1972</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sage-intacct
      version: 15
    key: queryAndList
  description: ''
  inputs:
    connection:
      type: configVar
      value: Sage Intacct Connection
    fieldsInput:
      type: complex
      value:
        - type: value
          value: '*'
    objectNameInput:
      type: value
      value: CUSTOMER
    queryInput:
      type: value
      value: NAME = 'Test Customer'
  name: Query and List Records
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `sageIntacctConnection` "Web Services Credentials": inputs Company ID, Entity ID, Sender ID, Sender Password, User ID, User Password
- `pollChangesTrigger` "New and Updated Records": inputs Connection, Look-back Date, Resource Type, Show New Records, Show Updated Records
- `selectContact` "Select Contact": inputs Connection, Return Contact Name
- `selectCustomer` "Select Customer": inputs Connection, Return ID
- `selectInvoice` "Select Invoice": inputs Connection
- `selectProject` "Select Project": inputs Connection, Return ID
- `selectVendor` "Select Vendor": inputs Connection, Return ID
- `createARAdvance` "Create AR Advance": inputs Additional XML Tags, AR Advance Items, Connection, Customer ID, Financial Entity, Payment Date, Payment Method, Receipt Date, Undeposited Account No
- `createBill` "Create Bill": inputs AP Bill Items, Attachments ID, Base Currency, Bill Number, Bill Transaction Date, Bill GL Posting Date, Connection, Currency, Description, Reference Number, Due Date, On Hold, Payment Priority, Recommended to pay on, Term Name, Vendor ID
- `createContact` "Create Contact": inputs Active Status, Company Name, Connection, Contact Details, Contact Name, Name, Print Name As, Tax Information
- `createInvoice` "Create Invoice": inputs Attachments ID, Bill To Contact Name, Connection, Currency and Exchange Rate, Customer ID, Custom Fields, Date Created, GL Date Posted, Description, Due Date, External ID, Invoice Line Items, Invoice Number, No GL, Reference Number, Record No, Ship To Contact Name, Term Name
- `createProject` "Create Project": inputs Additional Fields, Connection, Invoice with Parent, Parent Project ID, Project Category, Project Description, Project ID, Project Name, Project Status, Project Type, Status
- `createVendor` "Create Vendor": inputs ACH Banking, Active Status, Attachments ID, Comments, Company Name, Connection, Contact Details, Credit Limit, Custom Fields, Default Currency, Excluded From Contact List, Form 1099, GL Accounts, Location Assigned Account No Displayed On Check Stub, Name, One Time, On Hold, Parent Vendor ID, Payment Settings, Print Name As, Restricted Department, Restricted Location, Restriction Type, Tax Information, Vendor Account No, Contact Roles, Vendor ID, Vendor Name, Vendor Type ID
- `deleteObject` "Delete Object": inputs Connection, Keys, Object
- `getApPayment` "Get AP Payment": inputs Connection, Field, Record No
- `getARAdjustmentLine` "Get AR Adjustment Line": inputs Connection, Field, Record No
- `getARAdvance` "Get AR Advance": inputs Connection, Field, Record No
- `getArPayment` "Get AR Payment": inputs Connection, Field, Record No
- `getBill` "Get Bill": inputs Connection, Field, Record No
- `getContact` "Get Contact": inputs Connection, Field, Record No
- `getProject` "Get Project": inputs Connection, Field, Record No
- `getVendor` "Get Vendor": inputs Connection, Field, Record No
- `updateARAdjustment` "Update AR Adjustment": inputs Action, Additional XML Tags, Adjustment Number, AR Adjustment Line Items, Connection, Currency, Customer ID, Date Created, GL Date Posted, Description, Exchange Rate Type, Invoice Number, Record Number
- `updateARAdvance` "Update AR Advance": inputs Additional XML Tags, AR Advance Items, Connection, Financial Entity, Payment Date, Payment Method, Receipt Date, Record No, Undeposited Account No
- `updateContact` "Update Contact": inputs Active Status, Company Name, Connection, Contact Details, Contact Name, Name, Print Name As, Tax Information
- `updateCustomer` "Update Customer": inputs Active Status, Attachments ID, Billing and Delivery Preferences, Comments, Company Name, Connection, Contact Details, Credit Limit, Contact Roles, Customer ID, Customer Name, Customer Type ID, Custom Fields, Default Currency, Excluded From Contact List, GL Accounts, Name, One Time, On Hold, Parent Customer ID, Print Name As, Print Options, Resale Number, Restricted Department, Restricted Location, Restriction Type, Sales Rep Employee ID, Tax Information, Territory ID
- `updateInvoice` "Update Invoice": inputs Attachments ID, Connection, Contact Name, Currency and Exchange Rate, Customer ID, Custom Fields, Date Created, Date Due, GL Date Posted, Description, Invoice Line Items, Invoice Number, Record Number, Reference Number, Term Name
- `updateProject` "Update Project": inputs Additional Fields, Connection, Invoice with Parent, Parent Project ID, Project Category, Project Description, Project ID, Project Name, Project Status, Project Type, Status
- `updateVendor` "Update Vendor": inputs ACH Banking, Active Status, Attachments ID, Comments, Company Name, Connection, Contact Details, Credit Limit, Custom Fields, Default Currency, Excluded From Contact List, Form 1099, GL Accounts, Location Assigned Account No Displayed On Check Stub, Name, One Time, On Hold, Parent Vendor ID, Payment Settings, Print Name As, Restricted Department, Restricted Location, Restriction Type, Tax Information, Vendor Account No, Contact Roles, Vendor ID, Vendor Name, Vendor Type ID

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._
