// Code step "Check Recipients" (flow "Report Error"). Paste this whole file into the code step.
// Goes right before SendGrid "Send Email": fails the run when there is nobody to send the error email to.
// It lives here, not in "Get Recipients", so the flow still runs up to a Stop Execution used as a preview
// (no recipients configured yet) and only refuses at the point of sending.
// Returns { data: { count } }.

const RECIPIENTS_STEP = "getRecipients";

module.exports = async ({ logger }, stepResults) => {
  const to = String((stepResults[RECIPIENTS_STEP] && stepResults[RECIPIENTS_STEP].results) || "").trim();
  const count = to ? to.split(",").length : 0;
  if (!count) throw new Error('No recipients: set "Support Error Emails Recipients" or "Client Error Emails Recipients".');
  logger.info(`Sending the error email to ${count} recipient(s).`);
  return { data: { count } };
};
