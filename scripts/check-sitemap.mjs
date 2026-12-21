// Static check: sitemap.xml and the public pages agree — no deps, no network.
// Run: node scripts/check-sitemap.mjs [rootDir]   (exit 0 = agree, 1 = a page is missing or extra)
//
// Rule: every page that is indexable (no robots noindex) must be listed in sitemap.xml, and every
// page that carries noindex must NOT be. Scanned: root *.html, and */index.html + */*.html one level
// down, except folders that hold build output / emails / assets rather than public pages.
// Orphaned <loc> entries (no file behind them) are also reported.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://built-to-hoop.com';
const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'assets', 'email-sequences', 'reset-pdfs', 'tests', 'scripts', 'social']);
// Known gaps reported as WARN (not failures) so the check can land without touching page content.
// Each one needs its own fix PR; remove the line when it is fixed.
const KNOWN = new Set([
  // empty: programs.html was the last known gap, removed from sitemap.xml 2026-12-18
]);

const root = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');

function pages(dir, rel = '') {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const r = rel ? `${rel}/${name}` : name;
    if (statSync(full).isDirectory()) {
      if (rel === '' && !SKIP_DIRS.has(name) && !name.startsWith('.')) out.push(...pages(full, r));
    } else if (name.endsWith('.html')) out.push(r);
  }
  return out;
}

const urlFor = (p) => (p === 'index.html' ? `${ORIGIN}/` : p.endsWith('/index.html') ? `${ORIGIN}/${p.slice(0, -10)}` : `${ORIGIN}/${p}`);
const noindex = (html) => /<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)
  || /<meta[^>]+content=["'][^"']*noindex[^"']*["'][^>]*name=["']robots["']/i.test(html);

const sitemapFile = join(root, 'sitemap.xml');
if (!existsSync(sitemapFile)) { console.log('FAIL: sitemap.xml not found'); process.exit(1); }
const locs = new Set([...readFileSync(sitemapFile, 'utf8').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]));

const missing = [], extra = [], warn = [];
const known = new Set();
for (const p of pages(root)) {
  const html = readFileSync(join(root, p), 'utf8');
  const listed = locs.has(urlFor(p));
  const bad = noindex(html) ? (listed ? 'extra' : null) : (listed ? null : 'missing');
  if (!bad) continue;
  if (KNOWN.has(p)) warn.push(`${p} (${bad}, known gap)`);
  else (bad === 'missing' ? missing : extra).push(p);
  known.add(urlFor(p));
}
const orphans = [...locs].filter((u) => {
  if (!u.startsWith(`${ORIGIN}/`)) return true;
  const path = u.slice(ORIGIN.length + 1);
  return !(path === '' || existsSync(join(root, path.endsWith('/') ? `${path}index.html` : path)));
});

for (const w of warn) console.log(`WARN: ${w}`);
for (const p of missing) console.log(`FAIL: indexable page missing from sitemap.xml: ${p}`);
for (const p of extra) console.log(`FAIL: noindex page listed in sitemap.xml: ${p}`);
for (const u of orphans) console.log(`FAIL: sitemap.xml lists a URL with no file behind it: ${u}`);

const failures = missing.length + extra.length + orphans.length;
console.log(failures ? `check-sitemap: ${failures} failure(s)` : `check-sitemap: OK (${locs.size} URLs)`);
process.exit(failures ? 1 : 0);
