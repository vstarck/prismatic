// Code step "Parse Callback" (flow "Dealhub Callback"). Paste this whole file into the code step.
// The Subskribe router posts here after every routed flow:
// { payload: { customerExternalId, status, message | internalId, externalId }, entityId, entity, flowName, status, entityType }.
// Returns the inputs of the "Dealhub Callback" step (dealhub-billy): { id, entity, customerExternalId, payload }.
// On FAILURE the message names the flow, as in the Xero and NetSuite integrations. Port of Xero's
// parseDealhubCallbackData without its Xero-specific error parsing.

const TRIGGER_STEP = "dealhubCallbackTrigger";

module.exports = async ({ logger, configVars }, stepResults) => {
  const trigger = stepResults[TRIGGER_STEP] && stepResults[TRIGGER_STEP].results;
  const data = trigger && trigger.body && trigger.body.data;
  assert(data && typeof data === "object", `MAPPING_INCOMPLETE: no body data in step "${TRIGGER_STEP}".`);
  assert(data.entityId, "MAPPING_INCOMPLETE: the callback has no entityId.");

  const payload = Object.assign({}, data.payload);
  if (data.status === "FAILURE") {
    payload.message = `${data.flowName} execution FAILED, message: ${toText(payload.message)}`;
  }

  return {
    data: {
      id: data.entityId,
      entity: data.entity,
      customerExternalId: payload.customerExternalId || null,
      payload,
    },
  };
};

// The router passes the execution error as is: a string, or an object.
function toText(error) {
  if (error && typeof error === "object") return error.message || JSON.stringify(error);
  return String(error || "");
}

// Throws with `message` when `condition` is falsy.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
