// Guards the routing inside .github/workflows/meta-publish.yml. The repo ships no YAML parser, so
// these read the file as text: the mode menu, the job gate, and which script each branch can reach.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const text = fs.readFileSync(path.join(ROOT, '.github/workflows/meta-publish.yml'), 'utf8').replace(/\r\n/g, '\n');
const lines = text.split('\n');

// The shell lines of the single `run: |` block, trimmed.
function runBlock() {
  const start = lines.findIndex(line => line.trim() === 'run: |');
  assert.notEqual(start, -1, 'run block not found');
  return lines.slice(start + 1).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
}

// Split the if / elif / else chain into its branches: [{ test, body: [...] }].
function branches() {
  const out = [];
  for (const line of runBlock()) {
    if (/^(if|elif) .*; then$/.test(line)) out.push({ test: line, body: [] });
    else if (line === 'else') out.push({ test: 'else', body: [] });
    else if (line === 'fi') break;
    else out.at(-1).body.push(line);
  }
  return out;
}

test('the manual mode menu offers check, plan, publish and insights, defaulting to plan', () => {
  assert.match(text, /\n {8}options: \[check, plan, publish, insights\]\n {8}default: plan\n/);
});

test('the schedule and the META_AUTOPOST gate are unchanged', () => {
  assert.match(text, /\n {4}- cron: '0 0 \* \* \*'\n/);
  assert.match(text, /\n {4}if: github\.event_name == 'workflow_dispatch' \|\| vars\.META_AUTOPOST == 'on'\n/);
  assert.equal(text.match(/META_AUTOPOST/g).length, 1);
  assert.match(text, /\npermissions:\n {2}contents: read\n/);
});

test('the scheduled run is checked first and only ever publishes', () => {
  const [first] = branches();
  assert.equal(first.test, 'if [ "$EVENT_NAME" = "schedule" ]; then');
  assert.deepEqual(first.body, ['node social/meta-publish.mjs --mode publish']);
});

test('the insights branch runs the read-only reader and cannot reach the publisher', () => {
  const chain = branches();
  assert.equal(chain.length, 3);
  const insights = chain[1];
  assert.equal(insights.test, 'elif [ "$INPUT_MODE" = "insights" ]; then');
  assert.deepEqual(insights.body, ['node social/meta-insights.mjs --format md --limit 30 --platform "$INPUT_PLATFORM"']);
  assert.ok(insights.body.every(line => !line.includes('meta-publish')));
});

test('check, plan and publish still go to the publisher with the same arguments', () => {
  const rest = branches()[2];
  assert.equal(rest.test, 'else');
  assert.deepEqual(rest.body, [
    'args=(--mode "$INPUT_MODE" --platform "$INPUT_PLATFORM")',
    'if [ -n "$INPUT_POST" ]; then args+=(--post "$INPUT_POST"); fi',
    'node social/meta-publish.mjs "${args[@]}"',
  ]);
});

test('the token comes from the existing secret and is never echoed', () => {
  assert.equal(text.match(/secrets\./g).length, 1);
  assert.ok(lines.includes('          META_PAGE_TOKEN: ${{ secrets.META_PAGE_TOKEN }}'));
  assert.equal(text.match(/META_PAGE_TOKEN/g).length, 2);
  assert.ok(!/\b(echo|printf|printenv|set -x)\b/.test(runBlock().join('\n')));
});
