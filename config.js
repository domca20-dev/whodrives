// Sdílení skupin přes Supabase (free tier). Prázdné hodnoty = appka funguje jen lokálně v tomhle prohlížeči.
// Klíč je "publishable"/"anon" – je veřejný z principu, data chrání databázové funkce v supabase/schema.sql.
window.WHODRIVES_CONFIG = {
  // Verze Plus má vlastní projekt "whodrives-plus" (ostrá bezplatná verze běží na projektu wgmfrgphuttwmdmmhzep).
  supabaseUrl: 'https://dwmobhhchrilktcdysyv.supabase.co',
  supabaseKey: 'sb_publishable_yfiq_awBqWVR46z5otBzqQ_cH3XKTvz',
  // Mapy.com REST API (adresy, trasy). Klíč je omezený jen na doménu appky.
  mapyKey: 'fCk5gP7bI9Nxa26meNj5jckeLluWgVxzKT7wNJEJyWc',
  // WhoDrives Plus – předplatné pro skupinu. Ceny jsou jen pro zobrazení, účtují se ceny nastavené ve Stripe.
  // portalLogin = volitelný odkaz Stripe „Customer portal login“ (správa předplatného přes e-mail).
  // checkout: false = Stripe ještě není napojený, nabídka ukáže „spouštíme brzy“ místo platby.
  plus: { yearly: 349, monthly: 49, trialDays: 30, portalLogin: '', checkout: false }
};
