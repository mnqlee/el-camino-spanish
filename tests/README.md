# Tests

The suites that verified this release. They ran in Claude's build environment (headless Chrome,
Playwright, esbuild), so some paths at the top of each file point there. A future Claude session
can rerun them after any change:

- `logic.test.js`: streaks, placement, plans, missions, all 360 lessons, tutor profile and AI-output validation. `TZ=Asia/Tokyo node logic.test.js` after `build.sh`.
- `worker.test.mjs`: the tutor Worker with the Claude API simulated. `node worker.test.mjs`.
- `e2e.js`: the full app on a phone-sized screen, played through the real UI, including the tutor against a simulated Worker.
- `repo.e2e.js`: the deploy files against a simulated Firebase and tutor, with two devices and an offline device.
- `shared.js`: the in-page lesson solver. `hidden.cjs`: words the app must never show.
