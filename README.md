# El Camino v13: Spanish for the family, with an AI tutor and a pronunciation coach

A Spanish course built for one family: Papá, Milani (11), Madison (10) and Liam (6). Each person gets their own placement test, plan, daily speaking mission, AI tutor and progress, synced across every device in the house.

**To put it on the family's phones, follow [docs/DEPLOY.md](docs/DEPLOY.md).**

## What it does

- **Pronunciation coach.** Kids say a phrase; the app grades every word and every Spanish sound (rr, r, j, ll, ñ, the five vowels, b/v, d, s/z/c, g), colors the words, and gives one tip for the weakest sound. Liam gets stars and kid tips ("¡Haz un motor! Brrrr."). Powered by Azure pronunciation assessment through the tutor Worker (DEPLOY.md, Part 8).
- **Natural voices.** A natural Mexican Spanish voice (Dalia or Jorge) replaces the phone's robotic one, cached on each phone. **Mamá's own recordings** play instead whenever she has recorded a phrase.
- **Mis sonidos.** A score for every sound, with drills built from minimal pairs (pero / perro).
- **Lessons that adapt.** Two misses on a typed answer bring it back as a choice, with the word re-taught first. Five right in a row turns the next easy question into a typed challenge. Lesson length follows the last three lessons (20% longer when easy, 20% shorter when hard). A skill estimate for listening, words, grammar, speaking and reading updates after every answer and goes to the AI tutor.
- **Cuentos.** 12 illustrated stories (4 baseball and robot stories for Liam, 5 ballet, theater and piano stories for the girls, 3 family stories), tap any word for its meaning, "Léemelo" read-aloud, "Lo leo yo" graded reading, and 3 questions. Plus fresh AI stories written with the words each child knows.
- **Para papás.** Behind a press-and-hold gate: minutes practiced this week vs last, lessons, words mastered, the five skills, the weakest sounds, phrases to practice at dinner, an AI weekly note, daily goals, voice choice, less motion, and Mamá's voice studio.
- **Frase de la cena.** One family phrase a day; tap who used it at dinner for +15 XP.
- **Works offline** after the first visit (sw.js) and installs to the home screen (manifest.webmanifest).
- **A world for each person.** The app opens on **¿Quién va a practicar?** (four passports). Milani gets a mint passport journal and Madison a pink one, both with piano keyboards and music notes. Papá gets a navy journal. Liam gets **Estadio Liam**: a ballpark where his runner moves around the bases as he practices, a scoreboard of runs, and 30 baseball cards to collect. In his lessons every right answer is a hit, four hits are a home run, and a miss is just a foul.
- **Mi teclado de hoy.** A 14-key piano fills as the daily goal fills, and resets every morning. The **Teclado familiar** shows everyone's week against their own goal, so Liam can beat Papá.
- **Mis sellos.** A passport stamp for every week of lessons finished.
- **Shared devices.** Monse's phone and the iPad ask who is practicing each time. **Solo yo uso este dispositivo** makes a personal phone open straight to its owner.
- **AI tutor, Sesión para ti.** Claude writes a fresh practice session for one person: at least half of it aimed at the words they keep missing, the rest at what they are learning now, wrapped in their interests (ballet and musicals for the girls, robots and dinosaurs for Liam). Every item the AI writes is checked by the app before a child sees it; anything malformed is dropped.
- **Conversa.** A spoken role-play partner: a classmate before ballet, a theater director, an ice cream seller, a friendly robot for Liam, a neighbor or a waiter for Papá. The tutor speaks its lines out loud, listens through the mic, corrects gently, and offers suggested replies for beginners. Corrections become weak phrases that come back in Práctica.
- **Revisión de Mamá.** Every line the AI writes lands in a shared review list. Mamá marks it ✓ or fixes it. Her fixes are sent to the tutor with every future request, and the wrong version is never used again.
- **Prueba de nivel.** Adaptive placement test with a "No sé" button on every question. Liam gets a picture and audio version.
- **Mi plan.** Starting lesson, strengths, focus areas, weekly pace and five dated checkpoints.
- **Misión del día.** Real everyday phrases said out loud from day one, graded by the mic.
- **Streaks.** Daily XP goal, streak savers, milestones.
- **The 90-day course underneath:** 18 hand-written topics, dialogues, sentence ladders, a verb engine, weak-word review, Robo-Amigos, Vuelta al Mundo and the Family Protocol.

## Files

```
index.html            the page
fonts/                the app's fonts (Young Serif, Work Sans, DM Mono, Outfit; free OFL licenses included)
icon-180.png          the home-screen icon
sw.js                 offline helper (same-site files only)
manifest.webmanifest  home-screen app details
app.js, app.css       the app, prebuilt and minified (exactly what the tests ran against)
storage.js            saves progress to Firebase, with an on-device backup for offline use
firebase-config.js    your Firebase address and your tutor Worker address go here
database.rules.json   the Firebase rules (same as in DEPLOY.md)
worker/worker.js      the AI tutor plus voices and grading: paste into a Cloudflare Worker (DEPLOY.md, Parts 6 and 8)
src/app.jsx           the full source: curriculum, placement, missions, tutor, every screen
src/entry.jsx         mounts the app
build/build.mjs       rebuilds app.js and app.css from src/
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

`storage.js` gives the app a small `window.storage` API. Values go to Firebase under `/camino/<key>` as `{ v, t }` and are cached on the device; the newer copy wins, so offline practice syncs later. The last profile used, the "Solo yo" choice and the sound switch stay on each device.

Keys: `camino3-<id>` progress, `camino3-placement-<id>`, `camino3-srs-<id>` weak-word memory, `camino3-arcade-<id>`, `camino3-tutorlog` (shared AI review list), `camino3-names`, `camino3-familia`, `camino3-protocol`, `camino3-sounds-<id>` sound scores, `camino3-dinner`, `camino3-voices` and `camino3-voice-<hash>` (Mamá's recordings), `camino3-voicepick`, and device-only `camino3-lastprofile`, `camino3-solo`, `camino3-sound`, `camino3-calm`. Profile ids: `papa`, `k11` (Milani), `k9` (Madison), `k5` (Liam).

## Verified before release

The test suites run in Claude's build environment (headless Chrome against these exact files) and are kept there, not in this repository.


- 156 logic tests: streaks, placement, plans, missions, all 360 lessons, AI-output validation, keyboards, stamps, the Spanish sound reader, WAV encoding, adaptive rules, every story, the weekly report.
- 64 Worker tests: origin lock, setup errors, schemas, cleaning, retries, refusals, rate limits, stories, weekly notes, Azure grading and voices (headers, audio format, both Azure result formats, bad keys, silence, size limits).
- 183 browser tests on a phone-sized screen, including the real recording code with a simulated microphone: everything in v12 plus stories, word taps, read-aloud, AI stories, sound drills, the dinner phrase, the parents' gate and report, Mamá's studio, easier-after-two-misses, graded pronunciation with sound tips, natural voices.
- 39 deployment tests on these exact files: two devices syncing, offline catch-up, device-only settings, the offline helper and manifest, fonts, and no hidden words in any file.
