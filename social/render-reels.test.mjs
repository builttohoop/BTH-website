// Tests for social/render-reels.mjs. The pure checks always run; the one real render runs only
// where ffmpeg and ffprobe are on PATH (it is skipped, not failed, elsewhere).
// Run: node --test social/render-reels.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SPEC, TEMPLATE_7, durationsFor, totalSeconds, filterGraph, ffmpegArgs, checkProbe, checkKeyframes,
  edgeIsFlat, buildReelJson, selectUnposted, parseArgs, main,
} from './render-reels.mjs';
import { validateReel } from './meta-reels.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE = path.join(ROOT, 'social', 'queue');

const goodProbe = (over = {}) => ({
  streams: [
    { codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 1080, height: 1920, r_frame_rate: '30/1', ...over.v },
    { codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2, ...over.a },
  ],
  format: { duration: '28.050000', format_name: 'mov,mp4,m4a,3gp,3g2,mj2', ...over.f },
});
const OK = { bytes: 3 * 1048576, head: '....ftyp....moov........mdat', expectedSeconds: 28.05 };

test('the template: 7 slides, the text card longest, 28.05 s with the trailing fade', () => {
  assert.equal(TEMPLATE_7.length, 7);
  assert.equal(Math.max(...TEMPLATE_7), TEMPLATE_7[3]);
  assert.equal(totalSeconds(TEMPLATE_7).toFixed(2), '28.05');
  assert.deepEqual(durationsFor({}, 7), [...TEMPLATE_7]);
  assert.deepEqual(durationsFor({}, 5), [3.6, 3.6, 3.6, 3.6, 3.6]);
});

test('reel_durations override is checked slide by slide and in total', () => {
  assert.deepEqual(durationsFor({ reel_durations: [2, 2] }, 2), [2, 2]);
  assert.throws(() => durationsFor({ reel_durations: [2, 2] }, 3), /must list 3/);
  assert.throws(() => durationsFor({ reel_durations: [1, 3] }, 2), /1\.5 to 12/);
  assert.throws(() => durationsFor({ reel_durations: [13, 3] }, 2), /1\.5 to 12/);
  assert.throws(() => durationsFor({ reel_durations: ['3', 3] }, 2), /1\.5 to 12/);
  assert.throws(() => durationsFor({ reel_durations: Array(8).fill(12) }, 8), /3 to 90 seconds/);
});

test('the filter graph crossfades at the slide boundaries and ends in limited-range yuv420p', () => {
  const { graph, out } = filterGraph([3, 4, 5]);
  assert.equal(out, 'vout');
  assert.match(graph, /xfade=transition=fade:duration=0\.35:offset=3\.000\[x1\]/);
  assert.match(graph, /xfade=transition=fade:duration=0\.35:offset=7\.000\[x2\]/);
  assert.match(graph, /\[x2\]scale=out_range=tv,format=yuv420p\[vout\]$/);
  assert.match(graph, /overlay=0:170/);
});

test('ffmpeg args: closed 2 s GOP, silent stereo AAC, faststart, one input per slide', () => {
  const args = ffmpegArgs(['a.jpg', 'b.jpg'], [3, 4], 'out.mp4');
  const after = flag => args[args.indexOf(flag) + 1];
  assert.equal(args.filter(a => a === '-i').length, 3);
  assert.equal(after('-g'), '60');
  assert.equal(after('-keyint_min'), '60');
  assert.equal(after('-sc_threshold'), '0');
  assert.equal(after('-flags'), '+cgop');
  assert.equal(after('-pix_fmt'), 'yuv420p');
  assert.equal(after('-movflags'), '+faststart');
  assert.equal(after('-ar'), '48000');
  assert.equal(after('-ac'), '2');
  assert.ok(args.some(a => a.startsWith('anullsrc=r=48000:cl=stereo')));
  assert.equal(args.at(-1), 'out.mp4');
});

test('checkProbe passes a good file and names each problem in a bad one', () => {
  assert.deepEqual(checkProbe(goodProbe(), OK), []);
  const cases = [
    [goodProbe({ v: { pix_fmt: 'yuvj420p' } }), OK, /pixel format yuvj420p/],
    [goodProbe({ v: { codec_name: 'hevc' } }), OK, /video codec hevc/],
    [goodProbe({ v: { width: 720 } }), OK, /size 720x1920/],
    [goodProbe({ v: { r_frame_rate: '25/1' } }), OK, /frame rate 25\/1/],
    [goodProbe({ a: { sample_rate: '44100' } }), OK, /audio rate 44100/],
    [goodProbe({ a: { channels: 1 } }), OK, /audio channels 1/],
    [goodProbe({ f: { duration: '95' } }), OK, /duration 95/],
    [goodProbe({ f: { duration: '20' } }), OK, /expected 28\.05/],
    [goodProbe({ f: { format_name: 'matroska,webm' } }), OK, /container matroska/],
    [goodProbe(), { ...OK, bytes: 9 * 1048576 }, /limit 8 MB/],
    [goodProbe(), { ...OK, head: '....ftyp....mdat........moov' }, /faststart/],
    [{ streams: [goodProbe().streams[0]], format: goodProbe().format }, OK, /1 audio stream, found 0/],
  ];
  for (const [probe, extra, pattern] of cases) assert.match(checkProbe(probe, extra).join('; '), pattern);
});

test('checkKeyframes wants a keyframe at 0 and every 2 s', () => {
  assert.deepEqual(checkKeyframes([0, 2, 4, 6, 8], 9), []);
  assert.match(checkKeyframes([0.5, 2], 4).join(), /first frame/);
  assert.match(checkKeyframes([], 4).join(), /first frame/);
  assert.match(checkKeyframes([0, 2, 3.4], 4).join(), /off the 2-second grid at 3\.4/);
  assert.match(checkKeyframes([0, 2], 28).join(), /only 2 keyframes/);
});

test('edgeIsFlat tells a flat card edge from a photo edge', () => {
  assert.equal(edgeIsFlat(Buffer.alloc(2400, 20)), true);
  assert.equal(edgeIsFlat(Buffer.from(Array.from({ length: 2400 }, (_, i) => (i * 37) % 256))), false);
});

test('reel.json is valid for the publisher and points back at its source set', t => {
  const post = { id: '2026-11-20-set-157-x', title: 'T', publish_on: '2026-11-20', platforms: ['instagram', 'facebook'], reelDurations: [...TEMPLATE_7] };
  const json = buildReelJson(post);
  assert.equal(json.approved, true);
  assert.equal(json.source_set, 'social/queue/2026-11-20-set-157-x');
  assert.equal(json.video, 'reel.mp4');
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bth-reeljson-')), post.id);
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }));
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'reel.mp4'), Buffer.from([1]));
  fs.writeFileSync(path.join(dir, 'cover.jpg'), Buffer.from([1]));
  fs.writeFileSync(path.join(dir, 'caption.txt'), 'Hook\nlink in bio');
  const record = validateReel(json, dir);
  assert.equal(record.valid, true, record.reason);
  assert.match(record.captionFb, /utm_campaign=set-157&utm_content=reel/);
});

test('selectUnposted starts at --from in queue order and skips sets that already have a reel', () => {
  const posts = [
    { id: 'c', publish_on: '2026-11-22' }, { id: 'a', publish_on: '2026-11-20' },
    { id: 'b2', publish_on: '2026-11-21' }, { id: 'b1', publish_on: '2026-11-21' },
    { id: 'bad', publish_on: '2026-11-21', valid: false },
  ];
  assert.deepEqual(selectUnposted(posts, { from: 'b1', limit: 14, hasReel: () => false }).map(p => p.id), ['b1', 'b2', 'c']);
  assert.deepEqual(selectUnposted(posts, { from: 'a', limit: 2, hasReel: id => id === 'b1' }).map(p => p.id), ['a', 'b2']);
  assert.throws(() => selectUnposted(posts, { from: 'bad', limit: 1, hasReel: () => false }), /not a valid set/);
});

test('parseArgs: ids or --all-unposted --from, never both, never neither', () => {
  assert.deepEqual(parseArgs(['x', 'y']).ids, ['x', 'y']);
  assert.equal(parseArgs(['--all-unposted', '--from', 'x', '--limit', '3']).limit, 3);
  assert.equal(parseArgs(['x', '--force']).force, true);
  assert.throws(() => parseArgs([]), /give set ids/);
  assert.throws(() => parseArgs(['x', '--all-unposted', '--from', 'y']), /give set ids/);
  assert.throws(() => parseArgs(['--all-unposted']), /needs --from/);
  assert.throws(() => parseArgs(['--all-unposted', '--from', 'x', '--limit', '0']), /1 to 60/);
  assert.throws(() => parseArgs(['../x']), /invalid argument/);
});

const hasFfmpeg = ['ffmpeg', 'ffprobe'].every(bin => spawnSync(process.env[bin.toUpperCase()] || bin, ['-version']).status === 0);
const sampleSet = fs.existsSync(QUEUE) ? fs.readdirSync(QUEUE).sort().find(name => fs.existsSync(path.join(QUEUE, name, 'post.json'))) : undefined;

test('a real render of one queue set passes every check and keeps the caption byte for byte',
  { skip: !hasFfmpeg ? 'ffmpeg/ffprobe not on PATH' : !sampleSet ? 'no set in social/queue' : false, timeout: 180000 }, t => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bth-render-'));
    t.after(() => fs.rmSync(out, { recursive: true, force: true }));
    const lines = [];
    const code = main([sampleSet], { REELS_QUEUE_DIR: out }, line => lines.push(line));
    assert.equal(code, 0, lines.join('\n'));
    const dir = path.join(out, sampleSet);
    const post = JSON.parse(fs.readFileSync(path.join(QUEUE, sampleSet, 'post.json'), 'utf8'));
    assert.ok(fs.readFileSync(path.join(dir, 'caption.txt')).equals(fs.readFileSync(path.join(QUEUE, sampleSet, post.caption_file))));
    assert.ok(fs.statSync(path.join(dir, 'reel.mp4')).size <= SPEC.maxBytes);
    assert.equal(validateReel(JSON.parse(fs.readFileSync(path.join(dir, 'reel.json'), 'utf8')), dir).valid, true);
    assert.deepEqual(fs.readdirSync(out), [sampleSet], 'no temp folder left behind');
    // A second run skips; --force replaces.
    const again = [];
    main([sampleSet], { REELS_QUEUE_DIR: out }, line => again.push(line));
    assert.match(again.join('\n'), /skip .*reel folder exists/);
  });
