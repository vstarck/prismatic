// "Report Error": the valid, de-duplicated addresses of "Support Error Emails Recipients" and "Client Error Emails
// Recipients" (value lists, or comma-separated strings), comma-separated as SendGrid's To expects. Never config vars.
const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

const NAMES = ["Support Error Emails Recipients", "Client Error Emails Recipients"];

module.exports = async ({ logger, configVars }, stepResults) => {
  const entries = NAMES.map((name) => configVars[name])
    .flatMap((v) => (Array.isArray(v) ? v : String(v || "").split(",")))
    .map((v) => String(v).trim())
    .filter((v) => EMAIL.test(v));
  const isFirst = (v, i) => entries.findIndex((w) => w.toLowerCase() === v.toLowerCase()) === i;
  const to = entries.filter(isFirst); // duplicates dropped, ignoring case

  if (to.length) logger.info(`Error email recipients: ${to.length}`);
  else logger.warn(`No error email recipients: "${NAMES[0]}" and "${NAMES[1]}" are empty.`);
  return { data: to.join(",") };
};
