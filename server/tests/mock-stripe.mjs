// Test-only gateway fixture. Never loaded by the application entry point.
const originalFetch = globalThis.fetch;
const sessions = new Map();
const refunds = new Map();
globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { 'Content-Type': 'application/json' },
  });
  if (url === 'https://api.stripe.com/v1/checkout/sessions' && options.method === 'POST') {
    const form = new URLSearchParams(options.body);
    const id = 'cs_test_' + (sessions.size + 1);
    const session = { id, url: 'https://checkout.example/' + id, payment_status: 'paid',
      amount_total: Number(form.get('line_items[0][price_data][unit_amount]')), currency: 'bdt',
      payment_intent: 'pi_test_' + (sessions.size + 1),
      metadata: { transactionId: form.get('metadata[transactionId]'), orderId: form.get('metadata[orderId]') } };
    sessions.set(id, session);
    return json(session);
  }
  if (url.startsWith('https://api.stripe.com/v1/checkout/sessions/')) {
    const session = sessions.get(url.split('/').at(-1));
    return session ? json(session) : json({}, 404);
  }
  if (url === 'https://api.stripe.com/v1/refunds' && options.method === 'POST') {
    const form = new URLSearchParams(options.body);
    const intent = form.get('payment_intent');
    if (![...sessions.values()].some(s => s.payment_intent === intent)) return json({}, 400);
    if (!refunds.has(intent)) refunds.set(intent, { id: 're_test_' + intent, status: 'succeeded',
      amount: Number(form.get('amount')), currency: 'bdt' });
    return json(refunds.get(intent));
  }
  if (url.startsWith('https://api.stripe.com/v1/refunds/')) {
    const refund = [...refunds.values()].find(r => r.id === url.split('/').at(-1));
    return refund ? json(refund) : json({}, 404);
  }
  if (/^http:\/\/127\.0\.0\.1:/.test(url)) return originalFetch(input, options);
  if (/^https?:\/\//.test(url)) throw new Error('Unexpected external request in isolated test');
  return originalFetch(input, options);
};
