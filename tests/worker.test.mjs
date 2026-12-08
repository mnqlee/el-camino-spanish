// Black-box tests for the tutor Worker, with the Anthropic API simulated.
import worker from "../repo/worker/worker.js";
import { createRequire } from "module";
const { HIDDEN } = createRequire(import.meta.url)("./hidden.cjs");

let pass = 0, fail = 0;
const t = (n, c, x) => { if (c) pass++; else { fail++; console.log("FAIL:", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const ORIGIN = "https://mnqlee.github.io";
const env = { ANTHROPIC_API_KEY: "sk-test", ALLOWED_ORIGINS: "https://mnqlee.github.io" };
let lastCall = null, nextReply = null, calls = 0;
globalThis.fetch = async (url, init) => {
  calls++;
  lastCall = { url, init, body: JSON.parse(init.body) };
  const r = typeof nextReply === "function" ? nextReply(calls) : nextReply;
  return new Response(JSON.stringify(r.body), { status: r.status || 200, headers: { "content-type": "application/json" } });
};
const okText = (obj, extra = {}) => ({ body: { content: [{ type: "thinking", thinking: "..." }, { type: "text", text: JSON.stringify(obj) }], stop_reason: "end_turn", usage: { input_tokens: 900, output_tokens: 700 }, ...extra } });
const req = (path, { method = "POST", body, origin = ORIGIN } = {}) =>
  new Request("https://elcamino-tutor.example.workers.dev" + path, { method, headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) }, body: body ? JSON.stringify(body) : undefined });
const learner = { name: "Milani", age: 11, level: "k11", interests: ["ballet", "theater and musicals"], lessons_done: 12, current_topic: "Food & GUSTAR", weak_items: [{ item: "la manzana", en: "the apple", kind: "word", misses: 3 }], mama_corrections: [{ wrong: "Yo gusto el pan", right: "Me gusta el pan" }], avoid: ["Yo gusto el pan"] };
const session = { coach_note: "Today we practice food words and gustar.", items: [{ kind: "choose", target: "la manzana", prompt: "Which one is 'the apple'?", spanish: "la manzana", english: "the apple", answer: "la manzana", options: ["la manzana", "el pan", "la leche"], hint: "" }] };
const chatOut = { reply_es: "¡Hola! Soy Sofía. ¿Cómo te llamas?", reply_en: "Hi! I'm Sofía. What's your name?", feedback: { status: "great", corrected_es: "", tip_en: "" }, suggestions: ["Me llamo Milani.", "¡Hola!", "Mucho gusto."], new_words: [], done: false };

// ---- CORS and origin ----
let r = await worker.fetch(req("/health", { method: "GET" }), env);
let j = await r.json();
t("health ok from allowed origin", r.status === 200 && j.ok && j.key === true && j.model === "claude-sonnet-5-5", j);
t("CORS echoes the allowed origin", r.headers.get("Access-Control-Allow-Origin") === ORIGIN);
r = await worker.fetch(req("/health", { method: "GET", origin: "https://evil.example" }), env);
t("other websites are refused (403, no CORS header)", r.status === 403 && !r.headers.get("Access-Control-Allow-Origin"));
r = await worker.fetch(req("/session", { body: { learner }, origin: null }), env);
t("requests with no origin are refused", r.status === 403);
r = await worker.fetch(new Request("https://x.workers.dev/session", { method: "OPTIONS", headers: { Origin: ORIGIN } }), env);
t("preflight OK for allowed origin", r.status === 204 && r.headers.get("Access-Control-Allow-Methods").includes("POST"));
r = await worker.fetch(req("/health", { method: "GET" }), { ...env, ALLOWED_ORIGINS: "https://mnqlee.github.io/" });
t("trailing slash in ALLOWED_ORIGINS still works", r.status === 200);
r = await worker.fetch(req("/health", { method: "GET" }), { ANTHROPIC_API_KEY: "k" });
t("missing ALLOWED_ORIGINS gives a clear setup error", r.status === 500 && (await r.json()).error.includes("ALLOWED_ORIGINS"));
r = await worker.fetch(req("/session", { body: { learner } }), { ALLOWED_ORIGINS: ORIGIN });
t("missing API key gives a clear setup error", r.status === 500 && (await r.json()).error.includes("ANTHROPIC_API_KEY"));
r = await worker.fetch(req("/nope", { body: {} }), env);
t("unknown path 404", r.status === 404);

// ---- session request shape ----
nextReply = okText(session);
r = await worker.fetch(req("/session", { body: { learner, count: 8 } }), env);
j = await r.json();
const b = lastCall.body;
t("session returns items + coach note", r.status === 200 && j.items.length === 1 && j.coach_note.startsWith("Today"), j);
t("calls the Messages API with the key", lastCall.url === "https://api.anthropic.com/v1/messages" && lastCall.init.headers["x-api-key"] === "sk-test" && lastCall.init.headers["anthropic-version"] === "2023-06-01");
t("uses Sonnet 5.5 by default", b.model === "claude-sonnet-5-5");
t("structured output: json_schema format", b.output_config.format.type === "json_schema" && !!b.output_config.format.schema.properties.items);
t("session effort medium", b.output_config.effort === "medium");
t("prompt carries weak items and Mamá's corrections", b.messages[0].content.includes("la manzana") && b.messages[0].content.includes("Me gusta el pan"));
t("prompt asks for exactly 8 items and lists allowed kinds", b.messages[0].content.includes("exactly 8 items") && b.messages[0].content.includes("translate"));
t("system prompt forbids trip talk and personal data", /Never bring up trips/.test(b.system) && /addresses, school names/.test(b.system));
t("no hidden words anywhere in the request", !HIDDEN.test(JSON.stringify(b)));
// schema follows structured-output limits: every object closed, all props required, no unsupported keywords
function checkSchema(s, path = "$") {
  const bad = [];
  if (s.type === "object") {
    if (s.additionalProperties !== false) bad.push(path + " additionalProperties");
    const props = Object.keys(s.properties || {});
    if (JSON.stringify([...props].sort()) !== JSON.stringify([...(s.required || [])].sort())) bad.push(path + " required mismatch");
    props.forEach((p) => bad.push(...checkSchema(s.properties[p], path + "." + p)));
  }
  if (s.type === "array") bad.push(...checkSchema(s.items, path + "[]"));
  ["minLength", "maxLength", "minimum", "maximum", "oneOf", "not"].forEach((k) => { if (k in s) bad.push(path + " uses " + k); });
  if ("minItems" in s && ![0, 1].includes(s.minItems)) bad.push(path + " minItems");
  return bad;
}
t("session schema meets structured-output rules", checkSchema(b.output_config.format.schema).length === 0, checkSchema(b.output_config.format.schema));
nextReply = okText(session);
await worker.fetch(req("/session", { body: { learner: { ...learner, level: "k5", age: 6 }, count: 6 } }), env);
t("age-6 prompt: only listen/say with emoji options", lastCall.body.messages[0].content.includes("Allowed kinds for this learner: listen, say") && lastCall.body.messages[0].content.includes("single emoji"));
nextReply = okText(session);
await worker.fetch(req("/session", { body: { learner, count: 99 } }), env);
t("count is capped at 10", lastCall.body.messages[0].content.includes("exactly 10 items"));
nextReply = okText(session);
await worker.fetch(req("/session", { body: { learner: { level: "hacker", name: "x".repeat(500), weak_items: Array(100).fill({ item: "y" }), extra: "ignore me" } } }), env);
const sent = JSON.parse(lastCall.body.messages[0].content.split("LEARNER PROFILE (JSON):\n")[1].split("\n")[0]);
t("learner input is cleaned: level, length caps, list caps, unknown fields dropped", sent.level === "k9" && sent.name.length === 30 && sent.weak_items.length === 15 && !("extra" in sent), sent);

// ---- chat ----
nextReply = okText(chatOut);
r = await worker.fetch(req("/chat", { body: { learner, scene: { title: "Clase de ballet", setting: "Before class", role: "Sofía, a classmate" }, history: [], said: "" } }), env);
j = await r.json();
t("chat opening turn returns reply + 3 suggestions", r.status === 200 && j.reply_es.startsWith("¡Hola!") && j.suggestions.length === 3, j);
t("chat uses low effort for speed", lastCall.body.output_config.effort === "low");
t("chat schema meets structured-output rules", checkSchema(lastCall.body.output_config.format.schema).length === 0, checkSchema(lastCall.body.output_config.format.schema));
t("opening turn tells Claude to start the scene", lastCall.body.messages[0].content.includes("The scene is starting"));
nextReply = okText(chatOut);
await worker.fetch(req("/chat", { body: { learner, scene: { title: "S", setting: "s", role: "r" }, history: [{ who: "tutor", es: "¿Cómo te llamas?" }, { who: "kid", es: "Me llamo Milani" }], said: "yo gusto ballet" } }), env);
const c = lastCall.body.messages[0].content;
t("chat prompt includes history and what was said", c.includes("LEARNER: Me llamo Milani") && c.includes('"yo gusto ballet"'));
const longHist = Array.from({ length: 7 }, (_, i) => [{ who: "tutor", es: "q" + i }, { who: "kid", es: "a" + i }]).flat();
nextReply = okText(chatOut);
await worker.fetch(req("/chat", { body: { learner, scene: {}, history: longHist, said: "adiós" } }), env);
t("8th learner turn tells Claude to wrap up", lastCall.body.messages[0].content.includes("This is the last turn"));

// ---- failures handled cleanly ----
nextReply = { status: 401, body: { error: { message: "invalid x-api-key" } } };
r = await worker.fetch(req("/session", { body: { learner } }), env);
t("bad API key -> clear error", r.status === 500 && (await r.json()).error === "bad-api-key");
calls = 0; nextReply = (n) => (n === 1 ? { status: 529, body: { error: { message: "overloaded" } } } : okText(session));
r = await worker.fetch(req("/session", { body: { learner } }), env);
t("overloaded once -> retried and succeeded", r.status === 200 && calls === 2, calls);
nextReply = { status: 429, body: { error: { message: "rate" } } };
r = await worker.fetch(req("/session", { body: { learner } }), env);
t("rate limited upstream -> 502 rate-limited", r.status === 502 && (await r.json()).error === "rate-limited");
nextReply = okText(session, { stop_reason: "max_tokens" });
r = await worker.fetch(req("/session", { body: { learner } }), env);
t("cut-off answer is rejected, not half-parsed", r.status === 502 && (await r.json()).error === "too-long");
nextReply = okText(session, { stop_reason: "refusal" });
r = await worker.fetch(req("/session", { body: { learner } }), env);
t("refusal handled", r.status === 502 && (await r.json()).error === "refused");
nextReply = { body: { content: [{ type: "text", text: "not json" }], stop_reason: "end_turn" } };
r = await worker.fetch(req("/session", { body: { learner } }), env);
t("non-JSON text rejected", r.status === 502 && (await r.json()).error === "bad-json");
r = await worker.fetch(new Request("https://x.workers.dev/session", { method: "POST", headers: { Origin: ORIGIN }, body: "{not json" }), env);
t("bad request body -> 400", r.status === 400);
r = await worker.fetch(new Request("https://x.workers.dev/chat", { method: "POST", headers: { Origin: ORIGIN }, body: JSON.stringify({ said: "x".repeat(30000) }) }), env);
t("oversized body -> 413", r.status === 413);
nextReply = okText(session);
let limitedSeen = false;
for (let i = 0; i < 40; i++) { const rr = await worker.fetch(new Request("https://x.workers.dev/session", { method: "POST", headers: { Origin: ORIGIN, "CF-Connecting-IP": "9.9.9.9" }, body: JSON.stringify({ learner }) }), env); if (rr.status === 429) { limitedSeen = true; break; } }
t("more than 30 requests a minute from one device -> 429", limitedSeen);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
