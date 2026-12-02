// POST { token, manage, return_url } → { url } of the Stripe customer portal (change plan, card, invoices, cancel).
// The portal shows the payer's email, card and invoices, so besides the group token it needs the
// manage key that only the paying phone got at checkout (its hash sits in the subscription metadata).
import { groupFromToken, json, preflight, safeReturn, sameText, sha256, stripe } from '../_shared/billing.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);
  try {
    const { token, manage, return_url } = await req.json().catch(() => ({}));
    const back = safeReturn(return_url);
    if (!back) return json(req, { error: 'bad_return' }, 400);
    const g = await groupFromToken(token);
    if (!g) return json(req, { error: 'not_found' }, 404);
    if (!g.customer || !g.sub) return json(req, { error: 'no_customer' }, 404);
    const sub = await stripe('GET', `subscriptions/${g.sub}`);
    const want = sub.metadata?.manage_hash;
    if (!want || typeof manage !== 'string' || !sameText(await sha256(manage), want)) return json(req, { error: 'not_payer' }, 403);
    const s = await stripe('POST', 'billing_portal/sessions', { customer: g.customer, return_url: back, locale: 'cs' });
    return json(req, { url: s.url });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'server' }, 500);
  }
});
