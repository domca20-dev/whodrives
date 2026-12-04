// WhoDrives Plus – upozornění na mobil (Web Push). Jeden soubor bez importů: jde rovnou vložit do editoru v dashboardu.
//
// POST { op: 'key' }                         → { key }   veřejný klíč VAPID pro pushManager.subscribe()
// POST { token, to: [sid…], data: { e } }    → { sent }  pošle zašifrovanou zprávu zařízením ve skupině
//
// Text upozornění šifruje appka klíčem skupiny (data.e), server ho nepřečte. Push službě (Google/Apple/Mozilla)
// to jde ještě jednou šifrované podle RFC 8291, takže ani ta nevidí obsah.
// Klíče VAPID funkce vygeneruje sama při prvním použití a uloží do tabulky wd_push_keys (jen service role).
// Volitelně APP_ORIGINS (odkud smí appka volat); SUPABASE_URL a SUPABASE_SERVICE_ROLE_KEY dodává Supabase sám.

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const SUBJECT = 'https://domca20-dev.github.io/whodrives-plus/';
const origins = () => (env('APP_ORIGINS') || 'https://domca20-dev.github.io').split(',').map(s => s.trim()).filter(Boolean);
function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': origins().includes(o) ? o : origins()[0],
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

async function rpc(fn: string, args: Record<string, unknown>) {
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

/* ---------- bytes ---------- */
const te = new TextEncoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const subtle = crypto.subtle;
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}

/* ---------- VAPID keys (made once, kept in the database) ---------- */
let vapid: { pub: string; jwk: JsonWebKey; key?: CryptoKey } | null = null;
async function vapidKeys() {
  if (vapid?.key) return vapid;
  let row = await rpc('wd_push_vapid', {});
  if (!row) {
    const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const jwk = await subtle.exportKey('jwk', kp.privateKey);
    const pub = b64u(new Uint8Array(await subtle.exportKey('raw', kp.publicKey)));
    row = await rpc('wd_push_vapid', { p_pub: pub, p_jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d } }); // whoever was first wins
  }
  const key = await subtle.importKey('jwk', { ...row.jwk, ext: false }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  vapid = { pub: row.pub, jwk: row.jwk, key };
  return vapid;
}
async function vapidAuth(endpoint: string) {
  const v = await vapidKeys();
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  const sig = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key!, te.encode(`${head}.${body}`)));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.pub}`;
}

/* ---------- RFC 8291 message encryption (aes128gcm) ---------- */
export async function encryptPush(p256dh: string, auth: string, plain: Uint8Array, fixed?: { salt: Uint8Array; priv: JsonWebKey; pub: Uint8Array }) {
  const ua = unb64u(p256dh), secret = unb64u(auth);
  let asPriv: CryptoKey, asPub: Uint8Array;
  if (fixed) { asPriv = await subtle.importKey('jwk', fixed.priv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); asPub = fixed.pub; }
  else {
    const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
    asPriv = kp.privateKey; asPub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  }
  const uaKey = await subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPriv, 256));
  const ikm = await hkdf(secret, shared, cat(te.encode('WebPush: info\0'), ua, asPub), 32);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const k = await subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, cat(plain, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

type Target = { sid: string; endpoint: string; p256dh: string; auth: string };
async function sendOne(token: string, t: Target, data: string, urgent: boolean) {
  const body = await encryptPush(t.p256dh, t.auth, te.encode(JSON.stringify({ s: t.sid, e: data })));
  const res = await fetch(t.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidAuth(t.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: urgent ? '900' : '21600', Urgency: urgent ? 'high' : 'normal' },
    body,
  });
  if (res.status === 404 || res.status === 410) await rpc('wd_push_gone', { p_secret: token, p_sid: t.sid }); // the phone unsubscribed
  return res.ok;
}

const ENDPOINT_RE = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.op === 'key') return json(req, { key: (await vapidKeys()).pub });
    const { token, to, data, urgent } = b;
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(token)) return json(req, { error: 'not_found' }, 404);
    const sids = Array.isArray(to) ? [...new Set(to.filter((x: unknown) => typeof x === 'string' && /^[a-z0-9]{8,24}$/.test(x)))].slice(0, 20) : [];
    if (!sids.length || typeof data?.e !== 'string' || data.e.length > 3000 || !/^[A-Za-z0-9_-]+$/.test(data.e)) return json(req, { error: 'bad_request' }, 400);
    let targets: Target[];
    try { targets = await rpc('wd_push_targets', { p_secret: token, p_sids: sids }); }
    catch (e) { if ((e as { code?: string }).code === 'P0002') return json(req, { error: 'not_found' }, 404); throw e; }
    const ok = await Promise.all(targets.filter(t => ENDPOINT_RE.test(t.endpoint)).map(t => sendOne(token, t, data.e, !!urgent).catch(err => { console.error('push', err); return false; })));
    return json(req, { sent: ok.filter(Boolean).length });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'server' }, 500);
  }
});
