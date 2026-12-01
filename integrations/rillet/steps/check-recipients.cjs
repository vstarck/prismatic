// "Report Error": right before SendGrid "Send Email", fails the run when nobody is to receive the error email (Get
// Recipients doesn't, so a Stop Execution placed earlier still previews the email). Returns { count }.
module.exports = async ({ logger }, stepResults) => {
  const to = String(stepResults.getRecipients?.results ?? "").trim();
  const count = to ? to.split(",").length : 0;
  if (!count) {
    throw new Error('No recipients: set "Support Error Emails Recipients" or "Client Error Emails Recipients".');
  }
  logger.info(`Sending the error email to ${count} recipient(s).`);
  return { data: { count } };
};
