// Code step "Build Account Response". Paste this whole file into the code step. Runs after the "Customer Found?"
// branch, so both paths end here. The flow then ends with a Stop Execution step:
//   "Return Account Response": statusCode 200, contentType application/json,
//   jsonBody = reference buildAccountResponse.results
// Returns { id, tranId, created }:
//   - the router reads the last step: id = Rillet customer id (ERP internal id), tranId = the identifier
//     (ERP external id). The router sets entityType "account" only when the LAST step's name contains
//     "account", so keep "Account" in the Stop Execution step's name;
//   - Invoice Posted reads invokeFlow.results.id as the invoice's customer_id.

const CUSTOMER_STEP = "buildCustomer";
const FIND_STEP = "findCustomer";
const CREATE_STEP = "createCustomer";

module.exports = async ({ logger, configVars }, stepResults) => {
  const customer = stepResults[CUSTOMER_STEP].results;
  const found = stepResults[FIND_STEP] && stepResults[FIND_STEP].results;
  const created = stepResults[CREATE_STEP] && stepResults[CREATE_STEP].results; // only set on the "Not Found" path

  const id = (found && found.found && found.id) || (created && created.id);
  if (!id) throw new Error(`CUSTOMER_CREATE_FAILED: no Rillet customer id for account ${customer.identifier}.`);

  const result = { id, tranId: customer.identifier, created: !(found && found.found) };
  logger.info(`Account ${customer.identifier} → Rillet customer ${id}${result.created ? " (created)" : " (already existed)"}`);
  return { data: result };
};
