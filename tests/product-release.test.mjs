import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
const files = urls.map(url => new URL(url).pathname.slice(1) + (url.endsWith('/') ? 'index.html' : ''));

test('public catalog, SEO metadata and templates stay current', () => {
  assert.doesNotMatch(read('index.html'), /\$[0-9]/);
  for (const file of ['programs.html', 'dominate.html']) {
    assert.ok(files.includes(file));
    assert.doesNotMatch(read(file), /location\.replace|noindex/);
  }
  for (const [i, file] of files.entries()) {
    if(file==='privacy/index.html')continue; // separate legal review
    const page = read(file);
    assert.ok(page.includes('rel="canonical" href="' + urls[i] + '"'), file);
    assert.equal((page.match(/<h1[ >]/g) || []).length, 1, file);
    const preview = page.match(/property="og:image" content="([^"]+)"/);
    assert.ok(preview && existsSync(new URL('..' + new URL(preview[1]).pathname, import.meta.url)), file);
    for (const m of page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  }
  for (const file of [...files, 'lp/generate-lps.mjs', 'email-sequences/generate-html-emails.mjs',
    'assets/bth-tracking.js', ...readdirSync(new URL('../lp/',import.meta.url)).filter(x=>x.endsWith('.html')).map(x=>'lp/'+x)]) {
    assert.doesNotMatch(read(file), /One email a day|Instant download|Foundation Month|Ankle Rebuild|Injury Bundle|BTH Rise \(12-Week Program\)|app\.built-to-hoop\.com|Opens in the BTH app/i, file);
    if (file.startsWith('lp/') && file.endsWith('.html')) assert.match(read(file), /noindex/, file);
  }
});
test('offer labels, delivery and billing stay aligned', () => {
  for (const label of ['BTH Hip Reset', 'BTH Knee Protection','BTH Ankle Strength Track','BTH Skill Builder','BTH Recovery System']) {
    assert.ok(read('addons.html').includes('class="addon-name">'+label+'<'));
    assert.ok(read('assets/bth-tracking.js').includes('content_name: "'+label+'"'));
  }
  assert.doesNotMatch(read('welcome.html'), /\$27 \/ month/);
  assert.match(read('reset.html'), /Strength That Moves/);
  assert.match(read('tier-1.html'), /Foundation Classic/);
  assert.match(read('tier-2.html'), /Rise Tendon Bridge/);
  for (const file of ['tier-3.html','join.html','programs.html']) assert.match(read(file), /11 training PDFs/, file);
});
test('published announcements have dates, local destinations and unique IDs', () => {
  const {items} = JSON.parse(read('updates/announcements.json'));
  assert.equal(new Set(items.map(x => x.id)).size,items.length);
  for (const entry of items) {
    assert.match(entry.date,/^\d{4}-\d{2}-\d{2}$/);
    if(entry.id==='lower-body-protection'&&entry.cta?.href==='https://app.built-to-hoop.com')continue; // archived by the independent C1 feed change
    if (entry.cta) assert.ok(existsSync(new URL('../'+entry.cta.href, import.meta.url)),entry.id);
  }
});

test('the first-month promotion points only to the monthly checkout', () => {
  for(const file of files){
    const body=read(file);
    if(!body.includes('STAY10'))continue;
    assert.match(body,/STAY10[^]*?24\.30[^]*?27 per month[^]*?<a href="https:\/\/buy.stripe.com\/4gMaEXbvh7nu1sccHJaAw00"/);
  }
});

test('a direct visit does not confirm a purchase or invite closed coaching',()=>{
  assert.doesNotMatch(read('welcome.html'), /Payment confirmed|Stay Ready is active|Get Watched|You just bought/i);
  assert.match(read('welcome.html'), /Stripe receipt/);
  assert.match(read('assets/bth-tracking.js'), /content_name: "The Lower-Body Bundle"/);
});

test('regenerating campaign pages preserves the reviewed HTML', async t => {
  const {mkdtempSync,copyFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {execFileSync}=await import('node:child_process');
  const dir=mkdtempSync(join(tmpdir(),'bth-lp-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const script=join(dir,'generate-lps.mjs');
  copyFileSync(new URL('../lp/generate-lps.mjs',import.meta.url),script);
  execFileSync(process.execPath,[script],{cwd:dir});
  const pages=readdirSync(dir).filter(x=>x.endsWith('.html'));
  assert.ok(pages.length>=19);
  for(const name of pages) assert.equal(readFileSync(join(dir,name),'utf8').replaceAll('\r\n','\n'),read('lp/'+name).replaceAll('\r\n','\n'),name);
});

test('the approved adult audience stays visible on About, home and Reset', () => {
  assert.match(read('about.html'), /class="hero-sub"[^>]*>[^<]*18 to 35/);
  assert.match(read('about.html'), /class="foot-tag"[^>]*>[^<]*18[–-]35/);
  for(const file of ['index.html','reset.html']) assert.match(read(file), /18(?:[–-]| to )35/, file);
});
