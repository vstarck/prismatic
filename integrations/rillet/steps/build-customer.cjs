// Code step "Build Customer". Paste this whole file into the code step.
// Maps the Subskribe account (+ the invoice's contacts) into a Rillet POST /customers body.
// Returns { identifier, externalReference, body }: "Find Customer" searches by externalReference,
// "Create Customer" sends body.
//
// Iteration 1, the simplest case: the account on the event is the customer (no parent/child, no liable account),
// the identifier is account.id, and the mapping is fixed here (later: the Account Mapping page).
// Failures throw with the PRD's typed reasons as message prefix.

const SOURCE_STEP = "getDummyAccountInput"; // later: the trigger, stepResults.<trigger>.results.body.data

// Rillet external reference type for DealHub/Subskribe ids. Same as the invoice flow. Must exist in the Rillet org.
const EXTERNAL_REFERENCE_TYPE = "CUSTOMER_CUSTOM";

module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults[SOURCE_STEP] && stepResults[SOURCE_STEP].results;
  assert(input && typeof input === "object", `MAPPING_INCOMPLETE: no input in step "${SOURCE_STEP}".`);

  const dataPayload = input.dataPayload || {};
  const account = dataPayload.account || input.account;
  assert(account && account.id, "MAPPING_INCOMPLETE: the event has no account id.");
  const name = String(account.name || "").trim();
  assert(name, `MAPPING_INCOMPLETE: account ${account.id} has no name. Rillet requires one.`);

  // Contacts and terms come from the invoice on Invoice Posted. An account event may not carry them: then the
  // customer is created with its name only.
  const invoice = dataPayload.invoice || {};
  const billingContact = invoice.billingContact;
  const shippingContact = invoice.shippingContact;
  const paymentTerm = invoice.paymentTerm || (dataPayload.subscription && dataPayload.subscription.paymentTerm);

  const externalReference = { type: EXTERNAL_REFERENCE_TYPE, id: account.id };
  const body = { name, external_references: [externalReference] };

  const emails = buildEmails(billingContact);
  if (emails.length) body.emails = emails;

  const billing = toAddress(billingContact, "billing", logger);
  if (billing) body.billing_addresses = [billing];
  const shipping = toAddress(shippingContact, "shipping", logger);
  if (shipping) body.shipping_addresses = [shipping];

  const terms = toPaymentTerms(paymentTerm, logger);
  if (terms !== null) body.payment_terms = terms;

  logger.info(`Built customer for account ${account.id}: ${JSON.stringify(Object.keys(body))}`);
  return { data: { identifier: account.id, externalReference, body } };
};

// The billing contact's email as the main sender. Rillet rejects the same address with the same type twice
// (ignoring case and spaces), so the list is deduplicated that way.
function buildEmails(billingContact) {
  const seen = new Set();
  const emails = [];
  const add = (email, type) => {
    const value = String(email || "").trim();
    const key = `${type}:${value.toLowerCase()}`;
    if (!value || seen.has(key)) return;
    seen.add(key);
    emails.push({ email: value, type });
  };
  add(billingContact && billingContact.email, "MAIN_SENDER");
  return emails;
}

// Subskribe contact address → Rillet Address. Rillet requires line1, city, zip_code and a two-letter country
// (US: also a state). An incomplete address is left out (logged), rather than failing the customer.
function toAddress(contact, label, logger) {
  const a = contact && contact.address;
  if (!a) return null;
  const address = {
    line1: clean(a.streetAddressLine1),
    line2: clean(a.streetAddressLine2),
    city: clean(a.city),
    state: clean(a.state),
    zip_code: clean(a.zipcode),
    country: clean(a.country).toUpperCase(),
  };
  const missing = ["line1", "city", "zip_code", "country"].filter((k) => !address[k]);
  if (address.country === "US" && !address.state) missing.push("state");
  if (address.country && !/^[A-Z]{2}$/.test(address.country)) missing.push("country (2 letters)");
  if (missing.length) {
    logger.warn(`The ${label} address is incomplete (${missing.join(", ")}); it is not sent.`);
    return null;
  }
  for (const k of Object.keys(address)) if (!address[k]) delete address[k];
  return address;
}

// "NET30" → 30. Anything else is not sent (Rillet keeps its default), and logged.
function toPaymentTerms(term, logger) {
  if (!term) return null;
  const match = /^NET(\d+)$/i.exec(String(term).trim());
  if (!match) {
    logger.warn(`Payment term "${term}" has no day count; payment_terms is not sent.`);
    return null;
  }
  return Number(match[1]);
}

function clean(value) {
  return String(value || "").trim();
}

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
