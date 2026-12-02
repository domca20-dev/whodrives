// Prints one Edge Function as a single file (shared code inlined) for the editor in the Supabase dashboard.
//   node dev/bundle-function.mjs billing-checkout > /tmp/billing-checkout.ts
// With the Supabase CLI this isn't needed: `supabase functions deploy <name>` bundles supabase/functions itself.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const name = process.argv[2];
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'functions');
if (!name || !fs.existsSync(path.join(dir, name, 'index.ts'))) {
  console.error('usage: node dev/bundle-function.mjs <billing-checkout|billing-portal|billing-webhook>');
  process.exit(1);
}
const shared = fs.readFileSync(path.join(dir, '_shared', 'billing.ts'), 'utf8').replace(/^export /gm, '');
const fn = fs.readFileSync(path.join(dir, name, 'index.ts'), 'utf8').replace(/^import \{[^}]*\} from '\.\.\/_shared\/billing\.ts';\n/m, '');
if (fn.includes('_shared/')) { console.error('unexpected import left in', name); process.exit(1); }
process.stdout.write(`// ${name} – jednosouborová verze pro editor v Supabase dashboardu.\n// Zdroj: supabase/functions/${name}/index.ts + supabase/functions/_shared/billing.ts (větev plus).\n\n/* ---- shared ---- */\n${shared}\n/* ---- function ---- */\n${fn}`);
