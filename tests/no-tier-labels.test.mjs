// Customers see program names, never "Tier 1/2/3". Links to tier-1.html and friends are fine: those are addresses.
// Added 2026-12-31 after five live pages kept the old labels while the fix sat in a draft PR.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'tests', 'social', 'scripts']);
const SKIP_FILES = /^bth-operator/i; // Ty's own tool, not a customer page

function pages(dir = ROOT) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : pages(path.join(dir, e.name));
    return e.name.endsWith('.html') && !SKIP_FILES.test(e.name) ? [path.join(dir, e.name)] : [];
  });
}
export function tierLabels(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '))
    .replace(/<style[\s\S]*?<\/style>/gi, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .flatMap((line, i) => (/\btier(?:\s|&nbsp;)+(?:[123]|one|two|three)\b/i.test(line) ? [`${i + 1}: ${line.trim().slice(0, 120)}`] : []));
}

test('the check sees a label and ignores addresses, comments and styles', () => {
  assert.equal(tierLabels('<a href="tier-1.html">Tier 1 — Foundation</a>').length, 1);
  assert.equal(tierLabels('<meta name="description" content="Tier 3 gets it all">').length, 1);
  assert.equal(tierLabels('<a href="tier-1.html">Foundation</a>\n<!-- Tier 2 note -->\n<style>/* Tier 3 band */</style>').length, 0);
});

test('no customer page shows a Tier 1/2/3 label', () => {
  const found = pages().flatMap(f => tierLabels(fs.readFileSync(f, 'utf8')).map(l => `${path.relative(ROOT, f)}:${l}`));
  assert.deepEqual(found, []);
});
