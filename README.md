# Built to Hoop — Website

Live site: **https://built-to-hoop.com**
Repo: `builttohoop/BTH-website` → GitHub Pages

Static HTML/CSS/JS. No build pipeline. Changes ship by pull request into `main` (never a direct push); the site updates about 60 seconds after the PR lands.

> ⚠️ **Business facts below (tier prices, the Gumroad products table) may be stale.**
> Pricing/offer changes and the **GUMROAD-OFF cutover** (owned Mail OS licensing + Stripe replacing
> Gumroad) are in flight. **Source of truth for the offer = Motherboard `data/command-center/products.json`
> (membership = BTH Stay Ready $27/mo).** Treat the tables here as a rough map, not the live truth.
> (Price columns reconciled to `products.json` on 2026-07-25; the Gumroad slugs are the OLD keys still
> used by `assets/bth-tracking.js` PRODUCT_MAP, not the current clean Gumroad slugs.)
>
> **Business/strategy/ads docs that used to sit in this repo root were relocated to the BTH tree on
> 2026-07-05** — `03-strategy/marketing-ops/`, `04-content/copy/`, `08-handoffs-and-prompts/`. See
> `BTH/MIGRATION-LOG.md`.

---

## Site structure

```
/
├── index.html          Homepage — hero, start-here, tiers, add-ons, about preview
├── tier-1.html         BTH Foundation — $31.99 one-time
├── tier-2.html         BTH Rise — $97 launch price
├── tier-3.html         BTH Stay Ready — $27/mo membership
├── addons.html         5 targeted add-on tracks
├── about.html          Founder story + methodology
├── reset.html          Free 5-Day Reset opt-in (owned Mail OS signup form)
├── bounce.html         Lost Your Bounce landing page
├── knee.html           Knee pain landing page
├── mobility.html       Hip mobility landing page
│
├── assets/
│   ├── bth-tracking.js     Unified conversion tracking (GA4 + Meta + TikTok)
│   ├── favicon.svg / .ico / .png   Favicons
│   └── apple-touch-icon.png
│
├── seo/                10 SEO content pages targeting specific search queries
├── privacy/  updates/  Privacy page · announcements registry (updates.json)
│
├── email-sequences/    Free-reset funnel email generator + generated HTML
└── reset-pdfs/         Free 5-Day Reset PDFs + Puppeteer generator (node_modules gitignored)
```

---

## Homepage price rule (approval #81, ruled 2026-09-03)

`index.html` is a **cold-traffic surface**: doctrine §4 (`.claude/agent-system/00-project-context/TY-DOCTRINE.md`)
says cold traffic gets the **Free 5-Day Reset only — no paid pricing, no tier menu**. Ty's ruling on
approval #81 ("no price on homepage") applied that to the homepage over the sales-page grading rubric's
Category 5 ("price visible") — the four price displays PR #119 added were reverted by PR #129
(`fix/homepage-price-free-81a`, merged 2026-09-04). The grading note lives in
`BTH/00-operator/reports/page-grading-2026-08-30/CORE-PAGES-SCORECARD.md` (Category 5 = N/A for `index.html`).

**Regression check before any homepage merge:** `grep -cE '\$[0-9]' index.html` must print **0**.
Tier pages (`tier-1/2/3.html`) and `join.html` are warm-traffic surfaces and keep their prices
(source of truth: Motherboard `products.json`).

---

## Tracking

Every page loads:
- **GTM** `GTM-T9SFFTB7` — container for future tags
- **GA4** `G-YBE7PRPCLK` — PageView automatic
- **Meta Pixel** `1320146003572375` — PageView automatic
- **TikTok Pixel** `D7RNU1RC77U2TFGF3SO0` — PageView automatic

`assets/bth-tracking.js` fires `ViewContent` and `InitiateCheckout` to all three platforms. The opt-in `Lead` is fired by `assets/bth-form.js` (`fireLead()`) on the submitting page, only after `/api/subscribe` confirms a real contact write. The matching GTM dataLayer `event` names must stay exactly `bth_view_content`, `bth_initiate_checkout` and `bth_lead` (the container's custom-event triggers); `bth_purchase` is pushed by `welcome.html` and has no trigger yet.

---

## Gumroad products

| Slug | Product | Price |
|------|---------|-------|
| `ecyzaa` | BTH Foundation — Tier 1 | $31.99 |
| `groedz` | BTH Rise — Tier 2 | $97 |
| `thxqs` | BTH Stay Ready — Tier 3 | $27/mo |
| `dwcyc` | BTH Hip Reset | $41.99 |
| `novpg` | BTH Knee Protection | $41.99 |
| `mtqyvi` | BTH Ankle Strength Track | $41.99 |
| `axona` | BTH Skill Builder | $41.99 |
| `xbxhqc` | BTH Recovery System | $41.99 |
| `esgvfq` | The Lower-Body Bundle | $79.99 |

---

## Email — owned Mail OS

All email runs on the owned Mail OS (Cloudflare Worker + D1 + Resend) at
`BTH/00-operator/automations/bth-mail-os/` — live at `bth-mail-os.tyrell-38b.workers.dev`.
Site forms POST to its `/api/subscribe` (see `assets/bth-form.js`); the free-reset funnel
and the full contact list are delivered from there. MailerLite was retired in
BTH-GOAL-0032 (list exported + imported to D1 2026-07-08).

---

## Domain

`built-to-hoop.com` → CNAME → GitHub Pages. Do not delete the `CNAME` file or the custom domain breaks.

---

## To deploy changes

`main` is protected: nothing is pushed to it directly. A change ships by pull request, and the merge is the deploy.

```bash
git switch -c my-change origin/main
git add <files>
git commit -m "your message"
git push -u origin my-change
gh pr create --repo builttohoop/BTH-website --base main
# Landing the PR is the owner's step. Agents follow the bth-brain judge (scripts/bth-pr-ready.sh) and never land a customer page themselves.
```

Green-only (Ty's ruling, 2026-10-04): a PR merges once its required checks, `validate` and `leak-scan`, pass.
Never merge a red or pending PR, and never with `--admin`. Every agent merge is recorded with its revert
command in the operator's merge ledger, and carries the `merged-by:agent` label.

Site goes live in ~60 seconds. No build step.




