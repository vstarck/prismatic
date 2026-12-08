// Every check before Rillet is written (PRD Story 11 codes): our invoice, its currency, the amount due (Rillet allows no
// overpayment), and the subsidiary's cash account. A payment that no longer fits but is already on the invoice (same
// amount and date: a re-sent event) is answered as recorded. First failure wins: { ok: false, response: { error } }.
module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults.getPaymentInput.results;
  const { found, invoice } = stepResults.getInvoice.results;
  const accounts = stepResults.listBanks.results.accounts || [];
  const payments = stepResults.listInvoicePayments.results.payments || [];
  const { invoiceNumber, paymentNumber } = input;

  const stop = (error) => ({ data: { ok: false, response: { error } } });
  const ours = (invoice?.external_references || []).some(
    (r) => r?.type?.toUpperCase() === "CUSTOMER_CUSTOM" && r.id === invoiceNumber,
  );
  if (!found || !invoice || !ours) {
    return stop(`INVOICE_NOT_FOUND_IN_ERP: Rillet invoice ${input.invoiceId} is not invoice ${invoiceNumber} of this integration.`);
  }

  const due = invoice.amount_due || {};
  if (due.currency !== input.currency) {
    return stop(`CURRENCY_MISMATCH: payment ${paymentNumber} is in ${input.currency}, Rillet invoice ${invoiceNumber} in ${due.currency}.`);
  }
  const decimals = input.amount.split(".")[1]?.length ?? 0;
  const minor = (value) => Math.round(Number(value) * 10 ** decimals);
  if (!Number.isFinite(minor(due.amount))) {
    return stop(`AMOUNT_MISMATCH: Rillet invoice ${invoiceNumber} has no readable amount due.`);
  }
  if (minor(input.amount) > minor(due.amount)) {
    // A live payment only: a FAILED one booked nothing.
    const existing = payments.find(
      (p) => p?.status !== "FAILED" && minor(p?.amount?.amount) === minor(input.amount) && p.date === input.date,
    );
    if (existing) {
      logger.info(`Payment Sync: payment ${paymentNumber} is already on Rillet invoice ${invoiceNumber} (${existing.id}).`);
      return { data: { ok: true, alreadyRecorded: true, payment: existing, invoiceNumber } };
    }
    const dueText = `${(minor(due.amount) / 10 ** decimals).toFixed(decimals)} ${due.currency}`;
    return stop(
      `AMOUNT_MISMATCH: payment ${paymentNumber} (${input.amount} ${input.currency}) is more than Rillet's amount due on ${invoiceNumber} (${dueText}).`,
    );
  }

  const accountCode = cashAccount(configVars, input.entityId, invoice.subsidiary_id, accounts);
  if (!accountCode) {
    return stop(
      `CASH_ACCOUNT_NOT_MAPPED: no active Rillet bank account of the invoice's subsidiary is set for entity ${input.entityId} (Subsidiaries page, column Rillet Bank Account).`,
    );
  }

  const status = minor(input.amount) === minor(due.amount) ? "PAID" : "PARTIALLY_PAID";
  const { invoiceId, amount, currency, date, idempotencyKey } = input;
  return {
    data: {
      ok: true,
      alreadyRecorded: false,
      create: { invoiceId, amount, currency, date, accountCode, idempotencyKey },
      invoiceNumber,
      status,
    },
  };
};

// The row of the event's entity (by entity id), else the single row of the invoice's subsidiary (rows typed by display
// id, as Sync Payment); its bank account must be an ACTIVE account of that subsidiary.
function cashAccount(configVars, entityId, subsidiaryId, accounts) {
  const all = rows(configVars["Entity Subsidiary Mapping"]);
  let candidates = all.filter((row) => normalize(row?.["DealHub Entity"]) === normalize(entityId));
  if (candidates.length === 0) {
    candidates = all.filter((row) => String(row?.["Rillet Subsidiary"] ?? "").trim() === subsidiaryId);
  }
  const codes = [...new Set(candidates.map((row) => String(row?.["Rillet Bank Account"] ?? "").trim()).filter(Boolean))];
  if (codes.length !== 1) return null;
  const account = accounts.find(
    (a) => a?.account_code === codes[0] && a.subsidiary_id === subsidiaryId && a.status === "ACTIVE",
  );
  return account ? codes[0] : null;
}

function rows(mapping) {
  let value = mapping;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}

function normalize(value) {
  return String(value ?? "").trim().toUpperCase();
}
