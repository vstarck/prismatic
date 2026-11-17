// Code step "Get Recipients" (flow "Report Error"). Paste this whole file into the code step.
// Getter step: returns ONLY the recipient list, so it shows in the execution log and "Build Error Email" and
// "Send Email" can reference it. Never return configVars here: step results are stored with the execution.
//
// Config vars: "Support Error Emails Recipients" (org) and "Client Error Emails Recipients" (customer), value lists
// as in NetSuite and Xero. A plain string with commas is accepted too.
// Returns { data: "a@example.com,b@example.com" }: SendGrid's To takes comma-separated addresses.
// An empty list is NOT an error here (it returns ""): the "Check Recipients" step right before Send Email fails
// instead, so the flow can still run up to a Stop Execution used as a preview.

module.exports = async ({ logger, configVars }, stepResults) => {
  const seen = new Set();
  const to = [configVars["Support Error Emails Recipients"], configVars["Client Error Emails Recipients"]]
    .flatMap((v) => (Array.isArray(v) ? v : String(v || "").split(",")))
    .map((v) => String(v).trim())
    .filter((v) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(v)) // invalid entries are dropped
    .filter((v) => !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase())); // duplicates, ignoring case

  if (to.length) logger.info(`Error email recipients: ${to.length}`);
  else logger.warn('No error email recipients: "Support Error Emails Recipients" and "Client Error Emails Recipients" are empty.');
  return { data: to.join(",") };
};
