import React, { useState, useEffect, useRef, useMemo } from "react";

/* ============================================================
   EL CAMINO v11: AI tutor (personal sessions + Conversa voice
   partner + Mamá review loop), placement test, personal plans,
   daily speaking missions, Duolingo-style streaks.
   Pedagogy: teach-first vocab cards → comprehensible-input
   dialogues → pattern drills (conjugation engine) → sentence
   ladders (Michel Thomas style) → tile builders → role-play
   speaking checkpoints. 4 family profiles, age-adapted.
   ============================================================ */

// ---------------- TTS ----------------
let cachedVoice = null;
function getSpanishVoice() {
  if (cachedVoice) return cachedVoice;
  try {
    const vs = window.speechSynthesis.getVoices();
    cachedVoice =
      vs.find((v) => v.lang === "es-MX") ||
      vs.find((v) => v.lang === "es-US") ||
      vs.find((v) => v.lang === "es-ES") ||
      vs.find((v) => v.lang && v.lang.startsWith("es")) ||
      null;
  } catch (e) {}
  return cachedVoice;
}
function speak(text, rate = 0.88) {
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = getSpanishVoice();
    if (v) u.voice = v;
    u.lang = v ? v.lang : "es-MX";
    u.rate = rate;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}

// ---------------- answer checking ----------------
const stripAccents = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const clean = (s) => s.toLowerCase().replace(/[¿?¡!.,;:'"]/g, "").replace(/\s+/g, " ").trim();
function checkTyped(input, answers) {
  const inC = clean(input), inA = stripAccents(inC);
  for (const a of answers) {
    const aC = clean(a);
    if (inC === aC) return { ok: true, exact: true };
    if (inA === stripAccents(aC)) return { ok: true, exact: false, correct: a };
  }
  return { ok: false };
}
// accept a sentence with or without its leading subject pronoun
function acc(es, extra) {
  const out = [es];
  const noPron = es.replace(/^(Yo|Tú|Él|Ella|Usted|Nosotros|Ellos|Ellas|Ustedes)\s+/i, "");
  if (noPron !== es) out.push(noPron);
  if (extra) out.push(...extra);
  return out;
}

// ---------------- seeded RNG ----------------
function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const shuffle = (rng, arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ============================================================
// CONJUGATION ENGINE, persons: 0 yo · 1 tú · 2 él/ella/usted ·
// 3 nosotros · 4 ellos/ustedes
// ============================================================
const REG = {
  pres: { ar: ["o", "as", "a", "amos", "an"], er: ["o", "es", "e", "emos", "en"], ir: ["o", "es", "e", "imos", "en"] },
  pret: { ar: ["é", "aste", "ó", "amos", "aron"], er: ["í", "iste", "ió", "imos", "ieron"], ir: ["í", "iste", "ió", "imos", "ieron"] },
  imp: { ar: ["aba", "abas", "aba", "ábamos", "aban"], er: ["ía", "ías", "ía", "íamos", "ían"], ir: ["ía", "ías", "ía", "íamos", "ían"] },
  fut: ["é", "ás", "á", "emos", "án"],
  cond: ["ía", "ías", "ía", "íamos", "ían"],
};
const IRR = {
  ser: { pres: ["soy", "eres", "es", "somos", "son"], pret: ["fui", "fuiste", "fue", "fuimos", "fueron"], imp: ["era", "eras", "era", "éramos", "eran"] },
  estar: { pres: ["estoy", "estás", "está", "estamos", "están"], pret: ["estuve", "estuviste", "estuvo", "estuvimos", "estuvieron"] },
  ir: { pres: ["voy", "vas", "va", "vamos", "van"], pret: ["fui", "fuiste", "fue", "fuimos", "fueron"], imp: ["iba", "ibas", "iba", "íbamos", "iban"] },
  tener: { pres: ["tengo", "tienes", "tiene", "tenemos", "tienen"], pret: ["tuve", "tuviste", "tuvo", "tuvimos", "tuvieron"], futStem: "tendr" },
  hacer: { pres: ["hago", "haces", "hace", "hacemos", "hacen"], pret: ["hice", "hiciste", "hizo", "hicimos", "hicieron"], futStem: "har" },
  querer: { pres: ["quiero", "quieres", "quiere", "queremos", "quieren"], pret: ["quise", "quisiste", "quiso", "quisimos", "quisieron"], futStem: "querr" },
  poder: { pres: ["puedo", "puedes", "puede", "podemos", "pueden"], pret: ["pude", "pudiste", "pudo", "pudimos", "pudieron"], futStem: "podr" },
  venir: { pres: ["vengo", "vienes", "viene", "venimos", "vienen"], pret: ["vine", "viniste", "vino", "vinimos", "vinieron"], futStem: "vendr" },
  decir: { pres: ["digo", "dices", "dice", "decimos", "dicen"], pret: ["dije", "dijiste", "dijo", "dijimos", "dijeron"], futStem: "dir" },
  salir: { pres: ["salgo", "sales", "sale", "salimos", "salen"], futStem: "saldr" },
  poner: { pres: ["pongo", "pones", "pone", "ponemos", "ponen"], pret: ["puse", "pusiste", "puso", "pusimos", "pusieron"], futStem: "pondr" },
  ver: { pres: ["veo", "ves", "ve", "vemos", "ven"], pret: ["vi", "viste", "vio", "vimos", "vieron"], imp: ["veía", "veías", "veía", "veíamos", "veían"] },
  dar: { pres: ["doy", "das", "da", "damos", "dan"], pret: ["di", "diste", "dio", "dimos", "dieron"] },
  saber: { pres: ["sé", "sabes", "sabe", "sabemos", "saben"], pret: ["supe", "supiste", "supo", "supimos", "supieron"], futStem: "sabr" },
  leer: { pret: ["leí", "leíste", "leyó", "leímos", "leyeron"] },
  jugar: { pres: ["juego", "juegas", "juega", "jugamos", "juegan"], pret: ["jugué", "jugaste", "jugó", "jugamos", "jugaron"] },
  dormir: { pres: ["duermo", "duermes", "duerme", "dormimos", "duermen"], pret: ["dormí", "dormiste", "durmió", "dormimos", "durmieron"] },
  pensar: { pres: ["pienso", "piensas", "piensa", "pensamos", "piensan"] },
  empezar: { pres: ["empiezo", "empiezas", "empieza", "empezamos", "empiezan"], pret: ["empecé", "empezaste", "empezó", "empezamos", "empezaron"] },
};
function conj(inf, tense, p) {
  const irr = IRR[inf] || {};
  if ((tense === "fut" || tense === "cond") && irr.futStem) return irr.futStem + (tense === "fut" ? REG.fut[p] : REG.cond[p]);
  if (irr[tense]) return irr[tense][p];
  const fam = inf.slice(-2), stem = inf.slice(0, -2);
  if (tense === "fut") return inf + REG.fut[p];
  if (tense === "cond") return inf + REG.cond[p];
  return stem + REG[tense][fam][p];
}

// Verb bank: en = [base, he/she-form, past]; obj = [es object, en object]
const VERBS = {
  hablar: { en: ["speak", "speaks", "spoke"], obj: ["español", "Spanish"] },
  trabajar: { en: ["work", "works", "worked"], obj: ["mucho", "a lot"] },
  estudiar: { en: ["study", "studies", "studied"], obj: ["español", "Spanish"] },
  cocinar: { en: ["cook", "cooks", "cooked"], obj: ["la cena", "dinner"] },
  enseñar: { en: ["teach", "teaches", "taught"], obj: ["una clase", "a class"] },
  caminar: { en: ["walk", "walks", "walked"], obj: ["a la escuela", "to school"] },
  escuchar: { en: ["listen to", "listens to", "listened to"], obj: ["música", "music"] },
  ayudar: { en: ["help", "helps", "helped"], obj: ["en casa", "at home"] },
  comprar: { en: ["buy", "buys", "bought"], obj: ["fruta", "fruit"] },
  jugar: { en: ["play", "plays", "played"], obj: ["en el parque", "in the park"] },
  comer: { en: ["eat", "eats", "ate"], obj: ["la cena", "dinner"] },
  beber: { en: ["drink", "drinks", "drank"], obj: ["agua", "water"] },
  leer: { en: ["read", "reads", "read"], obj: ["la Biblia", "the Bible"] },
  aprender: { en: ["learn", "learns", "learned"], obj: ["mucho", "a lot"] },
  correr: { en: ["run", "runs", "ran"], obj: ["en el parque", "in the park"] },
  vivir: { en: ["live", "lives", "lived"], obj: ["en Japón", "in Japan"] },
  escribir: { en: ["write", "writes", "wrote"], obj: ["una carta", "a letter"] },
  abrir: { en: ["open", "opens", "opened"], obj: ["la puerta", "the door"] },
  tener: { en: ["have", "has", "had"], obj: ["tres hijos", "three kids"] },
  ir: { en: ["go", "goes", "went"], obj: ["a la iglesia", "to church"] },
  hacer: { en: ["do", "does", "did"], obj: ["la tarea", "the homework"] },
  querer: { en: ["want", "wants", "wanted"], obj: ["aprender", "to learn"] },
  poder: { en: ["can", "can", "could"], obj: ["ayudar", "help"] },
  venir: { en: ["come", "comes", "came"], obj: ["a casa", "home"] },
  decir: { en: ["say", "says", "said"], obj: ["la verdad", "the truth"] },
  salir: { en: ["leave", "leaves", "left"], obj: ["temprano", "early"] },
  poner: { en: ["put", "puts", "put"], obj: ["la mesa", "the table"] },
  ver: { en: ["see", "sees", "saw"], obj: ["una película", "a movie"] },
  dar: { en: ["give", "gives", "gave"], obj: ["gracias", "thanks"] },
  saber: { en: ["know", "knows", "knew"], obj: ["la respuesta", "the answer"] },
  ser: { en: ["be", "is", "was"], obj: ["", ""] },
  estar: { en: ["be", "is", "was"], obj: ["", ""] },
  dormir: { en: ["sleep", "sleeps", "slept"], obj: ["ocho horas", "eight hours"] },
  viajar: { en: ["travel", "travels", "traveled"], obj: ["a México", "to Mexico"] },
  visitar: { en: ["visit", "visits", "visited"], obj: ["a la abuela", "grandma"] },
};
const SUBJ = [
  { es: ["Yo"], en: ["I"], p: 0 },
  { es: ["Tú"], en: ["You"], p: 1 },
  { es: ["Él", "Ella", "Mi esposa", "Papá"], en: ["He", "She", "My wife", "Dad"], p: 2 },
  { es: ["Nosotros"], en: ["We"], p: 3 },
  { es: ["Ellos", "Mis hijos"], en: ["They", "My kids"], p: 4 },
];
const TENSE_PREFIX = { pret: ["Ayer", "Yesterday"], imp: ["Antes", "Before"], fut: ["Mañana", "Tomorrow"] };
function glossVerb(inf, tense, p) {
  const v = VERBS[inf];
  if (tense === "pres") return p === 2 ? v.en[1] : v.en[0];
  if (tense === "pret") return v.en[2];
  if (tense === "imp") return "used to " + v.en[0];
  if (tense === "fut") return "will " + v.en[0];
  if (tense === "cond") return "would " + v.en[0];
  return v.en[0];
}

// ============================================================
// WORD BANK, [es, en, emoji?, k5?]
// ============================================================
const W = (es, en, emoji, k5) => ({ es, en, emoji: emoji || "", k5: !!k5 });
const THEMES = {
  greetings: [W("hola", "hello", "👋", 1), W("adiós", "goodbye", "👋", 1), W("buenos días", "good morning", "🌅", 1), W("buenas tardes", "good afternoon", "☀️", 1), W("buenas noches", "good night", "🌙", 1), W("gracias", "thank you", "🙏", 1), W("por favor", "please", "", 1), W("de nada", "you're welcome", "", 1), W("mucho gusto", "nice to meet you"), W("¿cómo estás?", "how are you?", "", 1), W("bien", "fine / well", "", 1), W("mal", "bad / not well", "", 1), W("perdón", "sorry"), W("hasta luego", "see you later"), W("bienvenido", "welcome"), W("igualmente", "likewise")],
  family: [W("la familia", "the family", "👨‍👩‍👧‍👦", 1), W("la mamá", "the mom", "👩", 1), W("el papá", "the dad", "👨", 1), W("el hijo", "the son", "👦", 1), W("la hija", "the daughter", "👧", 1), W("el hermano", "the brother", "", 1), W("la hermana", "the sister", "", 1), W("el esposo", "the husband"), W("la esposa", "the wife"), W("el abuelo", "the grandfather", "👴", 1), W("la abuela", "the grandmother", "👵", 1), W("el tío", "the uncle"), W("la tía", "the aunt"), W("el primo", "the cousin"), W("el bebé", "the baby", "👶", 1), W("el amigo", "the friend", "", 1)],
  adjectives: [W("grande", "big", "", 1), W("pequeño", "small", "", 1), W("alto", "tall", "", 1), W("bajo", "short (height)"), W("bueno", "good", "", 1), W("malo", "bad", "", 1), W("feliz", "happy", "😊", 1), W("triste", "sad", "😢", 1), W("cansado", "tired", "😴", 1), W("fuerte", "strong", "💪", 1), W("inteligente", "smart", "", 1), W("trabajador", "hardworking"), W("nuevo", "new"), W("viejo", "old"), W("bonito", "pretty", "", 1), W("rápido", "fast", "⚡", 1), W("enojado", "angry", "😠", 1), W("enfermo", "sick", "🤒", 1)],
  food: [W("el agua", "the water", "💧", 1), W("el pan", "the bread", "🍞", 1), W("la leche", "the milk", "🥛", 1), W("el café", "the coffee", "☕"), W("la manzana", "the apple", "🍎", 1), W("el pollo", "the chicken", "🍗", 1), W("el arroz", "the rice", "🍚", 1), W("la carne", "the meat", "🥩", 1), W("el pescado", "the fish", "🐟", 1), W("el huevo", "the egg", "🥚", 1), W("el queso", "the cheese", "🧀", 1), W("la fruta", "the fruit", "🍇", 1), W("la sopa", "the soup", "🍲", 1), W("el desayuno", "the breakfast", "", 1), W("el almuerzo", "the lunch"), W("la cena", "the dinner", "", 1), W("delicioso", "delicious", "😋", 1), W("tengo hambre", "I'm hungry", "", 1), W("tengo sed", "I'm thirsty", "", 1)],
  house: [W("la casa", "the house", "🏠", 1), W("la cocina", "the kitchen", "", 1), W("el baño", "the bathroom", "🚿", 1), W("el cuarto", "the bedroom", "🛏", 1), W("la mesa", "the table", "", 1), W("la silla", "the chair", "🪑", 1), W("la puerta", "the door", "🚪", 1), W("la ventana", "the window", "", 1), W("la cama", "the bed", "🛏", 1), W("el libro", "the book", "📖", 1), W("el teléfono", "the phone", "📱"), W("el perro", "the dog", "🐶", 1), W("el gato", "the cat", "🐱", 1), W("el juguete", "the toy", "🧸", 1), W("la llave", "the key", "🔑", 1), W("el jardín", "the yard / garden", "🌳", 1)],
  school: [W("la escuela", "the school", "🏫", 1), W("el maestro", "the teacher", "", 1), W("la clase", "the class", "", 1), W("el estudiante", "the student"), W("el lápiz", "the pencil", "✏️", 1), W("el papel", "the paper", "📄", 1), W("la tarea", "the homework", "📝", 1), W("la pregunta", "the question", "❓", 1), W("la respuesta", "the answer", "", 1), W("el trabajo", "the work / job", "💼"), W("la palabra", "the word"), W("el número", "the number", "🔢", 1), W("el color", "the color", "🎨", 1), W("el ejemplo", "the example"), W("el nombre", "the name", "", 1), W("el idioma", "the language")],
  places: [W("la ciudad", "the city", "🏙"), W("la calle", "the street", "", 1), W("la tienda", "the store", "🏪", 1), W("el parque", "the park", "🌳", 1), W("la iglesia", "the church", "⛪", 1), W("la playa", "the beach", "🏖", 1), W("el restaurante", "the restaurant", "🍽"), W("el mercado", "the market", "", 1), W("el hospital", "the hospital", "🏥"), W("el carro", "the car", "🚗", 1), W("el autobús", "the bus", "🚌", 1), W("el avión", "the airplane", "✈️", 1), W("la izquierda", "the left", "⬅️", 1), W("la derecha", "the right", "➡️", 1), W("cerca", "near", "", 1), W("lejos", "far", "", 1)],
  calendar: [W("uno", "one (1)", "", 1), W("dos", "two (2)", "", 1), W("tres", "three (3)", "", 1), W("cinco", "five (5)", "", 1), W("diez", "ten (10)", "", 1), W("veinte", "twenty (20)"), W("cincuenta", "fifty (50)"), W("cien", "one hundred (100)"), W("el lunes", "Monday", "", 1), W("el viernes", "Friday", "", 1), W("el domingo", "Sunday", "", 1), W("la semana", "the week", "", 1), W("hoy", "today", "", 1), W("mañana", "tomorrow", "", 1), W("ayer", "yesterday", "", 1), W("ahora", "now", "", 1)],
  weather: [W("hace sol", "it's sunny", "☀️", 1), W("hace frío", "it's cold", "🥶", 1), W("hace calor", "it's hot", "🥵", 1), W("llueve", "it's raining", "🌧", 1), W("nieva", "it's snowing", "❄️", 1), W("está nublado", "it's cloudy", "☁️", 1), W("el tiempo", "the weather"), W("la hora", "the time / hour", "🕐", 1), W("la mañana", "the morning", "🌅", 1), W("la tarde", "the afternoon", "", 1), W("la noche", "the night", "🌙", 1), W("temprano", "early"), W("tarde", "late"), W("y media", "half past (:30)")],
  routine: [W("me levanto", "I get up", "⏰", 1), W("me ducho", "I shower", "🚿", 1), W("me visto", "I get dressed", "👕", 1), W("me cepillo los dientes", "I brush my teeth", "🪥", 1), W("me acuesto", "I go to bed", "🛏", 1), W("me despierto", "I wake up", "", 1), W("me lavo las manos", "I wash my hands", "🧼", 1), W("la rutina", "the routine"), W("la ropa", "the clothes", "👕", 1), W("los zapatos", "the shoes", "👟", 1), W("la camisa", "the shirt", "", 1), W("los pantalones", "the pants", "👖", 1)],
  travel: [W("el viaje", "the trip", "🧳"), W("el dinero", "the money", "💵", 1), W("el precio", "the price", "🏷"), W("barato", "cheap"), W("caro", "expensive"), W("la cuenta", "the bill / check"), W("el menú", "the menu", "📋", 1), W("la mesa para dos", "a table for two"), W("quisiera", "I would like"), W("¿cuánto cuesta?", "how much does it cost?", "", 1), W("el boleto", "the ticket", "🎫"), W("la maleta", "the suitcase", "🧳", 1), W("el hotel", "the hotel", "🏨", 1), W("el pasaporte", "the passport", "🛂")],
};

// ============================================================
// CURRICULUM, 3 months × 6 topics × 5 days = 90 days
// Per topic: rule, kid line, dialogue (+2 comprehension qs),
// 2 sentence ladders, 3 tile builds, hand items, phrases, speaks
// ============================================================
const MC = (q, opts, a, note) => ({ t: "mc", q, opts, a, note });
const FILL = (q, a, say, alt, hint) => ({ t: "fill", q, a, say, alt, hint });
const TYPE = (q, a, say, alt) => ({ t: "type", q, a, say, alt });
const SPK = (en, es, coach) => ({ t: "speak", en, es, coach });
const PHR = (es, en, blank) => ({ es, en, blank });
const L = (en, es, extra) => ({ en, es, a: acc(es, extra) });
const B = (es, en) => ({ es, en });
const D = (sp, es, en) => ({ sp, es, en });

const MONTHS = [
{
  name: "Month 1 · Fundamentos",
  color: "#1B3A6B",
  topics: [
  {
    title: "Greetings & first words",
    theme: "greetings",
    rule: { title: "Your survival kit", points: [
      "Greetings track the clock: buenos días (morning), buenas tardes (afternoon), buenas noches (evening/night).",
      "The handshake script: Hola → ¿Cómo estás? → Bien, gracias, ¿y tú? → Mucho gusto → Igualmente.",
      "Me llamo… = my name is (literally 'I call myself'). ¿Cómo te llamas? = what's your name?",
      "¿ and ¡ open questions and exclamations, Spanish warns you they're coming." ] },
    kid: "Superhero manners! 🦸 Hola = hello. Gracias = thank you. Por favor = please.",
    dialogue: { title: "En la puerta (At the door)", ctx: "A new neighbor knocks.",
      roles: ["Lee", "Vecina"],
      lines: [
        D(0, "¡Hola! Buenas tardes.", "Hello! Good afternoon."),
        D(1, "¡Buenas tardes! Me llamo Carmen. ¿Y usted?", "Good afternoon! My name is Carmen. And you?"),
        D(0, "Me llamo Lee. Mucho gusto.", "My name is Lee. Nice to meet you."),
        D(1, "Igualmente. ¿Cómo está usted?", "Likewise. How are you?"),
        D(0, "Muy bien, gracias. ¿Y usted?", "Very well, thanks. And you?"),
        D(1, "Bien, gracias. ¡Hasta luego!", "Fine, thanks. See you later!"),
      ],
      qs: [
        MC("In the dialogue, what is the neighbor's name?", ["Lee", "Carmen", "María"], 1),
        MC("How does Lee reply to '¿Cómo está usted?'", ["Me llamo Lee", "Muy bien, gracias", "Hasta luego"], 1),
      ] },
    ladders: [
      [ L("Good morning", "Buenos días"), L("Good morning, how are you?", "Buenos días, ¿cómo estás?", ["buenos días cómo estás"]), L("Good morning, how are you? My name is Lee.", "Buenos días, ¿cómo estás? Me llamo Lee.", ["buenos días cómo estás me llamo lee"]) ],
      [ L("Thank you", "Gracias"), L("Thank you very much", "Muchas gracias"), L("Thank you very much, see you later!", "Muchas gracias, ¡hasta luego!", ["muchas gracias hasta luego"]) ],
    ],
    builds: [ B("Me llamo Lee", "My name is Lee"), B("Mucho gusto, ¿cómo estás?", "Nice to meet you, how are you?"), B("Buenas noches, hasta mañana", "Good night, see you tomorrow") ],
    items: [
      MC('How do you say "good morning"?', ["Buenas noches", "Buenos días", "Buenas tardes"], 1),
      MC("Someone says '¿Cómo estás?', you reply:", ["Me llamo Lee", "Bien, gracias, ¿y tú?", "Adiós"], 1),
      MC("Someone says 'Mucho gusto.' You reply:", ["Igualmente", "Por favor", "Mal"], 0),
      FILL("Me ___ Lee. (My name is Lee)", ["llamo"], "Me llamo Lee", ["llamo", "llamas", "llama"]),
      MC("'¿Cómo te llamas?' means:", ["How are you?", "What's your name?", "Where are you from?"], 1),
    ],
    phr: [ PHR("Buenos días, ¿cómo estás?", "Good morning, how are you?", "cómo"), PHR("Muchas gracias, hasta luego", "Thank you very much, see you later", "gracias"), PHR("Bienvenido a nuestra casa", "Welcome to our house", "casa") ],
    speaks: [ SPK("Hello! Good afternoon! My name is… Nice to meet you!", "¡Hola! ¡Buenas tardes! Me llamo… ¡Mucho gusto!", "Full introduction, everyone around the table with their own name."), SPK("How are you? Very well, thank you. And you?", "¿Cómo estás? Muy bien, gracias. ¿Y tú?") ],
  },
  {
    title: "Pronouns & SER",
    theme: "family",
    gram: { tense: "pres", verbs: ["ser"] },
    rule: { title: "Who's who + the identity verb", points: [
      "yo, tú, él, ella, usted, nosotros, ellos, ustedes. Spanish usually DROPS them, the verb ending already says who.",
      "SER (to be): soy, eres, es, somos, son.",
      "SER = identity, origin, profession, traits: Soy Lee. Soy instructor. Soy de Estados Unidos. Ella es inteligente.",
      "usted = respectful 'you' (sir/ma'am) and borrows the él/ella form: usted es." ] },
    kid: "SOY = I am! Soy fuerte 💪, soy rápido ⚡. Say who you ARE.",
    dialogue: { title: "¿Quién es? (Who is it?)", ctx: "Showing a family photo to a friend.",
      roles: ["Ana", "Lee"],
      lines: [
        D(0, "¿Quién es ella?", "Who is she?"),
        D(1, "Ella es mi esposa. Es de México.", "She is my wife. She is from Mexico."),
        D(0, "¿Y ellos son tus hijos?", "And are they your kids?"),
        D(1, "Sí, son mis tres hijos.", "Yes, they are my three kids."),
        D(0, "¡Es una familia muy bonita!", "It's a very pretty family!"),
        D(1, "Gracias. Somos muy felices.", "Thank you. We are very happy."),
      ],
      qs: [
        MC("Where is Lee's wife from?", ["Japan", "Mexico", "The United States"], 1),
        MC("'Somos muy felices' means:", ["They are very happy", "We are very happy", "I am very happy"], 1),
      ] },
    ladders: [
      [ L("I am Lee", "Soy Lee", ["yo soy lee"]), L("I am Lee and I am an instructor", "Soy Lee y soy instructor"), L("I am Lee, I am an instructor and I am from the United States", "Soy Lee, soy instructor y soy de Estados Unidos") ],
      [ L("She is my wife", "Ella es mi esposa"), L("She is my wife and she is smart", "Ella es mi esposa y es inteligente"), L("She is my wife, she is smart and we are a family", "Ella es mi esposa, es inteligente y somos una familia") ],
    ],
    builds: [ B("Ella es mi esposa", "She is my wife"), B("Somos una familia grande", "We are a big family"), B("Ellos son mis hijos", "They are my kids") ],
    items: [
      MC("Talking about your mom, which pronoun?", ["él", "ella", "tú"], 1),
      MC("You + your family = ?", ["ellos", "nosotros", "ustedes"], 1),
      FILL("Yo ___ estudiante. (ser)", ["soy"], "Yo soy estudiante", ["soy", "eres", "es"]),
      FILL("Nosotros ___ una familia. (ser)", ["somos"], "Somos una familia", ["somos", "son", "soy"]),
      MC("The respectful 'you' is:", ["tú", "usted", "ella"], 1),
    ],
    phr: [ PHR("Soy de Estados Unidos", "I am from the United States", "soy"), PHR("Ella es mi esposa", "She is my wife", "es"), PHR("Somos una familia grande", "We are a big family", "somos") ],
    speaks: [ SPK("I am… I am from the United States. We are a family.", "Soy… Soy de Estados Unidos. Somos una familia.", "SER three ways: name, origin, group."), SPK("He is my brother. She is my sister. They are my friends.", "Él es mi hermano. Ella es mi hermana. Ellos son mis amigos.") ],
  },
  {
    title: "Nouns, gender & HAY",
    theme: "house",
    rule: { title: "Every noun is EL or LA", points: [
      "-o → usually masculine (el libro); -a → usually feminine (la casa). Rebels: el día, la mano.",
      "A/an = un / una. Plurals: vowel + s (casas), consonant + es (profesores); los / las.",
      "HAY = there is AND there are, one magic word: Hay un perro. Hay tres sillas. ¿Hay…? = Is there…?",
      "Learn every noun WITH its article, el/la is part of the word." ] },
    kid: "Boy-words and girl-words! EL perro 🐶, LA casa 🏠. HAY = there is: ¡Hay un gato en mi cama!",
    dialogue: { title: "La casa nueva (The new house)", ctx: "Touring the family's new house.",
      roles: ["Hijo", "Mamá"],
      lines: [
        D(0, "¡La casa es grande! ¿Hay un jardín?", "The house is big! Is there a yard?"),
        D(1, "Sí, hay un jardín bonito.", "Yes, there is a pretty yard."),
        D(0, "¿Dónde está mi cuarto?", "Where is my bedroom?"),
        D(1, "Tu cuarto está al lado del baño.", "Your room is next to the bathroom."),
        D(0, "¡Hay una ventana grande! ¿Y el perro?", "There's a big window! And the dog?"),
        D(1, "El perro está en la cocina, como siempre.", "The dog is in the kitchen, as always."),
      ],
      qs: [
        MC("Is there a yard?", ["Yes, a pretty one", "No", "It doesn't say"], 0),
        MC("Where is the dog?", ["In the yard", "In the kitchen", "In the bedroom"], 1),
      ] },
    ladders: [
      [ L("There is a dog", "Hay un perro"), L("There is a dog in the house", "Hay un perro en la casa"), L("There is a dog and a cat in the house", "Hay un perro y un gato en la casa") ],
      [ L("The kitchen", "La cocina"), L("The kitchen is big", "La cocina es grande"), L("The kitchen is big and there is a table", "La cocina es grande y hay una mesa") ],
    ],
    builds: [ B("Hay un gato en la cama", "There is a cat on the bed"), B("La puerta de la casa es grande", "The door of the house is big"), B("Hay tres libros en la mesa", "There are three books on the table") ],
    items: [
      MC("___ casa", ["el", "la"], 1),
      MC("___ libro", ["el", "la"], 0),
      MC("___ día, rebel alert!", ["el", "la"], 0, "Ends in -a but masculine: el día."),
      MC("___ mano, rebel alert!", ["el", "la"], 1, "Ends in -o but feminine: la mano."),
      MC("Plural of 'el profesor':", ["los profesors", "los profesores", "las profesores"], 1),
      FILL("___ tres sillas en la cocina. (There are)", ["hay"], "Hay tres sillas en la cocina", ["hay", "es", "están"]),
    ],
    phr: [ PHR("Hay mucha comida en la mesa", "There is a lot of food on the table", "hay"), PHR("El perro está en el jardín", "The dog is in the yard", "jardín"), PHR("Una silla y una mesa", "A chair and a table", "una") ],
    speaks: [ SPK("In my house there is a kitchen, three bedrooms and a yard.", "En mi casa hay una cocina, tres cuartos y un jardín.", "Walk the house and narrate it for real."), SPK("The house, the door, a dog, a table.", "La casa, la puerta, un perro, una mesa.") ],
  },
  {
    title: "ESTAR: feelings & location",
    theme: "adjectives",
    gram: { tense: "pres", verbs: ["estar"] },
    rule: { title: "The how-and-where verb (vs SER)", points: [
      "ESTAR: estoy, estás, está, estamos, están.",
      "Feelings & conditions: Estoy cansado. Estoy feliz. Location, ALWAYS estar: Estoy en Japón.",
      "SER = what it IS (identity/traits). ESTAR = how/where it is (state/place). Soy feliz = happy person. Estoy feliz = happy right now.",
      "Adjectives agree: niño cansado / niña cansada / niños cansados." ] },
    kid: "ESTOY = how I feel + where I am! Estoy feliz 😊. Estoy en casa 🏠.",
    dialogue: { title: "¿Cómo están? (How is everyone?)", ctx: "Papá comes home from work.",
      roles: ["Papá", "Hija"],
      lines: [
        D(0, "¡Hola! ¿Cómo están todos?", "Hi! How is everyone?"),
        D(1, "¡Papá! Estamos bien. Mamá está en la cocina.", "Dad! We're fine. Mom is in the kitchen."),
        D(0, "¿Y tu hermano? ¿Dónde está?", "And your brother? Where is he?"),
        D(1, "Está en su cuarto. Está cansado.", "He's in his room. He's tired."),
        D(0, "Yo también estoy cansado, pero estoy feliz.", "I'm tired too, but I'm happy."),
        D(1, "¡Y la cena está deliciosa!", "And dinner is delicious!"),
      ],
      qs: [
        MC("Where is Mom?", ["In her room", "In the kitchen", "In the yard"], 1),
        MC("How does Papá feel?", ["Tired but happy", "Angry", "Sick"], 0),
      ] },
    ladders: [
      [ L("I am tired", "Estoy cansado", ["estoy cansada"]), L("I am tired but I am happy", "Estoy cansado pero estoy feliz", ["estoy cansada pero estoy feliz"]), L("I am tired but I am happy because I am at home", "Estoy cansado pero estoy feliz porque estoy en casa", ["estoy cansada pero estoy feliz porque estoy en casa"]) ],
      [ L("Where is mom?", "¿Dónde está mamá?", ["dónde está mamá"]), L("Where is mom? She is in the kitchen", "¿Dónde está mamá? Está en la cocina"), L("Where is mom? She is in the kitchen with grandma", "¿Dónde está mamá? Está en la cocina con la abuela") ],
    ],
    builds: [ B("Estoy feliz porque estoy en casa", "I am happy because I am at home"), B("El gato está debajo de la mesa", "The cat is under the table"), B("Los niños están cansados", "The kids are tired") ],
    items: [
      FILL("Yo ___ en casa. (estar)", ["estoy"], "Estoy en casa", ["estoy", "estás", "está"]),
      FILL("¿Cómo ___ tú?", ["estás", "estas"], "¿Cómo estás?", ["estás", "estoy", "están"]),
      MC("I'm a teacher → Yo ___ maestro.", ["soy", "estoy"], 0),
      MC("I'm in class → Yo ___ en la clase.", ["soy", "estoy"], 1),
      MC("The church is near → La iglesia ___ cerca.", ["es", "está"], 1, "Location = estar, always."),
      MC("La niña está enojad___.", ["o", "a"], 1, "Agreement: la niña enojada."),
    ],
    phr: [ PHR("Estoy muy cansado hoy", "I am very tired today", "estoy"), PHR("La comida está deliciosa", "The food is delicious", "está"), PHR("Estamos en el parque", "We are at the park", "estamos") ],
    speaks: [ SPK("I am happy. I am at home. The dog is in the yard.", "Estoy feliz. Estoy en casa. El perro está en el jardín."), SPK("I am a student. I am smart. I am at school and I am happy.", "Soy estudiante. Soy inteligente. Estoy en la escuela y estoy feliz.", "Two SERs, two ESTARs, feel the switch.") ],
  },
  {
    title: "Present tense: -AR verbs",
    theme: "school",
    gram: { tense: "pres", verbs: ["hablar", "trabajar", "estudiar", "cocinar", "enseñar", "caminar", "escuchar", "ayudar", "comprar"] },
    rule: { title: "The -AR machine", points: [
      "Chop -ar, add: -o, -as, -a, -amos, -an. hablar → hablo, hablas, habla, hablamos, hablan.",
      "The ending IS the pronoun: hablo can only mean I speak.",
      "One pattern unlocks hundreds of verbs: trabajar, estudiar, cocinar, caminar, escuchar, ayudar, comprar…",
      "Spanish present covers English 'do' too: ¿Hablas español? = Do you speak Spanish?" ] },
    kid: "Verb magic 🪄: hablO = I speak, hablAS = you speak. Change the tail, change the person!",
    dialogue: { title: "Un día ocupado (A busy day)", ctx: "Two friends talk about the week.",
      roles: ["Marco", "Lee"],
      lines: [
        D(0, "¿Trabajas mucho esta semana?", "Are you working a lot this week?"),
        D(1, "Sí, trabajo todos los días. Enseño una clase.", "Yes, I work every day. I teach a class."),
        D(0, "¿Y estudias español también?", "And do you study Spanish too?"),
        D(1, "Sí, estudiamos juntos en familia.", "Yes, we study together as a family."),
        D(0, "¡Qué bien! ¿Quién cocina en tu casa?", "How nice! Who cooks at your house?"),
        D(1, "Mi esposa cocina, y los niños ayudan.", "My wife cooks, and the kids help."),
      ],
      qs: [
        MC("What does Lee teach?", ["Spanish", "A class", "Music"], 1),
        MC("Who helps at Lee's house?", ["The kids", "The neighbor", "Nobody"], 0),
      ] },
    ladders: [
      [ L("I speak", "Hablo", ["yo hablo"]), L("I speak Spanish", "Hablo español", ["yo hablo español"]), L("I speak Spanish with my wife every day", "Hablo español con mi esposa todos los días") ],
      [ L("We study", "Estudiamos", ["nosotros estudiamos"]), L("We study together", "Estudiamos juntos"), L("We study together as a family at night", "Estudiamos juntos en familia por la noche") ],
    ],
    builds: [ B("Mi esposa cocina la cena", "My wife cooks dinner"), B("Los niños ayudan en casa", "The kids help at home"), B("Escucho música en el carro", "I listen to music in the car") ],
    items: [
      FILL("Yo ___ español. (hablar)", ["hablo"], "Yo hablo español", ["hablo", "hablas", "habla"]),
      FILL("Mamá ___ la cena. (cocinar)", ["cocina"], "Mamá cocina la cena", ["cocina", "cocino", "cocinan"]),
      FILL("Nosotros ___ juntos. (estudiar)", ["estudiamos"], "Estudiamos juntos", ["estudiamos", "estudian", "estudio"]),
      MC("¿___ español? (Do YOU speak…?)", ["Hablas", "Hablo", "Habla"], 0),
      MC("Los niños ___ en el parque. (jugar)", ["juega", "juegan", "jugamos"], 1),
    ],
    phr: [ PHR("Trabajo todos los días", "I work every day", "trabajo"), PHR("Mis hijos estudian en casa", "My kids study at home", "estudian"), PHR("Caminamos a la tienda", "We walk to the store", "caminamos") ],
    speaks: [ SPK("I speak Spanish. I work a lot. My wife cooks and the kids help.", "Hablo español. Trabajo mucho. Mi esposa cocina y los niños ayudan."), SPK("Do you speak English? Do you study every day?", "¿Hablas inglés? ¿Estudias todos los días?", "Ask a family member and wait for a real answer.") ],
  },
  {
    title: "Present tense: -ER / -IR verbs",
    theme: "food",
    gram: { tense: "pres", verbs: ["comer", "beber", "leer", "aprender", "correr", "vivir", "escribir", "abrir"] },
    rule: { title: "Two more machines", points: [
      "-ER: -o, -es, -e, -emos, -en → como, comes, come, comemos, comen.",
      "-IR: identical except 'we' = -imos → vivo, vives, vive, vivImos, viven.",
      "Workhorses: comer, beber, leer, aprender, correr / vivir, escribir, abrir.",
      "yo is ALWAYS -o in the present, every verb family." ] },
    kid: "COMO = I eat 🍎, BEBO = I drink 🥛, VIVO = I live 🏠. The -O tail means ME!",
    dialogue: { title: "El desayuno (Breakfast)", ctx: "Saturday morning at the table.",
      roles: ["Mamá", "Hijo"],
      lines: [
        D(0, "¿Qué comes, mi amor?", "What are you eating, sweetheart?"),
        D(1, "Como pan con huevo. Y bebo leche.", "I'm eating bread with egg. And I'm drinking milk."),
        D(0, "¿Tu papá come también?", "Is your dad eating too?"),
        D(1, "No, papá lee la Biblia y bebe café.", "No, dad is reading the Bible and drinking coffee."),
        D(0, "Aprendemos mucho español en el desayuno.", "We learn a lot of Spanish at breakfast."),
        D(1, "¡Sí! Vivimos en Japón pero hablamos español.", "Yes! We live in Japan but we speak Spanish."),
      ],
      qs: [
        MC("What is the son drinking?", ["Coffee", "Milk", "Water"], 1),
        MC("What is dad doing?", ["Eating bread", "Reading the Bible and drinking coffee", "Sleeping"], 1),
      ] },
    ladders: [
      [ L("I eat", "Como", ["yo como"]), L("I eat bread", "Como pan"), L("I eat bread and I drink milk every morning", "Como pan y bebo leche todas las mañanas") ],
      [ L("We live", "Vivimos", ["nosotros vivimos"]), L("We live in Japan", "Vivimos en Japón"), L("We live in Japan but we speak Spanish", "Vivimos en Japón pero hablamos español") ],
    ],
    builds: [ B("Leo la Biblia por la mañana", "I read the Bible in the morning"), B("Mi hija escribe una carta", "My daughter writes a letter"), B("Los niños aprenden mucho", "The kids learn a lot") ],
    items: [
      FILL("Nosotros ___ en Japón. (vivir)", ["vivimos"], "Vivimos en Japón", ["vivimos", "viven", "vive"]),
      FILL("Yo ___ la Biblia. (leer)", ["leo"], "Leo la Biblia", ["leo", "lees", "lee"]),
      MC("They learn a lot →", ["Aprenden mucho", "Aprendemos mucho", "Aprende mucho"], 0),
      FILL("Mi hijo ___ agua. (beber)", ["bebe"], "Mi hijo bebe agua", ["bebe", "bebo", "beben"]),
      MC("'We write' →", ["escribemos", "escribimos", "escriben"], 1, "-IR 'we' = -imos: escribimos."),
    ],
    phr: [ PHR("Como fruta todos los días", "I eat fruit every day", "como"), PHR("Bebemos agua con la cena", "We drink water with dinner", "bebemos"), PHR("Mi hija escribe una carta", "My daughter writes a letter", "escribe") ],
    speaks: [ SPK("I eat breakfast. I drink coffee. I read the Bible in the morning.", "Como el desayuno. Bebo café. Leo la Biblia por la mañana."), SPK("We live in Japan. We learn Spanish. We eat dinner together.", "Vivimos en Japón. Aprendemos español. Comemos la cena juntos.", "Month 1 graduation, the present tense is yours.") ],
  },
  ],
},
{
  name: "Month 2 · Mi mundo",
  color: "#2E6B4F",
  topics: [
  {
    title: "Big irregulars: tener · ir · querer · hacer",
    theme: "family",
    gram: { tense: "pres", verbs: ["tener", "ir", "querer", "hacer", "poder", "venir", "salir", "ver", "saber"] },
    rule: { title: "The heavy hitters", points: [
      "tengo, tienes, tiene, tenemos, tienen → Tengo tres hijos. Tengo hambre (I'm hungry, Spanish HAS hunger, age, thirst).",
      "voy, vas, va, vamos, van → Voy al trabajo. IR A + verb = going to: Voy a estudiar.",
      "quiero + verb = want to: Quiero aprender. puedo + verb = can: Puedo ayudar.",
      "Go-verbs (irregular yo): hago, tengo, vengo, salgo, pongo. Plus veo (see) and sé (know)." ] },
    kid: "TENGO = I have, VOY = I go, QUIERO = I want! ¡Quiero jugar! 🎮 ¡Puedo correr! 🏃",
    dialogue: { title: "Los planes (The plans)", ctx: "Planning Saturday as a family.",
      roles: ["Papá", "Hija"],
      lines: [
        D(0, "¿Qué quieres hacer el sábado?", "What do you want to do on Saturday?"),
        D(1, "¡Quiero ir al parque! ¿Podemos?", "I want to go to the park! Can we?"),
        D(0, "Sí, podemos. Vamos por la mañana.", "Yes, we can. We'll go in the morning."),
        D(1, "¿Viene mamá también?", "Is mom coming too?"),
        D(0, "Claro. Tenemos toda la mañana.", "Of course. We have the whole morning."),
        D(1, "¡Y después quiero ver una película!", "And afterward I want to watch a movie!"),
      ],
      qs: [
        MC("Where does the daughter want to go?", ["The beach", "The park", "The store"], 1),
        MC("'¿Podemos?' means:", ["Do we want?", "Can we?", "Do we go?"], 1),
      ] },
    ladders: [
      [ L("I want", "Quiero", ["yo quiero"]), L("I want to go", "Quiero ir"), L("I want to go to the park with my kids", "Quiero ir al parque con mis hijos") ],
      [ L("I have", "Tengo", ["yo tengo"]), L("I have three kids", "Tengo tres hijos"), L("I have three kids and I want to speak Spanish with them", "Tengo tres hijos y quiero hablar español con ellos") ],
    ],
    builds: [ B("Vamos a la iglesia el domingo", "We go to church on Sunday"), B("Quiero aprender español", "I want to learn Spanish"), B("Tengo hambre y quiero comer", "I'm hungry and I want to eat") ],
    items: [
      FILL("Yo ___ tres hijos. (tener)", ["tengo"], "Tengo tres hijos", ["tengo", "tienes", "tiene"]),
      FILL("Nosotros ___ a la escuela. (ir)", ["vamos"], "Vamos a la escuela", ["vamos", "van", "voy"]),
      MC("'I am going to eat' (ir a + verb) =", ["Voy a comer", "Voy comer", "Como a ir"], 0),
      FILL("Yo ___ ayudar. (poder)", ["puedo"], "Puedo ayudar", ["puedo", "puede", "podemos"]),
      MC("I'm hungry →", ["Soy hambre", "Tengo hambre", "Estoy hambre"], 1, "Spanish HAS hunger: tengo hambre."),
      MC("a + el = ?", ["a el", "al", "del"], 1),
    ],
    phr: [ PHR("Voy al trabajo temprano", "I go to work early", "voy"), PHR("¿Qué quieres hacer hoy?", "What do you want to do today?", "quieres"), PHR("Salgo de casa a las siete", "I leave the house at seven", "salgo") ],
    speaks: [ SPK("I have a family. I want to learn. I can practice every day.", "Tengo una familia. Quiero aprender. Puedo practicar todos los días."), SPK("What do you want to do? Do you want to go to the park?", "¿Qué quieres hacer? ¿Quieres ir al parque?", "Ask a kid, they must answer in Spanish.") ],
  },
  {
    title: "Questions, NO & connectors",
    theme: "places",
    rule: { title: "Ask anything, join everything", points: [
      "Negation: 'no' before the verb. No hablo inglés. No tengo dinero.",
      "¿Qué? what · ¿Dónde? where · ¿Cuándo? when · ¿Quién? who · ¿Por qué? why · ¿Cuánto? how much · ¿Cómo? how.",
      "¿Dónde está…? = Where is…? Your #1 daily question.",
      "Glue: y (and), pero (but), o (or), porque (because), también (also). siempre / nunca / a veces = always / never / sometimes." ] },
    kid: "Question keys 🔑: ¿DÓNDE está el gato? ¿QUÉ es esto? And say NO: ¡No quiero! 🙅",
    dialogue: { title: "¿Dónde están las llaves? (Where are the keys?)", ctx: "Everyone is late; the keys are missing.",
      roles: ["Papá", "Mamá"],
      lines: [
        D(0, "¿Dónde están las llaves del carro?", "Where are the car keys?"),
        D(1, "No sé. ¿No están en la mesa?", "I don't know. Aren't they on the table?"),
        D(0, "No, no están aquí. ¿Quién tiene las llaves?", "No, they're not here. Who has the keys?"),
        D(1, "¡Pregunta a los niños! Ellos siempre juegan con todo.", "Ask the kids! They always play with everything."),
        D(0, "¿Por qué siempre es así?", "Why is it always like this?"),
        D(1, "Porque tenemos tres hijos, mi amor. ¡Mira! Están en la puerta.", "Because we have three kids, my love. Look! They're on the door."),
      ],
      qs: [
        MC("What is lost?", ["The phone", "The car keys", "The dog"], 1),
        MC("Where were the keys?", ["On the table", "On the door", "In the car"], 1),
      ] },
    ladders: [
      [ L("Where is…?", "¿Dónde está…?", ["dónde está"]), L("Where is the store?", "¿Dónde está la tienda?", ["dónde está la tienda"]), L("Excuse me, where is the store? Is it near?", "Disculpe, ¿dónde está la tienda? ¿Está cerca?", ["disculpe dónde está la tienda está cerca"]) ],
      [ L("I don't speak", "No hablo"), L("I don't speak much Spanish", "No hablo mucho español"), L("I don't speak much Spanish, but I learn every day", "No hablo mucho español, pero aprendo todos los días") ],
    ],
    builds: [ B("¿Por qué estudias español?", "Why do you study Spanish?"), B("No tengo tiempo hoy", "I don't have time today"), B("A veces comemos pizza los viernes", "Sometimes we eat pizza on Fridays") ],
    items: [
      MC("¿___ está el baño?", ["Dónde", "Cuándo", "Quién"], 0),
      MC("¿___ cuesta? (How much?)", ["Cómo", "Cuánto", "Cuándo"], 1),
      TYPE('Make it negative: "Tengo tarea"', ["no tengo tarea", "yo no tengo tarea"], "No tengo tarea", ["No tengo tarea", "Tengo no tarea", "No tarea tengo"]),
      FILL("Estudio ___ quiero hablar con mamá. (because)", ["porque"], "Estudio porque quiero hablar con mamá", ["porque", "por qué", "pero"]),
      MC("'Never' =", ["siempre", "nunca", "también"], 1),
      MC("I want to play BUT I have homework →", ["y", "pero", "o"], 1),
    ],
    phr: [ PHR("¿Cuándo comemos?", "When do we eat?", "cuándo"), PHR("Siempre leo por la mañana", "I always read in the morning", "siempre"), PHR("No sé la respuesta", "I don't know the answer", "no sé") ],
    speaks: [ SPK("Where is the park? Who is he? Why? Because I want to know!", "¿Dónde está el parque? ¿Quién es él? ¿Por qué? ¡Porque quiero saber!"), SPK("I work a lot, but I always eat dinner with my family.", "Trabajo mucho, pero siempre ceno con mi familia.") ],
  },
  {
    title: "Family, MY/YOUR & descriptions",
    theme: "adjectives",
    rule: { title: "Possessives + adjective agreement", points: [
      "mi/mis (my), tu/tus (your), su/sus (his/her/their), nuestro/a (our), agree with the THING owned: mis hijos, nuestra casa.",
      "Adjectives go AFTER the noun and agree: el niño alto, la niña alta, los niños altos.",
      "-e and consonant adjectives skip gender: inteligente, fuerte, feliz.",
      "muy = very. Mi esposa es muy inteligente." ] },
    kid: "MI = my! Mi mamá, mi perro, MIS juguetes. Describe them: ¡Mi papá es FUERTE! 💪",
    dialogue: { title: "La foto de familia (The family photo)", ctx: "Showing photos to a friend.",
      roles: ["Rosa", "Lee"],
      lines: [
        D(0, "¡Qué bonita foto! ¿Es tu familia?", "What a pretty photo! Is it your family?"),
        D(1, "Sí. Mi esposa, mis tres hijos y nuestro perro.", "Yes. My wife, my three kids, and our dog."),
        D(0, "Tu hija es muy alta. ¿Cuántos años tiene?", "Your daughter is very tall. How old is she?"),
        D(1, "Tiene once años. Es muy inteligente.", "She's eleven. She's very smart."),
        D(0, "¿Y el pequeño?", "And the little one?"),
        D(1, "Tiene cinco años. Es rápido y muy feliz.", "He's five. He's fast and very happy."),
      ],
      qs: [
        MC("How old is the daughter?", ["Nine", "Eleven", "Five"], 1),
        MC("How is the little one described?", ["Tall and smart", "Fast and happy", "Tired and hungry"], 1),
      ] },
    ladders: [
      [ L("My wife", "Mi esposa"), L("My wife is smart", "Mi esposa es inteligente"), L("My wife is smart and my kids are strong", "Mi esposa es inteligente y mis hijos son fuertes") ],
      [ L("How old are you?", "¿Cuántos años tienes?", ["cuántos años tienes"]), L("How old are you? I am nine years old", "¿Cuántos años tienes? Tengo nueve años"), L("How old are you? I am nine years old and my brother is five", "¿Cuántos años tienes? Tengo nueve años y mi hermano tiene cinco") ],
    ],
    builds: [ B("Mi hermana es muy inteligente", "My sister is very smart"), B("Nuestra casa es grande", "Our house is big"), B("Mis hijos son fuertes y felices", "My kids are strong and happy") ],
    items: [
      FILL("___ esposa habla español. (MY)", ["mi"], "Mi esposa habla español", ["mi", "mis", "tu"]),
      FILL("___ hijos estudian en casa. (MY, plural)", ["mis"], "Mis hijos estudian en casa", ["mis", "mi", "sus"]),
      MC("'Our family' =", ["mi familia", "nuestra familia", "su familia"], 1),
      MC("A tall girl →", ["una niña alto", "una niña alta", "un niña alta"], 1),
      MC("The smart kids →", ["los niños inteligentes", "los niños inteligente", "las niños inteligentes"], 0),
      FILL("Tengo nueve ___. (I am nine years old)", ["años", "anos"], "Tengo nueve años", ["años", "días", "hijos"]),
    ],
    phr: [ PHR("Mi abuela es muy buena", "My grandmother is very kind", "buena"), PHR("Tengo dos hermanas y un hermano", "I have two sisters and one brother", "hermanas"), PHR("Nuestro perro es rápido", "Our dog is fast", "nuestro") ],
    speaks: [ SPK("This is my family: my dad, my mom, my brothers and my sister.", "Esta es mi familia: mi papá, mi mamá, mis hermanos y mi hermana."), SPK("My dad is tall and strong. My mom is smart and pretty.", "Mi papá es alto y fuerte. Mi mamá es inteligente y bonita.", "Compliments count double at dinner.") ],
  },
  {
    title: "Food & GUSTAR",
    theme: "food",
    rule: { title: "The backwards verb", points: [
      "Spanish says 'X pleases me': Me gusta el pan = I like bread.",
      "me / te / le / nos / les + gusta, I / you / he-she / we / they like.",
      "Plural thing → gustaN: Me gustan las manzanas. Verb after → gusta: Me gusta cocinar.",
      "encantar = to love things: ¡Me encanta el café! ¿Te gusta…? = instant conversation." ] },
    kid: "ME GUSTA = I like it! 🍕 Me gusta la pizza. Me gustaN las manzanas (many → gustaN).",
    dialogue: { title: "En la cocina (In the kitchen)", ctx: "Deciding what to cook tonight.",
      roles: ["Mamá", "Hijo"],
      lines: [
        D(0, "¿Qué quieres para la cena? ¿Te gusta el pescado?", "What do you want for dinner? Do you like fish?"),
        D(1, "No, no me gusta el pescado. ¡Me gusta el pollo!", "No, I don't like fish. I like chicken!"),
        D(0, "Bueno. ¿Pollo con arroz o con frijoles?", "Okay. Chicken with rice or with beans?"),
        D(1, "¡Con arroz! Y a papá le encanta el arroz también.", "With rice! And dad loves rice too."),
        D(0, "Es verdad. Nos gusta comer juntos.", "That's true. We like eating together."),
        D(1, "¡Me encanta tu comida, mamá!", "I love your food, mom!"),
      ],
      qs: [
        MC("Does the son like fish?", ["Yes", "No, he likes chicken", "He loves it"], 1),
        MC("'Nos gusta comer juntos' means:", ["We like eating together", "They like eating together", "I like eating alone"], 0),
      ] },
    ladders: [
      [ L("I like", "Me gusta"), L("I like coffee", "Me gusta el café"), L("I like coffee in the morning and water with dinner", "Me gusta el café por la mañana y el agua con la cena") ],
      [ L("Do you like…?", "¿Te gusta…?", ["te gusta"]), L("Do you like chicken?", "¿Te gusta el pollo?", ["te gusta el pollo"]), L("Do you like chicken with rice or with beans?", "¿Te gusta el pollo con arroz o con frijoles?", ["te gusta el pollo con arroz o con frijoles"]) ],
    ],
    builds: [ B("Me gusta el pollo con arroz", "I like chicken with rice"), B("No me gusta el pescado", "I don't like fish"), B("Nos gusta comer juntos", "We like eating together") ],
    items: [
      MC("I like cheese →", ["Yo gusto el queso", "Me gusta el queso", "Me gustan el queso"], 1),
      MC("I like apples (plural!) →", ["Me gusta las manzanas", "Me gustan las manzanas"], 1),
      FILL("¿___ gusta la sopa? (Do YOU like…)", ["te"], "¿Te gusta la sopa?", ["te", "me", "le"]),
      MC("She loves rice →", ["Le encanta el arroz", "Me encanta el arroz", "Se encanta el arroz"], 0),
      FILL("Nos gusta ___. (We like to cook)", ["cocinar"], "Nos gusta cocinar", ["cocinar", "cocinamos", "cocina"]),
    ],
    phr: [ PHR("Me encanta la comida de mamá", "I love mom's food", "encanta"), PHR("Tengo hambre, quiero comer", "I'm hungry, I want to eat", "hambre"), PHR("El desayuno está delicioso", "Breakfast is delicious", "delicioso") ],
    speaks: [ SPK("I like chicken and rice, but I don't like fish.", "Me gusta el pollo con arroz, pero no me gusta el pescado."), SPK("Do you like apples? Do you like to cook?", "¿Te gustan las manzanas? ¿Te gusta cocinar?", "Survey the whole table, everyone answers in Spanish.") ],
  },
  {
    title: "Time, numbers & weather",
    theme: "weather",
    rule: { title: "Clock, count & sky", points: [
      "¿Qué hora es? → Es la una (1:00) / Son las tres (3:00) / y media (:30) / y cuarto (:15). de la mañana / tarde / noche = AM / PM.",
      "1-10: uno dos tres cuatro cinco seis siete ocho nueve diez. Tens: veinte, treinta… cien. 31 = treinta y uno.",
      "Weather uses HACER: hace sol / frío / calor. But: llueve, nieva, está nublado.",
      "Days, lowercase: lunes…domingo. los domingos = on Sundays." ] },
    kid: "Be the weather reporter! ☀️ ¿Qué tiempo hace? ¡Hace sol! And count everything: uno, dos, tres…",
    dialogue: { title: "¿Qué hora es? (What time is it?)", ctx: "A school-morning scramble.",
      roles: ["Mamá", "Hija"],
      lines: [
        D(0, "¡Buenos días! ¿Qué hora es?", "Good morning! What time is it?"),
        D(1, "Son las siete y media, mamá.", "It's seven thirty, mom."),
        D(0, "¡Ay no! La escuela empieza a las ocho.", "Oh no! School starts at eight."),
        D(1, "¿Qué tiempo hace hoy?", "What's the weather today?"),
        D(0, "Hace frío y llueve. Necesitas tu chaqueta.", "It's cold and raining. You need your jacket."),
        D(1, "Está bien. ¡Vamos, tenemos treinta minutos!", "Okay. Let's go, we have thirty minutes!"),
      ],
      qs: [
        MC("What time is it in the dialogue?", ["8:00", "7:30", "7:15"], 1),
        MC("What's the weather?", ["Sunny and hot", "Cold and raining", "Snowing"], 1),
      ] },
    ladders: [
      [ L("It's three o'clock", "Son las tres"), L("It's three thirty", "Son las tres y media"), L("It's three thirty in the afternoon", "Son las tres y media de la tarde") ],
      [ L("It's sunny", "Hace sol"), L("It's sunny and hot today", "Hace sol y hace calor hoy"), L("It's sunny and hot today, we're going to the beach", "Hace sol y hace calor hoy, vamos a la playa") ],
    ],
    builds: [ B("Son las diez y media de la noche", "It's ten thirty at night"), B("Hace frío y llueve hoy", "It's cold and raining today"), B("Vamos a la iglesia los domingos", "We go to church on Sundays") ],
    items: [
      MC("It's 2:00 →", ["Es las dos", "Son las dos"], 1),
      MC("It's 1:00 (one is special) →", ["Son la una", "Es la una"], 1),
      FILL("Son las diez y ___ de la noche. (10:30 PM)", ["media"], "Son las diez y media de la noche", ["media", "cuarto", "menos"]),
      MC("It's cold →", ["Hace frío", "Está frío", "Es frío"], 0),
      MC("50 =", ["quince", "cincuenta", "cien"], 1),
      MC("31 =", ["treinta uno", "treinta y uno", "tres y uno"], 1),
    ],
    phr: [ PHR("Hace mucho calor hoy", "It is very hot today", "calor"), PHR("La clase empieza a las ocho", "The class starts at eight", "empieza"), PHR("Hoy es viernes", "Today is Friday", "viernes") ],
    speaks: [ SPK("What time is it? It's seven thirty in the morning.", "¿Qué hora es? Son las siete y media de la mañana."), SPK("What's the weather? It's sunny and hot. We have thirty minutes!", "¿Qué tiempo hace? Hace sol y hace calor. ¡Tenemos treinta minutos!", "New family job: morning weather report, en español.") ],
  },
  {
    title: "Formal Spanish & daily routine",
    theme: "routine",
    rule: { title: "Tú vs usted + the mirror verbs", points: [
      "TÚ = family, friends, kids. USTED = elders, strangers, superiors, it takes the él/ella form: ¿Cómo está usted? Usted habla.",
      "Politeness kit: Disculpe (excuse me), Quisiera… (I would like…), ¿Puede ayudarme? (Can you help me?), Con permiso.",
      "Reflexives carry a mirror pronoun (me, te, se, nos, se): me levanto, te levantas, se levanta…",
      "Routine chain: me despierto → me levanto → me ducho → me visto → me cepillo los dientes → me acuesto." ] },
    kid: "Your morning in Spanish! ME LEVANTO ⏰ → ME VISTO 👕 → ME CEPILLO LOS DIENTES 🪥. Act it out!",
    dialogue: { title: "En la oficina (At the office)", ctx: "Lee greets a senior colleague, formal register.",
      roles: ["Lee", "Sr. García"],
      lines: [
        D(0, "Buenos días, señor García. ¿Cómo está usted?", "Good morning, Mr. García. How are you?"),
        D(1, "Muy bien, gracias. ¿Y usted? ¿Cómo está su familia?", "Very well, thanks. And you? How is your family?"),
        D(0, "Todos bien, gracias. Disculpe, ¿puede ayudarme con una pregunta?", "All well, thanks. Excuse me, can you help me with a question?"),
        D(1, "Claro que sí. Dígame.", "Of course. Tell me."),
        D(0, "Quisiera empezar la clase más temprano. ¿Es posible?", "I would like to start the class earlier. Is it possible?"),
        D(1, "Sí, es posible. Hable con la oficina mañana.", "Yes, it's possible. Speak with the office tomorrow."),
      ],
      qs: [
        MC("Why is Lee using 'usted' here?", ["It's his son", "It's a senior colleague, formal respect", "It's his wife"], 1),
        MC("What does Lee want?", ["To end the class", "To start the class earlier", "A day off"], 1),
      ] },
    ladders: [
      [ L("Excuse me", "Disculpe"), L("Excuse me, can you help me?", "Disculpe, ¿puede ayudarme?", ["disculpe puede ayudarme"]), L("Excuse me sir, can you help me with a question?", "Disculpe señor, ¿puede ayudarme con una pregunta?", ["disculpe señor puede ayudarme con una pregunta"]) ],
      [ L("I get up", "Me levanto"), L("I get up at six", "Me levanto a las seis"), L("I get up at six and I shower before work", "Me levanto a las seis y me ducho antes del trabajo") ],
    ],
    builds: [ B("Me levanto a las seis de la mañana", "I get up at six in the morning"), B("¿Cómo está usted, señor?", "How are you, sir?"), B("Los niños se acuestan a las ocho", "The kids go to bed at eight") ],
    items: [
      MC("Talking to your kids, you use…", ["usted", "tú"], 1),
      MC("Talking to your wife's grandmother, you use…", ["usted", "tú"], 0),
      MC("Formal 'How are you?' →", ["¿Cómo estás?", "¿Cómo está usted?", "¿Cómo eres?"], 1),
      FILL("Yo ___ levanto a las seis. (mirror pronoun)", ["me"], "Me levanto a las seis", ["me", "te", "se"]),
      FILL("Mi hijo ___ acuesta a las ocho.", ["se"], "Mi hijo se acuesta a las ocho", ["se", "me", "nos"]),
      MC("I would like a coffee (politest) →", ["Quiero un café", "Me gustaría un café… quisiera un café", "Dame café"], 1),
    ],
    phr: [ PHR("Me cepillo los dientes por la noche", "I brush my teeth at night", "me cepillo"), PHR("Quisiera agua, por favor", "I would like water, please", "quisiera"), PHR("Nos despertamos temprano", "We wake up early", "nos despertamos") ],
    speaks: [ SPK("I wake up, I get up, I shower, I get dressed and I eat breakfast.", "Me despierto, me levanto, me ducho, me visto y como el desayuno.", "Narrate tomorrow's 0600 live."), SPK("Excuse me ma'am, I would like water, please. Thank you very much.", "Disculpe señora, quisiera agua, por favor. Muchas gracias.", "Month 2 graduation, casual AND formal registers online.") ],
  },
  ],
},
{
  name: "Month 3 · Contar historias",
  color: "#7A2E3F",
  topics: [
  {
    title: "Preterite: regular past",
    theme: "school",
    gram: { tense: "pret", verbs: ["hablar", "trabajar", "estudiar", "cocinar", "caminar", "ayudar", "comprar", "comer", "beber", "aprender", "correr", "vivir", "escribir", "abrir"] },
    rule: { title: "What you DID", points: [
      "-AR: -é, -aste, -ó, -amos, -aron → hablé, hablaste, habló, hablamos, hablaron.",
      "-ER/-IR share one set: -í, -iste, -ió, -imos, -ieron → comí, comiste, comió…",
      "ACCENTS CHANGE MEANING: hablo = I speak. habló = he/she spoke.",
      "Markers: ayer, anoche, la semana pasada. Watch: leyó/leyeron (leer), jugué (jugar), empecé (empezar)." ] },
    kid: "Past power! ⚡ JUGUÉ = I played, COMÍ = I ate. Ayer jugué y comí pizza. What did YOU do?",
    dialogue: { title: "Ayer (Yesterday)", ctx: "Catching up after a busy day.",
      roles: ["Mamá", "Papá"],
      lines: [
        D(0, "¿Cómo trabajaste ayer?", "How did work go yesterday?"),
        D(1, "Trabajé mucho. Enseñé dos clases y hablé con los estudiantes.", "I worked a lot. I taught two classes and spoke with the students."),
        D(0, "Los niños estudiaron toda la mañana. Y comimos con la abuela.", "The kids studied all morning. And we ate with grandma."),
        D(1, "¡Qué bien! ¿Qué comieron?", "How nice! What did you eat?"),
        D(0, "Comimos pollo con arroz. Después caminamos al parque.", "We ate chicken with rice. Then we walked to the park."),
        D(1, "Y anoche los niños escribieron cartas para la abuela.", "And last night the kids wrote letters for grandma."),
      ],
      qs: [
        MC("How many classes did Papá teach?", ["One", "Two", "Three"], 1),
        MC("What did the family do after eating?", ["Slept", "Walked to the park", "Watched a movie"], 1),
      ] },
    ladders: [
      [ L("I worked", "Trabajé", ["yo trabajé"]), L("Yesterday I worked a lot", "Ayer trabajé mucho"), L("Yesterday I worked a lot and I spoke with my students", "Ayer trabajé mucho y hablé con mis estudiantes") ],
      [ L("We ate", "Comimos"), L("We ate chicken last night", "Comimos pollo anoche"), L("We ate chicken last night and then we walked to the park", "Comimos pollo anoche y después caminamos al parque") ],
    ],
    builds: [ B("Ayer estudié español", "Yesterday I studied Spanish"), B("Los niños escribieron cartas", "The kids wrote letters"), B("Anoche comimos con la abuela", "Last night we ate with grandma") ],
    items: [
      FILL("Ayer yo ___ con mi maestra. (hablar)", ["hablé", "hable"], "Ayer hablé con mi maestra", ["hablé", "habló", "hablo"]),
      MC("'habló' means:", ["I speak", "he/she spoke", "I spoke"], 1, "The accent moves it a day back and a person over."),
      FILL("Anoche yo ___ mucho. (comer)", ["comí", "comi"], "Anoche comí mucho", ["comí", "comió", "como"]),
      MC("I played (jugar, careful!) →", ["jugé", "jugué", "jugó"], 1, "g → gu before é: jugué."),
      MC("She read the Bible (leer) →", ["leió", "leyó", "leí"], 1, "i → y between vowels: leyó."),
      FILL("Nosotros ___ al parque. (caminar)", ["caminamos"], "Caminamos al parque", ["caminamos", "caminaron", "caminé"]),
    ],
    phr: [ PHR("Compré fruta en el mercado", "I bought fruit at the market", "compré"), PHR("Aprendimos mucho la semana pasada", "We learned a lot last week", "aprendimos"), PHR("Mi hija escribió una carta", "My daughter wrote a letter", "escribió") ],
    speaks: [ SPK("Yesterday I worked, I studied and I helped at home.", "Ayer trabajé, estudié y ayudé en casa."), SPK("Last night we ate dinner, I read a book and I wrote a letter.", "Anoche comimos la cena, leí un libro y escribí una carta.") ],
  },
  {
    title: "Irregular preterite",
    theme: "places",
    gram: { tense: "pret", verbs: ["ir", "tener", "hacer", "estar", "poder", "venir", "decir", "poner", "ver", "dar"] },
    rule: { title: "The rebels of the past", points: [
      "fui (went/was), tuve (had), hice (did), estuve (was), pude (could), vine (came), dije (said), puse (put), vi (saw), di (gave).",
      "ir and ser SHARE the same past: fui, fuiste, fue, fuimos, fueron, context decides.",
      "No accents on the short ones: fui, vi, di.",
      "¿Qué hiciste ayer? = What did you do yesterday?, the best dinner question in Spanish." ] },
    kid: "FUI = I went! Ayer FUI al parque 🌳. HICE = I made/did. ¿Qué HICISTE hoy?",
    dialogue: { title: "El fin de semana (The weekend)", ctx: "Monday morning, what did everyone do?",
      roles: ["Amiga", "Lee"],
      lines: [
        D(0, "¿Qué hiciste el fin de semana?", "What did you do over the weekend?"),
        D(1, "El sábado fuimos a la playa. Los niños vieron peces.", "On Saturday we went to the beach. The kids saw fish."),
        D(0, "¡Qué divertido! ¿Y el domingo?", "How fun! And Sunday?"),
        D(1, "Fuimos a la iglesia y después tuvimos un almuerzo grande.", "We went to church and then we had a big lunch."),
        D(0, "¿Pudiste descansar?", "Were you able to rest?"),
        D(1, "Un poco. Por la noche hice la tarea con mis hijos.", "A little. At night I did homework with my kids."),
      ],
      qs: [
        MC("Where did the family go on Saturday?", ["The park", "The beach", "The market"], 1),
        MC("What did Lee do Sunday night?", ["Watched a movie", "Did homework with the kids", "Went running"], 1),
      ] },
    ladders: [
      [ L("I went", "Fui", ["yo fui"]), L("I went to work", "Fui al trabajo"), L("Yesterday I went to work and I had a difficult class", "Ayer fui al trabajo y tuve una clase difícil") ],
      [ L("What did you do?", "¿Qué hiciste?", ["qué hiciste"]), L("What did you do yesterday?", "¿Qué hiciste ayer?", ["qué hiciste ayer"]), L("What did you do yesterday? I saw a movie with my family", "¿Qué hiciste ayer? Vi una película con mi familia", ["qué hiciste ayer vi una película con mi familia"]) ],
    ],
    builds: [ B("Ayer fui a la iglesia", "Yesterday I went to church"), B("Tuvimos un día muy bueno", "We had a very good day"), B("Los niños vieron una película", "The kids saw a movie") ],
    items: [
      FILL("Ayer ___ a la playa. (ir, I went)", ["fui"], "Ayer fui a la playa", ["fui", "fue", "voy"]),
      FILL("¿Qué ___ tú ayer? (hacer)", ["hiciste"], "¿Qué hiciste ayer?", ["hiciste", "hice", "hizo"]),
      MC("She had a class →", ["Tuvo una clase", "Tuve una clase", "Tenió una clase"], 0),
      MC("I saw a movie →", ["Ví una película", "Vi una película", "Veí una película"], 1, "vi, short, no accent."),
      FILL("Mamá ___ la mesa. (poner, set/put)", ["puso"], "Mamá puso la mesa", ["puso", "puse", "pone"]),
      MC("They came home late →", ["Vinieron a casa tarde", "Vinimos a casa tarde", "Venieron a casa tarde"], 0),
    ],
    phr: [ PHR("Estuve en el trabajo todo el día", "I was at work all day", "estuve"), PHR("Fuimos a la playa el sábado", "We went to the beach on Saturday", "fuimos"), PHR("No pude dormir anoche", "I couldn't sleep last night", "pude") ],
    speaks: [ SPK("Yesterday I went to work, I had a class and I came home late.", "Ayer fui al trabajo, tuve una clase y vine a casa tarde."), SPK("What did you do today? Tell me!", "¿Qué hiciste hoy? ¡Dime!", "Tonight's dinner question, everyone answers in past tense.") ],
  },
  {
    title: "Imperfect: the story-past",
    theme: "family",
    gram: { tense: "imp", verbs: ["hablar", "vivir", "comer", "jugar", "trabajar", "leer", "tener", "estudiar"] },
    rule: { title: "'Used to' & background scenes", points: [
      "-AR: -aba, -abas, -aba, -ábamos, -aban. -ER/-IR: -ía, -ías, -ía, -íamos, -ían.",
      "Only 3 irregulars in the entire language: era (ser), iba (ir), veía (ver).",
      "Habits & background: Cuando era niño, jugaba todos los días. había = there was/were.",
      "Preterite = snapshot event. Imperfect = background video. Llovía cuando llegué. (It was raining when I arrived.)" ] },
    kid: "Story mode 🎬: CUANDO ERA BEBÉ… (when I was a baby…). Ask papá: ¿Qué hacías de niño?",
    dialogue: { title: "Cuando era niño (When I was a boy)", ctx: "Papá tells a bedtime story about his childhood.",
      roles: ["Hijo", "Papá"],
      lines: [
        D(0, "Papá, ¿dónde vivías cuando eras niño?", "Dad, where did you live when you were a boy?"),
        D(1, "Vivía en Estados Unidos, en una casa pequeña.", "I lived in the United States, in a small house."),
        D(0, "¿Qué hacías todos los días?", "What did you do every day?"),
        D(1, "Jugaba afuera con mis amigos y leía muchos libros.", "I played outside with my friends and read lots of books."),
        D(0, "¿Y tenías un perro?", "And did you have a dog?"),
        D(1, "Sí, tenía un perro grande. Íbamos al río todos los veranos.", "Yes, I had a big dog. We went to the river every summer."),
      ],
      qs: [
        MC("Where did Papá live as a boy?", ["Japan", "The United States", "Mexico"], 1),
        MC("What did Papá and his dog do every summer?", ["Went to the river", "Went to school", "Slept all day"], 0),
      ] },
    ladders: [
      [ L("When I was a boy", "Cuando era niño", ["cuando era niña"]), L("When I was a boy, I lived in Texas", "Cuando era niño, vivía en Texas"), L("When I was a boy, I lived in Texas and I played every day", "Cuando era niño, vivía en Texas y jugaba todos los días") ],
      [ L("It was raining", "Llovía"), L("It was raining when I arrived", "Llovía cuando llegué"), L("It was raining when I arrived, but I was happy", "Llovía cuando llegué, pero estaba feliz") ],
    ],
    builds: [ B("Cuando era niño jugaba mucho", "When I was a boy I played a lot"), B("Mi abuela cocinaba los domingos", "My grandma used to cook on Sundays"), B("Había muchos niños en la calle", "There were many kids in the street") ],
    items: [
      FILL("Cuando yo ___ niño, jugaba mucho. (ser)", ["era"], "Cuando era niño, jugaba mucho", ["era", "fui", "soy"]),
      FILL("Antes nosotros ___ en Estados Unidos. (vivir)", ["vivíamos", "viviamos"], "Antes vivíamos en Estados Unidos", ["vivíamos", "vivimos", "viven"]),
      MC("Grandma used to cook every Sunday (habit) →", ["Mi abuela cocinaba los domingos", "Mi abuela cocinó los domingos"], 0),
      MC("'Yesterday I called grandma' (one event) →", ["Llamé a la abuela", "Llamaba a la abuela"], 0),
      MC("It was raining WHEN I arrived →", ["Llovía cuando llegué", "Llovió cuando llegaba"], 0, "Background (imperfect) + event (preterite)."),
      MC("'There were many kids' →", ["Hubo muchos niños", "Había muchos niños"], 1),
    ],
    phr: [ PHR("Íbamos a la playa cada verano", "We used to go to the beach every summer", "íbamos"), PHR("Mi papá trabajaba mucho", "My dad used to work a lot", "trabajaba"), PHR("Leía muchos libros de niño", "I read many books as a kid", "leía") ],
    speaks: [ SPK("When I was young, I lived in the United States and I played sports.", "Cuando era joven, vivía en Estados Unidos y practicaba deportes."), SPK("When I was young, I lived in the US. One day, I went to Japan.", "Cuando era joven, vivía en Estados Unidos. Un día, fui a Japón.", "Background + event = a real story. Tell yours at dinner.") ],
  },
  {
    title: "Future & ME GUSTARÍA",
    theme: "travel",
    gram: { tense: "fut", verbs: ["hablar", "comer", "vivir", "estudiar", "viajar", "tener", "hacer", "poder", "venir", "salir"] },
    rule: { title: "Two futures + the dream mood", points: [
      "Near future: IR A + verb → Voy a estudiar. Vamos a viajar. (covers 80% of daily future talk)",
      "Will-future: infinitive + -é, -ás, -á, -emos, -án → hablaré, comerás. Irregular stems: tendr-, har-, podr-, saldr-, vendr-, dir-.",
      "Conditional = would: infinitive + -ía… Me gustaría = I would like (politest ask). ¿Podría…? = Could you…?",
      "Un día hablaré español con fluidez., say it like a promise." ] },
    kid: "Crystal ball 🔮: VOY A JUGAR = I'm going to play! Un día HABLARÉ español perfecto.",
    dialogue: { title: "El viaje a México (The trip to Mexico)", ctx: "Planning a trip to visit family.",
      roles: ["Mamá", "Papá"],
      lines: [
        D(0, "El próximo año vamos a viajar a México.", "Next year we're going to travel to Mexico."),
        D(1, "¡Por fin! Los niños verán a sus abuelos.", "Finally! The kids will see their grandparents."),
        D(0, "Sí. Y hablarán español todo el día.", "Yes. And they'll speak Spanish all day."),
        D(1, "¿Cuánto costará el viaje?", "How much will the trip cost?"),
        D(0, "No sé, pero tendremos el dinero. Ahorramos cada mes.", "I don't know, but we'll have the money. We save every month."),
        D(1, "Me gustaría visitar la playa también. ¡Será un gran viaje!", "I'd like to visit the beach too. It will be a great trip!"),
      ],
      qs: [
        MC("Where is the family going to travel?", ["Peru", "Mexico", "Texas"], 1),
        MC("'Me gustaría visitar la playa' means:", ["I visited the beach", "I would like to visit the beach", "I will never visit the beach"], 1),
      ] },
    ladders: [
      [ L("I am going to study", "Voy a estudiar"), L("Tomorrow I am going to study Spanish", "Mañana voy a estudiar español"), L("Tomorrow I am going to study Spanish with my kids", "Mañana voy a estudiar español con mis hijos") ],
      [ L("I will speak", "Hablaré", ["yo hablaré"]), L("One day I will speak Spanish very well", "Un día hablaré español muy bien"), L("One day I will speak Spanish very well and we will travel to Mexico", "Un día hablaré español muy bien y viajaremos a México") ],
    ],
    builds: [ B("Vamos a viajar a México", "We are going to travel to Mexico"), B("Un día hablaré español muy bien", "One day I will speak Spanish very well"), B("Me gustaría visitar la playa", "I would like to visit the beach") ],
    items: [
      MC("I'm going to eat →", ["Voy a comer", "Voy comer", "Voy a como"], 0),
      FILL("Un día yo ___ español muy bien. (hablar, will)", ["hablaré", "hablare"], "Un día hablaré español muy bien", ["hablaré", "hablará", "hablo"]),
      MC("I will have time →", ["Teneré tiempo", "Tendré tiempo", "Tengaré tiempo"], 1, "Irregular stem: tendr-."),
      MC("I would like a coffee (politest) →", ["Quiero un café", "Me gustaría un café", "Dame un café"], 1),
      FILL("¿___ ayudarme, por favor? (Could you)", ["podría", "podria"], "¿Podría ayudarme, por favor?", ["podría", "puedo", "podré"]),
      MC("They will come tomorrow →", ["Venirán mañana", "Vendrán mañana", "Vienen mañana"], 1),
    ],
    phr: [ PHR("Mis hijos hablarán dos idiomas", "My kids will speak two languages", "hablarán"), PHR("Este fin de semana vamos a la playa", "This weekend we are going to the beach", "vamos"), PHR("Sería una buena idea", "It would be a good idea", "sería") ],
    speaks: [ SPK("Tomorrow I'm going to work, and this weekend we're going to the beach.", "Mañana voy a trabajar, y este fin de semana vamos a la playa."), SPK("One day I will speak Spanish very well, and my kids will speak two languages.", "Un día hablaré español muy bien, y mis hijos hablarán dos idiomas.", "The family mission statement, say it out loud, mean it.") ],
  },
  {
    title: "Real-world missions",
    theme: "travel",
    rule: { title: "Deploy: restaurant, store, directions", points: [
      "Restaurant: Una mesa para cinco, por favor. Quisiera el pollo. La cuenta, por favor. ¡Está delicioso!",
      "Store: ¿Cuánto cuesta? Es muy caro. ¿Tiene algo más barato? Lo llevo. (I'll take it.)",
      "Directions: Disculpe, ¿dónde está…? Siga derecho. A la izquierda / a la derecha. Está cerca / lejos.",
      "Shortcut pronouns: lo/la = it. ¿El menú? LO tengo. ¿La cuenta? LA quiero." ] },
    kid: "Restaurant mission 🍽: order YOUR OWN food: 'Quisiera pollo con arroz, por favor.' You can do it!",
    dialogue: { title: "En el restaurante (At the restaurant)", ctx: "Family night out, Spanish only.",
      roles: ["Mesero", "Lee"],
      lines: [
        D(0, "¡Buenas noches! ¿Cuántas personas?", "Good evening! How many people?"),
        D(1, "Una mesa para cinco, por favor.", "A table for five, please."),
        D(0, "Perfecto. ¿Qué quisieran tomar?", "Perfect. What would you like to drink?"),
        D(1, "Agua para todos, y un café para mí.", "Water for everyone, and a coffee for me."),
        D(0, "¿Y para comer?", "And to eat?"),
        D(1, "Quisiera el pescado. Los niños quieren pollo con arroz. Y la cuenta después, por favor.", "I'd like the fish. The kids want chicken with rice. And the check afterward, please."),
      ],
      qs: [
        MC("How many people are at the table?", ["Four", "Five", "Six"], 1),
        MC("What does Lee order to eat?", ["Chicken", "The fish", "Soup"], 1),
      ] },
    ladders: [
      [ L("A table, please", "Una mesa, por favor"), L("A table for five, please", "Una mesa para cinco, por favor"), L("Good evening, a table for five, please. Near the window.", "Buenas noches, una mesa para cinco, por favor. Cerca de la ventana.") ],
      [ L("Where is…?", "¿Dónde está…?", ["dónde está"]), L("Excuse me, where is the market?", "Disculpe, ¿dónde está el mercado?", ["disculpe dónde está el mercado"]), L("Excuse me, where is the market? Is it far or near?", "Disculpe, ¿dónde está el mercado? ¿Está lejos o cerca?", ["disculpe dónde está el mercado está lejos o cerca"]) ],
    ],
    builds: [ B("Una mesa para cinco por favor", "A table for five, please"), B("¿Cuánto cuesta el boleto?", "How much does the ticket cost?"), B("La cuenta por favor, gracias", "The check please, thank you") ],
    items: [
      MC("How much does it cost? →", ["¿Cuánto cuesta?", "¿Cómo cuesta?", "¿Qué cuesta?"], 0),
      MC("The check, please →", ["El precio, por favor", "La cuenta, por favor", "El dinero, por favor"], 1),
      MC("Go straight, then left →", ["Siga derecho, luego a la izquierda", "Siga izquierda, luego derecho", "Vaya recto a la derecha"], 0),
      MC("¿Tiene algo más ___? (cheaper)", ["barato", "caro", "grande"], 0),
      MC("¿El menú?, Sí, ___ tengo.", ["lo", "la", "le"], 0, "el menú → lo."),
      MC("'I'll take it' (buying) →", ["Lo llevo", "Lo quiero ir", "Me llevo yo"], 0),
    ],
    phr: [ PHR("Quisiera pollo con arroz, por favor", "I would like chicken with rice, please", "quisiera"), PHR("¿Cuánto cuesta la maleta?", "How much does the suitcase cost?", "cuesta"), PHR("El hotel está cerca de la playa", "The hotel is near the beach", "cerca") ],
    speaks: [ SPK("Good evening! A table for five. I would like the fish. The check, please!", "¡Buenas noches! Una mesa para cinco. Quisiera el pescado. ¡La cuenta, por favor!", "Next family dinner out: Spanish from door to dessert."), SPK("Excuse me, where is the bathroom? Thank you very much!", "Disculpe, ¿dónde está el baño? ¡Muchas gracias!") ],
  },
  {
    title: "Graduación: tell your story",
    theme: "greetings",
    rule: { title: "Everything, out loud", points: [
      "You now command: present tense, both past tenses, two futures, gustar, formal register, questions, and daily-life vocabulary.",
      "This week is conversation: introduce yourself, describe your family, tell yesterday's story, share tomorrow's plans.",
      "The formula for any story: background (imperfect) → events (preterite) → feelings (estar) → plans (ir a / future).",
      "The real final exam: a full family dinner, entirely in Spanish. Mamá is the judge. 🎓" ] },
    kid: "GRADUATION 🎓 Big mission: one whole dinner speaking ONLY Spanish. Mamá is the judge!",
    dialogue: { title: "La cena en familia (Family dinner)", ctx: "The graduation dinner, all Spanish.",
      roles: ["Mamá", "Familia"],
      lines: [
        D(0, "¡La cena está lista! ¿Cómo están todos?", "Dinner is ready! How is everyone?"),
        D(1, "¡Estamos felices! Hoy estudié mucho y jugué con mis amigos.", "We're happy! Today I studied a lot and played with my friends."),
        D(0, "¡Muy bien! ¿Y qué hiciste tú, mi amor?", "Very good! And what did you do, my love?"),
        D(1, "Trabajé, enseñé una clase, y ahora estoy con mi familia. Estoy agradecido.", "I worked, taught a class, and now I'm with my family. I'm grateful."),
        D(0, "¿Qué vamos a hacer este fin de semana?", "What are we going to do this weekend?"),
        D(1, "Vamos a ir a la playa. ¡Y hablaremos español todo el día!", "We're going to the beach. And we'll speak Spanish all day!"),
      ],
      qs: [
        MC("How does Papá describe how he feels?", ["Tired", "Grateful", "Angry"], 1),
        MC("What is the weekend plan?", ["Stay home", "Go to the beach and speak Spanish", "Go to work"], 1),
      ] },
    ladders: [
      [ L("My name is Lee and I live in Japan", "Me llamo Lee y vivo en Japón"), L("My name is Lee, I live in Japan and I have three kids", "Me llamo Lee, vivo en Japón y tengo tres hijos"), L("My name is Lee, I live in Japan, I have three kids and my wife speaks Spanish", "Me llamo Lee, vivo en Japón, tengo tres hijos y mi esposa habla español") ],
      [ L("Yesterday I worked", "Ayer trabajé"), L("Yesterday I worked and we ate together", "Ayer trabajé y comimos juntos"), L("Yesterday I worked, we ate together, and tomorrow we're going to the park", "Ayer trabajé, comimos juntos, y mañana vamos al parque") ],
    ],
    builds: [ B("Estoy muy agradecido por mi familia", "I am very grateful for my family"), B("Mañana vamos a hablar español", "Tomorrow we are going to speak Spanish"), B("Quiero hablar español con mi esposa", "I want to speak Spanish with my wife") ],
    items: [
      MC("Final check, location verb:", ["ser", "estar"], 1),
      MC("Final check, 'Yesterday I went':", ["iba", "fui", "voy"], 1),
      MC("Final check, 'When I was a kid' (background):", ["Cuando fui niño", "Cuando era niño"], 1),
      MC("Final check, politest request:", ["Dame agua", "Quisiera agua, por favor"], 1),
    ],
    phr: [ PHR("Estoy muy agradecido por mi familia", "I am very grateful for my family", "agradecido"), PHR("Hablaremos español todos los días", "We will speak Spanish every day", "hablaremos") ],
    speaks: [
      SPK("Hello! My name is… I'm from the United States and I live in Japan with my family.", "¡Hola! Me llamo… Soy de Estados Unidos y vivo en Japón con mi familia.", "Opening statement."),
      SPK("I have a wife and three kids. My wife speaks Spanish and she is very smart.", "Tengo una esposa y tres hijos. Mi esposa habla español y es muy inteligente.", "Present + description."),
      SPK("Yesterday I worked, I went to a class, and at night we ate dinner together.", "Ayer trabajé, fui a una clase, y por la noche cenamos juntos.", "Preterite storytelling."),
      SPK("When I was young, I lived in the United States and I played sports.", "Cuando era joven, vivía en Estados Unidos y practicaba deportes.", "Imperfect background."),
      SPK("Tomorrow I'm going to work, and one day we will travel to Mexico.", "Mañana voy a trabajar, y un día viajaremos a México.", "Both futures."),
      SPK("I am very grateful for my family. Good night!", "Estoy muy agradecido por mi familia. ¡Buenas noches!", "🎓 GRADUADO. Now schedule the all-Spanish dinner."),
    ],
  },
  ],
},
];

// Flatten
const TOPICS = MONTHS.flatMap((m, mi) => m.topics.map((t, ti) => ({ ...t, month: mi, color: m.color, index: mi * 6 + ti })));
const TOTAL_DAYS = TOPICS.length * 5; // 90

// ============================================================
// PROFILES, budget = target exercises per day
// ============================================================
const PROFILES = [
  { id: "papa", label: "Papá", emoji: "🪖", budget: 20, level: "adult", age: null, goal: 150, gender: "m", interests: ["family", "food and cooking", "fitness and sports", "work and leadership"] },
  { id: "k11", label: "Milani", emoji: "🩰", budget: 16, level: "k11", age: 11, goal: 100, gender: "f", interests: ["ballet", "theater and musicals", "friends", "animals"] },
  { id: "k9", label: "Madison", emoji: "🎭", budget: 13, level: "k9", age: 10, goal: 100, gender: "f", interests: ["ballet", "theater and musicals", "art", "music"] },
  { id: "k5", label: "Liam", emoji: "🦖", budget: 10, level: "k5", age: 6, goal: 50, gender: "m", interests: ["robots", "dinosaurs", "cars and trucks", "animals"] },
];

// ============================================================
// GENERATORS
// ============================================================
function vocabPool(themeKey, level) {
  const all = THEMES[themeKey] || [];
  if (level === "k5") { const k = all.filter((w) => w.k5); return k.length >= 6 ? k : all; }
  return all;
}
const wordLabel = (w) => (w.emoji ? `${w.es} ${w.emoji}` : w.es);

function genCard(word) { return { t: "card", word }; }
function genVocabMC(rng, themeKey, level) {
  const pool = vocabPool(themeKey, level);
  const word = pick(rng, pool);
  const distract = shuffle(rng, pool.filter((w) => w.en !== word.en)).slice(0, 2).map((w) => w.en);
  const opts = shuffle(rng, [word.en, ...distract]);
  return { t: "mc", q: `What does "${wordLabel(word)}" mean?`, opts, a: opts.indexOf(word.en), say: word.es, sr: { k: word.es, en: word.en, emoji: word.emoji, kind: "word", theme: themeKey } };
}
function genVocabRev(rng, themeKey, level) {
  const pool = vocabPool(themeKey, level);
  const word = pick(rng, pool);
  const distract = shuffle(rng, pool.filter((w) => w.es !== word.es)).slice(0, 2).map((w) => wordLabel(w));
  const opts = shuffle(rng, [wordLabel(word), ...distract]);
  return { t: "mc", q: `How do you say "${word.en}"?`, opts, a: opts.indexOf(wordLabel(word)), say: word.es, sr: { k: word.es, en: word.en, emoji: word.emoji, kind: "word", theme: themeKey } };
}
function genVocabType(rng, themeKey, level) {
  const pool = vocabPool(themeKey, level).filter((w) => w.es.split(" ").length <= (level === "k9" ? 2 : 4));
  if (!pool.length) return genVocabMC(rng, themeKey, level);
  const word = pick(rng, pool);
  const distract = shuffle(rng, pool.filter((w) => w.es !== word.es)).slice(0, 2).map((w) => w.es);
  return { t: "type", q: `Translate: "${word.en}"`, a: [word.es, word.es.replace(/^(el|la|los|las) /, "")], say: word.es, alt: [word.es, ...distract], sr: { k: word.es, en: word.en, emoji: word.emoji, kind: "word", theme: themeKey } };
}
function genMatch(rng, themeKey, level) {
  const pool = shuffle(rng, vocabPool(themeKey, level)).slice(0, 4);
  return { t: "match", pairs: pool.map((w) => [wordLabel(w), w.en]) };
}
function genListen(rng, themeKey, level) {
  const pool = vocabPool(themeKey, level);
  const word = pick(rng, pool);
  const distract = shuffle(rng, pool.filter((w) => w.en !== word.en)).slice(0, 2).map((w) => w.en);
  const opts = shuffle(rng, [word.en, ...distract]);
  return { t: "listen", text: word.es, q: "What did you hear?", opts, a: opts.indexOf(word.en), sr: { k: word.es, en: word.en, emoji: word.emoji, kind: "word", theme: themeKey } };
}
function genListenPhr(rng, topic) {
  if (!topic.phr || topic.phr.length < 2) return null;
  const p = pick(rng, topic.phr);
  const others = topic.phr.filter((x) => x.en !== p.en).map((x) => x.en);
  const opts = shuffle(rng, [p.en, ...shuffle(rng, others).slice(0, 2)]);
  return { t: "listen", text: p.es, q: "What did you hear? (full sentence)", opts, a: opts.indexOf(p.en), sr: { k: p.es, en: p.en, kind: "phrase" } };
}
function genConjFill(rng, gram) {
  const inf = pick(rng, gram.verbs);
  const s = pick(rng, SUBJ);
  const si = Math.floor(rng() * s.es.length);
  const form = conj(inf, gram.tense, s.p);
  const v = VERBS[inf];
  const pre = TENSE_PREFIX[gram.tense];
  const gloss = glossVerb(inf, gram.tense, s.p);
  const esObj = v.obj[0] ? " " + v.obj[0] : "";
  const enObj = v.obj[1] ? " " + v.obj[1] : "";
  const q = `${pre ? pre[0] + " " : ""}${s.es[si]} ___ (${inf})${esObj}. (${pre ? pre[1] + ", " : ""}${s.en[si].toLowerCase()} ${gloss}${enObj})`;
  const others = [0, 1, 2, 3, 4].filter((p) => p !== s.p).map((p) => conj(inf, gram.tense, p));
  return { t: "fill", q, a: [form], say: `${pre ? pre[0] + " " : ""}${s.es[si]} ${form}${esObj}`, alt: shuffle(rng, [form, ...shuffle(rng, others).slice(0, 2)]), sr: { k: inf + ":" + gram.tense, kind: "verb", tense: gram.tense } };
}
function genConjMC(rng, gram) {
  const f = genConjFill(rng, gram);
  const opts = f.alt;
  return { t: "mc", q: f.q.replace("___", "_____"), opts, a: opts.indexOf(f.a[0]), say: f.say, sr: f.sr };
}
function genPhraseFill(rng, topic) {
  if (!topic.phr || !topic.phr.length) return null;
  const p = pick(rng, topic.phr);
  const re = new RegExp(p.blank, "i");
  if (!re.test(p.es)) return null;
  const m = p.es.match(re);
  return { t: "fill", q: `${p.es.replace(re, "___")} (${p.en})`, a: [m[0]], say: p.es, alt: null, sr: { k: p.es, en: p.en, kind: "phrase" } };
}
function genTypeSentence(rng, topic, level) {
  if (!topic.phr || !topic.phr.length) return null;
  const p = pick(rng, topic.phr);
  const others = topic.phr.filter((x) => x.es !== p.es).map((x) => x.es);
  return { t: "type", q: `Translate: "${p.en}"`, a: acc(p.es), say: p.es, alt: [p.es, ...shuffle(rng, others).slice(0, 2)], sr: { k: p.es, en: p.en, kind: "phrase" } };
}
function genPhraseSpeak(rng, topic) {
  if (!topic.phr || !topic.phr.length) return null;
  const p = pick(rng, topic.phr);
  return { t: "speak", en: p.en, es: p.es, sr: { k: p.es, en: p.en, kind: "phrase" } };
}
const TILE_POOL = ["el", "la", "los", "las", "un", "una", "es", "está", "son", "muy", "y", "pero", "no", "con", "en", "de", "a", "mi", "que", "por"];
function genBuild(rng, b, level) {
  const words = b.es.replace(/[¿?¡!.,]/g, "").split(" ");
  let distract = [];
  if (level !== "k5") {
    const lower = words.map((w) => w.toLowerCase());
    distract = shuffle(rng, TILE_POOL.filter((t) => !lower.includes(t))).slice(0, level === "k9" ? 1 : 2);
  }
  return { t: "build", es: b.es, en: b.en, tiles: shuffle(rng, [...words, ...distract]), answer: words, sr: { k: b.es, en: b.en, kind: "phrase" } };
}

// Adapt exercise for younger kids
function adapt(ex, level, rng) {
  if (!ex) return null;
  if (level === "adult" || level === "k11") return ex;
  const toMC = () => {
    if (!ex.alt || ex.alt.length < 3) return null;
    const opts0 = [...new Set([ex.a[0], ...ex.alt])].slice(0, 3);
    if (!opts0.includes(ex.a[0])) opts0[0] = ex.a[0];
    const opts = shuffle(rng, opts0);
    return { t: "mc", q: (ex.q || "").replace("___", "_____"), opts, a: opts.indexOf(ex.a[0]), say: ex.say, note: ex.note, sr: ex.sr };
  };
  if (level === "k5" && (ex.t === "type" || ex.t === "fill")) return toMC();
  if (level === "k9" && ex.t === "type" && ex.a[0].split(" ").length > 2) return toMC();
  return ex;
}

// ============================================================
// DAY BUILDER, deterministic per (day, level)
// ============================================================
function buildDay(globalDay, profile) {
  const topicIdx = Math.floor((globalDay - 1) / 5);
  const dayIn = (globalDay - 1) % 5;
  const topic = TOPICS[topicIdx];
  const level = profile.level;
  const rng = mulberry32(globalDay * 7919 + level.length * 131);
  const list = [];
  const add = (e, pri) => { const a = adapt(e, level, rng); if (a) list.push({ ...a, _pri: pri }); };
  const vocab = vocabPool(topic.theme, level);
  const cardsFor = (start, n) => vocab.slice(start, start + n).forEach((w) => add(genCard(w), 1));
  const review = () => {
    if (topicIdx === 0) return;
    const prev = TOPICS[Math.floor(rng() * topicIdx)];
    if (prev.gram && level !== "k5" && rng() > 0.5) add(genConjMC(rng, prev.gram), 3);
    else add(genVocabMC(rng, prev.theme, level), 3);
  };
  const gramDrill = (pri) => { if (!topic.gram) return; add(level === "k5" ? genConjMC(rng, topic.gram) : genConjFill(rng, topic.gram), pri); };
  const items = topic.items || [];
  const item = (i, pri) => { if (items.length) add(items[i % items.length], pri); };
  const lad = (i, pri) => { if (topic.ladders && topic.ladders[i]) { const st = topic.ladders[i]; list.push({ t: "ladder", steps: st, sr: { k: st[st.length - 1].es, en: st[st.length - 1].en, kind: "phrase" }, _pri: pri }); } };
  const bld = (i, pri) => { if (topic.builds && topic.builds[i]) add(genBuild(rng, topic.builds[i], level), pri); };
  const dlg = (mode, pri) => { if (topic.dialogue) list.push({ t: "dialogue", d: topic.dialogue, mode, _pri: pri }); };
  const dq = (i, pri) => { if (topic.dialogue && topic.dialogue.qs[i]) add(topic.dialogue.qs[i], pri); };

  if (dayIn === 0) { // LEARN
    cardsFor(0, 5);
    add(genVocabRev(rng, topic.theme, level), 2);
    add(genListen(rng, topic.theme, level), 2);
    dlg("teach", 1); dq(0, 2); dq(1, 2);
    gramDrill(2); gramDrill(2);
    if (!topic.gram) { item(0, 2); item(1, 2); }
    bld(0, 1);
    item(0, 2); item(1, 3);
    review();
  } else if (dayIn === 1) { // BUILD
    cardsFor(5, 4);
    add(genMatch(rng, topic.theme, level), 2);
    add(genVocabType(rng, topic.theme, level), 2);
    dlg("listen", 2); dq(0, 3);
    gramDrill(2); gramDrill(3);
    lad(0, 1);
    item(2, 2); item(3, 3);
    review();
  } else if (dayIn === 2) { // PATTERNS
    lad(1, 1);
    gramDrill(2); gramDrill(2);
    bld(1, 1);
    add(genPhraseFill(rng, topic), 2);
    add(genListenPhr(rng, topic), 2);
    add(genVocabType(rng, topic.theme, level), 3);
    item(4, 2); item(0, 3);
    lad(0, 3);
    review(); review();
    const sp = genPhraseSpeak(rng, topic); if (sp) list.push({ ...sp, _pri: 2 });
  } else if (dayIn === 3) { // GAUNTLET
    add(genMatch(rng, topic.theme, level), 2);
    add(genListenPhr(rng, topic), 2);
    gramDrill(2); gramDrill(2); gramDrill(3);
    bld(2, 1);
    add(genTypeSentence(rng, topic, level), 2);
    item(1, 2); item(3, 2); item(2, 3);
    add(genPhraseFill(rng, topic), 3);
    review(); review(); review();
    const sp = genPhraseSpeak(rng, topic); if (sp) list.push({ ...sp, _pri: 1 });
  } else { // CHECKPOINT
    add(genVocabMC(rng, topic.theme, level), 2);
    add(genMatch(rng, topic.theme, level), 3);
    if (topic.gram) add(genConjMC(rng, topic.gram), 2);
    dq(0, 3);
    if (topic.dialogue) {
      const myRole = 1;
      topic.dialogue.lines.filter((l) => l.sp === myRole).slice(0, 3).forEach((l) => list.push({ t: "speak", en: l.en, es: l.es, coach: "Role-play: this is YOUR line in the dialogue.", sr: { k: l.es, en: l.en, kind: "phrase" }, _pri: 1 }));
    }
    (topic.speaks || []).forEach((s) => list.push({ ...s, sr: { k: s.es, en: s.en, kind: "phrase" }, _pri: 1 }));
  }

  // de-dupe + budget trim (drop pri 3 first, then pri 2, never pri 1)
  const seen = new Set();
  let out = list.filter((e) => {
    const k = e.t + "|" + (e.q || e.en || e.es || (e.pairs && e.pairs.map((p) => p[0]).join()) || e.text || (e.word && e.word.es) || (e.steps && e.steps[0].es) || (e.d && e.d.title + e.mode));
    if (seen.has(k)) return false; seen.add(k); return true;
  });
  for (const dropPri of [3, 2]) {
    while (out.length > profile.budget) {
      const idx = out.map((e) => e._pri).lastIndexOf(dropPri);
      if (idx === -1) break;
      out.splice(idx, 1);
    }
    if (out.length <= profile.budget) break;
  }

  const ruleForLevel =
    level === "k5" ? { title: topic.title, points: [topic.kid] }
    : level === "k9" ? { title: topic.rule.title, points: [topic.kid, ...topic.rule.points.slice(0, 2)] }
    : topic.rule;

  return {
    day: globalDay,
    title: `${topic.title} · ${["Learn", "Build", "Patterns", "Gauntlet", "🎙 Checkpoint"][dayIn]}`,
    unitTitle: MONTHS[topic.month].name,
    unitColor: topic.color,
    rule: ruleForLevel,
    exercises: out,
  };
}

// ============================================================
// PERSISTENCE
// ============================================================
const defaultProgress = { completed: [], xp: 0, streak: 0, lastDate: null };
async function loadProgress(pid) {
  try { const r = await window.storage.get("camino3-" + pid); if (r && r.value) return { ...defaultProgress, ...JSON.parse(r.value) }; } catch (e) {}
  return { ...defaultProgress };
}
async function saveProgress(pid, p) { try { await window.storage.set("camino3-" + pid, JSON.stringify(p)); } catch (e) {} }
async function loadNames() { try { const r = await window.storage.get("camino3-names"); if (r && r.value) return JSON.parse(r.value); } catch (e) {} return {}; }
async function saveNames(n) { try { await window.storage.set("camino3-names", JSON.stringify(n)); } catch (e) {} }

// ============================================================
// v10 CORE: local dates, Duolingo-style streaks, daily goal,
// placement test, personal plans, daily speaking mission
// ============================================================

// ---------- local-calendar dates (fixes the 9 AM rollover in Japan) ----------
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayStr = () => localDate(new Date());
const yesterdayStr = () => { const d = new Date(); d.setDate(d.getDate() - 1); return localDate(d); };
const parseLocal = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const daysBetween = (a, b) => (a && b ? Math.round((parseLocal(b) - parseLocal(a)) / 86400000) : null);
const GOAL_DATE = "2027-05-03"; // course goal date
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------- streaks, freezes, daily goal ----------
const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150];
const MAX_FREEZES = 2;
const GOAL_OPTIONS = [
  { xp: 50, label: "Casual" },
  { xp: 100, label: "Regular" },
  { xp: 150, label: "Serious" },
  { xp: 250, label: "Intense" },
];
// What the flame should show right now, without changing anything.
function liveStreak(p) {
  const gap = daysBetween(p.lastDate, todayStr());
  if (gap === null) return { streak: 0, status: "new" };
  if (gap <= 0) return { streak: p.streak || 0, status: "done" };
  if (gap === 1) return { streak: p.streak || 0, status: "risk" };
  if ((p.freezes || 0) >= gap - 1) return { streak: p.streak || 0, status: "frozen" };
  return { streak: 0, status: "lost" };
}
// Every lesson, practice, mission and placement goes through here.
function applyActivity(prev, xp) {
  const p = { ...prev, xpLog: { ...(prev.xpLog || {}) } };
  const t = todayStr();
  p.xp = (p.xp || 0) + xp;
  p.xpLog[t] = (p.xpLog[t] || 0) + xp;
  const keys = Object.keys(p.xpLog).sort();
  while (keys.length > 70) delete p.xpLog[keys.shift()];
  if (p.lastDate !== t) {
    const gap = daysBetween(p.lastDate, t);
    let freezeUsed = 0;
    if (gap !== null && gap < 0) { /* device clock moved backwards: keep the streak as is */ }
    else if (gap === 1) p.streak = (p.streak || 0) + 1;
    else if (gap !== null && gap > 1 && (p.freezes || 0) >= gap - 1) { freezeUsed = gap - 1; p.freezes -= freezeUsed; p.streak = (p.streak || 0) + 1; }
    else p.streak = 1;
    p.lastDate = t;
    let freezeEarned = false;
    if (p.streak > 0 && p.streak % 7 === 0 && (p.freezes || 0) < MAX_FREEZES) { p.freezes = (p.freezes || 0) + 1; freezeEarned = true; }
    p.bestStreak = Math.max(p.bestStreak || 0, p.streak);
    const milestone = STREAK_MILESTONES.includes(p.streak);
    if (milestone || freezeUsed || freezeEarned) p.celebrate = { streak: p.streak, milestone, freezeUsed, freezeEarned };
  }
  return p;
}
const todayXP = (p) => (p.xpLog || {})[todayStr()] || 0;
function weekXP(p) {
  const start = mondayOf(new Date());
  return Object.entries(p.xpLog || {}).reduce((s, [d, x]) => (d >= start ? s + x : s), 0);
}
const doneDaySet = (p) => new Set([...(p.completed || []), ...(p.skipped || [])]);
function nextDayFor(p) {
  const s = doneDaySet(p);
  for (let d = 1; d <= TOTAL_DAYS; d++) if (!s.has(d)) return d;
  return TOTAL_DAYS + 1;
}
const AGE_WORDS = { 5: "cinco", 6: "seis", 7: "siete", 8: "ocho", 9: "nueve", 10: "diez", 11: "once", 12: "doce", 13: "trece" };
function personalize(s, profile, name) {
  return (s || "").replace(/\{name\}/g, name).replace(/\{age\}/g, AGE_WORDS[profile.age] || String(profile.age || ""));
}

// ============================================================
// PLACEMENT TEST: hand-authored, adaptive, tied to curriculum bands.
// Band b covers topics 3b to 3b+2 (6 bands = 18 topics).
// The first option in every item is the correct one; options are
// shuffled at runtime. "No sé" is always offered so nobody guesses.
// ============================================================
const SKILL_META = {
  listening: { icon: "👂", es: "Escuchar", en: "Listening", focus: "Tap 🔊 before you read anything, and add one show or song in Spanish every day." },
  vocab: { icon: "📚", es: "Palabras", en: "Words", focus: "Clear 🎯 Práctica every day. Missed words come back until they stick." },
  reading: { icon: "📖", es: "Leer", en: "Reading", focus: "Read every dialogue line out loud before you tap an answer." },
  grammar: { icon: "🧩", es: "Gramática", en: "Grammar", focus: "Read La Regla twice, then lean on the Patterns days." },
  speaking: { icon: "🎙", es: "Hablar", en: "Speaking", focus: "Do the 🎙 Misión every day and say every answer out loud, even on tap questions." },
};
const PLACEMENT_STD = {
  base: [
    { id: "b1", skill: "vocab", type: "mc", q: "What does “gracias” mean?", opts: ["thank you", "please", "hello"] },
    { id: "b2", skill: "reading", type: "mc", q: "“El hospital está cerca.” What is close by?", opts: ["the hospital", "the hotel", "the house"] },
    { id: "b3", skill: "listening", type: "listen", say: "buenas noches", opts: ["good night", "good morning", "good afternoon"] },
    { id: "b4", skill: "vocab", type: "mc", q: "“tres” means…", opts: ["3", "2", "13"] },
    { id: "b5", skill: "listening", type: "listen", say: "Me gusta el chocolate.", opts: ["I like chocolate.", "I have chocolate.", "I want chocolate."] },
    { id: "b6", skill: "speaking", type: "speak", es: "Hola, ¿cómo estás?", en: "Hi, how are you?" },
  ],
  bands: [
    [
      { id: "p0a", skill: "grammar", type: "mc", q: "Yo ___ de Estados Unidos.", opts: ["soy", "es", "eres"] },
      { id: "p0b", skill: "vocab", type: "mc", q: "“la hermana” means…", opts: ["the sister", "the brother", "the aunt"] },
      { id: "p0c", skill: "reading", type: "mc", q: "“Hay dos perros en la casa.”", opts: ["There are two dogs in the house.", "The dogs are in two houses.", "I have two dogs at home."] },
      { id: "p0d", skill: "listening", type: "listen", say: "¿Cómo te llamas?", opts: ["What's your name?", "How are you?", "Where are you from?"] },
      { id: "p0e", skill: "speaking", type: "speak", es: "Mucho gusto, me llamo {name}.", en: "Nice to meet you, my name is {name}." },
    ],
    [
      { id: "p1a", skill: "grammar", type: "mc", q: "Mamá ___ cansada hoy.", opts: ["está", "es", "estás"] },
      { id: "p1b", skill: "grammar", type: "mc", q: "Nosotros ___ español. (hablar)", opts: ["hablamos", "hablan", "hablo"] },
      { id: "p1c", skill: "reading", type: "mc", q: "“Los niños comen pan y beben leche.”", opts: ["The kids eat bread and drink milk.", "The kids buy bread and milk.", "The kids want bread and milk."] },
      { id: "p1d", skill: "listening", type: "listen", say: "¿Dónde está el baño?", opts: ["Where is the bathroom?", "Where is the kitchen?", "Is the bathroom big?"] },
    ],
    [
      { id: "p2a", skill: "grammar", type: "mc", q: "Yo ___ dos hermanas. (tener)", opts: ["tengo", "tiene", "tienes"] },
      { id: "p2b", skill: "grammar", type: "mc", q: "Las casas son muy ___.", opts: ["bonitas", "bonito", "bonita"] },
      { id: "p2c", skill: "reading", type: "mc", q: "“¿Por qué no vienes con nosotros?”", opts: ["Why don't you come with us?", "When are you coming with us?", "Why aren't we coming?"] },
      { id: "p2d", skill: "listening", type: "listen", say: "Mi hermano es alto y simpático.", opts: ["My brother is tall and nice.", "My brother is short and nice.", "My sister is tall and nice."] },
      { id: "p2e", skill: "speaking", type: "speak", es: "¿Dónde está la estación de tren?", en: "Where is the train station?" },
    ],
    [
      { id: "p3a", skill: "grammar", type: "mc", q: "A mí me ___ las manzanas.", opts: ["gustan", "gusta", "gusto"] },
      { id: "p3b", skill: "reading", type: "mc", q: "“Son las tres y media.”", opts: ["It's 3:30.", "It's 3:15.", "It's 2:30."] },
      { id: "p3c", skill: "grammar", type: "mc", q: "Yo ___ a las siete. (levantarse)", opts: ["me levanto", "se levanta", "levanto"] },
      { id: "p3d", skill: "listening", type: "listen", say: "Hace mucho calor hoy.", opts: ["It's very hot today.", "It's very cold today.", "It's raining a lot today."] },
    ],
    [
      { id: "p4a", skill: "grammar", type: "mc", q: "Ayer yo ___ con mi abuela. (hablar)", opts: ["hablé", "hablo", "hablaré"] },
      { id: "p4b", skill: "grammar", type: "mc", q: "El sábado pasado nosotros ___ al cine. (ir)", opts: ["fuimos", "vamos", "iremos"] },
      { id: "p4c", skill: "reading", type: "mc", q: "“Cuando era niño, vivía en Texas.”", opts: ["When I was a boy, I lived in Texas.", "When I'm older, I'll live in Texas.", "I was born in Texas."] },
      { id: "p4d", skill: "listening", type: "listen", say: "¿Qué hiciste el fin de semana?", opts: ["What did you do on the weekend?", "What will you do this weekend?", "What do you do on weekends?"] },
      { id: "p4e", skill: "speaking", type: "speak", es: "Ayer comimos paella con la familia.", en: "Yesterday we ate paella with the family." },
    ],
    [
      { id: "p5a", skill: "grammar", type: "mc", q: "El verano que viene, nosotros ___ a la playa. (viajar)", opts: ["viajaremos", "viajábamos", "viajé"] },
      { id: "p5b", skill: "grammar", type: "mc", q: "Me ___ un café, por favor.", opts: ["gustaría", "gustó", "gustan"] },
      { id: "p5c", skill: "reading", type: "mc", q: "“Si tuviera más tiempo, viajaría por todo el mundo.”", opts: ["If I had more time, I would travel all over the world.", "I had time, so I traveled all over the world.", "When I have time, I travel the world."] },
      { id: "p5d", skill: "listening", type: "listen", say: "¿Me trae la cuenta, por favor?", opts: ["Could you bring me the check, please?", "Could you bring me the menu, please?", "Can I pay with a card, please?"] },
    ],
  ],
};
// Liam: audio first, pictures only, a grown-up beside him.
const PLACEMENT_K5 = {
  base: [
    { id: "k1", skill: "listening", type: "pic", say: "hola", opts: ["👋", "🌙", "🍎"] },
    { id: "k2", skill: "vocab", type: "pic", say: "agua", opts: ["💧", "🍞", "🐶"] },
    { id: "k3", skill: "vocab", type: "pic", say: "el perro", opts: ["🐶", "🐱", "🚗"] },
    { id: "k4", skill: "listening", type: "pic", say: "rojo", opts: ["🔴", "🔵", "🟢"] },
    { id: "k5", skill: "vocab", type: "pic", say: "tres", opts: ["3️⃣", "1️⃣", "5️⃣"] },
    { id: "k6", skill: "speaking", type: "speak", es: "hola", en: "hello" },
    { id: "k7", skill: "speaking", type: "speak", es: "gracias", en: "thank you" },
  ],
  bands: [
    [
      { id: "k8", skill: "vocab", type: "pic", say: "la manzana", opts: ["🍎", "🍌", "🥚"] },
      { id: "k9", skill: "listening", type: "pic", say: "El gato está feliz.", opts: ["😸", "😿", "🐶"] },
      { id: "k10", skill: "listening", type: "pic", say: "Tengo hambre.", opts: ["🍽️", "😴", "🥶"] },
      { id: "k11", skill: "vocab", type: "pic", say: "el avión", opts: ["✈️", "🚌", "🚂"] },
      { id: "k12", skill: "speaking", type: "speak", es: "Me llamo {name}.", en: "My name is {name}." },
    ],
  ],
};
const placementBank = (level) => (level === "k5" ? PLACEMENT_K5 : PLACEMENT_STD);
const isGraded = (it) => it.type !== "speak"; // speaking is measured, never used to gate placement

// Decide what happens after a group of items. Pure, so it can be unit tested.
// Returns { next: "band", band } or { next: "done", passed }.
function placementStep(level, groupIndex, groupAnswers, groupItems) {
  const graded = groupItems.filter(isGraded);
  const right = groupAnswers.filter((a, i) => isGraded(groupItems[i]) && a.score === 1).length;
  const bank = placementBank(level);
  if (groupIndex === -1) {
    const gate = level === "k5" ? 4 : 2;
    return right >= gate ? { next: "band", band: 0 } : { next: "done", passed: 0 };
  }
  const pass = right >= Math.ceil(graded.length * 0.75);
  if (!pass) return { next: "done", passed: groupIndex };
  if (groupIndex + 1 < bank.bands.length) return { next: "band", band: groupIndex + 1 };
  return { next: "done", passed: groupIndex + 1 };
}
function placementResult(profile, answers, passed) {
  const skills = {};
  answers.forEach((a) => {
    if (!skills[a.skill]) skills[a.skill] = [0, 0];
    skills[a.skill][0] += a.score;
    skills[a.skill][1] += 1;
  });
  const startTopic = profile.level === "k5" ? Math.min(passed, 1) : Math.min(passed * 3, 15);
  return { v: 1, date: todayStr(), level: profile.level, passed, startDay: startTopic * 5 + 1, skills, answers: answers.map((a) => ({ id: a.id, s: a.score })) };
}
function skillPct(pair) { return pair && pair[1] ? Math.round((pair[0] / pair[1]) * 100) : null; }
function readSkills(result) {
  const rows = Object.keys(SKILL_META)
    .filter((k) => result && result.skills[k])
    .map((k) => ({ key: k, ...SKILL_META[k], pct: skillPct(result.skills[k]) }));
  const sorted = [...rows].sort((a, b) => b.pct - a.pct);
  const top = sorted[0];
  const strengths = rows.filter((r) => r.pct >= 70);
  const freshStart = rows.every((r) => r.pct < 40);
  const focus = [...rows].sort((a, b) => a.pct - b.pct).filter((r) => r.pct < 70).slice(0, 2);
  return { rows, strengths: strengths.length ? strengths : top && top.pct > 0 ? [top] : [], focus, freshStart };
}

// ============================================================
// PERSONAL PLAN: pace, routine and checkpoints per person
// ============================================================
const CHECKPOINTS = {
  std: [
    { by: "2027-01-15", day: 10, can: "Greet people, introduce yourself and say your age" },
    { by: "2027-02-15", day: 30, can: "Say how you feel and where things are, and order food and drinks" },
    { by: "2027-03-15", day: 50, can: "Ask questions, describe your family and say what you like" },
    { by: "2027-04-15", day: 65, can: "Tell time, handle numbers and prices and talk about your day" },
    { by: GOAL_DATE, day: 85, can: "Restaurant, hotel, train station and directions with no English" },
  ],
  k5: [
    { by: "2027-01-15", day: 3, can: "hola, adiós, gracias, por favor, sí, no" },
    { by: "2027-02-15", day: 10, can: "Names his family and 10 foods" },
    { by: "2027-03-15", day: 20, can: "Says how he feels and counts to 10" },
    { by: "2027-04-15", day: 35, can: "“¿Dónde está el baño?” and “Tengo hambre”" },
    { by: GOAL_DATE, day: 45, can: "Orders his own helado 🍦" },
  ],
};
const ROUTINES = {
  adult: ["🎙 Misión del día, 2 minutes", "One lesson, 12 to 15 minutes", "🎯 Práctica whenever weak words show up", "Spanish podcast or music on the drive"],
  k11: ["🎙 Misión del día", "One lesson", "One Vuelta al Mundo city on Saturdays", "One show a day with Spanish audio"],
  k9: ["🎙 Misión del día", "One lesson", "One Vuelta al Mundo city on Saturdays", "One show a day with Spanish audio"],
  k5: ["🎙 Misión with Mamá or Papá, 1 minute", "Robo-Amigos, 5 minutes", "A short lesson every other day", "Mamá speaks only Spanish at bedtime"],
};
function computePlan(profile, progress) {
  const target = profile.level === "k5" ? 45 : TOTAL_DAYS;
  const done = doneDaySet(progress).size;
  const remaining = Math.max(0, target - done);
  const daysLeft = Math.max(0, daysBetween(todayStr(), GOAL_DATE) || 0);
  const weeksLeft = Math.max(1, daysLeft / 7);
  const perWeek = remaining ? Math.ceil(remaining / weeksLeft) : 0;
  const list = profile.level === "k5" ? CHECKPOINTS.k5 : CHECKPOINTS.std;
  const t = todayStr();
  const checkpoints = list.map((c) => ({ ...c, status: done >= c.day ? "done" : t > c.by ? "behind" : "upcoming" }));
  return { target, done, remaining, daysLeft, perWeek, checkpoints, routine: ROUTINES[profile.level] };
}

// ============================================================
// DAILY SPEAKING MISSION: real phrases for everyday life,
// spoken out loud from day one. Tier 0 everyone, 1 for 9+, 2 for 11+.
// ============================================================
const MISSION_BANK = [
  { es: "¡Hola! Buenos días.", en: "Hi! Good morning.", t: 0 },
  { es: "Gracias.", en: "Thank you.", t: 0 },
  { es: "Por favor.", en: "Please.", t: 0 },
  { es: "Adiós, ¡hasta luego!", en: "Bye, see you later!", t: 0 },
  { es: "Agua, por favor.", en: "Water, please.", t: 0 },
  { es: "Me llamo {name}.", en: "My name is {name}.", t: 0 },
  { es: "Tengo {age} años.", en: "I'm {age} years old.", t: 0, kid: true },
  { es: "¡Qué rico!", en: "So tasty!", t: 0 },
  { es: "Perdón.", en: "Excuse me. / Sorry.", t: 0 },
  { es: "Sí, por favor. No, gracias.", en: "Yes, please. No, thank you.", t: 0 },
  { es: "Quiero un helado, por favor.", en: "I want an ice cream, please.", t: 0 },
  { es: "Tengo hambre.", en: "I'm hungry.", t: 0 },
  { es: "¿Dónde está el baño?", en: "Where is the bathroom?", t: 1 },
  { es: "¿Cuánto cuesta?", en: "How much is it?", t: 1 },
  { es: "No entiendo.", en: "I don't understand.", t: 1 },
  { es: "¿Habla inglés?", en: "Do you speak English?", t: 1 },
  { es: "Una mesa para cinco, por favor.", en: "A table for five, please.", t: 1 },
  { es: "La cuenta, por favor.", en: "The check, please.", t: 1 },
  { es: "Me gusta mucho aprender español.", en: "I really like learning Spanish.", t: 1 },
  { es: "Somos de Estados Unidos.", en: "We're from the United States.", t: 1 },
  { es: "Vivimos en Japón.", en: "We live in Japan.", t: 1 },
  { es: "Estoy perdida.", en: "I'm lost.", t: 1, g: "f" },
  { es: "Estoy perdido.", en: "I'm lost.", t: 1, g: "m" },
  { es: "Quisiera un agua sin gas.", en: "I'd like a still water.", t: 1 },
  { es: "¿Me puede ayudar, por favor?", en: "Can you help me, please?", t: 2 },
  { es: "¿Puede hablar más despacio, por favor?", en: "Can you speak more slowly, please?", t: 2 },
  { es: "¿A qué hora sale el tren?", en: "What time does the train leave?", t: 2 },
  { es: "Quisiera dos entradas, por favor.", en: "I'd like two tickets, please.", t: 2 },
  { es: "¿Qué me recomienda?", en: "What do you recommend?", t: 2 },
  { es: "Tenemos una reserva para cinco personas.", en: "We have a reservation for five people.", t: 2 },
  { es: "¿Está incluido el desayuno?", en: "Is breakfast included?", t: 2 },
  { es: "¿Cómo llego a la catedral?", en: "How do I get to the cathedral?", t: 2 },
  { es: "Es nuestra primera vez aquí.", en: "It's our first time here.", t: 2 },
  { es: "Vamos a ver una película esta noche.", en: "We're going to see a movie tonight.", t: 2 },
];
// Each mission is built from slots: easy, survival, stretch. Within a slot the
// least-practiced phrase wins. A tier counts as mastered once every phrase in it
// has been said 3 times; then that slot moves up a tier. Stretch phrases unlock
// after the first 10 lessons so a beginner's first mission is never the train station.
const MISSION_SLOTS = { k5: [0, 0], k9: [0, 0, 1], k11: [0, 1, 2], adult: [0, 1, 2] };
const MISSION_MAX_TIER = { k5: 0, k9: 1, k11: 2, adult: 2 };
const MASTERED_REPS = 3;
function missionPhrases(profile, name, progress, dateStr) {
  const gender = profile.gender || "m";
  const maxTier = MISSION_MAX_TIER[profile.level];
  const done = doneDaySet(progress).size;
  const pool = MISSION_BANK.filter((m) => m.t <= maxTier && (!m.kid || profile.age) && (!m.g || m.g === gender));
  const counts = progress.mphr || {};
  const rng = mulberry32(hashStr((dateStr || todayStr()) + profile.id));
  const tieBreak = new Map(pool.map((m) => [m.es, rng()]));
  const chosen = [];
  for (let tier of MISSION_SLOTS[profile.level]) {
    if (tier === 2 && done < 10) tier = 1;
    let cands = pool.filter((m) => m.t === tier && !chosen.includes(m));
    while (cands.length && cands.every((m) => (counts[m.es] || 0) >= MASTERED_REPS) && tier < maxTier) {
      tier += 1;
      cands = pool.filter((m) => m.t === tier && !chosen.includes(m));
    }
    if (!cands.length) cands = pool.filter((m) => !chosen.includes(m));
    cands.sort((a, b) => (counts[a.es] || 0) - (counts[b.es] || 0) || tieBreak.get(a.es) - tieBreak.get(b.es));
    if (cands[0]) chosen.push(cands[0]);
  }
  return chosen.map((m) => ({ key: m.es, es: personalize(m.es, profile, name), en: personalize(m.en, profile, name) }));
}
async function loadPlacement(pid) {
  try { const r = await window.storage.get("camino3-placement-" + pid); if (r && r.value) return JSON.parse(r.value); } catch (e) {}
  return null;
}
async function savePlacement(pid, v) { try { await window.storage.set("camino3-placement-" + pid, JSON.stringify(v)); } catch (e) {} }


// ============================================================
// SPACED REPETITION (SRS), the app remembers what each person
// gets wrong and resurfaces it at expanding intervals
// ============================================================
const SR_INTERVALS = [0, 1, 2, 4, 8, 16]; // days until next review, by strength 0-5
async function loadSRS(pid) {
  try { const r = await window.storage.get("camino3-srs-" + pid); if (r && r.value) return JSON.parse(r.value); } catch (e) {}
  return {};
}
async function saveSRS(pid, m) { try { await window.storage.set("camino3-srs-" + pid, JSON.stringify(m)); } catch (e) {} }
function srsUpdate(map, sr, ok) {
  const e = map[sr.k] || { ...sr, strength: 0, misses: 0, seen: 0, due: todayStr() };
  e.seen += 1;
  if (ok) e.strength = Math.min(5, (e.strength || 0) + 1);
  else { e.strength = Math.max(0, (e.strength || 0) - 2); e.misses += 1; }
  const d = new Date();
  d.setDate(d.getDate() + SR_INTERVALS[e.strength]);
  e.due = localDate(d);
  map[sr.k] = e;
  return map;
}
function srsDue(map) {
  const t = todayStr();
  return Object.values(map).filter((e) => e.due <= t).sort((a, b) => (a.strength - b.strength) || (b.misses - a.misses));
}
const ALL_WORDS = Object.values(THEMES).flat();
const ALL_PHRASES = TOPICS.flatMap((t) => [
  ...(t.phr || []).map((p) => ({ es: p.es, en: p.en })),
  ...(t.builds || []).map((b) => ({ es: b.es, en: b.en })),
]);
function srsExercise(rng, e, level) {
  const srTag = { k: e.k, en: e.en, emoji: e.emoji, kind: e.kind, theme: e.theme, tense: e.tense };
  if (e.kind === "verb") {
    const inf = e.k.split(":")[0];
    if (!VERBS[inf]) return null;
    const gram = { tense: e.tense || "pres", verbs: [inf] };
    const ex = level === "k5" ? genConjMC(rng, gram) : genConjFill(rng, gram);
    return { ...ex, sr: srTag };
  }
  if (e.kind === "phrase") {
    const others = shuffle(rng, ALL_PHRASES.filter((p) => p.es !== e.k)).slice(0, 2);
    if (others.length < 2) return null;
    if (level === "adult" || level === "k11") {
      return { t: "type", q: `Translate: "${e.en}"`, a: acc(e.k), say: e.k, alt: [e.k, ...others.map((p) => p.es)], sr: srTag };
    }
    const opts = shuffle(rng, [e.en, ...others.map((p) => p.en)]);
    return { t: "mc", q: e.k, opts, a: opts.indexOf(e.en), say: e.k, sr: srTag };
  }
  const distract = shuffle(rng, ALL_WORDS.filter((w) => w.es !== e.k && w.en !== e.en)).slice(0, 2);
  if (distract.length < 2) return null;
  const roll = rng();
  if (roll < 0.3) {
    const opts = shuffle(rng, [e.en, ...distract.map((w) => w.en)]);
    return { t: "mc", q: `What does "${e.k}" mean?`, opts, a: opts.indexOf(e.en), say: e.k, sr: srTag };
  }
  if (roll < 0.55) {
    const opts = shuffle(rng, [e.en, ...distract.map((w) => w.en)]);
    return { t: "listen", text: e.k, q: "What did you hear?", opts, a: opts.indexOf(e.en), sr: srTag };
  }
  if (roll < 0.8 || level === "k5" || level === "k9") {
    const opts = shuffle(rng, [e.k, ...distract.map((w) => w.es)]);
    return { t: "mc", q: `How do you say "${e.en}"?`, opts, a: opts.indexOf(e.k), say: e.k, sr: srTag };
  }
  return { t: "type", q: `Translate: "${e.en}"`, a: [e.k, e.k.replace(/^(el|la|los|las) /, "")], say: e.k, alt: [e.k, ...distract.map((w) => w.es)], sr: srTag };
}


// ============================================================
// UI ATOMS
// ============================================================
function AudioBtn({ text, big, slow }) {
  return (
    <span className="inline-flex gap-2">
      <button onClick={() => speak(text)} title="Listen" aria-label={"Listen: " + text}
        className={`inline-flex items-center justify-center rounded-full bg-sky-900/50 text-sky-300 hover:bg-sky-800 transition-colors ${big ? "w-12 h-12 text-xl" : "w-9 h-9 text-base"}`}>🔊</button>
      {slow && (
        <button onClick={() => speak(text, 0.55)} title="Slow" aria-label={"Slow: " + text}
          className={`inline-flex items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors ${big ? "w-12 h-12 text-xl" : "w-9 h-9 text-base"}`}>🐢</button>
      )}
    </span>
  );
}
function ChunkyBtn({ children, onClick, color = "green", disabled, full }) {
  const styles = {
    green: "bg-emerald-500 border-emerald-700 text-white hover:bg-emerald-400",
    blue: "bg-sky-500 border-sky-700 text-white hover:bg-sky-400",
    gray: "bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700",
    red: "bg-rose-500 border-rose-700 text-white hover:bg-rose-400",
  };
  return (
    <button onClick={onClick} disabled={disabled}
      className={`${full ? "w-full" : ""} px-6 py-3 rounded-2xl font-extrabold tracking-wide uppercase text-sm border-b-4 active:border-b-0 active:translate-y-1 transition-all disabled:opacity-40 disabled:cursor-not-allowed ${styles[color]}`}>
      {children}
    </button>
  );
}

// ============================================================
// EXERCISE COMPONENTS
// ============================================================

// ---------- SPEECH RECOGNITION, the app listens and scores pronunciation ----------
function scoreSpeech(transcript, target) {
  const t = stripAccents(clean(target)).split(" ");
  const said = stripAccents(clean(transcript)).split(" ");
  const bag = [...said];
  let hit = 0;
  const marks = t.map((w) => {
    const i = bag.indexOf(w);
    if (i !== -1) { bag.splice(i, 1); hit++; return true; }
    return false;
  });
  return { pct: t.length ? Math.round((hit / t.length) * 100) : 0, marks };
}
function MicCheck({ es, onPass, label }) {
  const [state, setState] = useState("idle"); // idle | listening | result | denied | error
  const [res, setRes] = useState(null);
  const [tries, setTries] = useState(0);
  const recRef = useRef(null);
  const supported = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  useEffect(() => { setState("idle"); setRes(null); setTries(0); }, [es]);
  const start = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    try {
      const r = new SR();
      recRef.current = r;
      const v = getSpanishVoice();
      r.lang = v && v.lang ? v.lang : "es-MX";
      r.interimResults = false;
      r.maxAlternatives = 3;
      r.onresult = (e) => {
        let best = { pct: -1, marks: [], transcript: "" };
        for (let i = 0; i < e.results[0].length; i++) {
          const tr = e.results[0][i].transcript;
          const s = scoreSpeech(tr, es);
          if (s.pct > best.pct) best = { ...s, transcript: tr };
        }
        setRes(best);
        setState("result");
        setTries((x) => x + 1);
        if (best.pct >= 90) speak("¡Excelente!");
      };
      r.onerror = (e) => setState(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : "error");
      r.onend = () => setState((s) => (s === "listening" ? "idle" : s));
      r.start();
      setState("listening");
      setRes(null);
    } catch (err) { setState("error"); }
  };
  if (!supported) {
    return <p className="text-[11px] text-slate-500 font-semibold mb-3">🎤 Voice check isn't available in this browser, use the buttons below. (In Chrome, or with the app published to GitHub Pages, it listens and grades you for real.)</p>;
  }
  const words = es.replace(/[¿?¡!.,;:]/g, "").split(" ");
  return (
    <div className="mb-4">
      {state === "idle" && <ChunkyBtn onClick={start} color="blue" full>🎤 {label || "Dilo, te escucho"}</ChunkyBtn>}
      {state === "listening" && (
        <div className="py-3 text-center">
          <div className="text-4xl animate-pulse mb-1">🎤</div>
          <p className="font-extrabold text-rose-500">Escuchando… habla ahora</p>
          <button onClick={() => { try { recRef.current && recRef.current.stop(); } catch (e) {} }} className="text-xs text-slate-500 font-bold underline mt-1">detener</button>
        </div>
      )}
      {(state === "denied" || state === "error") && (
        <p className="text-[11px] text-amber-400 font-semibold mb-2">🎤 {state === "denied" ? "Mic permission is blocked here" : "The mic couldn't start"}, use the buttons below. For real voice grading, open the app in Chrome or publish it to GitHub Pages like your other apps.</p>
      )}
      {state === "result" && res && (
        <div className={`rounded-2xl border-2 p-4 text-center ${res.pct >= 70 ? "bg-emerald-900/40 border-emerald-600" : "bg-amber-900/40 border-amber-600"}`}>
          <p className="text-sm font-bold text-slate-400 mb-1">Te escuché: “{res.transcript || "…"}”</p>
          <p className="text-lg font-extrabold mb-1">
            {words.map((w, i) => (
              <span key={i} className={res.marks[i] ? "text-emerald-400" : "text-rose-500 underline decoration-2"}>{w} </span>
            ))}
          </p>
          <p className={`font-extrabold text-3xl mb-3 ${res.pct >= 90 ? "text-emerald-400" : res.pct >= 70 ? "text-emerald-500" : "text-amber-400"}`}>{res.pct}%</p>
          {res.pct >= 70 ? (
            <ChunkyBtn onClick={() => onPass(res.pct)} full>{res.pct >= 90 ? "¡Perfecto! Continuar →" : "¡Muy bien! Continuar →"}</ChunkyBtn>
          ) : (
            <div className="grid gap-2">
              <div className="flex items-center justify-center gap-2 text-sm font-bold text-slate-300">Escucha y repite: <AudioBtn text={es} slow /></div>
              <ChunkyBtn onClick={start} color="blue" full>🎤 Otra vez · intento {tries + 1}</ChunkyBtn>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ExerciseCard({ ex, onSilent }) {
  const w = ex.word;
  useEffect(() => { setTimeout(() => speak(w.es), 300); }, [ex]);
  return (
    <div className="text-center py-4">
      <div className="text-xs font-extrabold tracking-widest uppercase text-violet-400 bg-violet-900/40 inline-block px-3 py-1 rounded-full mb-5">✨ New word</div>
      {w.emoji && <div className="text-6xl mb-3">{w.emoji}</div>}
      <div className="text-3xl font-extrabold text-slate-100 mb-1">{w.es}</div>
      <div className="text-lg font-semibold text-slate-400 mb-5">{w.en}</div>
      <div className="mb-6"><AudioBtn text={w.es} big slow /></div>
      <ChunkyBtn onClick={() => onSilent(2)} color="blue" full>Got it →</ChunkyBtn>
    </div>
  );
}

function ExerciseDialogue({ ex, onSilent }) {
  const [step, setStep] = useState(0);
  const [showEn, setShowEn] = useState(ex.mode === "teach");
  const d = ex.d;
  useEffect(() => { setStep(0); setShowEn(ex.mode === "teach"); }, [ex]);
  useEffect(() => { if (d.lines[step]) speak(d.lines[step].es); }, [step]);
  const done = step >= d.lines.length - 1 ? false : false;
  return (
    <div>
      <div className="text-xs font-extrabold tracking-widest uppercase text-indigo-400 bg-indigo-900/40 inline-block px-3 py-1 rounded-full mb-2">💬 Dialogue {ex.mode === "listen" ? "· listening" : ""}</div>
      <p className="text-lg font-extrabold text-slate-100 mb-1">{d.title}</p>
      <p className="text-sm text-slate-400 font-medium mb-4">{d.ctx}</p>
      <div className="grid gap-2 mb-4">
        {d.lines.slice(0, step + 1).map((l, i) => (
          <div key={i} className={`max-w-[90%] rounded-2xl px-4 py-3 ${l.sp === 0 ? "bg-slate-800 self-start" : "bg-sky-900/50 self-end ml-auto"}`}>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 mb-0.5">{d.roles[l.sp]}</div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-100">{ex.mode === "listen" && i === step && !showEn ? "· · ·" : l.es}</span>
              <AudioBtn text={l.es} />
            </div>
            {showEn && <div className="text-sm text-slate-400 font-medium mt-0.5">{l.en}</div>}
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        {ex.mode === "listen" && !showEn && <ChunkyBtn onClick={() => setShowEn(true)} color="gray">Show text</ChunkyBtn>}
        {step < d.lines.length - 1 ? (
          <ChunkyBtn onClick={() => setStep(step + 1)} color="blue" full>Next line →</ChunkyBtn>
        ) : (
          <ChunkyBtn onClick={() => onSilent(5)} full>Finish dialogue →</ChunkyBtn>
        )}
      </div>
    </div>
  );
}

function ExerciseBuild({ ex, onResult }) {
  const [chosen, setChosen] = useState([]);
  const [avail, setAvail] = useState(ex.tiles.map((t, i) => ({ t, i })));
  const [done, setDone] = useState(false);
  useEffect(() => { setChosen([]); setAvail(ex.tiles.map((t, i) => ({ t, i }))); setDone(false); }, [ex]);
  const submit = () => {
    if (done) return;
    setDone(true);
    const ok = chosen.map((c) => c.t).join(" ") === ex.answer.join(" ");
    if (ok) setTimeout(() => speak(ex.es), 300);
    onResult(ok, ex.es, null);
  };
  return (
    <div>
      <div className="text-xs font-extrabold tracking-widest uppercase text-amber-400 bg-amber-900/40 inline-block px-3 py-1 rounded-full mb-3">🧩 Build the sentence</div>
      <p className="text-xl font-bold text-slate-100 mb-5">“{ex.en}”</p>
      <div className="min-h-[3.5rem] border-b-2 border-dashed border-slate-600 flex flex-wrap gap-2 pb-2 mb-5">
        {chosen.map((c, i) => (
          <button key={c.i} disabled={done} onClick={() => { setChosen(chosen.filter((_, j) => j !== i)); setAvail([...avail, c]); }}
            className="px-3 py-2 rounded-xl bg-sky-900/50 border-2 border-sky-600 font-bold text-sky-200">{c.t}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mb-6">
        {avail.map((c) => (
          <button key={c.i} disabled={done} onClick={() => { setAvail(avail.filter((x) => x.i !== c.i)); setChosen([...chosen, c]); }}
            className="px-3 py-2 rounded-xl bg-slate-800 border-2 border-slate-600 font-bold text-slate-200 hover:border-slate-500">{c.t}</button>
        ))}
      </div>
      {!done && <ChunkyBtn onClick={submit} disabled={!chosen.length} full>Check</ChunkyBtn>}
    </div>
  );
}

function ExerciseLadder({ ex, level, onResult }) {
  const [step, setStep] = useState(0);
  const [val, setVal] = useState("");
  const [misses, setMisses] = useState(0);
  const [state, setState] = useState("ask"); // ask | revealed | wrong
  const inputRef = useRef(null);
  const typing = level === "adult" || level === "k11";
  useEffect(() => { setStep(0); setVal(""); setMisses(0); setState("ask"); }, [ex]);
  const cur = ex.steps[step];
  const advance = (missed) => {
    if (missed) setMisses((m) => m + 1);
    speak(cur.es);
    if (step + 1 >= ex.steps.length) {
      const m = misses + (missed ? 1 : 0);
      setTimeout(() => onResult(m === 0, m > 0 ? ex.steps[ex.steps.length - 1].es : null, m > 0 ? "Ladder complete, replay the audio and say the full sentence once more." : null), 500);
    } else { setStep(step + 1); setVal(""); setState("ask"); }
  };
  const check = () => {
    const res = checkTyped(val, cur.a);
    if (res.ok) { setState("revealed"); setTimeout(() => advance(false), 900); }
    else setState("wrong");
  };
  return (
    <div>
      <div className="text-xs font-extrabold tracking-widest uppercase text-teal-300 bg-teal-900/40 inline-block px-3 py-1 rounded-full mb-3">🪜 Sentence ladder · step {step + 1}/{ex.steps.length}</div>
      <div className="grid gap-1 mb-4">
        {ex.steps.slice(0, step).map((s, i) => (
          <div key={i} className="text-emerald-300 font-bold text-sm">✓ {s.es}</div>
        ))}
      </div>
      <p className="text-xl font-extrabold text-slate-100 mb-4">Say / write: “{cur.en}”</p>
      {typing ? (
        <div>
          <input ref={inputRef} value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && check()}
            placeholder="Type in Spanish…" disabled={state === "revealed"}
            className="w-full px-5 py-4 rounded-2xl border-2 border-slate-600 focus:border-sky-500 focus:outline-none text-lg font-semibold text-slate-100 bg-slate-800 placeholder:text-slate-500" />
          <div className="flex gap-2 mt-3 mb-4 flex-wrap">
            {["á", "é", "í", "ó", "ú", "ñ", "¿", "¡"].map((c) => (
              <button key={c} onClick={() => { setVal(val + c); inputRef.current && inputRef.current.focus(); }}
                className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-slate-200 text-lg">{c}</button>
            ))}
          </div>
          {state === "wrong" && (
            <div className="bg-rose-900/40 border-2 border-rose-700 rounded-2xl p-3 mb-3">
              <p className="text-rose-300 font-bold text-sm">Answer: {cur.es} <AudioBtn text={cur.es} /></p>
              <button onClick={() => advance(true)} className="text-rose-400 font-extrabold text-sm mt-1 underline">Continue →</button>
            </div>
          )}
          {state === "revealed" && <p className="text-emerald-400 font-extrabold mb-3">✓ {cur.es}</p>}
          {state === "ask" && <ChunkyBtn onClick={check} disabled={!val.trim()} full>Check</ChunkyBtn>}
        </div>
      ) : (
        <div>
          {state === "ask" ? (
            <ChunkyBtn onClick={() => setState("revealed")} color="blue" full>I said it, show me</ChunkyBtn>
          ) : (
            <div className="text-center">
              <div className="bg-teal-900/40 border-2 border-teal-700 rounded-2xl p-4 mb-4">
                <p className="text-xl font-extrabold text-teal-200 mb-2">{cur.es}</p>
                <AudioBtn text={cur.es} big slow />
              </div>
              <MicCheck es={cur.es} onPass={() => advance(false)} label="Repítelo, te escucho" />
              <div className="grid grid-cols-2 gap-3">
                <ChunkyBtn onClick={() => advance(true)} color="gray">Missed it</ChunkyBtn>
                <ChunkyBtn onClick={() => advance(false)}>Nailed it</ChunkyBtn>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ExerciseMC({ ex, onResult, listen, kidMode }) {
  const [picked, setPicked] = useState(null);
  const [done, setDone] = useState(false);
  useEffect(() => { setPicked(null); setDone(false); if (listen) setTimeout(() => speak(ex.text), 350); }, [ex]);
  const submit = () => {
    if (picked === null) return;
    setDone(true);
    const ok = picked === ex.a;
    if (ok && ex.say) setTimeout(() => speak(ex.say), 350);
    onResult(ok, ex.opts[ex.a], ex.note);
  };
  return (
    <div>
      {listen && (
        <div className="flex items-center gap-3 mb-4"><AudioBtn text={ex.text} big slow /><span className="text-slate-400 text-sm font-semibold">Tap to replay</span></div>
      )}
      <p className={`font-bold text-slate-100 mb-5 ${kidMode ? "text-2xl" : "text-xl"}`}>{ex.q}</p>
      <div className="grid gap-3">
        {ex.opts.map((o, i) => (
          <button key={i} disabled={done} onClick={() => setPicked(i)}
            className={`text-left px-5 py-4 rounded-2xl border-2 font-semibold transition-all ${kidMode ? "text-xl" : "text-lg"} ${
              picked === i ? "border-sky-500 bg-sky-900/40 text-sky-200" : "border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500"
            } ${done && i === ex.a ? "border-emerald-500 bg-emerald-900/40" : ""} ${done && picked === i && i !== ex.a ? "border-rose-400 bg-rose-900/40" : ""}`}>
            {o}
          </button>
        ))}
      </div>
      {!done && <div className="mt-6"><ChunkyBtn onClick={submit} disabled={picked === null} full>Check</ChunkyBtn></div>}
    </div>
  );
}

function ExerciseType({ ex, isFill, onResult }) {
  const [val, setVal] = useState("");
  const [done, setDone] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => { setVal(""); setDone(false); setTimeout(() => inputRef.current && inputRef.current.focus(), 100); }, [ex]);
  const submit = () => {
    if (!val.trim() || done) return;
    setDone(true);
    const res = checkTyped(val, ex.a);
    if (res.ok && ex.say) setTimeout(() => speak(ex.say), 400);
    onResult(res.ok, ex.a[0], res.ok && !res.exact ? `Almost perfect, watch the accents: ${res.correct || ex.a[0]}` : ex.hint && !res.ok ? "Hint next time: " + ex.hint : null);
  };
  return (
    <div>
      <p className="text-xl font-bold text-slate-100 mb-2">{isFill ? "Fill in the blank" : "Translate"}</p>
      <p className="text-lg text-slate-300 mb-5">{ex.q}</p>
      {ex.hint && !done && <p className="text-sm text-amber-300 bg-amber-900/40 rounded-xl px-3 py-2 mb-4 inline-block">💡 {ex.hint}</p>}
      <input ref={inputRef} value={val} disabled={done} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="Type in Spanish…"
        className="w-full px-5 py-4 rounded-2xl border-2 border-slate-600 focus:border-sky-500 focus:outline-none text-lg font-semibold text-slate-100 bg-slate-800" />
      <div className="flex gap-2 mt-3 mb-4 flex-wrap">
        {["á", "é", "í", "ó", "ú", "ñ", "¿", "¡"].map((c) => (
          <button key={c} disabled={done} onClick={() => { setVal(val + c); inputRef.current && inputRef.current.focus(); }}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-slate-200 text-lg">{c}</button>
        ))}
      </div>
      {!done && <ChunkyBtn onClick={submit} disabled={!val.trim()} full>Check</ChunkyBtn>}
    </div>
  );
}

function ExerciseMatch({ ex, onResult, kidMode }) {
  const [left, setLeft] = useState([]);
  const [right, setRight] = useState([]);
  const [selL, setSelL] = useState(null);
  const [selR, setSelR] = useState(null);
  const [solved, setSolved] = useState([]);
  const [shake, setShake] = useState(null);
  const [misses, setMisses] = useState(0);
  const doneRef = useRef(false);
  useEffect(() => {
    const sh = (arr) => [...arr].sort(() => Math.random() - 0.5);
    setLeft(sh(ex.pairs.map((p, i) => ({ text: p[0], id: i }))));
    setRight(sh(ex.pairs.map((p, i) => ({ text: p[1], id: i }))));
    setSolved([]); setSelL(null); setSelR(null); setMisses(0); doneRef.current = false;
  }, [ex]);
  useEffect(() => {
    if (selL !== null && selR !== null) {
      if (selL === selR) {
        const ns = [...solved, selL];
        setSolved(ns);
        speak(ex.pairs[selL][0].replace(/\s*\p{Extended_Pictographic}+\s*$/u, ""));
        setSelL(null); setSelR(null);
        if (ns.length === ex.pairs.length && !doneRef.current) {
          doneRef.current = true;
          setTimeout(() => onResult(misses === 0, null, misses > 0 ? "Matched, a few slips, they'll come back around." : null), 600);
        }
      } else {
        setMisses((m) => m + 1);
        setShake(selR);
        setTimeout(() => { setShake(null); setSelL(null); setSelR(null); }, 450);
      }
    }
  }, [selL, selR]);
  const cell = (item, side, sel, setSel) => {
    const isSolved = solved.includes(item.id);
    const isSel = sel === item.id;
    const isShake = side === "R" && shake === item.id;
    return (
      <button key={side + item.id} disabled={isSolved} onClick={() => setSel(item.id)}
        className={`w-full px-3 py-3 rounded-2xl border-2 font-semibold transition-all ${kidMode ? "text-lg" : ""} ${
          isSolved ? "border-emerald-600 bg-emerald-900/40 text-emerald-400" : isSel ? "border-sky-500 bg-sky-900/40 text-sky-200" : "border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500"
        } ${isShake ? "border-rose-400 bg-rose-900/40" : ""}`}>
        {item.text}
      </button>
    );
  };
  return (
    <div>
      <p className="text-xl font-bold text-slate-100 mb-5">Match the pairs</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-3">{left.map((i) => cell(i, "L", selL, setSelL))}</div>
        <div className="grid gap-3">{right.map((i) => cell(i, "R", selR, setSelR))}</div>
      </div>
    </div>
  );
}

function ExerciseSpeak({ ex, onResult }) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => setRevealed(false), [ex]);
  const pass = (pct) => onResult(true, null, pct ? `🎤 Reconocido al ${pct}%${pct >= 90 ? ", pronunciación excelente" : ", buena pronunciación"}` : null);
  return (
    <div className="text-center">
      <div className="text-xs font-extrabold tracking-widest uppercase text-teal-300 bg-teal-900/40 inline-block px-3 py-1 rounded-full mb-4">🎙 Speaking</div>
      <p className="text-lg text-slate-400 font-semibold mb-2">Say this out loud in Spanish:</p>
      <p className="text-2xl font-extrabold text-slate-100 mb-6">“{ex.en}”</p>
      {!revealed ? (
        <div>
          <MicCheck es={ex.es} onPass={pass} label="Dilo de memoria, te escucho" />
          <ChunkyBtn onClick={() => setRevealed(true)} color="gray" full>Show me the Spanish</ChunkyBtn>
        </div>
      ) : (
        <div>
          <div className="bg-teal-900/40 border-2 border-teal-700 rounded-3xl p-5 mb-4">
            <p className="text-2xl font-extrabold text-teal-200 mb-3">{ex.es}</p>
            <AudioBtn text={ex.es} big slow />
            <p className="text-sm text-teal-300 mt-2 font-semibold">Listen, then say it, the mic will grade you.</p>
          </div>
          {ex.coach && <p className="text-sm text-slate-400 mb-4 italic">{ex.coach}</p>}
          <MicCheck es={ex.es} onPass={pass} label="Repítelo, te escucho" />
          <div className="grid grid-cols-2 gap-3">
            <ChunkyBtn onClick={() => onResult(false, ex.es, "No sweat, it comes back around.")} color="gray">Missed it</ChunkyBtn>
            <ChunkyBtn onClick={() => onResult(true, null, null)}>Nailed it</ChunkyBtn>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// ARCADE, games powered by words already learned
// ============================================================
function learnedWordPool(progress, level) {
  const topics = new Set();
  doneDaySet(progress).forEach((d) => topics.add(Math.floor((d - 1) / 5)));
  // always include the current (next unlocked) topic so day-1 players have words
  const cs = doneDaySet(progress);
  let next = 1;
  for (let d = 1; d <= TOTAL_DAYS; d++) { if (!cs.has(d)) { next = d; break; } }
  topics.add(Math.floor((next - 1) / 5));
  let pool = [];
  topics.forEach((ti) => { const t = TOPICS[ti]; if (t) pool.push(...vocabPool(t.theme, level)); });
  const seen = new Set();
  return pool.filter((w) => { if (seen.has(w.es)) return false; seen.add(w.es); return true; });
}
async function loadArcade(pid) {
  try { const r = await window.storage.get("camino3-arcade-" + pid); if (r && r.value) return JSON.parse(r.value); } catch (e) {}
  return { badges: 0, stamps: {} };
}
async function saveArcade(pid, a) { try { await window.storage.set("camino3-arcade-" + pid, JSON.stringify(a)); } catch (e) {} }
async function loadLeaderboard() { try { const r = await window.storage.get("camino3-familia", true); if (r && r.value) return JSON.parse(r.value); } catch (e) {} return {}; }
async function updateLeaderboard(pid, entry) {
  try {
    let entries = {};
    try { const r = await window.storage.get("camino3-familia", true); if (r && r.value) entries = JSON.parse(r.value); } catch (e) {}
    entries[pid] = { ...entry, ts: Date.now() };
    await window.storage.set("camino3-familia", JSON.stringify(entries), true);
    return entries;
  } catch (e) { return null; }
}

// ============================================================
// FAMILY PROTOCOL, weekly real-world habits, verified by mamá.
// Shared data (whole family sees one record). Only a human sign-off
// counts here; the app is not the judge.
// ============================================================
const PROTOCOL_ITEMS = [
  { id: "dinner1", icon: "🍽️", title: "Cena en español", subtitle: "One dinner, Spanish only, everyone" },
  { id: "dinner2", icon: "🍽️", title: "Segunda cena en español", subtitle: "Second Spanish-only dinner this week" },
  { id: "cuentame", icon: "💬", title: "Cuéntame tu día", subtitle: "Everyone reports their day in Spanish, mamá corrects" },
  { id: "show", icon: "📺", title: "Programa en español", subtitle: "Kids watch one show/movie with Spanish audio" },
  { id: "mama5", icon: "👶", title: "Mamá + peque, solo español", subtitle: "30 min of mamá speaking only Spanish with the youngest" },
  { id: "sunday", icon: "⛪", title: "Hora familiar del domingo", subtitle: "One hour, whole family, Spanish only" },
];
const defaultProtocol = { weekKey: null, signed: {}, streak: 0, counted: false };
function mondayOf(d) {
  const dt = new Date(d);
  const day = dt.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  dt.setDate(dt.getDate() + diff);
  dt.setHours(0, 0, 0, 0);
  return localDate(dt);
}
async function loadProtocol() {
  try { const r = await window.storage.get("camino3-protocol", true); if (r && r.value) return { ...defaultProtocol, ...JSON.parse(r.value) }; } catch (e) {}
  return { ...defaultProtocol };
}
async function saveProtocol(p) { try { await window.storage.set("camino3-protocol", JSON.stringify(p), true); } catch (e) {} }
function rolloverProtocol(p) {
  const wk = mondayOf(new Date());
  if (p.weekKey === wk) return p;
  return { weekKey: wk, signed: {}, streak: p.counted ? p.streak : 0, counted: false };
}

function FamilyProtocol({ protocol, onSign, onExit }) {
  const [justSignedId, setJustSignedId] = useState(null);
  const total = PROTOCOL_ITEMS.length;
  const done = Object.keys(protocol.signed || {}).length;
  const pct = Math.round((done / total) * 100);
  const complete = done >= total;
  const sign = (id) => { setJustSignedId(id); onSign(id); };
  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-16">
      <button onClick={onExit} className="text-slate-400 font-bold mb-4">✕ Cerrar</button>

      <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "linear-gradient(135deg,#B45309,#D97706)" }}>
        <div className="flex items-center justify-between mb-1">
          <div>
            <div className="text-xs font-extrabold tracking-widest uppercase opacity-80">Semana del {protocol.weekKey}</div>
            <h1 className="text-2xl font-extrabold">🏡 Protocolo Familiar</h1>
          </div>
          <div className="text-center">
            <div className="text-2xl font-extrabold">🔥{protocol.streak || 0}</div>
            <div className="text-[9px] font-extrabold uppercase tracking-wide opacity-80">semanas</div>
          </div>
        </div>
        <p className="text-sm font-semibold opacity-90 mt-2">Real-life Spanish, verified by mamá, not the app.</p>
        <div className="mt-4 h-3 bg-white/25 rounded-full overflow-hidden">
          <div className="h-full bg-white rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
        <div className="text-xs font-bold mt-1 opacity-90">{done}/{total} completado esta semana</div>
      </div>

      <div className="grid gap-3 mb-4">
        {PROTOCOL_ITEMS.map((item) => {
          const stamp = protocol.signed && protocol.signed[item.id];
          return (
            <div key={item.id} className={`bg-slate-800 rounded-3xl border-2 p-4 transition-all ${stamp ? "border-emerald-700" : "border-slate-700"}`}>
              <div className="flex items-start gap-3">
                <div className="text-2xl">{item.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className={`font-extrabold ${stamp ? "text-slate-500 line-through decoration-2" : "text-slate-100"}`}>{item.title}</div>
                  <div className="text-xs text-slate-400 font-medium mt-0.5">{item.subtitle}</div>
                  <div className="mt-2">
                    {stamp ? (
                      <div className="flex items-center gap-2 text-emerald-400 font-extrabold text-sm">
                        <span className="inline-block" style={{ transform: "rotate(-6deg)" }}>✓ Mamá firmó</span>
                        <span className="text-[10px] text-slate-500 font-bold">{stamp}</span>
                      </div>
                    ) : (
                      <button onClick={() => sign(item.id)}
                        className="px-4 py-2 rounded-xl border-2 border-dashed border-amber-400 text-amber-300 font-extrabold text-xs hover:bg-amber-900/40 transition-colors">
                        ✍️ Mamá firma
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className={`rounded-3xl p-5 text-center border-2 border-dashed ${complete ? "bg-emerald-900/40 border-emerald-600" : "bg-amber-900/40 border-amber-600"}`}>
        {complete ? (
          <>
            <div className="text-3xl mb-1">🎉</div>
            <p className="font-extrabold text-emerald-300 mb-1">¡Semana completa!</p>
            <p className="text-xs text-emerald-400 font-semibold">Bonus activo: double Robo-Amigos energy + double World Tour points, all week.</p>
          </>
        ) : (
          <>
            <div className="text-2xl mb-1">🎁</div>
            <p className="font-extrabold text-amber-300 text-sm">Finish the week for bonus energy + points in the kids' games</p>
          </>
        )}
      </div>
      <p className="text-center text-[11px] text-slate-500 font-semibold mt-4">Resets every Monday · only mamá can sign items · streak only grows if the whole week is signed</p>
    </div>
  );
}

// ---------- ROBO-AMIGOS (age 5), original transforming robot heroes ----------
const ROBOTS = [
  { v: "🚗", n: "Turbo" }, { v: "🚒", n: "Blaze" }, { v: "🚓", n: "Patrulla" }, { v: "✈️", n: "Jet" },
  { v: "🚜", n: "Fuerza" }, { v: "🚁", n: "Cielo" }, { v: "🚂", n: "Trueno" }, { v: "🛻", n: "Cañón" },
];
function RoboRescate({ profile, names, progress, protocol, onExit }) {
  const [arc, setArc] = useState(null);
  const [pool, setPool] = useState([]);
  const [q, setQ] = useState(null);
  const [energy, setEnergy] = useState(0);
  const [wrongId, setWrongId] = useState(null);
  const [stage, setStage] = useState("play"); // play | t0 | t1 | t2
  const protocolBonus = !!(protocol && Object.keys(protocol.signed || {}).length >= PROTOCOL_ITEMS.length);
  const boost = (progress.lastDate === todayStr() ? 2 : 1) * (protocolBonus ? 2 : 1);
  const NEED = 8;
  const rngRef = useRef(mulberry32(Date.now() % 999983));

  useEffect(() => {
    (async () => {
      const a = await loadArcade(profile.id);
      setArc(a);
      let p = learnedWordPool(progress, "k5").filter((w) => w.emoji);
      if (p.length < 6) {
        const extra = [...THEMES.food, ...THEMES.house, ...THEMES.family].filter((w) => w.emoji && w.k5);
        const seen = new Set(p.map((w) => w.es));
        p = [...p, ...extra.filter((w) => !seen.has(w.es))];
      }
      setPool(p);
    })();
  }, []);
  useEffect(() => { if (pool.length) nextQ(pool); }, [pool]);

  const nextQ = (p) => {
    const rng = rngRef.current;
    const word = pick(rng, p);
    const opts = shuffle(rng, [word, ...shuffle(rng, p.filter((w) => w.emoji !== word.emoji && w.es !== word.es)).slice(0, 2)]);
    setQ({ word, opts });
    setWrongId(null);
    setTimeout(() => speak(word.es), 350);
  };
  const answer = (w) => {
    if (!q || stage !== "play") return;
    if (w.es === q.word.es) {
      const e = energy + boost;
      if (e >= NEED) { setEnergy(NEED); doTransform(); }
      else { setEnergy(e); speak(pick(rngRef.current, ["¡Muy bien!", "¡Excelente!", "¡Súper!"])); setTimeout(() => nextQ(pool), 700); }
    } else {
      setWrongId(w.es);
      speak(q.word.es);
      setTimeout(() => setWrongId(null), 600);
    }
  };
  const doTransform = () => {
    setStage("t0");
    setTimeout(() => setStage("t1"), 800);
    setTimeout(() => { setStage("t2"); speak("¡Transformación completa! ¡Eres un héroe!"); }, 1400);
    const na = { ...(arc || { badges: 0, stamps: {} }), badges: (arc ? arc.badges : 0) + 1 };
    setArc(na);
    saveArcade(profile.id, na);
    updateLeaderboard(profile.id, { name: names[profile.id] || profile.label, emoji: profile.emoji, badges: na.badges, stamps: Object.keys(na.stamps || {}).length, score: 0 });
  };
  const again = () => { setEnergy(0); setStage("play"); nextQ(pool); };

  if (!arc || !q) return <div className="min-h-screen flex items-center justify-center text-slate-500 font-extrabold">🤖 …</div>;
  const robot = ROBOTS[arc.badges % ROBOTS.length];

  if (stage !== "play") {
    return (
      <div className="max-w-lg mx-auto px-4 py-10 text-center">
        <div className={`text-8xl mb-6 inline-block ${stage === "t0" ? "animate-spin" : stage === "t1" ? "animate-ping" : "animate-bounce"}`}>
          {stage === "t0" ? robot.v : stage === "t1" ? "⚡" : "🤖"}
        </div>
        {stage === "t2" && (
          <div>
            <h2 className="text-3xl font-extrabold text-slate-100 mb-1">¡TRANSFORMACIÓN!</h2>
            <p className="text-lg font-bold text-violet-400 mb-2">{robot.v} {robot.n} es un robot 🤖</p>
            <p className="text-slate-400 font-semibold mb-6">Robots rescatados: {arc.badges} 🏅</p>
            <div className="flex gap-2 mb-3 justify-center flex-wrap">
              {ROBOTS.slice(0, Math.min(arc.badges, ROBOTS.length)).map((r, i) => (
                <div key={i} className="w-12 h-12 rounded-2xl bg-violet-900/40 border-2 border-violet-700 flex items-center justify-center text-2xl">{r.v}</div>
              ))}
            </div>
            <div className="grid gap-3">
              <ChunkyBtn onClick={again} full>¡Rescatar otro robot! 🚀</ChunkyBtn>
              <ChunkyBtn onClick={onExit} color="gray" full>Salir</ChunkyBtn>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onExit} className="text-slate-500 font-bold text-xl">✕</button>
        <div className="text-sm font-extrabold text-violet-400">🏅 {arc.badges}</div>
      </div>
      <div className="text-center mb-4">
        <div className="text-xs font-extrabold tracking-widest uppercase text-violet-400 bg-violet-900/40 inline-block px-3 py-1 rounded-full mb-3">🤖 Robo-Amigos</div>
        <div className="text-7xl mb-2 animate-bounce inline-block">{robot.v}</div>
        <p className="font-extrabold text-slate-200">{robot.n} necesita energía para transformarse</p>
        {boost >= 2 && <p className="text-xs font-extrabold text-amber-400 mt-1">⚡ {boost >= 4 ? "¡Lección + Protocolo Familiar completos: energía x4!" : "Lección de hoy completa: ¡DOBLE energía!"}</p>}
        {boost === 1 && <p className="text-xs font-bold text-slate-500 mt-1">Completa la lección de hoy y el Protocolo Familiar = más energía ⚡</p>}
      </div>
      <div className="flex gap-1 mb-6">
        {Array.from({ length: NEED }).map((_, i) => (
          <div key={i} className={`flex-1 h-4 rounded-full ${i < energy ? "bg-amber-400" : "bg-slate-700"}`} />
        ))}
      </div>
      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-6 text-center mb-4">
        <p className="text-sm font-bold text-slate-500 mb-2">Toca la palabra:</p>
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="text-3xl font-extrabold text-slate-100">{q.word.es}</span>
          <AudioBtn text={q.word.es} big />
        </div>
        <div className="grid grid-cols-3 gap-3">
          {q.opts.map((w) => (
            <button key={w.es} onClick={() => answer(w)}
              className={`aspect-square rounded-3xl border-4 text-6xl flex items-center justify-center transition-all active:scale-95 ${
                wrongId === w.es ? "border-rose-400 bg-rose-900/40" : "border-slate-700 bg-slate-800 hover:border-violet-600"}`}>
              {w.emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------- VUELTA AL MUNDO (ages 9 & 11) ----------
const CITIES = [
  { id: "okinawa", name: "Okinawa", flag: "🇯🇵", icon: "🏯", fact: ["Okinawa está en Japón. ¡Tu aventura empieza cerca de casa!", "Okinawa is in Japan. Your adventure starts close to home!"] },
  { id: "vietnam", name: "Vietnam", flag: "🇻🇳", icon: "🍜", fact: ["En Vietnam, la sopa es famosa y muy deliciosa.", "In Vietnam, the soup is famous and very delicious."] },
  { id: "hawaii", name: "Hawái", flag: "🌺", icon: "🏝️", fact: ["En Hawái hace calor y las playas son muy bonitas.", "In Hawaii it's hot and the beaches are very pretty."] },
  { id: "lima", name: "Lima", flag: "🇵🇪", icon: "🦙", fact: ["En Perú viven las llamas, y en Lima todos hablan español.", "Llamas live in Peru, and in Lima everyone speaks Spanish."] },
  { id: "buenosaires", name: "Buenos Aires", flag: "🇦🇷", icon: "💃", fact: ["En Buenos Aires la gente baila tango en la calle.", "In Buenos Aires people dance tango in the street."] },
  { id: "rome", name: "Roma", flag: "🇮🇹", icon: "🏛️", fact: ["En Roma, la gente come mucha pasta y pizza. ¡Delicioso!", "In Rome, people eat lots of pasta and pizza. Delicious!"] },
  { id: "bogota", name: "Bogotá", flag: "🇨🇴", icon: "☕", fact: ["Colombia tiene un café muy famoso y montañas muy altas.", "Colombia has very famous coffee and very tall mountains."] },
  { id: "mexico", name: "México", flag: "🇲🇽", icon: "🌮", fact: ["¡En México todos hablan español, como la familia de mamá!", "In Mexico everyone speaks Spanish, like mom's family!"] },
];
// ---------- PASSPORT BOOK ----------
const STAMP_INK = ["#4338CA", "#B91C1C", "#047857", "#0E7490", "#7C2D12", "#6D28D9", "#BE185D", "#166534"];
const STAMP_ROT = [-7, 5, -4, 8, -6, 3, -8, 6];
const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
function stampDate() { const d = new Date(); return `${d.getDate()} ${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`; }
function normStamp(s) { return typeof s === "number" ? { score: s, date: null } : (s || { score: 0, date: null }); }
function Stamp({ city, data, index, animate }) {
  const rot = STAMP_ROT[index % 8], ink = STAMP_INK[index % 8], circle = index % 2 === 1;
  return (
    <div className={`w-full h-full flex items-center justify-center ${animate ? "stamp-slam" : ""}`}
      style={{ "--rot": rot + "deg", transform: animate ? undefined : `rotate(${rot}deg)`, opacity: 0.88 }}>
      <div className={`flex flex-col items-center justify-center text-center px-2 py-1.5 ${circle ? "rounded-full aspect-square" : "rounded-md"}`}
        style={{ border: `3px double ${ink}`, color: ink, minWidth: "82%" }}>
        <div className="text-lg leading-none mb-0.5">{city.icon}</div>
        <div className="text-[8px] font-extrabold tracking-[0.15em] uppercase leading-tight">{city.flag} {city.name}</div>
        <div className="text-[7px] font-bold tracking-widest uppercase">{data.date || "VISADO"}</div>
        <div className="text-[8px] font-extrabold">⭐ {data.score}</div>
      </div>
    </div>
  );
}
function PassportBook({ arc, name, nextIdx, animateCityId, onCity }) {
  const stamps = arc.stamps || {};
  const count = Object.keys(stamps).length;
  return (
    <div className="rounded-3xl p-2.5 shadow-lg" style={{ background: "linear-gradient(150deg,#7F1D1D 0%,#450A0A 100%)" }}>
      <style>{`
        @keyframes stampSlam{0%{transform:scale(2.6) rotate(calc(var(--rot) - 30deg));opacity:0;}55%{transform:scale(.9) rotate(var(--rot));opacity:1;}75%{transform:scale(1.08) rotate(var(--rot));}100%{transform:scale(1) rotate(var(--rot));opacity:.88;}}
        .stamp-slam{animation:stampSlam .75s cubic-bezier(.2,.85,.3,1.1) .25s both;}
        @keyframes pageShake{0%,100%{transform:translate(0);}30%{transform:translate(-2px,1px) rotate(-.3deg);}60%{transform:translate(2px,-1px) rotate(.3deg);}}
        .page-shake{animation:pageShake .45s .8s both;}
      `}</style>
      <div className="text-center py-1.5">
        <div className="text-amber-300 text-[10px] font-extrabold tracking-[0.35em] uppercase">🌐 Pasaporte</div>
        <div className="text-amber-200/70 text-[8px] font-bold tracking-[0.25em] uppercase">El Camino · Vuelta al Mundo</div>
      </div>
      <div className="relative rounded-xl grid grid-cols-2" style={{ background: "linear-gradient(180deg,#FBF7EB,#F3EDDA)", boxShadow: "inset 0 0 18px rgba(120,80,20,.15)" }}>
        <div className="absolute inset-y-2 left-1/2 border-l border-dashed" style={{ borderColor: "rgba(120,80,20,.25)" }} />
        {CITIES.map((c, i) => {
          const st = stamps[c.id] ? normStamp(stamps[c.id]) : null;
          const isNext = !st && i === nextIdx;
          return (
            <button key={c.id} disabled={!st && !isNext} onClick={() => onCity(c)}
              className="relative h-24 p-1.5 flex items-center justify-center">
              {st ? (
                <Stamp city={c} data={st} index={i} animate={animateCityId === c.id} />
              ) : (
                <div className={`w-[86%] h-[84%] rounded-lg border-2 border-dashed flex flex-col items-center justify-center ${isNext ? "border-amber-400" : "border-amber-900/15"}`}>
                  {isNext ? (
                    <>
                      <div className="text-xl animate-pulse">✈️</div>
                      <div className="text-[8px] font-extrabold text-amber-400 uppercase tracking-widest">¡Despega!</div>
                    </>
                  ) : (
                    <div className="text-amber-900/20 text-lg">🔒</div>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
      <div className="text-center text-amber-200/80 text-[9px] font-extrabold tracking-widest uppercase pt-1.5 pb-0.5">{name} · {count}/8 sellos · Vuelta {arc.lap || 1}{(arc.vueltas || 0) > 0 ? ` · 🏆×${arc.vueltas}` : ""}</div>
    </div>
  );
}

// ---------- VUELTAS (laps): fresh words & challenge types every lap ----------
const normArcade = (a) => ({ badges: 0, stamps: {}, lap: 1, used: [], vueltas: 0, career: 0, ...(a || {}) });
function learnedPhrasePool(progress) {
  const topics = new Set();
  doneDaySet(progress).forEach((d) => topics.add(Math.floor((d - 1) / 5)));
  const cs = doneDaySet(progress);
  let next = 1;
  for (let d = 1; d <= TOTAL_DAYS; d++) { if (!cs.has(d)) { next = d; break; } }
  topics.add(Math.floor((next - 1) / 5));
  let pool = [];
  topics.forEach((ti) => {
    const t = TOPICS[ti];
    if (t) { (t.phr || []).forEach((p) => pool.push({ es: p.es, en: p.en })); (t.builds || []).forEach((b) => pool.push({ es: b.es, en: b.en })); }
  });
  const seen = new Set();
  return pool.filter((p) => { if (seen.has(p.es)) return false; seen.add(p.es); return true; });
}
const TOUR_TYPES = ["word", "rev", "listen", "phrase", "fill", "pair"];
function drawFrom(rng, pool, usedSet, taken) {
  const fresh = pool.filter((x) => !usedSet.has(x.es) && !taken.has(x.es));
  const src = fresh.length ? fresh : pool.filter((x) => !taken.has(x.es));
  if (!src.length) return null;
  return pick(rng, src);
}
function tourQuestions(rng, wordPool, phrasePool, usedArr, cityIdx, lap, count) {
  const usedSet = new Set(usedArr);
  const taken = new Set();
  const qs = [];
  const rot = (cityIdx + lap) % TOUR_TYPES.length;
  const seq = [];
  for (let i = 0; i < count; i++) seq.push(TOUR_TYPES[(rot + i) % TOUR_TYPES.length]);
  const order = shuffle(rng, seq);
  let guard = 0;
  while (qs.length < count && guard++ < 300) {
    let type = order[qs.length % order.length];
    if (phrasePool.length < 4 && (type === "phrase" || type === "fill")) type = qs.length % 2 ? "rev" : "word";
    if (type === "phrase" || type === "fill") {
      const p = drawFrom(rng, phrasePool, usedSet, taken);
      if (!p) { order[qs.length % order.length] = "word"; continue; }
      taken.add(p.es);
      const others = shuffle(rng, phrasePool.filter((x) => x.es !== p.es)).slice(0, 2);
      if (type === "phrase" && others.length >= 2) {
        const opts = shuffle(rng, [p.en, ...others.map((x) => x.en)]);
        qs.push({ q: p.es, opts, a: opts.indexOf(p.en), say: p.es, key: p.es });
      } else {
        const words = p.es.replace(/[¿?¡!.,]/g, "").split(" ");
        const cands = words.filter((w) => w.length >= 3);
        const blank = cands.length ? pick(rng, cands) : words[0];
        const distract = shuffle(rng, TILE_POOL.filter((t) => t.length >= 2 && t.toLowerCase() !== blank.toLowerCase())).slice(0, 2);
        const opts = shuffle(rng, [blank, ...distract]);
        qs.push({ q: `${p.es.replace(blank, "_____")}  (${p.en})`, opts, a: opts.indexOf(blank), say: null, correctSay: p.es, key: p.es });
      }
    } else if (type === "pair") {
      const w1 = drawFrom(rng, wordPool, usedSet, taken);
      if (!w1) break;
      const wrong = shuffle(rng, wordPool.filter((x) => x.es !== w1.es && x.en !== w1.en)).slice(0, 2);
      if (wrong.length < 2) { order[qs.length % order.length] = "word"; continue; }
      taken.add(w1.es);
      const opts = shuffle(rng, [`${w1.es} = ${w1.en}`, `${wrong[0].es} = ${wrong[1].en}`, `${wrong[1].es} = ${wrong[0].en}`]);
      qs.push({ q: "¿Cuál pareja es correcta?", opts, a: opts.indexOf(`${w1.es} = ${w1.en}`), say: null, correctSay: w1.es, key: w1.es });
    } else {
      const w = drawFrom(rng, wordPool, usedSet, taken);
      if (!w) break;
      const others = shuffle(rng, wordPool.filter((x) => x.es !== w.es && x.en !== w.en)).slice(0, 2);
      if (others.length < 2) break;
      taken.add(w.es);
      if (type === "word") {
        const opts = shuffle(rng, [w.en, ...others.map((x) => x.en)]);
        qs.push({ q: w.es, opts, a: opts.indexOf(w.en), say: w.es, key: w.es });
      } else if (type === "listen") {
        const opts = shuffle(rng, [w.en, ...others.map((x) => x.en)]);
        qs.push({ q: "🔊 ¿Qué escuchaste?", opts, a: opts.indexOf(w.en), say: w.es, listen: true, key: w.es });
      } else {
        const opts = shuffle(rng, [wordLabel(w), ...others.map((x) => wordLabel(x))]);
        qs.push({ q: `"${w.en}"`, opts, a: opts.indexOf(wordLabel(w)), say: null, correctSay: w.es, key: w.es });
      }
    }
  }
  return qs;
}

function TourQuestion({ q, seconds, onAnswer }) {
  const [tLeft, setTLeft] = useState(seconds);
  const [picked, setPicked] = useState(null);
  const doneRef = useRef(false);
  useEffect(() => {
    setTLeft(seconds); setPicked(null); doneRef.current = false;
    if (q.say) setTimeout(() => speak(q.say), 250);
    const iv = setInterval(() => {
      setTLeft((t) => {
        if (t <= 0.1) {
          clearInterval(iv);
          if (!doneRef.current) { doneRef.current = true; setPicked(-1); setTimeout(() => onAnswer(false), 900); }
          return 0;
        }
        return t - 0.1;
      });
    }, 100);
    return () => clearInterval(iv);
  }, [q]);
  const answer = (i) => {
    if (doneRef.current) return;
    doneRef.current = true;
    setPicked(i);
    const ok = i === q.a;
    const sy = q.correctSay || q.say;
    if (ok && sy) speak(sy);
    setTimeout(() => onAnswer(ok), ok ? 600 : 1000);
  };
  return (
    <div>
      <div className="h-3 bg-slate-700 rounded-full overflow-hidden mb-5">
        <div className={`h-full rounded-full transition-all ${tLeft < seconds * 0.3 ? "bg-rose-500" : "bg-sky-500"}`} style={{ width: `${(tLeft / seconds) * 100}%` }} />
      </div>
      {q.listen && <div className="flex justify-center mb-4"><AudioBtn text={q.say} big slow /></div>}
      <p className={`font-extrabold text-slate-100 mb-5 text-center ${q.q.length > 32 ? "text-lg" : "text-2xl"}`}>{q.q}</p>
      <div className="grid gap-3">
        {q.opts.map((o, i) => (
          <button key={i} onClick={() => answer(i)} disabled={picked !== null}
            className={`px-5 py-4 rounded-2xl border-2 font-bold text-lg transition-all ${
              picked !== null && i === q.a ? "border-emerald-500 bg-emerald-900/40"
              : picked === i ? "border-rose-400 bg-rose-900/40"
              : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
function WorldTour({ profile, names, progress, protocol, onExit }) {
  const [arc, setArc] = useState(null);
  const [board, setBoard] = useState({});
  const [mission, setMission] = useState(null); // {city, qs, idx, score, streak, correct, phase}
  const protocolBonus = !!(protocol && Object.keys(protocol.signed || {}).length >= PROTOCOL_ITEMS.length);
  const boost = (progress.lastDate === todayStr() ? 2 : 1) * (protocolBonus ? 2 : 1);
  const seconds = profile.level === "k9" ? 10 : 8;
  const displayName = names[profile.id] || profile.label;

  useEffect(() => {
    (async () => { setArc(normArcade(await loadArcade(profile.id))); setBoard(await loadLeaderboard()); })();
  }, []);

  const startMission = (city) => {
    const rng = mulberry32(Date.now() % 999983);
    const wordPool = learnedWordPool(progress, profile.level);
    const phrasePool = learnedPhrasePool(progress);
    const cityIdx = CITIES.findIndex((c) => c.id === city.id);
    const a = normArcade(arc);
    const qs = tourQuestions(rng, wordPool, phrasePool, a.used, cityIdx, a.lap, 10);
    if (qs.length < 5) return;
    setMission({ city, qs, idx: 0, score: 0, streak: 0, correct: 0, phase: "run", words: qs.map((q) => q.key) });
  };
  const nuevaVuelta = () => {
    const na = normArcade(arc);
    na.vueltas = (na.vueltas || 0) + 1;
    na.lap = (na.lap || 1) + 1;
    na.stamps = {};
    const pool = learnedWordPool(progress, profile.level);
    const freshLeft = pool.filter((w) => !(na.used || []).includes(w.es)).length;
    if (freshLeft < 30) na.used = [];
    setArc(na);
    saveArcade(profile.id, na);
    updateLeaderboard(profile.id, { name: displayName, emoji: profile.emoji, stamps: na.vueltas * CITIES.length, badges: na.badges || 0, score: na.career || 0, vueltas: na.vueltas }).then((e) => e && setBoard(e));
  };
  const onAnswer = (ok) => {
    setMission((m) => {
      let { score, streak, correct } = m;
      if (ok) { streak += 1; correct += 1; score += 10 * boost + (streak >= 3 ? 5 : 0); }
      else streak = 0;
      const idx = m.idx + 1;
      if (idx >= m.qs.length) {
        const passed = correct >= Math.ceil(m.qs.length * 0.7);
        if (passed) {
          const na = normArcade(arc);
          const prevSt = normStamp(na.stamps[m.city.id]);
          na.stamps = { ...na.stamps, [m.city.id]: { score: Math.max(prevSt.score, score), date: stampDate() } };
          na.used = [...new Set([...(na.used || []), ...(m.words || [])])];
          na.career = (na.career || 0) + score;
          setArc(na);
          saveArcade(profile.id, na);
          updateLeaderboard(profile.id, { name: displayName, emoji: profile.emoji, stamps: (na.vueltas || 0) * CITIES.length + Object.keys(na.stamps).length, badges: na.badges || 0, score: na.career, vueltas: na.vueltas || 0 }).then((e) => e && setBoard(e));
          setTimeout(() => speak(m.city.fact[0]), 800);
        }
        return { ...m, idx: m.idx, score, streak, correct, phase: passed ? "stamped" : "failed" };
      }
      return { ...m, idx, score, streak, correct };
    });
  };

  if (!arc) return <div className="min-h-screen flex items-center justify-center text-slate-500 font-extrabold">🌍 …</div>;

  if (mission && mission.phase === "run") {
    const q = mission.qs[mission.idx];
    return (
      <div className="max-w-lg mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => setMission(null)} className="text-slate-500 font-bold text-xl">✕</button>
          <div className="text-sm font-extrabold text-slate-300">{mission.city.flag} {mission.city.name} · {mission.idx + 1}/{mission.qs.length}</div>
          <div className="text-sm font-extrabold text-amber-500">⭐ {mission.score}</div>
        </div>
        {mission.streak >= 3 && <div className="text-center text-xs font-extrabold text-orange-500 mb-2">🔥 Racha x{mission.streak}, ¡bonus activo!</div>}
        <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-6">
          <TourQuestion key={mission.idx} q={q} seconds={seconds} onAnswer={onAnswer} />
        </div>
      </div>
    );
  }
  if (mission && (mission.phase === "stamped" || mission.phase === "failed")) {
    const ok = mission.phase === "stamped";
    return (
      <div className="max-w-lg mx-auto px-4 py-10 text-center">
        {ok ? (
          <div className="mb-5 text-left page-shake">
            <PassportBook arc={arc} name={displayName} nextIdx={CITIES.findIndex((c) => !(arc.stamps || {})[c.id])} animateCityId={mission.city.id} onCity={() => {}} />
          </div>
        ) : (
          <div className="text-7xl mb-4">🧳</div>
        )}
        <h2 className="text-3xl font-extrabold text-slate-100 mb-1">{ok ? `¡Sello de ${mission.city.name}!` : "Casi…"}</h2>
        <p className="text-slate-400 font-semibold mb-4">{mission.correct}/{mission.qs.length} correctas · ⭐ {mission.score} puntos{ok ? "" : `, necesitas ${Math.ceil(mission.qs.length * 0.7)} para el sello`}</p>
        {ok && (
          <div className="bg-sky-900/40 border-2 border-sky-700 rounded-3xl p-5 mb-6">
            <div className="text-4xl mb-2">{mission.city.icon}</div>
            <p className="font-extrabold text-sky-200 mb-1">{mission.city.fact[0]} <AudioBtn text={mission.city.fact[0]} /></p>
            <p className="text-sm text-sky-400 font-medium">{mission.city.fact[1]}</p>
          </div>
        )}
        <div className="grid gap-3">
          {!ok && <ChunkyBtn onClick={() => startMission(mission.city)} full>Otra vez ✈️</ChunkyBtn>}
          <ChunkyBtn onClick={() => setMission(null)} color={ok ? "green" : "gray"} full>{ok ? "Al pasaporte →" : "Volver"}</ChunkyBtn>
        </div>
      </div>
    );
  }

  const stamped = Object.keys(arc.stamps || {});
  const nextIdx = CITIES.findIndex((c) => !stamped.includes(c.id));
  const rows = Object.values(board).sort((a, b) => (b.stamps || 0) - (a.stamps || 0) || (b.score || 0) - (a.score || 0));
  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-16">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onExit} className="text-slate-500 font-bold text-xl">✕</button>
        <div className="text-sm font-extrabold text-slate-300">🛂 Pasaporte de {displayName}</div>
      </div>
      <div className="rounded-3xl p-5 text-white mb-4" style={{ background: "linear-gradient(135deg,#0C4A6E,#0EA5E9)" }}>
        <h2 className="text-2xl font-extrabold mb-1">🌍 Vuelta al Mundo</h2>
        <p className="text-sm font-semibold opacity-90">Gana 7/10 para cada sello. Cada vuelta al mundo trae palabras, frases y retos nuevos de tus lecciones.</p>
        {boost >= 2 ? <p className="text-xs font-extrabold mt-2 text-amber-300">⚡ {boost >= 4 ? "¡Lección + Protocolo Familiar completos: puntos x4!" : "Lección de hoy completa: ¡puntos DOBLES!"}</p>
          : <p className="text-xs font-bold mt-2 opacity-80">Completa la lección de hoy y el Protocolo Familiar = puntos dobles ⚡</p>}
      </div>
      <PassportBook arc={arc} name={displayName} nextIdx={nextIdx} animateCityId={null} onCity={(c) => startMission(c)} />
      <p className="text-center text-[11px] text-slate-500 font-bold mt-2 mb-5">Toca el espacio ✈️ para tu próxima misión · toca un sello para mejorar tu puntaje</p>
      {stamped.length === CITIES.length && (
        <div className="rounded-3xl p-5 text-center mb-5 text-white" style={{ background: "linear-gradient(135deg,#0F766E,#14B8A6)" }}>
          <div className="text-5xl mb-1">🏆</div>
          <p className="font-extrabold text-lg mb-1">¡Vuelta {normArcade(arc).lap} completa!</p>
          <p className="text-sm font-semibold opacity-90 mb-4">Diste la vuelta al mundo en español. La próxima vuelta abre las 8 ciudades otra vez, con palabras, frases y retos completamente nuevos.</p>
          <ChunkyBtn onClick={nuevaVuelta} full>✈️ Nueva vuelta, nuevos retos</ChunkyBtn>
        </div>
      )}
      <div className="bg-slate-800 border-2 border-slate-700 rounded-3xl p-5">
        <h3 className="font-extrabold text-slate-100 mb-1">🏆 Tabla familiar</h3>
        <p className="text-[11px] text-slate-500 font-semibold mb-3">Visible para toda la familia en esta app.</p>
        {rows.length === 0 && <p className="text-sm text-slate-500 font-semibold">Juega una misión para aparecer aquí.</p>}
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
            <div className="w-7 text-center font-extrabold text-slate-500">{i + 1}</div>
            <div className="text-xl">{r.emoji || "⭐"}</div>
            <div className="flex-1 font-extrabold text-slate-200">{r.name}</div>
            <div className="text-sm font-extrabold text-sky-400">🛂 {r.stamps || 0}</div>
            <div className="text-sm font-extrabold text-amber-500">⭐ {r.score || 0}</div>
            {(r.vueltas || 0) > 0 && <div className="text-sm font-extrabold text-teal-400">🌍 {r.vueltas}</div>}
            {r.badges > 0 && <div className="text-sm font-extrabold text-violet-500">🏅 {r.badges}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// LESSON RUNNER
// ============================================================
function Lesson({ dayData, profile, isPractice, onExit, onComplete }) {
  const [phase, setPhase] = useState(isPractice ? "run" : "rule");
  const [queue, setQueue] = useState(dayData.exercises.map((e, i) => ({ ...e, _id: i, _retry: false })));
  const [idx, setIdx] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [xp, setXp] = useState(0);
  const [firstTry, setFirstTry] = useState(0);
  const [gradedTotal] = useState(dayData.exercises.filter((e) => e.t !== "card" && e.t !== "dialogue").length);
  const srRef = useRef({});
  const kidMode = profile.level === "k5";
  const current = queue[idx];

  const goNext = () => {
    setFeedback(null);
    if (idx + 1 >= queue.length) { setPhase("done"); onComplete(xp, Object.values(srRef.current)); }
    else setIdx(idx + 1);
  };
  const handleResult = (ok, correct, note) => {
    if (current.sr && !current._retry && srRef.current[current.sr.k] === undefined) srRef.current[current.sr.k] = { sr: current.sr, ok };
    if (ok) {
      const gained = current._retry ? 5 : 10;
      setXp((x) => x + gained);
      if (!current._retry) setFirstTry((c) => c + 1);
      setFeedback({ ok: true, note, gained });
    } else {
      setFeedback({ ok: false, correct, note });
      setQueue((q) => [...q, { ...current, _retry: true }]);
    }
  };
  const handleSilent = (bonus) => { setXp((x) => x + (bonus || 0)); goNext(); };

  if (phase === "rule") {
    return (
      <div className="max-w-lg mx-auto px-4 py-6">
        <button onClick={onExit} className="text-slate-500 font-bold mb-4">✕ Exit</button>
        <div className="rounded-3xl p-6 text-white mb-5" style={{ backgroundColor: dayData.unitColor }}>
          <div className="text-xs font-extrabold tracking-widest uppercase opacity-80 mb-1">Day {dayData.day} · {dayData.unitTitle}</div>
          <h2 className="text-2xl font-extrabold">{dayData.title}</h2>
        </div>
        <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-6 mb-6">
          <div className="text-xs font-extrabold tracking-widest uppercase text-amber-400 mb-3">📖 La Regla</div>
          <h3 className="text-xl font-extrabold text-slate-100 mb-4">{dayData.rule.title}</h3>
          <div className="grid gap-3">
            {dayData.rule.points.map((p, i) => (
              <div key={i} className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-amber-900/50 text-amber-300 flex items-center justify-center text-xs font-extrabold flex-shrink-0 mt-0.5">{i + 1}</div>
                <p className={`text-slate-300 font-medium leading-relaxed ${kidMode ? "text-lg" : ""}`}>{p}</p>
              </div>
            ))}
          </div>
        </div>
        <ChunkyBtn onClick={() => setPhase("run")} full>{kidMode ? "¡Vamos! 🚀" : "Start the lesson →"}</ChunkyBtn>
      </div>
    );
  }

  if (phase === "done") {
    const pct = gradedTotal ? Math.round((firstTry / gradedTotal) * 100) : 100;
    return (
      <div className="max-w-lg mx-auto px-4 py-10 text-center">
        <div className="text-6xl mb-4">{isPractice ? "💪" : pct >= 100 ? "🏆" : "🎉"}</div>
        <h2 className="text-3xl font-extrabold text-slate-100 mb-2">{isPractice ? "¡Buen trabajo!" : `Day ${dayData.day} complete`}</h2>
        <p className="text-slate-400 font-semibold mb-6">{Math.min(pct, 100)}% correct on the first try</p>
        <div className="flex justify-center mb-8">
          <div className="bg-amber-900/40 border-2 border-amber-700 rounded-2xl px-6 py-4">
            <div className="text-2xl font-extrabold text-amber-400">+{xp + (isPractice ? 0 : 20)}</div>
            <div className="text-xs font-extrabold uppercase tracking-wide text-amber-500">XP</div>
          </div>
        </div>
        <ChunkyBtn onClick={onExit} full>Back to the path</ChunkyBtn>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onExit} className="text-slate-500 font-bold text-xl">✕</button>
        <div className="flex-1 h-4 bg-slate-700 rounded-full overflow-hidden">
          <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${(idx / queue.length) * 100}%` }} />
        </div>
        <div className="text-amber-500 font-extrabold text-sm">⚡{xp}</div>
      </div>
      {dayData.note && idx === 0 && !feedback && <p className="text-sm text-violet-300 font-bold mb-3" data-testid="coach-note">🤖 {dayData.note}</p>}
      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-6 mb-4">
        {current.ai && <div className="text-[10px] font-extrabold uppercase tracking-widest text-violet-400 mb-2">🤖 Made for you</div>}
        {current._retry && <div className="text-xs font-extrabold uppercase tracking-widest text-orange-500 mb-3">🔁 One more time</div>}
        {current.t === "card" && <ExerciseCard key={idx} ex={current} onSilent={handleSilent} />}
        {current.t === "dialogue" && <ExerciseDialogue key={idx} ex={current} onSilent={handleSilent} />}
        {current.t === "build" && <ExerciseBuild key={idx} ex={current} onResult={handleResult} />}
        {current.t === "ladder" && <ExerciseLadder key={idx} ex={current} level={profile.level} onResult={handleResult} />}
        {current.t === "mc" && <ExerciseMC key={idx} ex={current} onResult={handleResult} kidMode={kidMode} />}
        {current.t === "listen" && <ExerciseMC key={idx} ex={current} onResult={handleResult} listen kidMode={kidMode} />}
        {(current.t === "type" || current.t === "fill") && <ExerciseType key={idx} ex={current} isFill={current.t === "fill"} onResult={handleResult} />}
        {current.t === "match" && <ExerciseMatch key={idx} ex={current} onResult={handleResult} kidMode={kidMode} />}
        {current.t === "speak" && <ExerciseSpeak key={idx} ex={current} onResult={handleResult} />}
      </div>
      {feedback && (
        <div className={`rounded-3xl p-5 border-2 ${feedback.ok ? "bg-emerald-900/40 border-emerald-600" : "bg-rose-900/40 border-rose-600"}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={`font-extrabold text-lg ${feedback.ok ? "text-emerald-300" : "text-rose-300"}`}>
                {feedback.ok ? `¡Correcto! +${feedback.gained} XP` : "Not quite"}
              </p>
              {!feedback.ok && feedback.correct && <p className="text-rose-200 font-semibold mt-1">Answer: <span className="font-extrabold">{feedback.correct}</span></p>}
              {feedback.note && <p className={`text-sm mt-1 font-medium ${feedback.ok ? "text-emerald-400" : "text-rose-400"}`}>{feedback.note}</p>}
            </div>
            {!feedback.ok && feedback.correct && <AudioBtn text={feedback.correct} />}
          </div>
          <div className="mt-4"><ChunkyBtn onClick={goNext} color={feedback.ok ? "green" : "red"} full>Continue</ChunkyBtn></div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// HOME
// ============================================================


// ============================================================
// v11 AI TUTOR CORE: learner profile, validation of everything
// the AI writes, conversation scenes, Mamá's review log
// ============================================================
const tutorUrl = () => (typeof window !== "undefined" && typeof window.TUTOR_URL === "string" ? window.TUTOR_URL.trim().replace(/\/$/, "") : "");
const tutorReady = () => /^https:\/\/.+/.test(tutorUrl());
const TUTOR_KINDS = {
  k5: ["listen", "say"],
  k9: ["choose", "listen", "fill", "build", "say"],
  k11: ["choose", "listen", "fill", "build", "say", "translate"],
  adult: ["choose", "listen", "fill", "build", "say", "translate"],
};
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u;

// What the tutor is told about one person. Rebuilt fresh for every request:
// the AI keeps no memory, so this profile IS the memory.
function buildLearnerProfile(profile, name, progress, placement, srsMap, tutorLog) {
  const done = doneDaySet(progress);
  const next = Math.min(nextDayFor(progress), TOTAL_DAYS);
  const cur = TOPICS[Math.floor((next - 1) / 5)];
  const learned = [...new Set([...done].map((d) => Math.floor((d - 1) / 5)))].sort((a, b) => a - b).map((ti) => TOPICS[ti].title);
  const srs = Object.values(srsMap || {});
  const weak = srs
    .filter((e) => (e.strength || 0) <= 2)
    .sort((a, b) => (a.strength - b.strength) || ((b.misses || 0) - (a.misses || 0)))
    .slice(0, 12)
    .map((e) => ({ item: e.k, en: e.en || "", kind: e.kind || "word", misses: e.misses || 0 }));
  const strong = srs.filter((e) => (e.strength || 0) >= 4).slice(0, 10).map((e) => e.k);
  const sk = placement ? readSkills(placement) : null;
  const log = tutorLog || [];
  return {
    name,
    age: profile.age || "adult",
    level: profile.level,
    interests: profile.interests || [],
    lessons_done: done.size,
    current_topic: cur ? cur.title : "",
    current_grammar: cur && cur.gram ? `${cur.gram.tense}: ${cur.gram.verbs.slice(0, 6).join(", ")}` : "",
    topics_learned: learned.slice(-8),
    known_words: learnedWordPool(progress, profile.level).slice(0, 60).map((w) => w.es),
    weak_items: weak,
    strong_items: strong,
    skills: sk ? sk.rows.map((r) => ({ skill: r.en, pct: r.pct })) : [],
    focus: sk ? sk.focus.map((f) => f.en) : [],
    mama_corrections: log.filter((e) => e.status === "fix" && e.fix).slice(-10).map((e) => ({ wrong: e.es, right: e.fix })),
    avoid: log.filter((e) => e.status === "fix").slice(-20).map((e) => e.es),
  };
}

// Turn one AI item into an app exercise, or reject it. Nothing the AI writes
// reaches a child without passing these checks.
function tutorItemToExercise(it, level, rng) {
  if (!it || typeof it !== "object") return null;
  const s = (v, max) => (typeof v === "string" ? v.trim() : "").slice(0, max);
  const kind = s(it.kind, 12), es = s(it.spanish, 140), en = s(it.english, 160), ans = s(it.answer, 100), prompt = s(it.prompt, 160), hint = s(it.hint, 140);
  if (!(TUTOR_KINDS[level] || []).includes(kind) || !es) return null;
  const sr = { k: s(it.target, 80) || es, en, kind: "phrase" };
  const opts = Array.isArray(it.options) ? [...new Set(it.options.map((o) => s(o, 80)).filter(Boolean))] : [];
  const norm = (x) => stripAccents(clean(x));
  if (kind === "choose" || kind === "listen") {
    if (opts.length < 2 || opts.length > 4 || !opts.includes(ans)) return null;
    if (level === "k5" && !opts.every((o) => EMOJI_ONLY.test(o))) return null;
    if (kind === "listen" && es.split(/\s+/).length > 10) return null;
    const sh = shuffle(rng, opts);
    if (kind === "listen") return { t: "listen", text: es, q: level === "k5" ? "Escucha… ¿cuál es?" : (prompt || "What did you hear?"), opts: sh, a: sh.indexOf(ans), sr, ai: true };
    if (!prompt) return null;
    return { t: "mc", q: prompt, opts: sh, a: sh.indexOf(ans), say: es, sr, ai: true };
  }
  if (kind === "fill") {
    if (!prompt.includes("___") || !ans || ans.split(/\s+/).length > 3) return null;
    if (!norm(es).includes(norm(ans))) return null;
    if (norm(prompt.replace("___", ans)) !== norm(es)) return null;
    const alt = opts.length >= 2 && opts.includes(ans) ? opts.filter((o) => o !== ans) : null;
    return { t: "fill", q: prompt, a: [ans], say: es, alt, hint: hint || undefined, sr, ai: true };
  }
  if (kind === "build") {
    const words = es.replace(/[¿?¡!.,]/g, "").split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 10) return null;
    const lower = words.map((w) => w.toLowerCase());
    const distract = opts.filter((o) => !o.includes(" ") && !lower.includes(o.toLowerCase())).slice(0, level === "k9" ? 1 : 2);
    return { t: "build", es, en: en || prompt, tiles: shuffle(rng, [...words, ...distract]), answer: words, sr, ai: true };
  }
  if (kind === "say") {
    if (es.split(/\s+/).length > (level === "k5" ? 5 : 14)) return null;
    return { t: "speak", en: en || prompt, es, coach: hint || undefined, sr, ai: true };
  }
  if (kind === "translate") {
    if (!en) return null;
    return { t: "type", q: `Translate: "${en}"`, a: acc(es), say: es, sr, ai: true };
  }
  return null;
}
function tutorItemsToExercises(items, level, seed) {
  const rng = mulberry32(seed || 1);
  const seen = new Set();
  const out = [];
  (Array.isArray(items) ? items : []).forEach((it) => {
    const ex = tutorItemToExercise(it, level, rng);
    if (!ex) return;
    const key = (ex.es || ex.text || ex.say || ex.q || "").toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(ex);
  });
  return out;
}
// When the tutor is not connected (or fails), build a session locally from
// the same weak-word memory, so the button always does something useful.
function localTutorSession(profile, progress, srsMap) {
  const rng = mulberry32(Date.now() % 100000);
  const exs = [];
  srsDue(srsMap || {}).slice(0, 8).forEach((e) => { const ex = srsExercise(rng, e, profile.level); if (ex) exs.push(ex); });
  const days = shuffle(rng, [...doneDaySet(progress)]).slice(0, 12);
  if (!days.length) days.push(Math.min(nextDayFor(progress), TOTAL_DAYS));
  // one item per day first (variety), then fill up from whatever is left
  const pools = days.map((d) => shuffle(rng, buildDay(Math.min(d, TOTAL_DAYS), profile).exercises.filter((e) => e.t !== "card" && e.t !== "dialogue")));
  for (let round = 0; exs.length < 8 && pools.some((p) => p.length); round++) {
    for (const p of pools) { if (exs.length >= 8) break; const e = p.shift(); if (e) exs.push(e); }
  }
  return exs.slice(0, 8);
}
async function tutorPost(path, body, timeoutMs) {
  const base = tutorUrl();
  if (!base) throw new Error("not-configured");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 30000);
  try {
    const res = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.error) throw new Error((data && data.error) || "HTTP " + res.status);
    return data;
  } catch (e) {
    throw new Error(e.name === "AbortError" ? "timeout" : e.message || "network");
  } finally { clearTimeout(timer); }
}
async function tutorHealth() {
  const base = tutorUrl();
  if (!base) return { ok: false, why: "TUTOR_URL is empty in firebase-config.js" };
  try {
    const res = await fetch(base + "/health");
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return { ok: false, why: (data && data.error) || "HTTP " + res.status };
    return data.key ? { ok: true, model: data.model } : { ok: false, why: "The Worker has no ANTHROPIC_API_KEY secret" };
  } catch (e) {
    return { ok: false, why: "Can't reach the Worker. Check TUTOR_URL and ALLOWED_ORIGINS." };
  }
}

// ---------- conversation scenes (everyday life, nothing about trips) ----------
const CONVERSA_SCENES = {
  k5: [
    { id: "robo", emoji: "🤖", title: "Robo-amigo", setting: "A friendly robot named Chispa meets the child and asks very simple questions about colors, animals, toys and feelings.", role: "Chispa, a friendly robot" },
    { id: "zoo", emoji: "🦁", title: "En el zoológico", setting: "At the zoo, a zookeeper shows animals one at a time and asks which one the child likes and what sound it makes.", role: "a cheerful zookeeper" },
    { id: "dino", emoji: "🦖", title: "Dino-amigo", setting: "A gentle, funny dinosaur asks what the child likes to eat and play.", role: "Rex, a gentle dinosaur" },
  ],
  kid: [
    { id: "ballet", emoji: "🩰", title: "Clase de ballet", setting: "Before ballet class, a new classmate introduces herself and chats about dancing, shoes and music.", role: "Sofía, a friendly new classmate" },
    { id: "teatro", emoji: "🎭", title: "Ensayo de teatro", setting: "At a theater rehearsal for a musical, the director asks about the character, the costume and the songs.", role: "the theater director" },
    { id: "helado", emoji: "🍦", title: "La heladería", setting: "Ordering ice cream: flavors, cone or cup, size, paying.", role: "the ice cream seller" },
    { id: "mercado", emoji: "🍎", title: "En el mercado", setting: "Buying fruit at a market stall: names of fruits, how many, how much.", role: "the fruit seller" },
    { id: "mascota", emoji: "🐶", title: "Mi mascota", setting: "Talking with a kind neighbor about pets and animals.", role: "a kind neighbor" },
  ],
  adult: [
    { id: "cafe", emoji: "☕", title: "Café con un vecino", setting: "Coffee with a new neighbor: introductions, family, work, the neighborhood.", role: "Carlos, a friendly neighbor" },
    { id: "restaurante", emoji: "🍽️", title: "En el restaurante", setting: "Ordering dinner for a family of five: table, drinks, dishes, questions, the check.", role: "the waiter" },
    { id: "trabajo", emoji: "💼", title: "Hablando del trabajo", setting: "A colleague asks about your job, your day and what you teach.", role: "a curious colleague" },
    { id: "tienda", emoji: "🛒", title: "En la tienda", setting: "Shopping for clothes and groceries: sizes, prices, colors.", role: "the shop assistant" },
    { id: "finde", emoji: "📅", title: "El fin de semana", setting: "Chatting about weekend plans with the family, using future and preterite.", role: "a friend from church" },
  ],
};
const scenesFor = (level) => (level === "k5" ? CONVERSA_SCENES.k5 : level === "adult" ? CONVERSA_SCENES.adult : CONVERSA_SCENES.kid);

// ---------- Mamá's review log (shared by the whole family) ----------
const TUTORLOG_MAX = 200;
async function loadTutorLog() {
  try { const r = await window.storage.get("camino3-tutorlog", true); if (r && r.value) return JSON.parse(r.value); } catch (e) {}
  return [];
}
async function saveTutorLog(list) { try { await window.storage.set("camino3-tutorlog", JSON.stringify(list), true); } catch (e) {} }
async function appendTutorLog(entries) {
  if (!entries.length) return;
  const list = await loadTutorLog();
  const have = new Set(list.map((e) => e.es));
  entries.forEach((e) => { if (e.es && !have.has(e.es)) { list.push(e); have.add(e.es); } });
  while (list.length > TUTORLOG_MAX) {
    const i = list.findIndex((e) => e.status === "ok");
    list.splice(i >= 0 ? i : 0, 1);
  }
  await saveTutorLog(list);
}
const logEntry = (who, es, en, src) => ({ id: hashStr(es + who).toString(36), who, es, en: en || "", src, date: todayStr(), status: null, fix: "" });


// ============================================================
// v11 AI TUTOR SCREENS
// ============================================================
function TutorLoader({ profile, name, progress, placement, onReady, onExit }) {
  const [state, setState] = useState("loading"); // loading | error
  const [msg, setMsg] = useState("");
  const started = useRef(false);
  const run = async () => {
    setState("loading");
    const srsMap = await loadSRS(profile.id);
    if (!tutorReady()) {
      const exs = localTutorSession(profile, progress, srsMap);
      onReady({ exercises: exs, title: "Repaso inteligente", note: "Your tutor isn't connected yet, so this is a smart review of your weak words.", ai: false });
      return;
    }
    try {
      const log = await loadTutorLog();
      const learner = buildLearnerProfile(profile, name, progress, placement, srsMap, log);
      const data = await tutorPost("/session", { learner, count: profile.level === "k5" ? 6 : 8 }, 45000);
      const exs = tutorItemsToExercises(data.items, profile.level, hashStr(todayStr() + profile.id + Date.now()));
      if (exs.length < 3) throw new Error("not enough good exercises");
      appendTutorLog(exs.map((e) => logEntry(profile.id, e.es || e.text || e.say, e.en || (e.sr && e.sr.en), "session")).filter((e) => e.es));
      onReady({ exercises: exs, title: "🤖 Sesión para ti", note: data.coach_note || "", ai: true });
    } catch (e) {
      setMsg(e.message === "timeout" ? "The tutor took too long to answer." : "The tutor couldn't make a session right now.");
      setState("error");
    }
  };
  useEffect(() => { if (!started.current) { started.current = true; run(); } }, []);
  if (state === "error") {
    return (
      <div className="max-w-lg mx-auto px-4 py-10 text-center">
        <div className="text-5xl mb-3">🤖💤</div>
        <p className="text-slate-200 font-extrabold mb-1">{msg}</p>
        <p className="text-slate-400 font-semibold text-sm mb-6">You can still practice your weak words right now.</p>
        <div className="grid gap-2">
          <ChunkyBtn onClick={async () => { const srsMap = await loadSRS(profile.id); onReady({ exercises: localTutorSession(profile, progress, srsMap), title: "Repaso inteligente", note: "", ai: false }); }} full>Practice my weak words</ChunkyBtn>
          <ChunkyBtn onClick={run} color="blue" full>Try the tutor again</ChunkyBtn>
          <ChunkyBtn onClick={onExit} color="gray" full>Back</ChunkyBtn>
        </div>
      </div>
    );
  }
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center" data-testid="tutor-loading">
      <style>{`@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}`}</style>
      <div className="text-6xl mb-4" style={{ animation: "bob 1.2s ease-in-out infinite" }}>🤖</div>
      <p className="text-slate-100 font-extrabold text-lg">Tu tutor está preparando tu sesión…</p>
      <p className="text-slate-400 font-semibold text-sm mt-1">Built from the words {profile.level === "k5" ? "he" : "you"} missed and what {profile.level === "k5" ? "he" : "you"}'re learning now.</p>
      <button onClick={onExit} className="mt-8 text-slate-500 font-bold underline text-sm">Cancel</button>
    </div>
  );
}

// Free speech: returns whatever the child said (no target to score against).
function FreeMic({ onText, disabled }) {
  const [state, setState] = useState("idle");
  const recRef = useRef(null);
  const supported = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!supported) return null;
  const start = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    try {
      const r = new SR();
      recRef.current = r;
      const v = getSpanishVoice();
      r.lang = v && v.lang ? v.lang : "es-MX";
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = (e) => { const tr = (e.results[0][0].transcript || "").trim(); setState("idle"); if (tr) onText(tr); };
      r.onerror = (e) => setState(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : "idle");
      r.onend = () => setState((s) => (s === "listening" ? "idle" : s));
      r.start();
      setState("listening");
    } catch (err) { setState("idle"); }
  };
  if (state === "denied") return <p className="text-[11px] text-amber-400 font-semibold mb-2">🎤 Mic permission is blocked. Tap a suggestion or type instead.</p>;
  return state === "listening" ? (
    <button onClick={() => { try { recRef.current && recRef.current.stop(); } catch (e) {} }} className="w-full py-4 rounded-2xl bg-rose-600 text-white font-extrabold text-lg animate-pulse" data-testid="freemic-stop">🎤 Escuchando… toca para parar</button>
  ) : (
    <button onClick={start} disabled={disabled} className="w-full py-4 rounded-2xl bg-sky-500 border-b-4 border-sky-700 text-white font-extrabold text-lg active:border-b-0 active:translate-y-1 disabled:opacity-40" data-testid="freemic">🎤 Habla</button>
  );
}

function Conversa({ profile, name, progress, placement, onDone, onExit }) {
  const isK5 = profile.level === "k5";
  const maxTurns = isK5 ? 5 : 8;
  const [scene, setScene] = useState(null);
  const [turns, setTurns] = useState([]); // {who:"tutor", es, en} | {who:"kid", es, fb}
  const [sugg, setSugg] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [showEn, setShowEn] = useState(isK5);
  const [typed, setTyped] = useState("");
  const [words, setWords] = useState([]);
  const learnerRef = useRef(null);
  const lastSaid = useRef("");
  const endRef = useRef(null);
  useEffect(() => { try { endRef.current && endRef.current.scrollIntoView({ behavior: "smooth", block: "end" }); } catch (e) {} }, [turns.length, busy]);

  const send = async (said, sc, history) => {
    lastSaid.current = said;
    setBusy(true); setErr("");
    try {
      if (!learnerRef.current) {
        const srsMap = await loadSRS(profile.id);
        const log = await loadTutorLog();
        learnerRef.current = buildLearnerProfile(profile, name, progress, placement, srsMap, log);
      }
      const data = await tutorPost("/chat", { learner: learnerRef.current, scene: sc, history: history.map((h) => ({ who: h.who, es: h.es })), said }, 30000);
      const reply = String(data.reply_es || "").slice(0, 240);
      const next = [...history];
      if (said) next.push({ who: "kid", es: said, fb: data.feedback || { status: "good", corrected_es: "", tip_en: "" } });
      next.push({ who: "tutor", es: reply, en: String(data.reply_en || "").slice(0, 240) });
      setTurns(next);
      setSugg((Array.isArray(data.suggestions) ? data.suggestions : []).map((x) => String(x).slice(0, 60)).filter(Boolean).slice(0, 3));
      setWords((w) => [...w, ...(Array.isArray(data.new_words) ? data.new_words : [])].slice(0, 12));
      speak(reply, isK5 ? 0.8 : 0.9);
      const kidTurns = next.filter((t) => t.who === "kid").length;
      if (data.done || kidTurns >= maxTurns) setDone(true);
    } catch (e) {
      setErr(e.message === "timeout" ? "The tutor took too long. Try again." : "The tutor couldn't answer. Try again.");
    } finally { setBusy(false); }
  };
  const start = (sc) => { setScene(sc); setTurns([]); setDone(false); learnerRef.current = null; send("", sc, []); };
  const say = (txt) => { const t = (txt || "").trim(); if (!t || busy || done) return; setTyped(""); send(t, scene, turns); };

  if (!tutorReady()) {
    return (
      <div className="max-w-lg mx-auto px-4 py-10 text-center">
        <div className="text-5xl mb-3">💬</div>
        <p className="text-slate-100 font-extrabold text-lg mb-1">Conversa needs the AI tutor</p>
        <p className="text-slate-400 font-semibold text-sm mb-6">Papá: connect it once with Part 6 of the setup guide. Until then, the 🎙 Misión and the lessons have plenty of speaking.</p>
        <ChunkyBtn onClick={onExit} color="gray" full>Back</ChunkyBtn>
      </div>
    );
  }
  if (!scene) {
    return (
      <div className="max-w-lg mx-auto px-4 py-6 pb-16">
        <button onClick={onExit} className="text-slate-500 font-bold mb-4">✕ Close</button>
        <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "linear-gradient(135deg,#6D28D9,#A855F7)" }}>
          <div className="text-xs font-extrabold tracking-widest uppercase opacity-80">Conversa · {profile.emoji} {name}</div>
          <h2 className="text-2xl font-extrabold">Practice talking, out loud</h2>
          <p className="text-sm font-semibold opacity-90 mt-1">Pick a scene. Your tutor plays the other person, listens to you, and helps when you slip.</p>
        </div>
        <div className="grid gap-3">
          {scenesFor(profile.level).map((sc) => (
            <button key={sc.id} onClick={() => start(sc)} data-scene={sc.id}
              className="flex items-center gap-4 rounded-3xl border-2 border-slate-700 bg-slate-800 p-4 text-left active:translate-y-0.5">
              <span className="text-4xl">{sc.emoji}</span>
              <span className="font-extrabold text-slate-100 text-lg">{sc.title}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (done && !busy) {
    const kid = turns.filter((t) => t.who === "kid");
    const great = kid.filter((t) => t.fb && t.fb.status === "great").length;
    const fixes = kid.filter((t) => t.fb && t.fb.status !== "great" && t.fb.corrected_es);
    return (
      <div className="max-w-lg mx-auto px-4 py-8 pb-16">
        <div className="text-center mb-5">
          <div className="text-6xl mb-2">{scene.emoji}</div>
          <h2 className="text-2xl font-extrabold text-slate-100">¡Conversación completa!</h2>
          <p className="text-slate-400 font-semibold">You spoke {kid.length} {kid.length === 1 ? "time" : "times"} · {great} perfect</p>
        </div>
        {fixes.length > 0 && (
          <div className="bg-amber-900/40 border-2 border-amber-700 rounded-3xl p-4 mb-3">
            <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300 mb-2">🔁 Say these again later</div>
            {fixes.map((f, i) => <div key={i} className="mb-2"><p className="text-amber-200 font-extrabold">{f.fb.corrected_es} <AudioBtn text={f.fb.corrected_es} /></p><p className="text-amber-400/80 text-xs font-semibold">you said: “{f.es}”</p></div>)}
          </div>
        )}
        {words.length > 0 && (
          <div className="bg-slate-800 border-2 border-slate-700 rounded-3xl p-4 mb-5">
            <div className="text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-2">✨ New words</div>
            {words.map((w, i) => <p key={i} className="text-slate-200 font-semibold text-sm"><b>{w.es}</b> · {w.en}</p>)}
          </div>
        )}
        <ChunkyBtn onClick={() => onDone({ scene: scene.id, turns, fixes, words })} full>Collect +{10 * kid.length + 10} XP</ChunkyBtn>
      </div>
    );
  }
  const kidCount = turns.filter((t) => t.who === "kid").length;
  return (
    <div className="max-w-lg mx-auto px-4 py-4 pb-8 flex flex-col" style={{ minHeight: "100vh" }}>
      <div className="flex items-center gap-3 mb-3">
        <button onClick={onExit} className="text-slate-500 font-bold text-xl" aria-label="Close">✕</button>
        <div className="flex-1 font-extrabold text-slate-200">{scene.emoji} {scene.title}</div>
        <button onClick={() => setShowEn(!showEn)} className="text-xs font-extrabold text-slate-400 border-2 border-slate-700 rounded-xl px-2 py-1">{showEn ? "Hide English" : "Show English"}</button>
        <div className="text-xs font-extrabold text-violet-300">{kidCount}/{maxTurns}</div>
      </div>
      <div className="flex-1 grid gap-2 content-start" data-testid="chat">
        {turns.map((t, i) => t.who === "tutor" ? (
          <div key={i} className="max-w-[88%] rounded-2xl rounded-tl-sm px-4 py-3 bg-violet-900/50 border border-violet-700">
            <div className="flex items-start gap-2"><span className="font-bold text-slate-100 flex-1">{t.es}</span><AudioBtn text={t.es} /></div>
            {showEn && <div className="text-sm text-violet-200/80 font-medium mt-1">{t.en}</div>}
          </div>
        ) : (
          <div key={i} className="max-w-[88%] ml-auto">
            <div className="rounded-2xl rounded-tr-sm px-4 py-3 bg-sky-900/50 border border-sky-700 text-slate-100 font-bold" data-kid="1">{t.es}</div>
            {t.fb && t.fb.status === "great" && <p className="text-right text-xs font-extrabold text-emerald-400 mt-1">✓ ¡Perfecto!</p>}
            {t.fb && t.fb.status !== "great" && (
              <div className={`mt-1 rounded-xl px-3 py-2 text-sm ${t.fb.status === "good" ? "bg-emerald-900/30 text-emerald-200" : "bg-amber-900/40 text-amber-200"}`} data-testid="fb">
                {t.fb.corrected_es && <p className="font-extrabold">{t.fb.status === "good" ? "Even better: " : "Try: "}{t.fb.corrected_es} <AudioBtn text={t.fb.corrected_es} /></p>}
                {t.fb.tip_en && <p className="font-semibold opacity-90">{t.fb.tip_en}</p>}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="text-violet-300 font-extrabold text-sm">🤖 …</div>}
        <div ref={endRef} />
      </div>
      {err && <p className="text-rose-300 font-bold text-sm my-2">{err} <button className="underline" data-testid="retry" onClick={() => send(lastSaid.current, scene, turns)}>Retry</button></p>}
      <div className="mt-3 grid gap-2">
        {sugg.length > 0 && (
          <div className="flex flex-wrap gap-2" data-testid="suggestions">
            {sugg.map((s, i) => (
              <button key={i} disabled={busy} onClick={() => { speak(s); if (isK5) setTimeout(() => say(s), 900); else setTyped(s); }}
                className="px-3 py-2 rounded-xl bg-slate-800 border-2 border-slate-600 text-slate-200 font-bold text-sm">💡 {s}</button>
            ))}
          </div>
        )}
        <FreeMic onText={say} disabled={busy} />
        {!isK5 && (
          <div className="flex gap-2">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && say(typed)} placeholder="…or type in Spanish"
              className="flex-1 px-4 py-3 rounded-2xl border-2 border-slate-600 bg-slate-800 text-slate-100 font-semibold placeholder:text-slate-500" style={{ fontSize: 16 }} data-testid="chat-input" />
            <button onClick={() => say(typed)} disabled={busy || !typed.trim()} className="px-4 rounded-2xl bg-emerald-500 text-white font-extrabold disabled:opacity-40" data-testid="chat-send">➤</button>
          </div>
        )}
        {isK5 && <p className="text-xs text-slate-500 font-bold text-center">Grown-up: tap a 💡 to hear it, then he repeats it.</p>}
      </div>
    </div>
  );
}

function MamaReview({ names, onExit }) {
  const [list, setList] = useState(null);
  const [tab, setTab] = useState("new");
  const [editing, setEditing] = useState(null);
  const [fixVal, setFixVal] = useState("");
  const [health, setHealth] = useState(null);
  useEffect(() => { loadTutorLog().then(setList); }, []);
  const update = async (id, patch) => {
    const fresh = await loadTutorLog();
    const next = fresh.map((e) => (e.id === id ? { ...e, ...patch } : e));
    await saveTutorLog(next);
    setList(next);
  };
  if (!list) return <div className="min-h-screen flex items-center justify-center text-slate-500 font-extrabold">…</div>;
  const fresh = list.filter((e) => !e.status).slice().reverse();
  const done = list.filter((e) => e.status).slice().reverse();
  const rows = tab === "new" ? fresh : done;
  const who = (id) => { const p = PROFILES.find((x) => x.id === id); return p ? `${p.emoji} ${names[id] || p.label}` : ""; };
  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-16">
      <button onClick={onExit} className="text-slate-500 font-bold mb-4">✕ Cerrar</button>
      <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "linear-gradient(135deg,#9D174D,#DB2777)" }}>
        <div className="text-xs font-extrabold tracking-widest uppercase opacity-80">Para Mamá</div>
        <h2 className="text-2xl font-extrabold">Revisión del tutor</h2>
        <p className="text-sm font-semibold opacity-90 mt-1">Everything the AI tutor wrote for the family. Mark it ✓ or fix it. Your fixes teach the tutor, and it will never use the wrong version again.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <button onClick={() => setTab("new")} className={`py-2 rounded-2xl border-2 font-extrabold text-sm ${tab === "new" ? "border-pink-500 bg-pink-900/40 text-pink-200" : "border-slate-700 text-slate-400"}`}>Nuevas · {fresh.length}</button>
        <button onClick={() => setTab("done")} className={`py-2 rounded-2xl border-2 font-extrabold text-sm ${tab === "done" ? "border-pink-500 bg-pink-900/40 text-pink-200" : "border-slate-700 text-slate-400"}`}>Revisadas · {done.length}</button>
      </div>
      {rows.length === 0 && <p className="text-center text-slate-500 font-bold py-8">{tab === "new" ? "Nothing new to review. 🎉" : "Nothing reviewed yet."}</p>}
      <div className="grid gap-3">
        {rows.map((e) => (
          <div key={e.id} className="bg-slate-800 border-2 border-slate-700 rounded-3xl p-4" data-review={e.id}>
            <div className="flex items-center justify-between mb-1"><span className="text-[11px] font-extrabold text-slate-500 uppercase">{who(e.who)} · {e.src === "chat" ? "Conversa" : "Sesión"} · {e.date}</span>{e.status === "ok" && <span className="text-emerald-400 font-extrabold text-xs">✓ Bien</span>}{e.status === "fix" && <span className="text-amber-400 font-extrabold text-xs">✏️ Corregida</span>}</div>
            <p className="text-lg font-extrabold text-slate-100">{e.es} <AudioBtn text={e.es} /></p>
            {e.en && <p className="text-sm text-slate-400 font-semibold">{e.en}</p>}
            {e.status === "fix" && <p className="text-amber-300 font-extrabold mt-1">→ {e.fix}</p>}
            {editing === e.id ? (
              <div className="mt-3 grid gap-2">
                <input value={fixVal} onChange={(ev) => setFixVal(ev.target.value)} className="px-3 py-2 rounded-xl border-2 border-amber-600 bg-slate-900 text-slate-100 font-bold" style={{ fontSize: 16 }} data-testid="fix-input" />
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setEditing(null)} className="py-2 rounded-xl border-2 border-slate-600 text-slate-300 font-extrabold text-sm">Cancelar</button>
                  <button onClick={async () => { if (fixVal.trim() && fixVal.trim() !== e.es) { await update(e.id, { status: "fix", fix: fixVal.trim() }); } setEditing(null); }} className="py-2 rounded-xl bg-amber-500 text-amber-950 font-extrabold text-sm" data-testid="fix-save">Guardar</button>
                </div>
              </div>
            ) : !e.status && (
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button onClick={() => update(e.id, { status: "ok" })} className="py-2 rounded-xl bg-emerald-600 text-white font-extrabold text-sm" data-testid="ok">✓ Bien</button>
                <button onClick={() => { setEditing(e.id); setFixVal(e.es); }} className="py-2 rounded-xl border-2 border-amber-600 text-amber-300 font-extrabold text-sm" data-testid="fix">✏️ Corregir</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-6 bg-slate-800 border-2 border-slate-700 rounded-3xl p-4">
        <div className="text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-2">🔌 Tutor connection</div>
        {health ? <p className={`font-extrabold text-sm ${health.ok ? "text-emerald-400" : "text-rose-300"}`} data-testid="health">{health.ok ? `Connected · ${health.model}` : health.why}</p> : <p className="text-slate-500 text-sm font-semibold">Not checked yet.</p>}
        <button onClick={async () => setHealth(await tutorHealth())} className="mt-2 px-4 py-2 rounded-xl border-2 border-slate-600 text-slate-200 font-extrabold text-sm" data-testid="health-btn">Check connection</button>
      </div>
    </div>
  );
}

// ============================================================
// v10 UI: goal ring, streak celebration, placement, plan,
// daily mission, family league
// ============================================================
function GoalRing({ value, goal, size = 44 }) {
  const pct = Math.min(1, goal ? value / goal : 0);
  const r = (size - 6) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`${value} of ${goal} XP today`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#334155" strokeWidth="5" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={pct >= 1 ? "#10B981" : "#F59E0B"} strokeWidth="5" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dashoffset .6s" }} />
      <text x="50%" y="54%" textAnchor="middle" dominantBaseline="middle" fontSize="11" fontWeight="900" fill={pct >= 1 ? "#34D399" : "#FBBF24"}>{pct >= 1 ? "✓" : `${Math.round(pct * 100)}%`}</text>
    </svg>
  );
}

function StreakCelebration({ data, name, onClose }) {
  useEffect(() => { try { speak(data.milestone ? `¡${data.streak} días seguidos! ¡Increíble!` : "¡Muy bien!"); } catch (e) {} }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6" role="dialog" aria-label="Streak celebration">
      <style>{`@keyframes flamePop{0%{transform:scale(.3) rotate(-12deg);opacity:0}60%{transform:scale(1.25) rotate(6deg);opacity:1}100%{transform:scale(1) rotate(0)}}`}</style>
      <div className="bg-slate-800 border-2 border-orange-500 rounded-3xl p-7 text-center max-w-sm w-full">
        <div className="text-7xl mb-2" style={{ animation: "flamePop .7s ease-out" }}>🔥</div>
        {data.milestone && <h2 className="text-3xl font-extrabold text-orange-400 mb-1">¡{data.streak} días seguidos!</h2>}
        {!data.milestone && <h2 className="text-2xl font-extrabold text-orange-400 mb-1">Racha: {data.streak} {data.streak === 1 ? "día" : "días"}</h2>}
        <p className="text-slate-300 font-semibold mb-3">{name}, your streak is {data.streak} {data.streak === 1 ? "day" : "days"} strong.</p>
        {data.freezeUsed > 0 && <p className="text-sky-300 font-bold text-sm mb-2">❄️ A streak freeze covered {data.freezeUsed === 1 ? "the day you missed" : `the ${data.freezeUsed} days you missed`}.</p>}
        {data.freezeEarned && <p className="text-sky-300 font-bold text-sm mb-2">❄️ You earned a streak freeze. It saves your streak if you miss a day.</p>}
        <div className="mt-4"><ChunkyBtn onClick={onClose} full>¡Vamos!</ChunkyBtn></div>
      </div>
    </div>
  );
}

// ---------- PLACEMENT ----------
function PlacementItem({ item, isK5, profile, name, onAnswer }) {
  const opts = useMemo(() => {
    if (!item.opts) return null;
    const rng = mulberry32(hashStr(item.id + profile.id));
    return shuffle(rng, item.opts.map((o, i) => ({ o, ok: i === 0 })));
  }, [item.id]);
  const es = personalize(item.es, profile, name);
  const en = personalize(item.en, profile, name);
  useEffect(() => {
    if (item.type === "listen" || item.type === "pic") speak(item.say);
    if (item.type === "speak") speak(es);
  }, [item.id]);

  if (item.type === "speak") {
    return (
      <div className="text-center">
        <div className="text-xs font-extrabold tracking-widest uppercase text-teal-300 bg-teal-900/40 inline-block px-3 py-1 rounded-full mb-4">🎙 {SKILL_META.speaking.es}</div>
        <p className="text-slate-400 font-semibold mb-2">{isK5 ? "Listen, then say it out loud:" : "Listen, then say this out loud:"}</p>
        <div className="bg-teal-900/40 border-2 border-teal-700 rounded-3xl p-5 mb-4">
          <p className="text-2xl font-extrabold text-teal-200 mb-1">{es}</p>
          <p className="text-sm text-teal-300 font-semibold mb-3">{en}</p>
          <AudioBtn text={es} big slow />
        </div>
        <MicCheck es={es} onPass={() => onAnswer(1)} label="Dilo, te escucho" />
        <p className="text-xs text-slate-500 font-bold mb-2">{isK5 ? "Grown-up: how did he do?" : "No mic? Rate it honestly:"}</p>
        <div className="grid grid-cols-3 gap-2">
          <button onClick={() => onAnswer(1)} className="rounded-2xl border-2 border-emerald-600 bg-emerald-900/40 text-emerald-300 font-extrabold text-xs py-3">✅ Clear</button>
          <button onClick={() => onAnswer(0.5)} className="rounded-2xl border-2 border-amber-600 bg-amber-900/40 text-amber-300 font-extrabold text-xs py-3">🔁 So-so</button>
          <button onClick={() => onAnswer(0)} className="rounded-2xl border-2 border-slate-600 bg-slate-800 text-slate-300 font-extrabold text-xs py-3">🤐 Couldn't</button>
        </div>
      </div>
    );
  }
  const meta = SKILL_META[item.skill];
  return (
    <div className="text-center">
      <div className="text-xs font-extrabold tracking-widest uppercase text-sky-300 bg-sky-900/40 inline-block px-3 py-1 rounded-full mb-4">{meta.icon} {meta.es}</div>
      {item.type === "mc" && <p className="text-xl font-extrabold text-slate-100 mb-6">{item.q}</p>}
      {(item.type === "listen" || item.type === "pic") && (
        <div className="mb-6">
          <p className="text-slate-400 font-semibold mb-3">{isK5 ? "Escucha… ¿cuál es?" : "What did you hear?"}</p>
          <button onClick={() => speak(item.say)} aria-label="Play again" className="w-20 h-20 rounded-full bg-sky-600 text-white text-4xl shadow-lg active:scale-95 transition-transform">🔊</button>
          <div><button onClick={() => speak(item.say, 0.55)} className="mt-2 text-xs font-bold text-slate-400 underline">🐢 slower</button></div>
        </div>
      )}
      <div className={item.type === "pic" ? "grid grid-cols-3 gap-3" : "grid gap-3"}>
        {opts.map((op, i) => (
          <button key={i} onClick={() => onAnswer(op.ok ? 1 : 0)} data-correct={op.ok ? "1" : "0"}
            className={`rounded-2xl border-2 border-slate-600 bg-slate-800 text-slate-100 font-bold transition-all active:scale-95 active:border-sky-500 ${item.type === "pic" ? "text-5xl py-6" : "text-left px-4 py-3"}`}>
            {op.o}
          </button>
        ))}
      </div>
      <button onClick={() => onAnswer(0)} className="mt-4 px-5 py-2 rounded-xl border-2 border-dashed border-slate-600 text-slate-400 font-extrabold text-sm">🤷 No sé</button>
    </div>
  );
}

function PlacementTest({ profile, name, onFinish, onPlan, onExit }) {
  const isK5 = profile.level === "k5";
  const bank = placementBank(profile.level);
  const [stage, setStage] = useState("intro"); // intro | run | results
  const [group, setGroup] = useState(-1);      // -1 base, 0..n bands
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [groupAnswers, setGroupAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const items = group === -1 ? bank.base : bank.bands[group];
  const item = items[idx];
  const asked = answers.length + groupAnswers.length;

  const answer = (score) => {
    const a = { id: item.id, skill: item.skill, score };
    const ga = [...groupAnswers, a];
    if (idx + 1 < items.length) { setGroupAnswers(ga); setIdx(idx + 1); return; }
    const all = [...answers, ...ga];
    const step = placementStep(profile.level, group, ga, items);
    if (step.next === "band") { setAnswers(all); setGroupAnswers([]); setGroup(step.band); setIdx(0); return; }
    const res = placementResult(profile, all, step.passed);
    setAnswers(all); setGroupAnswers([]); setResult(res); setStage("results");
    onFinish(res);
  };

  if (stage === "intro") {
    return (
      <div className="max-w-lg mx-auto px-4 py-6">
        <button onClick={onExit} className="text-slate-500 font-bold mb-4">✕ Close</button>
        <div className="rounded-3xl p-6 text-white mb-5" style={{ background: "linear-gradient(135deg,#0E7490,#0EA5E9)" }}>
          <div className="text-xs font-extrabold tracking-widest uppercase opacity-80 mb-1">Prueba de nivel · {profile.emoji} {name}</div>
          <h2 className="text-2xl font-extrabold">Find your starting point</h2>
          <p className="text-sm font-semibold opacity-90 mt-2">{isK5 ? "About 3 minutes. Pictures and sounds only." : "About 5 minutes. It gets harder as you go, and stops when it finds your level."}</p>
        </div>
        <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-5 mb-5 grid gap-3">
          {isK5 ? (
            <>
              <p className="text-slate-200 font-semibold">👨‍👩‍👦 Grown-up: sit with {name}. Tap 🔊 and let him point to the picture.</p>
              <p className="text-slate-200 font-semibold">🎙 On the speaking cards, you judge how he did.</p>
              <p className="text-slate-200 font-semibold">🤷 If he doesn't know, tap <b>No sé</b>. No guessing.</p>
            </>
          ) : (
            <>
              <p className="text-slate-200 font-semibold">🤷 Don't guess. Tap <b>No sé</b> when you don't know. Guessing puts you in lessons that are too hard.</p>
              <p className="text-slate-200 font-semibold">🔊 Sound on. Some questions are listening only.</p>
              <p className="text-slate-200 font-semibold">🎙 You'll say a few things out loud too.</p>
            </>
          )}
        </div>
        <ChunkyBtn onClick={() => setStage("run")} full>{isK5 ? "¡Vamos! 🚀" : "Start →"}</ChunkyBtn>
      </div>
    );
  }

  if (stage === "results" && result) {
    const sk = readSkills(result);
    const topic = TOPICS[Math.floor((result.startDay - 1) / 5)];
    return (
      <div className="max-w-lg mx-auto px-4 py-6 pb-16">
        <div className="text-center mb-5">
          <div className="text-6xl mb-2">{sk.freshStart ? "🌱" : "🎯"}</div>
          <h2 className="text-2xl font-extrabold text-slate-100">{sk.freshStart ? "Clean slate. Perfect." : "Level found!"}</h2>
          <p className="text-slate-400 font-semibold mt-1">{sk.freshStart ? "No bad habits to undo. You start at the beginning, and you'll speak today." : `You tested out of ${result.startDay - 1} days.`}</p>
        </div>
        <div className="rounded-3xl p-5 text-white mb-4" style={{ backgroundColor: topic ? topic.color : "#1B3A6B" }}>
          <div className="text-xs font-extrabold tracking-widest uppercase opacity-80">Your starting point</div>
          <div className="text-xl font-extrabold">Day {result.startDay} · {topic ? topic.title : ""}</div>
        </div>
        <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-5 mb-4">
          <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-3">Skill snapshot</div>
          <div className="grid gap-3">
            {sk.rows.map((r) => (
              <div key={r.key} data-skill={r.key}>
                <div className="flex justify-between text-sm font-bold mb-1"><span className="text-slate-200">{r.icon} {r.en}</span><span className="text-slate-400">{r.pct}%</span></div>
                <div className="h-3 bg-slate-700 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.max(4, r.pct)}%`, backgroundColor: r.pct >= 70 ? "#10B981" : r.pct >= 40 ? "#F59E0B" : "#F43F5E" }} /></div>
              </div>
            ))}
          </div>
        </div>
        {sk.strengths.length > 0 && (
          <div className="bg-emerald-900/40 border-2 border-emerald-700 rounded-3xl p-4 mb-3">
            <div className="text-xs font-extrabold uppercase tracking-widest text-emerald-300 mb-1">💪 Strongest</div>
            <p className="text-emerald-100 font-semibold">{sk.strengths.map((s) => `${s.icon} ${s.en}`).join(" · ")}</p>
          </div>
        )}
        {sk.focus.length > 0 && (
          <div className="bg-amber-900/40 border-2 border-amber-700 rounded-3xl p-4 mb-5">
            <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300 mb-2">🎯 Focus first</div>
            {sk.focus.map((f) => <p key={f.key} className="text-amber-100 font-semibold text-sm mb-1">{f.icon} <b>{f.en}:</b> {f.focus}</p>)}
          </div>
        )}
        <div className="grid gap-2">
          <ChunkyBtn onClick={onPlan} full>See my plan →</ChunkyBtn>
          <ChunkyBtn onClick={onExit} color="gray" full>Back to the path</ChunkyBtn>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onExit} className="text-slate-500 font-bold text-xl" aria-label="Close">✕</button>
        <div className="flex-1 text-xs font-extrabold uppercase tracking-widest text-slate-400">
          {group === -1 ? "Warm-up" : `Level ${group + 1}`} · question {asked + 1}
        </div>
      </div>
      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-6" key={item.id}>
        <PlacementItem item={item} isK5={isK5} profile={profile} name={name} onAnswer={answer} />
      </div>
    </div>
  );
}

// ---------- PLAN ----------
function PlanScreen({ profile, name, progress, placement, onGoal, onRetake, onExit }) {
  const plan = computePlan(profile, progress);
  const sk = placement ? readSkills(placement) : null;
  const goalDays = daysBetween(todayStr(), GOAL_DATE);
  const goal = progress.dailyGoal || profile.goal;
  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-16">
      <button onClick={onExit} className="text-slate-500 font-bold mb-4">✕ Close</button>
      <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "linear-gradient(135deg,#7A2E3F,#C2410C)" }}>
        <div className="text-xs font-extrabold tracking-widest uppercase opacity-80">Mi plan · {profile.emoji} {name}</div>
        <h2 className="text-2xl font-extrabold">{goalDays > 0 ? `${goalDays} días para la meta 🎯` : "¡Meta cumplida! 🎯"}</h2>
        <p className="text-sm font-semibold opacity-90 mt-1">{plan.done} of {plan.target} lessons done{profile.level === "k5" ? " (his goal)" : ""}.</p>
      </div>

      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-5 mb-4">
        <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-2">📅 Pace to reach the goal</div>
        {plan.remaining === 0 ? <p className="text-emerald-300 font-extrabold">Goal reached. Keep the streak and review.</p> : (
          <>
            <p className="text-3xl font-extrabold text-amber-400" data-testid="perweek">{Math.min(plan.perWeek, 7)} lessons a week</p>
            <p className="text-slate-400 font-semibold text-sm mt-1">{plan.remaining} lessons left · {Math.floor(plan.daysLeft / 7)} weeks until May 3.</p>
            {plan.perWeek > 7 && <p className="text-rose-300 font-semibold text-sm mt-2">That's more than one a day. Do the most useful weeks first: Greetings, ESTAR, Questions, Food & GUSTAR, Time & numbers, and Real-world missions.</p>}
          </>
        )}
      </div>

      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-5 mb-4">
        <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-3">⚡ Daily goal</div>
        <div className="grid grid-cols-4 gap-2">
          {GOAL_OPTIONS.map((g) => (
            <button key={g.xp} onClick={() => onGoal(g.xp)} data-goal={g.xp}
              className={`rounded-2xl border-2 py-2 text-center ${goal === g.xp ? "border-amber-500 bg-amber-900/40" : "border-slate-600 bg-slate-800"}`}>
              <div className={`font-extrabold ${goal === g.xp ? "text-amber-300" : "text-slate-200"}`}>{g.xp}</div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">{g.label}</div>
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500 font-semibold mt-2">One lesson is roughly {profile.level === "k5" ? "100" : "130 to 220"} XP. The Misión is 40.</p>
      </div>

      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-5 mb-4">
        <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-3">🗓 Every day</div>
        {plan.routine.map((r, i) => <p key={i} className="text-slate-200 font-semibold mb-2">{i + 1}. {r}</p>)}
      </div>

      {sk && sk.focus.length > 0 && (
        <div className="bg-amber-900/40 border-2 border-amber-700 rounded-3xl p-5 mb-4">
          <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300 mb-2">🎯 Your focus</div>
          {sk.focus.map((f) => <p key={f.key} className="text-amber-100 font-semibold text-sm mb-2">{f.icon} <b>{f.en}:</b> {f.focus}</p>)}
        </div>
      )}

      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-5 mb-4">
        <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-3">🧭 Checkpoints</div>
        <div className="grid gap-3">
          {plan.checkpoints.map((c) => (
            <div key={c.by} className="flex gap-3 items-start" data-status={c.status}>
              <div className="text-lg">{c.status === "done" ? "✅" : c.status === "behind" ? "⚠️" : "⬜"}</div>
              <div>
                <div className="text-xs font-extrabold text-slate-400 uppercase">By {parseLocal(c.by).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · Day {c.day}</div>
                <div className="text-slate-200 font-semibold text-sm">{c.can}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <ChunkyBtn onClick={onRetake} color="gray" full>{placement ? "🔁 Retake the placement test" : "📝 Take the placement test"}</ChunkyBtn>
    </div>
  );
}

// ---------- DAILY MISSION ----------
function DailyMission({ profile, name, progress, onDone, onExit }) {
  const isK5 = profile.level === "k5";
  const [phrases] = useState(() => missionPhrases(profile, name, progress, todayStr()));
  const [i, setI] = useState(0);
  const [results, setResults] = useState([]);
  const [finished, setFinished] = useState(false);
  const cur = phrases[i];
  useEffect(() => { if (cur && !finished) speak(cur.es); }, [i, finished]);
  const mark = (ok) => {
    const r = [...results, { key: cur.key, es: cur.es, en: cur.en, ok }];
    setResults(r);
    if (i + 1 < phrases.length) setI(i + 1); else setFinished(true);
  };
  if (finished) {
    const said = results.filter((r) => r.ok).length;
    return (
      <div className="max-w-lg mx-auto px-4 py-8 text-center">
        <div className="text-6xl mb-3">🎙</div>
        <h2 className="text-2xl font-extrabold text-slate-100 mb-1">¡Misión cumplida!</h2>
        <p className="text-slate-400 font-semibold mb-5">You said {said} of {phrases.length} out loud today.</p>
        <div className="bg-amber-900/40 border-2 border-amber-700 rounded-3xl p-5 mb-5 text-left">
          <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300 mb-2">⭐ Bonus, for real life</div>
          <p className="text-amber-100 font-semibold">{isK5 ? "Say one of these to Mamá before bed:" : "Say one of these to Mamá today, in a real moment:"}</p>
          {results.map((r) => <p key={r.key} className="text-amber-200 font-extrabold mt-1">“{r.es}”</p>)}
        </div>
        <ChunkyBtn onClick={() => onDone(results)} full>Collect +{10 * phrases.length + 10} XP</ChunkyBtn>
      </div>
    );
  }
  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onExit} className="text-slate-500 font-bold text-xl" aria-label="Close">✕</button>
        <div className="flex-1 h-4 bg-slate-700 rounded-full overflow-hidden">
          <div className="h-full bg-teal-500 rounded-full transition-all duration-500" style={{ width: `${(i / phrases.length) * 100}%` }} />
        </div>
        <div className="text-teal-300 font-extrabold text-sm">{i + 1}/{phrases.length}</div>
      </div>
      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-6 text-center" key={cur.key}>
        <div className="text-xs font-extrabold tracking-widest uppercase text-teal-300 bg-teal-900/40 inline-block px-3 py-1 rounded-full mb-4">🎙 Misión del día</div>
        <p className="text-slate-400 font-semibold mb-1">{cur.en}</p>
        <p className="text-3xl font-extrabold text-teal-200 mb-4">{cur.es}</p>
        <div className="mb-5"><AudioBtn text={cur.es} big slow /></div>
        <MicCheck es={cur.es} onPass={() => mark(true)} label="Dilo, te escucho" />
        <p className="text-xs text-slate-500 font-bold mb-2">{isK5 ? "Grown-up: did he say it?" : "Said it out loud? Be honest:"}</p>
        <div className="grid grid-cols-2 gap-3">
          <ChunkyBtn onClick={() => mark(false)} color="gray">Not yet</ChunkyBtn>
          <ChunkyBtn onClick={() => mark(true)}>{isK5 ? "¡Lo dijo! ✓" : "I said it ✓"}</ChunkyBtn>
        </div>
      </div>
    </div>
  );
}

// ---------- FAMILY LEAGUE ----------
function FamilyLeague({ progressMap, names, currentId }) {
  const rows = PROFILES.map((p) => {
    const pr = progressMap[p.id] || defaultProgress;
    return { p, xp: weekXP(pr), streak: liveStreak(pr).streak };
  }).sort((a, b) => b.xp - a.xp);
  const medals = ["🥇", "🥈", "🥉", "🎖"];
  return (
    <div className="bg-slate-800 border-2 border-slate-700 rounded-3xl p-4 mt-3" data-testid="league">
      <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-2">🏆 Liga familiar · this week</div>
      {rows.map((r, i) => (
        <div key={r.p.id} className={`flex items-center gap-3 py-1.5 ${r.p.id === currentId ? "text-sky-300" : "text-slate-200"}`}>
          <span className="w-6 text-center">{r.xp > 0 ? medals[i] : "·"}</span>
          <span className="text-lg">{r.p.emoji}</span>
          <span className="flex-1 font-extrabold text-sm">{names[r.p.id] || r.p.label}</span>
          <span className="text-xs font-bold text-orange-400">🔥{r.streak}</span>
          <span className="w-16 text-right font-extrabold text-sm text-amber-400">{r.xp} XP</span>
        </div>
      ))}
    </div>
  );
}

function Home({ profile, names, progress, progressMap, allProfiles, placement, onSwitch, onRename, onStartDay, onPractice, onArcade, srsCount, protocol, onProtocol, onPlacement, onPlan, onMission, onTutor, onConversa, onReview, reviewCount }) {
  const doneSet = doneDaySet(progress);
  const completedSet = new Set(progress.completed);
  const skippedSet = new Set(progress.skipped || []);
  const nextDayNum = nextDayFor(progress);
  const nextMonth = Math.floor((Math.min(nextDayNum, TOTAL_DAYS) - 1) / 30);
  const [openMonth, setOpenMonth] = useState(nextMonth);
  useEffect(() => setOpenMonth(nextMonth), [profile.id, nextMonth]);
  const [renaming, setRenaming] = useState(false);
  const [nameVal, setNameVal] = useState("");
  const displayName = names[profile.id] || profile.label;
  const ls = liveStreak(progress);
  const goal = progress.dailyGoal || profile.goal;
  const xpToday = todayXP(progress);
  const missionDone = !!(progress.missions || {})[todayStr()];
  const goalDays = daysBetween(todayStr(), GOAL_DATE);
  const nextTopic = TOPICS[Math.floor((Math.min(nextDayNum, TOTAL_DAYS) - 1) / 5)];
  const todaysPhrases = missionPhrases(profile, displayName, progress, todayStr());

  return (
    <div className="max-w-lg mx-auto px-4 pb-16">
      <div className="pt-5 pb-3">
        <div className="flex items-baseline justify-between mb-3">
          <h1 className="text-2xl font-extrabold text-slate-100">El Camino</h1>
          <span className="text-xs font-extrabold text-amber-400" data-testid="countdown">{goalDays > 0 ? `🎯 Meta: ${goalDays} días` : "🎯 ¡Meta cumplida!"}</span>
        </div>
        <div className="flex gap-2 mb-3">
          {allProfiles.map((p) => (
            <button key={p.id} onClick={() => onSwitch(p.id)} data-profile={p.id}
              className={`flex-1 rounded-2xl border-2 px-1 py-2 text-center transition-all ${p.id === profile.id ? "border-sky-500 bg-sky-900/40" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
              <div className="text-xl">{p.emoji}</div>
              <div className={`text-[11px] font-extrabold ${p.id === profile.id ? "text-sky-300" : "text-slate-400"}`}>{names[p.id] || p.label}</div>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-sm font-bold text-slate-300">Learning as: {profile.emoji} {displayName}</span>
          {!renaming ? (
            <button onClick={() => { setNameVal(displayName); setRenaming(true); }} className="text-xs text-slate-500 font-bold">✏️ rename</button>
          ) : (
            <span className="flex gap-1 items-center">
              <input value={nameVal} onChange={(e) => setNameVal(e.target.value)} className="bg-slate-800 text-slate-100 border-2 border-slate-600 rounded-xl px-2 py-1 text-sm font-bold w-28" />
              <button onClick={() => { onRename(profile.id, nameVal.trim() || profile.label); setRenaming(false); }} className="text-xs font-extrabold text-emerald-400">Save</button>
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <div className="flex-1 bg-slate-800 border-2 border-slate-700 rounded-2xl px-3 py-2 text-center" data-testid="streak">
            <div className={`font-extrabold ${ls.status === "done" ? "text-orange-400" : ls.status === "lost" || ls.status === "new" ? "text-slate-500" : "text-orange-300"}`}>🔥 {ls.streak}{(progress.freezes || 0) > 0 ? <span className="text-sky-300 text-xs"> ❄️{progress.freezes}</span> : null}</div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">{ls.status === "risk" ? "Practice today!" : ls.status === "frozen" ? "Frozen" : "Streak"}</div>
          </div>
          <div className="flex-1 bg-slate-800 border-2 border-slate-700 rounded-2xl px-2 py-1 flex items-center justify-center gap-2" data-testid="goal">
            <GoalRing value={xpToday} goal={goal} />
            <div className="text-left">
              <div className="font-extrabold text-amber-400 text-sm">{xpToday}/{goal}</div>
              <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">XP today</div>
            </div>
          </div>
          <div className="flex-1 bg-slate-800 border-2 border-slate-700 rounded-2xl px-3 py-2 text-center">
            <div className="font-extrabold text-emerald-400">{doneSet.size}/{TOTAL_DAYS}</div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Days</div>
          </div>
        </div>
        {ls.status === "risk" && <p className="text-xs font-extrabold text-orange-300 mt-2 text-center">🔥 Your {ls.streak}-day streak ends tonight. One Misión saves it.</p>}

        {!placement && (
          <button onClick={onPlacement} data-testid="placement-cta"
            className="w-full mt-3 rounded-3xl p-4 text-left text-white border-b-4 border-cyan-900 active:border-b-0 active:translate-y-1 transition-all"
            style={{ background: "linear-gradient(135deg,#0E7490,#0EA5E9)" }}>
            <div className="text-xs font-extrabold uppercase tracking-widest opacity-90">Start here · {profile.level === "k5" ? "3 min" : "5 min"}</div>
            <div className="text-lg font-extrabold">📝 Prueba de nivel</div>
            <div className="text-sm font-semibold opacity-90">Find {profile.level === "k5" ? "his" : "your"} starting point and get a personal plan.</div>
          </button>
        )}

        <button onClick={missionDone ? undefined : onMission} disabled={missionDone} data-testid="mission-card"
          className={`w-full mt-3 rounded-3xl p-4 text-left border-2 transition-all ${missionDone ? "bg-teal-900/40 border-teal-700" : "bg-slate-800 border-teal-500 active:translate-y-0.5"}`}>
          <div className="flex items-center justify-between">
            <div className="text-xs font-extrabold uppercase tracking-widest text-teal-300">🎙 Misión del día · say it out loud</div>
            <div className="text-xs font-extrabold text-teal-300">{missionDone ? "✓ Done" : `+${10 * todaysPhrases.length + 10} XP`}</div>
          </div>
          <div className="mt-2 grid gap-1">
            {todaysPhrases.map((ph) => <div key={ph.key} className={`font-extrabold ${missionDone ? "text-teal-400" : "text-slate-100"}`}>“{ph.es}”</div>)}
          </div>
        </button>

        <div className="mt-3 rounded-3xl p-4 border-2 border-violet-500 bg-slate-800" data-testid="tutor-card">
          <div className="flex items-center justify-between">
            <div className="text-xs font-extrabold uppercase tracking-widest text-violet-300">🤖 Tu tutor{tutorReady() ? ` · made for ${displayName}` : ""}</div>
            {!tutorReady() && <div className="text-[10px] font-extrabold text-slate-500 uppercase">AI not connected</div>}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button onClick={onTutor} data-testid="tutor-session" className="py-3 rounded-2xl bg-violet-600 border-b-4 border-violet-900 text-white font-extrabold text-sm active:border-b-0 active:translate-y-1">🎯 {tutorReady() ? "Sesión para ti" : "Repaso inteligente"}</button>
            <button onClick={onConversa} data-testid="conversa-btn" className="py-3 rounded-2xl bg-fuchsia-600 border-b-4 border-fuchsia-900 text-white font-extrabold text-sm active:border-b-0 active:translate-y-1">💬 Conversa</button>
          </div>
        </div>

        {nextDayNum <= TOTAL_DAYS && (
          <button onClick={() => onStartDay(nextDayNum)} data-testid="continue"
            className="w-full mt-3 rounded-3xl p-4 text-left text-white border-b-4 active:border-b-0 active:translate-y-1 transition-all"
            style={{ backgroundColor: nextTopic ? nextTopic.color : "#1B3A6B", borderColor: "rgba(0,0,0,.35)" }}>
            <div className="text-xs font-extrabold uppercase tracking-widest opacity-80">▶ Next lesson · Day {nextDayNum}</div>
            <div className="text-lg font-extrabold">{nextTopic ? nextTopic.title : ""}</div>
          </button>
        )}

        <div className="grid grid-cols-2 gap-2 mt-2">
          <button onClick={onPlan} className="py-2.5 rounded-2xl border-2 border-orange-700 bg-orange-900/40 text-orange-300 font-extrabold text-sm" data-testid="plan-btn">🧭 Mi plan</button>
          <button onClick={doneSet.size > 0 ? onPractice : undefined} disabled={doneSet.size === 0}
            className="py-2.5 rounded-2xl border-2 border-dashed border-sky-600 text-sky-400 font-extrabold text-sm disabled:opacity-40">
            {srsCount > 0 ? `🎯 Práctica · ${srsCount}` : "🔄 Práctica"}
          </button>
        </div>

        <FamilyLeague progressMap={progressMap} names={names} currentId={profile.id} />

        {(reviewCount > 0 || tutorReady()) && (
          <button onClick={onReview} data-testid="review-btn"
            className="w-full mt-3 py-2.5 rounded-2xl border-2 border-pink-600 bg-pink-900/30 text-pink-200 font-extrabold text-sm">
            👩‍🏫 Revisión de Mamá{reviewCount > 0 ? ` · ${reviewCount} ${reviewCount === 1 ? "nueva" : "nuevas"}` : ""}
          </button>
        )}
        <button onClick={onProtocol}
          className="w-full mt-3 py-3 rounded-2xl font-extrabold text-white border-b-4 border-orange-800 active:border-b-0 active:translate-y-1 transition-all flex items-center justify-center gap-2"
          style={{ background: "linear-gradient(135deg,#B45309,#D97706)" }}>
          🏡 Protocolo Familiar {protocol ? `· ${Object.keys(protocol.signed || {}).length}/6${protocol.streak ? " · 🔥" + protocol.streak : ""}` : ""}
        </button>
        <div className="mt-2 grid gap-2">
          {(profile.level === "k5" || profile.id === "papa") && (
            <button onClick={() => onArcade("robo")}
              className="w-full py-3 rounded-2xl font-extrabold text-white border-b-4 border-violet-800 active:border-b-0 active:translate-y-1 transition-all"
              style={{ background: "linear-gradient(135deg,#7C3AED,#A855F7)" }}>
              🤖 Robo-Amigos · ¡palabras al rescate!
            </button>
          )}
          {profile.level !== "k5" && (
            <button onClick={() => onArcade("tour")}
              className="w-full py-3 rounded-2xl font-extrabold text-white border-b-4 border-sky-800 active:border-b-0 active:translate-y-1 transition-all"
              style={{ background: "linear-gradient(135deg,#0C4A6E,#0EA5E9)" }}>
              🌍 Vuelta al Mundo · word rush por 8 ciudades
            </button>
          )}
        </div>
      </div>

      {MONTHS.map((month, mi) => {
        const monthDays = Array.from({ length: 30 }, (_, i) => mi * 30 + i + 1);
        const doneCount = monthDays.filter((d) => doneSet.has(d)).length;
        const open = openMonth === mi;
        return (
          <div key={mi} className="mt-4">
            <button onClick={() => setOpenMonth(open ? -1 : mi)} className="w-full rounded-3xl px-5 py-4 text-white text-left" style={{ backgroundColor: month.color }}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-lg font-extrabold">{month.name}</div>
                  <div className="text-xs opacity-90 font-semibold">{doneCount}/30 days</div>
                </div>
                <div className="text-2xl">{open ? "▾" : "▸"}</div>
              </div>
              <div className="mt-2 h-2 bg-white/25 rounded-full overflow-hidden"><div className="h-full bg-white rounded-full" style={{ width: `${(doneCount / 30) * 100}%` }} /></div>
            </button>
            {open && (
              <div className="mt-3 grid gap-3">
                {month.topics.map((topic, ti) => {
                  const base = (mi * 6 + ti) * 5;
                  return (
                    <div key={ti} className="bg-slate-800 border-2 border-slate-700 rounded-3xl p-4">
                      <div className="font-extrabold text-slate-100 mb-0.5">Week {mi * 6 + ti + 1}: {topic.title}</div>
                      <div className="text-xs text-slate-400 font-semibold mb-3">Learn · Build · Patterns · Gauntlet · 🎙 Checkpoint</div>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4, 5].map((n) => {
                          const dnum = base + n;
                          const done = completedSet.has(dnum);
                          const skipped = !done && skippedSet.has(dnum);
                          const isNext = dnum === nextDayNum;
                          const locked = !done && !skipped && !isNext;
                          return (
                            <button key={n} disabled={locked} onClick={() => onStartDay(dnum)} data-day={dnum}
                              title={skipped ? "Tested out. Tap to review." : undefined}
                              className={`flex-1 h-12 rounded-2xl font-extrabold border-b-4 transition-all text-sm ${
                                done ? "bg-emerald-600 border-emerald-800 text-white"
                                : skipped ? "bg-sky-900/40 border-sky-800 text-sky-300"
                                : isNext ? "bg-amber-400 border-amber-600 text-amber-950 animate-pulse"
                                : "bg-slate-800 border-slate-700 text-slate-300 cursor-not-allowed"
                              } ${!locked ? "active:border-b-0 active:translate-y-1" : ""}`}>
                              {done ? "✓" : skipped ? "⏩" : locked ? "🔒" : n === 5 ? "🎙" : "D" + dnum}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {doneSet.size === TOTAL_DAYS && (
        <div className="mt-8 bg-teal-600 text-white rounded-3xl p-6 text-center">
          <div className="text-5xl mb-2">🎓</div>
          <div className="text-xl font-extrabold mb-1">¡Felicidades, {displayName}!</div>
          <p className="text-sm opacity-90 font-medium">90 days done. Final exam: a full family dinner, en español. Mamá is the judge.</p>
        </div>
      )}
    </div>
  );
}

// ============================================================
// APP ROOT
// ============================================================
export default function App() {
  const [profileId, setProfileId] = useState(null);
  const [names, setNames] = useState({});
  const [progressMap, setProgressMap] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [activeDay, setActiveDay] = useState(null);
  const [isPractice, setIsPractice] = useState(false);
  const [activeGame, setActiveGame] = useState(null);
  const [srsCount, setSrsCount] = useState(0);
  const [protocol, setProtocol] = useState(null);
  const [placements, setPlacements] = useState({});
  const [reviewCount, setReviewCount] = useState(0);

  useEffect(() => {
    (async () => {
      const n = await loadNames();
      setNames(n);
      let last = "papa";
      try { const r = await window.storage.get("camino3-lastprofile"); if (r && r.value) last = r.value; } catch (e) {}
      const map = {};
      const pl = {};
      for (const p of PROFILES) { map[p.id] = await loadProgress(p.id); pl[p.id] = await loadPlacement(p.id); }
      setProgressMap(map);
      setPlacements(pl);
      setProfileId(last);
      setLoaded(true);
    })();
    try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => getSpanishVoice(); } catch (e) {}
  }, []);
  useEffect(() => {
    (async () => {
      const raw = await loadProtocol();
      const rolled = rolloverProtocol(raw);
      setProtocol(rolled);
      if (rolled.weekKey !== raw.weekKey) saveProtocol(rolled);
    })();
  }, []);
  useEffect(() => {
    if (activeGame || activeDay) return;
    loadTutorLog().then((l) => setReviewCount(l.filter((e) => !e.status).length));
  }, [activeGame, activeDay]);
  useEffect(() => {
    if (!profileId) return;
    (async () => { const m = await loadSRS(profileId); setSrsCount(srsDue(m).length); })();
  }, [profileId]);

  const profile = PROFILES.find((p) => p.id === profileId) || PROFILES[0];
  const progress = progressMap[profile.id] || defaultProgress;
  const displayName = names[profile.id] || profile.label;

  const signProtocol = (id) => {
    setProtocol((prev) => {
      const p = prev || { ...defaultProtocol };
      const now = new Date();
      const stampTxt = now.toLocaleDateString("es-MX", { weekday: "short" }) + " " + now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      const np = { ...p, signed: { ...p.signed, [id]: stampTxt } };
      const allDone = Object.keys(np.signed).length >= PROTOCOL_ITEMS.length;
      if (allDone && !np.counted) { np.streak = (np.streak || 0) + 1; np.counted = true; }
      saveProtocol(np);
      return np;
    });
  };
  const switchProfile = (pid) => {
    setProfileId(pid);
    setActiveDay(null);
    setActiveGame(null);
    try { window.storage.set("camino3-lastprofile", pid); } catch (e) {}
  };
  const rename = (pid, name) => { const n = { ...names, [pid]: name }; setNames(n); saveNames(n); };
  const startDay = (dnum) => { setActiveDay(buildDay(dnum, profile)); setIsPractice(false); };
  const startPractice = async () => {
    const rng = mulberry32(Date.now() % 100000);
    const srsMap = await loadSRS(profile.id);
    const due = srsDue(srsMap).slice(0, 10);
    const exs = [];
    for (const e of due) { const ex = srsExercise(rng, e, profile.level); if (ex) exs.push(ex); }
    const weakCount = exs.length;
    if (exs.length < 10) {
      const days = shuffle(rng, [...doneDaySet(progress)]).slice(0, 12);
      for (const d of days) {
        const built = buildDay(d, profile);
        const graded = built.exercises.filter((e) => e.t !== "card" && e.t !== "dialogue");
        if (graded.length) exs.push(pick(rng, graded));
        if (exs.length >= 10) break;
      }
    }
    if (!exs.length) return;
    setActiveDay({ day: 0, title: weakCount ? `Práctica · 🎯 ${weakCount} weak ${weakCount === 1 ? "word" : "words"}` : "Práctica", unitTitle: "Review", unitColor: "#0EA5E9", rule: { title: "", points: [] }, exercises: exs.slice(0, 10) });
    setIsPractice(true);
  };

  const updateProgress = (fn) => setProgressMap((prev) => {
    const p = fn({ ...(prev[profile.id] || defaultProgress) });
    saveProgress(profile.id, p);
    return { ...prev, [profile.id]: p };
  });
  const finishPlacement = (result) => {
    savePlacement(profile.id, result);
    setPlacements((prev) => ({ ...prev, [profile.id]: result }));
    updateProgress((p) => {
      const skipped = [];
      for (let d = 1; d < result.startDay; d++) if (!p.completed.includes(d)) skipped.push(d);
      p.skipped = skipped;
      if (!p.dailyGoal) p.dailyGoal = profile.goal;
      return applyActivity(p, 50);
    });
  };
  const finishMission = (results) => {
    updateProgress((p) => {
      const mphr = { ...(p.mphr || {}) };
      results.forEach((r) => { if (r.ok) mphr[r.key] = (mphr[r.key] || 0) + 1; });
      p.mphr = mphr;
      p.missions = { ...(p.missions || {}), [todayStr()]: true };
      const mk = Object.keys(p.missions).sort();
      while (mk.length > 70) delete p.missions[mk.shift()];
      return applyActivity(p, 10 * results.length + 10);
    });
    (async () => {
      const m = await loadSRS(profile.id);
      results.forEach((r) => srsUpdate(m, { k: r.es, en: r.en, kind: "phrase" }, r.ok));
      await saveSRS(profile.id, m);
      setSrsCount(srsDue(m).length);
    })();
    setActiveGame(null);
  };
  const setGoal = (xp) => updateProgress((p) => ({ ...p, dailyGoal: xp }));
  const startTutorSession = (d) => {
    setActiveDay({ day: 0, title: d.title, unitTitle: "Tutor", unitColor: "#6D28D9", rule: { title: "", points: [] }, exercises: d.exercises, note: d.note });
    setIsPractice(true);
    setActiveGame(null);
  };
  const finishConversa = (res) => {
    const kidTurns = res.turns.filter((t) => t.who === "kid").length;
    updateProgress((p) => applyActivity(p, 10 * kidTurns + 10));
    (async () => {
      if (res.fixes.length) {
        const m = await loadSRS(profile.id);
        res.fixes.forEach((f) => srsUpdate(m, { k: f.fb.corrected_es, en: "", kind: "phrase" }, false));
        await saveSRS(profile.id, m);
        setSrsCount(srsDue(m).length);
      }
      const lines = res.turns.filter((t) => t.who === "tutor").map((t) => logEntry(profile.id, t.es, t.en, "chat"));
      res.fixes.forEach((f) => lines.push(logEntry(profile.id, f.fb.corrected_es, "(correction of: " + f.es + ")", "chat")));
      await appendTutorLog(lines);
      const l = await loadTutorLog();
      setReviewCount(l.filter((e) => !e.status).length);
    })();
    setActiveGame(null);
  };
  const clearCelebrate = () => updateProgress((p) => { delete p.celebrate; return p; });
  const handleComplete = (xpEarned, srResults) => {
    setProgressMap((prev) => {
      let p = { ...(prev[profile.id] || defaultProgress) };
      if (!isPractice && activeDay.day > 0 && !p.completed.includes(activeDay.day)) p.completed = [...p.completed, activeDay.day];
      p = applyActivity(p, xpEarned + (isPractice ? 0 : 20));
      saveProgress(profile.id, p);
      return { ...prev, [profile.id]: p };
    });
    if (srResults && srResults.length) {
      (async () => {
        const m = await loadSRS(profile.id);
        srResults.forEach((r) => srsUpdate(m, r.sr, r.ok));
        await saveSRS(profile.id, m);
        setSrsCount(srsDue(m).length);
      })();
    }
  };

  if (!loaded) {
    return <div className="min-h-screen bg-slate-900 flex items-center justify-center"><div className="text-slate-500 font-extrabold">Cargando el camino…</div></div>;
  }

  return (
    <div className="min-h-screen bg-slate-900" style={{ fontFamily: "'Nunito', 'Segoe UI', system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@500;700;800;900&display=swap');`}</style>
      {activeGame === "robo" ? (
        <RoboRescate profile={profile} names={names} progress={progress} protocol={protocol} onExit={() => setActiveGame(null)} />
      ) : activeGame === "tour" ? (
        <WorldTour profile={profile} names={names} progress={progress} protocol={protocol} onExit={() => setActiveGame(null)} />
      ) : activeGame === "placement" ? (
        <PlacementTest key={profile.id} profile={profile} name={displayName} onFinish={finishPlacement} onPlan={() => setActiveGame("plan")} onExit={() => setActiveGame(null)} />
      ) : activeGame === "plan" ? (
        <PlanScreen profile={profile} name={displayName} progress={progress} placement={placements[profile.id]} onGoal={setGoal} onRetake={() => setActiveGame("placement")} onExit={() => setActiveGame(null)} />
      ) : activeGame === "mission" ? (
        <DailyMission key={profile.id + todayStr()} profile={profile} name={displayName} progress={progress} onDone={finishMission} onExit={() => setActiveGame(null)} />
      ) : activeGame === "tutor" ? (
        <TutorLoader key={profile.id} profile={profile} name={displayName} progress={progress} placement={placements[profile.id]} onReady={startTutorSession} onExit={() => setActiveGame(null)} />
      ) : activeGame === "conversa" ? (
        <Conversa key={profile.id} profile={profile} name={displayName} progress={progress} placement={placements[profile.id]} onDone={finishConversa} onExit={() => setActiveGame(null)} />
      ) : activeGame === "review" ? (
        <MamaReview names={names} onExit={() => setActiveGame(null)} />
      ) : activeGame === "protocol" ? (
        protocol ? <FamilyProtocol protocol={protocol} onSign={signProtocol} onExit={() => setActiveGame(null)} />
        : <div className="min-h-screen flex items-center justify-center text-slate-500 font-extrabold">🏡 …</div>
      ) : activeDay ? (
        <Lesson dayData={activeDay} profile={profile} isPractice={isPractice}
          onExit={() => { setActiveDay(null); setIsPractice(false); }} onComplete={handleComplete} />
      ) : (
        <Home profile={profile} names={names} progress={progress} progressMap={progressMap} allProfiles={PROFILES} placement={placements[profile.id]}
          onSwitch={switchProfile} onRename={rename} onStartDay={startDay} onPractice={startPractice} onArcade={setActiveGame} srsCount={srsCount} protocol={protocol} onProtocol={() => setActiveGame("protocol")}
          onPlacement={() => setActiveGame("placement")} onPlan={() => setActiveGame("plan")} onMission={() => setActiveGame("mission")}
          onTutor={() => setActiveGame("tutor")} onConversa={() => setActiveGame("conversa")} onReview={() => setActiveGame("review")} reviewCount={reviewCount} />
      )}
      {!activeDay && !activeGame && progress.celebrate && <StreakCelebration data={progress.celebrate} name={displayName} onClose={clearCelebrate} />}
    </div>
  );
}
