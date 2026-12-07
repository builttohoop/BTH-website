// Run: node --test tests/check-sitemap.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'check-sitemap.mjs');
const O = 'https://built-to-hoop.com';
const page = (extra = '') => `<!doctype html><html><head>${extra}<title>t</title></head><body></body></html>`;

function fixture(files, locs) {
  const dir = mkdtempSync(join(tmpdir(), 'sitemap-'));
  for (const [p, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), body);
  }
  const xml = `<?xml version="1.0"?><urlset>${locs.map((l) => `<url><loc>${O}${l}</loc></url>`).join('')}</urlset>`;
  writeFileSync(join(dir, 'sitemap.xml'), xml);
  return dir;
}
const run = (dir) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });

test('passes a complete sitemap', () => {
  const dir = fixture({ 'index.html': page(), 'seo/a.html': page(), 'thank-you.html': page('<meta name="robots" content="noindex">') }, ['/', '/seo/a.html']);
  try { const r = run(dir); assert.equal(r.status, 0, r.stdout); } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('fails and names a seo page missing from the sitemap', () => {
  const dir = fixture({ 'index.html': page(), 'seo/a.html': page(), 'seo/b.html': page() }, ['/', '/seo/a.html']);
  try {
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /missing from sitemap\.xml: seo\/b\.html/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('fails on a noindex page that is listed', () => {
  const dir = fixture({ 'index.html': page(), 'x.html': page('<meta name="robots" content="noindex,follow">') }, ['/', '/x.html']);
  try {
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /noindex page listed in sitemap\.xml: x\.html/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('fails on a listed URL with no file', () => {
  const dir = fixture({ 'index.html': page() }, ['/', '/gone.html']);
  try {
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /no file behind it: .*gone\.html/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
