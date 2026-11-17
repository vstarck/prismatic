// Code step "Build Account Response" (flow "Create Account Rillet"). Paste this whole file into the code step.
// Picks the Rillet customer (found, or just created) and returns:
// - response: { id, tranId } for the Stop Execution step "Return Account Response" (what callers read);
// - callback: the ACCOUNT payload for the "Send Account Callback" step (dealhub-billy, entityData).
// Rillet customers have no number, so externalId/tranId = the DealHub account id (spec §5.1).

const INPUT_STEP = "getAccountInput";
const FIND_STEP = "findCustomer";
const CREATE_STEP = "createCustomer";

module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults[INPUT_STEP] && stepResults[INPUT_STEP].results;
  assert(input && input.accountId, `MAPPING_INCOMPLETE: no account in step "${INPUT_STEP}".`);

  const found = stepResults[FIND_STEP] && stepResults[FIND_STEP].results;
  const created = stepResults[CREATE_STEP] && stepResults[CREATE_STEP].results;
  const customer = found && found.found ? found.customer : created;
  const id = customer && customer.id;
  assert(id, `CUSTOMER_CREATE_FAILED: no Rillet customer for account ${input.accountId}.`);

  const message = found && found.found ? "Rillet customer found." : "Rillet customer created.";
  logger.info(`Account ${input.accountId}: ${message} (${id})`);

  return {
    data: {
      response: { id, tranId: input.accountId },
      callback: {
        customerExternalId: input.customerExternalId,
        status: "SUCCESS",
        internalId: id,
        externalId: input.accountId,
        message,
      },
    },
  };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
