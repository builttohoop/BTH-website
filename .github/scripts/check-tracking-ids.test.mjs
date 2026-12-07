// Tests for the checkout-link rule in check-tracking-ids.mjs.
// Run: node --test .github/scripts/check-tracking-ids.test.mjs
// Set CHECK_SCRIPT to another path to run the same fixtures against a different copy of the check.
// Every fixture is built in a temp folder, so the test never reads or depends on a real page.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = process.env.CHECK_SCRIPT
  ? resolve(process.env.CHECK_SCRIPT)
  : join(dirname(fileURLToPath(import.meta.url)), 'check-tracking-ids.mjs');

const MAPPED = 'https://buy.stripe.com/AAAA1111mapped';
const UNMAPPED = 'https://buy.stripe.com/ZZZZ9999wrong';

const TRACKING = `(function () {
  var STRIPE_LINK_MAP = {
    "${MAPPED}":
      { content_id: "stay-ready", value: 27, currency: "USD" },
  };
})();
`;

const head = `<script>gtag('config','G-TESTAAAA1');gtag('config','AW-123456');</script>
<script>/* GTM-TEST123 */ fbq('init','999888777');</script>`;
const page = (link) => `<!doctype html><html><head>${head}</head><body><a href="${link}">Join</a></body></html>`;

function run(pages) {
  const dir = mkdtempSync(join(tmpdir(), 'bth-link-check-'));
  try {
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'assets', 'bth-tracking.js'), TRACKING);
    for (const [name, body] of Object.entries(pages)) writeFileSync(join(dir, name), body);
    const r = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8' });
    return { rc: r.status, out: r.stdout, err: r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a page whose checkout link is in STRIPE_LINK_MAP passes', () => {
  const r = run({ 'index.html': page(MAPPED), 'join.html': page(`${MAPPED}?prefilled_promo=x`) });
  assert.equal(r.rc, 0, r.err);
});

test('a page whose checkout link is not in STRIPE_LINK_MAP fails and names the page and link', () => {
  const r = run({ 'index.html': page(MAPPED), 'join.html': page(UNMAPPED) });
  assert.equal(r.rc, 1);
  assert.match(r.err, /join\.html/);
  assert.ok(r.err.includes(UNMAPPED));
  assert.ok(!r.err.includes('index.html'));
});
