import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const frontend = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(frontend, 'dist');
const target = resolve(frontend, '../backend/public');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
if (!html.includes('/assets/') || !existsSync(resolve(target,'index.php'))) throw new Error('Missing Vite build or Laravel public directory.');
// Copy only Vite outputs. Never overwrite index.php, .htaccess, or storage.
for (const name of ['assets', 'images']) {
  if (!existsSync(resolve(dist,name))) throw new Error(`Missing build directory: ${name}`);
  mkdirSync(resolve(target,name), {recursive:true});
  cpSync(resolve(dist,name), resolve(target,name), {recursive:true, force:true});
}
// Publish entry point last, so it does not reference assets that are not yet copied.
writeFileSync(resolve(target,'storefront.html.tmp'),html);
renameSync(resolve(target,'storefront.html.tmp'),resolve(target,'storefront.html'));
console.log('Published React into backend/public. API and storage remain untouched.');
