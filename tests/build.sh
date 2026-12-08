#!/bin/bash
set -e
cd /home/claude/work
ESB=/opt/npm-tools/node_modules/.bin/esbuild
# 1) logic bundle for node: expose internals
cp ${SRC:-v11.jsx} test/v10_logic.jsx
cat >> test/v10_logic.jsx <<'X'
export { buildLearnerProfile, tutorItemToExercise, tutorItemsToExercises, localTutorSession, scenesFor, CONVERSA_SCENES, logEntry, tutorReady, CITIES, applyActivity, liveStreak, daysBetween, todayStr, localDate, placementStep, placementResult, readSkills, computePlan, missionPhrases, buildDay, PROFILES, TOTAL_DAYS, TOPICS, PLACEMENT_STD, PLACEMENT_K5, srsUpdate, srsDue, srsExercise, weekXP, nextDayFor, doneDaySet, mondayOf, MISSION_BANK, conj };
X
$ESB test/v10_logic.jsx --bundle --platform=node --format=cjs --outfile=test/logic.cjs --jsx=automatic --loader:.jsx=jsx --log-level=warning --alias:react=/opt/npm-tools/node_modules/react
# 2) browser bundle: React + app, mounted into #root
APPSRC=${SRC:-v11.jsx}
printf 'import React from "react";\nimport { createRoot } from "react-dom/client";\nimport App from "../%s";\ncreateRoot(document.getElementById("root")).render(<App />);\n' "$APPSRC" > test/entry.jsx
$ESB test/entry.jsx --bundle --platform=browser --format=iife --outfile=test/app.js --jsx=automatic --loader:.jsx=jsx --define:process.env.NODE_ENV='"production"' --log-level=warning --alias:react=/opt/npm-tools/node_modules/react --alias:react-dom=/opt/npm-tools/node_modules/react-dom
echo built
