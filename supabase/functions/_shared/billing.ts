// WhoDrives Plus – společné věci pro serverové funkce předplatného (Supabase Edge Functions, Deno).
//
// Tajné hodnoty se nastavují v Supabase → Edge Functions → Secrets, nikdy ne do repozitáře:
//   STRIPE_SECRET_KEY       sk_test_… / sk_live_…
//   STRIPE_WEBHOOK_SECRET   whsec_…            (jen billing-webhook)
//   STRIPE_PRICE_MONTHLY    price_…            (měsíční cena ve Stripe)
//   STRIPE_PRICE_YEARLY     price_…            (roční cena ve Stripe)
//   APP_ORIGINS             https://domca20-dev.github.io,http://localhost:5181
//   TRIAL_DAYS              volitelně, např. 30
// SUPABASE_URL a SUPABASE_SERVICE_ROLE_KEY dodává Supabase sám.

export const env = (k: string, fallback = '') => Deno.env.get(k) ?? fallback;

const origins = () => env('APP_ORIGINS').split(',').map(s => s.trim()).filter(Boolean);

/** Return URL from the app, accepted only on our own origins (no open redirects). */
export function safeReturn(url: unknown): string | null {
  try {
    const u = new URL(String(url));
    if (!origins().includes(u.origin)) return null;
    u.search = ''; u.hash = '';
    return u.href;
  } catch { return null; }
}

export function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': origins().includes(o) ? o : origins()[0] ?? '',
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export const preflight = (req: Request) => new Response(null, { status: 204, headers: cors(req) });

export const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

/** Minimal Stripe REST client (form-encoded, no SDK). */
export async function stripe(method: 'GET' | 'POST', path: string, params: Record<string, string | number | undefined> = {}) {
  if (!env('STRIPE_SECRET_KEY')) throw new Error('STRIPE_SECRET_KEY is not set');
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') body.append(k, String(v));
  const url = `https://api.stripe.com/v1/${path}${method === 'GET' && [...body].length ? '?' + body : ''}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' ? body : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`stripe ${path}: ${data?.error?.message ?? res.status}`);
  return data;
}

/** Call one of our billing SQL functions with the service-role key. */
export async function rpc(fn: string, args: Record<string, unknown>) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) { const e = new Error(data?.message ?? String(res.status)) as Error & { code?: string }; e.code = data?.code; throw e; }
  return data;
}

const hexOf = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s: string) => hexOf(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export function sameText(a: string, b: string) { // constant-time compare
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export type Group = { id: string; customer: string | null; sub: string | null; plan_until: string | null };

/** The app proves group membership with the same token it uses for sync (derived from the invite secret). */
export async function groupFromToken(token: unknown): Promise<Group | null> {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  try { return await rpc('wd_billing_lookup', { p_secret: token }) as Group; }
  catch (e) { if ((e as { code?: string }).code === 'P0002') return null; throw e; }
}

/** Subscription → "Plus until". Active, trialing and past-due (Stripe still retrying) keep Plus until the period ends. */
export function planUntil(sub: Record<string, any>): string {
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? sub.trial_end;
  const live = ['active', 'trialing', 'past_due'].includes(sub.status);
  return new Date(live && end ? end * 1000 : Date.now()).toISOString();
}

export async function applySubscription(subId: string, groupHint?: string) {
  const sub = await stripe('GET', `subscriptions/${subId}`); // always the current state, so event order doesn't matter
  const gid = sub.metadata?.group_id ?? groupHint;
  if (!gid) return;
  await rpc('wd_billing_set', { p_group: gid, p_customer: sub.customer, p_sub: sub.id, p_until: planUntil(sub) });
}
