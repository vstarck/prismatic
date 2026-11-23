// The Subskribe router posts here after every routed flow. On FAILURE the message names the flow, as in the Xero and
// NetSuite integrations (a port of Xero's parseDealhubCallbackData without its Xero-specific error parsing).
module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.dealhubCallbackTrigger.results.body.data;
  assert(data && typeof data === "object", "MAPPING_INCOMPLETE: the callback has no body.");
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
