// Code step "Get Dummy Payload" (MOCK). Paste this whole file into the code step.
// Mocks the trigger's Subskribe "invoice" payload, until real events reach the flow.
// Shape copied from a real sandbox invoice (2026-11-07); every id, name and contact detail is replaced.
//
// Fresh per run (like "Get Payload"): invoiceNumber, taxTransactionCode, the line id, and the dates.
// Fixed on purpose: accountId, entityId, chargeId, planId… These are what the mapping looks up
// (account → Rillet customer, entity → subsidiary, charge → product), so they must stay stable.
//
// Dates are Unix SECONDS at local midnight of the tenant. The sample is US Pacific (08:00 UTC = 00:00 PST), so the
// mapping must convert in the tenant's timezone, not in UTC, or dates can shift by a day.

const TENANT_UTC_OFFSET_HOURS = -8; // US Pacific (standard time), as in the sample
const DAY = 86400;

module.exports = async ({ logger, configVars }, stepResults) => {
  const run = Date.now(); // one id per execution, shared by the invoice and its lines
  const invoiceNumber = `INV-TEST-${run}`;

  const invoiceDate = tenantMidnight(new Date());
  const dueDate = invoiceDate + 30 * DAY; // NET30
  const periodStart = invoiceDate;
  const periodEnd = invoiceDate + 365 * DAY; // one-year subscription term

  const contact = {
    id: "rh-contact-MOCK00000001",
    accountId: "rh-account-MOCK00000001",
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

  const payload = {
    invoice: {
      entityId: "ENT-MOCK0001",
      invoiceNumber,
      postedDate: Math.floor(run / 1000),
      invoiceDate,
      dueDate,
      currency: "USD",
      paymentTerm: "NET30",
      totalDiscount: 0.0,
      subTotal: 1260.0,
      taxTotal: 103.95,
      taxTransactionCode: invoiceNumber,
      total: 1363.95,
      subscriptionId: "SUB-MOCK0001",
      accountId: "rh-account-MOCK00000001",
      invoiceItems: [
        {
          id: `item-${run}-1`,
          planId: "PLAN-MOCK0001",
          chargeId: "CHRG-MOCK0001",
          orderId: "ORD-MOCK0001",
          orderLineItemId: "00000000-0000-4000-8000-000000000001",
          invoiceLineNumber: "1",
          subscriptionChargeId: "00000000-0000-4000-8000-000000000002",
          subscriptionChargeGroupId: "00000000-0000-4000-8000-000000000003",
          listAmount: 1260.0,
          discountAmount: 0.0,
          amount: 1260.0,
          taxAmount: 103.95,
          taxRate: {
            id: "00000000-0000-4000-8000-000000000004",
            name: "US VAT 0.0825",
            description: "tax rate applied to all plans",
            taxPercentage: 0.0825,
            taxInclusive: false,
            status: "ACTIVE",
          },
          listUnitPrice: 10.5,
          sellUnitPrice: 10.5,
          quantity: 10,
          periodStartDate: periodStart,
          periodEndDate: periodEnd,
          functionalListAmount: 1260.0,
          functionalDiscountAmount: 0,
          functionalAmount: 1260.0,
          functionalTaxAmount: 103.95,
        },
      ],
      billingContact: contact,
      shippingContact: { ...contact, address: { ...contact.address } },
      status: "POSTED",
      purchaseOrderRequired: false,
      emailNotifiersList: {},
      generationMethod: "API_INITIATED",
      generatedBy: "API_KEY_00000000-0000-4000-8000-000000000000_USER-ADMIN",
      functionalTotalDiscount: 0,
      functionalSubTotal: 1260.0,
      functionalTaxTotal: 103.95,
      functionalTotal: 1363.95,
    },
  };

  logger.info(`Dummy invoice payload: ${invoiceNumber}`);
  return { data: payload };
};

// Unix seconds of today's 00:00 in the tenant's timezone (fixed offset; good enough for a mock).
function tenantMidnight(now) {
  const offset = TENANT_UTC_OFFSET_HOURS * 3600;
  const localSeconds = Math.floor(now.getTime() / 1000) + offset;
  return localSeconds - (localSeconds % DAY) - offset;
}
