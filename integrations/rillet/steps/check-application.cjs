// Campfire's checks on Rillet's full-set endpoint, before any write: the memo and invoice are ours, same customer and
// currency; a re-send (same amount already on the invoice, or balances already moved) is "already applied"; otherwise the
// amount must fit both. The output set keeps the memo's other applications: Rillet removes any left out.
module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults.getApplicationInput.results;
  const { creditMemo } = stepResults.getCreditMemo.results;
  const { invoice } = stepResults.getInvoice.results;
  const memoType = String(configVars["External Reference Type"] || "").trim().toLowerCase();
  const fail = (error) => ({ data: { ok: false, response: { error } } });

  if (!creditMemo || !holds(creditMemo, memoType, input.creditMemoNumber)) {
    return fail(`CREDIT_MEMO_NOT_FOUND_IN_ERP: Rillet credit memo ${input.creditMemoId} is not credit memo ${input.creditMemoNumber} of this integration.`);
  }
  if (!invoice || !holds(invoice, "customer_custom", input.invoiceNumber)) {
    return fail(`INVOICE_NOT_FOUND_IN_ERP: Rillet invoice ${input.invoiceId} is not invoice ${input.invoiceNumber} of this integration.`);
  }
  if (creditMemo.customer_id !== invoice.customer_id) {
    return fail(`VALIDATION_ERROR: credit memo ${input.creditMemoNumber} and invoice ${input.invoiceNumber} belong to different Rillet customers.`);
  }
  const currency = invoice.amount_due?.currency;
  const memoCurrency = creditMemo.remaining_amount?.currency ?? creditMemo.total?.currency;
  if (memoCurrency !== currency) {
    return fail(`CURRENCY_MISMATCH: credit memo ${input.creditMemoNumber} is in ${memoCurrency}, Rillet invoice ${input.invoiceNumber} in ${currency}.`);
  }

  const decimals = currencyDecimals(currency);
  const minor = (value) => Math.round(Number(value) * 10 ** decimals);
  const show = (units) => `${(units / 10 ** decimals).toFixed(decimals)} ${currency}`;
  const amount = minor(input.amount);
  const due = minor(invoice.amount_due.amount);
  const left = minor(creditMemo.remaining_amount?.amount ?? 0);
  const applications = creditMemo.applications || [];
  const ours = applications.find((application) => application.invoice_id === input.invoiceId);
  const label = {
    creditMemoNumber: input.creditMemoNumber,
    invoiceNumber: input.invoiceNumber,
    settlementId: input.settlementId,
    amount: (amount / 10 ** decimals).toFixed(decimals),
    currency,
    dueAfter: ((due - amount) / 10 ** decimals).toFixed(decimals),
  };
  const already = () => {
    logger.info(`Credit memo application ${input.settlementId}: already in Rillet: not applied again`);
    return { data: { ok: true, alreadyApplied: true, applicationId: ours?.id ?? null, label } };
  };

  if (input.expectedInvoiceBalance !== null && input.expectedCreditMemoBalance !== null) {
    const expectedDue = minor(input.expectedInvoiceBalance);
    const expectedLeft = minor(input.expectedCreditMemoBalance);
    if (due === expectedDue - amount && left === expectedLeft - amount) return already();
    if (due !== expectedDue || left !== expectedLeft) {
      return fail(
        `BALANCE_MISMATCH: DealHub expected invoice ${input.invoiceNumber} at ${show(expectedDue)} and credit memo ` +
          `${input.creditMemoNumber} at ${show(expectedLeft)}; Rillet has ${show(due)} and ${show(left)}.`,
      );
    }
  } else if (ours && minor(ours.amount?.amount) === amount) {
    return already();
  }
  if (amount > left) {
    return fail(`BALANCE_MISMATCH: credit memo ${input.creditMemoNumber} has ${show(left)} left; the application is ${show(amount)}.`);
  }
  if (amount > due) {
    return fail(`BALANCE_MISMATCH: invoice ${input.invoiceNumber} has ${show(due)} due; the application is ${show(amount)}.`);
  }

  // Rillet keeps one application per memo and invoice: ours grows by this amount (its date kept), or is added.
  const set = applications.map((application) =>
    application === ours
      ? setOf(application, { amount: { amount: ((minor(ours.amount.amount) + amount) / 10 ** decimals).toFixed(decimals), currency } })
      : setOf(application),
  );
  if (!ours) set.push({ invoice_id: input.invoiceId, amount: { amount: label.amount, currency }, application_date: input.date });
  return { data: { ok: true, alreadyApplied: false, creditMemoId: input.creditMemoId, applications: set, label } };
};

// An application as Rillet takes it back (the read model has more fields).
function setOf(application, change = {}) {
  const { invoice_id, amount, application_date } = application;
  return { invoice_id, amount, application_date, ...change };
}

// Whether a Rillet object holds our reference: type in any case (Rillet stores CUSTOMER_CUSTOM as Customer_Custom), id exactly.
function holds(object, type, id) {
  return (object.external_references || []).some(
    (reference) => String(reference.type ?? "").toLowerCase() === type && reference.id === id,
  );
}

function currencyDecimals(currency) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
}
