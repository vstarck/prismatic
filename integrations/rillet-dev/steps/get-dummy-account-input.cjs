// Code step "Get Dummy Account Input" (MOCK). Paste this whole file into the code step.
// Mocks what the account flow receives, until real events reach it. Same shape from both callers:
//   - the Subskribe router (trigger body.data): { dataPayload, account, entityId, entity, customerExternalId }
//   - Invoice Posted, cross-flow: the same body plus source: "INVOICE_POSTED"
// dataPayload is copied from a real Invoice Posted event (stuff/invoice-event.json, 2026-11-09), cut down to what
// the account flow reads. Every id, name and contact detail is replaced.
//
// Fresh per run: the account id, so each run creates a new Rillet customer. To test the "already exists" path,
// set REUSE_ACCOUNT_ID to the account id of an earlier run.

const REUSE_ACCOUNT_ID = null; // e.g. "rh-account-TEST-1762680000000"

module.exports = async ({ logger, configVars }, stepResults) => {
  const run = Date.now();
  const accountId = REUSE_ACCOUNT_ID || `rh-account-TEST-${run}`;

  const contact = {
    id: "rh-contact-MOCK00000001",
    accountId,
    firstName: "Test",
    lastName: "Contact",
    email: "billing@example.com",
    phoneNumber: "+1-555-0100", // 555-0100…0199 is reserved for fictional use
    title: "Accounts Payable",
    address: {
      streetAddressLine1: "100 Example Street",
      city: "Springfield",
      state: "CA",
      country: "US",
      zipcode: "90000",
    },
    externalId: "ext-MOCK01",
    erpId: "erp-MOCK01",
    fullName: "Test Contact",
    eventObjectId: "rh-contact-MOCK00000001",
  };

  const account = {
    id: accountId,
    name: `Test Account ${run}`,
    description: "",
    currency: "USD",
    isReseller: false,
    hasAutomaticPayment: false,
    excludeFromBatchOperations: false,
    excludeFromDunning: false,
    supportedPaymentTypes: ["CHECK", "ACH", "WIRE", "CARD"],
    updatedOn: Math.floor(run / 1000),
    entityIds: ["ENT-MOCK0001"],
  };

  const dataPayload = {
    account,
    invoice: {
      entityId: "ENT-MOCK0001",
      invoiceNumber: `INV-TEST-${run}`,
      accountId,
      paymentTerm: "NET30",
      billingContact: contact,
      shippingContact: { ...contact, address: { ...contact.address } },
      status: "POSTED",
    },
    subscription: { id: "SUB-MOCK0001", accountId, paymentTerm: "NET30" },
    entity: { entityId: "ENT-MOCK0001", name: "Mock Entity", functionalCurrency: "USD" },
  };

  const input = {
    dataPayload,
    account,
    entityId: dataPayload.invoice.invoiceNumber, // the router's event Id (the invoice number on Invoice Posted)
    entity: "INVOICE", // the router's event Object
    customerExternalId: "00000000-0000-4000-8000-000000000000",
    source: "INVOICE_POSTED",
  };

  logger.info(`Dummy account input: ${accountId}`);
  return { data: input };
};
