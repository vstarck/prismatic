// Code step "Build Invoice Response" (flow "Invoice Posted"). Paste this whole file into the code step.
// Picks the Rillet invoice (found, or just created) and returns { id, tranId } for the Stop Execution step
// "Return Invoice Response". The router reads it: internalId = id (Rillet invoice id), externalId = tranId
// (the DealHub invoice number, which Rillet keeps).
// A held invoice (approval workflow, 202) is not an invoice yet: it fails rather than report SUCCESS.

const PAYLOAD_STEP = "getInvoicePayload";
const FIND_STEP = "findInvoice";
const CREATE_STEP = "createInvoice";

module.exports = async ({ logger, configVars }, stepResults) => {
  const payload = stepResults[PAYLOAD_STEP] && stepResults[PAYLOAD_STEP].results;
  assert(payload && payload.invoice, `MAPPING_INCOMPLETE: no invoice in step "${PAYLOAD_STEP}".`);
  const number = payload.invoice.invoiceNumber;

  const found = stepResults[FIND_STEP] && stepResults[FIND_STEP].results;
  const created = stepResults[CREATE_STEP] && stepResults[CREATE_STEP].results;

  if (!(found && found.found) && created && created.held) {
    throw new Error(`INVOICE_PENDING_APPROVAL_IN_ERP: invoice ${number} waits for approval in Rillet.`);
  }
  const invoice = found && found.found ? found.invoice : created && created.invoice;
  const id = invoice && invoice.id;
  assert(id, `INVOICE_CREATE_FAILED: no Rillet invoice for invoice ${number}.`);

  logger.info(`Invoice ${number}: ${found && found.found ? "found" : "created"} in Rillet (${id})`);
  return { data: { id, tranId: number } };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
