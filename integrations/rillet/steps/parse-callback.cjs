// The Subskribe router posts here after every routed flow. erpSyncMessage carries the sync message; on FAILURE it names
// the flow and message keeps only the error, as NetSuite's parseDealhubCallbackData does.
module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.dealhubCallbackTrigger.results.body.data;
  assert(data && typeof data === "object", "MAPPING_INCOMPLETE: the callback has no body.");
  assert(data.entityId, "MAPPING_INCOMPLETE: the callback has no entityId.");

  const payload = { ...data.payload };
  if (data.status === "FAILURE") {
    payload.message = toText(payload.message);
    payload.erpSyncMessage = `${data.flowName} execution FAILED, message: ${payload.message}`;
  } else if (payload.message) {
    payload.erpSyncMessage = payload.message;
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
