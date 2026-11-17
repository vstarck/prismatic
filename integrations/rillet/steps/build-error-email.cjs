// Code step "Build Error Email" (flow "Report Error"). Paste this whole file into the code step.
// Turns an error from a caller into the inputs of the SendGrid "Send Email" step:
//   to = getRecipients.results, subject = buildErrorEmail.results.subject, text = …text, html = …html
// Returns { to, subject, text, html, code, objectId }. Never returns config vars (they hold the connections).
// `to` is copied from "Get Recipients" only so a Stop Execution placed before Send Email shows the whole email;
// Send Email itself still references getRecipients.results.
//
// Input: the Invoke Flow data, at trigger.results.body.data. Error contract schemaVersion 1:
//   { schemaVersion: 1, error: { code, sourceFlow, objectType, objectId, userMessage, action?: { message },
//                                details?: { erpMessage, traceId }, lastAttempt } }
// Also accepted: the legacy NetSuite/Xero shape { errorTitle, errorMessage }.
// With no caller data (a designer test), it falls back to the "Get Dummy Error" step.
//
// Recipients come from the "Get Recipients" step (get-recipients.cjs), which runs before this one.
// Tenant: the Prismatic customer the instance belongs to (context.customer.name; each DealHub tenant is a customer).
// No config var: Xero reads an undeclared "Tenant Name" var and always prints "Unknown tenant".
// The sender is set on the Send Email step ("Error Email From", "Error Email From Name").

const TRIGGER_STEP = "reportErrorTrigger";
const DUMMY_STEP = "getDummyError";
const RECIPIENTS_STEP = "getRecipients";
const ERP = "Rillet";
const MAX_DETAIL = 1000; // characters of the Rillet response kept, so a huge body can't bloat the email

module.exports = async ({ logger, customer }, stepResults) => {
  const fromCaller = stepResults[TRIGGER_STEP] && stepResults[TRIGGER_STEP].results && stepResults[TRIGGER_STEP].results.body && stepResults[TRIGGER_STEP].results.body.data;
  const fromDummy = stepResults[DUMMY_STEP] && stepResults[DUMMY_STEP].results;
  const input = isFilled(fromCaller) ? fromCaller : fromDummy;
  assert(isFilled(input), `No error to report: the caller sent no data and there is no "${DUMMY_STEP}" step.`);

  const tenant = String((customer && customer.name) || "").trim() || "Unknown tenant";
  const email = input.error ? fromContract(input.error, tenant) : fromLegacy(input, tenant);

  const to = (stepResults[RECIPIENTS_STEP] && stepResults[RECIPIENTS_STEP].results) || "";
  logger.info(`Error email: ${email.subject}`);
  return { data: { to, ...email } };
};

// schemaVersion 1 → subject, text and HTML.
function fromContract(e, tenant) {
  const code = e.code || "INTEGRATION_ERROR";
  const objectType = e.objectType || "Object";
  const objectId = e.objectId || "unknown";
  const subject = `[${tenant}] ${objectType} ${objectId} failed to sync to ${ERP} - ${code}`;

  const rows = [
    ["Tenant", tenant],
    ["Object", `${objectType} ${objectId}`],
    ["Flow", e.sourceFlow],
    ["Reason", code],
    ["What happened", e.userMessage || "The synchronization failed."],
    ["What to do", e.action && e.action.message],
    [`${ERP} said`, e.details && e.details.erpMessage && String(e.details.erpMessage).slice(0, MAX_DETAIL)],
    ["Reference", e.details && e.details.traceId],
    ["Last attempt", e.lastAttempt && `${e.lastAttempt} (UTC)`],
  ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "");

  return { subject, ...render(rows), code, objectId };
}

// { errorTitle, errorMessage } from older callers.
function fromLegacy(input, tenant) {
  const subject = `[${tenant}] ${input.errorTitle || `Sync to ${ERP} failed`}`;
  const rows = [["Tenant", tenant], ["Message", String(input.errorMessage || "No message.").slice(0, MAX_DETAIL)]];
  return { subject, ...render(rows), code: "INTEGRATION_ERROR", objectId: null };
}

function render(rows) {
  const text = rows.map(([label, value]) => `${label}: ${value}`).join("\n");
  const html = `<table cellpadding="4">${rows
    .map(([label, value]) => `<tr><td valign="top"><strong>${escapeHtml(label)}</strong></td><td>${escapeHtml(value)}</td></tr>`)
    .join("")}</table>`;
  return { text, html };
}

function isFilled(value) {
  return value && typeof value === "object" && Object.keys(value).length > 0;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Throws with `message` when `condition` is falsy.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
