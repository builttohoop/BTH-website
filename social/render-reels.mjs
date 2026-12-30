// Turns an approved photo-carousel set (social/queue/<id>/) into a vertical Reel (social/reels/<id>/)
// that social/meta-reels.mjs can publish. Same photos, same caption: no new content.
//
//   node social/render-reels.mjs <set-id> [<set-id> ...] [--force]
//   node social/render-reels.mjs --all-unposted --from <set-id> [--limit 14] [--force]
//
// Output per set: reel.mp4, cover.jpg, caption.txt (byte-for-byte copy), reel.json.
//
// --all-unposted needs --from: the set the nightly carousel job will post next (see the `plan` run in
// social/REELS.md). Everything earlier in queue order is treated as already live and skipped, and a
// set that already has a reel folder is skipped too. The publisher's own duplicate check against the
// live accounts is the final guard: a set that went out as a carousel is never posted again as a Reel.
//
// Needs ffmpeg and ffprobe on PATH (or FFMPEG / FFPROBE). Every file is checked with ffprobe after the
// render and a bad one is deleted, never kept.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validatePost } from './meta-publish.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const SPEC = Object.freeze({
  width: 1080, height: 1920, fps: 30, gopSeconds: 2,
  slideTop: 170, slideWidth: 1080, slideHeight: 1350,
  fade: 0.35, zoom: 0.035,
  minSeconds: 3, maxSeconds: 90, minSlideSeconds: 1.5, maxSlideSeconds: 12,
  targetBytes: 4 * 1024 * 1024, maxBytes: 8 * 1024 * 1024,
  crf: 24, maxrate: '1500k', bufsize: '3000k', audioRate: 48000, audioBitrate: '64k',
});

// The BTH 7-slide template: hook, story, what's really happening, the text-only rule card (slide 4,
// three numbered steps, needs the longest read), cost, other side, CTA.
export const TEMPLATE_7 = Object.freeze([3.2, 3.4, 3.6, 6.5, 3.4, 3.6, 4.0]);
export const TEXT_SLIDE_7 = 4;

export function defaultDurations(count) {
  if (count === 7) return [...TEMPLATE_7];
  return Array.from({ length: count }, () => 3.6);
}

// Durations for a set: post.json `reel_durations` wins, else the template.
export function durationsFor(post, slideCount) {
  const list = post.reel_durations ?? defaultDurations(slideCount);
  if (!Array.isArray(list) || list.length !== slideCount) throw new Error(`reel_durations must list ${slideCount} numbers, one per slide`);
  for (const d of list) {
    if (typeof d !== 'number' || !Number.isFinite(d) || d < SPEC.minSlideSeconds || d > SPEC.maxSlideSeconds) {
      throw new Error(`each slide must last ${SPEC.minSlideSeconds} to ${SPEC.maxSlideSeconds} seconds`);
    }
  }
  const total = totalSeconds(list);
  if (total < SPEC.minSeconds || total > SPEC.maxSeconds) throw new Error(`reel must last ${SPEC.minSeconds} to ${SPEC.maxSeconds} seconds (got ${total.toFixed(2)})`);
  return list;
}

// Crossfades overlap, so the reel is the slide times plus one trailing fade.
export const totalSeconds = durations => durations.reduce((a, b) => a + b, 0) + SPEC.fade;

export function filterGraph(durations) {
  const { width: W, height: H, fps: F, fade: X, zoom: Z, slideTop, slideWidth: SW, slideHeight: SH } = SPEC;
  const parts = durations.map((d, i) => {
    const frames = Math.round((d + X) * F);
    return `[${i}:v]split[a${i}][b${i}];`
      + `[a${i}]scale=${W / 4}:${H / 4}:force_original_aspect_ratio=increase,crop=${W / 4}:${H / 4},boxblur=18:3,eq=brightness=-0.12,scale=${W}:${H},setsar=1[bg${i}];`
      + `[b${i}]scale=${SW * 2}:${SH * 2},zoompan=z='1+${Z}*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${SW}x${SH}:fps=${F},setsar=1[fg${i}];`
      + `[bg${i}][fg${i}]overlay=0:${slideTop},fps=${F},format=yuv420p,settb=1/${F}[v${i}]`;
  });
  let prev = 'v0';
  let offset = 0;
  for (let i = 1; i < durations.length; i++) {
    offset += durations[i - 1];
    parts.push(`[${prev}][v${i}]xfade=transition=fade:duration=${X}:offset=${offset.toFixed(3)}[x${i}]`);
    prev = `x${i}`;
  }
  // JPEG slides are full range; Meta wants plain limited-range yuv420p.
  parts.push(`[${prev}]scale=out_range=tv,format=yuv420p[vout]`);
  return { graph: parts.join(';'), out: 'vout' };
}

export function ffmpegArgs(slidePaths, durations, outFile) {
  const { fps: F, fade: X, gopSeconds } = SPEC;
  const total = totalSeconds(durations);
  const args = ['-v', 'error', '-y'];
  slidePaths.forEach((file, i) => args.push('-loop', '1', '-framerate', String(F), '-t', String(durations[i] + X), '-i', file));
  args.push('-f', 'lavfi', '-t', String(total), '-i', `anullsrc=r=${SPEC.audioRate}:cl=stereo`);
  const { graph, out } = filterGraph(durations);
  const gop = String(F * gopSeconds);
  args.push('-filter_complex', graph, '-map', `[${out}]`, '-map', `${slidePaths.length}:a`, '-t', String(total),
    '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-crf', String(SPEC.crf),
    '-maxrate', SPEC.maxrate, '-bufsize', SPEC.bufsize,
    '-g', gop, '-keyint_min', gop, '-sc_threshold', '0', '-flags', '+cgop',
    '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-r', String(F),
    '-c:a', 'aac', '-b:a', SPEC.audioBitrate, '-ar', String(SPEC.audioRate), '-ac', '2',
    '-movflags', '+faststart', outFile);
  return args;
}

// Slide 1 in the same frame as the video (blurred fill, slide 170 px from the top), no zoom.
export function coverArgs(slidePath, outFile) {
  const { width: W, height: H, slideTop } = SPEC;
  return ['-v', 'error', '-y', '-i', slidePath, '-filter_complex',
    `[0:v]split[a][b];[a]scale=${W / 4}:${H / 4}:force_original_aspect_ratio=increase,crop=${W / 4}:${H / 4},boxblur=18:3,eq=brightness=-0.12,scale=${W}:${H},setsar=1[bg];`
    + `[b]scale=${SPEC.slideWidth}:${SPEC.slideHeight},setsar=1[fg];[bg][fg]overlay=0:${slideTop},format=yuvj420p`,
    '-frames:v', '1', '-q:v', '3', outFile];
}

// Pure check of an ffprobe -show_streams -show_format JSON report plus the file's leading bytes.
// Returns a list of problems; empty means the file is fit to post.
export function checkProbe(probe, { bytes, head, expectedSeconds }) {
  const problems = [];
  const v = probe?.streams?.filter(s => s.codec_type === 'video') ?? [];
  const a = probe?.streams?.filter(s => s.codec_type === 'audio') ?? [];
  if (v.length !== 1) problems.push(`expected 1 video stream, found ${v.length}`);
  if (a.length !== 1) problems.push(`expected 1 audio stream, found ${a.length}`);
  const vs = v[0] ?? {};
  const as = a[0] ?? {};
  if (vs.codec_name !== 'h264') problems.push(`video codec ${vs.codec_name} (needs h264)`);
  if (vs.pix_fmt !== 'yuv420p') problems.push(`pixel format ${vs.pix_fmt} (needs yuv420p)`);
  if (vs.width !== SPEC.width || vs.height !== SPEC.height) problems.push(`size ${vs.width}x${vs.height} (needs ${SPEC.width}x${SPEC.height})`);
  if (vs.r_frame_rate !== `${SPEC.fps}/1`) problems.push(`frame rate ${vs.r_frame_rate} (needs ${SPEC.fps}/1)`);
  if (as.codec_name !== 'aac') problems.push(`audio codec ${as.codec_name} (needs aac)`);
  if (Number(as.sample_rate) !== SPEC.audioRate) problems.push(`audio rate ${as.sample_rate} (needs ${SPEC.audioRate})`);
  if (Number(as.channels) !== 2) problems.push(`audio channels ${as.channels} (needs 2)`);
  const duration = Number(probe?.format?.duration);
  if (!Number.isFinite(duration) || duration < SPEC.minSeconds || duration > SPEC.maxSeconds) problems.push(`duration ${probe?.format?.duration} (needs ${SPEC.minSeconds}-${SPEC.maxSeconds} s)`);
  else if (expectedSeconds && Math.abs(duration - expectedSeconds) > 0.5) problems.push(`duration ${duration.toFixed(2)} s, expected ${expectedSeconds.toFixed(2)} s`);
  if (!/mp4/i.test(probe?.format?.format_name ?? '')) problems.push(`container ${probe?.format?.format_name} (needs mp4)`);
  if (bytes > SPEC.maxBytes) problems.push(`file is ${(bytes / 1048576).toFixed(2)} MB (limit ${SPEC.maxBytes / 1048576} MB)`);
  // faststart: the moov box must come before mdat so Meta can read it while fetching.
  const moov = head?.indexOf('moov') ?? -1;
  const mdat = head?.indexOf('mdat') ?? -1;
  if (moov < 0 || (mdat >= 0 && moov > mdat)) problems.push('moov box is not at the front (needs faststart)');
  return problems;
}

// GOP check: every keyframe sits on a 2-second boundary.
export function checkKeyframes(times, totalSecondsValue) {
  const gop = SPEC.gopSeconds;
  const off = times.filter(t => Math.abs(t / gop - Math.round(t / gop)) > 0.02);
  if (!times.length || times[0] > 0.02) return ['first frame is not a keyframe'];
  if (off.length) return [`keyframes off the ${gop}-second grid at ${off.slice(0, 3).join(', ')}`];
  if (times.length < Math.floor(totalSecondsValue / gop)) return [`only ${times.length} keyframes for ${totalSecondsValue.toFixed(1)} s`];
  return [];
}

// The text card's edge is flat dark; a photo's is not. Guards the 6.5 s slot in the template.
export function edgeIsFlat(grayBytes) {
  let s = 0; let s2 = 0;
  for (const v of grayBytes) { s += v; s2 += v * v; }
  const mean = s / grayBytes.length;
  return Math.sqrt(Math.max(0, s2 / grayBytes.length - mean * mean)) < 4;
}

export function buildReelJson(post) {
  return {
    id: post.id,
    title: post.title ?? '',
    publish_on: post.publish_on,
    approved: true,
    platforms: [...post.platforms],
    video: 'reel.mp4',
    cover: 'cover.jpg',
    caption_file: 'caption.txt',
    share_to_feed: true,
    source_set: `social/queue/${post.id}`,
    durations: post.reelDurations,
  };
}

// Queue order is the order the nightly job posts: publish_on, then id.
export function queueOrder(posts) {
  return [...posts].sort((a, b) => a.publish_on.localeCompare(b.publish_on) || a.id.localeCompare(b.id));
}

// Picks the sets to render for --all-unposted. `from` is the next set the carousel job will post.
export function selectUnposted(posts, { from, limit, hasReel }) {
  const ordered = queueOrder(posts.filter(p => p.valid !== false));
  const start = ordered.findIndex(p => p.id === from);
  if (start < 0) throw new Error(`--from ${from} is not a valid set in social/queue`);
  return ordered.slice(start).filter(p => !hasReel(p.id)).slice(0, limit);
}

export function parseArgs(argv) {
  const options = { ids: [], all: false, from: null, limit: 14, force: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--force') options.force = true;
    else if (arg === '--all-unposted') options.all = true;
    else if (arg === '--from' && argv[i + 1]) options.from = argv[++i];
    else if (arg === '--limit' && argv[i + 1]) {
      options.limit = Number(argv[++i]);
      if (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > 60) throw new Error('--limit must be 1 to 60');
    } else if (!arg.startsWith('--') && /^[a-zA-Z0-9_-]+$/.test(arg)) options.ids.push(arg);
    else throw new Error(`invalid argument: ${arg}`);
  }
  if (options.all === Boolean(options.ids.length)) throw new Error('give set ids, or --all-unposted --from <set-id>');
  if (options.all && !options.from) throw new Error('--all-unposted needs --from <the set the carousel job posts next>');
  return options;
}

const tool = name => process.env[name.toUpperCase()] || name;

function probeFile(file) {
  const out = execFileSync(tool('ffprobe'), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { maxBuffer: 1 << 24 });
  return JSON.parse(out.toString());
}

function keyframeTimes(file) {
  const out = execFileSync(tool('ffprobe'), ['-v', 'error', '-select_streams', 'v:0', '-skip_frame', 'nokey',
    '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', file], { maxBuffer: 1 << 24 }).toString();
  // ffprobe can add a trailing comma (side data) to a line, so read only the first field.
  return out.split(/\r?\n/).filter(line => line.trim()).map(line => Number(line.split(',')[0])).filter(Number.isFinite);
}

function edgeGray(file) {
  return execFileSync(tool('ffmpeg'), ['-v', 'error', '-i', file, '-vf', 'crop=24:1100:0:150,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 });
}

export function renderSet(post, outRoot, { force = false, log = console.log } = {}) {
  const outDir = path.join(outRoot, post.id);
  if (fs.existsSync(outDir) && !force) { log(`skip ${post.id}: reel folder exists (use --force to replace)`); return { skipped: true }; }
  const slides = post.slides.map(s => path.join(post.dir, s));
  const durations = durationsFor(post, slides.length);
  if (!post.reel_durations && slides.length === 7 && !edgeIsFlat(edgeGray(slides[TEXT_SLIDE_7 - 1]))) {
    throw new Error(`${post.id}: slide ${TEXT_SLIDE_7} is not the text card this template expects; set reel_durations in post.json`);
  }
  const tmp = `${outDir}.tmp-${process.pid}`;
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const video = path.join(tmp, 'reel.mp4');
    const run = spawnSync(tool('ffmpeg'), ffmpegArgs(slides, durations, video), { encoding: 'utf8', maxBuffer: 1 << 24 });
    if (run.status !== 0) throw new Error(`ffmpeg failed for ${post.id}: ${(run.stderr || run.error?.message || '').trim().slice(0, 500)}`);
    const cover = spawnSync(tool('ffmpeg'), coverArgs(slides[0], path.join(tmp, 'cover.jpg')), { encoding: 'utf8' });
    if (cover.status !== 0) throw new Error(`cover failed for ${post.id}: ${(cover.stderr || '').trim().slice(0, 300)}`);
    const bytes = fs.statSync(video).size;
    const head = fs.readFileSync(video).subarray(0, 64 * 1024).toString('latin1');
    const expected = totalSeconds(durations);
    const problems = [...checkProbe(probeFile(video), { bytes, head, expectedSeconds: expected }), ...checkKeyframes(keyframeTimes(video), expected)];
    const coverProbe = probeFile(path.join(tmp, 'cover.jpg')).streams?.[0] ?? {};
    if (coverProbe.width !== SPEC.width || coverProbe.height !== SPEC.height) problems.push(`cover is ${coverProbe.width}x${coverProbe.height}`);
    if (problems.length) throw new Error(`${post.id}: refused the render: ${problems.join('; ')}`);
    fs.copyFileSync(path.join(post.dir, post.caption_file), path.join(tmp, 'caption.txt'));
    fs.writeFileSync(path.join(tmp, 'reel.json'), `${JSON.stringify(buildReelJson({ ...post, reelDurations: durations }), null, 2)}\n`);
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.renameSync(tmp, outDir);
    const mb = (bytes / 1048576).toFixed(2);
    log(`ok ${post.id}: ${expected.toFixed(2)} s, ${mb} MB${bytes > SPEC.targetBytes ? ' (over the 4 MB target)' : ''}`);
    return { bytes, seconds: expected, overTarget: bytes > SPEC.targetBytes };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export function main(argv = process.argv.slice(2), env = process.env, log = console.log) {
  const options = parseArgs(argv);
  const queueDir = path.resolve(ROOT, env.QUEUE_DIR || 'social/queue');
  const outRoot = path.resolve(ROOT, env.REELS_QUEUE_DIR || 'social/reels');
  const posts = fs.readdirSync(queueDir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => {
    const dir = path.join(queueDir, e.name);
    try { return validatePost(JSON.parse(fs.readFileSync(path.join(dir, 'post.json'), 'utf8')), dir); }
    catch (error) { return { id: e.name, dir, valid: false, reason: error.message }; }
  });
  const byId = new Map(posts.map(p => [p.id, p]));
  let picked;
  if (options.all) {
    picked = selectUnposted(posts, { from: options.from, limit: options.limit, hasReel: id => !options.force && fs.existsSync(path.join(outRoot, id)) });
  } else {
    picked = options.ids.map(id => {
      const post = byId.get(id);
      if (!post) throw new Error(`no set ${id} in social/queue`);
      if (!post.valid) throw new Error(`${id} is not a valid approved set: ${post.reason}`);
      return post;
    });
  }
  fs.mkdirSync(outRoot, { recursive: true });
  let failed = 0;
  for (const post of picked) {
    try { renderSet(post, outRoot, { force: options.force, log }); }
    catch (error) { failed++; log(`FAILED ${error.message}`); }
  }
  log(`${picked.length - failed} of ${picked.length} rendered or skipped, ${failed} failed`);
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = main(); } catch (error) { console.error(`failed: ${error.message}`); process.exitCode = 3; }
}
