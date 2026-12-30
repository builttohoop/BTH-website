# Meta Reels lane (built, not yet on the schedule)

Two scripts turn the approved photo-carousel sets into Reels and post them:

- `social/render-reels.mjs` makes a vertical video from a set in `social/queue/<id>/`: the same photos
  and the same caption, nothing new written. Output goes to `social/reels/<id>/`.
- `social/meta-reels.mjs` publishes one reel a day as an Instagram Reel and a Facebook Page Reel. It
  sits beside the carousel lane (`social/meta-publish.mjs`), uses the same Page, credential and on/off
  variable, and does not change it.

**The nightly workflow still runs the carousel lane.** Switching it to Reels is a separate pull request
that touches `.github/workflows/meta-publish.yml`, so the owner merges it. Until then this lane runs
only by hand.

## Render

```sh
node social/render-reels.mjs <set-id> [<set-id> ...] [--force]
node social/render-reels.mjs --all-unposted --from <set-id> [--limit 14] [--force]
node --test social/render-reels.test.mjs
```

Needs `ffmpeg` and `ffprobe` on PATH (or the `FFMPEG` / `FFPROBE` variables).

`--from` is the set the carousel job will post next. The queue dates do not say what is already live
(the job posts the oldest due, unposted set, one a day), so the renderer does not guess. Read the next
set from a `plan` run of the carousel lane. Every set before it in queue order (`publish_on`, then id)
is skipped, and so is a set that already has a reel folder. The publisher's live duplicate check is the
final guard either way.

What it makes, per set:

| File | What it is |
|---|---|
| `reel.mp4` | 1080x1920, 30 fps, H.264 yuv420p (limited range), closed 2 s GOP, silent stereo AAC at 48 kHz, moov at the front |
| `cover.jpg` | Slide 1 in the same frame as the video |
| `caption.txt` | A byte-for-byte copy of the set's caption |
| `reel.json` | Approved, same `publish_on` and platforms as the set, `source_set: social/queue/<id>`, the slide times |

The frame: a blurred, darkened fill of the slide behind it, the 1080x1350 slide 170 px from the top, a
slow push-in on each slide and a 0.35 s crossfade between them. Slide times follow the 7-slide
template, 3.2 / 3.4 / 3.6 / **6.5** / 3.4 / 3.6 / 4.0 seconds (28.05 s with the last fade). Slide 4 is the
text-only rule card and needs the longest read. The renderer refuses a 7-slide set whose slide 4 is not
a flat-edged card, unless `post.json` sets `reel_durations` (one number per slide, 1.5 to 12 s each,
3 to 90 s in total).

After each render it checks the file with ffprobe: codec, pixel format, size, frame rate, audio, length,
container, keyframes on the 2 s grid, moov before mdat, and 8 MB at most (4 MB is the target). A file that
fails is deleted, never kept. Exit 1 if any set failed, 3 on a usage error.

## Publish

```sh
node social/meta-reels.mjs                       # plan (default)
node social/meta-reels.mjs --mode check
node social/meta-reels.mjs --mode verify
node social/meta-reels.mjs --mode plan --post <id> --platform instagram
node social/meta-reels.mjs --mode publish        # needs META_AUTOPOST=on
node --test social/meta-reels.test.mjs
```

| Mode | Graph reads | Graph writes | Needs the credential |
|---|---|---|---|
| `plan` (default) | Page, full post and reel history (skipped without a credential) | none | no |
| `check` | Page, Instagram publishing limit | none | yes |
| `verify` | token scopes, Page, upload status | opens an Instagram container and a Facebook upload; **never publishes** | yes |
| `publish` + `META_AUTOPOST=on` | as plan, plus status polls | yes | yes |

Two locks on a real post: `--mode publish` on the command line **and** `META_AUTOPOST=on` in the
environment. The flag without the variable prints `REFUSED`, shows the plan and exits 4. The variable
without the flag only plans. Every Graph write goes through one guard (`assertWriteAllowed`) that refuses
anything the mode does not allow.

Exit codes:

| Code | Meaning |
|---|---|
| 0 | posted, or nothing due today (next reel is future-dated, or today's reel slot is used) |
| 1 | a platform failed, **or no unposted reel is left** (the queue ran dry, so render the next batch) |
| 4 | publish refused (no `META_AUTOPOST=on`) |
| 5 | no credential |
| 6 | check passed but the token expires within the warning window |

When fewer than 5 unposted reels are left after a post, the run prints a warning (a GitHub annotation in
Actions). An empty queue is an error annotation and exit 1. Silence is how posting stops unnoticed.

### `--mode verify`

The proof to run before the schedule switch. It publishes nothing and does not need `META_AUTOPOST`.

1. Reads the token with `debug_token` (sent as a POST so the token stays out of the URL) and lists its
   scopes. A platform missing a permission below fails before any write.
2. Checks that the site serves the first queued reel's video as `video/mp4`.
3. Instagram: creates one REELS container from that video and polls it to `FINISHED`. It never calls
   `media_publish`. Meta drops an unpublished container after 24 hours.
4. Facebook: `upload_phase=start`, the `file_url` upload and the status polls. It never calls
   `upload_phase=finish`, so nothing reaches the Page.
5. Prints `verify instagram: PASS` or `FAIL - <Meta's text>`, the same for Facebook, and exits 0 only if
   every platform asked for passed.

## The reel folder

`social/reels/<id>/` holds `reel.mp4` (or a `video_url`), `caption.txt` and `reel.json`:

```json
{
  "id": "2026-12-01-set-180-example",
  "title": "Working title",
  "publish_on": "2026-12-01",
  "approved": true,
  "platforms": ["instagram", "facebook"],
  "video": "reel.mp4",
  "cover": "cover.jpg",
  "caption_file": "caption.txt",
  "share_to_feed": true,
  "source_set": "social/queue/2026-12-01-set-180-example"
}
```

Optional fields:

| Field | Meaning |
|---|---|
| `video_url` | Use instead of `video`. A plain public `https://` URL ending in `.mp4` or `.mov`, no query string. |
| `cover` | A `.jpg` in the folder, sent as `cover_url`. Without it Instagram uses the first frame. |
| `caption_fb_file` | A separate Facebook caption. Without it, "link in bio" becomes the Reset URL, or the URL is appended. |
| `share_to_feed` | `true` (default) or `false` (Reels tab only). |
| `trial` | `MANUAL` or `SS_PERFORMANCE`: publishes an Instagram trial reel, shown to non-followers only. |

The Facebook link is
`https://built-to-hoop.com/reset.html?utm_source=facebook&utm_medium=social&utm_campaign=<set id>&utm_content=reel`,
so a lead traces back to the set (`set-157`) and the format. An id with no set number uses
`utm_campaign=autopost_reel`.

The folder must be on `main` so GitHub Pages serves `https://built-to-hoop.com/social/reels/<id>/reel.mp4`.
The plan's `video_check` shows whether that URL answers 200.

The oldest approved reel whose `publish_on` is today or earlier (New York date) goes first. `--post <id>`
picks one reel and ignores its date. It does not ignore the daily cap or the duplicate check.

## Guards

- **One reel per platform per New York day.** Read from the live accounts, not a local record. A
  carousel does not use up the reel slot.
- **No duplicates, across formats.** The run reads the full history (every page, up to 40 pages of 50):
  all Instagram media, Facebook Page posts and Facebook Page reels. A reel whose first caption line
  already heads any of them on that platform is skipped, so a set that went out as a carousel is never
  posted again as a Reel. Captions from before the per-set link still match.
- **Token health.** From the command line, the run checks the token first (as the carousel lane does).
  An expired token stops the run before any write.
- **The video must answer HTTP 200** with a `video/mp4` or `video/quicktime` content type before any
  write (10 retries, 30 seconds apart, to cover a Pages deploy). Same for a cover.
- **Platforms are independent.** Instagram failing does not stop Facebook, and the reverse.
- **Bounded polling.** Instagram: 5 status checks, 60 seconds apart (Meta's stated ceiling). Facebook:
  up to 20 checks, 15 seconds apart, before and after the publish call. A timeout before the publish
  call posts nothing on that platform.
- **Fail closed.** If a live list cannot be read, that platform is skipped. The two publish calls
  (`media_publish`, `upload_phase=finish`) are never replayed after an error.
- **Credential handling.** Read from `META_PAGE_TOKEN`, sent only to `graph.facebook.com` and
  `rupload.facebook.com`, never placed in a URL, removed from every printed line.

## Permissions the Page credential needs

`--mode verify` checks these.

| Platform | Permissions |
|---|---|
| Instagram Reel | `instagram_basic`, `instagram_content_publish`, `pages_read_engagement`, `pages_show_list` (plus `ads_management` and `ads_read` if the Page role comes through Business Manager) |
| Facebook Page Reel | `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, from a person who can do the `CREATE_CONTENT` task on the Page |

## Limits

| Limit | Instagram Reel | Facebook Page Reel |
|---|---|---|
| API posts per rolling 24 hours | 100 (the same page says 50 in its carousel section) | 30 |
| Duration | 3 seconds to 15 minutes | 3 to 90 seconds |
| Aspect ratio | 9:16 recommended | 9:16 |
| Resolution | 1920 pixels wide at most | 1080x1920 recommended, 540x960 minimum |
| Frame rate | 23 to 60 fps | 24 to 60 fps |
| Format | MP4 or MOV, H.264 or HEVC, AAC audio up to 48 kHz, moov atom at the front | MP4 recommended, H.264 or H.265, AAC |
| File size | 300 MB | not stated |
| Caption | 2,200 characters, 30 hashtags, 20 mentions | not stated |

The renderer's output sits inside both columns. The publisher enforces 100 MB on a file kept in the repo
(GitHub's per-file limit) and the caption limits.

Facebook fetches a hosted video with its own crawler (`facebookexternalhit/1.1`), so the host's
`robots.txt` must allow it. This site's `robots.txt` allows every agent.

## Endpoints (Meta docs fetched 2026-11-21)

Sources:

- https://developers.facebook.com/docs/instagram-platform/content-publishing
- https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
- https://developers.facebook.com/docs/video-api/guides/reels-publishing

`{version}` is `META_GRAPH_VERSION`, default `v23.0` to match the carousel lane.

Instagram Reel:

1. `GET https://graph.facebook.com/{version}/{ig-id}/content_publishing_limit`
2. `POST https://graph.facebook.com/{version}/{ig-id}/media` with `media_type=REELS`, `video_url`,
   `caption`, `share_to_feed`, optional `cover_url`, optional `trial_params={"graduation_strategy":"..."}`
3. `GET https://graph.facebook.com/{version}/{container-id}?fields=status_code` until `FINISHED`
   (other values: `IN_PROGRESS`, `PUBLISHED`, `ERROR`, `EXPIRED`)
4. `POST https://graph.facebook.com/{version}/{ig-id}/media_publish` with `creation_id`

Facebook Page Reel:

1. `POST https://graph.facebook.com/{version}/{page-id}/video_reels` with `upload_phase=start`,
   returns `video_id`
2. `POST https://rupload.facebook.com/video-upload/{version}/{video-id}` with headers
   `Authorization: OAuth {page credential}` and `file_url: {public video URL}`, returns `{"success": true}`
3. `GET https://graph.facebook.com/{version}/{video-id}?fields=status` until the upload phase is complete
4. `POST https://graph.facebook.com/{version}/{page-id}/video_reels` with `upload_phase=finish`,
   `video_id`, `video_state=PUBLISHED`, `description`
5. `GET https://graph.facebook.com/{version}/{video-id}?fields=status` until the publishing phase is complete

Read-only calls used for the guards: `POST /debug_token` (`method=GET`),
`GET /me?fields=id,name,instagram_business_account{id,username}`,
`GET /{ig-id}/media?fields=caption,timestamp,permalink,media_product_type`,
`GET /{page-id}/posts?fields=message,created_time,permalink_url`,
`GET /{page-id}/video_reels?fields=id,description,created_time`.

## Unverified

- **No live call has ever been made.** Every test uses a mocked `fetch`. `--mode verify` is the first
  real proof, and it publishes nothing.
- **`GET /{page-id}/video_reels` and its fields** (`description`, `created_time`) are not spelled out on
  the pages fetched. If Graph refuses the read, the Facebook side is skipped and nothing posts there.
- **Whether `GET /{page-id}/posts` lists Page reels too.** Both lists are read, so a reel is caught either way.
- **Form-encoded bodies.** Meta's Facebook Reels examples send JSON. This script sends form fields with
  the credential in the body, as the carousel lane does. Not proven for `video_reels`.
- **Status wording.** Meta's page shows both `complete` and `completed` for a phase. Both are accepted.
- **Facebook confirmation.** If the publishing phase has not completed within 5 minutes of the publish
  call, the run prints `still processing (UNVERIFIED - check the Page)` and does not claim it published.
- **GitHub Pages as a video host.** That Pages serves `.mp4` as `video/mp4` to Meta's fetchers is not
  tested live. `--mode verify` checks it.
- **An abandoned Facebook upload from `verify`** (started, never finished) is expected to expire on
  Meta's side. Not seen live.
- **Trial reels and `cover_url`** are passed as documented and have not been tried on this account.
- **Licensed music** cannot be added through the API. The reels are silent.
- **These tests are not in CI yet.** `ci.yml` is a locked path. The step to add is in the switch pull request.
