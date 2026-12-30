#!/usr/bin/env node
// Scaffold a new SEO guide page under seo/ from an existing guide, fail-closed (finding F-074).
//
// Why this exists: new guides used to be made by copying a ~28KB page and regex-replacing pieces
// by hand. The pages are CRLF on a Windows checkout, so a `\n`-anchored replace matched nothing,
// the copy still looked valid, and a later check parsed the JSON-LD of the OLD page: a false pass.
// This script closes each of those holes:
//   1. EOL is normalised to \n before any replace, and the source EOL is restored on write.
//   2. Every replace must hit EXACTLY its expected count. Zero hits is a hard error (exit 1).
//   3. The template's own slug, title and description must be gone from the output.
//   4. The JSON-LD is validated from the file as WRITTEN to disk, and must name the new URL.
//   5. Nothing is written unless every file was built and validated in memory first.
//
// Usage:
//   node scripts/new-seo-page.mjs <spec.json> [--dry] [--template seo/<page>.html] [--root <dir>]
//
// Spec (JSON):
//   {
//     "slug": "my-new-guide",               required, lowercase-hyphen, becomes seo/<slug>.html
//     "title": "Page Title",                required, <title> gets " | Built to Hoop" appended
//     "description": "Meta description.",   required, meta description + og:description
//     "h1": "Page <span class=\"gold\">H1</span>",   required, HTML allowed
//     "body": "<h2>...</h2><p>...</p>",     required unless bodyFile is given (HTML)
//     "bodyFile": "body.html",              optional, read relative to the spec file
//     "date": "2026-12-06",                 required, datePublished + dateModified
//     "author": "Tyrell Little",            optional, defaults to "Tyrell Little" (never "Ty" alone)
//     "eyebrow": "Topic · Pickup",          optional, plain text above the H1
//     "faq": [{"q": "...", "a": "..."}],    optional, emits FAQPage JSON-LD + the Quick Answers block
//     "index": {                            required while seo/index.html exists
//       "section": "Training That Transfers",   an existing guide-section-title on seo/index.html
//       "title": "Link text",               optional, defaults to title
//       "summary": "One line."              optional, defaults to description
//     }
//   }
//
// Exit codes: 0 written (or dry plan printed), 1 a check failed (nothing written), 3 usage error.
// It never commits, pushes or deploys. It writes no article copy of its own.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://built-to-hoop.com';
export const DEFAULT_TEMPLATE = 'seo/legs-feel-heavy-playing-basketball.html';
export const DEFAULT_AUTHOR = 'Tyrell Little';
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class SeoPageError extends Error {}

// ---------------------------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------------------------

export const detectEol = (text) => (text.includes('\r\n') ? '\r\n' : '\n');
export const normalizeEol = (text) => text.replace(/\r\n?/g, '\n');
export const applyEol = (text, eol) => (eol === '\n' ? text : text.replace(/\n/g, eol));
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const escapeAttr = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const stripTags = (s) => String(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
export const pageUrl = (slug) => `${SITE}/seo/${slug}.html`;
const countMatches = (text, re) => (text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length;

/**
 * Replace every match of `pattern`, but only if it matches exactly `expected` times.
 * A zero-hit replace is the F-074 failure mode, so it throws instead of passing the text through.
 * The replacement is always applied as a function so `$` in page copy is never read as a group ref.
 */
export function replaceExact(text, pattern, replacement, expected, label, log) {
  const flags = pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g';
  const re = new RegExp(pattern.source, flags);
  const hits = (text.match(re) || []).length;
  if (log) log.push({ label, expected, hits });
  if (hits !== expected) {
    throw new SeoPageError(`replace "${label}": expected ${expected} hit(s), found ${hits}`);
  }
  return text.replace(re, typeof replacement === 'function' ? replacement : () => replacement);
}

function one(text, re, label) {
  const all = [...text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))];
  if (all.length !== 1) throw new SeoPageError(`${label}: expected exactly 1 match, found ${all.length}`);
  return all[0];
}

const LD_RE = /<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/;

function readLd(text, label) {
  const m = one(text, LD_RE, `${label} JSON-LD block`);
  try {
    return { match: m, json: JSON.parse(m[1]) };
  } catch (e) {
    throw new SeoPageError(`${label} JSON-LD does not parse: ${e.message}`);
  }
}

const graphNode = (ld, type) => (ld['@graph'] || []).find((n) => n && n['@type'] === type);

// ---------------------------------------------------------------------------------------------
// Spec
// ---------------------------------------------------------------------------------------------

export function validateSpec(input) {
  if (!input || typeof input !== 'object') throw new SeoPageError('spec must be a JSON object');
  const spec = { ...input };
  for (const k of ['slug', 'title', 'description', 'h1', 'body', 'date']) {
    if (typeof spec[k] !== 'string' || !spec[k].trim()) throw new SeoPageError(`spec.${k} is required`);
  }
  if (!SLUG_RE.test(spec.slug)) throw new SeoPageError(`spec.slug "${spec.slug}" must be lowercase words joined by hyphens`);
  if (spec.slug === 'index') throw new SeoPageError('spec.slug "index" is the guide index, not a guide');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spec.date) || Number.isNaN(Date.parse(`${spec.date}T00:00:00Z`))) {
    throw new SeoPageError(`spec.date "${spec.date}" must be YYYY-MM-DD`);
  }
  if (/\|\s*Built to Hoop\s*$/i.test(spec.title)) throw new SeoPageError('spec.title must not include "| Built to Hoop" (it is appended)');
  spec.author = spec.author === undefined ? DEFAULT_AUTHOR : spec.author;
  if (typeof spec.author !== 'string' || !spec.author.trim()) throw new SeoPageError('spec.author must be a non-empty string');
  if (/^ty\.?$/i.test(spec.author.trim())) throw new SeoPageError('spec.author must be the full name "Tyrell Little", never "Ty" alone');
  if (/<\/?article\b|<script\b/i.test(spec.body)) throw new SeoPageError('spec.body must not contain <article> or <script> tags');
  if (spec.faq !== undefined) {
    if (!Array.isArray(spec.faq) || spec.faq.some((f) => !f || typeof f.q !== 'string' || typeof f.a !== 'string' || !f.q.trim() || !f.a.trim())) {
      throw new SeoPageError('spec.faq must be an array of {"q": "...", "a": "..."}');
    }
  }
  return spec;
}

// ---------------------------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------------------------

function articleHtml(spec) {
  const lines = ['<article class="article-wrap article">'];
  if (spec.eyebrow) lines.push(`  <div class="article-eyebrow">${escapeText(spec.eyebrow)}</div>`);
  lines.push(`  <h1 class="article-h1">${spec.h1}</h1>`, '', normalizeEol(spec.body).replace(/^\n+|\n+$/g, ''));
  if (spec.faq && spec.faq.length) {
    lines.push('', '<section class="quick-answers" aria-label="Quick answers">', '  <div class="article-eyebrow">Quick Answers</div>');
    spec.faq.forEach((f, i) => {
      const h = i === 0 ? 'h2' : 'h3';
      lines.push(`  <${h}>${escapeText(f.q)}</${h}>`, `  <p>${escapeText(f.a)}</p>`);
    });
    lines.push('</section>');
  }
  lines.push('</article>');
  return lines.join('\n');
}

function ldHtml(spec, templateLd) {
  const url = pageUrl(spec.slug);
  const org = graphNode(templateLd, 'Organization');
  const tArticle = graphNode(templateLd, 'Article');
  if (!org) throw new SeoPageError('template JSON-LD has no Organization node');
  if (!tArticle || !tArticle.author) throw new SeoPageError('template JSON-LD has no Article node with an author');
  const graph = [
    org,
    {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: stripTags(spec.h1),
      description: spec.description,
      url,
      mainEntityOfPage: url,
      datePublished: spec.date,
      dateModified: spec.date,
      inLanguage: 'en-US',
      author: { ...tArticle.author, name: spec.author },
      publisher: tArticle.publisher,
      isPartOf: tArticle.isPartOf,
    },
  ];
  if (spec.faq && spec.faq.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      url,
      mainEntity: spec.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    });
  }
  // < keeps any "</script>" inside page copy from closing the block early; JSON.parse reads it back.
  const json = JSON.stringify({ '@context': templateLd['@context'], '@graph': graph }, null, 2).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">\n${json}\n</script>`;
}

/**
 * Build the new page from a template page's raw text. Returns the HTML in the template's EOL,
 * plus a log of every replace and its hit count.
 */
export function buildPage(templateRaw, specInput) {
  const spec = validateSpec(specInput);
  const eol = detectEol(templateRaw);
  let t = normalizeEol(templateRaw);
  const log = [];

  const canon = one(t, /<link rel="canonical" href="https:\/\/built-to-hoop\.com\/seo\/([a-z0-9-]+)\.html">/, 'template canonical');
  const tSlug = canon[1];
  if (tSlug === spec.slug) throw new SeoPageError(`spec.slug "${spec.slug}" is the template's own slug`);
  const tTitle = one(t, /<title>([^<]*)<\/title>/, 'template <title>')[1];
  const tDesc = one(t, /<meta name="description" content="([^"]*)">/, 'template meta description')[1];
  const tLd = readLd(t, 'template').json;
  const url = pageUrl(spec.slug);
  const title = `${spec.title} | Built to Hoop`;

  // Order matters: the article goes first, so a template that links to itself from its own body
  // cannot change the utm count below.
  t = replaceExact(t, /<article class="article-wrap article">\n[\s\S]*?\n<\/article>/, articleHtml(spec), 1, 'article body', log);
  t = replaceExact(t, LD_RE, ldHtml(spec, tLd), 1, 'JSON-LD block', log);
  t = replaceExact(t, /<title>[^<]*<\/title>/, `<title>${escapeText(title)}</title>`, 1, '<title>', log);
  t = replaceExact(t, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${escapeAttr(spec.description)}">`, 1, 'meta description', log);
  t = replaceExact(t, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escapeAttr(title)}">`, 1, 'og:title', log);
  t = replaceExact(t, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${escapeAttr(spec.description)}">`, 1, 'og:description', log);
  t = replaceExact(t, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`, 1, 'canonical', log);
  t = replaceExact(t, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 1, 'og:url', log);
  t = replaceExact(t, /<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${escapeAttr(title)}">`, 1, 'twitter:title', log);
  t = replaceExact(t, /<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${escapeAttr(spec.description)}">`, 1, 'twitter:description', log);
  // nav CTA, mobile-menu CTA, CTA band, footer
  t = replaceExact(t, new RegExp(`utm_campaign=${escRe(tSlug)}"`), `utm_campaign=${spec.slug}"`, 4, 'utm_campaign (nav, mobile, cta band, footer)', log);
  t = replaceExact(t, new RegExp(`id="bth-email-seo-${escRe(tSlug)}-html"`), `id="bth-email-seo-${spec.slug}-html"`, 1, 'email input id', log);

  // Nothing of the old page may survive.
  const leftovers = [
    [tSlug, 'template slug'],
    [`<title>${tTitle}</title>`, 'template <title>'],
    [`content="${tDesc}"`, 'template description'],
  ].filter(([needle]) => t.includes(needle));
  if (leftovers.length) {
    throw new SeoPageError(`template text survived the rewrite: ${leftovers.map(([n, l]) => `${l} (${n})`).join(', ')}`);
  }

  validateEmitted(t, spec.slug, spec.author);
  return { html: applyEol(t, eol), eol, log, url, templateSlug: tSlug, spec };
}

/**
 * Validate a page AS EMITTED: exactly one JSON-LD block, it parses, and it names the new URL.
 * Fed the template (the old page) for a new slug, this throws. That is the F-074 false pass.
 */
export function validateEmitted(htmlRaw, slug, author = DEFAULT_AUTHOR) {
  const html = normalizeEol(htmlRaw);
  const url = pageUrl(slug);
  const blocks = countMatches(html, /<script type="application\/ld\+json">/);
  if (blocks !== 1) throw new SeoPageError(`emitted page: expected 1 JSON-LD block, found ${blocks}`);
  const ld = readLd(html, 'emitted page').json;
  const article = graphNode(ld, 'Article');
  const problems = [];
  if (!article) problems.push('no Article node');
  else {
    if (article.url !== url) problems.push(`Article.url is ${article.url}`);
    if (article['@id'] !== `${url}#article`) problems.push(`Article.@id is ${article['@id']}`);
    if (article.mainEntityOfPage !== url) problems.push(`Article.mainEntityOfPage is ${article.mainEntityOfPage}`);
    const name = article.author && article.author.name;
    if (name !== author) problems.push(`Article.author.name is ${name}, expected ${author}`);
    if (/^ty\.?$/i.test(String(name).trim())) problems.push('Article.author.name is "Ty" alone');
  }
  const faq = graphNode(ld, 'FAQPage');
  if (faq && (faq.url !== url || faq['@id'] !== `${url}#faq`)) problems.push(`FAQPage names ${faq.url}`);
  const canon = html.match(/<link rel="canonical" href="([^"]*)">/);
  if (!canon || canon[1] !== url) problems.push(`canonical is ${canon ? canon[1] : 'missing'}`);
  const ogUrl = html.match(/<meta property="og:url" content="([^"]*)">/);
  if (!ogUrl || ogUrl[1] !== url) problems.push(`og:url is ${ogUrl ? ogUrl[1] : 'missing'}`);
  if (problems.length) throw new SeoPageError(`emitted page does not name ${url}: ${problems.join('; ')}`);
  return ld;
}

// ---------------------------------------------------------------------------------------------
// sitemap.xml and seo/index.html
// ---------------------------------------------------------------------------------------------

export function addToSitemap(raw, slug) {
  const eol = detectEol(raw);
  const t = normalizeEol(raw);
  const url = pageUrl(slug);
  if (t.includes(`<loc>${url}</loc>`)) throw new SeoPageError(`sitemap.xml already lists ${url}`);
  const lines = t.split('\n');
  const seoLine = /^ {2}<url><loc>https:\/\/built-to-hoop\.com\/seo\/[^<]*<\/loc><\/url>$/;
  let last = -1;
  lines.forEach((l, i) => { if (seoLine.test(l)) last = i; });
  if (last < 0) throw new SeoPageError('sitemap.xml: anchor "  <url><loc>.../seo/...</loc></url>" found 0 times');
  lines.splice(last + 1, 0, `  <url><loc>${url}</loc></url>`);
  const out = lines.join('\n');
  const n = countMatches(out, new RegExp(`<loc>${escRe(url)}</loc>`));
  if (n !== 1) throw new SeoPageError(`sitemap.xml: new URL appears ${n} times after insert, expected 1`);
  return applyEol(out, eol);
}

function findItemList(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node.itemListElement)) return node;
  for (const v of Object.values(node)) {
    const hit = findItemList(v);
    if (hit) return hit;
  }
  return null;
}

export function addToIndex(raw, { slug, title, summary, section }) {
  if (typeof section !== 'string' || !section.trim()) throw new SeoPageError('spec.index.section is required while seo/index.html exists');
  const eol = detectEol(raw);
  let t = normalizeEol(raw);
  const url = pageUrl(slug);
  const log = [];
  if (t.includes(url) || t.includes(`href="${slug}.html"`)) throw new SeoPageError(`seo/index.html already lists ${slug}`);

  // 1. the ItemList in the index's JSON-LD. Rewritten from the parsed object, so the block must
  //    round-trip byte-for-byte first; otherwise rewriting it would reformat what we did not touch.
  const { match, json } = readLd(t, 'seo/index.html');
  if (JSON.stringify(json, null, 2) !== match[1]) {
    throw new SeoPageError('seo/index.html JSON-LD is not in 2-space JSON.stringify form; refusing to rewrite it');
  }
  const list = findItemList(json);
  if (!list) throw new SeoPageError('seo/index.html JSON-LD has no itemListElement');
  if (list.numberOfItems !== undefined && list.numberOfItems !== list.itemListElement.length) {
    throw new SeoPageError(`seo/index.html numberOfItems is ${list.numberOfItems} but the list holds ${list.itemListElement.length}`);
  }
  list.itemListElement.push({ '@type': 'ListItem', position: list.itemListElement.length + 1, url, name: title });
  if (list.numberOfItems !== undefined) list.numberOfItems = list.itemListElement.length;
  const ldBlock = `<script type="application/ld+json">\n${JSON.stringify(json, null, 2)}\n</script>`;
  t = replaceExact(t, LD_RE, ldBlock, 1, 'index JSON-LD block', log);

  // 2. the visible link list, at the end of the named section.
  const head = `<h2 class="guide-section-title">${escapeText(section)}</h2>\n    <ul class="guide-list">\n`;
  const sectionRe = new RegExp(`(${escRe(head)}[\\s\\S]*?)(\\n    </ul>)`);
  if (countMatches(t, sectionRe) !== 1) {
    const known = [...t.matchAll(/<h2 class="guide-section-title">([^<]*)<\/h2>/g)].map((m) => m[1]);
    throw new SeoPageError(`seo/index.html: section "${section}" found ${countMatches(t, sectionRe)} times (sections: ${known.join(' | ')})`);
  }
  const li = `\n      <li>\n        <a href="${slug}.html">${escapeText(title)}</a>\n        <p>${escapeText(summary)}</p>\n      </li>`;
  t = replaceExact(t, sectionRe, (_, body, close) => `${body}${li}${close}`, 1, `index section "${section}"`, log);

  const check = readLd(t, 'seo/index.html (after)').json;
  const after = findItemList(check);
  if (!after || after.itemListElement.filter((i) => i.url === url).length !== 1) {
    throw new SeoPageError('seo/index.html: new ListItem missing after rewrite');
  }
  if (countMatches(t, new RegExp(`href="${escRe(slug)}\\.html"`)) !== 1) throw new SeoPageError('seo/index.html: new link missing after rewrite');
  return { text: applyEol(t, eol), log };
}

// ---------------------------------------------------------------------------------------------
// Plan + diff (for --dry and the run log)
// ---------------------------------------------------------------------------------------------

/** Minimal LCS line diff: prints only changed lines with their new/old line numbers. */
export function lineDiff(beforeRaw, afterRaw) {
  const a = normalizeEol(beforeRaw).split('\n');
  const b = normalizeEol(afterRaw).split('\n');
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const A = a.slice(s, ea), B = b.slice(s, eb);
  const dp = Array.from({ length: A.length + 1 }, () => new Uint32Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) {
    dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const out = [];
  let i = 0, j = 0;
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { i++; j++; }
    else if (j < B.length && (i >= A.length || dp[i][j + 1] >= dp[i + 1][j])) { out.push(`  +${String(s + j + 1).padStart(4)} ${B[j]}`); j++; }
    else { out.push(`  -${String(s + i + 1).padStart(4)} ${A[i]}`); i++; }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function plan(root, specInput, { template = DEFAULT_TEMPLATE } = {}) {
  const spec = validateSpec(specInput);
  const pagePath = join(root, 'seo', `${spec.slug}.html`);
  if (existsSync(pagePath)) throw new SeoPageError(`seo/${spec.slug}.html already exists`);
  const templatePath = join(root, template);
  if (!existsSync(templatePath)) throw new SeoPageError(`template ${template} not found`);
  const page = buildPage(readFileSync(templatePath, 'utf8'), spec);
  const writes = [{ path: pagePath, before: null, after: page.html }];
  const log = page.log.map((l) => ({ ...l, file: `seo/${spec.slug}.html` }));

  const sitemapPath = join(root, 'sitemap.xml');
  if (!existsSync(sitemapPath)) throw new SeoPageError('sitemap.xml not found');
  const sitemapBefore = readFileSync(sitemapPath, 'utf8');
  writes.push({ path: sitemapPath, before: sitemapBefore, after: addToSitemap(sitemapBefore, spec.slug) });

  const indexPath = join(root, 'seo', 'index.html');
  if (existsSync(indexPath)) {
    const idx = spec.index || {};
    const indexBefore = readFileSync(indexPath, 'utf8');
    const r = addToIndex(indexBefore, {
      slug: spec.slug,
      title: idx.title || spec.title,
      summary: idx.summary || spec.description,
      section: idx.section,
    });
    writes.push({ path: indexPath, before: indexBefore, after: r.text });
    log.push(...r.log.map((l) => ({ ...l, file: 'seo/index.html' })));
  }
  return { spec, page, writes, log, template };
}

export function renderPlan(root, p, dry) {
  const out = [];
  out.push(`new-seo-page: ${dry ? 'DRY RUN, nothing written' : 'writing'}`);
  out.push(`  template ${p.template} (${p.page.eol === '\r\n' ? 'CRLF' : 'LF'}), new URL ${p.page.url}`);
  out.push('  replacements (every one must hit exactly its expected count):');
  for (const l of p.log) out.push(`    ok ${l.hits}/${l.expected}  ${l.file}  ${l.label}`);
  for (const w of p.writes) {
    const rel = relative(root, w.path).replace(/\\/g, '/');
    if (w.before === null) {
      out.push(`  create ${rel} (${Buffer.byteLength(w.after)} bytes, ${normalizeEol(w.after).split('\n').length} lines)`);
    } else {
      out.push(`  modify ${rel}`);
      out.push(...lineDiff(w.before, w.after));
    }
  }
  return out.join('\n');
}

function main(argv) {
  const args = argv.slice(2);
  const opts = { dry: false, template: DEFAULT_TEMPLATE, root: ROOT };
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--dry') opts.dry = true;
    else if (a === '--template') opts.template = args[++i];
    else if (a === '--root') opts.root = resolve(args[++i] || '');
    else if (a === '--help' || a === '-h') { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 44).join('\n')); return 0; }
    else if (a.startsWith('--')) { console.error(`unknown flag ${a}`); return 3; }
    else pos.push(a);
  }
  if (pos.length !== 1 || !opts.template) { console.error('usage: node scripts/new-seo-page.mjs <spec.json> [--dry] [--template seo/<page>.html] [--root <dir>]'); return 3; }

  try {
    const specPath = resolve(pos[0]);
    let spec;
    try { spec = JSON.parse(readFileSync(specPath, 'utf8')); } catch (e) { throw new SeoPageError(`cannot read spec ${pos[0]}: ${e.message}`); }
    if (spec && typeof spec.bodyFile === 'string' && spec.body === undefined) {
      spec.body = readFileSync(resolve(dirname(specPath), spec.bodyFile), 'utf8');
    }
    const p = plan(opts.root, spec, { template: opts.template });
    console.log(renderPlan(opts.root, p, opts.dry));
    if (opts.dry) return 0;
    for (const w of p.writes) writeFileSync(w.path, w.after, 'utf8');
    // Re-read from disk: validate what was written, never the in-memory copy or the template.
    validateEmitted(readFileSync(p.writes[0].path, 'utf8'), p.spec.slug, p.spec.author);
    const sm = readFileSync(join(opts.root, 'sitemap.xml'), 'utf8');
    if (countMatches(sm, new RegExp(`<loc>${escRe(p.page.url)}</loc>`)) !== 1) throw new SeoPageError('sitemap.xml on disk does not list the new URL once');
    console.log(`  validated on disk: JSON-LD names ${p.page.url}; sitemap lists it once`);
    return 0;
  } catch (e) {
    if (e instanceof SeoPageError) { console.error(`FAIL: ${e.message}`); return 1; }
    throw e;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv);
}
