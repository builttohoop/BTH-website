import puppeteer from 'puppeteer';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, 'output');
mkdirSync(OUT, { recursive: true });

// ─── BRAND TOKENS ───
// Source: BTH/design-system/bth-system.css — the single source of truth (the site ships a
// mirror at assets/bth-system.css). PDF constraints require inline CSS; this object mirrors
// bth-system.css tokens. Any palette change updates bth-system.css first, then propagates here.
// Every TEXT color below is one of these tokens, and every text pair is WCAG AA (4.5:1; 3:1
// only for large text). The two non-token values left in the CSS are not text pairs: the
// hero-band watermark (decorative) and the feel-band hairline.
//
//   bth-system.css token      → C value
//   --bth-black  #111318      → C.black  (text, headers, card borders)
//   --bth-white  #FFFFFF      → C.white  (card backgrounds, section fill)
//   --bth-cream  #F3EFE7      → C.cream  (intro block background)
//   --bth-gold   #E6A800      → C.gold   (hero band, close band, borders, gold-on-black text)
//   --bth-gold-text #7A5700   → C.goldText (gold AS TEXT on white/cream: 6.58:1 on white;
//                                           --bth-gold is only 2.11:1 there)
//   --bth-muted  rgba(17,19,24,0.62)  → C.muted  (secondary text on white: 5.20:1)
//   --bth-muted-strong rgba(17,19,24,0.72) → C.mutedStrong (body copy on white/cream)
//   --bth-on-gold-muted rgba(17,19,24,0.72) → C.onGoldMuted (secondary text ON the gold
//                                           bands: 5.03:1; --bth-muted is only 3.91:1 there)
//   --bth-on-dark-fg-strong #FFFFFF   → C.onDarkStrong (primary text on the black bands)
//   --bth-on-dark-fg rgba(255,255,255,0.65) → C.onDarkFg (body text on the black bands)
//   --bth-on-dark-muted rgba(255,255,255,0.48) → C.onDarkMuted (labels on black: 4.98:1)
//   --bth-border rgba(17,19,24,0.12)  → C.border (hairlines)
//   --r-square   2px          → border-radius:2px on all cards/blocks
//   --font-display Oswald     → 'Oswald', sans-serif (headings, labels)
//   --font-body   DM Sans     → 'DM Sans', sans-serif (body text, cues)
//   --shadow-none             → no box-shadow used; depth via borders only
const C = {
  black: '#111318',
  white: '#FFFFFF',
  cream: '#F3EFE7',
  gold:  '#E6A800',
  goldText: '#7A5700',
  muted: 'rgba(17,19,24,0.62)',
  mutedStrong: 'rgba(17,19,24,0.72)',
  onGoldMuted: 'rgba(17,19,24,0.72)',
  onDarkStrong: '#FFFFFF',
  onDarkFg: 'rgba(255,255,255,0.65)',
  onDarkMuted: 'rgba(255,255,255,0.48)',
  border:'rgba(17,19,24,0.12)',
};

// ─── DAY DATA ───
// CANONICAL SOURCE: the real "_v2" Free 5-Day Reset PDFs in Ty's Drive
// (folder 1zPk3z3erNdwCSv7qCTQkQMb3xGw4IFwV, set dated 2026-05-31).
// The earlier delivered version drifted (Days 3/4/5 had the wrong titles and
// moves). This restores the real program — titles, blocks, exercises, cues.
const days = [
  {
    num: '01',
    title: 'Hip Reset',
    goal: 'RESET',
    time: '15–20 MIN',
    tagline: 'Open what pickup locks.',
    intro: 'Open your hips, reduce stiffness, and give your body a foundation worth building on. Move slow on every rep — this is not a conditioning workout. No pain. If something pinches, back off immediately. This is about control and position, not effort.',
    blocks: [
      {
        label: 'Reset Block',
        sub: 'Breathing + hip mobility first',
        exercises: [
          { name: '90/90 Hip Lift Breathing', sets: '2–3 × 4 breaths / side', cue: 'Exhale fully at the bottom. Let the hip melt. No forcing range.' },
          { name: 'Adductor Rockbacks', sets: '2 × 6 each side', cue: 'Slow and controlled. Stop at the first sign of pinching.' },
          { name: 'Glute Bridge ISO Hold', sets: '2 × 20 sec', cue: 'Drive through both heels. Squeeze at the top. Breathe through it.' },
        ],
      },
      {
        label: 'Control Block',
        sub: 'Stability and hip loading',
        exercises: [
          { name: 'Assisted Split Squat', sets: '2 × 5 each leg', cue: 'Use a wall or rack for support. Stay tall. Front leg working, not collapsing.' },
          { name: 'Standing Hip Shift', sets: '2 × 6 each side', cue: 'Slow lateral shift. Feel the hip loading. No rushing — the glute catches the pelvis.' },
        ],
      },
    ],
    feel: ['Less stiffness in the hips', 'More control through range', 'Smoother, freer movement'],
    focus: 'Move slow — every single rep. No pain. Back off if it pinches.',
    tomorrow: 'Ankle Reset — building stability from the ground up.',
    note: 'I learned the order the hard way — you work one link and the next one starts talking. We start at the hips because that is usually where the chain gives first.',
  },
  {
    num: '02',
    title: 'Ankle Reset',
    goal: 'STABILITY',
    time: '15–20 MIN',
    tagline: 'The joint your knees are paying for.',
    intro: 'Build ankle strength, control, and stability for cutting, jumping, and landing. When ankles are stiff or unstable, the knees absorb what the ankles should handle — every landing, every cut, every push-off. That load compounds and breaks things down. Today trains the real system, not just taping over it.',
    blocks: [
      {
        label: 'Reset Block',
        sub: 'Range and sensation first',
        exercises: [
          { name: 'Ankle Rocks — Knee Over Toe', sets: '2 × 8 each side', cue: 'Slow drive forward. Knee tracks over the toe. Full range.' },
          { name: 'Tibialis Raises', sets: '3 × 15', cue: 'Stand against a wall. Pull your toes up as high as possible. Feel the shin working.' },
        ],
      },
      {
        label: 'Stability Block',
        sub: 'Single-leg control',
        exercises: [
          { name: 'Single-Leg Balance', sets: '2 × 20 sec each', cue: 'Eyes open first. Slight knee bend. Stay still. Progress to eyes closed.' },
          { name: 'Slow Calf Raises', sets: '3 × 10', cue: '3 counts up, 3 counts down. Full range. Both legs, then single-leg if ready.' },
        ],
      },
      {
        label: 'Reactivity Block',
        sub: 'Light and springy',
        exercises: [
          { name: 'Mini Pogo Hops (Light)', sets: '2 × 10', cue: 'Quick and springy. Land soft. No heavy stomping — the ankles absorb, not the floor.' },
        ],
      },
    ],
    feel: ['Ankles warming up instead of stiff', 'Better balance and control', 'Lighter, more reactive steps'],
    focus: 'Move light, stay springy. Control every rep and landing. Some wobble is normal when balance is challenged. Keep a wall or counter in reach. If it turns to pain, stop.',
    tomorrow: 'Movement Control — where Days 1 and 2 start connecting.',
    note: 'The ankle holds up everything above it. Ground first. Whatever the ankle will not do, the knee and hip end up doing for it.',
  },
  {
    num: '03',
    title: 'Movement Control',
    goal: 'CONTROL',
    time: '20–25 MIN',
    tagline: 'Where the hips and ankles start talking.',
    intro: 'Improve control, coordination, and pain-free movement so your body moves efficiently on the court. Hip and ankle work is done — now those two start talking to each other. Movement control is the part most hoopers skip; they go straight from stiff to heavy lifts and it never transfers, because they never taught the body to move with control first.',
    blocks: [
      {
        label: 'Reset Block',
        sub: 'Carry over from Days 1 + 2',
        exercises: [
          { name: '90/90 Hip Lift', sets: '4 breaths', cue: 'Exhale fully. Reset your breathing pattern.' },
          { name: 'Ankle Rocks', sets: '2 × 8 each', cue: 'Slow drive. Knee tracks over the toe.' },
          { name: 'Glute Bridge Hold', sets: '2 × 20 sec', cue: 'Squeeze at the top. Breathe through it.' },
        ],
      },
      {
        label: 'Movement Block',
        sub: 'Direction changes with control',
        exercises: [
          { name: 'Controlled Jog → Stop → Change Direction', sets: '3–5 reps', cue: 'Take your time. No rushing the change. Decelerate — don’t crash.' },
        ],
      },
      {
        label: 'Control Block',
        sub: 'Stability under load',
        exercises: [
          { name: 'Dead Bugs', sets: '3 × 8 each side', cue: 'Low back stays flat the whole time. Slow and deliberate. Breathe on the way down.' },
          { name: 'Step-Ups (Controlled)', sets: '3 × 6 each leg', cue: 'Drive through the heel. Don’t push off the back foot. 3 counts up, 3 counts down.' },
          { name: 'Split Squat Hold', sets: '3 × 20 sec each leg', cue: 'Stay tall. Front knee tracks the toe. Breathe.' },
          { name: 'Single-Leg Balance Reach', sets: '2 × 6 each side', cue: 'Slow reach in each direction. Control the return. Don’t rush.' },
        ],
      },
    ],
    feel: ['More coordination in movement', 'Better balance under control', 'Smoother direction changes'],
    focus: 'Move controlled — every rep. Stay balanced. No rushed reps, ever.',
    tomorrow: 'Strength That Moves — the kind that actually transfers.',
    note: 'Control is the part nobody trains. I got range back long before I moved like I trusted it, and that gap is the whole reason this day exists.',
  },
  {
    num: '04',
    title: 'Strength That Moves',
    goal: 'STRENGTH',
    time: '25–30 MIN',
    tagline: 'Strength that leaves the gym with you.',
    intro: 'Build strength that supports movement, not just size. Most gym programs build strength that stays in the gym. Movement-based strength trains through basketball-relevant positions — unilateral, controlled, functional. Every rep today should feel strong but smooth. No grinding through force. This is the foundation that makes Day 5 possible.',
    blocks: [
      {
        label: 'Strength Block',
        sub: 'Lower body load',
        exercises: [
          { name: 'Goblet Squats', sets: '3 × 8', cue: 'Chest up. Knees track the toes. Sit into it. Full depth with control.' },
          { name: 'DB Romanian Deadlift', sets: '3 × 8', cue: 'Hinge at the hips. Slight knee bend. Feel the hamstrings. Back stays neutral.' },
          { name: 'Split Squats', sets: '2 × 6 each leg', cue: 'Stay tall. Front heel stays down. Control the descent — 3 sec down.' },
        ],
      },
      {
        label: 'Core + Support Block',
        sub: 'Stability for movement',
        exercises: [
          { name: 'Dead Bugs', sets: '2 × 8 each side', cue: 'Low back flat the whole time. Slow and deliberate. Never rush.' },
          { name: 'Side Plank', sets: '2 × 20 sec each', cue: 'Hips stacked. Don’t let them sag. Breathe steady.' },
        ],
      },
      {
        label: 'Control Block',
        sub: 'Single-leg work to finish',
        exercises: [
          { name: 'Step-Ups (Slow)', sets: '2 × 6 each leg', cue: '3 counts up, 3 counts down. No push-off from the back leg. The heel drives.' },
          { name: 'Single-Leg Balance', sets: '2 × 20 sec each', cue: 'Slight knee bend. Hold perfectly still. Breathe.' },
        ],
      },
    ],
    feel: ['Strong but not stiff', 'More stable on one leg', 'Movements feel controlled'],
    focus: 'Move strong, stay smooth. No forced or grinding reps. Control over load, always. Pick a weight that leaves 2–3 reps in the tank on every set.',
    tomorrow: 'Power Reset — everything converts to game-ready movement. Last one.',
    note: 'Nobody trained me back, so I had to work out what strong enough to play actually meant. It was not what the gym told me. This is the version that held up.',
  },
  {
    num: '05',
    title: 'Power Reset',
    goal: 'POWER',
    time: '20–25 MIN',
    tagline: 'Turn five days of work into game-ready power.',
    intro: 'Rapidly convert all your resetting into game-ready power. This is what the first four days were building toward. Land soft. If anything pinches, stop and get it checked. Absorb first — then explode. Don’t crash into the ground and hope. The power comes from control, not force — the same principle as every day this week.',
    blocks: [
      {
        label: 'Warm-Up Block',
        sub: 'Controlled pace',
        exercises: [
          { name: 'Ankle Circles', sets: '2 × 10 each', cue: 'Controlled pace.' },
          { name: 'Hip Circles', sets: '2 × 10 each', cue: 'Controlled pace.' },
          { name: 'Lateral Shuffle', sets: '2 × 10 each way', cue: 'Controlled pace.' },
          { name: 'Pogo Hops in Place', sets: '2 × 15', cue: 'Controlled pace.' },
        ],
      },
      {
        label: 'Movement Block',
        sub: 'Convert mobility to power',
        exercises: [
          { name: 'Skater Bounds', sets: '3 × 4 each side', cue: 'Land on one leg. Absorb and hold. Load before you explode.' },
          { name: 'Scissor Jumps', sets: '3 × 8', cue: 'Quick switch. Land soft. Stay springy between reps.' },
          { name: 'Side Lunge + Crossover Step', sets: '2 × 6 each side', cue: 'Lateral load, then cross. Feel the hip working.' },
        ],
      },
      {
        label: 'Athletic Block',
        sub: 'Speed and explosiveness',
        exercises: [
          { name: 'Approach Jumps', sets: '3 × 3', cue: 'Two-step run-up. Jump, land, and stick. Full intent on each one.' },
          { name: 'Reactive Sprints (Short)', sets: '4 × 1', cue: 'Accelerate hard. Stop under control. 10–15 yards max. Walk back. Full recovery between sprints.' },
        ],
      },
      {
        label: 'Big Finish',
        sub: '2-minute basketball finisher — 1 round, full intent',
        exercises: [
          { name: 'Dribble Drills (any)', sets: '1 round', cue: 'Move like a hooper. This is what the whole week was for.' },
          { name: 'Layups', sets: 'Full intent', cue: 'Finish clean at the rim. Every one counts.' },
          { name: 'Pull-Up Jumpers', sets: 'Full intent', cue: 'Explode to your spot. Shoot with authority.' },
        ],
      },
    ],
    feel: ['Light — move explosive', 'Reactive off the floor', 'Powerful when it counts'],
    focus: 'Full intent every rep. Land soft, explode fast. Five days done.',
    tomorrow: null,
    note: 'I am still in it — the knee is the link I am working on right now. This is the day I still run myself, which is the only reason it is in here.',
  },
];

// ─── HTML TEMPLATE ───
function buildHTML(day) {
  let exNum = 0;
  const blocks = day.blocks.map((block) => {
    const exercises = block.exercises.map((ex) => {
      exNum += 1;
      return `
      <div class="exercise">
        <div class="ex-header">
          <span class="ex-num">${String(exNum).padStart(2, '0')}</span>
          <div>
            <div class="ex-name">${ex.name}</div>
            <div class="ex-sets">${ex.sets}</div>
          </div>
        </div>
        <p class="ex-cue">${ex.cue}</p>
      </div>`;
    }).join('');
    return `
    <div class="block">
      <div class="block-label"><span>${block.label}</span><em>${block.sub}</em></div>
      ${exercises}
    </div>`;
  }).join('');

  const feel = day.feel.map((f) => `<li>${f}</li>`).join('');
  const tomorrow = day.tomorrow
    ? `<div class="foot-day">Tomorrow — ${day.tomorrow}</div>`
    : `<div class="foot-day">Five days done.</div>`;

  // Stay Ready CTA (BTH-GOAL-0052 D3): Days 1–4 get a compact footer line; Day 5 gets the
  // dedicated full close band instead — distinct and larger by design, never footer-sized.
  const isDay5 = !day.tomorrow;
  const footCta = isDay5 ? '' : `
  <div class="foot-cta">Keep it going after the Reset — <b>BTH Stay Ready</b> · <b>$27/mo</b> · <a href="https://built-to-hoop.com/join.html">built-to-hoop.com/join.html</a></div>`;
  const closeBand = !isDay5 ? '' : `
<!-- STAY READY — THE CLOSE -->
<div class="close-band">
  <div class="close-kicker">The Reset was the start</div>
  <div class="close-title">Stay Ready year-round</div>
  <p class="close-body">Five days worked the stiffness loose. <b>BTH Stay Ready</b> is the system that keeps you ahead of it — the full month-by-month training system plus all 5 add-on tracks, built for hoopers who still play for real. A new block every month. Cancel anytime.</p>
  <div class="close-offer">BTH Stay Ready — <b>$27/mo</b></div>
  <div class="close-url"><a href="https://built-to-hoop.com/join.html">Join at built-to-hoop.com/join.html</a></div>
</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta name="robots" content="noindex, nofollow">
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>BTH Reset · Day ${day.num} · ${day.title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=DM+Sans:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 8.5in; background: ${C.white}; }
body {
  font-family: 'DM Sans', sans-serif;
  color: ${C.black};
  font-size: 10.5pt;
  line-height: 1.5;
  padding: 0;
}

/* ─── TOP BAR ─── */
.top-bar {
  background: ${C.black};
  padding: 16px 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.logo {
  font-family: 'Oswald', sans-serif;
  font-size: 16pt;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${C.white};
}
.logo span { color: ${C.gold}; }
.top-label {
  font-family: 'DM Sans', sans-serif;
  font-size: 8pt;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${C.onDarkMuted};
}

/* ─── HERO BAND ─── */
.hero-band {
  background: ${C.gold};
  padding: 24px 40px 22px;
  position: relative;
  overflow: hidden;
}
/* Decorative watermark: repeats the .day-label number, so it is incidental text with no
   WCAG contrast minimum. Keep it faint; every readable label on the band uses C.onGoldMuted. */
.hero-band::after {
  content: '${day.num}';
  position: absolute;
  right: -8px;
  top: 50%;
  transform: translateY(-50%);
  font-family: 'Oswald', sans-serif;
  font-size: 120pt;
  font-weight: 700;
  color: rgba(17,19,24,0.08);
  line-height: 1;
  letter-spacing: -0.02em;
  pointer-events: none;
}
.day-label {
  font-family: 'DM Sans', sans-serif;
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: ${C.onGoldMuted};
  margin-bottom: 6px;
}
.day-title {
  font-family: 'Oswald', sans-serif;
  font-size: 34pt;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: ${C.black};
  line-height: 0.95;
  margin-bottom: 8px;
}
.day-tagline {
  font-size: 10.5pt;
  font-weight: 500;
  color: ${C.onGoldMuted};
}
.day-meta {
  position: relative;
  z-index: 2;
  margin-top: 12px;
  display: flex;
  gap: 22px;
}
.day-meta div { font-size: 8pt; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: ${C.onGoldMuted}; }
.day-meta b { display: block; font-family: 'Oswald', sans-serif; font-size: 12pt; letter-spacing: 0.04em; color: ${C.black}; margin-top: 2px; }

/* ─── MAIN CONTENT ─── */
.content { padding: 22px 40px 0; }

/* ─── INTRO ─── */
.intro-block {
  background: ${C.cream};
  border-left: 3px solid ${C.gold};
  padding: 13px 18px;
  margin-bottom: 20px;
  border-radius: 0 2px 2px 0;
}
.intro-text { font-size: 9.5pt; color: ${C.mutedStrong}; line-height: 1.6; }
.why-note {
  border-left: 2pt solid ${C.gold};
  padding: 7pt 0 7pt 11pt;
  margin: 0 0 14pt 0;
}
.why-label {
  font-family: 'Oswald', sans-serif; font-size: 6.5pt; font-weight: 600;
  letter-spacing: 0.16em; text-transform: uppercase; color: ${C.goldText}; margin-bottom: 3pt;
}
.why-text { font-size: 9pt; color: ${C.mutedStrong}; line-height: 1.55; font-style: italic; }

/* ─── BLOCK ─── */
.block { margin-bottom: 18px; break-inside: avoid; }
.block-label {
  font-family: 'DM Sans', sans-serif;
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${C.goldText};
  margin-bottom: 10px;
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.block-label em { font-style: normal; font-weight: 600; letter-spacing: 0.04em; color: ${C.muted}; text-transform: none; font-size: 8.5pt; }

/* ─── EXERCISE CARD ─── */
.exercise {
  background: ${C.white};
  border: 1px solid ${C.border};
  border-radius: 2px;
  padding: 13px 18px;
  margin-bottom: 8px;
  border-left: 3px solid ${C.black};
  break-inside: avoid;
}
.ex-header { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 6px; }
.ex-num {
  font-family: 'Oswald', sans-serif;
  font-size: 17pt;
  font-weight: 700;
  color: ${C.goldText};
  line-height: 1;
  flex-shrink: 0;
  width: 30px;
}
.ex-name {
  font-family: 'Oswald', sans-serif;
  font-size: 12.5pt;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: ${C.black};
  line-height: 1.1;
}
.ex-sets { font-size: 8.5pt; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${C.goldText}; margin-top: 3px; }
.ex-cue { font-size: 9pt; color: ${C.mutedStrong}; line-height: 1.55; padding-left: 44px; }

/* ─── FEEL / FOCUS ─── */
.feel-band { margin: 20px 0 0; padding: 16px 18px; background: ${C.black}; border-radius: 2px; break-inside: avoid; }
.feel-title { font-family: 'Oswald', sans-serif; font-size: 9pt; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: ${C.gold}; margin-bottom: 8px; }
.feel-list { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 22px; margin-bottom: 12px; }
.feel-list li { font-size: 9pt; color: ${C.onDarkStrong}; position: relative; padding-left: 16px; }
.feel-list li::before { content: '↑'; position: absolute; left: 0; color: ${C.gold}; font-weight: 700; }
.focus-line { font-size: 9pt; color: ${C.onDarkFg}; line-height: 1.55; border-top: 1px solid rgba(255,255,255,0.12); padding-top: 10px; }
.focus-line b { color: ${C.gold}; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; font-size: 8pt; }

/* ─── FOOTER ─── */
.foot {
  padding: 18px 40px 18px;
  margin-top: 18px;
  border-top: 1px solid ${C.border};
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.foot-logo { font-family: 'Oswald', sans-serif; font-size: 10pt; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: ${C.muted}; }
.foot-logo span { color: ${C.goldText}; }
.foot-url { font-size: 8pt; color: ${C.muted}; letter-spacing: 0.04em; }
.foot-day { font-family: 'Oswald', sans-serif; font-size: 9pt; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${C.muted}; }
.foot-cta {
  width: 100%;
  border-top: 1px solid ${C.border};
  padding-top: 9px;
  font-size: 8.5pt;
  letter-spacing: 0.04em;
  color: ${C.muted};
}
.foot-cta b { color: ${C.black}; font-weight: 700; }
.foot-cta a { color: ${C.black}; font-weight: 700; text-decoration: none; }

/* ─── DAY 5 CLOSE BAND ─── */
.close-band {
  background: ${C.gold};
  padding: 26px 40px 24px;
  margin-top: 20px;
  break-inside: avoid;
}
.close-kicker {
  font-family: 'DM Sans', sans-serif;
  font-size: 8pt; font-weight: 700;
  letter-spacing: 0.2em; text-transform: uppercase;
  color: ${C.onGoldMuted};
  margin-bottom: 6px;
}
.close-title {
  font-family: 'Oswald', sans-serif;
  font-size: 22pt; font-weight: 700;
  letter-spacing: 0.02em; text-transform: uppercase;
  color: ${C.black}; line-height: 1;
  margin-bottom: 10px;
}
.close-body { font-size: 9.5pt; color: ${C.onGoldMuted}; line-height: 1.6; max-width: 6in; margin-bottom: 12px; }
.close-body b { color: ${C.black}; }
.close-offer {
  font-family: 'Oswald', sans-serif;
  font-size: 13pt; font-weight: 700;
  letter-spacing: 0.04em; text-transform: uppercase;
  color: ${C.black}; margin-bottom: 4px;
}
.close-url { font-size: 9.5pt; font-weight: 700; color: ${C.black}; letter-spacing: 0.04em; }
.close-url a { color: ${C.black}; text-decoration: none; }
</style>
</head>
<body>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="logo">Built to <span>Hoop</span></div>
  <div class="top-label">Free 5-Day Reset</div>
</div>

<!-- HERO BAND -->
<div class="hero-band">
  <div class="day-label">Day ${day.num} of 05</div>
  <div class="day-title">${day.title}</div>
  <div class="day-tagline">${day.tagline}</div>
  <div class="day-meta">
    <div>Goal<b>${day.goal}</b></div>
    <div>Time<b>${day.time}</b></div>
  </div>
</div>

<!-- CONTENT -->
<div class="content">

  <!-- INTRO -->
  <div class="intro-block">
    <p class="intro-text">${day.intro}</p>
  </div>

  <!-- WHY THIS DAY — first person. The Reset is the only BTH product every lead touches,
       and it carried no reason for existing. One line per day, drawn from FOUNDER-STORY. -->
  <div class="why-note">
    <div class="why-label">Why this day</div>
    <p class="why-text">${day.note}</p>
  </div>

  <!-- BLOCKS -->
  ${blocks}

  <!-- FEEL / FOCUS -->
  <div class="feel-band">
    <div class="feel-title">What to look for</div>
    <ul class="feel-list">${feel}</ul>
    <div class="focus-line"><b>Focus</b> &nbsp;${day.focus}</div>
  </div>

</div>

${closeBand}

<!-- FOOTER -->
<div class="foot">
  <div class="foot-logo">Built to <span>Hoop</span></div>
  ${tomorrow}
  <div class="foot-url">built-to-hoop.com</div>${footCta}
</div>

</body>
</html>`;
}

// ─── PDF DETERMINISM ───
// Chromium stamps every PDF with run-varying metadata (/CreationDate, /ModDate, trailer /ID).
// Pin them to constants of IDENTICAL byte length (xref offsets must not move) so `node
// generate.mjs` is byte-for-byte reproducible — regen-vs-committed diffs then prove no hand-edits.
function normalizePdf(buf) {
  let s = buf.toString('latin1');
  s = s.replace(/\/(CreationDate|ModDate)\s*\(([^)]*)\)/g, (m, key, val) =>
    `/${key} (${val.replace(/\d/g, '0')})`);
  s = s.replace(/\/ID\s*\[\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\]/g, (m, a, b) =>
    `/ID [<${'0'.repeat(a.length)}><${'0'.repeat(b.length)}>]`);
  return Buffer.from(s, 'latin1');
}

// ─── GENERATE PDFs ───
const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
});

for (const day of days) {
  const html = buildHTML(day);
  const htmlPath = join(OUT, `day-${day.num}.html`);
  const pdfPath  = join(OUT, `BTH-Reset-Day-${day.num}-${day.title.replace(/\s+/g, '-')}.pdf`);

  writeFileSync(htmlPath, html, 'utf8');

  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });

  const pdfBuf = await page.pdf({
    format: 'Letter',
    printBackground: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
  writeFileSync(pdfPath, normalizePdf(Buffer.from(pdfBuf)));

  await page.close();
  console.log(`✓  Day ${day.num} — ${day.title} → ${pdfPath}`);
}

await browser.close();
console.log('\nAll 5 PDFs generated in reset-pdfs/output/');
