<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# SendGrid (`sendgrid`)

| | |
|---|---|
| Component key | `sendgrid` |
| Versions in our exports | v7 (1 step), v15 (1 step), v19 (1 step), v82 (1 step) |
| Used in | dacodes-stm/netsuite-v1.yaml, dealhub-dev/dev-rillet-export.yml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/xero-export.yml |
| Docs | https://prismatic.io/docs/components/sendgrid · `pdocs show '#427'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `sendEmail` ("Send Email"): used in 4 steps

> Sends a single email to one or more recipients.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `attachmentDetails` | Attachment Details | structuredObject | `structuredObject:{"contentId":{"type":"value","value":""},"disposition":{"type":"value","value":""},"fileType":{"type":"value","value":""}}` |
| ✅ | `bcc` | BCC | value | — |
| ✅ | `cc` | CC | value | — |
| ✅ | `content` | ≈ Attachment Content | value | — |
| ⚠️ | `contentId` | — | value | — |
| ⚠️ | `disposition` | — | value | — |
| ✅ | `fileName` | File Name | value | — |
| ⚠️ | `fileType` | — | value | — |
| ✅ | `fromEmail` | From Email | configVar | `cv:"Error Email From"` |
| ✅ | `fromName` | From Name | configVar, value | `cv:"Error Email From Name"` |
| ✅ | `html` | HTML | reference, value | `ref:buildEmail.results.html` |
| ✅ | `multipleAttachments` | Multiple Attachments | value | — |
| ✅ | `personalizations` | Personalizations | value | `"[]"` |
| ✅ | `replyToEmail` | Reply To Email | value | — |
| ✅ | `replyToName` | Reply To Name | value | — |
| ⚠️ | `sendGridConnection` | — | configVar | `cv:"SendGrid Connection"` |
| ✅ | `subject` | Subject | reference | `ref:buildEmail.results.errorTitle` |
| ✅ | `subscriptionTracking` | Subscription Tracking | value | `"false"` |
| ✅ | `text` | Text | reference | `ref:buildEmail.results.errorMessage` |
| ✅ | `to` | To | reference | `ref:getRecipients.results` |
| ❓ | UNVERIFIED | Connection | — | — |

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L1620–1676</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sendgrid
      version: 15
    key: sendEmail
  description: ''
  inputs:
    bcc:
      type: value
      value: ''
    cc:
      type: value
      value: ''
    content:
      type: value
      value: ''
    fileName:
      type: value
      value: ''
    fromEmail:
      type: configVar
      value: Error Email From
    fromName:
      type: configVar
      value: Error Email From Name
    html:
      type: value
      value: ''
    multipleAttachments:
      type: value
      value: ''
    personalizations:
      type: value
      value: '[]'
    replyToEmail:
      type: value
      value: ''
    replyToName:
      type: value
      value: ''
    sendGridConnection:
      type: configVar
      value: SendGrid Connection
    subject:
# … truncated
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `apiKey` "API Key": inputs API Key
- `eventWebhook` "Managed Webhook Events": inputs Events, Friendly Name, Connection
- `pollChangesTrigger` "New and Updated Messages": inputs Look-back Date, Connection, Show New Records, Show Updated Records
- `webhook` "Webhook"
- `sendGridListsDataSource` "Select Contact Lists": inputs Connection
- `selectWebhook` "Select Webhook": inputs Connection
- `addOrUpdateContact` "Add or Update Contact": inputs Contacts, List IDs, Connection
- `createList` "Create List": inputs List Name, Connection
- `createWebhook` "Create Webhook": inputs Enabled, Events, Friendly Name, Connection, Webhook URL
- `deleteWebhook` "Delete Webhook": inputs Connection, Webhook ID
- `getAllFieldDefinitions` "Get All Field Definitions": inputs Fetch All, Pagination, Connection
- `getAllLists` "Get All Lists": inputs Fetch All, Pagination, Connection
- `getContactsByEmails` "Get Contacts by Emails": inputs Emails, Connection
- `getImportStatus` "Get Import Status": inputs Job ID, Connection
- `getListById` "Get List by ID": inputs Include Sample Contacts, List ID, Connection
- `getWebhook` "Get Webhook": inputs Connection, Webhook ID
- `initiateContactsImport` "Initiate Contacts Import": inputs Field Mappings, Is Compressed, List IDs, Connection
- `listWebhooks` "List Webhooks": inputs Connection
- `rawRequest` "Raw Request": inputs Connection, Data, File Data, File Data File Names, Form Data, Header, Max Retry Count, Method, Query Parameter, Response Type, Retry On All Errors, Retry Delay (ms), Timeout, URL, Use Exponential Backoff
- `sendEmailWithDynamicTemplate` "Send Email with Dynamic Template": inputs BCC, CC, Dynamic Template Data, From Email, From Name, Personalizations, Reply To Email, Reply To Name, Connection, Template ID, To
- `sendMultipleEmails` "Send Multiple Emails": inputs Attachment Details, BCC, CC, Attachment Content, File Name, From Email, From Name, HTML, Multiple Attachments, Personalizations, Reply To Email, Reply To Name, Connection, Subject, Text, To
- `testWebhook` "Test Webhook": inputs Connection, Test URL
- `toggleSignatureVerification` "Toggle Signature Verification": inputs Enable Signature Verification, Connection, Webhook ID
- `updateWebhook` "Update Webhook": inputs Enabled, Events, Friendly Name, Connection, Webhook URL, Webhook ID

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

Connection: `apiKey` (API Key). Its config var is "SendGrid Connection", and the connection's YAML input key wasn't checked.

Triggers:
- `eventWebhook`: creates and manages its webhook subscription.
- `pollChangesTrigger`: activity feed.
- `webhook`: manual setup.

Data sources: `sendGridListsDataSource`, `selectWebhook`.

| Action key | Label (one line) |
|---|---|
| `sendEmail` | **Used.** Send Email to one or more recipients. Inputs: Attachment Details, BCC, CC, Attachment Content, File Name, From Email, From Name, HTML, Multiple Attachments, Personalizations, Reply To Email, Reply To Name, Connection, Subject, Subscription Tracking, Text, To. To, CC and BCC take comma-separated addresses. From Email must be a verified sender. **YAML keys (observed, v82):** `sendGridConnection`, `to`, `cc`, `bcc`, `fromEmail`, `fromName`, `replyToEmail`, `replyToName`, `subject`, `text`, `html`, `personalizations` (`'[]'`), `subscriptionTracking`, `content`, `fileName`, `fileType`, `disposition`, `contentId`, `multipleAttachments`. v82 has separate `fileType`, `disposition` and `contentId` inputs, while the latest docs group them under "Attachment Details". |
| `sendEmailWithDynamicTemplate`, `sendMultipleEmails` | Send using a dynamic template, or send a separate email to each recipient. |
| `addOrUpdateContact`, `getContactsByEmails`, `initiateContactsImport`, `getImportStatus`, `createList`, `getAllLists`, `getListById`, `getAllFieldDefinitions` | Manage contacts, lists and custom fields. |
| `createWebhook`, `getWebhook`, `listWebhooks`, `updateWebhook`, `deleteWebhook`, `testWebhook`, `toggleSignatureVerification`; `rawRequest` | Manage Event Webhooks; send a raw HTTP request. |

Source: https://prismatic.io/docs/components/sendgrid.md
