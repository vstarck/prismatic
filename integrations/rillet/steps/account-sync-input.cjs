// Two callers, one envelope (NetSuite's Account Sync): DealHub's router (an account event, today Order Executed) and
// Invoice Posted (calledFromInvoicePosted, plus the invoice's billing email). Named "Get Account Input" so Build
// Customer reads it as in Create Account Rillet. erpId: the Rillet customer DealHub links to the account, once synced.
module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.accountSyncTrigger.results.body.data;
  assert(data && typeof data === "object", "MAPPING_INCOMPLETE: the event has no body.");

  const dataPayload = data.dataPayload || {};
  const account = dataPayload.account || data.account || {};
  const accountId = account.id || data.entityId;
  assert(accountId, "MAPPING_INCOMPLETE: the event has no account id.");

  return {
    data: {
      accountId,
      customerExternalId: data.customerExternalId || null,
      erpId: accountErpId(dataPayload.accountSyncData),
      name: String(account.name || "").trim(),
      billingContact: billingContactOf(dataPayload.billingAddress, dataPayload.billingEmail),
      syncSourceId: data.syncSourceId || null,
      syncSourceDocument: data.syncSourceDocument || null, // "credit memo CM-…" from Credit Memo Sync; else an invoice
      objectUpdatedOn: Number.isFinite(account.updatedOn) ? account.updatedOn : null,
      calledFromInvoicePosted: data.calledFromInvoicePosted === true,
      customFields: customFieldsOf(dataPayload.account, data.account), // Map Account Custom Fields
      idempotencyKey: `dealhub:account:${accountId}`,
    },
  };
};

// The account's custom fields (account custom fields design 2026-12-15): dataPayload.account's, else the envelope's.
function customFieldsOf(...accounts) {
  const found = accounts.find((a) => a?.customFields && typeof a.customFields === "object");
  return found ? found.customFields : null;
}

function accountErpId(syncData) {
  return syncData?.objectType === "ACCOUNT" && syncData.erpInternalId ? syncData.erpInternalId : null;
}

// Build Customer's input: the billing email (Invoice Posted only) and address. Nothing else is read.
function billingContactOf(address, email) {
  if (!address && !email) return null;
  return { email: email || null, address: address || null };
}

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
