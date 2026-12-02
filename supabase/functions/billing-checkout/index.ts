// POST { token, interval: 'year' | 'month', return_url } → { url } of a Stripe Checkout page for this group.
import { applySubscription, env, groupFromToken, json, preflight, safeReturn, sha256, stripe } from '../_shared/billing.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);
  try {
    const { token, interval, return_url, manage } = await req.json().catch(() => ({}));
    if (typeof manage !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(manage)) return json(req, { error: 'bad_manage' }, 400);
    const back = safeReturn(return_url);
    if (!back) return json(req, { error: 'bad_return' }, 400);
    const g = await groupFromToken(token);
    if (!g) return json(req, { error: 'not_found' }, 404);

    // already paying → manage it in the portal instead of buying twice
    if (g.sub && g.plan_until && Date.parse(g.plan_until) > Date.now()) {
      await applySubscription(g.sub, g.id).catch(() => {});
      return json(req, { error: 'already_plus' }, 409);
    }

    const price = interval === 'month' ? env('STRIPE_PRICE_MONTHLY') : env('STRIPE_PRICE_YEARLY');
    const trial = Number(env('TRIAL_DAYS', '0'));
    const session = await stripe('POST', 'checkout/sessions', {
      mode: 'subscription',
      'line_items[0][price]': price,
      'line_items[0][quantity]': 1,
      client_reference_id: g.id,
      'metadata[group_id]': g.id,
      'subscription_data[metadata][group_id]': g.id,
      // only the paying phone holds this key, so other members can't open the payer's portal (email, card, invoices)
      'subscription_data[metadata][manage_hash]': await sha256(manage),
      // a free trial only for a group that never paid before
      'subscription_data[trial_period_days]': trial > 0 && !g.customer ? trial : undefined,
      customer: g.customer ?? undefined,
      allow_promotion_codes: 'true',
      locale: 'cs',
      'custom_text[submit][message]': 'Předplatné platí pro celou skupinu a začne hned. Zrušit ho můžeš kdykoli v appce.',
      success_url: `${back}?plus=ok`,
      cancel_url: `${back}?plus=cancel`,
    });
    return json(req, { url: session.url });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'server' }, 500);
  }
});
