// Stripe → WhoDrives: keeps wd_groups.plan_until in step with the subscription.
// Stripe calls this URL directly, so it is deployed without Supabase JWT checks and instead verifies
// Stripe's signature (HMAC-SHA256 with STRIPE_WEBHOOK_SECRET, max 5 minutes old).
import { applySubscription, env, sameText } from '../_shared/billing.ts';

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

async function verified(payload: string, header: string | null) {
  const secret = env('STRIPE_WEBHOOK_SECRET');
  if (!header || !secret) return false; // fail closed until the secret is configured
  const parts = header.split(',').map(p => p.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${payload}`)));
  return sigs.some(s => sameText(s, mac));
}

Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const payload = await req.text();
  if (!(await verified(payload, req.headers.get('stripe-signature')))) return new Response('bad signature', { status: 400 });

  const event = JSON.parse(payload);
  const obj = event.data?.object ?? {};
  try {
    switch (event.type) {
      case 'checkout.session.completed':
        if (obj.mode === 'subscription' && obj.subscription) await applySubscription(obj.subscription, obj.client_reference_id ?? obj.metadata?.group_id);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await applySubscription(obj.id);
        break;
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        const sub = obj.subscription ?? obj.parent?.subscription_details?.subscription;
        if (sub) await applySubscription(sub);
        break;
      }
    }
  } catch (e) {
    console.error(event.type, e);
    return new Response('retry', { status: 500 }); // Stripe retries later
  }
  return new Response('ok');
});
