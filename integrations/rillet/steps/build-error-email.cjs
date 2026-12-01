// "Report Error": turns a caller's error (schemaVersion 1, or the legacy { errorTitle, errorMessage }) into the
// SendGrid "Send Email" inputs { to, subject, text, html }. Without caller data it uses "Get Dummy Error". Details:
// integrations/rillet-dev/README.md (Report Error).
const ERP = "Rillet";
const MAX_DETAIL = 1000; // characters of the Rillet response kept, so a huge body can't bloat the email

module.exports = async ({ logger, customer }, stepResults) => {
  const fromCaller = stepResults.reportErrorTrigger?.results?.body?.data;
  const input = isFilled(fromCaller) ? fromCaller : stepResults.getDummyError?.results;
  assert(isFilled(input), 'No error to report: the caller sent no data and there is no "getDummyError" step.');

  // Each DealHub tenant is a Prismatic customer.
  const tenant = String(customer?.name || "").trim() || "Unknown tenant";
  const email = input.error ? fromContract(input.error, tenant) : fromLegacy(input, tenant);

  const to = stepResults.getRecipients?.results || ""; // a copy, so a Stop Execution before Send Email shows it all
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
    ["What to do", e.action?.message],
    [`${ERP} said`, e.details?.erpMessage && String(e.details.erpMessage).slice(0, MAX_DETAIL)],
    ["Reference", e.details?.traceId],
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
  const cells = ([label, value]) =>
    `<tr><td valign="top"><strong>${escapeHtml(label)}</strong></td><td>${escapeHtml(value)}</td></tr>`;
  const html = `<table cellpadding="4">${rows.map(cells).join("")}</table>`;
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

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
