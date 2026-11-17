// Code step "Build Customer" (flow "Create Account Rillet"). Paste this whole file into the code step.
// Maps the account from "Get Account Input" into Rillet's POST /customers body. Fixed mapping (MVP, option A):
// name, the DealHub account id as external reference, the billing contact's address and email.
// Rillet's own invoice and reminder emails are switched off: DealHub owns invoicing (maintainer, 2026-11-17).
// "Create Customer" sends what this step returns.

const INPUT_STEP = "getAccountInput";

module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults[INPUT_STEP] && stepResults[INPUT_STEP].results;
  assert(input && input.accountId, `MAPPING_INCOMPLETE: no account in step "${INPUT_STEP}".`);
  assert(input.name, `MAPPING_INCOMPLETE: account ${input.accountId} has no name. Rillet requires one.`);

  const referenceType = String(configVars["External Reference Type"] || "").trim();
  assert(referenceType, 'MAPPING_INCOMPLETE: config var "External Reference Type" is empty.');

  const body = {
    name: input.name,
    external_references: [{ type: referenceType, id: input.accountId }],
    send_invoices_automatically: false,
    send_payment_reminders: false,
  };

  const billing = toAddress(input.billingContact, "billing", logger);
  if (billing) body.billing_addresses = [billing];

  const email = clean(input.billingContact && input.billingContact.email);
  if (email) body.emails = [{ email, type: "MAIN_SENDER" }];

  return { data: body };
};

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

function clean(value) {
  return String(value || "").trim();
}

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
