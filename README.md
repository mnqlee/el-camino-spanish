# El Camino v11: Spanish for the family, with an AI tutor

A Spanish course built for one family: Papá, Milani (11), Madison (10) and Liam (6). Each person gets their own placement test, plan, daily speaking mission, AI tutor and progress, synced across every device in the house.

**To put it on the family's phones, follow [docs/DEPLOY.md](docs/DEPLOY.md).**

## What it does

- **🤖 AI tutor, Sesión para ti.** Claude writes a fresh practice session for one person: at least half of it aimed at the words they keep missing, the rest at what they are learning now, wrapped in their interests (ballet and musicals for the girls, robots and dinosaurs for Liam). Every item the AI writes is checked by the app before a child sees it; anything malformed is dropped.
- **💬 Conversa.** A spoken role-play partner: a classmate before ballet, a theater director, an ice cream seller, a friendly robot for Liam, a neighbor or a waiter for Papá. The tutor speaks its lines out loud, listens through the mic, corrects gently, and offers suggested replies for beginners. Corrections become weak phrases that come back in Práctica.
- **👩‍🏫 Revisión de Mamá.** Every line the AI writes lands in a shared review list. Mamá marks it ✓ or fixes it. Her fixes are sent to the tutor with every future request, and the wrong version is never used again.
- **📝 Prueba de nivel.** Adaptive placement test with a "No sé" button on every question. Liam gets a picture and audio version.
- **🧭 Mi plan.** Starting lesson, strengths, focus areas, weekly pace and five dated checkpoints.
- **🎙 Misión del día.** Real everyday phrases said out loud from day one, graded by the mic.
- **🔥 Streaks.** Daily XP goal, streak freezes, milestones, a weekly family league.
- **The 90-day course underneath:** 18 hand-written topics, dialogues, sentence ladders, a verb engine, weak-word review, Robo-Amigos, Vuelta al Mundo and the Family Protocol.

## Files

```
index.html            the page
app.js, app.css       the app, prebuilt and minified (exactly what the tests ran against)
storage.js            saves progress to Firebase, with an on-device backup for offline use
firebase-config.js    your Firebase address and your tutor Worker address go here
database.rules.json   the Firebase rules (same as in DEPLOY.md)
worker/worker.js      the AI tutor: paste into a Cloudflare Worker (DEPLOY.md, Part 6)
src/app.jsx           the full source: curriculum, placement, missions, tutor, every screen
src/entry.jsx         mounts the app
build/build.mjs       rebuilds app.js and app.css from src/
tests/                the suites that verified this release
docs/DEPLOY.md        click-by-click setup
```

## How the tutor works

```
Phone (El Camino) --POST learner profile--> Cloudflare Worker --Messages API--> Claude Sonnet 5.5
                  <-- strict JSON items ----                   <-- structured output --
```

- The API key lives only in the Worker, as a Cloudflare secret. The app never sees it.
- The Worker only answers requests from the family's GitHub Pages address (`ALLOWED_ORIGINS`), caps request size, cleans every field of the learner profile, and asks Claude for JSON that must match a fixed schema (structured outputs).
- The AI keeps no memory. Each request carries a fresh learner profile: level, current topic, known words, the 12 weakest items from review memory, placement skills, interests, and Mamá's corrections. The profile is the memory.
- The app validates every item again (answer present in the options, blank matches the sentence, emoji-only choices for Liam, word limits per age) and drops anything that fails. If the tutor is down or not set up, the same buttons fall back to a local weak-word review, so nobody is ever stuck.

## Changing the app

All content and logic live in `src/app.jsx`. After editing it:

```
npm install
npm run build
```

then upload the new `app.js`, `app.css` and `src/app.jsx` to GitHub. Progress in Firebase is untouched by updates.

## How saving works

`storage.js` gives the app a small `window.storage` API. Values go to Firebase under `/camino/<key>` as `{ v, t }` and are cached on the device; the newer copy wins, so offline practice syncs later. The last profile used stays on each device.

Keys: `camino3-<id>` progress, `camino3-placement-<id>`, `camino3-srs-<id>` weak-word memory, `camino3-arcade-<id>`, `camino3-tutorlog` (shared AI review list), `camino3-names`, `camino3-familia`, `camino3-protocol`. Profile ids: `papa`, `k11` (Milani), `k9` (Madison), `k5` (Liam).

## Verified before release

- 83 logic tests: streaks in four time zones, placement at every band, plans, mission rotation, all 360 lessons, the tutor's learner profile, and every rule that rejects bad AI output.
- 37 Worker tests: origin lock, setup errors, request shape, schema rules for structured outputs, input cleaning, retries, cut-off and refused answers, oversized requests, rate limit.
- 108 browser tests on a phone-sized screen: placement, missions, full lessons played through the real UI, streaks across days, AI sessions, Conversa by voice, typing and tapping, Mamá's review feeding the next session, the tutor going down.
- 30 deployment tests on these exact files against a simulated Firebase and tutor: two devices syncing, offline catch-up, and Mamá's fix on one device reaching the tutor from another.
