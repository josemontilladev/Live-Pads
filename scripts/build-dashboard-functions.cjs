// Genera versiones de un solo archivo de las funciones que importan
// ../_shared/billing.ts, para pegarlas en el editor del panel de Supabase
// (el panel no ve la carpeta _shared). Salida: supabase/dashboard-paste/<función>.ts
//   node scripts/build-dashboard-functions.cjs
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'supabase');
const shared = fs.readFileSync(path.join(root, 'functions', '_shared', 'billing.ts'), 'utf8').replace(/\r\n/g, '\n');
const outDir = path.join(root, 'dashboard-paste');
fs.mkdirSync(outDir, { recursive: true });

for (const fn of ['billing', 'paypal-webhook']) {
  const src = fs.readFileSync(path.join(root, 'functions', fn, 'index.ts'), 'utf8').replace(/\r\n/g, '\n');
  const lines = src.split('\n');
  const body = lines.filter((l) => !/^import .* from '\.\.\/_shared\/billing\.ts';\s*$/.test(l)).join('\n');
  const removed = lines.length - body.split('\n').length;
  if (removed < 1) throw new Error(`${fn}: no se encontró el import de _shared`);
  const out = `// ═══ ARCHIVO GENERADO para pegar en el panel de Supabase (Edge Functions → ${fn}).\n`
    + `// No editar aquí: se genera con scripts/build-dashboard-functions.cjs a partir de\n`
    + `// supabase/functions/${fn}/index.ts + supabase/functions/_shared/billing.ts\n\n`
    + `// ─── Código compartido (_shared/billing.ts) ───\n${shared}\n\n`
    + `// ─── La función (${fn}/index.ts) ───\n${body}`;
  fs.writeFileSync(path.join(outDir, `${fn}.ts`), out);
  console.log(`${fn}: ${path.join(outDir, fn + '.ts')} (${out.split('\n').length} líneas)`);
}
