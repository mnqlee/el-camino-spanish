/* ============================================================
   El Camino AI tutor: Cloudflare Worker
   ------------------------------------------------------------
   The ONLY place your Anthropic API key lives. The app sends a
   small learner profile; this Worker asks Claude for either a
   personalized practice session or the next turn of a spoken
   conversation, and returns strict JSON the app can trust.

   Settings (Cloudflare dashboard, Worker, Settings, Variables and Secrets):
     ANTHROPIC_API_KEY    Secret  your key from the Claude Console
     ALLOWED_ORIGINS      Text    https://YOUR-GITHUB-NAME.github.io
     MODEL                Text    optional, default claude-sonnet-5-5
     AZURE_SPEECH_KEY     Secret  optional: Azure Speech key (pronunciation grading + natural voices)
     AZURE_SPEECH_REGION  Text    optional: the Azure region, for example eastus or japaneast

   Endpoints:
     GET  /health     connection check used by the app's settings screen
     POST /session    { learner, count }                -> { coach_note, items[] }
     POST /chat       { learner, scene, history, said } -> { reply_es, reply_en, feedback, suggestions, new_words, done }
     POST /story      { learner, theme }                -> { title, title_en, pages[], words[], questions[] }
     POST /report     { learner, stats }                -> { headline, wins[], focus[], dinner[] }
     POST /pronounce  { text, audio (base64 16 kHz WAV) } -> { pron, accuracy, fluency, completeness, words[] }   (Azure)
     POST /tts        { text, slow, voice }             -> audio/mpeg                                         (Azure)
   ============================================================ */

const API = "https://api.anthropic.com/v1/messages";
const MODEL_DEFAULT = "claude-sonnet-5-5";
const MAX_BODY = 24000;
const MAX_AUDIO_BODY = 1400000; // about 30 s of 16 kHz mono WAV, base64
const RATE_PER_MIN = 30;
const SPEECH_RATE_PER_MIN = 120;
const VOICES = ["es-MX-DaliaNeural", "es-MX-JorgeNeural"];

// ---------- output schemas (structured outputs: every object closed, every field required) ----------
const SESSION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["coach_note", "items"],
  properties: {
    coach_note: { type: "string", description: "One encouraging English sentence, at most 20 words, naming what this session works on." },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "target", "prompt", "spanish", "english", "answer", "options", "hint"],
        properties: {
          kind: { type: "string", enum: ["choose", "listen", "fill", "build", "say", "translate"] },
          target: { type: "string", description: "Exact text of the weak_items.item this targets, or empty string." },
          prompt: { type: "string" },
          spanish: { type: "string" },
          english: { type: "string" },
          answer: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          hint: { type: "string" },
        },
      },
    },
  },
};
const CHAT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply_es", "reply_en", "feedback", "suggestions", "new_words", "done"],
  properties: {
    reply_es: { type: "string" },
    reply_en: { type: "string" },
    feedback: {
      type: "object",
      additionalProperties: false,
      required: ["status", "corrected_es", "tip_en"],
      properties: {
        status: { type: "string", enum: ["great", "good", "fix"] },
        corrected_es: { type: "string" },
        tip_en: { type: "string" },
      },
    },
    suggestions: { type: "array", items: { type: "string" } },
    new_words: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["es", "en"], properties: { es: { type: "string" }, en: { type: "string" } } },
    },
    done: { type: "boolean" },
  },
};

const STORY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "title_en", "pages", "words", "questions"],
  properties: {
    title: { type: "string" },
    title_en: { type: "string" },
    pages: { type: "array", items: { type: "object", additionalProperties: false, required: ["es", "en"], properties: { es: { type: "string" }, en: { type: "string" } } } },
    words: { type: "array", items: { type: "object", additionalProperties: false, required: ["es", "en"], properties: { es: { type: "string" }, en: { type: "string" } } } },
    questions: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["q", "options", "answer"], properties: { q: { type: "string" }, options: { type: "array", items: { type: "string" } }, answer: { type: "string" } } },
    },
  },
};
const REPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "wins", "focus", "dinner"],
  properties: {
    headline: { type: "string" },
    wins: { type: "array", items: { type: "string" } },
    focus: { type: "array", items: { type: "string" } },
    dinner: { type: "array", items: { type: "object", additionalProperties: false, required: ["es", "en"], properties: { es: { type: "string" }, en: { type: "string" } } } },
  },
};

// ---------- prompts ----------
const SYSTEM_BASE = `You are the Spanish tutor inside El Camino, a family learning app used by a dad and his three children (ages 6, 10 and 11). Their mother is a native Spanish speaker who reviews what you write.

Non-negotiable rules:
1. Spanish must be natural and correct: neutral Latin American Spanish as spoken in Mexico, with every accent mark and ¿ ¡ in place. Use tú unless the scene calls for usted.
2. Always child-safe and kind. No romance, violence, scary or gross content, brand names, or anything a parent would not want a child to read.
3. Never ask for or repeat personal details: no addresses, school names, last names, phone numbers, ages of other people, or locations.
4. Keep every topic to everyday life: home, school, friends, hobbies, food, animals. Never invent plans or events for the family.
5. Teach at the learner's level. Build on known_words and topics_learned; introduce at most one new word per item.
6. If mama_corrections are given, follow them exactly. Never write any line listed in avoid.
7. Stay on Spanish learning. If the learner says something off-topic or unkind, redirect gently in simple Spanish.`;

const KINDS_BY_LEVEL = {
  k5: ["listen", "say"],
  k9: ["choose", "listen", "fill", "build", "say"],
  k11: ["choose", "listen", "fill", "build", "say", "translate"],
  adult: ["choose", "listen", "fill", "build", "say", "translate"],
};

function sessionPrompt(learner, count) {
  const kinds = KINDS_BY_LEVEL[learner.level] || KINDS_BY_LEVEL.k9;
  const age6 = learner.level === "k5";
  return `Create a practice session of exactly ${count} items for this learner.

LEARNER PROFILE (JSON):
${JSON.stringify(learner)}

How to choose content:
- At least half the items must target weak_items (copy the item text exactly into "target"). The rest practice current_topic and current_grammar. Use "" as target when an item targets no weak item.
- Wrap sentences in the learner's interests so it feels made for them.
- Allowed kinds for this learner: ${kinds.join(", ")}. Use a mix; never more than 3 of one kind.

How to fill each kind (every field is required; use "" or [] when a field does not apply):
- choose: prompt = a short question (English or very simple Spanish). options = exactly 3 short strings, one of them exactly equal to answer. spanish = the key Spanish word or sentence.
- listen: spanish = what the learner hears, 8 words or fewer. options = exactly 3 ${age6 ? "single emoji (one emoji per option, nothing else)" : "short English meanings"}; answer is exactly one of the options.
- fill: spanish = a full sentence. prompt = that same sentence with ONE word replaced by ___. answer = the missing word. options = 3 choices including the answer.
- build: spanish = a sentence of 3 to 8 words. english = its meaning. options = 2 short distractor words that are not in the sentence.
- say: spanish = a sentence to say out loud (${age6 ? "1 to 4 words" : "10 words or fewer"}). english = its meaning. hint = a short pronunciation tip in English.
- translate: english = an English sentence. spanish = its Spanish translation. answer = the same Spanish.
- english is always the English meaning of spanish. hint is short and in English.
${age6 ? "- This learner is 6 and cannot read yet: only listen (emoji options) and say items, with words like colors, animals, food, family, feelings, numbers 1 to 10." : ""}
coach_note: one warm English sentence (20 words or fewer) telling the learner what today's session works on.`;
}

function chatPrompt(learner, scene, history, said, maxTurns) {
  const turn = history.filter((h) => h.who === "kid").length + (said ? 1 : 0);
  const age6 = learner.level === "k5";
  const lines = history.map((h) => `${h.who === "kid" ? "LEARNER" : "YOU"}: ${h.es}`).join("\n");
  return `You are in a short spoken role-play with this learner.

LEARNER PROFILE (JSON):
${JSON.stringify(learner)}

SCENE: ${scene.title}. ${scene.setting}
YOU PLAY: ${scene.role}

CONVERSATION SO FAR:
${lines || "(nothing yet)"}

${said ? `LEARNER JUST SAID (speech-to-text, may have small recognition errors): "${said}"` : "The scene is starting. Open it with a friendly greeting and one simple question."}

Respond as ${scene.role}:
- reply_es: ${age6 ? "1 short sentence with very simple words" : "1 or 2 short sentences"} in Spanish at the learner's level. End with one easy question to keep them talking, unless done is true.
- reply_en: the English translation of reply_es.
- feedback on what the learner just said: status "great" (natural and correct), "good" (understandable, small slip) or "fix" (wrong, English, or very unclear). corrected_es = the natural Spanish for what they meant ("" when great). tip_en = one short, kind tip in English, 15 words or fewer ("" when great). Ignore missing accents and punctuation from speech-to-text. ${said ? "" : 'Since nothing was said yet: status "great", corrected_es "", tip_en "".'}
- suggestions: exactly 3 short Spanish replies the learner could say next (${age6 ? "1 to 3 words each" : "under 8 words each"}), simple enough to say out loud.
- new_words: up to 3 {es, en} words from reply_es that are probably new for this learner.
- done: true only when the scene reaches a natural goodbye${turn >= maxTurns ? ". This is the last turn: wrap up warmly and set done to true" : ""}.`;
}

function storyPrompt(learner, theme) {
  const age6 = learner.level === "k5";
  const pages = age6 ? 5 : learner.level === "adult" ? 7 : 6;
  return `Write a short original picture-book story in Spanish for this learner.

LEARNER PROFILE (JSON):
${JSON.stringify(learner)}

THEME: ${theme || (learner.interests[0] || "a fun day")}

Rules:
- Exactly ${pages} pages. Each page: es = ${age6 ? "1 sentence of 3 to 7 very simple words" : learner.level === "adult" ? "1 to 3 sentences" : "1 or 2 sentences"}; en = its English translation.
- Use mostly known_words and the current_topic. At most ${age6 ? "3" : "6"} words in the whole story that the learner probably does not know.
- Present tense${age6 ? " only" : ", with at most a little past tense"}. A gentle, happy story with a clear little problem and a happy ending. The main character is a child or a friendly animal or robot, never the learner by name.
- Set it at home, at school, in a park, a garden, a ballpark, a dance studio or a theater. Never name real countries, cities or landmarks, and keep the whole story close to home: no airplanes, hotels or going far away.
- title and title_en: a short title in Spanish and English.
- words: up to 8 {es, en} for the less common words used in the story, es written exactly as in the story.
- questions: exactly 3 easy comprehension questions in simple Spanish, each with exactly 3 options, one of them exactly equal to answer.${age6 ? " This learner cannot read yet: every option must be a single emoji (one emoji, nothing else)." : " Options are short Spanish words or phrases."}`;
}

function reportPrompt(learner, stats) {
  return `Write a short weekly note for a parent about this learner's Spanish practice.

LEARNER PROFILE (JSON):
${JSON.stringify(learner)}

THIS WEEK (JSON):
${JSON.stringify(stats)}

- headline: one warm, specific English sentence (20 words or fewer) about the week.
- wins: 2 or 3 short English bullet points about real progress shown in the numbers.
- focus: 1 or 2 short English bullet points about what to practice next, based on the weakest skill, sounds and weak items.
- dinner: exactly 3 short Spanish phrases {es, en} the family can use at dinner this week, at the learner's level, built from weak_items or the current topic.
Never invent numbers that are not in the data.`;
}

// ---------- input hygiene ----------
const str = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
function cleanLearner(l) {
  l = l && typeof l === "object" ? l : {};
  const level = ["k5", "k9", "k11", "adult"].includes(l.level) ? l.level : "k9";
  return {
    name: str(l.name, 30),
    age: typeof l.age === "number" ? l.age : str(String(l.age || ""), 10),
    level,
    interests: arr(l.interests, 6).map((x) => str(x, 40)),
    lessons_done: Number(l.lessons_done) || 0,
    current_topic: str(l.current_topic, 80),
    current_grammar: str(l.current_grammar, 120),
    topics_learned: arr(l.topics_learned, 10).map((x) => str(x, 80)),
    known_words: arr(l.known_words, 80).map((x) => str(x, 40)),
    weak_items: arr(l.weak_items, 15).map((w) => ({ item: str(w && w.item, 80), en: str(w && w.en, 80), kind: str(w && w.kind, 12), misses: Number(w && w.misses) || 0 })),
    strong_items: arr(l.strong_items, 12).map((x) => str(x, 80)),
    skills: arr(l.skills, 5).map((s) => ({ skill: str(s && s.skill, 20), pct: Number(s && s.pct) || 0 })),
    focus: arr(l.focus, 3).map((x) => str(x, 20)),
    mama_corrections: arr(l.mama_corrections, 12).map((c) => ({ wrong: str(c && c.wrong, 160), right: str(c && c.right, 160) })),
    avoid: arr(l.avoid, 25).map((x) => str(x, 160)),
  };
}
function cleanStats(s) {
  s = s && typeof s === "object" ? s : {};
  const n = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
  return {
    minutes: n(s.minutes), minutes_last_week: n(s.minutes_last_week), lessons: n(s.lessons), xp: n(s.xp), streak: n(s.streak),
    words_known: n(s.words_known), stories: n(s.stories),
    skills: arr(s.skills, 6).map((k) => ({ skill: str(k && k.skill, 20), score: n(k && k.score) })),
    sounds: arr(s.sounds, 8).map((k) => ({ sound: str(k && k.sound, 12), score: n(k && k.score) })),
  };
}
function xmlEscape(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }
function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function utf8ToB64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
// Azure returns scores either flat or nested under PronunciationAssessment, depending on the API version.
const pa = (o, k) => (o && o[k] != null ? o[k] : o && o.PronunciationAssessment ? o.PronunciationAssessment[k] : undefined);
function slimAssessment(data) {
  const nb = data && Array.isArray(data.NBest) ? data.NBest[0] : null;
  if (!data || data.RecognitionStatus !== "Success" || !nb) return { status: (data && data.RecognitionStatus) || "NoMatch", pron: 0, accuracy: 0, fluency: 0, completeness: 0, display: "", words: [] };
  const num = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
  return {
    status: "Success",
    display: str(nb.Display || data.DisplayText || "", 300),
    pron: num(pa(nb, "PronScore")), accuracy: num(pa(nb, "AccuracyScore")), fluency: num(pa(nb, "FluencyScore")), completeness: num(pa(nb, "CompletenessScore")),
    words: arr(nb.Words, 40).map((w) => ({
      word: str(w.Word, 40),
      accuracy: num(pa(w, "AccuracyScore")),
      error: str(pa(w, "ErrorType") || "None", 20),
      phonemes: arr(w.Phonemes, 30).map((p) => num(pa(p, "AccuracyScore"))),
    })),
  };
}

function cleanScene(s) {
  s = s && typeof s === "object" ? s : {};
  return { title: str(s.title, 60) || "Conversación", setting: str(s.setting, 300), role: str(s.role, 80) || "a friendly person" };
}

// ---------- Claude call ----------
async function callClaude(env, user, schema, maxTokens, effort) {
  const body = {
    model: env.MODEL || MODEL_DEFAULT,
    max_tokens: maxTokens,
    system: SYSTEM_BASE,
    messages: [{ role: "user", content: user }],
    output_config: { effort, format: { type: "json_schema", schema } },
  };
  let res, data;
  for (let attempt = 0; attempt < 2; attempt++) {
    res = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify(body),
    });
    data = await res.json().catch(() => null);
    if (res.ok || !(res.status === 529 || res.status >= 500)) break;
    await new Promise((r) => setTimeout(r, 800));
  }
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `HTTP ${res.status}`;
    const e = new Error(res.status === 401 ? "bad-api-key" : res.status === 429 ? "rate-limited" : "upstream: " + msg);
    e.status = res.status === 401 ? 500 : 502;
    throw e;
  }
  if (data.stop_reason === "refusal") throw Object.assign(new Error("refused"), { status: 502 });
  if (data.stop_reason === "max_tokens") throw Object.assign(new Error("too-long"), { status: 502 });
  const block = (data.content || []).find((b) => b.type === "text");
  if (!block) throw Object.assign(new Error("no-text"), { status: 502 });
  try { return { json: JSON.parse(block.text), usage: data.usage || null }; }
  catch (e) { throw Object.assign(new Error("bad-json"), { status: 502 }); }
}

// ---------- tiny best-effort rate limit (per Worker instance) ----------
const hits = new Map();
function limited(ip) {
  const now = Date.now(), win = 60000;
  const list = (hits.get(ip) || []).filter((t) => now - t < win);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 500) hits.clear();
  return list.length > RATE_PER_MIN;
}

// ---------- Azure Speech: pronunciation grading and natural voices ----------
// /health asks Azure for a token (free, no quota used) so the app knows the key really works,
// for example after a free account expires. Cached for 10 minutes per Worker instance.
let speechCheck = { at: 0, ok: false, key: "" };
async function speechAlive(env) {
  if (!env.AZURE_SPEECH_KEY || !env.AZURE_SPEECH_REGION) return false;
  const now = Date.now();
  if (speechCheck.key === env.AZURE_SPEECH_KEY && now - speechCheck.at < 600000) return speechCheck.ok;
  const region = String(env.AZURE_SPEECH_REGION).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  let ok = false;
  try {
    const res = await fetch(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, { method: "POST", headers: { "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY, "Content-Length": "0" } });
    ok = res.ok;
  } catch (e) { ok = false; }
  speechCheck = { at: now, ok, key: env.AZURE_SPEECH_KEY };
  return ok;
}
const speechErr = (status) => (status === 401 || status === 403 ? "bad-speech-key" : status === 429 ? "busy" : "speech-upstream " + status);
const speechHits = new Map();
function speechLimited(ip) {
  const now = Date.now();
  const list = (speechHits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  speechHits.set(ip, list);
  if (speechHits.size > 500) speechHits.clear();
  return list.length > SPEECH_RATE_PER_MIN;
}
async function speech(request, env, path, cors) {
  if (!env.AZURE_SPEECH_KEY || !env.AZURE_SPEECH_REGION) return json({ error: "AZURE_SPEECH_KEY or AZURE_SPEECH_REGION is not set on the Worker" }, 501, cors);
  if (speechLimited(request.headers.get("CF-Connecting-IP") || "local")) return json({ error: "slow-down" }, 429, cors);
  const raw = await request.text();
  if (raw.length > MAX_AUDIO_BODY) return json({ error: "request-too-large" }, 413, cors);
  let body;
  try { body = JSON.parse(raw); } catch (e) { return json({ error: "bad-request" }, 400, cors); }
  const region = String(env.AZURE_SPEECH_REGION).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const text = str(body.text, path === "/tts" ? 300 : 160);
  if (!text) return json({ error: "bad-request" }, 400, cors);
  try {
    if (path === "/tts") {
      const voice = VOICES.includes(body.voice) ? body.voice : VOICES[0];
      const rate = body.slow ? "-35%" : "-5%";
      const ssml = `<speak version="1.0" xml:lang="es-MX"><voice name="${voice}"><prosody rate="${rate}">${xmlEscape(text)}</prosody></voice></speak>`;
      const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: "POST",
        headers: { "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "elcamino-tutor" },
        body: ssml,
      });
      if (!res.ok) return json({ error: speechErr(res.status) }, res.status === 429 ? 429 : 502, cors);
      return new Response(res.body, { status: 200, headers: { ...cors, "content-type": "audio/mpeg", "cache-control": "public, max-age=31536000" } });
    }
    if (typeof body.audio !== "string" || body.audio.length < 1000) return json({ error: "no-audio" }, 400, cors);
    let audio;
    try { audio = b64ToBytes(body.audio); } catch (e) { return json({ error: "bad-audio" }, 400, cors); }
    const params = { ReferenceText: text, GradingSystem: "HundredMark", Granularity: "Phoneme", Dimension: "Comprehensive", EnableMiscue: "True" };
    const res = await fetch(`https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=es-MX&format=detailed`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY, "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000", "Pronunciation-Assessment": utf8ToB64(JSON.stringify(params)), Accept: "application/json" },
      body: audio,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return json({ error: speechErr(res.status) }, res.status === 429 ? 429 : 502, cors);
    return json(slimAssessment(data), 200, cors);
  } catch (e) {
    return json({ error: "speech-error" }, 502, cors);
  }
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, "content-type": "application/json" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
    const originOk = allowed.includes(origin);
    const cors = originOk
      ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
      : { Vary: "Origin" };

    if (request.method === "OPTIONS") return new Response(null, { status: originOk ? 204 : 403, headers: cors });
    if (!allowed.length) return json({ error: "ALLOWED_ORIGINS is not set on the Worker" }, 500, cors);
    if (!originOk) return json({ error: "origin-not-allowed" }, 403, cors);

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, model: env.MODEL || MODEL_DEFAULT, key: !!env.ANTHROPIC_API_KEY, speech: await speechAlive(env) }, 200, cors);
    }
    if (request.method === "POST" && (url.pathname === "/pronounce" || url.pathname === "/tts")) return speech(request, env, url.pathname, cors);
    if (request.method !== "POST" || !["/session", "/chat", "/story", "/report"].includes(url.pathname)) return json({ error: "not-found" }, 404, cors);
    if (!env.ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY is not set on the Worker" }, 500, cors);
    if (limited(request.headers.get("CF-Connecting-IP") || "local")) return json({ error: "slow-down" }, 429, cors);

    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: "request-too-large" }, 413, cors);
    let body;
    try { body = JSON.parse(raw); } catch (e) { return json({ error: "bad-request" }, 400, cors); }
    const learner = cleanLearner(body.learner);

    try {
      if (url.pathname === "/session") {
        const count = Math.min(10, Math.max(4, Number(body.count) || 8));
        const { json: out, usage } = await callClaude(env, sessionPrompt(learner, count), SESSION_SCHEMA, 6000, "medium");
        if (!out || !Array.isArray(out.items)) throw Object.assign(new Error("bad-shape"), { status: 502 });
        return json({ coach_note: str(out.coach_note, 200), items: out.items.slice(0, 12), usage }, 200, cors);
      }
      if (url.pathname === "/story") {
        const theme = str(body.theme, 60);
        const { json: out, usage } = await callClaude(env, storyPrompt(learner, theme), STORY_SCHEMA, 5000, "medium");
        if (!out || !Array.isArray(out.pages)) throw Object.assign(new Error("bad-shape"), { status: 502 });
        return json({ ...out, usage }, 200, cors);
      }
      if (url.pathname === "/report") {
        const { json: out, usage } = await callClaude(env, reportPrompt(learner, cleanStats(body.stats)), REPORT_SCHEMA, 2000, "low");
        if (!out || typeof out.headline !== "string") throw Object.assign(new Error("bad-shape"), { status: 502 });
        return json({ ...out, usage }, 200, cors);
      }
      const scene = cleanScene(body.scene);
      const history = arr(body.history, 16).map((h) => ({ who: h && h.who === "kid" ? "kid" : "tutor", es: str(h && h.es, 240) }));
      const said = str(body.said, 240);
      const maxTurns = learner.level === "k5" ? 5 : 8;
      const { json: out, usage } = await callClaude(env, chatPrompt(learner, scene, history, said, maxTurns), CHAT_SCHEMA, 2500, "low");
      if (!out || typeof out.reply_es !== "string") throw Object.assign(new Error("bad-shape"), { status: 502 });
      return json({ ...out, usage }, 200, cors);
    } catch (e) {
      return json({ error: e.message || "tutor-error" }, e.status || 502, cors);
    }
  },
};

