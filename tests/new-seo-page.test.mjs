// Tests for scripts/new-seo-page.mjs (finding F-074). Run: node --test tests/new-seo-page.test.mjs
//
// F-074: a new guide was made by copying an seo/ page and regex-replacing pieces. The page was
// CRLF, a `\n`-anchored replace matched nothing, the copy still looked valid, and a check then
// parsed the JSON-LD of the OLD page. Every test here pins one of those holes shut.
// Fixtures are placeholder copy written to a temp dir; no real page in the repo is modified.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildPage, validateEmitted, replaceExact, addToSitemap, addToIndex,
  SeoPageError, DEFAULT_TEMPLATE, DEFAULT_AUTHOR, pageUrl,
} from '../scripts/new-seo-page.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'scripts', 'new-seo-page.mjs');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
// Local EOL helper, deliberately NOT imported from the script, so a broken normaliser there cannot
// also break the fixtures (that would hide which side failed).
const toLf = (s) => s.replace(/\r\n?/g, '\n');
// Force a known EOL regardless of how this checkout stored the file (CI is LF, Windows is CRLF).
const asCrlf = (s) => toLf(s).replace(/\n/g, '\r\n');
const asLf = (s) => toLf(s);

const TEMPLATE = read(DEFAULT_TEMPLATE);
const TEMPLATE_SLUG = DEFAULT_TEMPLATE.replace(/^seo\/|\.html$/g, '');
const SLUG = 'fixture-guide-for-tests';
const spec = (over = {}) => ({
  slug: SLUG,
  title: 'Fixture Guide Title',
  description: 'Fixture description for the test page.',
  h1: 'Fixture <span class="gold">Guide</span> Heading',
  body: '  <h2>Fixture Section</h2>\n  <p>Fixture paragraph.</p>',
  date: '2026-12-06',
  index: { section: 'Training That Transfers' },
  ...over,
});
const ldOf = (html) => JSON.parse(toLf(html).match(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/)[1]);

// ---------------------------------------------------------------------------------------------
// 1. A CRLF template works (the exact shape F-074 broke on).
// ---------------------------------------------------------------------------------------------

test('a CRLF template builds a page, keeps CRLF, and leaves nothing of the old page behind', () => {
  const r = buildPage(asCrlf(TEMPLATE), spec());
  assert.equal(r.eol, '\r\n');
  assert.ok(r.html.includes('\r\n'), 'output keeps the template EOL');
  assert.equal(toLf(r.html).split('\n').length, r.html.split('\r\n').length, 'no bare LF mixed in');
  assert.ok(!r.html.includes(TEMPLATE_SLUG), 'template slug is gone');
  assert.ok(r.html.includes('<title>Fixture Guide Title | Built to Hoop</title>'));
  assert.ok(r.html.includes(`<link rel="canonical" href="${pageUrl(SLUG)}">`));
  assert.ok(r.html.includes('<h1 class="article-h1">Fixture <span class="gold">Guide</span> Heading</h1>'));
  assert.ok(r.html.includes('<p>Fixture paragraph.</p>'));
  assert.ok(r.log.every((l) => l.hits === l.expected && l.hits > 0), 'every replace hit its expected count');
});

test('an LF template builds the same page (CI checks out LF)', () => {
  const crlf = buildPage(asCrlf(TEMPLATE), spec());
  const lf = buildPage(asLf(TEMPLATE), spec());
  assert.equal(lf.eol, '\n');
  assert.equal(toLf(crlf.html), lf.html);
});

// ---------------------------------------------------------------------------------------------
// 2. The naive `\n` approach: silent on CRLF. Ours is loud.
// ---------------------------------------------------------------------------------------------

test('naive \\n replace on CRLF is a silent no-op; replaceExact turns it into a hard error', () => {
  const crlf = asCrlf(TEMPLATE);
  const anchor = /<article class="article-wrap article">\n[\s\S]*?\n<\/article>/;
  // The F-074 trap, reproduced: String.replace matches nothing and hands the old page back.
  assert.equal(crlf.replace(anchor, 'REPLACED'), crlf);
  // The same anchor through replaceExact throws instead of passing the old page through.
  assert.throws(() => replaceExact(crlf, anchor, 'REPLACED', 1, 'article body'),
    (e) => e instanceof SeoPageError && /article body.*expected 1 hit\(s\), found 0/.test(e.message));
  // And on the normalised text it hits exactly once.
  assert.equal(replaceExact(toLf(crlf), anchor, 'REPLACED', 1, 'article body').includes('REPLACED'), true);
});

// ---------------------------------------------------------------------------------------------
// 3. A missing anchor fails loudly.
// ---------------------------------------------------------------------------------------------

test('a template missing the article anchor throws, naming the anchor and the hit count', () => {
  const broken = asCrlf(TEMPLATE).replace('<article class="article-wrap article">', '<article class="something-else">');
  assert.throws(() => buildPage(broken, spec()), /article body.*expected 1 hit\(s\), found 0/);
});

test('a template with an extra utm CTA (wrong count, not zero) also throws', () => {
  const extra = asLf(TEMPLATE).replace('</footer>', `<a href="../reset.html?utm_campaign=${TEMPLATE_SLUG}">x</a>\n</footer>`);
  assert.throws(() => buildPage(extra, spec()), /utm_campaign.*expected 4 hit\(s\), found 5/);
});

test('CLI: a broken template exits 1, prints FAIL, and writes nothing', () => {
  const root = fixtureRoot();
  try {
    const t = join(root, DEFAULT_TEMPLATE);
    writeFileSync(t, readFileSync(t, 'utf8').replace('<meta property="og:url"', '<meta property="og:link"'));
    const sitemapBefore = readFileSync(join(root, 'sitemap.xml'), 'utf8');
    const r = runCli(root, spec());
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /FAIL: replace "og:url": expected 1 hit\(s\), found 0/);
    assert.equal(existsSync(join(root, 'seo', `${SLUG}.html`)), false);
    assert.equal(readFileSync(join(root, 'sitemap.xml'), 'utf8'), sitemapBefore);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------------------------------------
// 4. The JSON-LD names the new slug, and is read from the NEW page.
// ---------------------------------------------------------------------------------------------

test('emitted JSON-LD parses and names the new URL with the full author name', () => {
  const r = buildPage(asCrlf(TEMPLATE), spec());
  const ld = ldOf(r.html);
  const article = ld['@graph'].find((n) => n['@type'] === 'Article');
  assert.equal(article.url, pageUrl(SLUG));
  assert.equal(article['@id'], `${pageUrl(SLUG)}#article`);
  assert.equal(article.mainEntityOfPage, pageUrl(SLUG));
  assert.equal(article.headline, 'Fixture Guide Heading');
  assert.equal(article.datePublished, '2026-12-06');
  assert.equal(article.author.name, 'Tyrell Little');
  assert.equal(DEFAULT_AUTHOR, 'Tyrell Little');
  assert.ok(!ld['@graph'].some((n) => n['@type'] === 'FAQPage'), 'no FAQ unless the spec has one');
  assert.ok(!JSON.stringify(ld).includes(TEMPLATE_SLUG));
});

test('the old page fails validation for the new slug (the F-074 false pass)', () => {
  assert.throws(() => validateEmitted(asCrlf(TEMPLATE), SLUG), /does not name .*fixture-guide-for-tests/);
});

test('a spec FAQ emits FAQPage JSON-LD and the Quick Answers block for the new URL', () => {
  const r = buildPage(asLf(TEMPLATE), spec({ faq: [{ q: 'Fixture question?', a: 'Fixture answer.' }] }));
  const faq = ldOf(r.html)['@graph'].find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.url, pageUrl(SLUG));
  assert.equal(faq.mainEntity[0].name, 'Fixture question?');
  assert.ok(r.html.includes('<h2>Fixture question?</h2>'));
});

test('author "Ty" alone is refused; an explicit full name is kept', () => {
  assert.throws(() => buildPage(TEMPLATE, spec({ author: 'Ty' })), /never "Ty" alone/);
  const r = buildPage(TEMPLATE, spec({ author: 'Tyrell Little' }));
  assert.equal(ldOf(r.html)['@graph'][1].author.name, 'Tyrell Little');
});

// ---------------------------------------------------------------------------------------------
// 5. Sitemap and index.
// ---------------------------------------------------------------------------------------------

test('sitemap: CRLF kept, one new line after the last seo entry, duplicate refused', () => {
  const before = asCrlf(read('sitemap.xml'));
  const after = addToSitemap(before, SLUG);
  assert.ok(after.includes(`  <url><loc>${pageUrl(SLUG)}</loc></url>\r\n`));
  assert.equal(after.split('\r\n').length, before.split('\r\n').length + 1);
  assert.throws(() => addToSitemap(after, SLUG), /already lists/);
  assert.throws(() => addToSitemap('<urlset>\r\n</urlset>\r\n', SLUG), /found 0 times/);
});

test('index: ItemList grows by one with the new URL, link lands in the named section', () => {
  const before = asCrlf(read('seo/index.html'));
  const { text } = addToIndex(before, { slug: SLUG, title: 'Fixture Guide Title', summary: 'Fixture summary.', section: 'Training That Transfers' });
  const list = (function find(n) { if (n && Array.isArray(n.itemListElement)) return n; for (const v of Object.values(n || {})) { if (v && typeof v === 'object') { const h = find(v); if (h) return h; } } return null; })(ldOf(text));
  const last = list.itemListElement.at(-1);
  assert.equal(last.url, pageUrl(SLUG));
  assert.equal(last.position, list.itemListElement.length);
  assert.equal(list.numberOfItems, list.itemListElement.length);
  assert.match(toLf(text), /Training That Transfers<\/h2>[\s\S]*?<a href="fixture-guide-for-tests\.html">Fixture Guide Title<\/a>[\s\S]*?<\/ul>/);
  assert.ok(text.includes('\r\n') && !/[^\r]\n/.test(text), 'CRLF kept, no bare LF');
  assert.throws(() => addToIndex(before, { slug: SLUG, title: 'x', summary: 'y', section: 'No Such Section' }), /section "No Such Section" found 0 times/);
});

// ---------------------------------------------------------------------------------------------
// 6. CLI end to end in a temp copy of the site.
// ---------------------------------------------------------------------------------------------

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), 'bth-new-seo-'));
  mkdirSync(join(root, 'seo'));
  for (const rel of [DEFAULT_TEMPLATE, 'seo/index.html', 'sitemap.xml']) writeFileSync(join(root, rel), asCrlf(read(rel)));
  return root;
}

function runCli(root, s, extra = []) {
  const specPath = join(root, 'spec.json');
  writeFileSync(specPath, JSON.stringify(s));
  return spawnSync(process.execPath, [SCRIPT, specPath, '--root', root, ...extra], { encoding: 'utf8' });
}

test('CLI --dry prints the plan and writes nothing', () => {
  const root = fixtureRoot();
  try {
    const sitemapBefore = readFileSync(join(root, 'sitemap.xml'), 'utf8');
    const r = runCli(root, spec(), ['--dry']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /DRY RUN, nothing written/);
    assert.match(r.stdout, /create seo\/fixture-guide-for-tests\.html/);
    assert.match(r.stdout, /modify sitemap\.xml\n\s+\+\s*\d+\s+<url><loc>https:\/\/built-to-hoop\.com\/seo\/fixture-guide-for-tests\.html/);
    assert.match(r.stdout, /ok 1\/1 {2}seo\/fixture-guide-for-tests\.html {2}article body/);
    assert.equal(existsSync(join(root, 'seo', `${SLUG}.html`)), false);
    assert.equal(readFileSync(join(root, 'sitemap.xml'), 'utf8'), sitemapBefore);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('CLI writes page + sitemap + index, validates on disk, and refuses a second run', () => {
  const root = fixtureRoot();
  try {
    const r = runCli(root, spec());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /validated on disk/);
    const page = readFileSync(join(root, 'seo', `${SLUG}.html`), 'utf8');
    validateEmitted(page, SLUG);
    assert.ok(page.includes('\r\n'));
    assert.ok(readFileSync(join(root, 'sitemap.xml'), 'utf8').includes(pageUrl(SLUG)));
    assert.ok(readFileSync(join(root, 'seo', 'index.html'), 'utf8').includes(`href="${SLUG}.html"`));
    const again = runCli(root, spec());
    assert.equal(again.status, 1);
    assert.match(again.stderr, /already exists/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('CLI usage error exits 3', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(r.status, 3);
});

