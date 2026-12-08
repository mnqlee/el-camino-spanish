import React, { useState, useEffect, useRef, useMemo } from "react";

/* ============================================================
   EL CAMINO v14: 5-month course, daily Hoy list, more stories, undo.
   v13: natural voices, pronunciation coach, stories, parents' corner.
   v12: a world per person (piano journals, Estadio Liam),
   player picker, sounds, weekly stamps. v11: AI tutor (personal sessions + Conversa voice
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
function speakDevice(text, rate = 0.88) {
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
  tocar: { pret: ["toqué", "tocaste", "tocó", "tocamos", "tocaron"] },
  practicar: { pret: ["practiqué", "practicaste", "practicó", "practicamos", "practicaron"] },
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
  cantar: { en: ["sing", "sings", "sang"], obj: ["una canción", "a song"] },
  bailar: { en: ["dance", "dances", "danced"], obj: ["ballet", "ballet"] },
  tocar: { en: ["play", "plays", "played"], obj: ["el piano", "the piano"] },
  dibujar: { en: ["draw", "draws", "drew"], obj: ["un perro", "a dog"] },
  nadar: { en: ["swim", "swims", "swam"], obj: ["en el río", "in the river"] },
  practicar: { en: ["practice", "practices", "practiced"], obj: ["todos los días", "every day"] },
  limpiar: { en: ["clean", "cleans", "cleaned"], obj: ["la cocina", "the kitchen"] },
  lavar: { en: ["wash", "washes", "washed"], obj: ["los platos", "the dishes"] },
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
  celebrations: [W("la fiesta", "the party", "🎉", 1), W("el cumpleaños", "the birthday", "🎂", 1), W("el pastel", "the cake", "🍰", 1), W("el regalo", "the gift", "🎁", 1), W("las velas", "the candles", "🕯️", 1), W("los globos", "the balloons", "🎈", 1), W("la piñata", "the piñata", "🪅", 1), W("los dulces", "the candy", "🍬", 1), W("la Navidad", "Christmas", "🎄", 1), W("el Año Nuevo", "New Year", "🎆", 1), W("la sorpresa", "the surprise", "🎉", 1), W("feliz cumpleaños", "happy birthday", "🎂", 1), W("celebrar", "to celebrate"), W("invitar", "to invite"), W("los invitados", "the guests"), W("divertido", "fun", "😄", 1)],
  chores: [W("limpiar", "to clean", "🧽", 1), W("lavar los platos", "to wash the dishes", "🍽️", 1), W("barrer", "to sweep", "🧹", 1), W("hacer la cama", "to make the bed", "🛏️", 1), W("sacar la basura", "to take out the trash", "🗑️", 1), W("poner la mesa", "to set the table", "🍴", 1), W("doblar la ropa", "to fold the clothes", "👕", 1), W("regar las plantas", "to water the plants", "🪴", 1), W("ordenar el cuarto", "to tidy the room", "🧸", 1), W("el jabón", "the soap", "🧼", 1), W("sucio", "dirty", "", 1), W("limpio", "clean", "✨", 1), W("ayudar", "to help", "🤝", 1), W("ahora mismo", "right now"), W("todavía", "still"), W("ya", "already")],
  hobbies: [W("el piano", "the piano", "🎹", 1), W("el ballet", "ballet", "🩰", 1), W("el béisbol", "baseball", "⚾", 1), W("el fútbol", "soccer", "⚽", 1), W("el teatro", "the theater", "🎭", 1), W("la guitarra", "the guitar", "🎸", 1), W("cantar", "to sing", "🎤", 1), W("bailar", "to dance", "💃", 1), W("dibujar", "to draw", "🖍️", 1), W("nadar", "to swim", "🏊", 1), W("la canción", "the song", "🎶", 1), W("el equipo", "the team", "", 1), W("el partido", "the game / match"), W("el concierto", "the concert"), W("practicar", "to practice"), W("me encanta", "I love it", "😍", 1)],
  body: [W("la cabeza", "the head", "🙂", 1), W("el brazo", "the arm", "💪", 1), W("la mano", "the hand", "✋", 1), W("el pie", "the foot", "🦶", 1), W("la pierna", "the leg", "🦵", 1), W("el estómago", "the stomach", "", 1), W("los ojos", "the eyes", "👀", 1), W("la boca", "the mouth", "👄", 1), W("la nariz", "the nose", "👃", 1), W("las orejas", "the ears", "👂", 1), W("el diente", "the tooth", "🦷", 1), W("el dedo", "the finger", "☝️", 1), W("me duele", "it hurts me", "🤕", 1), W("el doctor", "the doctor", "🩺", 1), W("la medicina", "the medicine", "💊"), W("la fiebre", "the fever", "🤒")],
  animals: [W("el caballo", "the horse", "🐴", 1), W("la vaca", "the cow", "🐮", 1), W("el pájaro", "the bird", "🐦", 1), W("el pez", "the fish (alive)", "🐠", 1), W("el león", "the lion", "🦁", 1), W("el elefante", "the elephant", "🐘", 1), W("el mono", "the monkey", "🐒", 1), W("la tortuga", "the turtle", "🐢", 1), W("el conejo", "the rabbit", "🐰", 1), W("el oso", "the bear", "🐻", 1), W("la jirafa", "the giraffe", "🦒", 1), W("el árbol", "the tree", "🌳", 1), W("la flor", "the flower", "🌸", 1), W("el animal", "the animal", "", 1), W("el río", "the river"), W("la montaña", "the mountain", "⛰️")],
  kitchen: [W("la cuchara", "the spoon", "🥄", 1), W("el tenedor", "the fork", "🍴", 1), W("el plato", "the plate", "🍽️", 1), W("el vaso", "the glass (cup)", "🥛", 1), W("la taza", "the mug", "☕", 1), W("la olla", "the pot", "🍲", 1), W("la sal", "the salt", "🧂", 1), W("el azúcar", "the sugar", "", 1), W("la galleta", "the cookie", "🍪", 1), W("mezclar", "to mix", "🥣", 1), W("la receta", "the recipe"), W("el horno", "the oven"), W("la estufa", "the stove"), W("el refrigerador", "the fridge"), W("la servilleta", "the napkin"), W("cortar", "to cut")],
  clothes: [W("la camiseta", "the T-shirt", "👕", 1), W("el vestido", "the dress", "👗", 1), W("la falda", "the skirt", "", 1), W("la chamarra", "the jacket", "🧥", 1), W("el suéter", "the sweater", "", 1), W("el sombrero", "the hat", "👒", 1), W("la gorra", "the cap", "🧢", 1), W("los calcetines", "the socks", "🧦", 1), W("las botas", "the boots", "👢", 1), W("la talla", "the size"), W("el probador", "the fitting room"), W("me queda bien", "it fits me well"), W("me queda grande", "it's too big on me"), W("azul", "blue", "🔵", 1), W("verde", "green", "🟢", 1), W("amarillo", "yellow", "🟡", 1)],
  travel: [W("el viaje", "the trip", "🧳"), W("el dinero", "the money", "💵", 1), W("el precio", "the price", "🏷"), W("barato", "cheap"), W("caro", "expensive"), W("la cuenta", "the bill / check"), W("el menú", "the menu", "📋", 1), W("la mesa para dos", "a table for two"), W("quisiera", "I would like"), W("¿cuánto cuesta?", "how much does it cost?", "", 1)],
};

// ============================================================
// CURRICULUM, 5 months, 25 topics × 5 days = 125 lessons (6 a week, Sundays light)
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
    title: "Preterite vs imperfect: la fiesta",
    theme: "celebrations",
    gram: { tense: "pret", verbs: ["jugar", "comer", "dar", "hacer", "tener", "ver", "cantar", "bailar"] },
    rule: { title: "The scene and the action", points: [
      "Imperfect paints the scene: Era sábado. Hacía sol. Había muchos niños.",
      "Preterite tells what happened: Llegaron los invitados. Rompimos la piñata. Comimos pastel.",
      "Inside one sentence: Estábamos en la fiesta cuando llegó la abuela. (scene + action)",
      "Ask yourself: is it the background (imperfect) or one thing that happened (preterite)?" ] },
    kid: "Party time 🎉: AYER FUE MI CUMPLEAÑOS. Comimos pastel y rompimos la piñata.",
    dialogue: { title: "El cumpleaños (The birthday)", ctx: "The day after a birthday party.",
      roles: ["Amiga", "Tú"],
      lines: [
        D(0, "¿Qué tal la fiesta de ayer?", "How was the party yesterday?"),
        D(1, "¡Muy divertida! Había muchos niños.", "Really fun! There were lots of kids."),
        D(0, "¿Qué hicieron?", "What did you do?"),
        D(1, "Jugamos, cantamos y rompimos la piñata.", "We played, we sang and we broke the piñata."),
        D(0, "¿Y el pastel?", "And the cake?"),
        D(1, "Era de chocolate. ¡Comí dos pedazos!", "It was chocolate. I ate two pieces!"),
      ],
      qs: [
        MC("How was the party?", ["Boring", "Really fun", "Too long"], 1),
        MC("What kind of cake was it?", ["Vanilla", "Strawberry", "Chocolate"], 2),
      ] },
    ladders: [
      [ L("It was Saturday", "Era sábado"), L("It was Saturday and it was sunny", "Era sábado y hacía sol"), L("It was Saturday, it was sunny and the guests arrived", "Era sábado, hacía sol y llegaron los invitados") ],
      [ L("We broke the piñata", "Rompimos la piñata"), L("We were singing when we broke the piñata", "Estábamos cantando cuando rompimos la piñata"), L("We were singing when we broke the piñata, and everyone laughed", "Estábamos cantando cuando rompimos la piñata, y todos se rieron") ],
    ],
    builds: [ B("Ayer fue mi cumpleaños", "Yesterday was my birthday"), B("Había muchos niños en la fiesta", "There were many kids at the party"), B("Comimos pastel de chocolate", "We ate chocolate cake") ],
    items: [
      MC("'It was sunny' (the scene) →", ["Hacía sol", "Hizo sol"], 0, "Background = imperfect."),
      MC("'The guests arrived at 4' (one event) →", ["Los invitados llegaban a las cuatro", "Los invitados llegaron a las cuatro"], 1),
      FILL("Ayer ___ mi cumpleaños. (ser, one day)", ["fue"], "Ayer fue mi cumpleaños", ["fue", "era", "es"]),
      FILL("En la fiesta ___ muchos niños. (there were, the scene)", ["había"], "En la fiesta había muchos niños", ["había", "hubo", "hay"]),
      MC("We were playing WHEN grandma arrived →", ["Jugábamos cuando llegó la abuela", "Jugamos cuando llegaba la abuela"], 0),
      MC("'¡Feliz cumpleaños!' means:", ["Merry Christmas!", "Happy birthday!", "Happy New Year!"], 1),
    ],
    phr: [ PHR("Rompimos la piñata y comimos dulces", "We broke the piñata and ate candy", "piñata"), PHR("Había globos de muchos colores", "There were balloons of many colors", "globos"), PHR("Mi abuela me dio un regalo", "My grandma gave me a gift", "regalo") ],
    speaks: [ SPK("Yesterday there was a party. There were many kids.", "Ayer hubo una fiesta. Había muchos niños."), SPK("We sang, we ate cake and we broke the piñata.", "Cantamos, comimos pastel y rompimos la piñata.", "Tell Mamá about the last party you went to.") ],
  },
  {
    title: "Right now: ESTOY + -ANDO",
    theme: "chores",
    rule: { title: "What is happening right now", points: [
      "estar + -ando / -iendo = happening right now: Estoy limpiando. ¿Qué estás haciendo?",
      "-AR → -ando (lavar → lavando). -ER/-IR → -iendo (barrer → barriendo, escribir → escribiendo).",
      "A few change: leer → leyendo, dormir → durmiendo, decir → diciendo.",
      "Use it only for right now. For habits use the simple present: Los sábados limpio mi cuarto." ] },
    kid: "Helper mode 🧹: ¡ESTOY AYUDANDO! Estoy haciendo la cama. Estoy barriendo.",
    dialogue: { title: "¿Qué estás haciendo? (What are you doing?)", ctx: "Saturday morning chores.",
      roles: ["Mamá", "Hija"],
      lines: [
        D(0, "¿Qué estás haciendo, mi amor?", "What are you doing, sweetheart?"),
        D(1, "Estoy haciendo mi cama.", "I'm making my bed."),
        D(0, "¡Muy bien! ¿Y tu hermano?", "Very good! And your brother?"),
        D(1, "Está jugando con el perro.", "He's playing with the dog."),
        D(0, "¿Puedes ayudarme a poner la mesa?", "Can you help me set the table?"),
        D(1, "¡Sí, ya voy!", "Yes, coming!"),
      ],
      qs: [
        MC("What is the daughter doing?", ["Making her bed", "Washing the dishes", "Sleeping"], 0),
        MC("What is her brother doing?", ["Sweeping", "Playing with the dog", "Reading"], 1),
      ] },
    ladders: [
      [ L("I'm cleaning", "Estoy limpiando"), L("I'm cleaning the kitchen", "Estoy limpiando la cocina"), L("I'm cleaning the kitchen and Papá is washing the dishes", "Estoy limpiando la cocina y Papá está lavando los platos") ],
      [ L("What are you doing?", "¿Qué estás haciendo?", ["qué estás haciendo"]), L("What are you doing right now?", "¿Qué estás haciendo ahora?", ["qué estás haciendo ahora", "qué estás haciendo ahora mismo"]), L("What are you doing right now? I'm reading a book.", "¿Qué estás haciendo ahora? Estoy leyendo un libro.", ["qué estás haciendo ahora estoy leyendo un libro"]) ],
    ],
    builds: [ B("Estoy haciendo mi cama", "I'm making my bed"), B("Mi hermano está barriendo la cocina", "My brother is sweeping the kitchen"), B("¿Qué estás haciendo ahora?", "What are you doing now?") ],
    items: [
      FILL("Yo estoy ___ los platos. (lavar)", ["lavando"], "Yo estoy lavando los platos", ["lavando", "lavo", "lavé"]),
      FILL("Ella está ___ un libro. (leer)", ["leyendo"], "Ella está leyendo un libro", ["leyendo", "leiendo", "lee"]),
      MC("'The baby is sleeping' →", ["El bebé está durmiendo", "El bebé está dormiendo", "El bebé es durmiendo"], 0, "dormir → durmiendo."),
      MC("'Every Saturday I clean my room' (habit) →", ["Los sábados estoy limpiando mi cuarto", "Los sábados limpio mi cuarto"], 1, "Habits use the simple present."),
      MC("¿Qué estás haciendo? means:", ["What did you do?", "What are you doing?", "What will you do?"], 1),
    ],
    phr: [ PHR("Estoy sacando la basura", "I'm taking out the trash", "basura"), PHR("Papá está poniendo la mesa", "Dad is setting the table", "mesa"), PHR("Mi cuarto ya está limpio", "My room is already clean", "limpio") ],
    speaks: [ SPK("I'm making my bed.", "Estoy haciendo mi cama."), SPK("What are you doing? I'm helping Mamá.", "¿Qué estás haciendo? Estoy ayudando a Mamá.", "Say it while you actually do a chore today.") ],
  },
  {
    title: "Hobbies: JUGAR, TOCAR & ME ENCANTA",
    theme: "hobbies",
    gram: { tense: "pres", verbs: ["jugar", "tocar", "bailar", "cantar", "dibujar", "nadar", "practicar"] },
    rule: { title: "Play a game vs play an instrument", points: [
      "JUGAR = play a sport or game: Juego béisbol. Jugamos fútbol. (jugar changes: juego, juegas, juega)",
      "TOCAR = play an instrument: Toco el piano. Ella toca la guitarra.",
      "ME ENCANTA = I love it (stronger than me gusta): Me encanta bailar. Me encantan los conciertos.",
      "How often: siempre (always), a veces (sometimes), nunca (never), dos veces por semana (twice a week)." ] },
    kid: "Fun time ⚾🎹: JUEGO béisbol. TOCO el piano. ¡ME ENCANTA bailar!",
    dialogue: { title: "Después de la escuela (After school)", ctx: "Two friends talk about their hobbies.",
      roles: ["Amigo", "Tú"],
      lines: [
        D(0, "¿Qué haces después de la escuela?", "What do you do after school?"),
        D(1, "Toco el piano y practico ballet.", "I play the piano and I practice ballet."),
        D(0, "¡Qué padre! ¿Practicas todos los días?", "How cool! Do you practice every day?"),
        D(1, "El piano, sí. El ballet, dos veces por semana.", "Piano, yes. Ballet, twice a week."),
        D(0, "Yo juego béisbol con mi equipo.", "I play baseball with my team."),
        D(1, "¡Me encanta el béisbol! ¿Cuándo es tu partido?", "I love baseball! When is your game?"),
      ],
      qs: [
        MC("How often is ballet practice?", ["Every day", "Twice a week", "Never"], 1),
        MC("What does the friend play?", ["Soccer", "Piano", "Baseball"], 2),
      ] },
    ladders: [
      [ L("I play the piano", "Toco el piano"), L("I play the piano every day", "Toco el piano todos los días"), L("I play the piano every day and my sister sings", "Toco el piano todos los días y mi hermana canta") ],
      [ L("I love dancing", "Me encanta bailar"), L("I love dancing and singing", "Me encanta bailar y cantar"), L("I love dancing and singing, but I don't like swimming", "Me encanta bailar y cantar, pero no me gusta nadar") ],
    ],
    builds: [ B("Juego béisbol con mi equipo", "I play baseball with my team"), B("Mi hermana toca el piano", "My sister plays the piano"), B("Me encanta bailar ballet", "I love dancing ballet") ],
    items: [
      MC("'I play baseball' →", ["Toco béisbol", "Juego béisbol", "Juego el béisbol piano"], 1, "Sports and games use jugar."),
      MC("'She plays the guitar' →", ["Ella juega la guitarra", "Ella toca la guitarra"], 1, "Instruments use tocar."),
      FILL("Nosotros ___ fútbol los sábados. (jugar)", ["jugamos"], "Nosotros jugamos fútbol los sábados", ["jugamos", "juegamos", "tocamos"]),
      MC("'I love it!' (strong) →", ["¡Me encanta!", "¡Me duele!", "¡Me llamo!"], 0),
      MC("'sometimes' →", ["siempre", "nunca", "a veces"], 2),
    ],
    phr: [ PHR("Practico el piano todos los días", "I practice the piano every day", "piano"), PHR("Mi equipo juega el sábado", "My team plays on Saturday", "equipo"), PHR("Me encantan las canciones en español", "I love songs in Spanish", "canciones") ],
    speaks: [ SPK("I play the piano. I love it!", "Toco el piano. ¡Me encanta!"), SPK("After school I play baseball with my team.", "Después de la escuela juego béisbol con mi equipo.", "Tell Mamá your favorite hobby and how often you do it.") ],
  },
  ],
},
{
  name: "Month 4 · La vida diaria",
  color: "#7A4E9E",
  topics: [
  {
    title: "The body & ME DUELE",
    theme: "body",
    rule: { title: "Saying what hurts", points: [
      "ME DUELE works like me gusta: Me duele la cabeza. (My head hurts.) Me duelen los pies. (My feet hurt.)",
      "Use el / la with body parts, not my: Me lavo LAS manos. Me duele EL estómago.",
      "Tengo fiebre = I have a fever. Estoy enfermo / enferma = I'm sick. Me siento mejor = I feel better.",
      "Ask with care: ¿Qué te duele? ¿Estás bien? ¿Necesitas algo?" ] },
    kid: "Doctor game 🩺: ¿QUÉ TE DUELE? Me duele la cabeza. ¡Ay, me duele el pie!",
    dialogue: { title: "Con la doctora (At the doctor)", ctx: "A visit to the doctor's office.",
      roles: ["Doctora", "Tú"],
      lines: [
        D(0, "Hola, ¿qué te pasa?", "Hi, what's wrong?"),
        D(1, "Me duele la garganta.", "My throat hurts."),
        D(0, "¿Tienes fiebre?", "Do you have a fever?"),
        D(1, "Sí, un poco. Y estoy cansado.", "Yes, a little. And I'm tired."),
        D(0, "Toma esta medicina y descansa dos días.", "Take this medicine and rest for two days."),
        D(1, "Muchas gracias, doctora.", "Thank you very much, doctor."),
      ],
      qs: [
        MC("What hurts?", ["The throat", "The foot", "The arm"], 0),
        MC("How many days should the patient rest?", ["One", "Two", "Five"], 1),
      ] },
    ladders: [
      [ L("My head hurts", "Me duele la cabeza"), L("My head hurts a lot", "Me duele mucho la cabeza", ["me duele la cabeza mucho"]), L("My head hurts a lot and I'm tired", "Me duele mucho la cabeza y estoy cansado", ["me duele mucho la cabeza y estoy cansada"]) ],
      [ L("I'm sick", "Estoy enfermo", ["estoy enferma"]), L("I'm sick, I have a fever", "Estoy enfermo, tengo fiebre", ["estoy enferma tengo fiebre"]), L("I'm sick, I have a fever and I need medicine", "Estoy enfermo, tengo fiebre y necesito medicina", ["estoy enferma tengo fiebre y necesito medicina"]) ],
    ],
    builds: [ B("Me duele la cabeza", "My head hurts"), B("Me lavo las manos antes de comer", "I wash my hands before eating"), B("Hoy me siento mucho mejor", "Today I feel much better") ],
    items: [
      MC("'My feet hurt' →", ["Me duele los pies", "Me duelen los pies"], 1, "Plural body part → duelen."),
      MC("'I wash my hands' →", ["Me lavo mis manos", "Me lavo las manos"], 1),
      FILL("Me ___ el estómago. (hurts)", ["duele"], "Me duele el estómago", ["duele", "duelen", "gusta"]),
      MC("'I have a fever' →", ["Soy fiebre", "Tengo fiebre", "Estoy fiebre"], 1),
      MC("¿Qué te duele? means:", ["What do you like?", "What hurts?", "What's your name?"], 1),
    ],
    phr: [ PHR("Me duele mucho el brazo", "My arm hurts a lot", "brazo"), PHR("Me cepillo los dientes dos veces al día", "I brush my teeth twice a day", "dientes"), PHR("Ya me siento mejor, gracias", "I feel better now, thanks", "mejor") ],
    speaks: [ SPK("My head hurts.", "Me duele la cabeza."), SPK("What hurts? My foot hurts a little.", "¿Qué te duele? Me duele un poco el pie.", "Play doctor with Liam: point and ask ¿Qué te duele?") ],
  },
  {
    title: "Animals: comparing with MÁS… QUE",
    theme: "animals",
    rule: { title: "Bigger, faster, the best", points: [
      "más + adjective + que = more … than: El elefante es más grande que el caballo.",
      "menos + adjective + que = less … than: La tortuga es menos rápida que el conejo.",
      "tan + adjective + como = as … as: El oso es tan fuerte como el león.",
      "Special ones: mejor (better), peor (worse), mayor (older), menor (younger). Mi hermana es mayor que yo." ] },
    kid: "Zoo race 🦁🐢: El león es MÁS RÁPIDO que la tortuga. El elefante es MÁS GRANDE.",
    dialogue: { title: "En el zoológico (At the zoo)", ctx: "Brother and sister at the zoo.",
      roles: ["Hermano", "Hermana"],
      lines: [
        D(0, "¡Mira la jirafa! Es muy alta.", "Look at the giraffe! It's very tall."),
        D(1, "Sí, es más alta que el elefante.", "Yes, it's taller than the elephant."),
        D(0, "Pero el elefante es más grande.", "But the elephant is bigger."),
        D(1, "¿Cuál es tu animal favorito?", "What's your favorite animal?"),
        D(0, "El león. Es el más fuerte.", "The lion. It's the strongest."),
        D(1, "A mí me gustan los monos. ¡Son más divertidos!", "I like the monkeys. They're more fun!"),
      ],
      qs: [
        MC("Which animal is taller than the elephant?", ["The lion", "The giraffe", "The monkey"], 1),
        MC("Why does the sister like the monkeys?", ["They are stronger", "They are more fun", "They are bigger"], 1),
      ] },
    ladders: [
      [ L("The lion is fast", "El león es rápido"), L("The lion is faster than the bear", "El león es más rápido que el oso"), L("The lion is faster than the bear, but the bear is bigger", "El león es más rápido que el oso, pero el oso es más grande") ],
      [ L("My sister is older", "Mi hermana es mayor"), L("My sister is older than me", "Mi hermana es mayor que yo"), L("My sister is older than me and my brother is younger", "Mi hermana es mayor que yo y mi hermano es menor") ],
    ],
    builds: [ B("El elefante es más grande que el caballo", "The elephant is bigger than the horse"), B("La tortuga es muy lenta", "The turtle is very slow"), B("Mi animal favorito es el oso", "My favorite animal is the bear") ],
    items: [
      MC("'The horse is faster than the turtle' →", ["El caballo es más rápido que la tortuga", "El caballo es rápido más la tortuga"], 0),
      MC("'better' →", ["más bueno", "mejor", "mayor"], 1),
      FILL("El oso es tan fuerte ___ el león. (as … as)", ["como"], "El oso es tan fuerte como el león", ["como", "que", "más"]),
      MC("'My brother is younger than me' →", ["Mi hermano es menor que yo", "Mi hermano es mayor que yo"], 0),
      MC("'el pájaro' is:", ["the bird", "the fish", "the horse"], 0),
    ],
    phr: [ PHR("La jirafa es más alta que el árbol", "The giraffe is taller than the tree", "alta"), PHR("Los monos son muy divertidos", "The monkeys are very fun", "monos"), PHR("Mi hermana es mayor que yo", "My sister is older than me", "mayor") ],
    speaks: [ SPK("The elephant is bigger than the horse.", "El elefante es más grande que el caballo."), SPK("My favorite animal is the lion. It's the strongest.", "Mi animal favorito es el león. Es el más fuerte.", "Compare two people at the table: ¿Quién es más alto?") ],
  },
  {
    title: "Commands: ¡VEN! ¡AYÚDAME!",
    theme: "kitchen",
    rule: { title: "Telling someone what to do", points: [
      "Friendly (tú) command = the él/ella form: habla, come, escribe, mezcla, corta.",
      "Common irregulars: ven (come), pon (put), haz (do/make), di (say), sal (go out), ten (have), ve (go).",
      "Pronouns stick on the end: ¡Ayúdame! (Help me!) ¡Dámelo! (Give it to me!) Add an accent to keep the stress.",
      "Don't: no + the ending swapped: -ar verbs take -es (no toques), -er/-ir verbs take -as (no corras, no comas). Add por favor to be kind." ] },
    kid: "Chef boss 👩‍🍳: ¡MEZCLA! ¡VEN! ¡AYÚDAME, por favor! Lávate las manos.",
    dialogue: { title: "Hacemos galletas (Baking cookies)", ctx: "Mamá and a kid bake cookies.",
      roles: ["Mamá", "Hijo"],
      lines: [
        D(0, "Ven, vamos a hacer galletas. Lávate las manos.", "Come, let's make cookies. Wash your hands."),
        D(1, "¡Listo! ¿Qué hago?", "Done! What do I do?"),
        D(0, "Pon el azúcar en el tazón y mezcla.", "Put the sugar in the bowl and mix."),
        D(1, "¿Así?", "Like this?"),
        D(0, "Sí, perfecto. ¡No toques el horno! Está caliente.", "Yes, perfect. Don't touch the oven! It's hot."),
        D(1, "Está bien. ¡Mmm, huele delicioso!", "Okay. Mmm, it smells delicious!"),
      ],
      qs: [
        MC("What are they making?", ["Soup", "Cookies", "Tacos"], 1),
        MC("Why shouldn't he touch the oven?", ["It's dirty", "It's hot", "It's broken"], 1),
      ] },
    ladders: [
      [ L("Come here", "Ven aquí"), L("Come here, please", "Ven aquí, por favor"), L("Come here, please, and help me", "Ven aquí, por favor, y ayúdame") ],
      [ L("Put the plates", "Pon los platos"), L("Put the plates on the table", "Pon los platos en la mesa"), L("Put the plates on the table and don't run", "Pon los platos en la mesa y no corras") ],
    ],
    builds: [ B("Ven aquí por favor", "Come here please"), B("Pon la sal en la mesa", "Put the salt on the table"), B("No toques el horno", "Don't touch the oven") ],
    items: [
      MC("'Come!' (to a friend) →", ["¡Viene!", "¡Ven!", "¡Venir!"], 1),
      MC("'Help me!' (to a friend) →", ["¡Ayúdame!", "¡Me ayuda!", "¡Ayudar me!"], 0),
      FILL("___ la mesa, por favor. (poner, command)", ["pon"], "Pon la mesa, por favor", ["pon", "pone", "pongo"]),
      MC("'Don't run!' (to a friend) →", ["¡No corre!", "¡No corras!", "¡No correr!"], 1),
      MC("'la cuchara' is:", ["the spoon", "the fork", "the plate"], 0),
    ],
    phr: [ PHR("Mezcla el azúcar con la leche", "Mix the sugar with the milk", "azúcar"), PHR("Lávate las manos antes de cocinar", "Wash your hands before cooking", "manos"), PHR("Dame una cuchara, por favor", "Give me a spoon, please", "cuchara") ],
    speaks: [ SPK("Come here, please.", "Ven aquí, por favor."), SPK("Put the plates on the table, please.", "Pon los platos en la mesa, por favor.", "Give one real command in Spanish while setting the table.") ],
  },
  {
    title: "Clothes & shopping: LO, LA, LOS, LAS",
    theme: "clothes",
    rule: { title: "It and them, without repeating", points: [
      "lo (him/it, masculine), la (her/it, feminine), los / las (them): ¿El suéter? Lo compro.",
      "They go before the verb: La quiero. Los necesito. With an infinitive they can go on the end: Voy a comprarla.",
      "Shopping lines: ¿Me lo puedo probar? (Can I try it on?) ¿Tiene otra talla? Me queda grande.",
      "Colors agree too: la chamarra roja, los calcetines rojos, las botas negras." ] },
    kid: "Dress up 👗🧢: ¿La gorra? ¡LA quiero! La camiseta es AZUL.",
    dialogue: { title: "En la tienda de ropa (At the clothing store)", ctx: "Shopping for a winter jacket.",
      roles: ["Vendedora", "Tú"],
      lines: [
        D(0, "Buenas tardes, ¿qué busca?", "Good afternoon, what are you looking for?"),
        D(1, "Busco una chamarra para el invierno.", "I'm looking for a jacket for winter."),
        D(0, "Esta chamarra azul es muy bonita.", "This blue jacket is very pretty."),
        D(1, "Sí, me gusta. ¿Me la puedo probar?", "Yes, I like it. Can I try it on?"),
        D(0, "Claro. El probador está allí.", "Of course. The fitting room is over there."),
        D(1, "Me queda bien. ¡La compro!", "It fits me well. I'll buy it!"),
      ],
      qs: [
        MC("What is the customer looking for?", ["Boots", "A jacket", "A hat"], 1),
        MC("What color is the jacket?", ["Red", "Blue", "Green"], 1),
      ] },
    ladders: [
      [ L("I want it", "La quiero", ["lo quiero"]), L("The blue jacket? I want it", "¿La chamarra azul? La quiero", ["la chamarra azul la quiero"]), L("The blue jacket? I want it, but it's too big on me", "¿La chamarra azul? La quiero, pero me queda grande", ["la chamarra azul la quiero pero me queda grande"]) ],
      [ L("Can I try it on?", "¿Me lo puedo probar?", ["me lo puedo probar", "me la puedo probar", "puedo probármelo"]), L("Do you have another size?", "¿Tiene otra talla?", ["tiene otra talla"]), L("It fits me well, I'll buy it", "Me queda bien, lo compro", ["me queda bien la compro"]) ],
    ],
    builds: [ B("Busco una chamarra azul", "I'm looking for a blue jacket"), B("¿Me la puedo probar?", "Can I try it on?"), B("Me queda bien, la compro", "It fits me well, I'll buy it") ],
    items: [
      MC("¿El sombrero? Sí, ___ quiero.", ["lo", "la", "los"], 0, "el sombrero → lo."),
      MC("¿Las botas? Sí, ___ necesito.", ["los", "las", "la"], 1),
      FILL("Los calcetines ___ (rojo). (red, plural)", ["rojos"], "Los calcetines rojos", ["rojos", "roja", "rojas"]),
      MC("'It's too big on me' →", ["Me queda grande", "Es muy pequeño", "Me queda bien"], 0),
      MC("'la camiseta' is:", ["the T-shirt", "the skirt", "the sock"], 0),
    ],
    phr: [ PHR("¿Tiene esta falda en otra talla?", "Do you have this skirt in another size?", "talla"), PHR("Necesito calcetines nuevos", "I need new socks", "calcetines"), PHR("Me encanta tu vestido verde", "I love your green dress", "vestido") ],
    speaks: [ SPK("The blue cap? I want it!", "¿La gorra azul? ¡La quiero!"), SPK("Can I try it on? It fits me well.", "¿Me lo puedo probar? Me queda bien.", "Describe what you're wearing today, colors included.") ],
  },
  ],
},
{
  name: "Month 5 · ¡A hablar!",
  color: "#B5523B",
  topics: [
  {
    title: "Future & ME GUSTARÍA",
    theme: "travel",
    gram: { tense: "fut", verbs: ["hablar", "comer", "vivir", "estudiar", "visitar", "tener", "hacer", "poder", "venir", "salir"] },
    rule: { title: "Two futures + the dream mood", points: [
      "Near future: IR A + verb → Voy a estudiar. Vamos a cocinar. (covers 80% of daily future talk)",
      "Will-future: infinitive + -é, -ás, -á, -emos, -án → hablaré, comerás. Irregular stems: tendr-, har-, podr-, saldr-, vendr-, dir-.",
      "Conditional = would: infinitive + -ía… Me gustaría = I would like (politest ask). ¿Podría…? = Could you…?",
      "Un día hablaré español con fluidez., say it like a promise." ] },
    kid: "Crystal ball 🔮: VOY A JUGAR = I'm going to play! Un día HABLARÉ español perfecto.",
    dialogue: { title: "La visita de los abuelos (Grandparents' visit)", ctx: "Grandma and Grandpa are coming to visit.",
      roles: ["Mamá", "Papá"],
      lines: [
        D(0, "El próximo mes, los abuelos van a venir a visitarnos.", "Next month, Grandma and Grandpa are going to come visit us."),
        D(1, "¡Por fin! Los niños verán a sus abuelos.", "Finally! The kids will see their grandparents."),
        D(0, "Sí. Y hablarán español todo el día.", "Yes. And they'll speak Spanish all day."),
        D(1, "¿Dónde van a dormir?", "Where are they going to sleep?"),
        D(0, "En el cuarto de Liam. Él dormirá con sus hermanas.", "In Liam's room. He'll sleep with his sisters."),
        D(1, "Me gustaría cocinar algo especial. ¡Será una gran visita!", "I'd like to cook something special. It will be a great visit!"),
      ],
      qs: [
        MC("Who is coming to visit?", ["The neighbors", "The grandparents", "The teacher"], 1),
        MC("'Me gustaría cocinar algo especial' means:", ["I cooked something special", "I would like to cook something special", "I will never cook"], 1),
      ] },
    ladders: [
      [ L("I am going to study", "Voy a estudiar"), L("Tomorrow I am going to study Spanish", "Mañana voy a estudiar español"), L("Tomorrow I am going to study Spanish with my kids", "Mañana voy a estudiar español con mis hijos") ],
      [ L("I will speak", "Hablaré", ["yo hablaré"]), L("One day I will speak Spanish very well", "Un día hablaré español muy bien"), L("One day I will speak Spanish very well and my kids will speak two languages", "Un día hablaré español muy bien y mis hijos hablarán dos idiomas") ],
    ],
    builds: [ B("Vamos a visitar a los abuelos", "We are going to visit the grandparents"), B("Un día hablaré español muy bien", "One day I will speak Spanish very well"), B("Me gustaría visitar la playa", "I would like to visit the beach") ],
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
    builds: [ B("Una mesa para cinco por favor", "A table for five, please"), B("¿Cuánto cuesta el helado?", "How much does the ice cream cost?"), B("La cuenta por favor, gracias", "The check please, thank you") ],
    items: [
      MC("How much does it cost? →", ["¿Cuánto cuesta?", "¿Cómo cuesta?", "¿Qué cuesta?"], 0),
      MC("The check, please →", ["El precio, por favor", "La cuenta, por favor", "El dinero, por favor"], 1),
      MC("Go straight, then left →", ["Siga derecho, luego a la izquierda", "Siga izquierda, luego derecho", "Vaya recto a la derecha"], 0),
      MC("¿Tiene algo más ___? (cheaper)", ["barato", "caro", "grande"], 0),
      MC("¿El menú?, Sí, ___ tengo.", ["lo", "la", "le"], 0, "el menú → lo."),
      MC("'I'll take it' (buying) →", ["Lo llevo", "Lo quiero ir", "Me llevo yo"], 0),
    ],
    phr: [ PHR("Quisiera pollo con arroz, por favor", "I would like chicken with rice, please", "quisiera"), PHR("¿Cuánto cuesta la camisa?", "How much does the shirt cost?", "cuesta"), PHR("El mercado está cerca del parque", "The market is near the park", "cerca") ],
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
      SPK("Tomorrow I'm going to work, and one day I will speak Spanish with all my family.", "Mañana voy a trabajar, y un día hablaré español con toda mi familia.", "Both futures."),
      SPK("I am very grateful for my family. Good night!", "Estoy muy agradecido por mi familia. ¡Buenas noches!", "🎓 GRADUADO. Now schedule the all-Spanish dinner."),
    ],
  },
  ],
},
];

// Flatten
const TOPICS = MONTHS.flatMap((m, mi) => m.topics.map((t) => ({ ...t, month: mi, color: m.color }))).map((t, i) => ({ ...t, index: i }));
const TOTAL_DAYS = TOPICS.length * 5; // 125
// First lesson number of each month, and how many lessons it has.
const MONTH_START = MONTHS.reduce((acc, m, i) => { acc.push(i === 0 ? 0 : acc[i - 1] + MONTHS[i - 1].topics.length * 5); return acc; }, []);
const monthLen = (mi) => MONTHS[mi].topics.length * 5;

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

  // Speaking stays short at the start: long lines wait until later units.
  const maxWords = level === "k5" ? 5 : level === "k9" ? (topicIdx < 12 ? 8 : 99) : topicIdx < 6 ? 10 : 99;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (e.t === "speak" && e.es && e.es.replace(/…/g, " ").split(/\s+/).filter(Boolean).length > maxWords) list.splice(i, 1);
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
    { id: "b2", skill: "reading", type: "mc", q: "“El hospital está cerca.” What is close by?", opts: ["the hospital", "the park", "the house"] },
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
      { id: "p4e", skill: "speaking", type: "speak", es: "Ayer comimos tacos con la familia.", en: "Yesterday we ate tacos with the family." },
    ],
    [
      { id: "p5a", skill: "grammar", type: "mc", q: "El verano que viene, nosotros ___ a la playa. (ir)", opts: ["iremos", "íbamos", "fui"] },
      { id: "p5b", skill: "grammar", type: "mc", q: "Me ___ un café, por favor.", opts: ["gustaría", "gustó", "gustan"] },
      { id: "p5c", skill: "reading", type: "mc", q: "“Si tuviera más tiempo, leería todos los libros.”", opts: ["If I had more time, I would read all the books.", "I had time, so I read all the books.", "When I have time, I read all the books."] },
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
    { day: 10, can: "Greet people, introduce yourself and say who's who" },
    { day: 30, can: "Describe your home, say how you feel and where things are, and talk about daily activities" },
    { day: 60, can: "Ask questions, describe your family, say what food you like, tell time and describe your routine" },
    { day: 90, can: "Tell what happened yesterday, describe the past, say what you're doing right now and talk about hobbies" },
    { day: 110, can: "Say what hurts, compare things, give simple instructions and shop for clothes" },
    { day: 125, can: "Order a meal, ask for help, make plans and tell your story with no English" },
  ],
  k5: [
    { day: 10, can: "hola, adiós, gracias, por favor, sí, no" },
    { day: 30, can: "Names things in the house and says how he feels" },
    { day: 60, can: "Names his family and foods, counts to 10 and says the time of day" },
    { day: 90, can: "Says what he's doing and what he loves to play" },
    { day: 110, can: "Says what hurts and names 10 animals" },
    { day: 125, can: "Orders his own helado 🍦 and talks with Mamá in Spanish" },
  ],
};
const ROUTINES = {
  adult: ["🎙 Misión del día, 2 minutes", "One lesson, 12 to 15 minutes", "🎯 Práctica whenever weak words show up", "Spanish podcast or music on the drive"],
  k11: ["🎙 Misión del día", "One lesson", "One Vuelta al Mundo city on Saturdays", "One show a day with Spanish audio"],
  k9: ["🎙 Misión del día", "One lesson", "One Vuelta al Mundo city on Saturdays", "One show a day with Spanish audio"],
  k5: ["🎙 Misión with Mamá or Papá, 1 minute", "Robo-Amigos, 5 minutes", "A short lesson every other day", "Mamá speaks only Spanish at bedtime"],
};
function computePlan(profile, progress) {
  const target = TOTAL_DAYS;
  const done = doneDaySet(progress).size;
  const remaining = Math.max(0, target - done);
  const daysLeft = Math.max(0, daysBetween(todayStr(), GOAL_DATE) || 0);
  const weeksLeft = Math.max(1, daysLeft / 7);
  const perWeek = remaining ? Math.ceil(remaining / weeksLeft) : 0;
  const list = profile.level === "k5" ? CHECKPOINTS.k5 : CHECKPOINTS.std;
  const t = todayStr();
  const checkpoints = list.map((c) => { const by = c.day >= TOTAL_DAYS ? GOAL_DATE : lessonTargetDate(c.day); return { ...c, by, status: done >= c.day ? "done" : t > by ? "behind" : "upcoming" }; });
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
  const done = doneDaySet(progress).size;
  const maxTier = Math.min(MISSION_MAX_TIER[profile.level], done < 10 ? 0 : done < 30 ? 1 : 2);
  const pool = MISSION_BANK.filter((m) => m.t <= maxTier && (!m.kid || profile.age) && (!m.g || m.g === gender));
  const counts = progress.mphr || {};
  const rng = mulberry32(hashStr((dateStr || todayStr()) + profile.id));
  const tieBreak = new Map(pool.map((m) => [m.es, rng()]));
  const chosen = [];
  for (let tier of MISSION_SLOTS[profile.level]) {
    tier = Math.min(tier, maxTier);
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
        className={`inline-flex items-center justify-center rounded-full bg-sky-900/50 text-sky-300 hover:bg-sky-800 transition-colors ${big ? "w-12 h-12 text-xl" : "w-9 h-9 text-base"}`}><SpeakerIcon size={big ? 22 : 18} /></button>
      {slow && (
        <button onClick={() => speak(text, 0.55)} title="Slow" aria-label={"Slow: " + text}
          className={`inline-flex items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors ${big ? "w-12 h-12 text-xl" : "w-9 h-9 text-base"}`}><span style={{ font: "700 9px 'DM Mono', monospace", letterSpacing: ".04em" }}>LENTO</span></button>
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
function MicCheckBasic({ es, onPass, label }) {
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
      {state === "idle" && <ChunkyBtn onClick={start} color="blue" full><span className="inline-flex items-center gap-2 justify-center"><MicIcon /> {label || "Dilo, te escucho"}</span></ChunkyBtn>}
      {state === "listening" && (
        <div className="py-3 text-center">
          <div className="animate-pulse mb-1 flex justify-center" style={{ color: "#E0453A" }}><MicIcon size={34} /></div>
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
              <ChunkyBtn onClick={start} color="blue" full><span className="inline-flex items-center gap-2 justify-center"><MicIcon /> Otra vez · intento {tries + 1}</span></ChunkyBtn>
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

function FamilyProtocol({ protocol, onSign, onUnsign, onExit }) {
  const [justSignedId, setJustSignedId] = useState(null);
  const [askUndo, setAskUndo] = useState(null);
  const total = PROTOCOL_ITEMS.length;
  const done = Object.keys(protocol.signed || {}).length;
  const pct = Math.round((done / total) * 100);
  const complete = done >= total;
  const sign = (id) => { setJustSignedId(id); onSign(id); };
  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-16">
      <button onClick={onExit} className="text-slate-400 font-bold mb-4">✕ Cerrar</button>

      <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "var(--acc)" }}>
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
                      <div className="flex flex-wrap items-center gap-2 text-emerald-400 font-extrabold text-sm">
                        <span className="inline-block" style={{ transform: "rotate(-6deg)" }}>✓ Mamá firmó</span>
                        <span className="text-[10px] text-slate-500 font-bold">{stamp}</span>
                        {askUndo === item.id ? (
                          <span className="flex items-center gap-2 ml-auto">
                            <span className="text-xs text-slate-300 font-bold">¿Deshacer?</span>
                            <button onClick={() => { setAskUndo(null); onUnsign(item.id); }} data-testid="unsign-yes" className="px-2 py-1 rounded-lg bg-rose-600 text-white font-extrabold text-xs">Sí</button>
                            <button onClick={() => setAskUndo(null)} className="px-2 py-1 rounded-lg border-2 border-slate-600 text-slate-300 font-extrabold text-xs">No</button>
                          </span>
                        ) : (
                          <button onClick={() => setAskUndo(item.id)} data-testid="unsign" className="ml-auto text-xs text-slate-400 font-bold underline">Deshacer</button>
                        )}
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
    <div className="rounded-3xl p-2.5 shadow-lg" style={{ background: "#EAD9B0" }}>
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
      <div className="relative rounded-xl grid grid-cols-2" style={{ background: "#FBF7EB", boxShadow: "inset 0 0 18px rgba(120,80,20,.15)" }}>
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
      <div className="rounded-3xl p-5 text-white mb-4" style={{ background: "var(--acc)" }}>
        <h2 className="text-2xl font-extrabold mb-1">🌍 Vuelta al Mundo</h2>
        <p className="text-sm font-semibold opacity-90">Gana 7/10 para cada sello. Cada vuelta al mundo trae palabras, frases y retos nuevos de tus lecciones.</p>
        {boost >= 2 ? <p className="text-xs font-extrabold mt-2 text-amber-300">⚡ {boost >= 4 ? "¡Lección + Protocolo Familiar completos: puntos x4!" : "Lección de hoy completa: ¡puntos DOBLES!"}</p>
          : <p className="text-xs font-bold mt-2 opacity-80">Completa la lección de hoy y el Protocolo Familiar = puntos dobles ⚡</p>}
      </div>
      <PassportBook arc={arc} name={displayName} nextIdx={nextIdx} animateCityId={null} onCity={(c) => startMission(c)} />
      <p className="text-center text-[11px] text-slate-500 font-bold mt-2 mb-5">Toca el espacio ✈️ para tu próxima misión · toca un sello para mejorar tu puntaje</p>
      {stamped.length === CITIES.length && (
        <div className="rounded-3xl p-5 text-center mb-5 text-white" style={{ background: "var(--acc)" }}>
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
function Lesson({ dayData, profile, isPractice, onExit, onComplete, cardIndex }) {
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
  const th = themeOf(profile.id);
  const [cardAtStart] = useState(cardIndex);
  const hitRunRef = useRef(0);
  const eventsRef = useRef([]);
  const firstRef = useRef(0);
  const [hot, setHot] = useState(0);
  const arng = useRef(mulberry32((Date.now() % 100000) + 7));
  const [bases, setBases] = useState(0);
  const [runs, setRuns] = useState(0);
  const runsRef = useRef(0);
  const [play, setPlay] = useState(null);
  const [noteKey, setNoteKey] = useState(0);
  useEffect(() => { if (!play) return; const t = setTimeout(() => setPlay(null), 1100); return () => clearTimeout(t); }, [play]);
  useEffect(() => { if (phase === "done") { if (kidMode) Sound.cheer(); else Sound.run(); } }, [phase]);

  const goNext = () => {
    setFeedback(null);
    if (idx + 1 >= queue.length) { setPhase("done"); onComplete(xp, Object.values(srRef.current), { runs: runsRef.current, events: eventsRef.current, firstTryPct: gradedTotal ? Math.min(100, Math.round((firstRef.current / gradedTotal) * 100)) : 100 }); }
    else setIdx(idx + 1);
  };
  const handleResult = (ok, correct, note) => {
    if (current.sr && !current._retry && srRef.current[current.sr.k] === undefined) srRef.current[current.sr.k] = { sr: current.sr, ok };
    eventsRef.current.push({ skill: skillOf(current), ok, retry: !!current._retry });
    if (ok && !current._retry) {
      firstRef.current += 1;
      hitRunRef.current += 1;
      if (!kidMode && hitRunRef.current % 5 === 0) {
        setQueue((q) => {
          for (let j = idx + 1; j < q.length; j++) { const h = harderVersion(q[j]); if (h) { const nq = q.slice(); nq[j] = { ...h, _id: q[j]._id, _retry: false }; setHot(Date.now()); return nq; } }
          return q;
        });
      }
    } else if (!ok) hitRunRef.current = 0;
    if (ok) {
      const gained = current._retry ? 5 : current._challenge ? 15 : 10;
      setXp((x) => x + gained);
      if (!current._retry) setFirstTry((c) => c + 1);
      let kind = null;
      if (kidMode) {
        const nb = bases + 1;
        kind = current.t === "speak" ? "strike" : "hit";
        if (nb >= 4) { kind = "hr"; runsRef.current += 1; setRuns(runsRef.current); setBases(0); Sound.crack(); Sound.cheer(); }
        else { setBases(nb); if (kind === "strike") Sound.pop(); else Sound.crack(); }
        setPlay({ kind, k: Date.now() });
      } else { Sound.chime(); if (th.notes) setNoteKey((n) => n + 1); }
      setFeedback({ ok: true, note, gained, play: kind });
    } else {
      if (kidMode) { setPlay({ kind: "foul", k: Date.now() }); Sound.foul(); } else Sound.soft();
      setFeedback({ ok: false, correct, note });
      const easy = current._retry ? easierVersion(current, arng.current) : null;
      if (easy) {
        const reteach = current.sr && current.sr.kind === "word" && current.say ? { t: "card", word: { es: current.say, en: current.sr.en || "", emoji: current.sr.emoji || "" }, _reteach: true } : null;
        setQueue((q) => [...q.slice(0, idx + 1), ...(reteach ? [{ ...reteach, _id: "rt" + idx }] : []), { ...easy, _id: "ez" + idx, _retry: true }, ...q.slice(idx + 1)]);
      } else setQueue((q) => [...q, { ...current, _retry: true }]);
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
          <div className="text-xs font-extrabold tracking-widest uppercase text-amber-400 mb-3">La Regla</div>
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
        <ChunkyBtn onClick={() => setPhase("run")} full>{kidMode ? "¡Vamos! A batear" : "Start the lesson →"}</ChunkyBtn>
      </div>
    );
  }

  if (phase === "done" && kidMode) {
    const newCard = !isPractice && cardAtStart != null && cardAtStart < 30;
    return (
      <div className="max-w-lg mx-auto px-4 py-8 text-center" data-testid="game-over">
        <div className="ec-pop" style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}><BaseballIcon size={72} /></div>
        <div style={{ font: "700 34px 'Outfit', sans-serif", color: "#1D3A6B" }}>¡Juego terminado!</div>
        <p style={{ fontWeight: 700, color: "#E0453A", fontSize: 18, margin: "6px 0 14px" }} data-testid="runs-scored">Anotaste {runs} {runs === 1 ? "carrera" : "carreras"}</p>
        {newCard && (<><div style={{ font: "700 11px 'DM Mono', monospace", letterSpacing: ".16em", color: "#1D3A6B", marginBottom: 4, position: "relative", zIndex: 1 }}>¡NUEVA TARJETA!</div><div className="ec-pop" style={{ display: "flex", justifyContent: "center", marginTop: 10, marginBottom: 18 }}><BaseballCard i={cardAtStart} big /></div></>)}
        <p className="text-slate-400 font-semibold mb-4">+{xp + (isPractice ? 0 : 20)} XP</p>
        <ChunkyBtn onClick={onExit} full>Back to the path</ChunkyBtn>
      </div>
    );
  }

  if (phase === "done") {
    const pct = gradedTotal ? Math.round((firstTry / gradedTotal) * 100) : 100;
    return (
      <div className="max-w-lg mx-auto px-4 py-10 text-center">
        <div className="mb-4 flex justify-center ec-pop"><PianoIcon size={84} color={th.name || "#1F3A5F"} /></div>
        <h2 className="text-3xl font-extrabold text-slate-100 mb-2">{isPractice ? "¡Buen trabajo!" : `¡Bravo! Day ${dayData.day} complete`}</h2>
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
        {kidMode ? <MiniDiamond bases={bases} runs={runs} /> : <div className="text-amber-500 font-extrabold text-sm">{xp} XP</div>}
      </div>
      {dayData.note && idx === 0 && !feedback && <p className="text-sm text-violet-300 font-bold mb-3" data-testid="coach-note">{dayData.note}</p>}
      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-6 mb-4">
        {current.ai && <div className="text-[10px] font-extrabold uppercase tracking-widest text-violet-400 mb-2">Made for you</div>}
        {current._retry && !current._easy && <div className="text-xs font-extrabold uppercase tracking-widest text-orange-500 mb-3">One more time</div>}
        {current._easy && <div className="text-xs font-extrabold uppercase tracking-widest text-sky-600 mb-3" data-testid="easier">A little easier this time</div>}
        {current._reteach && <div className="text-xs font-extrabold uppercase tracking-widest text-sky-600 mb-3" data-testid="reteach">Let's look at it again</div>}
        {current._challenge && <div className="text-xs font-extrabold uppercase tracking-widest text-violet-600 mb-3" data-testid="challenge">Reto · +15 XP</div>}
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
                {feedback.ok ? (kidMode ? `${{ hit: "¡Hit!", strike: "¡Strike! Robo la atrapó.", hr: "¡JONRÓN!" }[feedback.play] || "¡Hit!"} +${feedback.gained} XP` : `¡Correcto! +${feedback.gained} XP`) : (kidMode ? "¡Foul! Otra vez." : "Not quite")}
              </p>
              {!feedback.ok && feedback.correct && <p className="text-rose-200 font-semibold mt-1">Answer: <span className="font-extrabold">{feedback.correct}</span></p>}
              {feedback.note && <p className={`text-sm mt-1 font-medium ${feedback.ok ? "text-emerald-400" : "text-rose-400"}`}>{feedback.note}</p>}
            </div>
            {!feedback.ok && feedback.correct && <AudioBtn text={feedback.correct} />}
          </div>
          <div className="mt-4"><ChunkyBtn onClick={goNext} color={feedback.ok ? "green" : "red"} full>Continue</ChunkyBtn></div>
        </div>
      )}
      {kidMode && play && <PlayBanner key={play.k} kind={play.kind} />}
      {!kidMode && hot > 0 && <HotBanner key={hot} />}
      {!kidMode && th.notes && noteKey > 0 && <FloatNote key={noteKey} color={th.name} />}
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
    skills: progress.mastery ? SKILLS5.map((k) => ({ skill: SKILL_NAMES[k], pct: Math.round(progress.mastery[k] != null ? progress.mastery[k] : 50) })) : sk ? sk.rows.map((r) => ({ skill: r.en, pct: r.pct })) : [],
    focus: sk ? sk.focus.map((f) => f.en) : [],
    mama_corrections: log.filter((e) => e.status === "fix" && e.fix).slice(-10).map((e) => ({ wrong: e.es, right: e.fix })),
    avoid: log.filter((e) => e.status === "fix").slice(-20).map((e) => e.es),
  };
}

// Turn one AI item into an app exercise, or reject it. Nothing the AI writes
// reaches a child without passing these checks.
function tutorItemToExercise(it, level, rng) {
  if (!it || typeof it !== "object") return null;
  if (!aiSafeAll(it)) return null;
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

// ---------- conversation scenes (everyday life only) ----------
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
      let data = await tutorPost("/chat", { learner: learnerRef.current, scene: sc, history: history.map((h) => ({ who: h.who, es: h.es })), said }, 30000);
      if (!aiSafeAll(data.reply_es, data.reply_en, data.suggestions, data.new_words, data.feedback)) data = { reply_es: isK5 ? "¡Qué bien! ¿Qué te gusta?" : "¡Qué interesante! Hablemos de otra cosa. ¿Qué te gusta hacer?", reply_en: isK5 ? "Great! What do you like?" : "How interesting! Let's talk about something else. What do you like to do?", feedback: { status: "good", corrected_es: "", tip_en: "" }, suggestions: isK5 ? ["Me gusta jugar.", "¡Béisbol!", "Robots."] : ["Me gusta bailar.", "Me gusta leer.", "Me gusta la música."], new_words: [], done: false };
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
        <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "var(--acc)" }}>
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
      <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "var(--acc)" }}>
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
        <div className="mb-2 flex justify-center" style={{ animation: "flamePop .7s ease-out" }}><FlameIcon size={78} /></div>
        {data.milestone && <h2 className="text-3xl font-extrabold text-orange-400 mb-1">¡{data.streak} días seguidos!</h2>}
        {!data.milestone && <h2 className="text-2xl font-extrabold text-orange-400 mb-1">Racha: {data.streak} {data.streak === 1 ? "día" : "días"}</h2>}
        <p className="text-slate-300 font-semibold mb-3">{name}, your streak is {data.streak} {data.streak === 1 ? "day" : "days"} strong.</p>
        {data.freezeUsed > 0 && <p className="text-sky-300 font-bold text-sm mb-2">A streak saver covered {data.freezeUsed === 1 ? "the day you missed" : `the ${data.freezeUsed} days you missed`}.</p>}
        {data.freezeEarned && <p className="text-sky-300 font-bold text-sm mb-2">You earned a streak saver. It protects your streak if you miss a day.</p>}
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
          <button onClick={() => speak(item.say)} aria-label="Play again" className="w-20 h-20 rounded-full bg-sky-600 text-white text-4xl shadow-lg active:scale-95 transition-transform inline-flex items-center justify-center"><SpeakerIcon size={38} /></button>
          <div><button onClick={() => speak(item.say, 0.55)} className="mt-2 text-xs font-bold text-slate-400 underline">slower</button></div>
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
        <div className="rounded-3xl p-6 text-white mb-5" style={{ background: "var(--acc)" }}>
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
      <div className="rounded-3xl p-6 text-white mb-4" style={{ background: "var(--acc)" }}>
        <div className="text-xs font-extrabold tracking-widest uppercase opacity-80">Mi plan · {profile.emoji} {name}</div>
        <h2 className="text-2xl font-extrabold">{goalDays > 0 ? `${goalDays} días para la meta 🎯` : "¡Meta cumplida! 🎯"}</h2>
        <p className="text-sm font-semibold opacity-90 mt-1">{plan.done} of {plan.target} lessons done. On pace means 6 lessons a week, Sundays light.</p>
      </div>

      <div className="bg-slate-800 rounded-3xl border-2 border-slate-700 p-5 mb-4">
        <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-2">📅 Pace to reach the goal</div>
        {plan.remaining === 0 ? <p className="text-emerald-300 font-extrabold">Goal reached. Keep the streak and review.</p> : (
          <>
            <p className="text-3xl font-extrabold text-amber-400" data-testid="perweek">{Math.min(plan.perWeek, 7)} lessons a week</p>
            <p className="text-slate-400 font-semibold text-sm mt-1">{plan.remaining} lessons left · {Math.floor(plan.daysLeft / 7)} weeks to the goal.</p>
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
        <div className="text-xs font-extrabold tracking-widest uppercase text-slate-400 mb-3">🗓 Your week{placement ? ", built from your Prueba de nivel" : ""}</div>
        {(() => { const w = weeklySchedule(profile, placement); return (<div data-testid="week-plan">
          <p className="text-slate-400 font-extrabold text-xs uppercase mb-1">Every day</p>
          {w.daily.map((r, i) => <p key={"d" + i} className="text-slate-200 font-semibold mb-1">{r}</p>)}
          {w.other.length > 0 && <><p className="text-slate-400 font-extrabold text-xs uppercase mt-3 mb-1">Every other day</p>{w.other.map((r, i) => <p key={"o" + i} className="text-slate-200 font-semibold mb-1">{r}</p>)}</>}
          <p className="text-slate-400 font-extrabold text-xs uppercase mt-3 mb-1">Sundays (light)</p>
          {w.sunday.map((r, i) => <p key={"s" + i} className="text-slate-200 font-semibold mb-1">{r}</p>)}
          <p className="text-slate-400 font-extrabold text-xs uppercase mt-3 mb-1">When needed</p>
          {w.whenNeeded.map((r, i) => <p key={"n" + i} className="text-slate-200 font-semibold mb-1">{r}</p>)}
          {w.why.length > 0 && <div className="mt-3">{w.why.map((r, i) => <p key={"w" + i} className="text-amber-200 font-semibold text-sm mb-1">★ {r}</p>)}</div>}
          {!placement && <p className="text-amber-200 font-semibold text-sm mt-2">Take the Prueba de nivel and this plan adapts to you.</p>}
        </div>); })()}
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
                <div className="text-xs font-extrabold text-slate-400 uppercase" data-testid="cp-label">{c.by === GOAL_DATE ? "Course goal · finish all " + c.day + " lessons" : "By " + shortDate(c.by) + " · finish lesson " + c.day}</div>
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

// ============================================================
// v12 LOOK: each person gets their own world.
// Milani (mint) and Madison (pink): pastel passport journals with
// piano keyboards and music notes. Papá: navy journal.
// Liam: Estadio Liam, a ballpark where every answer is a pitch.
// ============================================================
const PTHEME = {
  papa: { kind: "journal", word: "PAPÁ", cover: "#1F3A5F", ink: "#FFFAF3", soft: "rgba(255,250,243,.78)", panel: "rgba(255,255,255,.12)", btn: "#9DB7E0", btnInk: "#1F3A5F", nx: "#DCE6F5", nxInk: "#1F3A5F", acc: "#1F3A5F", key: "#9DB7E0", name: "#3F5F94", seat: "C", notes: false, keyEdge: "#16294A" },
  k11: { kind: "journal", word: "MILANI", cover: "#BFE8E1", ink: "#1F4F4A", soft: "rgba(31,79,74,.78)", panel: "rgba(255,255,255,.45)", btn: "#8FD3C7", btnInk: "#1F4F4A", nx: "#FBE3B8", nxInk: "#3E3557", acc: "#2C7A6E", key: "#86CFC3", name: "#2C7A6E", seat: "A", notes: true, keyEdge: "#6A5560" },
  k9: { kind: "journal", word: "MADISON", cover: "#F8C8D3", ink: "#5A2A3A", soft: "rgba(90,42,58,.78)", panel: "rgba(255,255,255,.45)", btn: "#F2A3B6", btnInk: "#5A2A3A", nx: "#DCD4F5", nxInk: "#3E3557", acc: "#A8435C", key: "#EE9AAE", name: "#A8435C", seat: "B", notes: true, keyEdge: "#6A5560" },
  k5: { kind: "stadium", word: "LIAM", acc: "#1D3A6B", key: "#F9C97A", name: "#A86A12" },
};
const themeOf = (id) => PTHEME[id] || PTHEME.papa;
const NAVY = "#1D3A6B", YEL = "#FFC531", RED = "#E0453A", PAGE = "#FFFAF3", INK = "#2A2A33", MUTED = "#6B6455";
const F_SERIF = "'Young Serif', Georgia, serif", F_MONO = "'DM Mono', ui-monospace, monospace", F_NUM = "'Outfit', 'Work Sans', system-ui, sans-serif";
const DAILY_KEYS = 14;
const BOARD_KEYS = 10;

// ---------- sounds: small synthesized piano, bat, crowd ----------
const Sound = (() => {
  let ctx = null, on = true;
  const ac = () => {
    if (!on) return null;
    try {
      if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    } catch (e) { return null; }
  };
  const piano = (c, f, t, vol = 0.16, len = 1.1) => {
    [[1, "triangle", vol], [2, "sine", vol * 0.35], [3, "sine", vol * 0.12]].forEach(([m, type, v]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + len + 0.05);
    });
  };
  const noise = (c, t, len, f, q, vol, rise = 0.004) => {
    const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * len)), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(t); s.stop(t + len + 0.02);
  };
  const sweep = (c, t, f1, f2, len, vol, type = "sine") => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + len + 0.02);
  };
  const play = (fn) => { const c = ac(); if (!c) return; try { fn(c, c.currentTime + 0.01); } catch (e) {} };
  return {
    setOn(v) { on = !!v; },
    isOn() { return on; },
    chime() { play((c, t) => { piano(c, 659.25, t); piano(c, 987.77, t + 0.09); }); },
    run() { play((c, t) => { [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => piano(c, f, t + i * 0.075, 0.14)); }); },
    soft() { play((c, t) => { piano(c, 392, t, 0.09, 0.5); piano(c, 349.23, t + 0.12, 0.09, 0.6); }); },
    crack() { play((c, t) => { noise(c, t, 0.08, 2600, 0.8, 0.5, 0.002); sweep(c, t, 1400, 500, 0.05, 0.25, "square"); }); },
    pop() { play((c, t) => { sweep(c, t, 170, 60, 0.14, 0.5); noise(c, t, 0.05, 900, 1, 0.25, 0.002); }); },
    cheer() { play((c, t) => { noise(c, t, 1.5, 900, 0.6, 0.22, 0.25); noise(c, t + 0.05, 1.3, 1900, 0.9, 0.12, 0.3); }); },
    foul() { play((c, t) => { sweep(c, t, 260, 150, 0.28, 0.18, "triangle"); }); },
  };
})();

// ---------- drawn icons (no emoji in the main screens) ----------
function MicIcon({ size = 16 }) {
  return (<svg width={size} height={size * 1.12} viewBox="0 0 16 18" style={{ verticalAlign: "-3px", flexShrink: 0 }} aria-hidden="true"><rect x="5" y="1" width="6" height="10" rx="3" fill="currentColor" /><path d="M2 8a6 6 0 0 0 12 0M8 14v3" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>);
}
function SpeakerIcon({ size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor" /><path d="M13 7a4 4 0 0 1 0 6M15.5 4.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>);
}
function MuteIcon({ size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor" /><path d="M13.5 7.5l5 5M18.5 7.5l-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>);
}
function NoteGlyph({ x, y, s = 1, color, double, rot = 0, opacity = 0.55 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} fill={color} opacity={opacity}>
      {double ? (
        <><ellipse cx="5" cy="20" rx="5" ry="3.8" transform="rotate(-20 5 20)" /><ellipse cx="19" cy="17" rx="5" ry="3.8" transform="rotate(-20 19 17)" /><rect x="8.6" y="2" width="1.8" height="18" /><rect x="22.6" y="-1" width="1.8" height="18" /><path d="M8.6 2 L24.4 -1 L24.4 3.5 L8.6 6.5Z" /></>
      ) : (
        <><ellipse cx="5" cy="20" rx="5" ry="3.8" transform="rotate(-20 5 20)" /><rect x="8.6" y="1" width="1.8" height="19" /><path d="M10.4 1 C15 5 17 7 15 13 C14.6 9 12.8 7.5 10.4 7Z" /></>
      )}
    </g>
  );
}
function CoverNotes({ color }) {
  return (
    <svg className="ec-notes" width="170" height="64" viewBox="210 50 170 64" style={{ position: "absolute", right: 10, top: 50, pointerEvents: "none" }} aria-hidden="true" data-testid="notes">
      <NoteGlyph x={226} y={58} s={0.95} color={color} rot={-12} />
      <NoteGlyph x={286} y={66} s={0.8} color={color} double rot={10} />
      <NoteGlyph x={346} y={56} s={0.62} color={color} rot={8} />
    </svg>
  );
}
function BaseballIcon({ size = 30 }) {
  return (<svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#fff" stroke={NAVY} strokeWidth="3.5" /><path d="M9 9 C15 15 15 25 9 31 M31 9 C25 15 25 25 31 31" fill="none" stroke={RED} strokeWidth="2.5" strokeDasharray="3 2.2" /></svg>);
}
function BatIcon({ size = 50 }) {
  return (<svg width={size} height={size} viewBox="0 0 52 52" aria-hidden="true"><path d="M10 44 L36 12 C40 7 46 8 47 12 C48 16 45 19 40 22 L14 47 Z" fill="#E7B57A" stroke={NAVY} strokeWidth="4" strokeLinejoin="round" /><path d="M8 40 L14 47" stroke={NAVY} strokeWidth="6" strokeLinecap="round" /><g transform="translate(30 26) scale(.55)"><circle cx="20" cy="20" r="17" fill="#fff" stroke={NAVY} strokeWidth="3.5" /><path d="M9 9 C15 15 15 25 9 31 M31 9 C25 15 25 25 31 31" fill="none" stroke={RED} strokeWidth="2.5" strokeDasharray="3 2.2" /></g></svg>);
}
function GloveIcon({ size = 50 }) {
  return (<svg width={size} height={size * 0.96} viewBox="0 0 56 54" aria-hidden="true"><path d="M12 30 C8 18 10 8 16 8 C19 8 20 12 20 16 L20 6 C20 1 27 1 27 6 L27 14 L28 4 C28 -1 35 -1 35 4 L34 15 L37 8 C39 3 45 5 43 11 L38 30 C44 26 50 28 49 33 C48 37 40 42 34 48 C28 53 16 52 13 44 Z" fill="#C9763A" stroke={NAVY} strokeWidth="4" strokeLinejoin="round" /><path d="M20 18 L21 34 M27 15 L27 33 M34 16 L32 33" stroke="#8E4E22" strokeWidth="2.5" strokeLinecap="round" /></svg>);
}
function RoboIcon({ size = 50 }) {
  return (<svg width={size} height={size} viewBox="0 0 54 56" aria-hidden="true"><path d="M8 18 C8 6 46 6 46 18 L52 19 L51 23 L8 22 Z" fill={RED} stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" /><rect x="7" y="20" width="40" height="30" rx="10" fill="#C7D3E3" stroke={NAVY} strokeWidth="4" /><rect x="13" y="26" width="28" height="12" rx="6" fill={NAVY} /><circle cx="21" cy="32" r="3.4" fill="#7FF0C8" /><circle cx="33" cy="32" r="3.4" fill="#7FF0C8" /><path d="M19 43 C23 46 31 46 35 43" stroke={NAVY} strokeWidth="3" fill="none" strokeLinecap="round" /></svg>);
}
function PianoIcon({ size = 30, color = INK }) {
  return (<svg width={size} height={size * 0.7} viewBox="0 0 40 28" aria-hidden="true"><rect x="1.5" y="1.5" width="37" height="25" rx="3" fill="#fff" stroke={color} strokeWidth="2.5" />{[8.5, 15.5, 24.5, 31.5].map((x) => <rect key={x} x={x - 2} y="2" width="4" height="14" fill={color} />)}{[10, 20, 30].map((x) => <line key={x} x1={x + 0.5} x2={x + 0.5} y1="16" y2="26" stroke={color} strokeWidth="1.5" />)}</svg>);
}
function CompassIcon({ size = 30, color = "#FFFAF3" }) {
  return (<svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke={color} strokeWidth="2.5" /><path d="M16 6 L19.5 16 L16 26 L12.5 16 Z" fill={color} /><circle cx="16" cy="16" r="2.2" fill="#1F3A5F" /></svg>);
}
function FlameIcon({ size = 72 }) {
  return (<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 C36 18 50 22 50 40 C50 52 42 60 32 60 C22 60 14 52 14 40 C14 30 20 24 24 18 C25 26 28 29 31 30 C30 20 30 12 32 4 Z" fill="#F2A21B" stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" /><path d="M32 34 C35 40 41 42 41 48 C41 54 37 57 32 57 C27 57 23 54 23 48 C23 43 27 40 29 37 C30 40 31 41 32 41 Z" fill={YEL} /></svg>);
}

// ---------- piano keyboards ----------
function PianoKeys({ n, lit, color, height = 52, edge = "#6A5560", blackColor = "#5B4752", testid }) {
  const blacks = [];
  for (let k = 1; k < n; k++) if ([1, 2, 4, 5, 6].includes(k % 7)) blacks.push(k);
  return (
    <div data-testid={testid} data-lit={lit} style={{ position: "relative", display: "flex", height, flex: 1 }}>
      {Array.from({ length: n }, (_, k) => (
        <div key={k} data-key={k < lit ? "on" : "off"} style={{ flex: 1, height, background: k < lit ? color : "#FFFDF6", border: `1.5px solid ${edge}`, borderRadius: "0 0 4px 4px", marginRight: k < n - 1 ? -1.5 : 0, transition: "background .35s" }} />
      ))}
      {blacks.map((k) => (
        <div key={"b" + k} style={{ position: "absolute", top: 0, left: `calc(${(k / n) * 100}% - ${(0.56 / n) * 50}%)`, width: `${(0.56 / n) * 100}%`, height: height * 0.6, background: blackColor, borderRadius: "0 0 3px 3px" }} />
      ))}
    </div>
  );
}
function BallRow({ n, lit, color }) {
  return (
    <div style={{ display: "flex", gap: 3, flex: 1 }}>
      {Array.from({ length: n }, (_, k) => (
        <svg key={k} viewBox="0 0 40 40" style={{ flex: 1, maxWidth: 24 }} data-key={k < lit ? "on" : "off"}>
          <circle cx="20" cy="20" r="16" fill={k < lit ? color : "#FFFDF6"} stroke={NAVY} strokeWidth="3" />
          <path d="M10 10 C15 15 15 25 10 30 M30 10 C25 15 25 25 30 30" fill="none" stroke={k < lit ? "#fff" : "#E8C9C4"} strokeWidth="2.4" strokeDasharray="3 2.2" />
        </svg>
      ))}
    </div>
  );
}
const dailyLit = (xp, goal) => Math.min(DAILY_KEYS, Math.floor((DAILY_KEYS * xp) / Math.max(1, goal)));
const basesFor = (xp, goal) => Math.min(4, Math.floor((4 * xp) / Math.max(1, goal)));

// ---------- family board: everyone against their own weekly goal ----------
function boardRows(progressMap, names) {
  return PROFILES.map((p) => {
    const pr = progressMap[p.id] || defaultProgress;
    const xp = weekXP(pr);
    const target = (pr.dailyGoal || p.goal) * 7;
    const frac = xp / Math.max(1, target);
    return { p, xp, frac, lit: Math.min(BOARD_KEYS, Math.floor(frac * BOARD_KEYS)), name: names[p.id] || p.label };
  }).sort((a, b) => b.frac - a.frac || b.xp - a.xp);
}
function FamilyBoard({ progressMap, names, currentId, balls }) {
  const rows = boardRows(progressMap, names);
  const th = themeOf(currentId);
  return (
    <div data-testid="league" style={{ marginTop: 16, background: "#FFFDF6", borderRadius: 16, padding: "12px 12px 10px", boxShadow: "0 2px 0 #EFE3D3, 0 8px 20px rgba(120,80,60,.07)" }}>
      <div style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".12em", color: th.kind === "stadium" ? NAVY : th.name, marginBottom: 6 }}>
        {balls ? "TABLA FAMILIAR · ESTA SEMANA" : "TECLADO FAMILIAR · ESTA SEMANA"}
      </div>
      {rows.map((r) => {
        const t = themeOf(r.p.id);
        return (
          <div key={r.p.id} data-league={r.p.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
            <div style={{ width: 84, fontWeight: 700, fontSize: 14, color: t.name, lineHeight: 1.15 }}>
              {r.name}
              <span style={{ display: "block", font: `400 10px ${F_MONO}`, color: MUTED }}>{r.xp} XP</span>
            </div>
            {balls ? <BallRow n={BOARD_KEYS} lit={r.lit} color={t.key} /> : <PianoKeys n={BOARD_KEYS} lit={r.lit} color={t.key} height={34} edge="#8A7A80" />}
          </div>
        );
      })}
      <div style={{ fontSize: 11, color: MUTED, marginTop: 4 }}>Se reinicia el lunes. Cada {balls ? "pelota" : "tecla"} es un 10% de tu meta de la semana.</div>
    </div>
  );
}

// ---------- weekly stamps: one per finished week of lessons ----------
const WEEK_CITIES = ["Lima", "Bogotá", "Sucre", "México", "Quito", "Cusco", "Oaxaca", "Santiago", "Montevideo", "Cartagena", "San Juan", "La Habana", "Panamá", "La Paz", "Guadalajara", "Asunción", "Caracas", "Buenos Aires", "Medellín", "San José", "Managua", "Santo Domingo", "Valparaíso", "Arequipa", "Tegucigalpa"];
const STAMP_COLORS = ["#D9708A", "#4FA89B", "#D9A441", "#7C95C9"];
function stampsFor(p) {
  const done = new Set(p.completed || []);
  const out = [];
  for (let w = 0; w < TOPICS.length; w++) {
    let all = true;
    for (let d = w * 5 + 1; d <= w * 5 + 5; d++) if (!done.has(d)) { all = false; break; }
    if (all) out.push({ w, city: WEEK_CITIES[w % WEEK_CITIES.length], date: (p.stampDates || {})[w] || null });
  }
  return out;
}
function stampLabel(date) {
  if (!date) return "SELLADO";
  const d = parseLocal(date);
  return `${String(d.getDate()).padStart(2, "0")} ${MESES[d.getMonth()]}`;
}
function WeekStamp({ s, i }) {
  const color = STAMP_COLORS[s.w % 4];
  const rot = [-8, 6, -3, 9][i % 4];
  const city = s.city.toUpperCase();
  const fs = city.length > 9 ? 8.5 : city.length > 7 ? 10 : 11;
  return (
    <svg width="74" height="74" viewBox="0 0 78 78" style={{ transform: `rotate(${rot}deg)` }} data-stamp={s.w}>
      <circle cx="39" cy="39" r="35" fill="none" stroke={color} strokeWidth="3" />
      <circle cx="39" cy="39" r="29" fill="none" stroke={color} strokeWidth="1.2" strokeDasharray="3 3" />
      <text x="39" y="37" textAnchor="middle" fontFamily="'Work Sans', sans-serif" fontWeight="700" fontSize={fs} fill={color}>{city}</text>
      <text x="39" y="51" textAnchor="middle" fontFamily={F_MONO} fontSize="8" fill={color}>{stampLabel(s.date)}</text>
    </svg>
  );
}
function StampRow({ progress, color, notes }) {
  const st = stampsFor(progress);
  const shown = st.slice(-4);
  const empties = Math.max(0, 4 - shown.length);
  const nextWeek = st.length ? Math.min(TOPICS.length, Math.max(...st.map((s) => s.w)) + 2) : 1;
  return (
    <div style={{ marginTop: 16 }} data-testid="stamps" data-count={st.length}>
      <div style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".12em", color, marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
        MIS SELLOS · {st.length} DE {TOPICS.length}
        {notes && <svg width="26" height="14" viewBox="0 0 30 26" aria-hidden="true"><NoteGlyph x={0} y={0} s={0.9} color={color} double opacity={0.6} /></svg>}
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        {shown.map((s, i) => <WeekStamp key={s.w} s={s} i={i} />)}
        {Array.from({ length: empties }, (_, i) => (
          <div key={"e" + i} style={{ width: 70, height: 70, borderRadius: "50%", border: "2px dashed #E3D7C2", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", font: `700 8.5px ${F_MONO}`, color: "#B5A890", letterSpacing: ".06em" }}>
            {i === 0 ? <span>SEMANA<br />{nextWeek}</span> : null}
          </div>
        ))}
      </div>
      {st.length === 0 && <div style={{ fontSize: 12, color: MUTED, marginTop: 4 }}>Termina los 5 días de una semana para ganar un sello.</div>}
    </div>
  );
}

// ---------- "¿Quién va a practicar?" ----------
const PICK_STYLE = {
  papa: { bg: "#1F3A5F", ink: "#FFFAF3", top: "PASAPORTE", icon: () => <CompassIcon size={34} /> },
  k11: { bg: "#BFE8E1", ink: "#1F4F4A", top: "PASAPORTE", icon: () => <PianoIcon size={40} color="#1F4F4A" /> },
  k9: { bg: "#F8C8D3", ink: "#5A2A3A", top: "PASAPORTE", icon: () => <PianoIcon size={40} color="#5A2A3A" /> },
  k5: { bg: YEL, ink: NAVY, top: "ESTADIO", icon: () => <BaseballIcon size={38} /> },
};
function Picker({ names, lastId, solo, onPick, onBack }) {
  const [only, setOnly] = useState(!!solo);
  return (
    <div data-testid="picker" style={{ minHeight: "100vh", background: PAGE, padding: "34px 22px 40px", maxWidth: 520, margin: "0 auto" }}>
      {onBack && <button onClick={onBack} data-testid="picker-back" style={{ border: 0, background: "transparent", color: MUTED, font: `700 12px ${F_MONO}`, letterSpacing: ".08em", padding: 0, marginBottom: 14, cursor: "pointer" }}>← VOLVER</button>}
      <h1 style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 38, lineHeight: 1.08, color: "#1F3A5F", margin: 0 }}>¿Quién va a<br />practicar?</h1>
      <p style={{ color: MUTED, marginTop: 8 }}>Toca tu pasaporte.</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 26 }}>
        {PROFILES.map((p) => {
          const s = PICK_STYLE[p.id];
          return (
            <button key={p.id} data-profile={p.id} data-last={p.id === lastId ? "1" : "0"} onClick={() => onPick(p.id, only)}
              style={{ position: "relative", border: 0, borderRadius: "14px 22px 22px 14px", height: 180, background: s.bg, color: s.ink, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: "inset 8px 0 0 rgba(0,0,0,.12), 0 8px 18px rgba(0,0,0,.12)", cursor: "pointer" }}>
              <span style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".16em", opacity: 0.85 }}>{s.top}</span>
              <span style={{ fontFamily: F_SERIF, fontSize: 26 }}>{names[p.id] || p.label}</span>
              {s.icon()}
              {p.id === lastId && <span style={{ position: "absolute", top: 10, right: 12, font: `700 9px ${F_MONO}`, letterSpacing: ".1em", background: "rgba(255,255,255,.7)", color: INK, borderRadius: 8, padding: "2px 6px" }}>ÚLTIMO</span>}
            </button>
          );
        })}
      </div>
      <label data-testid="solo" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "center", marginTop: 28, color: MUTED, cursor: "pointer" }}>
        <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} style={{ width: 20, height: 20, accentColor: "#1F3A5F" }} />
        Solo yo uso este dispositivo
      </label>
      <p style={{ textAlign: "center", fontSize: 12, color: "#A39B8B", marginTop: 8 }}>{only ? "This device will open straight to that person. Change it any time with Cambiar." : "Shared phone or iPad? Leave this off and the app asks every time."}</p>
    </div>
  );
}

// ---------- shared home pieces ----------
function TopButtons({ ink, onSwitch, soundOn, onSound }) {
  const b = { border: `1.5px solid ${ink}`, color: ink, background: "transparent", borderRadius: 10, height: 30, display: "inline-flex", alignItems: "center", gap: 6, padding: "0 10px", font: `700 11px ${F_MONO}`, letterSpacing: ".08em", cursor: "pointer" };
  return (
    <div style={{ position: "absolute", top: 18, right: 16, display: "flex", gap: 8, zIndex: 2 }}>
      <button onClick={onSound} aria-label={soundOn ? "Sound off" : "Sound on"} data-testid="sound" style={{ ...b, width: 34, justifyContent: "center", padding: 0 }}>{soundOn ? <SpeakerIcon size={16} /> : <MuteIcon size={16} />}</button>
      <button onClick={onSwitch} data-testid="switch" style={b}>CAMBIAR</button>
    </div>
  );
}
function StatBox({ value, sub, label, testid, extra }) {
  return (
    <div data-testid={testid} style={{ textAlign: "center" }} {...extra}>
      <b style={{ fontFamily: F_NUM, fontWeight: 700, fontSize: 28, lineHeight: 1, fontVariantNumeric: "lining-nums tabular-nums", display: "flex", alignItems: "baseline", justifyContent: "center", gap: 1, marginBottom: 6 }}>
        {value}{sub != null && <i style={{ fontStyle: "normal", fontWeight: 400, fontSize: 17, opacity: 0.6 }}>/{sub}</i>}
      </b>
      <span style={{ fontSize: 12, opacity: 0.85 }}>{label}</span>
    </div>
  );
}
function Barcode({ color }) {
  return <div style={{ height: 66, marginTop: 10, background: `repeating-linear-gradient(90deg,${color} 0 2px,transparent 2px 4px,${color} 4px 5px,transparent 5px 8px)` }} />;
}
const cardShadow = "0 2px 0 #EFE3D3, 0 8px 20px rgba(120,80,60,.07)";
const lbl = (color) => ({ font: `700 10px ${F_MONO}`, letterSpacing: ".12em", color, marginBottom: 6 });

function OutlineRow({ onClick, children, color, testid, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} data-testid={testid}
      style={{ width: "100%", marginTop: 10, border: `2px solid ${color}`, background: "#fff", color: INK, borderRadius: 12, padding: "11px 12px", font: "700 15px 'Work Sans', sans-serif", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1 }}>
      {children}
    </button>
  );
}

function MonthPathReal({ progress, nextDayNum, onStartDay, accent }) {
  const doneSet = doneDaySet(progress);
  const completedSet = new Set(progress.completed);
  const skippedSet = new Set(progress.skipped || []);
  const nextMonth = TOPICS[Math.floor((Math.min(nextDayNum, TOTAL_DAYS) - 1) / 5)].month;
  const [openMonth, setOpenMonth] = useState(nextMonth);
  useEffect(() => setOpenMonth(nextMonth), [nextMonth]);
  return (
    <div style={{ marginTop: 22 }}>
      <div style={lbl(accent)}>EL CAMINO · {TOTAL_DAYS} LECCIONES</div>
      {MONTHS.map((month, mi) => {
        const monthDays = Array.from({ length: monthLen(mi) }, (_, i) => MONTH_START[mi] + i + 1);
        const doneCount = monthDays.filter((d) => doneSet.has(d)).length;
        const open = openMonth === mi;
        return (
          <div key={mi} style={{ marginTop: 10 }}>
            <button onClick={() => setOpenMonth(open ? -1 : mi)} style={{ width: "100%", borderRadius: 16, padding: "12px 16px", textAlign: "left", background: "#FFFDF6", border: 0, boxShadow: cardShadow, color: INK, cursor: "pointer" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{month.name}</div>
                  <div style={{ fontSize: 12, color: MUTED }}>{doneCount}/{monthLen(mi)} lessons</div>
                </div>
                <div style={{ font: `700 14px ${F_MONO}`, color: accent }}>{open ? "−" : "+"}</div>
              </div>
              <div style={{ marginTop: 8, height: 6, background: "#F1E8DB", borderRadius: 6, overflow: "hidden" }}><div style={{ height: "100%", width: `${(doneCount / monthLen(mi)) * 100}%`, background: accent, borderRadius: 6 }} /></div>
            </button>
            {open && (
              <div className="grid gap-3" style={{ marginTop: 10 }}>
                {month.topics.map((topic, ti) => {
                  const base = MONTH_START[mi] + ti * 5;
                  return (
                    <div key={ti} style={{ background: "#fff", borderRadius: 16, padding: 14, boxShadow: cardShadow }}>
                      <div style={{ fontWeight: 700, color: INK, marginBottom: 2 }}>Unit {MONTH_START[mi] / 5 + ti + 1}: {topic.title}</div>
                      <div style={{ fontSize: 12, color: MUTED, marginBottom: 10 }}>Learn · Build · Patterns · Gauntlet · Checkpoint</div>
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
                              {done ? "✓" : skipped ? "⏩" : locked ? "·" : "D" + dnum}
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
    </div>
  );
}

function ExtrasRow({ profile, protocol, onProtocol, onArcade, onReview, reviewCount, color, onParents }) {
  return (
    <div style={{ marginTop: 6 }}>
      <OutlineRow onClick={onParents} color={color} testid="parents-btn">Para papás · weekly report and settings</OutlineRow>
      {(reviewCount > 0 || tutorReady()) && (
        <OutlineRow onClick={onReview} color={color} testid="review-btn">Revisión de Mamá{reviewCount > 0 ? ` · ${reviewCount} ${reviewCount === 1 ? "nueva" : "nuevas"}` : ""}</OutlineRow>
      )}
      <OutlineRow onClick={onProtocol} color={color}>Protocolo Familiar {protocol ? `· ${Object.keys(protocol.signed || {}).length}/6` : ""}</OutlineRow>
      {profile.id === "papa" && <OutlineRow onClick={() => onArcade("robo")} color={color}>Robo-Amigos · Liam's word game</OutlineRow>}
      {profile.level !== "k5" && <OutlineRow onClick={() => onArcade("tour")} color={color}>Vuelta al Mundo · word rush</OutlineRow>}
    </div>
  );
}

// ---------- JOURNAL HOME (Papá, Milani, Madison) ----------
function JournalHome(props) {
  const { profile, names, progress, progressMap, placement, onSwitch, onStartDay, onPractice, srsCount, onPlacement, onPlan, onMission, onTutor, onConversa, soundOn, onSound, onStories, onSounds, dinner, onDinner, hoy, onHoy, onHoyCheck, onHoyUncheck, onUndoMission } = props;
  const th = themeOf(profile.id);
  const displayName = names[profile.id] || profile.label;
  const doneSet = doneDaySet(progress);
  const nextDayNum = nextDayFor(progress);
  const ls = liveStreak(progress);
  const goal = progress.dailyGoal || profile.goal;
  const xpToday = todayXP(progress);
  const lit = dailyLit(xpToday, goal);
  const missionDone = !!(progress.missions || {})[todayStr()];
  const goalDays = daysBetween(todayStr(), GOAL_DATE);
  const nextTopic = TOPICS[Math.floor((Math.min(nextDayNum, TOTAL_DAYS) - 1) / 5)];
  const phrases = missionPhrases(profile, displayName, progress, todayStr());
  const dayShown = Math.min(nextDayNum, TOTAL_DAYS);
  const streakLabel = ls.status === "risk" ? "¡Practica hoy!" : ls.status === "frozen" ? "racha protegida" : "días seguidos";
  return (
    <div data-testid="home" data-theme={profile.id} style={{ maxWidth: 520, margin: "0 auto", background: PAGE, minHeight: "100vh", fontFamily: "'Work Sans', system-ui, sans-serif", color: INK }}>
      <div style={{ background: th.cover, color: th.ink, padding: "24px 20px 20px", position: "relative" }}>
        {th.notes && displayName.length <= 8 && <CoverNotes color={th.ink} />}
        <TopButtons ink={th.ink} onSwitch={onSwitch} soundOn={soundOn} onSound={onSound} />
        <div style={{ font: `700 11px ${F_MONO}`, letterSpacing: ".14em", opacity: 0.75, position: "relative" }}>PASAPORTE · {(displayName || th.word).toUpperCase()}</div>
        <h1 style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 40, lineHeight: 1.05, margin: "6px 0 0", position: "relative", width: "fit-content" }}>{displayName}</h1>
        <div data-testid="countdown" style={{ fontSize: 13, opacity: 0.85, marginTop: 4, position: "relative", width: "fit-content" }}>
          Día {dayShown} de {TOTAL_DAYS}{profile.id === "papa" ? (goalDays > 0 ? ` · Meta: ${goalDays} días` : " · ¡Meta cumplida!") : ""}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginTop: 16, position: "relative" }}>
          <StatBox testid="streak" value={ls.streak} label={streakLabel} extra={{ "data-streak": ls.streak, "data-status": ls.status, "data-freezes": progress.freezes || 0 }} />
          <StatBox value={doneSet.size} sub={TOTAL_DAYS} label="destinos" />
          <StatBox value={lit} sub={DAILY_KEYS} label="teclas hoy" />
        </div>
        <div data-testid="goal" data-xp={xpToday} data-goal={goal} style={{ marginTop: 14, background: th.panel, borderRadius: 14, padding: "10px 12px", position: "relative" }}>
          <div style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".14em", opacity: 0.85, marginBottom: 6 }}>MI TECLADO DE HOY</div>
          <PianoKeys n={DAILY_KEYS} lit={lit} color="#FFE08A" height={54} edge={th.keyEdge} blackColor={profile.id === "papa" ? "#16294A" : "#5B4752"} testid="daily-keys" />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 6, opacity: 0.92, gap: 8 }}>
            <span>{lit >= DAILY_KEYS ? "¡Bravo! Teclado completo." : `Faltan ${DAILY_KEYS - lit} teclas. Cada respuesta suma.`}</span>
            <span style={{ fontFamily: F_MONO, whiteSpace: "nowrap" }}>{xpToday}/{goal} XP</span>
          </div>
        </div>
        {(progress.freezes || 0) > 0 && <div style={{ fontSize: 11, opacity: 0.8, marginTop: 8, position: "relative" }}>Protección de racha: {progress.freezes} guardada{progress.freezes > 1 ? "s" : ""}. Te salva si un día no puedes practicar.</div>}
      </div>
      <svg width="100%" height="12" viewBox="0 0 390 12" preserveAspectRatio="none" style={{ display: "block" }} aria-hidden="true">
        <path d={"M0 0 H390 V2 " + Array.from({ length: 20 }, (_, i) => `A10 10 0 0 1 ${390 - (i + 1) * 19.5} 2`).join(" ") + " Z"} fill={th.cover} />
      </svg>

      <div style={{ padding: "12px 18px 40px" }}>
        {ls.status === "risk" && <p data-testid="risk" style={{ fontSize: 13, fontWeight: 700, color: th.name, textAlign: "center", margin: "0 0 10px" }}>Tu racha de {ls.streak} {ls.streak === 1 ? "día" : "días"} termina esta noche. Una Misión la salva.</p>}

        {!placement && (
          <button onClick={onPlacement} data-testid="placement-cta" style={{ width: "100%", textAlign: "left", border: `2px dashed ${th.name}`, background: "#fff", borderRadius: 16, padding: "14px 16px", marginBottom: 14, cursor: "pointer", color: INK }}>
            <div style={lbl(th.name)}>EMPIEZA AQUÍ · {profile.level === "k5" ? "3 MIN" : "5 MIN"}</div>
            <div style={{ fontFamily: F_SERIF, fontSize: 21 }}>Prueba de nivel</div>
            <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>Find your starting point and get a personal plan.</div>
          </button>
        )}

        {hoy && <HoyList items={hoy} onAction={onHoy} onCheck={onHoyCheck} onUncheck={onHoyUncheck} accent={profile.id === "papa" ? "#1F3A5F" : th.ink} />}

        <button onClick={missionDone ? undefined : onMission} disabled={missionDone} data-testid="mission-card" data-done={missionDone ? "1" : "0"}
          style={{ display: "flex", width: "100%", textAlign: "left", background: "#fff", borderRadius: 16, boxShadow: cardShadow, overflow: "hidden", border: 0, padding: 0, cursor: missionDone ? "default" : "pointer", color: INK }}>
          <div style={{ flex: 1, padding: "14px 14px 14px 16px", borderRight: "2px dashed #E3D7C2" }}>
            <div style={lbl(th.kind === "journal" && profile.id === "papa" ? "#1F3A5F" : th.ink)}>PASE DE ABORDAR · MISIÓN DE HOY</div>
            {phrases.map((ph) => <p key={ph.key} data-phrase="1" style={{ fontWeight: 700, fontSize: 16, padding: "3px 0", margin: 0, color: missionDone ? MUTED : INK }}>{ph.es}</p>)}
            <div style={{ marginTop: 10, width: "100%", borderRadius: 10, padding: 12, background: missionDone ? "#F1E8DB" : th.btn, color: th.btnInk, font: "700 15px 'Work Sans', sans-serif", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              {missionDone ? "✓ Done · misión cumplida" : (<><MicIcon /> Decirlo en voz alta</>)}
            </div>
          </div>
          <div style={{ width: 74, padding: "14px 8px", textAlign: "center", background: "#FFFBF3" }}>
            <div style={lbl(profile.id === "papa" ? "#1F3A5F" : th.ink)}>ASIENTO</div>
            <b style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 26, color: profile.id === "papa" ? "#1F3A5F" : th.ink }}>{dayShown}{th.seat}</b>
            <Barcode color="#6A5560" />
            {!missionDone && <div style={{ font: `700 9px ${F_MONO}`, color: MUTED, marginTop: 6 }}>+{10 * phrases.length + 10} XP</div>}
          </div>
        </button>
        {missionDone && onUndoMission && <MissionUndo onUndo={onUndoMission} />}

        {!placement && <PlacementLock onPlacement={onPlacement} />}
        {placement && nextDayNum <= TOTAL_DAYS && (
          <button onClick={() => onStartDay(nextDayNum)} data-testid="continue"
            style={{ display: "block", width: "100%", textAlign: "left", marginTop: 14, background: th.nx, color: th.nxInk, borderRadius: 16, padding: "14px 16px", border: 0, cursor: "pointer" }}>
            <div style={{ ...lbl(th.nxInk), opacity: 0.85, marginBottom: 4 }}>PRÓXIMO DESTINO · DÍA {nextDayNum}</div>
            <div style={{ fontFamily: F_SERIF, fontSize: 20, lineHeight: 1.2 }}>{nextTopic ? nextTopic.title : ""}</div>
          </button>
        )}

        <div style={{ marginTop: 14 }} data-testid="tutor-card">
          <div style={{ ...lbl(profile.id === "papa" ? "#1F3A5F" : th.ink), display: "flex", justifyContent: "space-between" }}>
            <span>TU GUÍA</span>
            <span style={{ color: MUTED }}>{tutorReady() ? `MADE FOR ${displayName.toUpperCase()}` : "AI NOT CONNECTED"}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <button onClick={onTutor} data-testid="tutor-session" style={{ border: `2px solid ${th.btn}`, background: "#fff", color: profile.id === "papa" ? "#1F3A5F" : th.ink, borderRadius: 12, padding: 12, font: "700 15px 'Work Sans', sans-serif", cursor: "pointer" }}>{tutorReady() ? "Sesión para ti" : "Repaso inteligente"}</button>
            <button onClick={onConversa} data-testid="conversa-btn" style={{ border: `2px solid ${th.btn}`, background: "#fff", color: profile.id === "papa" ? "#1F3A5F" : th.ink, borderRadius: 12, padding: 12, font: "700 15px 'Work Sans', sans-serif", cursor: "pointer" }}>Conversa</button>
            <button onClick={onStories} data-testid="stories-btn" style={{ border: `2px solid ${th.btn}`, background: th.btn, color: th.btnInk, borderRadius: 12, padding: 12, font: "700 15px 'Work Sans', sans-serif", cursor: "pointer" }}>Cuentos</button>
            <button onClick={onSounds} data-testid="sounds-btn" style={{ border: `2px solid ${th.btn}`, background: th.btn, color: th.btnInk, borderRadius: 12, padding: 12, font: "700 15px 'Work Sans', sans-serif", cursor: "pointer" }}>Mis sonidos</button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
          <button onClick={onPlan} data-testid="plan-btn" style={{ border: 0, background: "#F1E8DB", color: INK, borderRadius: 12, padding: 11, font: "700 14px 'Work Sans', sans-serif", cursor: "pointer" }}>Mi plan</button>
          <button onClick={doneSet.size > 0 ? onPractice : undefined} disabled={doneSet.size === 0} style={{ border: 0, background: "#F1E8DB", color: INK, borderRadius: 12, padding: 11, font: "700 14px 'Work Sans', sans-serif", cursor: doneSet.size ? "pointer" : "default", opacity: doneSet.size ? 1 : 0.45 }}>
            {srsCount > 0 ? `Práctica · ${srsCount}` : "Práctica"}
          </button>
        </div>

        <DinnerCard names={names} dinner={dinner} onToggle={onDinner} accent={profile.id === "papa" ? "#1F3A5F" : th.ink} />
        <StampRow progress={progress} color={profile.id === "papa" ? "#1F3A5F" : th.ink} notes={th.notes} />
        <FamilyBoard progressMap={progressMap} names={names} currentId={profile.id} />
        <ExtrasRow {...props} color={th.btn} />
        <MonthPathReal progress={progress} nextDayNum={nextDayNum} onStartDay={onStartDay} accent={th.name} />
        {doneSet.size === TOTAL_DAYS && (
          <div style={{ marginTop: 20, background: th.nx, color: th.nxInk, borderRadius: 16, padding: 20, textAlign: "center" }}>
            <div style={{ fontFamily: F_SERIF, fontSize: 22 }}>¡Felicidades, {displayName}!</div>
            <p style={{ fontSize: 13 }}>90 days done. Final exam: a full family dinner, en español. Mamá is the judge.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- ESTADIO LIAM ----------
const CARD_CHARS = [
  { name: "Robo", pos: "RECEPTOR", color: RED, art: () => <RoboIcon size={52} /> },
  { name: "Rex", pos: "LANZADOR", color: "#2F7FD1", art: () => <DinoArt /> },
  { name: "Pelota", pos: "JONRÓN", color: "#F2A21B", art: () => <BaseballIcon size={46} /> },
  { name: "Bate", pos: "BATEADOR", color: "#7A4FC9", art: () => <BatIcon size={50} /> },
  { name: "Guante", pos: "SHORT", color: "#2E9E5B", art: () => <GloveIcon size={50} /> },
  { name: "Cohete", pos: "CORREDOR", color: "#E06A2B", art: () => <RocketArt /> },
  { name: "Bolt", pos: "1ª BASE", color: "#0E8A9E", art: () => <TruckArt /> },
  { name: "Tito", pos: "JARDINERO", color: "#C2417B", art: () => <TurtleArt /> },
  { name: "Leo", pos: "CAPITÁN", color: "#D9A11A", art: () => <LionArt /> },
  { name: "Estrella", pos: "MVP", color: NAVY, art: () => <StarArt /> },
];
const CARD_TIERS = ["", "PLATA", "ORO"];
const cardFor = (i) => ({ ...CARD_CHARS[i % 10], tier: CARD_TIERS[Math.floor(i / 10) % 3], n: i + 1 });
function DinoArt() { return (<svg width="54" height="44" viewBox="0 0 64 50" aria-hidden="true"><path d="M6 40 C10 30 18 26 26 26 L34 26 C36 14 42 6 52 6 C59 6 62 11 62 16 C62 21 58 23 53 23 L48 23 L48 30 C48 38 42 42 34 42 L32 48 L26 48 L27 42 L18 42 L16 48 L10 48 L12 41 C9 41 7 41 6 40 Z" fill="#4FBF7A" stroke={NAVY} strokeWidth="4" strokeLinejoin="round" /><path d="M44 8 C46 2 58 2 60 8 L63 9 L62 12 L44 11 Z" fill="#2F7FD1" stroke={NAVY} strokeWidth="3" strokeLinejoin="round" /><circle cx="53" cy="14" r="2.6" fill={NAVY} /></svg>); }
function RocketArt() { return (<svg width="44" height="50" viewBox="0 0 44 52" aria-hidden="true"><path d="M22 3 C32 12 34 24 31 36 L13 36 C10 24 12 12 22 3 Z" fill="#fff" stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" /><circle cx="22" cy="20" r="5" fill="#7FC8F0" stroke={NAVY} strokeWidth="3" /><path d="M13 30 L5 40 L13 38 Z M31 30 L39 40 L31 38 Z" fill={RED} stroke={NAVY} strokeWidth="3" strokeLinejoin="round" /><path d="M16 38 C17 45 22 49 22 49 C22 49 27 45 28 38 Z" fill={YEL} stroke={NAVY} strokeWidth="3" strokeLinejoin="round" /></svg>); }
function TruckArt() { return (<svg width="56" height="40" viewBox="0 0 60 42" aria-hidden="true"><rect x="3" y="10" width="32" height="20" rx="3" fill={YEL} stroke={NAVY} strokeWidth="3.5" /><path d="M35 16 H47 L56 24 V30 H35 Z" fill="#2F7FD1" stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" /><rect x="40" y="19" width="7" height="5" fill="#BFE6FF" /><circle cx="14" cy="32" r="6" fill="#fff" stroke={NAVY} strokeWidth="3.5" /><circle cx="46" cy="32" r="6" fill="#fff" stroke={NAVY} strokeWidth="3.5" /></svg>); }
function TurtleArt() { return (<svg width="56" height="40" viewBox="0 0 60 42" aria-hidden="true"><path d="M10 30 C10 14 22 8 30 8 C40 8 50 14 50 30 Z" fill="#4FBF7A" stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" /><path d="M20 14 L30 22 L40 14 M30 22 V30" stroke={NAVY} strokeWidth="2.5" fill="none" /><circle cx="54" cy="26" r="5" fill="#9BE0B4" stroke={NAVY} strokeWidth="3" /><path d="M14 30 V37 M24 30 V37 M36 30 V37 M46 30 V37" stroke={NAVY} strokeWidth="4" strokeLinecap="round" /></svg>); }
function LionArt() { return (<svg width="50" height="50" viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="21" fill="#E39A2E" stroke={NAVY} strokeWidth="3.5" /><circle cx="25" cy="27" r="13" fill={YEL} stroke={NAVY} strokeWidth="3" /><circle cx="20" cy="24" r="2" fill={NAVY} /><circle cx="30" cy="24" r="2" fill={NAVY} /><path d="M22 31 C24 33 26 33 28 31" stroke={NAVY} strokeWidth="2.5" fill="none" strokeLinecap="round" /></svg>); }
function StarArt() { return (<svg width="50" height="50" viewBox="0 0 50 50" aria-hidden="true"><path d="M25 4 L31 18 L46 19 L35 29 L38 45 L25 37 L12 45 L15 29 L4 19 L19 18 Z" fill={YEL} stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" /></svg>); }
function BaseballCard({ i, rot = 0, big }) {
  const c = cardFor(i);
  const w = big ? 150 : 98;
  return (
    <div data-card={i} style={{ width: w, background: "#fff", border: `4px solid ${NAVY}`, borderRadius: 12, overflow: "hidden", boxShadow: `0 4px 0 ${NAVY}`, transform: `rotate(${rot}deg)`, flexShrink: 0 }}>
      <div style={{ background: c.color, color: "#fff", font: `700 9px ${F_MONO}`, letterSpacing: ".1em", padding: "3px 6px", display: "flex", justifyContent: "space-between" }}><span>★ {c.pos}</span>{c.tier && <span>{c.tier}</span>}</div>
      <div style={{ height: big ? 110 : 72, display: "flex", alignItems: "center", justifyContent: "center", background: c.tier === "ORO" ? "#FFF1C2" : c.tier === "PLATA" ? "#EEF1F6" : "#FFF8E7", borderTop: `3px solid ${NAVY}`, borderBottom: `3px solid ${NAVY}` }}><div style={{ transform: big ? "scale(1.45)" : undefined }}>{c.art()}</div></div>
      <div style={{ background: c.color, color: "#fff", fontWeight: 700, fontSize: big ? 18 : 14, textAlign: "center", padding: "3px 0" }}>{c.name} <span style={{ font: `400 10px ${F_MONO}`, opacity: 0.85 }}>#{c.n}</span></div>
    </div>
  );
}

// ballpark drawing: fan-shaped field, crowd, lights, lit bases, runner
const BP = (() => {
  const AX = 175, AY = 252;
  const pt = (r, a) => [AX + r * Math.sin((a * Math.PI) / 180), AY - r * Math.cos((a * Math.PI) / 180)];
  let seed = 6; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const cols = [RED, YEL, "#2F7FD1", "#FFFFFF", "#F7A6C1", "#7ED6A0", "#F2A21B"];
  const crowd = [];
  [241, 251, 261, 271].forEach((r) => { for (let a = -52; a <= 52; a += 4.2 + rnd() * 0.6) { const [x, y] = pt(r, a); crowd.push([x, y, cols[Math.floor(rnd() * cols.length)]]); } });
  return { AX, AY, pt, crowd };
})();
const BASES = [[175, 236], [239, 176], [175, 112], [111, 176]]; // home, 1st, 2nd, 3rd
function Runner({ x, y, home }) {
  return (
    <g transform={`translate(${x - 14} ${y - 46})`} stroke={NAVY} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {!home && <path d="M-14 8 H-30 M-12 18 H-26 M-16 28 H-28" stroke="#FFFFFF" strokeWidth="3.5" />}
      <path d="M10 40 L2 52 L-6 50" fill="none" strokeWidth="5" />
      <path d="M14 40 L26 48 L30 58" fill="none" strokeWidth="5" />
      <path d="M4 22 C2 14 6 10 13 10 C21 10 25 14 23 22 L22 40 L6 40 Z" fill="#FFFFFF" />
      <path d="M7 40 H21 L22 44 H6 Z" fill={RED} />
      <text x="14" y="33" textAnchor="middle" fontFamily={F_NUM} fontWeight="700" fontSize="11" fill={RED} stroke="none">6</text>
      <path d="M5 16 L-6 26 L-2 30" fill="none" strokeWidth="4.5" /><path d="M22 16 L32 10 L36 2" fill="none" strokeWidth="4.5" />
      <circle cx="14" cy="-1" r="10" fill="#F2C9A0" />
      <path d="M4 -3 C4 -14 24 -14 24 -4 Z" fill={RED} /><path d="M22 -5 L32 -3 L31 0 L21 -1 Z" fill={RED} />
      <circle cx="18" cy="0" r="1.6" fill={NAVY} stroke="none" /><path d="M15 5 C17 7 20 7 21 5" fill="none" strokeWidth="2" />
    </g>
  );
}
function Ballpark({ bases }) {
  const { AX, AY, pt, crowd } = BP;
  const c12 = pt(230, -45), c22 = pt(230, 45);
  const f = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const at = bases >= 4 ? BASES[0] : BASES[bases];
  const litBase = (k) => bases >= k;
  return (
    <svg viewBox="0 0 350 262" style={{ width: "100%", maxWidth: 350, display: "block", margin: "0 auto" }} data-testid="ballpark" data-bases={bases}>
      <defs>
        <clipPath id="bpfan"><path d={`M${AX} ${AY} L${f(c12)} A230 230 0 0 1 ${f(c22)} Z`} /></clipPath>
        <clipPath id="bpvb"><rect width="350" height="262" /></clipPath>
      </defs>
      <g clipPath="url(#bpvb)">
        {[24, 326].map((x) => (
          <g key={x} transform={`translate(${x} 18)`}><rect x="-1.5" y="10" width="3" height="40" fill={NAVY} /><rect x="-14" y="0" width="28" height="13" rx="3" fill={NAVY} />{[0, 1, 2, 3].map((i) => <circle key={i} cx={-9 + i * 6} cy="6.5" r="2.2" fill="#FFE27A" />)}</g>
        ))}
        <path d={`M${f(pt(232, -60))} A232 232 0 0 1 ${f(pt(232, 60))} L${f(pt(285, 60))} A285 285 0 0 0 ${f(pt(285, -60))} Z`} fill="#2E5E4A" />
        {crowd.map(([x, y, c], i) => <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r="4.2" fill={c} />)}
      </g>
      <g clipPath="url(#bpfan)">
        <rect width="350" height="262" fill="#52B970" />
        {Array.from({ length: 30 }, (_, i) => <rect key={i} x={-200 + i * 24} y="-50" width="12" height="400" fill="#46A862" transform="rotate(30 175 150)" />)}
        <path d={`M${f(pt(222, -50))} A222 222 0 0 1 ${f(pt(222, 50))}`} fill="none" stroke="#D9A066" strokeWidth="14" />
        <circle cx="175" cy="168" r="94" fill="#D9A066" />
        <path d="M175 126 L225 176 L175 226 L125 176 Z" fill="#5CC27C" />
        <circle cx="175" cy="240" r="20" fill="#D9A066" />
      </g>
      <path d={`M${AX} ${AY} L${f(c12)} A230 230 0 0 1 ${f(c22)} Z`} fill="none" stroke={NAVY} strokeWidth="5" strokeLinejoin="round" />
      <path d={`M${AX} ${AY - 2} L${(c12[0] + 5).toFixed(1)} ${(c12[1] + 5).toFixed(1)} M${AX} ${AY - 2} L${(c22[0] - 5).toFixed(1)} ${(c22[1] + 5).toFixed(1)}`} stroke="#FFFFFF" strokeWidth="3" />
      <circle cx="175" cy="180" r="11" fill="#E0B07A" stroke={NAVY} strokeWidth="3" /><rect x="170" y="178" width="10" height="3.5" rx="1" fill="#fff" />
      <path d="M175 236 L239 176 L175 112 L111 176 L175 236" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeDasharray="1 9" strokeLinecap="round" />
      {[1, 2, 3].map((k) => {
        const [x, y] = BASES[k];
        const on = litBase(k);
        return (
          <g key={k}>
            {on && <circle cx={x} cy={y} r="17" fill="#FFE27A" opacity=".55" />}
            <rect x={x - 10} y={y - 10} width="20" height="20" rx="3" transform={`rotate(45 ${x} ${y})`} fill={on ? YEL : "#FFFFFF"} stroke={NAVY} strokeWidth="3.5" data-base={k} data-lit={on ? "1" : "0"} />
          </g>
        );
      })}
      {bases >= 4 && <circle cx="175" cy="242" r="20" fill="#FFE27A" opacity=".6" />}
      <path d="M164 234 H186 V241 L175 250 L164 241 Z" fill={bases >= 4 ? YEL : "#FFFFFF"} stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" />
      <Runner x={at[0]} y={at[1]} home={bases === 0} />
    </svg>
  );
}
const DOW = ["L", "M", "M", "J", "V", "S", "D"];
function weekRunDays(p) {
  const start = parseLocal(mondayOf(new Date()));
  const today = todayStr();
  return DOW.map((d, i) => { const dt = new Date(start); dt.setDate(start.getDate() + i); const key = localDate(dt); return { d, key, runs: (p.runlog || {})[key], today: key === today, future: key > today }; });
}
function baseMessage(b) {
  if (b >= 4) return <>¡Llegaste a <b style={{ color: RED }}>home</b>! Meta de hoy cumplida.</>;
  if (b === 0) return <>¡Batea! Cada respuesta te lleva a <b style={{ color: RED }}>1ª base</b>.</>;
  return <>¡Llegaste a <b style={{ color: RED }}>{b}ª base</b>! {b === 3 ? "Una más y llegas a " : "Sigue a "}<b style={{ color: RED }}>{b === 3 ? "home" : `${b + 1}ª base`}</b></>;
}
function StadiumHome(props) {
  const { profile, names, progress, progressMap, placement, onSwitch, onStartDay, onPractice, srsCount, onPlacement, onPlan, onMission, onTutor, onConversa, onArcade, soundOn, onSound, onStories, onSounds, dinner, onDinner, hoy, onHoy, onHoyCheck, onHoyUncheck, onUndoMission } = props;
  const displayName = names[profile.id] || profile.label;
  const doneSet = doneDaySet(progress);
  const nextDayNum = nextDayFor(progress);
  const ls = liveStreak(progress);
  const goal = progress.dailyGoal || profile.goal;
  const xpToday = todayXP(progress);
  const bases = basesFor(xpToday, goal);
  const missionDone = !!(progress.missions || {})[todayStr()];
  const phrases = missionPhrases(profile, displayName, progress, todayStr());
  const days = weekRunDays(progress);
  const cards = Math.min(30, (progress.completed || []).length);
  const shown = Array.from({ length: Math.min(3, cards) }, (_, k) => cards - Math.min(3, cards) + k);
  const big = { border: `4px solid ${NAVY}`, borderRadius: 26, color: NAVY, display: "flex", alignItems: "center", justifyContent: "center", gap: 12, boxShadow: `0 6px 0 ${NAVY}`, width: "100%", fontFamily: F_NUM, fontWeight: 700, cursor: "pointer" };
  return (
    <div data-testid="home" data-theme="k5" style={{ maxWidth: 520, margin: "0 auto", background: "#FFF8E7", minHeight: "100vh", fontFamily: F_NUM, color: NAVY }}>
      <div style={{ background: "#9ED3F2", padding: "18px 18px 0", position: "relative" }}>
        <div style={{ background: "#1F4D3A", border: `4px solid ${NAVY}`, borderRadius: 16, color: "#fff", padding: "10px 12px 10px 14px", boxShadow: `0 5px 0 ${NAVY}`, position: "relative" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
            <div>
              <div style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".18em", color: "#BFE8CC" }}>ESTADIO</div>
              <div style={{ fontWeight: 700, fontSize: 30, lineHeight: 1 }}>{displayName}</div>
              <div data-testid="countdown" style={{ font: `700 9px ${F_MONO}`, letterSpacing: ".12em", color: "#BFE8CC", marginTop: 4 }}>DÍA {Math.min(nextDayNum, TOTAL_DAYS)} DE {TOTAL_DAYS}</div>
            </div>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div data-testid="streak" data-streak={ls.streak} data-status={ls.status} data-freezes={progress.freezes || 0} style={{ textAlign: "right" }}>
                <b style={{ font: `700 26px ${F_MONO}`, color: "#fff", lineHeight: 1 }}>{ls.streak}</b>
                <span style={{ display: "block", font: `700 9px ${F_MONO}`, letterSpacing: ".1em", color: ls.status === "risk" ? YEL : "#BFE8CC" }}>{ls.status === "risk" ? "¡JUEGA HOY!" : "DÍAS SEGUIDOS"}</span>
              </div>
              <div style={{ textAlign: "right" }} data-testid="runs" data-runs={progress.runs || 0}>
                <b style={{ font: `700 26px ${F_MONO}`, color: YEL, lineHeight: 1 }}>{progress.runs || 0}</b>
                <span style={{ display: "block", font: `700 9px ${F_MONO}`, letterSpacing: ".1em", color: "#BFE8CC" }}>CARRERAS</span>
              </div>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, marginTop: 8 }}>
            {days.map((d) => (
              <div key={d.key} style={{ background: "#143728", borderRadius: 6, textAlign: "center", padding: "3px 0", outline: d.today ? `2px solid ${YEL}` : "none" }}>
                <span style={{ display: "block", font: `700 9px ${F_MONO}`, color: "#9FCFB3" }}>{d.d}</span>
                <b style={{ font: `700 15px ${F_MONO}`, color: d.today ? YEL : "#fff", display: "block", minHeight: 19 }}>{d.runs != null ? d.runs : d.future || d.today ? "" : "0"}</b>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 10 }}>
          <button onClick={onSound} data-testid="sound" aria-label={soundOn ? "Sound off" : "Sound on"} style={{ border: `2px solid ${NAVY}`, background: "#fff", color: NAVY, borderRadius: 10, width: 36, height: 30, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>{soundOn ? <SpeakerIcon size={16} /> : <MuteIcon size={16} />}</button>
          <button onClick={onSwitch} data-testid="switch" style={{ border: `2px solid ${NAVY}`, background: "#fff", color: NAVY, borderRadius: 10, height: 30, padding: "0 10px", font: `700 11px ${F_MONO}`, letterSpacing: ".08em", cursor: "pointer" }}>CAMBIAR</button>
        </div>
        <Ballpark bases={bases} />
      </div>
      <div style={{ padding: "14px 18px 40px" }}>
        <div data-testid="goal" data-xp={xpToday} data-goal={goal} style={{ textAlign: "center", fontWeight: 700, fontSize: 15, marginBottom: 14 }}>
          {baseMessage(bases)}
          <div style={{ font: `400 11px ${F_MONO}`, color: MUTED, marginTop: 2 }}>{xpToday}/{goal} XP hoy</div>
        </div>
        {ls.status === "risk" && <p data-testid="risk" style={{ fontSize: 13, fontWeight: 700, color: RED, textAlign: "center", margin: "0 0 10px" }}>Tu racha de {ls.streak} {ls.streak === 1 ? "día" : "días"} termina esta noche. ¡Batea una vez hoy!</p>}
        {!placement && (
          <button onClick={onPlacement} data-testid="placement-cta" style={{ ...big, background: "#fff", padding: 12, fontSize: 18, marginBottom: 14, flexDirection: "column", gap: 2 }}>
            <span style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".14em" }}>EMPIEZA AQUÍ · 3 MIN</span>
            <span>Prueba de nivel</span>
            <span style={{ fontSize: 12, fontWeight: 400, color: MUTED }}>Find his starting point and get a personal plan.</span>
          </button>
        )}
        {hoy && <HoyList items={hoy} onAction={onHoy} onCheck={onHoyCheck} onUncheck={onHoyUncheck} accent={NAVY} kid />}
        <button onClick={missionDone ? undefined : onMission} disabled={missionDone} data-testid="mission-card" data-done={missionDone ? "1" : "0"}
          style={{ ...big, background: missionDone ? "#F1E8DB" : YEL, padding: "14px 12px", flexDirection: "column", gap: 6, cursor: missionDone ? "default" : "pointer" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 32 }}><BatIcon size={50} />{missionDone ? "✓ Done" : "¡Al bat!"}</span>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            {phrases.map((ph) => <span key={ph.key} data-phrase="1" style={{ fontSize: 14, fontWeight: 700, background: "rgba(255,255,255,.6)", borderRadius: 10, padding: "2px 8px" }}>{ph.es}</span>)}
          </span>
        </button>
        {missionDone && onUndoMission && <MissionUndo onUndo={onUndoMission} kid />}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 16 }}>
          <button onClick={() => onArcade("robo")} data-testid="jugar" style={{ ...big, background: "#7ED6A0", flexDirection: "column", gap: 4, padding: "12px 6px", fontSize: 22 }}><GloveIcon size={50} /><span>Jugar</span></button>
          <button onClick={onConversa} data-testid="conversa-btn" style={{ ...big, background: "#F7A6C1", flexDirection: "column", gap: 4, padding: "12px 6px", fontSize: 22 }}><RoboIcon size={50} /><span>Hablar</span></button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14 }}>
          <button onClick={onStories} data-testid="stories-btn" style={{ ...big, background: "#9ED3F2", padding: "10px 6px", fontSize: 19, boxShadow: `0 4px 0 ${NAVY}`, border: `3px solid ${NAVY}` }}>Cuentos</button>
          <button onClick={onSounds} data-testid="sounds-btn" style={{ ...big, background: "#FFE08A", padding: "10px 6px", fontSize: 19, boxShadow: `0 4px 0 ${NAVY}`, border: `3px solid ${NAVY}` }}>Sonidos</button>
        </div>
        <div data-testid="tutor-card" style={{ marginTop: 14 }}>
          <button onClick={onTutor} data-testid="tutor-session" style={{ ...big, background: "#fff", padding: 10, fontSize: 17, boxShadow: `0 4px 0 ${NAVY}`, border: `3px solid ${NAVY}` }}>
            <BaseballIcon size={26} /> {tutorReady() ? "Práctica con Robo" : "Repaso con Robo"}
            <span style={{ font: `400 9px ${F_MONO}`, color: MUTED }}>{tutorReady() ? `MADE FOR ${displayName.toUpperCase()}` : "AI NOT CONNECTED"}</span>
          </button>
        </div>
        <DinnerCard names={names} dinner={dinner} onToggle={onDinner} accent={NAVY} stadium />
        <div style={{ font: `700 11px ${F_MONO}`, letterSpacing: ".16em", margin: "18px 0 8px" }}>MIS TARJETAS · {cards} DE 30</div>
        <div data-testid="cards" data-count={cards} style={{ display: "flex", gap: 12 }}>
          {shown.map((i, k) => <BaseballCard key={i} i={i} rot={[-3, 2, -1][k]} />)}
          {Array.from({ length: 3 - shown.length }, (_, k) => (
            <div key={"e" + k} style={{ width: 98, height: 118, borderRadius: 12, border: `3px dashed #CDBFAA`, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", font: `700 9px ${F_MONO}`, color: "#B5A890" }}>{k === 0 ? <span>TERMINA UN<br />JUEGO</span> : null}</div>
          ))}
        </div>
        {!placement && <PlacementLock onPlacement={onPlacement} kid />}
        {placement && nextDayNum <= TOTAL_DAYS && (
          <button onClick={() => onStartDay(nextDayNum)} data-testid="continue" style={{ marginTop: 18, width: "100%", display: "flex", alignItems: "center", gap: 12, background: NAVY, color: "#fff", borderRadius: 20, padding: "12px 18px", fontWeight: 700, fontSize: 18, border: 0, cursor: "pointer", fontFamily: F_NUM }}>
            <BaseballIcon size={30} /><span>Próximo juego</span><b style={{ marginLeft: "auto", fontSize: 22, color: YEL }}>Día {nextDayNum}</b>
          </button>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
          <button onClick={onPlan} data-testid="plan-btn" style={{ border: 0, background: "#F1E8DB", color: NAVY, borderRadius: 12, padding: 11, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: F_NUM }}>Mi plan</button>
          <button onClick={doneSet.size > 0 ? onPractice : undefined} disabled={doneSet.size === 0} style={{ border: 0, background: "#F1E8DB", color: NAVY, borderRadius: 12, padding: 11, fontWeight: 700, fontSize: 14, cursor: doneSet.size ? "pointer" : "default", opacity: doneSet.size ? 1 : 0.45, fontFamily: F_NUM }}>{srsCount > 0 ? `Práctica · ${srsCount}` : "Práctica"}</button>
        </div>
        <FamilyBoard progressMap={progressMap} names={names} currentId={profile.id} balls />
        <ExtrasRow {...props} color={NAVY} />
        <MonthPathReal progress={progress} nextDayNum={nextDayNum} onStartDay={onStartDay} accent={NAVY} />
      </div>
    </div>
  );
}

// ---------- Liam's in-lesson diamond ----------
function MiniDiamond({ bases, runs }) {
  const pos = [[30, 50], [50, 30], [30, 10], [10, 30]];
  return (
    <div data-testid="hud" data-bases={bases} data-runs={runs} style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <svg width="46" height="46" viewBox="0 0 60 60" aria-label={`Base ${bases}`}>
        <path d="M30 50 L50 30 L30 10 L10 30 Z" fill="#5CC27C" stroke={NAVY} strokeWidth="3" />
        {[1, 2, 3].map((k) => <rect key={k} x={pos[k][0] - 6} y={pos[k][1] - 6} width="12" height="12" transform={`rotate(45 ${pos[k][0]} ${pos[k][1]})`} fill={bases >= k ? YEL : "#fff"} stroke={NAVY} strokeWidth="2.5" />)}
        <circle cx={pos[bases][0]} cy={pos[bases][1]} r="5" fill={RED} stroke={NAVY} strokeWidth="2" />
      </svg>
      <div style={{ font: `700 10px ${F_MONO}`, color: NAVY, lineHeight: 1.2 }}>CARRERAS<br /><b style={{ fontSize: 18, color: RED }}>{runs}</b></div>
    </div>
  );
}
function PlayBanner({ kind }) {
  if (!kind) return null;
  const txt = { hit: "¡HIT!", strike: "¡STRIKE!", hr: "¡JONRÓN!", foul: "¡FOUL!" }[kind];
  const bg = { hit: YEL, strike: "#7ED6A0", hr: RED, foul: "#F1E8DB" }[kind];
  return (
    <div className="ec-pop" data-testid="play" style={{ position: "fixed", left: 0, right: 0, top: 10, display: "flex", justifyContent: "center", pointerEvents: "none", zIndex: 40 }}>
      <div style={{ background: bg, color: kind === "hr" ? "#fff" : NAVY, border: `3px solid ${NAVY}`, borderRadius: 18, padding: "4px 20px", font: `700 ${kind === "hr" ? 30 : 26}px ${F_NUM}`, boxShadow: `0 4px 0 ${NAVY}`, transform: "rotate(-3deg)" }}>{txt}</div>
    </div>
  );
}
function FloatNote({ color }) {
  return (
    <div className="ec-float" style={{ position: "fixed", right: 40, bottom: 140, pointerEvents: "none", zIndex: 40 }}>
      <svg width="36" height="40" viewBox="-2 -4 30 30" aria-hidden="true"><NoteGlyph x={0} y={0} s={1} color={color} opacity={0.9} /></svg>
    </div>
  );
}

// ---------- toast after reaching the daily goal or earning a stamp ----------
function GoalToast({ toast, onDone }) {
  useEffect(() => { if (!toast) return; const t = setTimeout(onDone, 2800); return () => clearTimeout(t); }, [toast]);
  if (!toast) return null;
  const st = toast.kind === "stadium";
  return (
    <div data-testid="toast" className="ec-pop" style={{ position: "fixed", top: 14, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none", zIndex: 60 }}>
      <div style={{ background: st ? YEL : "#fff", color: st ? NAVY : INK, border: st ? `3px solid ${NAVY}` : "0", boxShadow: st ? `0 4px 0 ${NAVY}` : "0 10px 30px rgba(0,0,0,.18)", borderRadius: 18, padding: "10px 18px", fontWeight: 700, fontSize: 16, maxWidth: 340, textAlign: "center" }}>{toast.text}</div>
    </div>
  );
}

function Home(props) {
  return themeOf(props.profile.id).kind === "stadium" ? <StadiumHome {...props} /> : <JournalHome {...props} />;
}

const THEME_CSS = ".ec{color:#2A2A33}\n.ec .font-extrabold,.ec .font-black{font-weight:700}\n.ec input,.ec textarea{color:#2A2A33}\n.ec input::placeholder{color:#A39B8B}\n.ec .bg-black\\/70{background-color:rgba(42,42,51,.55)}\n.ec .shadow-lg{box-shadow:0 8px 20px rgba(120,80,60,.12)}\n.ec .bg-amber-900\\/40{background-color:oklch(98.7% 0.022 95.277)}\n.ec .bg-amber-900\\/50{background-color:oklch(98.7% 0.022 95.277)}\n.ec .bg-emerald-900\\/30{background-color:oklch(97.9% 0.021 166.113)}\n.ec .bg-emerald-900\\/40{background-color:oklch(97.9% 0.021 166.113)}\n.ec .bg-indigo-900\\/40{background-color:oklch(96.2% 0.018 272.314)}\n.ec .bg-pink-900\\/40{background-color:oklch(97.1% 0.014 343.198)}\n.ec .bg-rose-900\\/40{background-color:oklch(96.9% 0.015 12.422)}\n.ec .bg-sky-900\\/40{background-color:oklch(97.7% 0.013 236.62)}\n.ec .bg-sky-900\\/50{background-color:oklch(97.7% 0.013 236.62)}\n.ec .bg-slate-700{background-color:#F1E8DB}\n.ec .bg-slate-800{background-color:#FFFFFF}\n.ec .bg-slate-900{background-color:#FFFAF3}\n.ec .bg-teal-900\\/40{background-color:oklch(98.4% 0.014 180.72)}\n.ec .bg-violet-900\\/40{background-color:oklch(96.9% 0.016 293.756)}\n.ec .bg-violet-900\\/50{background-color:oklch(96.9% 0.016 293.756)}\n.ec .border-amber-700{border-color:oklch(87.9% 0.169 91.605)}\n.ec .border-amber-900\\/15{border-color:oklch(92.4% 0.12 95.746)}\n.ec .border-emerald-700{border-color:oklch(84.5% 0.143 164.978)}\n.ec .border-emerald-800{border-color:oklch(90.5% 0.093 164.15)}\n.ec .border-rose-700{border-color:oklch(81% 0.117 11.638)}\n.ec .border-sky-700{border-color:oklch(82.8% 0.111 230.318)}\n.ec .border-sky-800{border-color:oklch(90.1% 0.058 230.902)}\n.ec .border-slate-600{border-color:#DDD0BD}\n.ec .border-slate-700{border-color:#EADFCF}\n.ec .border-teal-700{border-color:oklch(85.5% 0.138 181.071)}\n.ec .border-violet-700{border-color:oklch(81.1% 0.111 293.571)}\n.ec .hover\\:bg-amber-900\\/40:hover{background-color:oklch(98.7% 0.022 95.277)}\n.ec .hover\\:bg-sky-800:hover{background-color:oklch(50% 0.134 242.749)}\n.ec .hover\\:bg-slate-700:hover{background-color:#F1E8DB}\n.ec .hover\\:border-slate-500:hover{border-color:#CDBFAA}\n.ec .text-amber-100{color:oklch(47.3% 0.137 46.201)}\n.ec .text-amber-200{color:oklch(55.5% 0.163 48.998)}\n.ec .text-amber-200\\/70{color:oklch(55.5% 0.163 48.998)}\n.ec .text-amber-200\\/80{color:oklch(55.5% 0.163 48.998)}\n.ec .text-amber-300{color:oklch(55.5% 0.163 48.998)}\n.ec .text-amber-400{color:oklch(55.5% 0.163 48.998)}\n.ec .text-amber-400\\/80{color:oklch(55.5% 0.163 48.998)}\n.ec .text-amber-500{color:oklch(66.6% 0.179 58.318)}\n.ec .text-emerald-100{color:oklch(43.2% 0.095 166.913)}\n.ec .text-emerald-200{color:oklch(50.8% 0.118 165.612)}\n.ec .text-emerald-300{color:oklch(50.8% 0.118 165.612)}\n.ec .text-emerald-400{color:oklch(50.8% 0.118 165.612)}\n.ec .text-emerald-500{color:oklch(59.6% 0.145 163.225)}\n.ec .text-indigo-400{color:oklch(45.7% 0.24 277.023)}\n.ec .text-orange-400{color:oklch(55.3% 0.195 38.402)}\n.ec .text-orange-500{color:oklch(64.6% 0.222 41.116)}\n.ec .text-pink-200{color:oklch(52.5% 0.223 3.958)}\n.ec .text-rose-200{color:oklch(51.4% 0.222 16.935)}\n.ec .text-rose-300{color:oklch(51.4% 0.222 16.935)}\n.ec .text-rose-400{color:oklch(51.4% 0.222 16.935)}\n.ec .text-rose-500{color:oklch(58.6% 0.253 17.585)}\n.ec .text-sky-200{color:oklch(50% 0.134 242.749)}\n.ec .text-sky-300{color:oklch(50% 0.134 242.749)}\n.ec .text-sky-400{color:oklch(50% 0.134 242.749)}\n.ec .text-slate-100{color:#2A2A33}\n.ec .text-slate-200{color:#2A2A33}\n.ec .text-slate-300{color:#3E3A44}\n.ec .text-slate-400{color:#6B6455}\n.ec .text-slate-500{color:#8A8273}\n.ec .text-teal-200{color:oklch(51.1% 0.096 186.391)}\n.ec .text-teal-300{color:oklch(51.1% 0.096 186.391)}\n.ec .text-teal-400{color:oklch(51.1% 0.096 186.391)}\n.ec .text-violet-200\\/80{color:oklch(49.1% 0.27 292.581)}\n.ec .text-violet-300{color:oklch(49.1% 0.27 292.581)}\n.ec .text-violet-400{color:oklch(49.1% 0.27 292.581)}\n.ec .text-violet-500{color:oklch(54.1% 0.281 293.009)}";
const EC_CSS = `
@font-face{font-family:'Young Serif';src:url('fonts/YoungSerif-Regular.woff') format('woff');font-display:swap}
@font-face{font-family:'Work Sans';src:url('fonts/WorkSans-Regular.woff') format('woff');font-weight:400;font-display:swap}
@font-face{font-family:'Work Sans';src:url('fonts/WorkSans-Bold.woff') format('woff');font-weight:600 900;font-display:swap}
@font-face{font-family:'DM Mono';src:url('fonts/DMMono-Regular.woff') format('woff');font-display:swap}
@font-face{font-family:'Outfit';src:url('fonts/Outfit-Regular.woff') format('woff');font-weight:400;font-display:swap}
@font-face{font-family:'Outfit';src:url('fonts/Outfit-Bold.woff') format('woff');font-weight:600 900;font-display:swap}
@keyframes ecPop{0%{transform:scale(.4);opacity:0}55%{transform:scale(1.12);opacity:1}100%{transform:scale(1);opacity:1}}
.ec-pop{animation:ecPop .45s cubic-bezier(.2,.9,.3,1.2) both}
@keyframes ecFloat{0%{transform:translateY(0) rotate(-8deg);opacity:0}15%{opacity:1}100%{transform:translateY(-140px) rotate(12deg);opacity:0}}
.ec-float{animation:ecFloat 1.3s ease-out both}
@media (max-width:369px){.ec-notes{display:none}}
@keyframes ecSpin{to{transform:rotate(360deg)}}
.ec-spin{animation:ecSpin .8s linear infinite}
@media (prefers-reduced-motion: reduce){.ec *{animation:none!important;transition:none!important}}
.ec-calm .ec *{animation:none!important;transition:none!important}
`;


// ============================================================
// v13 CORE: real voices, real pronunciation grading, a sound
// coach, lessons that adapt as you go, picture stories, the
// weekly parent report and the family's dinner phrase.
// ============================================================

// ---------- a guard on everything the AI writes: no travel, places or holidays reach the kids ----------
const AI_BLOCK = (() => { try { const d = (x) => decodeURIComponent(escape(atob(x))); return new RegExp("(^|[^a-záéíóúñ])((" + d("c2V2aWxsYXxzZXZpbGxlfG1hZHJpZHxlc3BhW27DsV1hfHNwYWlufHBhcltpw61dc3xmcmFuY2lhfGZyYW5jZXxsb25kcmVzfGxvbmRvbnxpbmdsYXRlcnJhfGVuZ2xhbmR8ZXVyb3BhfGV1cm9wZXxhbGNbYcOhXXphcnxwYWVsbGF8dGFwYXN8dHJpcHx0cmlwc3x0cmF2ZWx8dHJhdmVsaW5nfHZhY2F0aW9ufGhvbGlkYXl8aG9saWRheXN8YWVyb3B1ZXJ0b3xhaXJwb3J0fGF2aVtvw7NdbnxhaXJwbGFuZXxwbGFuZXx2dWVsb3xmbGlnaHR8bWFsZXRhfHN1aXRjYXNlfHBhc2Fwb3J0ZXxwYXNzcG9ydHxob3RlbA==") + ")(?![a-záéíóúñ])|(" + d("dmlhanx2YWNhY2l8ZmxhbWVuYw==") + "))", "i"); } catch (e) { return /$^/; } })();
const aiSafe = (t) => !AI_BLOCK.test(String(t || ""));
const aiSafeAll = (...parts) => parts.flat(Infinity).every((x) => (typeof x === "string" ? aiSafe(x) : x && typeof x === "object" ? aiSafeAll(...Object.values(x)) : true));

// ---------- voices: Mamá's recordings > natural neural voice > the device voice ----------
const VOICE = { ready: false, checked: false, voice: "es-MX-DaliaNeural", mama: {}, clips: new Map(), urls: new Map() };
if (typeof window !== "undefined") window.__ecVoice = VOICE; // read-only peek for the test suite (record is attached below)
const VOICE_CHOICES = [{ id: "es-MX-DaliaNeural", label: "Dalia (mujer)" }, { id: "es-MX-JorgeNeural", label: "Jorge (hombre)" }];
const normText = (t) => String(t || "").toLowerCase().replace(/[¿?¡!.,;:«»"“”()]/g, " ").replace(/\s+/g, " ").trim();
const voiceKey = (t) => "v" + hashStr(normText(t)).toString(36);
let CURRENT_PID = "papa";
let speakSeq = 0;
let AUDIO_EL = null;
function audioEl() {
  if (!AUDIO_EL && typeof Audio !== "undefined") { AUDIO_EL = new Audio(); AUDIO_EL.preload = "auto"; }
  return AUDIO_EL;
}
// iOS only lets a page play audio after a tap: unlock the shared player on the first touch.
function unlockAudioOnce() {
  if (typeof window === "undefined" || window.__ecUnlocked) return;
  const go = () => {
    window.__ecUnlocked = true;
    try { const a = audioEl(); a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA="; a.play().catch(() => {}); } catch (e) {}
    window.removeEventListener("pointerdown", go, true);
  };
  window.addEventListener("pointerdown", go, true);
}
async function initVoice() {
  try { const r = await window.storage.get("camino3-voices"); if (r && r.value) VOICE.mama = JSON.parse(r.value) || {}; } catch (e) {}
  try { const r = await window.storage.get("camino3-voicepick"); if (r && r.value && VOICE_CHOICES.some((v) => v.id === r.value)) VOICE.voice = r.value; } catch (e) {}
  const base = tutorUrl();
  if (base) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(base + "/health", { signal: ctrl.signal });
      clearTimeout(t);
      const d = await res.json().catch(() => null);
      VOICE.ready = !!(res.ok && d && d.speech);
    } catch (e) { VOICE.ready = false; }
  }
  VOICE.checked = true;
  unlockAudioOnce();
  return VOICE.ready;
}
const speechReady = () => VOICE.ready;
function stopAudio() { try { const a = AUDIO_EL; if (a && !a.paused) a.pause(); } catch (e) {} try { window.speechSynthesis.cancel(); } catch (e) {} }
function playUrl(url, rate, seq, onFail) {
  if (seq !== speakSeq) return;
  const a = audioEl();
  if (!a) { onFail(); return; }
  try {
    a.src = url;
    a.playbackRate = rate || 1;
    a.preservesPitch = true;
    const p = a.play();
    if (p && p.catch) p.catch(() => onFail());
  } catch (e) { onFail(); }
}
async function neuralUrl(text, slow) {
  const key = `${VOICE.voice}|${slow ? 1 : 0}|${normText(text)}`;
  if (VOICE.urls.has(key)) return VOICE.urls.get(key);
  const cacheKey = "https://voice.camino/" + encodeURIComponent(key);
  let blob = null;
  try { if (typeof caches !== "undefined") { const c = await caches.open("camino-voice"); const hit = await c.match(cacheKey); if (hit) blob = await hit.blob(); } } catch (e) {}
  if (!blob) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch(tutorUrl() + "/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, slow: !!slow, voice: VOICE.voice }), signal: ctrl.signal });
      if (!res.ok) throw new Error("tts " + res.status);
      blob = await res.blob();
      if (!blob.size) throw new Error("empty");
      try { if (typeof caches !== "undefined") { const c = await caches.open("camino-voice"); await c.put(cacheKey, new Response(blob, { headers: { "content-type": "audio/mpeg" } })); } } catch (e) {}
    } finally { clearTimeout(timer); }
  }
  const url = URL.createObjectURL(blob);
  VOICE.urls.set(key, url);
  return url;
}
async function mamaClip(k) {
  if (VOICE.clips.has(k)) return VOICE.clips.get(k);
  try {
    const r = await window.storage.get("camino3-voice-" + k);
    // Only short audio recordings are ever played; anything else in that slot is ignored.
    if (r && typeof r.value === "string" && /^data:audio\/[a-z0-9.+-]+(;[a-z0-9=.+-]+)*;base64,/i.test(r.value) && r.value.length < 230000) { VOICE.clips.set(k, r.value); return r.value; }
  } catch (e) {}
  return null;
}
// Remembers the last phrases the app said on this device, so Mamá can record exactly those.
// Kept on this device only (no database writes on every sentence).
const RECENT_KEY = "camino3-recent-spoken";
const RECENT_MAX = 40;
function rememberSpoken(text) {
  try {
    const t = String(text).replace(/\s+/g, " ").trim();
    if (!t || t.length > 90 || !/[a-záéíóúñü]/i.test(t)) return;
    const k = voiceKey(t);
    const list = recentSpoken().filter((x) => voiceKey(x) !== k);
    list.unshift(t);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)));
  } catch (e) {}
}
function recentSpoken() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch (e) { return []; }
}
function speak(text, rate = 0.88) {
  if (!text) return;
  rememberSpoken(text);
  const seq = ++speakSeq;
  stopAudio();
  const fallback = () => { if (seq === speakSeq) speakDevice(text, rate); };
  const k = voiceKey(text);
  if (VOICE.mama[k]) {
    mamaClip(k).then((url) => (url ? playUrl(url, rate < 0.7 ? 0.75 : 1, seq, fallback) : fallback())).catch(fallback);
    return;
  }
  if (VOICE.ready) {
    neuralUrl(text, rate < 0.7).then((url) => playUrl(url, 1, seq, fallback)).catch(fallback);
    return;
  }
  speakDevice(text, rate);
}

// ---------- microphone to 16 kHz mono WAV, with automatic stop after you finish talking ----------
function encodeWav(samples, rate = 16000) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return buf;
}
function downsample(input, fromRate, toRate = 16000) {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate, n = Math.floor(input.length / ratio), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0; for (let j = a; j < b; j++) s += input[j];
    out[i] = b > a ? s / (b - a) : input[a] || 0;
  }
  return out;
}
function bytesToB64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
// Returns { stop(), done: Promise<{ b64, ms, peak }> }. Tests can plug in window.__testRecorder.
function recordWav({ maxMs = 7000, onLevel } = {}) {
  maxMs = Math.max(4500, maxMs);
  if (typeof window !== "undefined" && window.__testRecorder) return window.__testRecorder({ maxMs, onLevel });
  let stopFn = () => {};
  const done = new Promise(async (resolve, reject) => {
    let stream, ctx, proc, src, timer;
    const chunks = [];
    let heard = false, quietSince = 0, peak = 0, finished = false;
    const t0 = Date.now();
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try { proc && proc.disconnect(); src && src.disconnect(); } catch (e) {}
      try { stream && stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      const rate = ctx ? ctx.sampleRate : 48000;
      try { ctx && ctx.close(); } catch (e) {}
      let len = 0; chunks.forEach((c) => (len += c.length));
      const all = new Float32Array(len); let o = 0; chunks.forEach((c) => { all.set(c, o); o += c.length; });
      const pcm = downsample(all, rate, 16000);
      resolve({ b64: bytesToB64(encodeWav(pcm, 16000)), ms: Date.now() - t0, peak });
    };
    stopFn = finish;
    try {
      // Create and resume the audio context during the tap itself: iOS keeps it suspended otherwise.
      const C = window.AudioContext || window.webkitAudioContext;
      ctx = new C();
      try { ctx.resume && ctx.resume(); } catch (e) {}
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      if (ctx.state === "suspended") { try { await ctx.resume(); } catch (e) {} }
      src = ctx.createMediaStreamSource(stream);
      proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        const d = e.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(d));
        let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
        const rms = Math.sqrt(s / d.length);
        peak = Math.max(peak, rms);
        if (onLevel) onLevel(Math.min(1, rms * 8));
        if (rms > 0.03) { heard = true; quietSince = 0; }
        else if (heard && rms < 0.015) { if (!quietSince) quietSince = Date.now(); else if (Date.now() - quietSince > 900) finish(); }
      };
      src.connect(proc);
      proc.connect(ctx.destination);
      timer = setTimeout(finish, maxMs);
    } catch (err) { finished = true; try { ctx && ctx.close(); } catch (e) {} try { stream && stream.getTracks().forEach((t) => t.stop()); } catch (e) {} reject(err); }
  });
  return { stop: () => stopFn(), done };
}
async function assessPronunciation(text, b64) {
  return tutorPost("/pronounce", { text, audio: b64 }, 20000);
}

// ---------- Spanish sounds: spelling to sounds, so Azure's per-sound scores get names ----------
function spanishSounds(word) {
  const w = stripAccents(String(word || "").toLowerCase().replace(/ñ/g, "\u0001").replace(/ü/g, "\u0002")).replace(/\u0001/g, "ñ").replace(/\u0002/g, "ü").replace(/[^a-zñü]/g, "");
  if (w === "mexico") return ["m", "e", "j", "i", "k", "o"];
  const out = [];
  const V = "aeiou";
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1] || "", n2 = w[i + 2] || "";
    if (c === "c" && n === "h") { out.push("ch"); i++; continue; }
    if (c === "l" && n === "l") { out.push("y"); i++; continue; }
    if (c === "r" && n === "r") { out.push("rr"); i++; continue; }
    if (c === "r") { out.push(i === 0 || "nls".includes(w[i - 1] || "") ? "rr" : "r"); continue; }
    if (c === "q" && n === "u") { out.push("k"); i++; continue; }
    if (c === "g" && n === "u" && "ei".includes(n2)) { out.push("g"); i++; continue; }
    if (c === "g" && n === "ü") { out.push("g"); continue; }
    if (c === "ü") { out.push("u"); continue; }
    if (c === "g") { out.push("ei".includes(n) ? "j" : "g"); continue; }
    if (c === "c") { out.push("ei".includes(n) ? "s" : "k"); continue; }
    if (c === "z") { out.push("s"); continue; }
    if (c === "h") continue;
    if (c === "v") { out.push("b"); continue; }
    if (c === "x") { out.push("k"); out.push("s"); continue; }
    if (c === "y") { out.push(i === w.length - 1 || !V.includes(n) ? "i" : "y"); continue; }
    out.push(c);
  }
  return out;
}
const SOUND_INFO = {
  rr: { label: "rr", name: "La erre fuerte", tip: "Let the tip of your tongue buzz against the bump behind your top teeth, like a little motor.", kid: "¡Haz un motor! Brrrr. La lengua vibra.", words: ["perro", "carro", "rojo", "arriba"], pairs: [["pero", "perro"], ["caro", "carro"]] },
  r: { label: "r", name: "La erre suave", tip: "One quick tap of the tongue, like the tt in American 'butter'.", kid: "Un toquecito con la lengua: pe-ro.", words: ["pero", "cara", "hora", "para"], pairs: [["pero", "perro"], ["para", "parra"]] },
  j: { label: "j", name: "La jota", tip: "A breathy sound from the back of the throat, like blowing on cold hands. Never an English 'j'.", kid: "Sopla como si tuvieras frío: jjj.", words: ["jugo", "rojo", "gente", "ojo"], pairs: [["jugo", "yugo"], ["caja", "casa"]] },
  y: { label: "ll / y", name: "La elle y la ye", tip: "Like the 'y' in 'yes', a little stronger. 'Calle' is 'ca-ye'.", kid: "Como 'yes': ca-ye, ye-ma.", words: ["calle", "llama", "yo", "pollo"], pairs: [["calle", "cae"], ["pollo", "polo"]] },
  "ñ": { label: "ñ", name: "La eñe", tip: "Like 'ny' in 'canyon'. Press the middle of your tongue to the roof of your mouth.", kid: "Como 'ny': ni-ño.", words: ["niño", "año", "mañana", "señora"], pairs: [["mono", "moño"], ["cana", "caña"]] },
  a: { label: "a", name: "La a", tip: "Open and short, like 'ah'. Never 'ay'.", kid: "Abre la boca: ¡aaa!", words: ["casa", "mamá", "agua", "papa"], pairs: [["casa", "cosa"], ["pala", "pila"]] },
  e: { label: "e", name: "La e", tip: "Short and clean, like the 'e' in 'met'. Never 'ay'.", kid: "Sonríe un poco: eee.", words: ["mesa", "leche", "verde", "tres"], pairs: [["mesa", "misa"], ["pera", "pira"]] },
  i: { label: "i", name: "La i", tip: "Like 'ee' in 'see', but short.", kid: "Sonríe mucho: iii.", words: ["sí", "niño", "libro", "día"], pairs: [["piso", "peso"], ["mira", "mera"]] },
  o: { label: "o", name: "La o", tip: "Round and short. Never 'oh-oo' like English.", kid: "Boca redonda: ooo.", words: ["ojo", "como", "todo", "sol"], pairs: [["oso", "uso"], ["cosa", "casa"]] },
  u: { label: "u", name: "La u", tip: "Like 'oo' in 'food', short and tight.", kid: "Como un búho: uuu.", words: ["uno", "luna", "tú", "azul"], pairs: [["luna", "lona"], ["uso", "oso"]] },
  b: { label: "b / v", name: "La be y la ve", tip: "B and V sound the same in Spanish. Between vowels the lips barely touch.", kid: "La b y la v suenan igual: ba, va.", words: ["vaca", "bebé", "lobo", "vamos", "uva", "nube"], pairs: [] },
  d: { label: "d", name: "La de suave", tip: "Between vowels, softer than English: the tongue lightly touches the top teeth, close to the 'th' in 'this'.", kid: "La lengua toca suave los dientes de arriba: na-da.", words: ["nada", "todo", "cada", "verdad"], pairs: [["todo", "toro"], ["cada", "cara"]] },
  s: { label: "s / z / c", name: "La ese", tip: "Z and soft C sound like S in Mexican Spanish: 'zapato' is 'sa-pa-to'.", kid: "Como una serpiente: sss.", words: ["zapato", "cielo", "casa", "dulce", "taza", "sol"], pairs: [] },
  g: { label: "g", name: "La ge", tip: "Before a, o, u it is a hard 'g', as in 'go'.", kid: "Como 'go': ga-to.", words: ["gato", "agua", "amigo", "tengo"], pairs: [["gato", "pato"], ["goma", "coma"]] },
};
const COACH_SOUNDS = ["rr", "r", "j", "y", "ñ", "a", "e", "i", "o", "u", "b", "d", "s", "g"];
// Pair Azure's per-sound scores with the sounds we read from spelling.
function alignSounds(word, scores) {
  const snd = spanishSounds(word);
  if (!snd.length || !scores || !scores.length) return [];
  if (snd.length === scores.length) return snd.map((s, i) => ({ sound: s, score: scores[i] }));
  return [];
}
function worstSound(words) {
  let worst = null;
  (words || []).forEach((w) => {
    if (w.error === "Omission") return;
    alignSounds(w.word, w.phonemes).forEach((p) => {
      if (!SOUND_INFO[p.sound]) return;
      if (p.score < 60 && (!worst || p.score < worst.score)) worst = { ...p, word: w.word };
    });
  });
  return worst;
}
function updateSoundStats(stats, words) {
  const s = { ...(stats || {}) };
  (words || []).forEach((w) => {
    if (w.error === "Omission") return;
    alignSounds(w.word, w.phonemes).forEach((p) => {
      if (!SOUND_INFO[p.sound]) return;
      const cur = s[p.sound] || { n: 0, avg: 0 };
      const n = cur.n + 1;
      s[p.sound] = { n, avg: Math.round(cur.n === 0 ? p.score : cur.avg * 0.8 + p.score * 0.2) };
    });
  });
  return s;
}
async function loadSoundStats(pid) { try { const r = await window.storage.get("camino3-sounds-" + pid); if (r && r.value) return JSON.parse(r.value); } catch (e) {} return {}; }
async function saveSoundStats(pid, s) { try { await window.storage.set("camino3-sounds-" + pid, JSON.stringify(s)); } catch (e) {} }
const passMark = (level) => (level === "k5" ? 55 : level === "k9" ? 65 : 70);

// ---------- adaptive learning: a skill estimate per person, lessons that adjust ----------
const SKILLS5 = ["listening", "vocab", "grammar", "speaking", "reading"];
const SKILL_NAMES = { listening: "Listening", vocab: "Words", grammar: "Grammar", speaking: "Speaking", reading: "Reading" };
function skillOf(ex) {
  if (!ex) return "vocab";
  if (ex.t === "listen" || (ex.t === "mc" && ex.listen)) return "listening";
  if (ex.t === "type" || ex.t === "fill" || ex.t === "build" || ex.t === "ladder") return "grammar";
  if (ex.t === "speak") return "speaking";
  if (ex.t === "story") return "reading";
  return "vocab";
}
function seedMastery(placement) {
  const m = {};
  SKILLS5.forEach((k) => (m[k] = 50));
  if (placement) {
    try { readSkills(placement).rows.forEach((r) => { const key = r.key === "words" ? "vocab" : r.key; if (key in m) m[key] = Math.max(15, Math.min(90, r.pct)); }); } catch (e) {}
  }
  return m;
}
function updateMastery(m, skill, ok, retry) {
  const out = { ...m };
  const cur = typeof out[skill] === "number" ? out[skill] : 50;
  const k = retry ? 0.04 : 0.08;
  out[skill] = Math.round(Math.max(0, Math.min(100, cur + k * ((ok ? 100 : 0) - cur))));
  return out;
}
// Lesson length follows how the last lessons went: more and harder when it's easy, shorter when it's hard.
function adaptiveFactor(p) {
  const acc = (p.acc || []).slice(-3);
  if (acc.length < 3) return 1;
  const avg = acc.reduce((s, x) => s + x, 0) / acc.length;
  return avg >= 90 ? 1.2 : avg < 60 ? 0.8 : 1;
}
function adaptProfile(profile, p) {
  const f = adaptiveFactor(p);
  return f === 1 ? profile : { ...profile, budget: Math.max(6, Math.round(profile.budget * f)) };
}
// A simpler version of an exercise after two misses: typing becomes choosing.
function easierVersion(ex, rng) {
  if (!ex) return null;
  if ((ex.t === "type" || ex.t === "fill") && Array.isArray(ex.a) && ex.a[0]) {
    const ans = ex.a[0];
    let opts = Array.isArray(ex.alt) && ex.alt.includes(ans) && ex.alt.length >= 3 ? ex.alt.slice(0, 3) : null;
    if (!opts) {
      const words = ans.split(" ").length;
      const pool = (words > 2 ? ALL_PHRASES.map((p) => p.es) : ALL_WORDS.map((w) => w.es)).filter((x) => x && normText(x) !== normText(ans));
      opts = [ans, ...shuffle(rng, pool).slice(0, 2)];
    }
    opts = shuffle(rng, opts);
    return { t: "mc", q: ex.t === "fill" ? ex.q : ex.q.replace(/^Translate:/, "Choose:"), opts, a: opts.indexOf(ans), say: ex.say, sr: ex.sr, _easy: true };
  }
  return null;
}
// A harder version after a hot streak: choosing becomes typing (never for Liam).
function harderVersion(ex) {
  if (!ex || ex.t !== "mc" || !ex.say || !ex.sr || ex.sr.kind !== "word" || !/How do you say/.test(ex.q || "")) return null;
  return { t: "type", q: `Translate: "${ex.sr.en}"`, a: [ex.say, ex.say.replace(/^(el|la|los|las) /, "")], say: ex.say, sr: ex.sr, _challenge: true };
}

// ---------- the family's dinner phrase ----------
const DINNER_PHRASES = [
  ["¿Me pasas el agua, por favor?", "Can you pass me the water, please?"], ["¡Buen provecho!", "Enjoy your meal!"], ["Está muy rico.", "It's very tasty."],
  ["¿Qué hiciste hoy?", "What did you do today?"], ["Tengo mucha hambre.", "I'm very hungry."], ["¿Puedo comer más?", "Can I have more?"],
  ["Gracias por la comida.", "Thanks for the food."], ["Ya terminé.", "I'm finished."], ["¿Me ayudas a poner la mesa?", "Will you help me set the table?"],
  ["¿Cómo te fue en la escuela?", "How was school?"], ["Me gusta mucho la sopa.", "I really like the soup."], ["No me gusta la cebolla.", "I don't like onion."],
  ["¿Quién quiere postre?", "Who wants dessert?"], ["Estoy lleno.", "I'm full."], ["Estoy llena.", "I'm full (girl)."], ["¿Qué vamos a cenar?", "What are we having for dinner?"],
  ["Lávate las manos.", "Wash your hands."], ["¿Me das un poco de pan?", "Can you give me a little bread?"], ["Huele delicioso.", "It smells delicious."],
  ["Hoy aprendí una palabra nueva.", "Today I learned a new word."], ["¿Puedo levantarme de la mesa?", "May I leave the table?"], ["Te quiero mucho.", "I love you very much."],
  ["¿Me pasas la sal?", "Can you pass the salt?"], ["La comida está caliente.", "The food is hot."], ["Tengo sed.", "I'm thirsty."],
  ["¿Cuál es tu comida favorita?", "What's your favorite food?"], ["Mañana tengo ballet.", "Tomorrow I have ballet."], ["Mañana tengo béisbol.", "Tomorrow I have baseball."],
  ["¡Qué día tan bonito!", "What a beautiful day!"], ["¿Me cuentas un cuento?", "Will you tell me a story?"], ["Vamos a lavar los platos.", "Let's wash the dishes."],
  ["Buenas noches, que descanses.", "Good night, sleep well."], ["¿Quieres más arroz?", "Do you want more rice?"], ["Sí, por favor. No, gracias.", "Yes, please. No, thank you."],
  ["Hoy practiqué el piano.", "Today I practiced the piano."], ["¿Qué fue lo mejor de tu día?", "What was the best part of your day?"],
];
function dinnerFor(dateStr) { const d = DINNER_PHRASES[hashStr("cena" + dateStr) % DINNER_PHRASES.length]; return { es: d[0], en: d[1] }; }
const DINNER_XP = 15;
async function loadDinner() { try { const r = await window.storage.get("camino3-dinner"); if (r && r.value) return JSON.parse(r.value); } catch (e) {} return {}; }
async function saveDinner(d) {
  const keys = Object.keys(d).sort();
  while (keys.length > 14) delete d[keys.shift()];
  try { await window.storage.set("camino3-dinner", JSON.stringify(d)); } catch (e) {}
}

// ---------- weekly report numbers ----------
function weekRange(offsetWeeks = 0) {
  const start = parseLocal(mondayOf(new Date()));
  start.setDate(start.getDate() - 7 * offsetWeeks);
  const end = new Date(start); end.setDate(start.getDate() + 7);
  return [localDate(start), localDate(end)];
}
const sumLog = (log, [a, b]) => Object.entries(log || {}).reduce((s, [d, v]) => (d >= a && d < b ? s + (Number(v) || 0) : s), 0);
function reportStats(profile, p, srsMap, sounds, placement) {
  const wk = weekRange(0), last = weekRange(1);
  const srs = Object.values(srsMap || {});
  const mastery = p.mastery || seedMastery(placement);
  const soundRows = Object.entries(sounds || {}).filter(([k, v]) => SOUND_INFO[k] && v.n >= 2).map(([k, v]) => ({ sound: k, score: v.avg, n: v.n })).sort((a, b) => a.score - b.score);
  return {
    minutes: Math.round(sumLog(p.timeLog, wk) / 60),
    minutes_last_week: Math.round(sumLog(p.timeLog, last) / 60),
    xp: sumLog(p.xpLog, wk),
    xp_last_week: sumLog(p.xpLog, last),
    lessons: sumLog(p.lessonLog, wk),
    streak: liveStreak(p).streak,
    best_streak: p.bestStreak || 0,
    words_seen: learnedWordPool(p, profile.level).length,
    words_known: srs.filter((e) => (e.strength || 0) >= 3).length,
    stories: Object.keys(p.stories || {}).length,
    skills: SKILLS5.map((k) => ({ skill: k, score: Math.round(mastery[k] != null ? mastery[k] : 50) })),
    sounds: soundRows.slice(0, 8),
    weak: srs.filter((e) => (e.strength || 0) <= 2 && e.en && !/llamo|\{name\}/i.test(e.k)).sort((a, b) => (a.strength - b.strength) || ((b.misses || 0) - (a.misses || 0))).slice(0, 5).map((e) => ({ es: e.k.includes(":") ? e.k.split(":")[0] : e.k, en: e.en || "" })),
  };
}

// ---------- picture stories ----------
// who: girl, girl2, boy, robo, dino, dog, mom, dad, lady, friend. scene: studio, bedroom, stage, piano, field, park, kitchen, market, workshop, rain.
const SP = (es, en, scene, who) => ({ es, en, scene, who: who || [] });
const STORIES = [
  // ---- Liam ----
  { id: "robo-estadio", level: "k5", min: 1, title: "Robo va al estadio", title_en: "Robo goes to the ballpark",
    pages: [SP("Robo es un robot.", "Robo is a robot.", "workshop", ["robo"]), SP("Robo tiene una pelota.", "Robo has a ball.", "field", ["robo"]), SP("«¡Hola, Rex!», dice Robo.", "\"Hi, Rex!\" says Robo.", "field", ["robo", "dino"]), SP("Rex batea. ¡Pum!", "Rex bats. Boom!", "field", ["dino"]), SP("¡Jonrón! Robo y Rex están felices.", "Home run! Robo and Rex are happy.", "field", ["robo", "dino"])],
    words: { robot: "robot", pelota: "ball", tiene: "has", dice: "says", batea: "bats", "jonrón": "home run", "están": "are", felices: "happy" },
    questions: [{ q: "¿Quién es Robo?", en: "Who is Robo?", options: ["🤖", "🐶", "🐱"], answer: "🤖" }, { q: "¿Qué tiene Robo?", en: "What does Robo have?", options: ["⚾", "🚗", "🍎"], answer: "⚾" }, { q: "¿Cómo están Robo y Rex?", en: "How are Robo and Rex?", options: ["😄", "😢", "😴"], answer: "😄" }] },
  { id: "perro-rojo", level: "k5", min: 4, title: "El perro rojo", title_en: "The red dog",
    pages: [SP("Mira, un perro.", "Look, a dog.", "park", ["dog"]), SP("El perro es rojo.", "The dog is red.", "park", ["dog"]), SP("El perro tiene hambre.", "The dog is hungry.", "kitchen", ["dog"]), SP("¡Una manzana! Ñam, ñam.", "An apple! Yum, yum.", "kitchen", ["dog"]), SP("Ahora el perro duerme. Buenas noches.", "Now the dog sleeps. Good night.", "bedroom", ["dog"])],
    words: { mira: "look", perro: "dog", rojo: "red", hambre: "hunger", manzana: "apple", ahora: "now", duerme: "sleeps", buenas: "good", noches: "nights" },
    questions: [{ q: "¿De qué color es el perro?", en: "What color is the dog?", options: ["🔴", "🔵", "🟢"], answer: "🔴" }, { q: "¿Qué come el perro?", en: "What does the dog eat?", options: ["🍎", "🍕", "🥕"], answer: "🍎" }, { q: "¿Qué hace al final?", en: "What does it do at the end?", options: ["😴", "🏃", "🎂"], answer: "😴" }] },
  { id: "rex-cuenta", level: "k5", min: 10, title: "Rex cuenta pelotas", title_en: "Rex counts balls",
    pages: [SP("Rex tiene una pelota.", "Rex has one ball.", "field", ["dino"]), SP("Ahora tiene dos pelotas.", "Now he has two balls.", "field", ["dino"]), SP("¡Tres pelotas! Uno, dos, tres.", "Three balls! One, two, three.", "field", ["dino"]), SP("Robo trae cuatro gorras.", "Robo brings four caps.", "field", ["robo"]), SP("¡Los amigos juegan béisbol!", "The friends play baseball!", "field", ["robo", "dino", "boy"])],
    words: { una: "one", dos: "two", "tres": "three", trae: "brings", cuatro: "four", gorras: "caps", amigos: "friends", juegan: "play", "béisbol": "baseball" },
    questions: [{ q: "¿Cuántas pelotas hay en la página tres?", en: "How many balls on page three?", options: ["3️⃣", "1️⃣", "5️⃣"], answer: "3️⃣" }, { q: "¿Qué trae Robo?", en: "What does Robo bring?", options: ["🧢", "🍦", "🎈"], answer: "🧢" }, { q: "¿Qué juegan los amigos?", en: "What do the friends play?", options: ["⚾", "⚽", "🏀"], answer: "⚾" }] },
  { id: "gran-juego", level: "k5", min: 20, title: "El gran juego", title_en: "The big game",
    pages: [SP("Hoy es el gran juego.", "Today is the big game.", "field", ["boy"]), SP("El niño está nervioso.", "The boy is nervous.", "field", ["boy"]), SP("Mamá dice: «¡Tú puedes!»", "Mom says: \"You can do it!\"", "field", ["boy", "mom"]), SP("El niño batea… ¡Jonrón!", "The boy bats… Home run!", "field", ["boy"]), SP("El niño está muy contento.", "The boy is very happy.", "field", ["boy", "mom"])],
    words: { hoy: "today", gran: "big", juego: "game", "niño": "boy", nervioso: "nervous", "tú": "you", puedes: "can", muy: "very", contento: "happy" },
    questions: [{ q: "¿Cómo está el niño al principio?", en: "How is the boy at the start?", options: ["😟", "😴", "😡"], answer: "😟" }, { q: "¿Quién dice «¡Tú puedes!»?", en: "Who says \"You can do it!\"?", options: ["👩", "🐶", "🤖"], answer: "👩" }, { q: "¿Qué pasa al final?", en: "What happens at the end?", options: ["⚾", "🍕", "🛏️"], answer: "⚾" }] },
  // ---- the girls (and Papá can read them too) ----
  { id: "primera-clase", level: "kids", min: 1, title: "La primera clase de ballet", title_en: "The first ballet class",
    pages: [SP("Sofía tiene clase de ballet hoy.", "Sofía has ballet class today.", "studio", ["girl"]), SP("Ella busca sus zapatillas rosas.", "She looks for her pink ballet shoes.", "bedroom", ["girl"]), SP("¿Dónde están? ¡Aquí, debajo de la cama!", "Where are they? Here, under the bed!", "bedroom", ["girl"]), SP("En la clase, la maestra dice: «Uno, dos, tres, ¡arriba!»", "In class, the teacher says: \"One, two, three, up!\"", "studio", ["girl", "lady"]), SP("Sofía baila y sonríe.", "Sofía dances and smiles.", "studio", ["girl"]), SP("Después de la clase, Sofía dice: «¡Me encanta el ballet!»", "After class, Sofía says: \"I love ballet!\"", "studio", ["girl"])],
    words: { busca: "looks for", zapatillas: "ballet shoes", rosas: "pink", "dónde": "where", debajo: "under", cama: "bed", maestra: "teacher", arriba: "up", baila: "dances", "sonríe": "smiles", "después": "after", encanta: "love (me encanta = I love)" },
    questions: [{ q: "¿Qué busca Sofía?", options: ["Sus zapatillas", "Su libro", "Su perro"], answer: "Sus zapatillas" }, { q: "¿Dónde están las zapatillas?", options: ["Debajo de la cama", "En la cocina", "En la escuela"], answer: "Debajo de la cama" }, { q: "¿Qué le encanta a Sofía?", options: ["El ballet", "El fútbol", "La pizza"], answer: "El ballet" }] },
  { id: "ensayo", level: "kids", min: 15, title: "El ensayo", title_en: "The rehearsal",
    pages: [SP("Hoy hay ensayo en el teatro.", "Today there is a rehearsal at the theater.", "stage", []), SP("Ana es la protagonista de la obra.", "Ana is the lead in the play.", "stage", ["girl"]), SP("Pero Ana no recuerda su línea.", "But Ana doesn't remember her line.", "stage", ["girl"]), SP("Su amigo Leo le dice: «Respira y escucha.»", "Her friend Leo tells her: \"Breathe and listen.\"", "stage", ["girl", "friend"]), SP("Ana respira, escucha la música y recuerda.", "Ana breathes, listens to the music and remembers.", "stage", ["girl"]), SP("Todos aplauden. ¡Bravo, Ana!", "Everyone claps. Bravo, Ana!", "stage", ["girl", "friend"])],
    words: { ensayo: "rehearsal", teatro: "theater", protagonista: "lead role", obra: "play", recuerda: "remembers", "línea": "line", respira: "breathe", escucha: "listen", "música": "music", todos: "everyone", aplauden: "clap" },
    questions: [{ q: "¿Dónde es el ensayo?", options: ["En el teatro", "En el parque", "En la casa"], answer: "En el teatro" }, { q: "¿Qué no recuerda Ana?", options: ["Su línea", "Su nombre", "Su casa"], answer: "Su línea" }, { q: "¿Qué hacen todos al final?", options: ["Aplauden", "Duermen", "Comen"], answer: "Aplauden" }] },
  { id: "recital", level: "kids", min: 25, title: "El recital de piano", title_en: "The piano recital",
    pages: [SP("Mañana es el recital de piano de Lucía.", "Tomorrow is Lucía's piano recital.", "piano", ["girl"]), SP("Lucía practica la canción todos los días.", "Lucía practices the song every day.", "piano", ["girl"]), SP("Hoy está un poco nerviosa.", "Today she is a little nervous.", "piano", ["girl"]), SP("Su papá le dice: «Toca despacio, como en casa.»", "Her dad tells her: \"Play slowly, like at home.\"", "piano", ["girl", "dad"]), SP("Lucía toca la canción. ¡Suena muy bonita!", "Lucía plays the song. It sounds very pretty!", "stage", ["girl"]), SP("Al final, Lucía hace una reverencia.", "At the end, Lucía takes a bow.", "stage", ["girl"])],
    words: { "mañana": "tomorrow", recital: "recital", practica: "practices", "canción": "song", "días": "days", "poco": "little", nerviosa: "nervous", toca: "play / plays", despacio: "slowly", suena: "sounds", bonita: "pretty", reverencia: "bow" },
    questions: [{ q: "¿Qué instrumento toca Lucía?", options: ["El piano", "La guitarra", "El violín"], answer: "El piano" }, { q: "¿Cómo está Lucía hoy?", options: ["Un poco nerviosa", "Muy enojada", "Muy cansada"], answer: "Un poco nerviosa" }, { q: "¿Qué hace Lucía al final?", options: ["Una reverencia", "Un pastel", "Una llamada"], answer: "Una reverencia" }] },
  { id: "dueto", level: "kids", min: 40, title: "Dos hermanas, un dueto", title_en: "Two sisters, one duet",
    pages: [SP("Elena y Clara son hermanas.", "Elena and Clara are sisters.", "piano", ["girl", "girl2"]), SP("Elena toca el piano y Clara canta.", "Elena plays the piano and Clara sings.", "piano", ["girl", "girl2"]), SP("A veces no están de acuerdo.", "Sometimes they don't agree.", "piano", ["girl", "girl2"]), SP("Elena quiere una canción rápida. Clara quiere una canción lenta.", "Elena wants a fast song. Clara wants a slow song.", "piano", ["girl", "girl2"]), SP("Entonces tocan una parte lenta y una parte rápida.", "So they play a slow part and a fast part.", "piano", ["girl", "girl2"]), SP("¡Es su mejor dueto!", "It's their best duet!", "stage", ["girl", "girl2"])],
    words: { hermanas: "sisters", canta: "sings", veces: "times (a veces = sometimes)", acuerdo: "agreement (de acuerdo = agree)", quiere: "wants", "rápida": "fast", lenta: "slow", entonces: "so / then", parte: "part", mejor: "best", dueto: "duet" },
    questions: [{ q: "¿Qué hace Clara?", options: ["Canta", "Baila", "Cocina"], answer: "Canta" }, { q: "¿Qué canción quiere Elena?", options: ["Una canción rápida", "Una canción lenta", "Una canción triste"], answer: "Una canción rápida" }, { q: "¿Cómo es el dueto al final?", options: ["Su mejor dueto", "Un desastre", "Muy corto"], answer: "Su mejor dueto" }] },
  { id: "vestuario", level: "kids", min: 55, title: "El vestuario", title_en: "The costumes",
    pages: [SP("Ayer fuimos al teatro para probarnos el vestuario.", "Yesterday we went to the theater to try on the costumes.", "stage", ["girl", "girl2"]), SP("Mi vestido es azul y tiene estrellas.", "My dress is blue and has stars.", "stage", ["girl"]), SP("El vestido de mi hermana es demasiado grande.", "My sister's dress is too big.", "stage", ["girl2"]), SP("La señora del vestuario lo arregla con alfileres.", "The costume lady fixes it with pins.", "stage", ["girl2", "lady"]), SP("Ahora los dos vestidos nos quedan perfectos.", "Now both dresses fit us perfectly.", "stage", ["girl", "girl2"]), SP("¡Estamos listas para el estreno!", "We're ready for opening night!", "stage", ["girl", "girl2"])],
    words: { ayer: "yesterday", fuimos: "we went", probarnos: "to try on", vestuario: "costumes", vestido: "dress", azul: "blue", estrellas: "stars", demasiado: "too", grande: "big", "señora": "lady", arregla: "fixes", alfileres: "pins", quedan: "fit", listas: "ready", estreno: "opening night" },
    questions: [{ q: "¿De qué color es el vestido?", options: ["Azul", "Rojo", "Verde"], answer: "Azul" }, { q: "¿Qué problema tiene el vestido de la hermana?", options: ["Es demasiado grande", "Está roto", "Es negro"], answer: "Es demasiado grande" }, { q: "¿Para qué están listas?", options: ["Para el estreno", "Para la escuela", "Para dormir"], answer: "Para el estreno" }] },
  // ---- the whole family ----
  { id: "mercado", level: "all", min: 18, title: "En el mercado", title_en: "At the market",
    pages: [SP("El sábado, la familia va al mercado.", "On Saturday, the family goes to the market.", "market", ["dad", "girl", "boy"]), SP("Papá quiere tomates y cebollas.", "Dad wants tomatoes and onions.", "market", ["dad"]), SP("«¿Cuánto cuestan los tomates?», pregunta Papá.", "\"How much are the tomatoes?\" Dad asks.", "market", ["dad", "lady"]), SP("«Veinte pesos el kilo», dice la señora.", "\"Twenty pesos a kilo,\" says the lady.", "market", ["lady"]), SP("Los niños quieren mangos. ¡Están muy dulces!", "The kids want mangoes. They are very sweet!", "market", ["girl", "boy"]), SP("Papá paga y dice: «Muchas gracias. ¡Hasta luego!»", "Dad pays and says: \"Thank you very much. See you later!\"", "market", ["dad", "lady"])],
    words: { "sábado": "Saturday", mercado: "market", tomates: "tomatoes", cebollas: "onions", cuestan: "cost", pregunta: "asks", veinte: "twenty", kilo: "kilo", mangos: "mangoes", dulces: "sweet", paga: "pays" },
    questions: [{ q: "¿Cuándo van al mercado?", options: ["El sábado", "El lunes", "El viernes"], answer: "El sábado" }, { q: "¿Cuánto cuestan los tomates?", options: ["Veinte pesos el kilo", "Diez pesos el kilo", "Cien pesos el kilo"], answer: "Veinte pesos el kilo" }, { q: "¿Qué quieren los niños?", options: ["Mangos", "Tomates", "Pan"], answer: "Mangos" }] },
  { id: "cena", level: "all", min: 36, title: "La cena en familia", title_en: "Family dinner",
    pages: [SP("Son las siete. Es hora de cenar.", "It's seven o'clock. It's time for dinner.", "kitchen", []), SP("Mamá prepara sopa y Papá pone la mesa.", "Mom makes soup and Dad sets the table.", "kitchen", ["mom", "dad"]), SP("Los niños se lavan las manos.", "The kids wash their hands.", "kitchen", ["girl", "boy"]), SP("Todos se sientan y dicen: «¡Buen provecho!»", "Everyone sits down and says: \"Enjoy your meal!\"", "kitchen", ["mom", "dad", "girl", "boy"]), SP("Hablan de su día en español.", "They talk about their day in Spanish.", "kitchen", ["mom", "dad", "girl", "boy"]), SP("Después, todos ayudan a limpiar.", "Afterwards, everyone helps clean up.", "kitchen", ["mom", "girl", "boy"])],
    words: { siete: "seven", hora: "time / hour", cenar: "to have dinner", prepara: "makes", sopa: "soup", pone: "sets / puts", mesa: "table", lavan: "wash (se lavan = wash themselves)", manos: "hands", sientan: "sit", provecho: "enjoy (buen provecho)", hablan: "talk", ayudan: "help", limpiar: "to clean" },
    questions: [{ q: "¿A qué hora cenan?", options: ["A las siete", "A las tres", "A las diez"], answer: "A las siete" }, { q: "¿Qué prepara Mamá?", options: ["Sopa", "Pizza", "Tacos"], answer: "Sopa" }, { q: "¿Qué dicen antes de comer?", options: ["¡Buen provecho!", "¡Buenas noches!", "¡Feliz cumpleaños!"], answer: "¡Buen provecho!" }] },
  { id: "lluvia", level: "all", min: 60, title: "Un día de lluvia", title_en: "A rainy day",
    pages: [SP("Hoy llueve mucho. No podemos ir al parque.", "It's raining a lot today. We can't go to the park.", "rain", ["girl", "boy"]), SP("Mi hermano está aburrido.", "My brother is bored.", "rain", ["boy"]), SP("Entonces hacemos un fuerte con almohadas.", "So we make a fort with pillows.", "bedroom", ["girl", "boy"]), SP("Leemos un cuento con una linterna.", "We read a story with a flashlight.", "bedroom", ["girl", "boy"]), SP("Por la tarde, sale el sol y hay un arcoíris.", "In the afternoon, the sun comes out and there is a rainbow.", "park", ["girl", "boy"]), SP("¡Fue un día muy divertido!", "It was a very fun day!", "park", ["girl", "boy", "dog"])],
    words: { llueve: "it rains", podemos: "we can", parque: "park", hermano: "brother", aburrido: "bored", hacemos: "we make", fuerte: "fort", almohadas: "pillows", leemos: "we read", cuento: "story", linterna: "flashlight", tarde: "afternoon", sale: "comes out", "arcoíris": "rainbow", divertido: "fun" },
    questions: [{ q: "¿Qué tiempo hace hoy?", options: ["Llueve", "Hace sol", "Nieva"], answer: "Llueve" }, { q: "¿Qué hacen con almohadas?", options: ["Un fuerte", "Una pizza", "Un dibujo"], answer: "Un fuerte" }, { q: "¿Qué hay por la tarde?", options: ["Un arcoíris", "Una tormenta", "Nieve"], answer: "Un arcoíris" }] },

  // ---- v14: more stories for Liam ----
  { id: "hola-robo", level: "k5", min: 2, title: "¡Hola, Robo!", title_en: "Hi, Robo!",
    pages: [SP("Robo dice: «¡Hola!»", "Robo says: \"Hi!\"", "workshop", ["robo"]), SP("Rex dice: «¡Hola, Robo!»", "Rex says: \"Hi, Robo!\"", "workshop", ["robo", "dino"]), SP("«¿Cómo estás?», dice Robo.", "\"How are you?\" says Robo.", "workshop", ["robo", "dino"]), SP("«¡Muy bien, gracias!»", "\"Very well, thank you!\"", "workshop", ["dino"]), SP("Robo y Rex son amigos.", "Robo and Rex are friends.", "park", ["robo", "dino"])],
    words: { dice: "says", "cómo": "how", "estás": "are you", muy: "very", bien: "well", gracias: "thank you", son: "are", amigos: "friends" },
    questions: [{ q: "¿Qué dice Robo?", en: "What does Robo say?", options: ["👋", "😴", "🍎"], answer: "👋" }, { q: "¿Cómo está Rex?", en: "How is Rex?", options: ["😄", "😢", "😠"], answer: "😄" }, { q: "¿Son amigos?", en: "Are they friends?", options: ["👍", "👎", "❓"], answer: "👍" }] },
  { id: "gato-azul", level: "k5", min: 7, title: "El gato y la pelota", title_en: "The cat and the ball",
    pages: [SP("Mira, un gato.", "Look, a cat.", "park", ["cat"]), SP("El gato ve una pelota.", "The cat sees a ball.", "park", ["cat"]), SP("La pelota es roja.", "The ball is red.", "park", ["cat"]), SP("El gato corre y corre.", "The cat runs and runs.", "park", ["cat"]), SP("¡El gato tiene la pelota!", "The cat has the ball!", "park", ["cat", "boy"])],
    words: { mira: "look", gato: "cat", ve: "sees", pelota: "ball", roja: "red", corre: "runs", tiene: "has" },
    questions: [{ q: "¿Qué animal es?", en: "What animal is it?", options: ["🐱", "🐶", "🐮"], answer: "🐱" }, { q: "¿De qué color es la pelota?", en: "What color is the ball?", options: ["🔴", "🔵", "🟡"], answer: "🔴" }, { q: "¿Qué hace el gato?", en: "What does the cat do?", options: ["🏃", "😴", "🍕"], answer: "🏃" }] },
  { id: "familia-liam", level: "k5", min: 13, title: "Mi familia", title_en: "My family",
    pages: [SP("Esta es mi familia.", "This is my family.", "kitchen", ["mom", "dad", "boy"]), SP("Mi mamá es muy bonita.", "My mom is very pretty.", "kitchen", ["mom"]), SP("Mi papá es alto y fuerte.", "My dad is tall and strong.", "kitchen", ["dad"]), SP("Tengo dos hermanas.", "I have two sisters.", "kitchen", ["girl", "girl2"]), SP("¡Yo soy el más pequeño!", "I'm the littlest!", "kitchen", ["boy"])],
    words: { esta: "this", familia: "family", bonita: "pretty", alto: "tall", fuerte: "strong", tengo: "I have", hermanas: "sisters", "pequeño": "little" },
    questions: [{ q: "¿Cómo es papá?", en: "What is Dad like?", options: ["💪", "😴", "🐢"], answer: "💪" }, { q: "¿Cuántas hermanas?", en: "How many sisters?", options: ["2️⃣", "1️⃣", "3️⃣"], answer: "2️⃣" }, { q: "¿Quién es el más pequeño?", en: "Who is the littlest?", options: ["👦", "👨", "👩"], answer: "👦" }] },
  { id: "rex-hambre", level: "k5", min: 17, title: "Rex tiene hambre", title_en: "Rex is hungry",
    pages: [SP("Rex tiene hambre.", "Rex is hungry.", "kitchen", ["dino"]), SP("¿Quiere pan? No.", "Does he want bread? No.", "kitchen", ["dino"]), SP("¿Quiere leche? No.", "Does he want milk? No.", "kitchen", ["dino"]), SP("¿Quiere una manzana? ¡Sí!", "Does he want an apple? Yes!", "kitchen", ["dino"]), SP("Ñam, ñam. ¡Qué rico!", "Yum, yum. So tasty!", "kitchen", ["dino", "robo"])],
    words: { hambre: "hunger", quiere: "wants", pan: "bread", leche: "milk", manzana: "apple", "qué": "how", rico: "tasty" },
    questions: [{ q: "¿Cómo está Rex?", en: "How is Rex?", options: ["🍽️", "😴", "🥶"], answer: "🍽️" }, { q: "¿Qué quiere Rex?", en: "What does Rex want?", options: ["🍎", "🍞", "🥛"], answer: "🍎" }, { q: "¿Le gusta?", en: "Does he like it?", options: ["😋", "🤢", "😢"], answer: "😋" }] },
  { id: "noche-estrellas", level: "k5", min: 24, title: "Buenas noches, estrellas", title_en: "Good night, stars",
    pages: [SP("Es de noche.", "It's nighttime.", "night", ["boy"]), SP("Hay una luna grande.", "There is a big moon.", "night", ["boy"]), SP("Hay muchas estrellas.", "There are many stars.", "night", ["boy"]), SP("Mamá dice: «Buenas noches.»", "Mom says: \"Good night.\"", "bedroom", ["mom", "boy"]), SP("El niño duerme. Shhh.", "The boy sleeps. Shhh.", "bedroom", ["boy"])],
    words: { noche: "night", hay: "there is / are", luna: "moon", grande: "big", muchas: "many", estrellas: "stars", duerme: "sleeps" },
    questions: [{ q: "¿Qué hay en el cielo?", en: "What is in the sky?", options: ["🌙", "☀️", "🌈"], answer: "🌙" }, { q: "¿Hay estrellas?", en: "Are there stars?", options: ["⭐", "🍎", "🚗"], answer: "⭐" }, { q: "¿Qué hace el niño?", en: "What does the boy do?", options: ["😴", "🏃", "🎹"], answer: "😴" }] },
  { id: "zoo-liam", level: "k5", min: 30, title: "En el zoológico", title_en: "At the zoo",
    pages: [SP("Hoy vamos al zoológico.", "Today we go to the zoo.", "zoo", ["dad", "boy"]), SP("Mira, un león. ¡Es grande!", "Look, a lion. It's big!", "zoo", ["boy"]), SP("Mira, un mono. ¡Es chistoso!", "Look, a monkey. It's funny!", "zoo", ["boy"]), SP("Mira, una tortuga. Es muy lenta.", "Look, a turtle. It's very slow.", "zoo", ["boy"]), SP("¡Me encantan los animales!", "I love animals!", "zoo", ["dad", "boy"])],
    words: { vamos: "we go", "zoológico": "zoo", "león": "lion", mono: "monkey", chistoso: "funny", tortuga: "turtle", lenta: "slow", encantan: "love", animales: "animals" },
    questions: [{ q: "¿Qué animal es grande?", en: "Which animal is big?", options: ["🦁", "🐢", "🐒"], answer: "🦁" }, { q: "¿Qué animal es lento?", en: "Which animal is slow?", options: ["🐢", "🦁", "🐒"], answer: "🐢" }, { q: "¿Le gustan los animales?", en: "Does he like animals?", options: ["😍", "😡", "😴"], answer: "😍" }] },
  { id: "nieve", level: "k5", min: 36, title: "¡Nieve!", title_en: "Snow!",
    pages: [SP("Hace mucho frío.", "It's very cold.", "snow", ["boy"]), SP("¡Mira! Nieva.", "Look! It's snowing.", "snow", ["boy"]), SP("El niño se pone la chamarra.", "The boy puts on his jacket.", "snow", ["boy"]), SP("Las hermanas hacen un muñeco de nieve.", "The sisters make a snowman.", "snow", ["girl", "girl2"]), SP("¡Qué divertido!", "How fun!", "snow", ["girl", "boy", "girl2"])],
    words: { hace: "it is (weather)", "frío": "cold", nieva: "it snows", pone: "puts on", chamarra: "jacket", hacen: "make", "muñeco": "figure (muñeco de nieve = snowman)", nieve: "snow", divertido: "fun" },
    questions: [{ q: "¿Hace frío o calor?", en: "Is it cold or hot?", options: ["🥶", "🥵", "🌈"], answer: "🥶" }, { q: "¿Qué se pone el niño?", en: "What does the boy put on?", options: ["🧥", "🩳", "👒"], answer: "🧥" }, { q: "¿Qué hacen las hermanas?", en: "What do the sisters make?", options: ["⛄", "🎂", "🚗"], answer: "⛄" }] },
  { id: "robo-ayuda", level: "k5", min: 43, title: "Robo ayuda en casa", title_en: "Robo helps at home",
    pages: [SP("La casa está sucia.", "The house is dirty.", "kitchen", ["robo"]), SP("Robo barre el piso.", "Robo sweeps the floor.", "kitchen", ["robo"]), SP("Robo lava los platos.", "Robo washes the dishes.", "kitchen", ["robo"]), SP("Robo hace la cama.", "Robo makes the bed.", "bedroom", ["robo"]), SP("Mamá dice: «¡Gracias, Robo!»", "Mom says: \"Thank you, Robo!\"", "kitchen", ["mom", "robo"])],
    words: { sucia: "dirty", barre: "sweeps", piso: "floor", lava: "washes", platos: "dishes", hace: "makes", cama: "bed" },
    questions: [{ q: "¿Cómo está la casa?", en: "How is the house?", options: ["🤢", "✨", "🌙"], answer: "🤢" }, { q: "¿Qué lava Robo?", en: "What does Robo wash?", options: ["🍽️", "🚗", "🐶"], answer: "🍽️" }, { q: "¿Quién dice gracias?", en: "Who says thank you?", options: ["👩", "🦖", "🐱"], answer: "👩" }] },
  { id: "doctor-rex", level: "k5", min: 50, title: "Rex va al doctor", title_en: "Rex goes to the doctor",
    pages: [SP("¡Ay! Rex tiene una pata mala.", "Ouch! Rex has a sore foot.", "park", ["dino"]), SP("Rex va al doctor.", "Rex goes to the doctor.", "school", ["dino", "lady"]), SP("La doctora mira la pata.", "The doctor looks at the foot.", "school", ["dino", "lady"]), SP("«Descansa, Rex», dice ella.", "\"Rest, Rex,\" she says.", "school", ["dino", "lady"]), SP("Ahora Rex está mejor. ¡A jugar!", "Now Rex is better. Let's play!", "field", ["dino", "boy"])],
    words: { mala: "bad / sore", pata: "paw / foot (animal)", doctor: "doctor", doctora: "doctor (woman)", mira: "looks at", descansa: "rest", mejor: "better", jugar: "to play" },
    questions: [{ q: "¿Qué le duele a Rex?", en: "What hurts Rex?", options: ["🦶", "👀", "👂"], answer: "🦶" }, { q: "¿A dónde va Rex?", en: "Where does Rex go?", options: ["🩺", "🏖️", "🍦"], answer: "🩺" }, { q: "¿Cómo está al final?", en: "How is he at the end?", options: ["😄", "😢", "🤒"], answer: "😄" }] },
  { id: "cumple-liam", level: "k5", min: 58, title: "¡Feliz cumpleaños!", title_en: "Happy birthday!",
    pages: [SP("Hoy es el cumpleaños de Rex.", "Today is Rex's birthday.", "kitchen", ["dino"]), SP("Hay globos y un pastel.", "There are balloons and a cake.", "kitchen", ["dino"]), SP("Robo trae un regalo.", "Robo brings a gift.", "kitchen", ["robo", "dino"]), SP("Todos cantan: «¡Feliz cumpleaños!»", "Everyone sings: \"Happy birthday!\"", "kitchen", ["robo", "dino", "boy"]), SP("Rex sopla las velas. ¡Fuuu!", "Rex blows out the candles. Whoosh!", "kitchen", ["dino"])],
    words: { "cumpleaños": "birthday", globos: "balloons", pastel: "cake", trae: "brings", regalo: "gift", cantan: "sing", sopla: "blows", velas: "candles" },
    questions: [{ q: "¿Qué hay en la fiesta?", en: "What is at the party?", options: ["🎈", "🚒", "🐟"], answer: "🎈" }, { q: "¿Qué trae Robo?", en: "What does Robo bring?", options: ["🎁", "🍎", "⚽"], answer: "🎁" }, { q: "¿Qué sopla Rex?", en: "What does Rex blow out?", options: ["🕯️", "🎈", "🌙"], answer: "🕯️" }] },
  { id: "carrera", level: "k5", min: 66, title: "La carrera", title_en: "The race",
    pages: [SP("El conejo y la tortuga hacen una carrera.", "The rabbit and the turtle have a race.", "park", ["e:🐰", "e:🐢"]), SP("El conejo es muy rápido.", "The rabbit is very fast.", "park", ["e:🐰"]), SP("La tortuga es muy lenta.", "The turtle is very slow.", "park", ["e:🐢"]), SP("El conejo duerme debajo de un árbol.", "The rabbit sleeps under a tree.", "park", ["e:🐰"]), SP("¡La tortuga gana!", "The turtle wins!", "park", ["e:🐢", "boy"])],
    words: { conejo: "rabbit", tortuga: "turtle", carrera: "race", "rápido": "fast", lenta: "slow", duerme: "sleeps", debajo: "under", "árbol": "tree", gana: "wins" },
    questions: [{ q: "¿Quién es rápido?", en: "Who is fast?", options: ["🐰", "🐢", "🐘"], answer: "🐰" }, { q: "¿Qué hace el conejo?", en: "What does the rabbit do?", options: ["😴", "🍕", "🎹"], answer: "😴" }, { q: "¿Quién gana?", en: "Who wins?", options: ["🐢", "🐰", "🦁"], answer: "🐢" }] },
  { id: "galletas-liam", level: "k5", min: 75, title: "Galletas con Mamá", title_en: "Cookies with Mom",
    pages: [SP("Mamá y yo hacemos galletas.", "Mom and I make cookies.", "kitchen", ["mom", "boy"]), SP("Mamá dice: «Lávate las manos.»", "Mom says: \"Wash your hands.\"", "kitchen", ["mom", "boy"]), SP("Yo mezclo. Mezclo y mezclo.", "I mix. I mix and mix.", "kitchen", ["boy"]), SP("«¡No toques el horno!»", "\"Don't touch the oven!\"", "kitchen", ["mom"]), SP("Las galletas están listas. ¡Qué ricas!", "The cookies are ready. So tasty!", "kitchen", ["mom", "boy"])],
    words: { hacemos: "we make", galletas: "cookies", "lávate": "wash", manos: "hands", mezclo: "I mix", toques: "touch", horno: "oven", listas: "ready", ricas: "tasty" },
    questions: [{ q: "¿Qué hacen?", en: "What do they make?", options: ["🍪", "🍕", "🌮"], answer: "🍪" }, { q: "¿Qué se lava el niño?", en: "What does the boy wash?", options: ["✋", "🦶", "🚗"], answer: "✋" }, { q: "¿Qué no toca?", en: "What doesn't he touch?", options: ["🔥", "🥛", "🍎"], answer: "🔥" }] },
  { id: "equipo-liam", level: "k5", min: 85, title: "Mi equipo", title_en: "My team",
    pages: [SP("Tengo un equipo de béisbol.", "I have a baseball team.", "field", ["boy"]), SP("Mi gorra es roja.", "My cap is red.", "field", ["boy"]), SP("Papá dice: «¡Corre, corre!»", "Dad says: \"Run, run!\"", "field", ["dad", "boy"]), SP("Llego a la base. ¡Safe!", "I get to the base. Safe!", "field", ["boy"]), SP("Mi equipo gana. ¡Somos campeones!", "My team wins. We are champions!", "field", ["boy", "friend"])],
    words: { equipo: "team", gorra: "cap", roja: "red", corre: "run", llego: "I arrive", base: "base", gana: "wins", somos: "we are", campeones: "champions" },
    questions: [{ q: "¿De qué color es la gorra?", en: "What color is the cap?", options: ["🔴", "🔵", "🟢"], answer: "🔴" }, { q: "¿Qué dice papá?", en: "What does Dad say?", options: ["🏃", "😴", "🍽️"], answer: "🏃" }, { q: "¿Qué pasa al final?", en: "What happens at the end?", options: ["🏆", "😢", "❓"], answer: "🏆" }] },
  { id: "jardin", level: "k5", min: 95, title: "Las flores del jardín", title_en: "The garden flowers",
    pages: [SP("En el jardín hay flores.", "In the garden there are flowers.", "garden", ["girl"]), SP("Hay flores rojas y amarillas.", "There are red and yellow flowers.", "garden", ["girl"]), SP("Un pájaro canta en el árbol.", "A bird sings in the tree.", "garden", ["e:🐦"]), SP("Yo riego las plantas.", "I water the plants.", "garden", ["boy"]), SP("¡El jardín está muy bonito!", "The garden is very pretty!", "garden", ["girl", "boy"])],
    words: { "jardín": "garden", flores: "flowers", rojas: "red", amarillas: "yellow", "pájaro": "bird", canta: "sings", riego: "I water", plantas: "plants", bonito: "pretty" },
    questions: [{ q: "¿Qué hay en el jardín?", en: "What is in the garden?", options: ["🌸", "🚗", "🍕"], answer: "🌸" }, { q: "¿Quién canta?", en: "Who sings?", options: ["🐦", "🐶", "🐢"], answer: "🐦" }, { q: "¿Qué hace el niño?", en: "What does the boy do?", options: ["🪴", "⚾", "🎹"], answer: "🪴" }] },
  { id: "robo-perdido", level: "k5", min: 105, title: "¿Dónde está Robo?", title_en: "Where is Robo?",
    pages: [SP("¿Dónde está Robo?", "Where is Robo?", "bedroom", ["boy"]), SP("¿Está debajo de la cama? No.", "Is he under the bed? No.", "bedroom", ["boy"]), SP("¿Está en la cocina? No.", "Is he in the kitchen? No.", "kitchen", ["boy"]), SP("¿Está en el jardín? ¡Sí!", "Is he in the garden? Yes!", "garden", ["boy", "robo"]), SP("Robo está con las flores. ¡Te encontré!", "Robo is with the flowers. I found you!", "garden", ["boy", "robo"])],
    words: { "dónde": "where", "está": "is", debajo: "under", cama: "bed", cocina: "kitchen", "jardín": "garden", flores: "flowers", "encontré": "I found" },
    questions: [{ q: "¿Está debajo de la cama?", en: "Is he under the bed?", options: ["👎", "👍", "🤷"], answer: "👎" }, { q: "¿Dónde está Robo?", en: "Where is Robo?", options: ["🌸", "🛏️", "🍳"], answer: "🌸" }, { q: "¿Cómo está el niño al final?", en: "How is the boy at the end?", options: ["😄", "😢", "😠"], answer: "😄" }] },
  { id: "gran-final", level: "k5", min: 115, title: "Liam habla español", title_en: "Liam speaks Spanish",
    pages: [SP("El niño habla español.", "The boy speaks Spanish.", "kitchen", ["boy"]), SP("Dice: «Buenos días, Mamá.»", "He says: \"Good morning, Mom.\"", "kitchen", ["boy", "mom"]), SP("Dice: «Quiero agua, por favor.»", "He says: \"I want water, please.\"", "kitchen", ["boy"]), SP("Dice: «Me encanta el béisbol.»", "He says: \"I love baseball.\"", "field", ["boy"]), SP("Mamá dice: «¡Estoy muy orgullosa de ti!»", "Mom says: \"I'm very proud of you!\"", "kitchen", ["mom", "boy"])],
    words: { habla: "speaks", "español": "Spanish", quiero: "I want", agua: "water", encanta: "love", orgullosa: "proud" },
    questions: [{ q: "¿Qué habla el niño?", en: "What does the boy speak?", options: ["🗣️", "😴", "🎹"], answer: "🗣️" }, { q: "¿Qué quiere?", en: "What does he want?", options: ["💧", "🍕", "🎈"], answer: "💧" }, { q: "¿Cómo está Mamá?", en: "How is Mom?", options: ["🥰", "😠", "😴"], answer: "🥰" }] },
  // ---- v14: more stories for the girls (Papá can read them too) ----
  { id: "nueva-amiga", level: "kids", min: 5, title: "Una amiga nueva", title_en: "A new friend",
    pages: [SP("Hay una niña nueva en la clase.", "There is a new girl in the class.", "school", ["girl2"]), SP("Se llama Valentina. Es tímida.", "Her name is Valentina. She is shy.", "school", ["girl2"]), SP("Ana dice: «¡Hola! Me llamo Ana. ¿Cómo estás?»", "Ana says: \"Hi! My name is Ana. How are you?\"", "school", ["girl", "girl2"]), SP("Valentina sonríe: «Bien, gracias. Mucho gusto.»", "Valentina smiles: \"Fine, thanks. Nice to meet you.\"", "school", ["girl", "girl2"]), SP("Ahora son amigas.", "Now they are friends.", "park", ["girl", "girl2"])],
    words: { nueva: "new", "niña": "girl", clase: "class", "tímida": "shy", "sonríe": "smiles", gusto: "pleasure (mucho gusto = nice to meet you)", amigas: "friends" },
    questions: [{ q: "¿Cómo se llama la niña nueva?", options: ["Valentina", "Ana", "Sofía"], answer: "Valentina" }, { q: "¿Cómo es Valentina al principio?", options: ["Tímida", "Enojada", "Cansada"], answer: "Tímida" }, { q: "¿Qué son al final?", options: ["Amigas", "Hermanas", "Maestras"], answer: "Amigas" }] },
  { id: "perrito", level: "kids", min: 9, title: "El perrito perdido", title_en: "The lost puppy",
    pages: [SP("Un perrito está solo en el parque.", "A puppy is alone in the park.", "park", ["dog"]), SP("Lucía lo ve. «¿Estás perdido?»", "Lucía sees it. \"Are you lost?\"", "park", ["girl", "dog"]), SP("El perrito tiene un collar con un nombre: Toby.", "The puppy has a collar with a name: Toby.", "park", ["dog"]), SP("Una señora llega corriendo. «¡Toby! ¡Aquí estás!»", "A lady arrives running. \"Toby! Here you are!\"", "park", ["lady", "dog"]), SP("La señora dice: «Muchas gracias, niña.»", "The lady says: \"Thank you very much, girl.\"", "park", ["lady", "girl"]), SP("Lucía está muy feliz.", "Lucía is very happy.", "park", ["girl"])],
    words: { perrito: "puppy", solo: "alone", perdido: "lost", collar: "collar", nombre: "name", "señora": "lady", corriendo: "running", "aquí": "here", feliz: "happy" },
    questions: [{ q: "¿Dónde está el perrito?", options: ["En el parque", "En la escuela", "En la cocina"], answer: "En el parque" }, { q: "¿Cómo se llama el perrito?", options: ["Toby", "Rex", "Leo"], answer: "Toby" }, { q: "¿Cómo está Lucía al final?", options: ["Muy feliz", "Muy triste", "Enferma"], answer: "Muy feliz" }] },
  { id: "dia-lluvioso", level: "kids", min: 21, title: "Un día de lluvia", title_en: "A rainy day",
    pages: [SP("Hoy llueve mucho. No podemos salir.", "Today it's raining a lot. We can't go out.", "rain", ["girl", "girl2"]), SP("Mi hermana y yo estamos aburridas.", "My sister and I are bored.", "rain", ["girl", "girl2"]), SP("Mamá tiene una idea: «¡Hagan una obra de teatro!»", "Mom has an idea: \"Put on a play!\"", "bedroom", ["mom", "girl"]), SP("Usamos sábanas para el escenario.", "We use sheets for the stage.", "bedroom", ["girl", "girl2"]), SP("Liam es el público. Aplaude mucho.", "Liam is the audience. He claps a lot.", "bedroom", ["boy"]), SP("¡Es el mejor día de lluvia!", "It's the best rainy day!", "bedroom", ["girl", "girl2", "boy"])],
    words: { llueve: "it rains", podemos: "we can", salir: "go out", aburridas: "bored", idea: "idea", hagan: "make (you all)", obra: "play (obra de teatro)", "sábanas": "sheets", escenario: "stage", "público": "audience", aplaude: "claps", mejor: "best" },
    questions: [{ q: "¿Qué tiempo hace?", options: ["Llueve", "Hace sol", "Nieva"], answer: "Llueve" }, { q: "¿Qué idea tiene Mamá?", options: ["Hacer una obra de teatro", "Ir al parque", "Dormir"], answer: "Hacer una obra de teatro" }, { q: "¿Qué hace Liam?", options: ["Aplaude", "Llora", "Canta"], answer: "Aplaude" }] },
  { id: "examen-piano", level: "kids", min: 29, title: "La lección difícil", title_en: "The hard lesson",
    pages: [SP("La maestra de piano me da una canción nueva.", "The piano teacher gives me a new song.", "piano", ["girl", "lady"]), SP("Es muy difícil. Tiene muchas notas.", "It's very hard. It has lots of notes.", "piano", ["girl"]), SP("El lunes toco mal. El martes toco un poco mejor.", "On Monday I play badly. On Tuesday I play a little better.", "piano", ["girl"]), SP("Practico quince minutos cada día.", "I practice fifteen minutes every day.", "piano", ["girl"]), SP("El viernes la toco sin errores.", "On Friday I play it with no mistakes.", "piano", ["girl"]), SP("La maestra dice: «¡Excelente trabajo!»", "The teacher says: \"Excellent work!\"", "piano", ["girl", "lady"])],
    words: { maestra: "teacher", "canción": "song", "difícil": "hard", notas: "notes", lunes: "Monday", martes: "Tuesday", mal: "badly", mejor: "better", practico: "I practice", quince: "fifteen", viernes: "Friday", errores: "mistakes" },
    questions: [{ q: "¿Cómo es la canción nueva?", options: ["Muy difícil", "Muy fácil", "Muy corta"], answer: "Muy difícil" }, { q: "¿Cuánto practica cada día?", options: ["Quince minutos", "Dos horas", "Un minuto"], answer: "Quince minutos" }, { q: "¿Qué día la toca sin errores?", options: ["El viernes", "El lunes", "El domingo"], answer: "El viernes" }] },
  { id: "cocina-abuela", level: "kids", min: 33, title: "La cocina de la abuela", title_en: "Grandma's kitchen",
    pages: [SP("Los domingos visitamos a la abuela.", "On Sundays we visit Grandma.", "kitchen", ["lady", "girl"]), SP("Ella hace arroz, frijoles y tortillas.", "She makes rice, beans and tortillas.", "kitchen", ["lady"]), SP("Yo la ayudo con las tortillas.", "I help her with the tortillas.", "kitchen", ["lady", "girl"]), SP("Mis tortillas no son redondas. ¡Son de muchas formas!", "My tortillas aren't round. They come in lots of shapes!", "kitchen", ["girl"]), SP("La abuela se ríe: «No importa. ¡Están deliciosas!»", "Grandma laughs: \"It doesn't matter. They're delicious!\"", "kitchen", ["lady", "girl"])],
    words: { domingos: "Sundays", visitamos: "we visit", abuela: "grandma", hace: "makes", frijoles: "beans", tortillas: "tortillas", ayudo: "I help", redondas: "round", formas: "shapes", "ríe": "laughs", importa: "matters", deliciosas: "delicious" },
    questions: [{ q: "¿Cuándo visitan a la abuela?", options: ["Los domingos", "Los lunes", "Nunca"], answer: "Los domingos" }, { q: "¿Con qué ayuda la niña?", options: ["Con las tortillas", "Con la sopa", "Con el pastel"], answer: "Con las tortillas" }, { q: "¿Cómo están las tortillas?", options: ["Deliciosas", "Frías", "Malas"], answer: "Deliciosas" }] },
  { id: "pajaro-herido", level: "kids", min: 45, title: "El pajarito", title_en: "The little bird",
    pages: [SP("Ayer encontramos un pajarito en el jardín.", "Yesterday we found a little bird in the garden.", "garden", ["girl", "girl2"]), SP("No podía volar. Tenía un ala lastimada.", "It couldn't fly. It had a hurt wing.", "garden", ["girl2", "e:🐦"]), SP("Papá hizo una casita con una caja.", "Dad made a little house from a box.", "garden", ["dad"]), SP("Le dimos agua y semillas.", "We gave it water and seeds.", "garden", ["girl", "girl2"]), SP("Tres días después, el pajarito voló.", "Three days later, the little bird flew.", "garden", ["e:🐦"]), SP("Estábamos tristes, pero también muy contentas.", "We were sad, but also very happy.", "garden", ["girl", "girl2"])],
    words: { encontramos: "we found", pajarito: "little bird", "podía": "could", volar: "fly", "tenía": "had", ala: "wing", lastimada: "hurt", hizo: "made", casita: "little house", caja: "box", dimos: "we gave", semillas: "seeds", "voló": "flew", "estábamos": "we were", contentas: "happy" },
    questions: [{ q: "¿Dónde encontraron el pajarito?", options: ["En el jardín", "En la escuela", "En el teatro"], answer: "En el jardín" }, { q: "¿Qué hizo Papá?", options: ["Una casita con una caja", "Un pastel", "Una llamada"], answer: "Una casita con una caja" }, { q: "¿Qué pasó después de tres días?", options: ["El pajarito voló", "El pajarito durmió", "Llovió"], answer: "El pajarito voló" }] },
  { id: "carta-maestra", level: "kids", min: 50, title: "Una carta para la maestra", title_en: "A letter for the teacher",
    pages: [SP("Es el último día de clase de la maestra Rosa.", "It's Teacher Rosa's last day of class.", "school", ["lady"]), SP("Elena quiere escribirle una carta.", "Elena wants to write her a letter.", "school", ["girl"]), SP("Escribe: «Querida maestra, gracias por su paciencia.»", "She writes: \"Dear teacher, thank you for your patience.\"", "school", ["girl"]), SP("«Usted me enseñó a leer en español.»", "\"You taught me to read in Spanish.\"", "school", ["girl"]), SP("La maestra lee la carta y llora un poquito.", "The teacher reads the letter and cries a little.", "school", ["lady"]), SP("«Gracias, Elena. Nunca te voy a olvidar.»", "\"Thank you, Elena. I will never forget you.\"", "school", ["lady", "girl"])],
    words: { "último": "last", carta: "letter", escribirle: "write to her", querida: "dear", paciencia: "patience", usted: "you (formal)", "enseñó": "taught", llora: "cries", poquito: "little bit", nunca: "never", olvidar: "forget" },
    questions: [{ q: "¿Qué escribe Elena?", options: ["Una carta", "Un libro", "Una canción"], answer: "Una carta" }, { q: "¿Qué le enseñó la maestra?", options: ["A leer en español", "A nadar", "A tocar el piano"], answer: "A leer en español" }, { q: "¿Qué hace la maestra al leer la carta?", options: ["Llora un poquito", "Se enoja", "Se duerme"], answer: "Llora un poquito" }] },
  { id: "festival", level: "kids", min: 62, title: "El festival de baile", title_en: "The dance festival",
    pages: [SP("El sábado fue el festival de baile.", "The dance festival was on Saturday.", "stage", ["girl", "girl2"]), SP("Había grupos de muchas escuelas.", "There were groups from many schools.", "stage", []), SP("Nuestro grupo bailó un baile folclórico.", "Our group danced a folk dance.", "stage", ["girl", "girl2"]), SP("Las faldas eran largas y de muchos colores.", "The skirts were long and very colorful.", "stage", ["girl"]), SP("Cuando terminamos, el público se levantó.", "When we finished, the audience stood up.", "stage", []), SP("¡Ganamos el segundo lugar!", "We won second place!", "stage", ["girl", "girl2"])],
    words: { festival: "festival", baile: "dance", grupos: "groups", "bailó": "danced", "folclórico": "folk", faldas: "skirts", "eran": "were", largas: "long", terminamos: "we finished", "público": "audience", "levantó": "stood up", ganamos: "we won", segundo: "second", lugar: "place" },
    questions: [{ q: "¿Qué bailó el grupo?", options: ["Un baile folclórico", "Ballet", "Hip hop"], answer: "Un baile folclórico" }, { q: "¿Cómo eran las faldas?", options: ["Largas y de muchos colores", "Cortas y negras", "Blancas"], answer: "Largas y de muchos colores" }, { q: "¿Qué lugar ganaron?", options: ["El segundo lugar", "El primer lugar", "Ninguno"], answer: "El segundo lugar" }] },
  { id: "hermanas-pelea", level: "kids", min: 68, title: "Lo siento", title_en: "I'm sorry",
    pages: [SP("Clara tomó el suéter favorito de Elena sin preguntar.", "Clara took Elena's favorite sweater without asking.", "bedroom", ["girl2"]), SP("Elena estaba muy enojada.", "Elena was very angry.", "bedroom", ["girl"]), SP("No se hablaron en toda la mañana.", "They didn't talk to each other all morning.", "bedroom", ["girl", "girl2"]), SP("En la tarde, Clara dijo: «Lo siento. Fue mi culpa.»", "In the afternoon, Clara said: \"I'm sorry. It was my fault.\"", "bedroom", ["girl2", "girl"]), SP("Elena respondió: «Está bien. La próxima vez, pregúntame.»", "Elena answered: \"It's okay. Next time, ask me.\"", "bedroom", ["girl", "girl2"]), SP("Las hermanas se abrazaron.", "The sisters hugged.", "bedroom", ["girl", "girl2"])],
    words: { "tomó": "took", "suéter": "sweater", favorito: "favorite", preguntar: "asking", enojada: "angry", hablaron: "talked", toda: "all", "dijo": "said", siento: "feel (lo siento = I'm sorry)", culpa: "fault", "respondió": "answered", "próxima": "next", "pregúntame": "ask me", abrazaron: "hugged" },
    questions: [{ q: "¿Qué tomó Clara?", options: ["El suéter de Elena", "El libro de Elena", "La gorra de Liam"], answer: "El suéter de Elena" }, { q: "¿Cómo estaba Elena?", options: ["Muy enojada", "Muy feliz", "Cansada"], answer: "Muy enojada" }, { q: "¿Qué hicieron al final?", options: ["Se abrazaron", "Se fueron", "Lloraron"], answer: "Se abrazaron" }] },
  { id: "zoo-noche", level: "kids", min: 78, title: "Una noche en el zoológico", title_en: "A night at the zoo",
    pages: [SP("La escuela organizó una noche en el zoológico.", "The school organized a night at the zoo.", "zoo", ["girl", "lady"]), SP("Con linternas, caminamos entre los animales.", "With flashlights, we walked among the animals.", "night", ["girl", "girl2"]), SP("Los leones estaban despiertos y parecían más grandes que de día.", "The lions were awake and looked bigger than in the daytime.", "night", []), SP("La guía nos explicó que los búhos cazan de noche.", "The guide explained that owls hunt at night.", "night", ["lady"]), SP("Dormimos en casas de campaña cerca de las jirafas.", "We slept in tents near the giraffes.", "night", ["girl", "girl2"]), SP("¡Fue la noche más emocionante del año!", "It was the most exciting night of the year!", "zoo", ["girl", "girl2"])],
    words: { "organizó": "organized", linternas: "flashlights", caminamos: "we walked", entre: "among", despiertos: "awake", "guía": "guide", "explicó": "explained", "búhos": "owls", cazan: "hunt", dormimos: "we slept", casas: "houses (casas de campaña = tents)", "campaña": "(casas de campaña = tents)", jirafas: "giraffes", emocionante: "exciting" },
    questions: [{ q: "¿Qué usaron para ver?", options: ["Linternas", "Velas", "Teléfonos"], answer: "Linternas" }, { q: "¿Qué animales cazan de noche?", options: ["Los búhos", "Las vacas", "Los conejos"], answer: "Los búhos" }, { q: "¿Dónde durmieron?", options: ["En casas de campaña", "En el carro", "En la escuela"], answer: "En casas de campaña" }] },
  { id: "musical", level: "kids", min: 84, title: "La audición", title_en: "The audition",
    pages: [SP("Hay audiciones para el musical de primavera.", "There are auditions for the spring musical.", "stage", ["lady"]), SP("Sofía quiere el papel principal, pero tiene miedo.", "Sofía wants the lead role, but she is scared.", "stage", ["girl"]), SP("Su hermana le dice: «Si no lo intentas, nunca vas a saber.»", "Her sister tells her: \"If you don't try, you'll never know.\"", "bedroom", ["girl2", "girl"]), SP("Sofía canta su canción frente a la directora.", "Sofía sings her song in front of the director.", "stage", ["girl", "lady"]), SP("La semana siguiente, ve la lista. ¡Su nombre está primero!", "The next week, she sees the list. Her name is first!", "school", ["girl"]), SP("Sofía aprendió que el valor es hacer algo con miedo.", "Sofía learned that courage is doing something while scared.", "stage", ["girl"])],
    words: { audiciones: "auditions", musical: "musical", primavera: "spring", papel: "role", principal: "main", miedo: "fear", intentas: "you try", saber: "know", frente: "in front", directora: "director", siguiente: "next", lista: "list", "aprendió": "learned", valor: "courage" },
    questions: [{ q: "¿Qué papel quiere Sofía?", options: ["El papel principal", "Ningún papel", "El papel de árbol"], answer: "El papel principal" }, { q: "¿Qué le dice su hermana?", options: ["Si no lo intentas, nunca vas a saber", "No vayas", "Canta mañana"], answer: "Si no lo intentas, nunca vas a saber" }, { q: "¿Qué aprendió Sofía?", options: ["Que el valor es hacer algo con miedo", "Que cantar es aburrido", "Que no le gusta el teatro"], answer: "Que el valor es hacer algo con miedo" }] },
  { id: "abuelo-historia", level: "kids", min: 92, title: "Cuando el abuelo era niño", title_en: "When Grandpa was a boy",
    pages: [SP("El abuelo nos cuenta historias después de la cena.", "Grandpa tells us stories after dinner.", "kitchen", ["dad", "girl"]), SP("«Cuando yo era niño, no había teléfonos celulares.»", "\"When I was a boy, there were no cell phones.\"", "kitchen", ["dad"]), SP("«Jugábamos en la calle hasta que se ponía el sol.»", "\"We played in the street until the sun went down.\"", "park", ["boy", "friend"]), SP("«Un día, mi hermano y yo encontramos un gatito.»", "\"One day, my brother and I found a kitten.\"", "park", ["boy", "cat"]), SP("«Lo llamamos Bigotes, y vivió con nosotros quince años.»", "\"We named him Whiskers, and he lived with us fifteen years.\"", "kitchen", ["cat"]), SP("Nos encantan las historias del abuelo.", "We love Grandpa's stories.", "kitchen", ["girl", "girl2"])],
    words: { abuelo: "grandpa", cuenta: "tells", historias: "stories", era: "was", "había": "there were", celulares: "cell phones", "jugábamos": "we played", calle: "street", "ponía": "went down (sun)", encontramos: "we found", gatito: "kitten", llamamos: "we named", bigotes: "whiskers", "vivió": "lived" },
    questions: [{ q: "¿Qué no había cuando el abuelo era niño?", options: ["Teléfonos celulares", "Calles", "Gatos"], answer: "Teléfonos celulares" }, { q: "¿Qué encontraron un día?", options: ["Un gatito", "Un perro", "Un pájaro"], answer: "Un gatito" }, { q: "¿Cuántos años vivió Bigotes con ellos?", options: ["Quince años", "Dos años", "Cien años"], answer: "Quince años" }] },
  { id: "mercado-ropa", level: "kids", min: 100, title: "El vestido perfecto", title_en: "The perfect dress",
    pages: [SP("Elena necesita un vestido para la fiesta de su prima.", "Elena needs a dress for her cousin's party.", "market", ["girl"]), SP("En la tienda se prueba un vestido rojo. Le queda grande.", "At the store she tries on a red dress. It's too big on her.", "market", ["girl"]), SP("Se prueba uno verde. Le queda pequeño.", "She tries on a green one. It's too small on her.", "market", ["girl"]), SP("La vendedora le trae uno azul. «¿Te lo quieres probar?»", "The saleswoman brings her a blue one. \"Do you want to try it on?\"", "market", ["lady", "girl"]), SP("¡Le queda perfecto! «Me lo llevo», dice Elena.", "It fits her perfectly! \"I'll take it,\" says Elena.", "market", ["girl"]), SP("En la fiesta, todos le dicen: «¡Qué bonito vestido!»", "At the party, everyone tells her: \"What a pretty dress!\"", "kitchen", ["girl", "girl2"])],
    words: { necesita: "needs", vestido: "dress", prima: "cousin (girl)", prueba: "tries on", queda: "fits", grande: "big", "pequeño": "small", vendedora: "saleswoman", trae: "brings", probar: "try on", perfecto: "perfectly", llevo: "I take", bonito: "pretty" },
    questions: [{ q: "¿Para qué necesita el vestido?", options: ["Para la fiesta de su prima", "Para la escuela", "Para dormir"], answer: "Para la fiesta de su prima" }, { q: "¿Cómo le queda el vestido verde?", options: ["Pequeño", "Grande", "Perfecto"], answer: "Pequeño" }, { q: "¿De qué color es el vestido perfecto?", options: ["Azul", "Rojo", "Verde"], answer: "Azul" }] },
  { id: "voluntarias", level: "kids", min: 108, title: "Las voluntarias", title_en: "The volunteers",
    pages: [SP("El sábado pasado, la iglesia necesitaba voluntarios.", "Last Saturday, the church needed volunteers.", "kitchen", ["lady"]), SP("Mi hermana y yo fuimos a ayudar a preparar comida.", "My sister and I went to help prepare food.", "kitchen", ["girl", "girl2"]), SP("Lavamos verduras, hicimos sándwiches y pusimos las mesas.", "We washed vegetables, made sandwiches and set the tables.", "kitchen", ["girl", "girl2"]), SP("Llegaron muchas familias. Algunas no hablaban inglés.", "Many families arrived. Some didn't speak English.", "kitchen", ["lady", "dad"]), SP("¡Pudimos ayudarlas en español!", "We were able to help them in Spanish!", "kitchen", ["girl", "girl2", "lady"]), SP("Fue un día muy especial.", "It was a very special day.", "kitchen", ["girl", "girl2"])],
    words: { iglesia: "church", necesitaba: "needed", voluntarios: "volunteers", fuimos: "we went", preparar: "prepare", comida: "food", lavamos: "we washed", verduras: "vegetables", hicimos: "we made", pusimos: "we set", llegaron: "arrived", algunas: "some", "hablaban": "spoke", pudimos: "we were able", ayudarlas: "help them", especial: "special" },
    questions: [{ q: "¿Quién necesitaba voluntarios?", options: ["La iglesia", "La escuela", "El zoológico"], answer: "La iglesia" }, { q: "¿Qué hicieron las hermanas?", options: ["Prepararon comida", "Cantaron", "Durmieron"], answer: "Prepararon comida" }, { q: "¿En qué idioma ayudaron?", options: ["En español", "En japonés", "En coreano"], answer: "En español" }] },
  { id: "diario", level: "kids", min: 116, title: "Mi diario en español", title_en: "My diary in Spanish",
    pages: [SP("Hace cinco meses, no sabía decir casi nada en español.", "Five months ago, I could hardly say anything in Spanish.", "bedroom", ["girl"]), SP("Al principio, las palabras me parecían muy difíciles.", "At first, the words seemed very hard to me.", "bedroom", ["girl"]), SP("Pero practiqué un poco cada día, con mi familia.", "But I practiced a little every day, with my family.", "kitchen", ["girl", "mom", "dad"]), SP("Ahora puedo hablar con mi mamá, leer cuentos y cantar canciones.", "Now I can talk with my mom, read stories and sing songs.", "piano", ["girl", "mom"]), SP("Mañana voy a escribir otra página, en español, por supuesto.", "Tomorrow I'm going to write another page, in Spanish, of course.", "bedroom", ["girl"]), SP("Estoy muy orgullosa de mí.", "I'm very proud of myself.", "bedroom", ["girl"])],
    words: { meses: "months", "sabía": "knew how", casi: "almost", nada: "nothing", principio: "beginning", "parecían": "seemed", "difíciles": "hard", "practiqué": "I practiced", ahora: "now", puedo: "I can", escribir: "write", "página": "page", supuesto: "(por supuesto = of course)", orgullosa: "proud" },
    questions: [{ q: "¿Hace cuánto tiempo empezó?", options: ["Cinco meses", "Cinco años", "Cinco días"], answer: "Cinco meses" }, { q: "¿Con quién practicó?", options: ["Con su familia", "Sola en la escuela", "Con un robot"], answer: "Con su familia" }, { q: "¿Cómo se siente al final?", options: ["Muy orgullosa", "Triste", "Aburrida"], answer: "Muy orgullosa" }] },
  { id: "tormenta", level: "kids", min: 122, title: "La tormenta", title_en: "The storm",
    pages: [SP("Anoche hubo una tormenta muy fuerte.", "Last night there was a very strong storm.", "rain", []), SP("Se fue la luz y la casa estaba oscura.", "The power went out and the house was dark.", "night", ["girl", "girl2", "boy"]), SP("Liam tenía miedo, así que Papá encendió unas velas.", "Liam was scared, so Dad lit some candles.", "night", ["dad", "boy"]), SP("Mamá contó historias de cuando ella era niña.", "Mom told stories from when she was a girl.", "night", ["mom", "boy", "girl"]), SP("Luego cantamos todas las canciones que sabíamos en español.", "Then we sang all the songs we knew in Spanish.", "night", ["mom", "dad", "girl", "girl2", "boy"]), SP("Cuando volvió la luz, ¡nadie quería parar de cantar!", "When the power came back, nobody wanted to stop singing!", "kitchen", ["girl", "girl2", "boy"])],
    words: { anoche: "last night", hubo: "there was", tormenta: "storm", fuerte: "strong", fue: "went (se fue la luz = the power went out)", luz: "light / power", oscura: "dark", miedo: "fear", "encendió": "lit", velas: "candles", "contó": "told", luego: "then", "sabíamos": "we knew", "volvió": "came back", nadie: "nobody", "quería": "wanted", parar: "stop" },
    questions: [{ q: "¿Qué pasó anoche?", options: ["Hubo una tormenta", "Hubo una fiesta", "Nevó"], answer: "Hubo una tormenta" }, { q: "¿Qué encendió Papá?", options: ["Unas velas", "La televisión", "El horno"], answer: "Unas velas" }, { q: "¿Qué hicieron todos juntos?", options: ["Cantaron canciones en español", "Durmieron", "Vieron una película"], answer: "Cantaron canciones en español" }] },
  // ---- v14: more stories for the whole family ----
  { id: "manana-ocupada", level: "all", min: 3, title: "Una mañana ocupada", title_en: "A busy morning",
    pages: [SP("Son las siete de la mañana.", "It's seven in the morning.", "kitchen", []), SP("Papá prepara café. Mamá prepara el desayuno.", "Dad makes coffee. Mom makes breakfast.", "kitchen", ["dad", "mom"]), SP("Las niñas buscan sus libros.", "The girls look for their books.", "bedroom", ["girl", "girl2"]), SP("Liam busca su gorra.", "Liam looks for his cap.", "bedroom", ["boy"]), SP("«¡Vamos! ¡Es tarde!», dice Papá.", "\"Let's go! It's late!\" says Dad.", "kitchen", ["dad"]), SP("Todos dicen: «¡Buenos días!»", "Everyone says: \"Good morning!\"", "kitchen", ["mom", "dad", "girl", "boy"])],
    words: { siete: "seven", "mañana": "morning", prepara: "makes", "café": "coffee", desayuno: "breakfast", "niñas": "girls", buscan: "look for", libros: "books", gorra: "cap", vamos: "let's go", tarde: "late" },
    questions: [{ q: "¿Qué hora es?", options: ["Las siete", "Las nueve", "Las doce"], answer: "Las siete" }, { q: "¿Qué busca Liam?", options: ["Su gorra", "Su libro", "Su perro"], answer: "Su gorra" }, { q: "¿Qué dice Papá?", options: ["¡Es tarde!", "¡Buenas noches!", "¡Qué rico!"], answer: "¡Es tarde!" }] },
  { id: "parque-domingo", level: "all", min: 12, title: "El domingo en el parque", title_en: "Sunday at the park",
    pages: [SP("El domingo hace sol.", "On Sunday it's sunny.", "park", []), SP("La familia va al parque con una canasta de comida.", "The family goes to the park with a basket of food.", "park", ["mom", "dad", "girl", "boy"]), SP("Los niños juegan con una pelota.", "The kids play with a ball.", "park", ["girl", "boy"]), SP("Mamá y Papá hablan debajo de un árbol.", "Mom and Dad talk under a tree.", "park", ["mom", "dad"]), SP("Comen sándwiches y fruta.", "They eat sandwiches and fruit.", "park", ["mom", "girl", "boy"]), SP("«¡Qué bonito día!», dice Mamá.", "\"What a beautiful day!\" says Mom.", "park", ["mom"])],
    words: { domingo: "Sunday", hace: "it is (weather)", sol: "sun", parque: "park", canasta: "basket", comida: "food", juegan: "play", pelota: "ball", hablan: "talk", debajo: "under", "árbol": "tree", comen: "eat", fruta: "fruit" },
    questions: [{ q: "¿Qué tiempo hace?", options: ["Hace sol", "Llueve", "Nieva"], answer: "Hace sol" }, { q: "¿Con qué juegan los niños?", options: ["Con una pelota", "Con un perro", "Con un piano"], answer: "Con una pelota" }, { q: "¿Qué comen?", options: ["Sándwiches y fruta", "Pizza", "Sopa"], answer: "Sándwiches y fruta" }] },
  { id: "noche-pelicula", level: "all", min: 27, title: "Noche de película", title_en: "Movie night",
    pages: [SP("Los viernes hay noche de película.", "Fridays are movie night.", "bedroom", ["mom", "dad", "girl", "boy"]), SP("Hoy cada persona quiere una película diferente.", "Today each person wants a different movie.", "bedroom", ["girl", "girl2", "boy"]), SP("Liam quiere una de dinosaurios. Las niñas quieren un musical.", "Liam wants one about dinosaurs. The girls want a musical.", "bedroom", ["boy", "girl", "girl2"]), SP("Papá tiene una solución: votamos.", "Dad has a solution: we vote.", "bedroom", ["dad"]), SP("¡Gana el musical! Pero lo vemos en español.", "The musical wins! But we watch it in Spanish.", "bedroom", ["girl", "girl2"]), SP("Al final, Liam canta más fuerte que todos.", "In the end, Liam sings louder than everyone.", "bedroom", ["boy"])],
    words: { viernes: "Fridays", "película": "movie", cada: "each", persona: "person", diferente: "different", dinosaurios: "dinosaurs", "solución": "solution", votamos: "we vote", gana: "wins", vemos: "we watch", canta: "sings", fuerte: "loud" },
    questions: [{ q: "¿Qué día es la noche de película?", options: ["El viernes", "El lunes", "El domingo"], answer: "El viernes" }, { q: "¿Qué película gana?", options: ["El musical", "La de dinosaurios", "Ninguna"], answer: "El musical" }, { q: "¿Quién canta más fuerte?", options: ["Liam", "Papá", "Mamá"], answer: "Liam" }] },
  { id: "dia-enfermo", level: "all", min: 47, title: "Un día en cama", title_en: "A day in bed",
    pages: [SP("Clara se despertó con fiebre.", "Clara woke up with a fever.", "bedroom", ["girl2"]), SP("Le dolían la cabeza y la garganta.", "Her head and throat hurt.", "bedroom", ["girl2"]), SP("Mamá le dio medicina y un té con miel.", "Mom gave her medicine and tea with honey.", "bedroom", ["mom", "girl2"]), SP("Su hermana le leyó un cuento en español.", "Her sister read her a story in Spanish.", "bedroom", ["girl", "girl2"]), SP("Liam le hizo un dibujo de un dinosaurio con una curita.", "Liam drew her a dinosaur with a bandage.", "bedroom", ["boy"]), SP("Al día siguiente, Clara se sentía mucho mejor.", "The next day, Clara felt much better.", "kitchen", ["girl2"])],
    words: { "despertó": "woke up", fiebre: "fever", "dolían": "hurt", cabeza: "head", garganta: "throat", "dio": "gave", medicina: "medicine", "té": "tea", miel: "honey", "leyó": "read", dibujo: "drawing", curita: "bandage", siguiente: "next", "sentía": "felt", mejor: "better" },
    questions: [{ q: "¿Qué tenía Clara?", options: ["Fiebre", "Hambre", "Frío"], answer: "Fiebre" }, { q: "¿Qué le dio Mamá?", options: ["Medicina y té con miel", "Un pastel", "Un regalo"], answer: "Medicina y té con miel" }, { q: "¿Qué dibujó Liam?", options: ["Un dinosaurio con una curita", "Un gato", "Una casa"], answer: "Un dinosaurio con una curita" }] },
  { id: "huerto", level: "all", min: 60, title: "El huerto de la familia", title_en: "The family vegetable garden",
    pages: [SP("En marzo, la familia empezó un huerto.", "In March, the family started a vegetable garden.", "garden", ["dad", "girl", "boy"]), SP("Papá cavó la tierra y los niños pusieron las semillas.", "Dad dug the soil and the kids put in the seeds.", "garden", ["dad", "girl", "boy"]), SP("Cada mañana, Liam regaba las plantas.", "Every morning, Liam watered the plants.", "garden", ["boy"]), SP("Primero salieron unas hojitas verdes.", "First some little green leaves came up.", "garden", []), SP("Después de dos meses, ¡tenían tomates rojos!", "After two months, they had red tomatoes!", "garden", ["girl", "boy"]), SP("Mamá hizo una salsa deliciosa con los tomates del huerto.", "Mom made a delicious salsa with the garden tomatoes.", "kitchen", ["mom"])],
    words: { marzo: "March", "empezó": "started", huerto: "vegetable garden", "cavó": "dug", tierra: "soil", pusieron: "put", semillas: "seeds", regaba: "watered", primero: "first", salieron: "came up", hojitas: "little leaves", verdes: "green", "tenían": "they had", tomates: "tomatoes", salsa: "salsa" },
    questions: [{ q: "¿Qué empezó la familia?", options: ["Un huerto", "Un restaurante", "Una banda"], answer: "Un huerto" }, { q: "¿Quién regaba las plantas?", options: ["Liam", "Mamá", "La abuela"], answer: "Liam" }, { q: "¿Qué hizo Mamá con los tomates?", options: ["Una salsa", "Un pastel", "Un jugo"], answer: "Una salsa" }] },
  { id: "concierto-familia", level: "all", min: 72, title: "El concierto en casa", title_en: "The home concert",
    pages: [SP("Para el cumpleaños de Mamá, los niños preparan una sorpresa.", "For Mom's birthday, the kids prepare a surprise.", "piano", ["girl", "girl2", "boy"]), SP("Una hermana toca el piano y la otra canta.", "One sister plays the piano and the other sings.", "piano", ["girl", "girl2"]), SP("Liam toca la pandereta. ¡Muy fuerte!", "Liam plays the tambourine. Very loud!", "piano", ["boy"]), SP("Papá hace las invitaciones: «Concierto a las seis».", "Dad makes the invitations: \"Concert at six.\"", "kitchen", ["dad"]), SP("Cantan una canción en español que Mamá cantaba de niña.", "They sing a song in Spanish that Mom sang as a girl.", "piano", ["girl", "girl2", "boy"]), SP("Mamá llora de felicidad. «¡Es el mejor regalo!»", "Mom cries with happiness. \"It's the best gift!\"", "piano", ["mom"])],
    words: { preparan: "prepare", sorpresa: "surprise", toca: "plays", otra: "other", canta: "sings", pandereta: "tambourine", fuerte: "loud", invitaciones: "invitations", concierto: "concert", seis: "six", cantaba: "used to sing", llora: "cries", felicidad: "happiness", regalo: "gift" },
    questions: [{ q: "¿Para quién es la sorpresa?", options: ["Para Mamá", "Para Papá", "Para la maestra"], answer: "Para Mamá" }, { q: "¿Qué toca Liam?", options: ["La pandereta", "El piano", "La guitarra"], answer: "La pandereta" }, { q: "¿Qué dice Mamá?", options: ["¡Es el mejor regalo!", "¡Qué ruido!", "¡A dormir!"], answer: "¡Es el mejor regalo!" }] },
  { id: "partido-liam", level: "all", min: 88, title: "El primer partido de Liam", title_en: "Liam's first game",
    pages: [SP("Hoy es el primer partido de béisbol de Liam.", "Today is Liam's first baseball game.", "field", ["boy"]), SP("Toda la familia está en las gradas con carteles.", "The whole family is in the stands with signs.", "field", ["mom", "dad", "girl", "girl2"]), SP("Liam batea y falla. Batea otra vez y falla.", "Liam swings and misses. He swings again and misses.", "field", ["boy"]), SP("Sus hermanas gritan: «¡Tú puedes, Liam!»", "His sisters shout: \"You can do it, Liam!\"", "field", ["girl", "girl2"]), SP("¡Pum! La pelota vuela por el campo.", "Boom! The ball flies across the field.", "field", ["boy"]), SP("Liam corre a primera base y sonríe más que nunca.", "Liam runs to first base and smiles more than ever.", "field", ["boy", "dad"])],
    words: { primer: "first", partido: "game", gradas: "stands", carteles: "signs", batea: "swings / bats", falla: "misses", gritan: "shout", puedes: "can", vuela: "flies", campo: "field", primera: "first", "sonríe": "smiles", nunca: "ever / never" },
    questions: [{ q: "¿Dónde está la familia?", options: ["En las gradas", "En casa", "En la escuela"], answer: "En las gradas" }, { q: "¿Qué gritan sus hermanas?", options: ["¡Tú puedes, Liam!", "¡Vámonos!", "¡Silencio!"], answer: "¡Tú puedes, Liam!" }, { q: "¿A dónde corre Liam?", options: ["A primera base", "A casa", "Al carro"], answer: "A primera base" }] },
  { id: "cena-espanol", level: "all", min: 98, title: "La regla de la cena", title_en: "The dinner rule",
    pages: [SP("En nuestra casa hay una regla nueva.", "In our house there is a new rule.", "kitchen", ["mom", "dad"]), SP("Durante la cena, solo hablamos español.", "During dinner, we only speak Spanish.", "kitchen", ["mom", "dad", "girl", "boy"]), SP("Si alguien habla inglés, tiene que lavar los platos.", "If someone speaks English, they have to wash the dishes.", "kitchen", ["girl2"]), SP("La primera semana, Papá lavó los platos tres veces.", "The first week, Dad washed the dishes three times.", "kitchen", ["dad"]), SP("Ahora Papá habla más español que nadie.", "Now Dad speaks more Spanish than anyone.", "kitchen", ["dad"]), SP("Y los platos los lava… ¡el que olvida la regla!", "And the dishes are washed by… whoever forgets the rule!", "kitchen", ["girl", "boy", "girl2"])],
    words: { regla: "rule", durante: "during", solo: "only", alguien: "someone", "inglés": "English", tiene: "has (tiene que = has to)", lavar: "wash", platos: "dishes", primera: "first", "lavó": "washed", veces: "times", nadie: "anyone", olvida: "forgets" },
    questions: [{ q: "¿Cuál es la regla?", options: ["Solo español en la cena", "No comer postre", "Dormir temprano"], answer: "Solo español en la cena" }, { q: "¿Qué pasa si alguien habla inglés?", options: ["Lava los platos", "Canta una canción", "Se va a dormir"], answer: "Lava los platos" }, { q: "¿Quién habla más español ahora?", options: ["Papá", "Liam", "El perro"], answer: "Papá" }] },
  { id: "carta-futuro", level: "all", min: 112, title: "Una carta al futuro", title_en: "A letter to the future",
    pages: [SP("Mamá nos pidió escribir una carta para leer en diez años.", "Mom asked us to write a letter to read in ten years.", "kitchen", ["mom"]), SP("Escribí: «Hoy tengo diez años y me encanta el ballet.»", "I wrote: \"Today I'm ten years old and I love ballet.\"", "bedroom", ["girl"]), SP("«Mi mejor amiga se llama Valentina y mi comida favorita son los tacos.»", "\"My best friend's name is Valentina and my favorite food is tacos.\"", "bedroom", ["girl"]), SP("«Espero que en el futuro todavía hable español con mi familia.»", "\"I hope that in the future I still speak Spanish with my family.\"", "bedroom", ["girl"]), SP("Guardamos las cartas en una caja de metal.", "We put the letters away in a metal box.", "kitchen", ["mom", "girl", "boy"]), SP("¿Qué escribirías tú en tu carta?", "What would you write in your letter?", "kitchen", [])],
    words: { "pidió": "asked", escribir: "write", carta: "letter", "escribí": "I wrote", mejor: "best", favorita: "favorite", espero: "I hope", futuro: "future", "todavía": "still", hable: "speak", guardamos: "we put away", caja: "box", metal: "metal", "escribirías": "would you write" },
    questions: [{ q: "¿Cuándo van a leer la carta?", options: ["En diez años", "Mañana", "En un mes"], answer: "En diez años" }, { q: "¿Qué le encanta a la niña?", options: ["El ballet", "El béisbol", "Nadar"], answer: "El ballet" }, { q: "¿Dónde guardan las cartas?", options: ["En una caja de metal", "En el refrigerador", "En la escuela"], answer: "En una caja de metal" }] },
  { id: "graduacion-familia", level: "all", min: 124, title: "¡Lo logramos!", title_en: "We did it!",
    pages: [SP("Hace unos meses, solo Mamá hablaba español en casa.", "A few months ago, only Mom spoke Spanish at home.", "kitchen", ["mom"]), SP("Papá practicaba en el carro. Las niñas, en el piano. Liam, en el estadio.", "Dad practiced in the car. The girls, at the piano. Liam, at the ballpark.", "field", ["dad", "girl", "boy"]), SP("Hubo días difíciles y días muy divertidos.", "There were hard days and very fun days.", "kitchen", ["girl", "girl2"]), SP("Esta noche, la familia tiene una cena especial.", "Tonight, the family has a special dinner.", "kitchen", ["mom", "dad", "girl", "girl2", "boy"]), SP("Nadie habla inglés. Todos hablan, se ríen y cuentan historias en español.", "Nobody speaks English. Everyone talks, laughs and tells stories in Spanish.", "kitchen", ["mom", "dad", "girl", "girl2", "boy"]), SP("Mamá levanta su vaso: «¡Por mi familia! ¡Lo logramos!»", "Mom raises her glass: \"To my family! We did it!\"", "kitchen", ["mom"])],
    words: { meses: "months", "hablaba": "spoke", practicaba: "practiced", carro: "car", estadio: "ballpark", hubo: "there were", "difíciles": "hard", divertidos: "fun", especial: "special", nadie: "nobody", "ríen": "laugh", cuentan: "tell", levanta: "raises", vaso: "glass", logramos: "we did it / we achieved it" },
    questions: [{ q: "¿Quién hablaba español al principio?", options: ["Solo Mamá", "Solo Liam", "Nadie"], answer: "Solo Mamá" }, { q: "¿Dónde practicaba Papá?", options: ["En el carro", "En el piano", "En la escuela"], answer: "En el carro" }, { q: "¿Qué dice Mamá al final?", options: ["¡Lo logramos!", "¡Buenas noches!", "¡Qué frío!"], answer: "¡Lo logramos!" }] },
];
function storiesFor(profile) {
  const list = profile.level === "k5" ? STORIES.filter((s) => s.level === "k5") : STORIES.filter((s) => s.level === "kids" || s.level === "all");
  return list.slice().sort((a, b) => a.min - b.min);
}
const storyUnlocked = (s, p) => doneDaySet(p).size + 5 >= s.min;
// Every word on a page, with a meaning when we have one.
const GLOSS = (() => {
  const g = {};
  ALL_WORDS.forEach((w) => { if (w && w.es && w.en) { const k = normText(w.es.replace(/^(el|la|los|las|un|una) /, "")); if (k && !k.includes(" ") && !g[k]) g[k] = w.en.replace(/^the /, ""); } });
  return g;
})();
function glossFor(story, word) {
  const k = normText(word);
  if (!k) return null;
  const sw = story.words || {};
  for (const key of Object.keys(sw)) if (normText(key) === k) return sw[key];
  return GLOSS[k] || null;
}
const tokens = (text) => String(text).split(/(\s+)/);
// Accept an AI story only if it is the right shape and safe to show.
function cleanAIStory(raw, level) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.pages)) return null;
  if (!aiSafeAll(raw.title, raw.title_en, raw.pages, raw.words, raw.questions)) return null;
  const maxPages = level === "k5" ? 6 : 8;
  const pages = raw.pages.filter((p) => p && typeof p.es === "string" && p.es.trim() && typeof p.en === "string").slice(0, maxPages)
    .map((p, i) => ({ es: p.es.trim().slice(0, 220), en: p.en.trim().slice(0, 260), scene: ["park", "kitchen", "bedroom", "field", "stage", "studio", "market"][i % 7], who: [] }));
  if (pages.length < 3) return null;
  if (level === "k5" && pages.some((p) => p.es.split(/\s+/).length > 10)) return null;
  const words = {};
  (Array.isArray(raw.words) ? raw.words : []).slice(0, 10).forEach((w) => { if (w && typeof w.es === "string" && typeof w.en === "string" && w.es.trim()) words[w.es.trim().slice(0, 40)] = w.en.trim().slice(0, 60); });
  const questions = (Array.isArray(raw.questions) ? raw.questions : []).filter((q) => q && typeof q.q === "string" && Array.isArray(q.options) && q.options.length === 3 && q.options.includes(q.answer) && (level !== "k5" || q.options.every((o) => String(o).length <= 6 && !/[a-záéíóúñ]/i.test(String(o))))).slice(0, 3)
    .map((q) => ({ q: q.q.slice(0, 160), options: q.options.map((o) => String(o).slice(0, 60)), answer: String(q.answer).slice(0, 60) }));
  return { id: "ai-" + hashStr(pages.map((p) => p.es).join("|")).toString(36), ai: true, level, min: 0, title: String(raw.title || "Un cuento nuevo").slice(0, 60), title_en: String(raw.title_en || "A new story").slice(0, 80), pages, words, questions };
}

if (typeof window !== "undefined") { window.__ecVoice.record = (o) => recordWav(o); window.__ecVoice.aiSafe = (t) => aiSafe(t); }


// ============================================================
// v13 UI: pronunciation coach, sound practice, picture stories,
// the parents' corner, Mamá's voice studio, the dinner phrase.
// ============================================================
const card = { background: "#fff", borderRadius: 16, padding: 16, boxShadow: "0 2px 0 #EFE3D3, 0 8px 20px rgba(120,80,60,.07)" };
const monoLbl = (color) => ({ font: `700 10px ${F_MONO}`, letterSpacing: ".12em", color, marginBottom: 6 });
const scoreColor = (s) => (s >= 80 ? "#2E9E5B" : s >= 60 ? "#C98A1B" : "#D0453A");
const profileOf = (id) => PROFILES.find((p) => p.id === id) || PROFILES[0];
const accFor = (id) => { const t = themeOf(id); return t.kind === "stadium" ? NAVY : t.name; };
function TopBar({ onExit, title, color }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <button onClick={onExit} aria-label="Close" style={{ border: 0, background: "transparent", color: MUTED, font: "700 15px 'Work Sans', sans-serif", cursor: "pointer", padding: 0 }}>✕ Cerrar</button>
      {title && <div style={{ ...monoLbl(color || MUTED), marginBottom: 0, marginLeft: "auto" }}>{title}</div>}
    </div>
  );
}
function Stars({ n }) {
  return (
    <div style={{ display: "flex", justifyContent: "center", gap: 6 }} aria-label={`${n} stars`}>
      {[1, 2, 3].map((k) => (
        <svg key={k} width="44" height="44" viewBox="0 0 50 50" className={k <= n ? "ec-pop" : ""}>
          <path d="M25 4 L31 18 L46 19 L35 29 L38 45 L25 37 L12 45 L15 29 L4 19 L19 18 Z" fill={k <= n ? YEL : "#EFE3D3"} stroke={k <= n ? NAVY : "#DDD0BD"} strokeWidth="3" strokeLinejoin="round" />
        </svg>
      ))}
    </div>
  );
}

// ---------- pronunciation coach: records, grades every word and sound, gives one tip ----------
function PronounceCheck({ es, onPass, label }) {
  const pid = CURRENT_PID;
  const prof = profileOf(pid);
  const kid = prof.level === "k5";
  const pass = passMark(prof.level);
  const [state, setState] = useState("idle"); // idle | recording | sending | result | error | denied
  const [res, setRes] = useState(null);
  const [tries, setTries] = useState(0);
  const [lvl, setLvl] = useState(0);
  const [why, setWhy] = useState("");
  const recRef = useRef(null);
  const lastAudio = useRef(null);
  useEffect(() => { setState("idle"); setRes(null); setTries(0); }, [es]);
  useEffect(() => () => { try { recRef.current && recRef.current.stop(); } catch (e) {} }, []);
  const start = async () => {
    stopAudio();
    setState("recording"); setLvl(0); setRes(null);
    let audio;
    try {
      const rec = recordWav({ maxMs: Math.min(12000, 2600 + es.split(/\s+/).length * 700), onLevel: setLvl });
      recRef.current = rec;
      audio = await rec.done;
    } catch (e) {
      setState(e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "error");
      setWhy("mic");
      return;
    }
    if (!audio || audio.peak < 0.02) { setState("error"); setWhy("quiet"); return; }
    setState("sending");
    lastAudio.current = audio.b64;
    try {
      let r;
      try { r = await assessPronunciation(es, audio.b64); }
      catch (e1) { if (e1.message !== "busy") throw e1; await new Promise((ok) => setTimeout(ok, 1500)); r = await assessPronunciation(es, audio.b64); }
      setTries((t) => t + 1);
      if (!r || r.status !== "Success" || !r.words || !r.words.length) { setState("error"); setWhy("nomatch"); return; }
      setRes(r);
      setState("result");
      loadSoundStats(pid).then((s) => saveSoundStats(pid, updateSoundStats(s, r.words)));
      if (r.pron >= pass) Sound.chime(); else Sound.soft();
    } catch (e) { setState("fallback"); }
  };
  const msgs = {
    quiet: kid ? "No te escuché. ¡Más fuerte!" : "I couldn't hear you. Hold the phone closer and try again.",
    nomatch: kid ? "No entendí. Escucha y repite." : "I couldn't make out the words. Listen once, then try again.",
    mic: "The mic couldn't start. Use the buttons below.",
    net: "Grading isn't available right now. Use the buttons below.",
  };
  if (state === "fallback") return <MicCheckBasic es={es} onPass={onPass} label={label} />;
  if (state === "idle") return <div className="mb-4"><ChunkyBtn onClick={start} color="blue" full><span className="inline-flex items-center gap-2 justify-center"><MicIcon /> {label || "Dilo, te escucho"}</span></ChunkyBtn></div>;
  if (state === "recording") {
    return (
      <div className="mb-4 text-center" data-testid="recording">
        <div style={{ width: 86, height: 86, margin: "0 auto 8px", borderRadius: "50%", background: "#FDE3E1", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 ${6 + lvl * 22}px rgba(224,69,58,${0.12 + lvl * 0.2})`, transition: "box-shadow .08s", color: RED }}><MicIcon size={34} /></div>
        <p style={{ fontWeight: 700, color: RED }}>{kid ? "¡Habla ahora!" : "Escuchando… habla ahora"}</p>
        <button onClick={() => recRef.current && recRef.current.stop()} style={{ marginTop: 6, border: `2px solid ${RED}`, background: "#fff", color: RED, borderRadius: 12, padding: "6px 16px", fontWeight: 700, cursor: "pointer" }}>Listo</button>
      </div>
    );
  }
  if (state === "sending") return <div className="mb-4 text-center" style={{ padding: 18, color: MUTED, fontWeight: 700 }}><span className="ec-spin" style={{ display: "inline-block", width: 18, height: 18, border: `3px solid #E3D7C2`, borderTopColor: NAVY, borderRadius: "50%", verticalAlign: "-3px", marginRight: 8 }} />Calificando…</div>;
  if (state === "error" || state === "denied") {
    return (
      <div className="mb-4" style={{ ...card, background: "#FFF6E5", textAlign: "center" }}>
        <p style={{ fontSize: 13, fontWeight: 700, color: "#8A5A06", marginBottom: 8 }}>{state === "denied" ? "Mic permission is blocked. In the phone's Settings, allow the microphone for Safari or Chrome." : msgs[why] || msgs.net}</p>
        {state !== "denied" && <ChunkyBtn onClick={start} color="blue" full><span className="inline-flex items-center gap-2 justify-center"><MicIcon /> Otra vez</span></ChunkyBtn>}
      </div>
    );
  }
  const r = res;
  const ok = r.pron >= pass && r.completeness >= 50;
  const ws = worstSound(r.words);
  const info = ws && SOUND_INFO[ws.sound];
  const weakWord = !info ? r.words.filter((w) => w.error !== "Omission" && w.accuracy < 60).sort((a, b) => a.accuracy - b.accuracy)[0] : null;
  const stars = !ok ? 1 : r.pron >= 85 ? 3 : 2;
  return (
    <div className="mb-4" data-testid="pron-result" data-score={r.pron} data-pass={ok ? "1" : "0"} style={{ ...card, border: `2px solid ${ok ? "#BFE6CC" : "#F6D9A8"}` }}>
      {kid ? <Stars n={stars} /> : (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "baseline", gap: 6 }}>
          <b style={{ font: `700 40px ${F_NUM}`, color: scoreColor(r.pron) }}>{r.pron}</b><span style={{ color: MUTED, fontWeight: 700 }}>/100</span>
        </div>
      )}
      {!kid && <div style={{ display: "flex", justifyContent: "center", gap: 14, font: `400 11px ${F_MONO}`, color: MUTED, margin: "2px 0 10px" }}><span>SONIDOS {r.accuracy}</span><span>FLUIDEZ {r.fluency}</span><span>COMPLETO {r.completeness}</span></div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", margin: "10px 0" }}>
        {r.words.map((w, i) => (
          <button key={i} onClick={() => speak(w.word, 0.6)} data-wscore={w.accuracy} style={{ border: w.error === "Omission" ? "2px dashed #CDBFAA" : `2px solid ${scoreColor(w.accuracy)}`, background: w.error === "Omission" ? "#fff" : scoreColor(w.accuracy) + "18", color: w.error === "Omission" ? "#B5A890" : scoreColor(w.accuracy), borderRadius: 10, padding: "4px 10px", font: "700 17px 'Work Sans', sans-serif", textDecoration: w.error === "Omission" ? "line-through" : "none", cursor: "pointer" }}>{w.word}</button>
        ))}
      </div>
      {info && (
        <div data-testid="sound-tip" data-sound={ws.sound} style={{ background: "#FFF8E7", borderRadius: 12, padding: "10px 12px", margin: "6px 0 10px" }}>
          <div style={monoLbl("#8A5A06")}>{info.name.toUpperCase()} · «{ws.word}»</div>
          <p style={{ fontSize: 14, color: INK, margin: 0 }}>{kid ? info.kid : info.tip}</p>
          <button onClick={() => speak(ws.word, 0.6)} style={{ marginTop: 6, border: 0, background: "transparent", color: NAVY, fontWeight: 700, cursor: "pointer", padding: 0, display: "inline-flex", gap: 6, alignItems: "center" }}><SpeakerIcon size={16} /> Escucha «{ws.word}» despacio</button>
        </div>
      )}
      {weakWord && (
        <div data-testid="sound-tip" data-sound="word" style={{ background: "#FFF8E7", borderRadius: 12, padding: "10px 12px", margin: "6px 0 10px" }}>
          <div style={monoLbl("#8A5A06")}>«{weakWord.word}»</div>
          <p style={{ fontSize: 14, color: INK, margin: 0 }}>{kid ? "Escucha despacio y repite." : "This word needs another try. Listen slowly, then copy every sound."}</p>
          <button onClick={() => speak(weakWord.word, 0.6)} style={{ marginTop: 6, border: 0, background: "transparent", color: NAVY, fontWeight: 700, cursor: "pointer", padding: 0, display: "inline-flex", gap: 6, alignItems: "center" }}><SpeakerIcon size={16} /> Escucha «{weakWord.word}» despacio</button>
        </div>
      )}
      {ok ? (
        <ChunkyBtn onClick={() => onPass(r.pron)} full>{r.pron >= 90 ? "¡Perfecto! Continuar →" : "¡Muy bien! Continuar →"}</ChunkyBtn>
      ) : (
        <div className="grid gap-2">
          <div className="flex items-center justify-center gap-2 text-sm font-bold" style={{ color: MUTED }}>Escucha y repite: <AudioBtn text={es} slow /></div>
          <ChunkyBtn onClick={start} color="blue" full><span className="inline-flex items-center gap-2 justify-center"><MicIcon /> Otra vez · intento {tries + 1}</span></ChunkyBtn>
        </div>
      )}
    </div>
  );
}
function MicCheck(props) {
  return speechReady() ? <PronounceCheck {...props} /> : <MicCheckBasic {...props} />;
}

// ---------- sound coach ----------
function SoundCoach({ profile, name, onExit, onXP }) {
  const kid = profile.level === "k5";
  const acc = accFor(profile.id);
  const [stats, setStats] = useState(null);
  const [drill, setDrill] = useState(null);
  const [i, setI] = useState(0);
  useEffect(() => { loadSoundStats(profile.id).then(setStats); }, [drill]);
  const list = kid ? ["rr", "r", "j", "ñ", "a", "e", "i", "o", "u", "b"] : COACH_SOUNDS;
  if (!stats) return <div style={{ padding: 40, textAlign: "center", color: MUTED }}>…</div>;
  if (drill) {
    const info = SOUND_INFO[drill];
    const items = [...new Set([...info.words, ...info.pairs.flat()])].slice(0, kid ? 4 : 6);
    const cur = items[i];
    const next = () => { if (i + 1 < items.length) setI(i + 1); else { onXP(10); setDrill(null); setI(0); } };
    return (
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "22px 18px 40px" }} data-testid="sound-drill" data-sound={drill}>
        <TopBar onExit={() => { setDrill(null); setI(0); }} title={`${i + 1} / ${items.length}`} color={acc} />
        <div style={{ ...card, marginBottom: 14 }}>
          <div style={monoLbl(acc)}>{info.name.toUpperCase()}</div>
          <p style={{ margin: 0, fontSize: 15 }}>{kid ? info.kid : info.tip}</p>
          {!kid && info.pairs.length > 0 && <p style={{ margin: "8px 0 0", fontSize: 13, color: MUTED }}>Hear the difference: {info.pairs.map((p) => `${p[0]} / ${p[1]}`).join(" · ")}</p>}
        </div>
        <div style={{ ...card, textAlign: "center" }} key={cur}>
          <div style={{ fontFamily: F_SERIF, fontSize: 40, color: INK, margin: "4px 0 8px" }}>{cur}</div>
          <div className="mb-4 flex justify-center"><AudioBtn text={cur} big slow /></div>
          <MicCheck es={cur} onPass={next} label="Dilo, te escucho" />
          {!speechReady() && <p style={{ fontSize: 12, color: MUTED, margin: "0 0 10px" }}>{kid ? "Dilo 3 veces. Luego toca Siguiente." : "Say it out loud 3 times, then tap Siguiente."}</p>}
          <ChunkyBtn onClick={next} color="gray" full>{i + 1 < items.length ? "Siguiente" : "Terminar +10 XP"}</ChunkyBtn>
        </div>
      </div>
    );
  }
  const scored = list.filter((k) => stats[k] && stats[k].n >= 2).sort((a, b) => stats[a].avg - stats[b].avg);
  const pickNext = scored.length ? scored.slice(0, 2) : kid ? ["rr", "a"] : ["rr", "r"];
  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "22px 18px 40px" }} data-testid="sounds">
      <TopBar onExit={onExit} />
      <h2 style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 30, margin: "0 0 4px", color: INK }}>{kid ? "Calentamiento de sonidos" : "Mis sonidos"}</h2>
      <p style={{ color: MUTED, fontSize: 14, margin: "0 0 14px" }}>{kid ? "Escucha y repite." : speechReady() ? `Every time ${name} speaks, the app scores each sound. Practice the lowest ones.` : "Listen, copy, and learn how each Spanish sound is made."}</p>
      <div style={{ ...monoLbl(acc) }}>TE RECOMIENDO</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
        {pickNext.map((k) => <button key={k} onClick={() => setDrill(k)} data-sound={k} style={{ ...card, border: `2px solid ${acc}`, cursor: "pointer", textAlign: "left" }}><div style={{ font: `700 24px ${F_NUM}`, color: acc }}>{SOUND_INFO[k].label}</div><div style={{ fontSize: 13, color: INK }}>{SOUND_INFO[k].name}</div></button>)}
      </div>
      <div style={{ ...monoLbl(acc) }}>TODOS LOS SONIDOS</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
        {list.map((k) => {
          const s = stats[k];
          return (
            <button key={k} onClick={() => setDrill(k)} data-sound={k} style={{ ...card, padding: "10px 6px", textAlign: "center", cursor: "pointer" }}>
              <div style={{ font: `700 20px ${F_NUM}`, color: INK }}>{SOUND_INFO[k].label}</div>
              <div style={{ height: 5, background: "#F1E8DB", borderRadius: 4, margin: "6px 6px 4px", overflow: "hidden" }}><div style={{ height: "100%", width: `${s ? s.avg : 0}%`, background: s ? scoreColor(s.avg) : "transparent" }} /></div>
              <div style={{ font: `400 10px ${F_MONO}`, color: MUTED }}>{s && s.n >= 2 ? s.avg : "·"}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- story pictures ----------
function Who({ who, x }) {
  const s = (c) => ({ stroke: NAVY, strokeWidth: 2.2, strokeLinejoin: "round", strokeLinecap: "round", fill: c });
  const skin = "#F2C9A0";
  const person = (dress, hair, long, extra) => (
    <g transform={`translate(${x} 92)`}>
      {long && <path d="M-11 -46 C-16 -30 -14 -18 -10 -12 L10 -12 C14 -18 16 -30 11 -46 Z" {...s(hair)} />}
      <path d="M-13 0 L-9 -28 L9 -28 L13 0 Z" {...s(dress)} />
      <path d="M-5 0 L-5 14 M5 0 L5 14" {...s("none")} strokeWidth="3" />
      <circle cx="0" cy="-38" r="11" {...s(skin)} />
      <path d="M-11 -40 C-11 -54 11 -54 11 -40 C6 -46 -6 -46 -11 -40 Z" {...s(hair)} />
      <circle cx="-4" cy="-38" r="1.4" fill={NAVY} /><circle cx="4" cy="-38" r="1.4" fill={NAVY} />
      <path d="M-3 -33 C-1 -31 1 -31 3 -33" {...s("none")} strokeWidth="1.6" />
      {extra}
    </g>
  );
  switch (who) {
    case "girl": return person("#F7A6C1", "#4A2F25", false, <circle cx="0" cy="-53" r="5" {...s("#4A2F25")} />);
    case "girl2": return person("#86CFC3", "#2B1C16", true);
    case "boy": return person("#FFFFFF", "#6B4A2E", false, <><path d="M-11 -44 C-11 -55 11 -55 11 -45 Z" {...s(RED)} /><path d="M9 -46 L19 -44 L18 -41 L9 -42 Z" {...s(RED)} /><text x="0" y="-9" textAnchor="middle" fontSize="11" fontWeight="700" fill={RED} fontFamily={F_NUM}>6</text></>);
    case "friend": return person("#7ED6A0", "#2B1C16", false);
    case "mom": return person("#B79CE3", "#3A2418", true);
    case "dad": return person("#1F3A5F", "#2B1C16", false);
    case "lady": return person("#E8D8C4", "#B9B4AE", false, <rect x="-8" y="-24" width="16" height="18" rx="2" {...s("#FFFFFF")} />);
    case "robo": return <g transform={`translate(${x - 26} 54)`}><RoboIcon size={52} /><rect x="14" y="50" width="24" height="18" rx="4" fill="#C7D3E3" stroke={NAVY} strokeWidth="2.5" /><path d="M16 68 L14 78 M36 68 L38 78" stroke={NAVY} strokeWidth="4" strokeLinecap="round" /></g>;
    case "dino": return <g transform={`translate(${x - 30} 62)`}><DinoArt /></g>;
    case "dog": return (
      <g transform={`translate(${x} 96)`}>
        <ellipse cx="0" cy="-10" rx="18" ry="10" {...s("#D9583B")} />
        <circle cx="16" cy="-22" r="9" {...s("#D9583B")} />
        <path d="M12 -30 L10 -38 L17 -31 Z" {...s("#A63A22")} />
        <circle cx="19" cy="-23" r="1.5" fill={NAVY} />
        <path d="M-12 -2 L-12 6 M-4 -1 L-4 6 M6 -1 L6 6 M13 -2 L13 6" {...s("none")} strokeWidth="3" />
        <path d="M-18 -12 C-26 -16 -26 -24 -22 -26" {...s("none")} strokeWidth="3" />
      </g>
    );
    case "cat": return <text x={x} y="96" fontSize="44" textAnchor="middle">🐱</text>;
    default: return typeof who === "string" && who.startsWith("e:") ? <text x={x} y="100" fontSize="46" textAnchor="middle">{who.slice(2)}</text> : null;
  }
}
function Scene({ scene, who }) {
  const bg = {
    studio: <><rect width="320" height="180" fill="#FBE3EA" /><rect y="120" width="320" height="60" fill="#E2B98B" /><rect x="190" y="22" width="110" height="80" rx="4" fill="#DDEFF5" stroke="#B9CFD8" strokeWidth="4" /><line x1="10" y1="82" x2="310" y2="82" stroke="#B88A5A" strokeWidth="5" strokeLinecap="round" /></>,
    bedroom: <><rect width="320" height="180" fill="#E6E0F5" /><rect y="128" width="320" height="52" fill="#CDB7A0" /><rect x="214" y="20" width="80" height="62" rx="6" fill="#1F3A5F" stroke="#fff" strokeWidth="5" /><circle cx="270" cy="40" r="10" fill="#FFE9A8" /><circle cx="236" cy="56" r="2" fill="#fff" /><circle cx="250" cy="34" r="1.6" fill="#fff" /><rect x="20" y="96" width="120" height="40" rx="8" fill="#F7A6C1" stroke={NAVY} strokeWidth="2.5" /><rect x="20" y="84" width="34" height="18" rx="6" fill="#fff" stroke={NAVY} strokeWidth="2.5" /></>,
    stage: <><rect width="320" height="180" fill="#3A2340" /><circle cx="160" cy="110" r="78" fill="#FFE9A8" opacity=".35" /><rect y="132" width="320" height="48" fill="#B07A4A" /><path d="M0 0 H70 C60 50 64 110 50 140 H0 Z" fill="#B0413E" /><path d="M320 0 H250 C260 50 256 110 270 140 H320 Z" fill="#B0413E" /><rect width="320" height="16" fill="#8E2F2C" /></>,
    piano: <><rect width="320" height="180" fill="#EAF5F2" /><rect y="130" width="320" height="50" fill="#C9A27A" /><rect x="196" y="56" width="104" height="74" rx="6" fill="#2A2A33" /><rect x="202" y="98" width="92" height="14" fill="#fff" />{[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={208 + k * 15} y="98" width="6" height="8" fill="#2A2A33" />)}<rect x="230" y="64" width="34" height="22" fill="#FFF8E7" /></>,
    field: <><rect width="320" height="180" fill="#9ED3F2" /><rect y="96" width="320" height="84" fill="#52B970" /><path d="M160 104 L250 150 L160 196 L70 150 Z" fill="#D9A066" /><path d="M160 112 L232 150 L160 188 L88 150 Z" fill="#5CC27C" />{[[250, 150], [160, 112], [70, 150]].map(([x, y], k) => <rect key={k} x={x - 6} y={y - 6} width="12" height="12" transform={`rotate(45 ${x} ${y})`} fill="#fff" stroke={NAVY} strokeWidth="2" />)}<circle cx="40" cy="30" r="14" fill="#FFE27A" /></>,
    park: <><rect width="320" height="180" fill="#BFE3F7" /><rect y="118" width="320" height="62" fill="#7ED6A0" /><circle cx="270" cy="34" r="18" fill="#FFE27A" /><rect x="40" y="70" width="12" height="52" fill="#9A6A42" /><circle cx="46" cy="60" r="30" fill="#4FBF7A" /></>,
    kitchen: <><rect width="320" height="180" fill="#FFF3DD" />{Array.from({ length: 10 }, (_, k) => <rect key={k} x={k * 32} y="40" width="30" height="30" fill="none" stroke="#F1DDB8" strokeWidth="2" />)}<rect x="40" y="112" width="240" height="14" rx="4" fill="#C9A27A" stroke={NAVY} strokeWidth="2" /><path d="M140 112 C140 92 180 92 180 112 Z" fill="#E0453A" stroke={NAVY} strokeWidth="2" /></>,
    market: <><rect width="320" height="180" fill="#FFF3DD" /><rect y="132" width="320" height="48" fill="#E4C9A0" />{Array.from({ length: 8 }, (_, k) => <path key={k} d={`M${k * 40} 20 h40 v22 c-10 10 -30 10 -40 0 z`} fill={k % 2 ? "#fff" : "#E0453A"} />)}<rect x="30" y="100" width="260" height="34" fill="#B88A5A" stroke={NAVY} strokeWidth="2" />{Array.from({ length: 12 }, (_, k) => <circle key={k} cx={46 + k * 21} cy="96" r="9" fill={k % 3 === 0 ? "#E0453A" : k % 3 === 1 ? "#F2A21B" : "#7ED6A0"} stroke={NAVY} strokeWidth="1.5" />)}</>,
    workshop: <><rect width="320" height="180" fill="#DDE5EE" /><rect y="130" width="320" height="50" fill="#9AA8B8" />{[[60, 40, 16], [96, 56, 10], [260, 46, 20]].map(([x, y, r], k) => <circle key={k} cx={x} cy={y} r={r} fill="none" stroke="#7C8DA3" strokeWidth="6" strokeDasharray="5 4" />)}</>,
    rain: <><rect width="320" height="180" fill="#C9D3DE" /><rect x="40" y="18" width="240" height="110" rx="8" fill="#8FA3B8" stroke="#fff" strokeWidth="6" />{Array.from({ length: 18 }, (_, k) => <line key={k} x1={56 + (k % 9) * 26} y1={30 + Math.floor(k / 9) * 46} x2={50 + (k % 9) * 26} y2={50 + Math.floor(k / 9) * 46} stroke="#E8F1FA" strokeWidth="3" strokeLinecap="round" />)}<rect y="128" width="320" height="52" fill="#CDB7A0" /></>,
    school: <><rect width="320" height="180" fill="#EAF2E3" /><rect y="132" width="320" height="48" fill="#C9A27A" /><rect x="70" y="18" width="180" height="70" rx="4" fill="#2F5D46" stroke="#8A6A45" strokeWidth="5" /><path d="M90 40 h50 M90 54 h80 M90 68 h36" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" /><circle cx="286" cy="36" r="14" fill="#fff" stroke={NAVY} strokeWidth="2" /><path d="M286 36 V28 M286 36 L292 39" stroke={NAVY} strokeWidth="2" strokeLinecap="round" /></>,
    zoo: <><rect width="320" height="180" fill="#CFEAF7" /><rect y="116" width="320" height="64" fill="#A8D68A" /><circle cx="44" cy="40" r="16" fill="#FFE27A" /><path d="M250 116 V40 M262 116 V40 M274 116 V40 M286 116 V40 M298 116 V40 M244 44 H304" stroke="#8A6A45" strokeWidth="4" /><rect x="20" y="70" width="10" height="48" fill="#9A6A42" /><circle cx="25" cy="62" r="22" fill="#5FB36B" /><text x="270" y="96" fontSize="26" textAnchor="middle">🦒</text><text x="70" y="140" fontSize="22">🐢</text></>,
    night: <><rect width="320" height="180" fill="#1C2847" /><circle cx="262" cy="40" r="20" fill="#FFF2B8" /><circle cx="270" cy="34" r="18" fill="#1C2847" />{[[40, 30], [90, 52], [140, 22], [200, 60], [60, 80], [170, 90], [300, 96], [240, 18]].map(([x, y], k) => <circle key={k} cx={x} cy={y} r="2.2" fill="#FFF" />)}<rect y="134" width="320" height="46" fill="#2E3B5E" /></>,
    snow: <><rect width="320" height="180" fill="#DCE9F5" /><rect y="120" width="320" height="60" fill="#FFFFFF" />{Array.from({ length: 22 }, (_, k) => <circle key={k} cx={(k * 47) % 320} cy={(k * 29) % 115 + 6} r="3" fill="#FFF" stroke="#C5D6E6" strokeWidth="1" />)}<circle cx="270" cy="118" r="16" fill="#FFF" stroke="#C5D6E6" strokeWidth="2" /><circle cx="270" cy="92" r="11" fill="#FFF" stroke="#C5D6E6" strokeWidth="2" /><path d="M270 92 l8 2 l-8 2 z" fill="#F08A3C" /></>,
    garden: <><rect width="320" height="180" fill="#D9F0FB" /><rect y="122" width="320" height="58" fill="#8FCB76" /><circle cx="280" cy="34" r="16" fill="#FFE27A" /><rect x="30" y="64" width="12" height="60" fill="#9A6A42" /><circle cx="36" cy="56" r="26" fill="#5FB36B" />{[[90, "#F48FB1"], [130, "#FFD54F"], [210, "#F06292"], [250, "#FFB74D"]].map(([x, c], k) => <g key={k}><path d={`M${x} 140 V120`} stroke="#3E8E41" strokeWidth="3" /><circle cx={x} cy="116" r="7" fill={c} /></g>)}</>,
  }[scene] || <rect width="320" height="180" fill="#FFF3DD" />;
  const people = who || [];
  const slots = people.map((_, k) => 160 + (k - (people.length - 1) / 2) * 62);
  return (
    <svg viewBox="0 0 320 180" style={{ width: "100%", display: "block", borderRadius: 14 }} data-scene={scene} aria-hidden="true">
      {bg}
      {people.map((w, k) => <Who key={w + k} who={w} x={slots[k]} />)}
    </svg>
  );
}

// ---------- stories ----------
function StoryList({ profile, name, progress, onOpen, onExit }) {
  const acc = accFor(profile.id);
  const list = storiesFor(profile);
  const read = progress.stories || {};
  const [ai, setAi] = useState({ state: "idle" });
  const makeAI = async () => {
    setAi({ state: "loading" });
    try {
      const [srs, log, pl] = await Promise.all([loadSRS(profile.id), loadTutorLog(), loadPlacement(profile.id)]);
      const learner = buildLearnerProfile(profile, name, progress, pl, srs, log);
      const theme = pick(mulberry32(Date.now() % 9973), profile.interests || ["un día divertido"]);
      const raw = await tutorPost("/story", { learner, theme }, 45000);
      const st = cleanAIStory(raw, profile.level === "k5" ? "k5" : "kids");
      if (!st) throw new Error("bad-story");
      await appendTutorLog(st.pages.map((p) => logEntry(profile.id, p.es, p.en, "story")));
      setAi({ state: "idle" });
      onOpen(st);
    } catch (e) { setAi({ state: "error" }); }
  };
  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "22px 18px 40px" }} data-testid="stories">
      <TopBar onExit={onExit} />
      <h2 style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 32, margin: "0 0 4px", color: INK }}>Cuentos</h2>
      <p style={{ color: MUTED, fontSize: 14, margin: "0 0 14px" }}>{profile.level === "k5" ? "Picture stories read out loud. Tap any word to hear it." : "Tap any word for its meaning. Read it out loud and the app listens."}</p>
      {tutorReady() && (
        <button onClick={makeAI} disabled={ai.state === "loading"} data-testid="ai-story" style={{ ...card, width: "100%", textAlign: "left", border: `2px dashed ${acc}`, cursor: "pointer", marginBottom: 14 }}>
          <div style={monoLbl(acc)}>HECHO PARA {name.toUpperCase()}</div>
          <div style={{ fontFamily: F_SERIF, fontSize: 19, color: INK }}>{ai.state === "loading" ? "Escribiendo tu cuento…" : "Un cuento nuevo"}</div>
          <div style={{ fontSize: 13, color: MUTED }}>{ai.state === "error" ? "The tutor couldn't write one right now. Try again in a minute." : "The tutor writes a fresh story with the words you know."}</div>
        </button>
      )}
      <div className="grid gap-3">
        {list.map((s) => {
          const open = storyUnlocked(s, progress);
          const done = read[s.id];
          return (
            <button key={s.id} disabled={!open} onClick={() => onOpen(s)} data-story={s.id} data-open={open ? "1" : "0"} style={{ ...card, display: "flex", gap: 12, alignItems: "center", textAlign: "left", cursor: open ? "pointer" : "default", opacity: open ? 1 : 0.55, border: 0, padding: 10 }}>
              <div style={{ width: 96, flexShrink: 0 }}><Scene scene={s.pages[0].scene} who={s.pages[0].who.slice(0, 2)} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: F_SERIF, fontSize: 18, color: INK, lineHeight: 1.15 }}>{s.title}</div>
                <div style={{ fontSize: 12, color: MUTED }}>{s.title_en} · {s.pages.length} pages</div>
                <div style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".1em", color: done ? "#2E9E5B" : acc, marginTop: 4 }}>{done ? `✓ LEÍDO · ${done.correct}/${s.questions.length}` : open ? "NUEVO" : `SE ABRE AL TERMINAR ${Math.max(1, s.min - 5)} DÍAS`}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
function StoryReader({ story, profile, onDone, onExit }) {
  const kid = profile.level === "k5";
  const acc = accFor(profile.id);
  const [i, setI] = useState(0);
  const [mode, setMode] = useState("read"); // read | quiz | done
  const [gloss, setGloss] = useState(null);
  const [mic, setMic] = useState(false);
  const [q, setQ] = useState(0);
  const [picked, setPicked] = useState(null);
  const [correct, setCorrect] = useState(0);
  const page = story.pages[i];
  useEffect(() => { setGloss(null); setMic(false); if (mode === "read" && kid) { const t = setTimeout(() => speak(page.es, 0.8), 350); return () => clearTimeout(t); } }, [i, mode]);
  useEffect(() => { if (mode === "quiz" && kid && story.questions[q]) { const t = setTimeout(() => speak(story.questions[q].q), 300); return () => clearTimeout(t); } }, [q, mode]);
  useEffect(() => { if (mode === "quiz" && !story.questions[q]) setMode("done"); }, [mode, q]);
  useEffect(() => () => stopAudio(), []);
  useEffect(() => { if (mode === "done") Sound.run(); }, [mode]);
  if (mode === "done") {
    const xp = 20 + 5 * correct;
    return (
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "40px 18px", textAlign: "center" }} data-testid="story-done">
        <Stars n={Math.max(1, correct)} />
        <h2 style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 30, color: INK, margin: "10px 0 4px" }}>¡Cuento terminado!</h2>
        <p style={{ color: MUTED, fontWeight: 700 }}>{correct} of {story.questions.length} answers right · +{xp} XP</p>
        <div style={{ marginTop: 18 }}><ChunkyBtn onClick={() => onDone({ id: story.id, correct, total: story.questions.length, xp, ai: !!story.ai })} full>Volver a los cuentos</ChunkyBtn></div>
      </div>
    );
  }
  if (mode === "quiz") {
    const qq = story.questions[q];
    if (!qq) return null;
    const answered = picked !== null;
    return (
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "22px 18px 40px" }} data-testid="story-quiz">
        <TopBar onExit={onExit} title={`PREGUNTA ${q + 1} / ${story.questions.length}`} color={acc} />
        <div style={{ ...card, textAlign: "center" }}>
          <p style={{ fontFamily: F_SERIF, fontSize: 22, color: INK, margin: "4px 0" }}>{qq.q}</p>
          {qq.en && <p style={{ color: MUTED, fontSize: 13, margin: "0 0 6px" }}>{qq.en}</p>}
          <div className="mb-3 flex justify-center"><AudioBtn text={qq.q} /></div>
          <div className={kid ? "grid grid-cols-3 gap-3" : "grid gap-2"}>
            {qq.options.map((o) => {
              const isAns = o === qq.answer, isPick = o === picked;
              const bgc = !answered ? "#fff" : isAns ? "#E3F5EA" : isPick ? "#FDE3E1" : "#fff";
              return <button key={o} data-qopt={isAns ? "1" : "0"} disabled={answered} onClick={() => { setPicked(o); if (isAns) { setCorrect((c) => c + 1); Sound.chime(); } else Sound.soft(); }} style={{ border: `2px solid ${answered && isAns ? "#2E9E5B" : "#EADFCF"}`, background: bgc, borderRadius: 14, padding: kid ? "16px 0" : "12px 14px", font: kid ? "400 36px system-ui" : "700 16px 'Work Sans', sans-serif", color: INK, cursor: answered ? "default" : "pointer", textAlign: kid ? "center" : "left" }}>{o}</button>;
            })}
          </div>
          {answered && <div style={{ marginTop: 14 }}><ChunkyBtn onClick={() => { setPicked(null); if (q + 1 < story.questions.length) setQ(q + 1); else setMode("done"); }} full color={picked === qq.answer ? "green" : "red"}>{picked === qq.answer ? "¡Correcto! Siguiente" : `Era: ${qq.answer} · Siguiente`}</ChunkyBtn></div>}
        </div>
      </div>
    );
  }
  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "22px 18px 40px" }} data-testid="story-reader" data-page={i}>
      <TopBar onExit={onExit} title={`${story.title.toUpperCase()} · ${i + 1}/${story.pages.length}`} color={acc} />
      <Scene scene={page.scene} who={page.who} />
      <div style={{ ...card, marginTop: 12 }}>
        <p style={{ fontFamily: F_SERIF, fontSize: kid ? 28 : 24, lineHeight: 1.35, color: INK, margin: 0 }}>
          {tokens(page.es).map((t, k) => /\s/.test(t) ? t : (
            <span key={k} data-word={normText(t)} onClick={() => { const g = glossFor(story, t); setGloss({ w: t.replace(/[¿?¡!.,;:«»"“”…]/g, ""), g }); speak(t.replace(/[¿?¡!.,;:«»"“”…]/g, ""), 0.75); }} style={{ cursor: "pointer", borderBottom: glossFor(story, t) ? `2px dotted ${acc}` : "none" }}>{t}</span>
          ))}
        </p>
        {gloss && <div data-testid="gloss" style={{ marginTop: 10, background: "#FFF8E7", borderRadius: 10, padding: "6px 10px", fontSize: 14 }}><b>{gloss.w}</b>{gloss.g ? ` = ${gloss.g}` : " · tap the speaker to hear it again"}</div>}
        <p style={{ color: MUTED, fontSize: 14, margin: "10px 0 0" }}>{page.en}</p>
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <button onClick={() => speak(page.es, 0.8)} data-testid="read-to-me" style={{ border: `2px solid ${acc}`, background: "#fff", color: acc, borderRadius: 12, padding: "8px 12px", fontWeight: 700, display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}><SpeakerIcon size={16} /> Léemelo</button>
          <button onClick={() => speak(page.es, 0.6)} style={{ border: "2px solid #EADFCF", background: "#fff", color: INK, borderRadius: 12, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>Más despacio</button>
          <button onClick={() => setMic((m) => !m)} data-testid="read-myself" style={{ border: "2px solid #EADFCF", background: mic ? "#FDE3E1" : "#fff", color: INK, borderRadius: 12, padding: "8px 12px", fontWeight: 700, display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}><MicIcon /> {kid ? "Repite conmigo" : "Lo leo yo"}</button>
        </div>
        {mic && <div style={{ marginTop: 12 }}><MicCheck es={page.es} onPass={() => { setMic(false); if (i + 1 < story.pages.length) setI(i + 1); }} label={kid ? "Repite" : "Leer en voz alta"} /></div>}
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
        <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} style={{ flex: 1, border: 0, background: "#F1E8DB", color: INK, borderRadius: 14, padding: 12, fontWeight: 700, opacity: i === 0 ? 0.4 : 1, cursor: "pointer" }}>← Atrás</button>
        {i + 1 < story.pages.length
          ? <button onClick={() => setI(i + 1)} data-testid="next-page" style={{ flex: 2, border: 0, background: acc, color: "#fff", borderRadius: 14, padding: 12, fontWeight: 700, cursor: "pointer" }}>Siguiente →</button>
          : <button onClick={() => (story.questions.length ? setMode("quiz") : setMode("done"))} data-testid="to-quiz" style={{ flex: 2, border: 0, background: acc, color: "#fff", borderRadius: 14, padding: 12, fontWeight: 700, cursor: "pointer" }}>{story.questions.length ? "Preguntas →" : "Terminar"}</button>}
      </div>
    </div>
  );
}

// ---------- the dinner phrase ----------
function DinnerCard({ names, dinner, onToggle, accent, stadium }) {
  const t = todayStr();
  const ph = dinnerFor(t);
  const said = (dinner && dinner[t]) || {};
  return (
    <div data-testid="dinner" style={{ ...card, marginTop: 14, border: stadium ? `3px solid ${NAVY}` : 0, boxShadow: stadium ? `0 4px 0 ${NAVY}` : card.boxShadow }}>
      <div style={{ ...monoLbl(accent), display: "flex", justifyContent: "space-between" }}><span>FRASE DE LA CENA</span><span style={{ color: MUTED }}>+{DINNER_XP} XP</span></div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: stadium ? F_NUM : F_SERIF, fontWeight: stadium ? 700 : 400, fontSize: 20, color: INK, lineHeight: 1.2 }}>{ph.es}</div>
          <div style={{ fontSize: 13, color: MUTED }}>{ph.en}</div>
        </div>
        <AudioBtn text={ph.es} />
      </div>
      <div style={{ fontSize: 12, color: MUTED, margin: "10px 0 6px" }}>Who said it at dinner today? Tap their name.</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {PROFILES.map((p) => {
          const on = !!said[p.id];
          const th = themeOf(p.id);
          return <button key={p.id} onClick={() => onToggle(p.id)} data-dinner={p.id} data-on={on ? "1" : "0"} style={{ border: `2px solid ${th.key}`, background: on ? th.key : "#fff", color: INK, borderRadius: 20, padding: "5px 12px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{on ? "✓ " : ""}{names[p.id] || p.label}</button>;
        })}
      </div>
    </div>
  );
}

// ---------- parents' corner ----------
function ParentGate({ onPass, onExit }) {
  const [pct, setPct] = useState(0);
  const timer = useRef(null);
  const start = () => {
    let ticks = 0;
    clearInterval(timer.current);
    timer.current = setInterval(() => { ticks += 1; const p = Math.min(1, ticks / 62); setPct(p); if (p >= 1) { clearInterval(timer.current); onPass(); } }, 40);
  };
  const stop = () => { clearInterval(timer.current); setPct(0); };
  useEffect(() => () => clearInterval(timer.current), []);
  const c = 2 * Math.PI * 52;
  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "22px 18px 40px", textAlign: "center" }} data-testid="gate">
      <TopBar onExit={onExit} />
      <h2 style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 30, color: INK, margin: "10px 0 4px" }}>Para papás</h2>
      <p style={{ color: MUTED, fontSize: 14 }}>Grown-ups only. Press and hold the circle for 3 seconds.</p>
      <button onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()} data-testid="gate-hold" aria-label="Hold to enter"
        style={{ marginTop: 24, width: 130, height: 130, borderRadius: "50%", border: 0, background: "transparent", position: "relative", cursor: "pointer", touchAction: "none", userSelect: "none" }}>
        <svg width="130" height="130" viewBox="0 0 120 120" style={{ position: "absolute", inset: 0 }}><circle cx="60" cy="60" r="52" fill="#fff" stroke="#EADFCF" strokeWidth="8" /><circle cx="60" cy="60" r="52" fill="none" stroke="#1F3A5F" strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 60 60)" /></svg>
        <span style={{ position: "relative", font: `700 12px ${F_MONO}`, letterSpacing: ".1em", color: "#1F3A5F" }}>MANTÉN</span>
      </button>
    </div>
  );
}
function Bar({ label, value, color, testid }) {
  return (
    <div style={{ marginBottom: 8 }} data-bar={testid}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700, color: INK }}><span>{label}</span><span style={{ fontFamily: F_MONO, color: MUTED }}>{value}</span></div>
      <div style={{ height: 8, background: "#F1E8DB", borderRadius: 6, overflow: "hidden", marginTop: 3 }}><div style={{ height: "100%", width: `${Math.max(3, value)}%`, background: color || scoreColor(value), borderRadius: 6 }} /></div>
    </div>
  );
}
function Delta({ now, before, unit }) {
  const d = now - before;
  return <span style={{ font: `400 11px ${F_MONO}`, color: d > 0 ? "#2E9E5B" : d < 0 ? "#D0453A" : MUTED }}>{d > 0 ? "▲" : d < 0 ? "▼" : "="} {Math.abs(d)}{unit} vs last week</span>;
}
function ParentHub({ names, progressMap, placements, onExit, onReview, onStudio, onGoal, startId }) {
  const [pid, setPid] = useState(startId || "papa");
  const [srs, setSrs] = useState(null);
  const [snd, setSnd] = useState({});
  const [report, setReport] = useState({ state: "idle" });
  const [voice, setVoice] = useState(VOICE.voice);
  const [calm, setCalm] = useState(false);
  const [health, setHealth] = useState(null);
  const prof = profileOf(pid);
  const p = progressMap[pid] || defaultProgress;
  const name = names[pid] || prof.label;
  useEffect(() => { setSrs(null); setReport({ state: "idle" }); Promise.all([loadSRS(pid), loadSoundStats(pid)]).then(([a, b]) => { setSrs(a); setSnd(b); }); }, [pid]);
  useEffect(() => { (async () => { try { const r = await window.storage.get("camino3-calm"); setCalm(!!(r && r.value === "1")); } catch (e) {} })(); }, []);
  const st = srs ? reportStats(prof, p, srs, snd, placements[pid]) : null;
  const goal = p.dailyGoal || prof.goal;
  const acc = accFor(pid);
  const dinnerIdeas = st ? (st.weak.filter((w) => w.es.split(" ").length >= 2).slice(0, 3).length ? st.weak.filter((w) => w.es.split(" ").length >= 2).slice(0, 3) : [dinnerFor(todayStr())]) : [];
  const askTutor = async () => {
    setReport({ state: "loading" });
    try {
      const log = await loadTutorLog();
      const learner = buildLearnerProfile(prof, name, p, placements[pid], srs, log);
      const r = await tutorPost("/report", { learner, stats: st }, 30000);
      const ok = r && typeof r.headline === "string";
      if (!ok) throw new Error("bad");
      if (!aiSafeAll(r.headline, r.wins, r.focus, r.dinner)) throw new Error("blocked");
      const dinner = (Array.isArray(r.dinner) ? r.dinner : []).filter((d) => d && typeof d.es === "string").slice(0, 3);
      if (dinner.length) await appendTutorLog(dinner.map((d) => logEntry(pid, d.es, d.en || "", "report")));
      setReport({ state: "done", r: { headline: r.headline.slice(0, 200), wins: (r.wins || []).slice(0, 3).map(String), focus: (r.focus || []).slice(0, 2).map(String), dinner } });
    } catch (e) { setReport({ state: "error" }); }
  };
  const pickVoice = async (v) => { setVoice(v); VOICE.voice = v; VOICE.urls.clear(); try { await window.storage.set("camino3-voicepick", v); } catch (e) {} speak("Hola, ¿cómo estás?"); };
  const toggleCalm = async () => { const v = !calm; setCalm(v); document.documentElement.classList.toggle("ec-calm", v); try { await window.storage.set("camino3-calm", v ? "1" : ""); } catch (e) {} };
  return (
    <div style={{ maxWidth: 560, margin: "0 auto", padding: "22px 18px 50px" }} data-testid="hub">
      <TopBar onExit={onExit} title="PARA PAPÁS" color="#1F3A5F" />
      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {PROFILES.map((x) => <button key={x.id} onClick={() => setPid(x.id)} data-hubtab={x.id} style={{ flex: 1, border: `2px solid ${themeOf(x.id).key}`, background: pid === x.id ? themeOf(x.id).key : "#fff", color: INK, borderRadius: 12, padding: "8px 0", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{names[x.id] || x.label}</button>)}
      </div>
      {!st ? <div style={{ padding: 30, textAlign: "center", color: MUTED }}>…</div> : (
        <>
          <div style={{ ...card, marginBottom: 12 }} data-testid="hub-week" data-minutes={st.minutes} data-lessons={st.lessons}>
            <div style={monoLbl(acc)}>ESTA SEMANA · {name.toUpperCase()}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><b style={{ font: `700 26px ${F_NUM}`, color: INK }}>{st.minutes}</b> <span style={{ color: MUTED }}>min</span><br /><Delta now={st.minutes} before={st.minutes_last_week} unit=" min" /></div>
              <div><b style={{ font: `700 26px ${F_NUM}`, color: INK }}>{st.xp}</b> <span style={{ color: MUTED }}>XP</span><br /><Delta now={st.xp} before={st.xp_last_week} unit="" /></div>
              <div><b style={{ font: `700 22px ${F_NUM}`, color: INK }}>{st.lessons}</b> <span style={{ color: MUTED, fontSize: 13 }}>lessons</span></div>
              <div><b style={{ font: `700 22px ${F_NUM}`, color: INK }}>{st.streak}</b> <span style={{ color: MUTED, fontSize: 13 }}>day streak (best {st.best_streak})</span></div>
              <div><b style={{ font: `700 22px ${F_NUM}`, color: INK }}>{st.words_known}</b> <span style={{ color: MUTED, fontSize: 13 }}>words mastered of {st.words_seen} seen</span></div>
              <div><b style={{ font: `700 22px ${F_NUM}`, color: INK }}>{st.stories}</b> <span style={{ color: MUTED, fontSize: 13 }}>stories read</span></div>
            </div>
          </div>
          <div style={{ ...card, marginBottom: 12 }} data-testid="hub-skills">
            <div style={monoLbl(acc)}>HABILIDADES</div>
            {st.skills.map((s) => <Bar key={s.skill} label={SKILL_NAMES[s.skill]} value={s.score} testid={s.skill} />)}
            <div style={{ fontSize: 11, color: MUTED }}>Updated after every answer. 50 is where everyone starts; the placement test moves it.</div>
          </div>
          <div style={{ ...card, marginBottom: 12 }} data-testid="hub-sounds">
            <div style={monoLbl(acc)}>SONIDOS</div>
            {st.sounds.length ? st.sounds.slice(0, 6).map((s) => <Bar key={s.sound} label={`${SOUND_INFO[s.sound].label} · ${SOUND_INFO[s.sound].name}`} value={s.score} testid={"snd-" + s.sound} />)
              : <p style={{ fontSize: 13, color: MUTED, margin: 0 }}>{speechReady() ? "No graded speaking yet this week." : "Turns on with the voice setup (Part 8 of the guide). Then every time they speak, each sound gets a score."}</p>}
          </div>
          <div style={{ ...card, marginBottom: 12 }} data-testid="hub-dinner">
            <div style={monoLbl(acc)}>PRACTICA EN LA CENA</div>
            {dinnerIdeas.map((d) => <div key={d.es} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "4px 0" }}><div><div style={{ fontWeight: 700 }}>{d.es}</div><div style={{ fontSize: 12, color: MUTED }}>{d.en}</div></div><AudioBtn text={d.es} /></div>)}
            {st.weak.length > 0 && <div style={{ fontSize: 12, color: MUTED, marginTop: 6 }}>Weakest right now: {st.weak.map((w) => w.es).join(", ")}</div>}
          </div>
          {tutorReady() && (
            <div style={{ ...card, marginBottom: 12 }}>
              <div style={monoLbl(acc)}>RESUMEN DEL TUTOR</div>
              {report.state === "done" ? (
                <div data-testid="hub-report">
                  <p style={{ fontWeight: 700, margin: "0 0 6px" }}>{report.r.headline}</p>
                  {report.r.wins.map((w, k) => <p key={"w" + k} style={{ fontSize: 13, margin: "2px 0" }}>✓ {w}</p>)}
                  {report.r.focus.map((w, k) => <p key={"f" + k} style={{ fontSize: 13, margin: "2px 0", color: "#8A5A06" }}>→ {w}</p>)}
                  {report.r.dinner.map((d) => <p key={d.es} style={{ fontSize: 13, margin: "2px 0" }}><b>{d.es}</b> <span style={{ color: MUTED }}>{d.en}</span></p>)}
                </div>
              ) : <button onClick={askTutor} disabled={report.state === "loading"} data-testid="hub-report-btn" style={{ border: `2px solid ${acc}`, background: "#fff", color: acc, borderRadius: 12, padding: "8px 14px", fontWeight: 700, cursor: "pointer" }}>{report.state === "loading" ? "Writing…" : report.state === "error" ? "Couldn't reach the tutor. Try again" : `Write ${name}'s weekly note`}</button>}
            </div>
          )}
          <div style={{ ...card, marginBottom: 12 }} data-testid="hub-settings">
            <div style={monoLbl("#1F3A5F")}>AJUSTES</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{name}'s daily goal</div>
            <div className="grid grid-cols-4 gap-2" style={{ marginBottom: 12 }}>
              {GOAL_OPTIONS.map((g) => <button key={g.xp} onClick={() => onGoal(pid, g.xp)} data-hubgoal={g.xp} data-on={goal === g.xp ? "1" : "0"} style={{ border: `2px solid ${goal === g.xp ? acc : "#EADFCF"}`, background: goal === g.xp ? acc + "18" : "#fff", borderRadius: 12, padding: "6px 0", fontWeight: 700, cursor: "pointer" }}>{g.xp}<div style={{ fontSize: 9, color: MUTED }}>{g.label}</div></button>)}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Voice {speechReady() ? "" : <span style={{ fontWeight: 400, color: MUTED }}>(natural voices turn on in Part 8 of the guide)</span>}</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              {VOICE_CHOICES.map((v) => <button key={v.id} onClick={() => pickVoice(v.id)} data-voice={v.id} disabled={!speechReady()} style={{ flex: 1, border: `2px solid ${voice === v.id ? acc : "#EADFCF"}`, background: "#fff", borderRadius: 12, padding: 8, fontWeight: 700, opacity: speechReady() ? 1 : 0.5, cursor: "pointer" }}>{v.label}</button>)}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, marginBottom: 12, cursor: "pointer" }}><input type="checkbox" checked={calm} onChange={toggleCalm} data-testid="calm" style={{ width: 20, height: 20 }} /> Less motion on this device (no pop-ups or bouncing)</label>
            <div className="grid gap-2">
              <button onClick={onStudio} data-testid="studio-btn" style={{ border: "2px solid #EADFCF", background: "#fff", borderRadius: 12, padding: 10, fontWeight: 700, cursor: "pointer" }}>Grabar mi voz · Mamá's recordings</button>
              <button onClick={onReview} style={{ border: "2px solid #EADFCF", background: "#fff", borderRadius: 12, padding: 10, fontWeight: 700, cursor: "pointer" }}>Revisión de Mamá</button>
              <button onClick={async () => { const h = await tutorHealth(); setHealth({ ...h, speech: VOICE.ready || (await initVoice()) }); }} data-testid="hub-health-btn" style={{ border: "2px solid #EADFCF", background: "#fff", borderRadius: 12, padding: 10, fontWeight: 700, cursor: "pointer" }}>Check connections</button>
              {health && <p data-testid="hub-health" style={{ fontSize: 13, margin: 0, color: health.ok ? "#2E9E5B" : "#D0453A" }}>{health.ok ? `Tutor connected · ${health.model}` : health.why}{" · "}<span style={{ color: health.speech ? "#2E9E5B" : MUTED }}>{health.speech ? "Voices and grading connected" : "Voices and grading not set up"}</span></p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------- Mamá's voice studio ----------
function studioGroups() {
  const k5 = [];
  Object.keys(THEMES).forEach((k) => vocabPool(k, "k5").forEach((w) => { if (w.k5 && k5.length < 40) k5.push(w.es); }));
  const recent = recentSpoken();
  return [
    ...(recent.length ? [{ title: "Se escuchó hace poco", note: "The last things the app said on this device, newest first. Play a lesson with the kids, then come back here to record exactly what they heard.", items: recent }] : []),
    { title: "Misiones del día", items: [...new Set(MISSION_BANK.filter((m) => !m.es.includes("{")).map((m) => m.es))].slice(0, 30) },
    { title: "Palabras de Liam", items: [...new Set(k5)] },
    { title: "Frases de la cena", items: DINNER_PHRASES.map((d) => d[0]) },
  ];
}
const VOICE_LIMIT = 120;
function VoiceStudio({ onExit }) {
  const [index, setIndex] = useState({ ...VOICE.mama });
  const [rec, setRec] = useState(null); // { es, state: recording|review, url, data }
  const [custom, setCustom] = useState("");
  const mrRef = useRef(null);
  const supported = typeof window !== "undefined" && !!window.MediaRecorder && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const count = Object.keys(index).length;
  const startRec = async (es) => {
    stopAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(t)) || "";
      const mr = new window.MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      const chunks = [];
      mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
        const fr = new FileReader();
        fr.onload = () => setRec({ es, state: "review", data: fr.result });
        fr.readAsDataURL(blob);
      };
      mrRef.current = mr;
      mr.start();
      setRec({ es, state: "recording" });
      setTimeout(() => { try { mr.state === "recording" && mr.stop(); } catch (e) {} }, 6000);
    } catch (e) { setRec({ es, state: "error" }); }
  };
  const stopRec = () => { try { mrRef.current && mrRef.current.state === "recording" && mrRef.current.stop(); } catch (e) {} };
  const save = async () => {
    if (!rec || !rec.data) return;
    if (rec.data.length > 220000) { setRec({ ...rec, state: "toolong" }); return; }
    const k = voiceKey(rec.es);
    try { await window.storage.set("camino3-voice-" + k, rec.data); } catch (e) {}
    VOICE.clips.set(k, rec.data);
    const next = { ...index, [k]: { es: rec.es, at: todayStr() } };
    VOICE.mama = next;
    setIndex(next);
    try { await window.storage.set("camino3-voices", JSON.stringify(next)); } catch (e) {}
    setRec(null);
  };
  const remove = async (es) => {
    const k = voiceKey(es);
    const next = { ...index }; delete next[k];
    VOICE.mama = next; VOICE.clips.delete(k); setIndex(next);
    try { await window.storage.delete("camino3-voice-" + k); await window.storage.set("camino3-voices", JSON.stringify(next)); } catch (e) {}
  };
  const row = (es) => {
    const k = voiceKey(es);
    const has = !!index[k];
    const active = rec && rec.es === es;
    return (
      <div key={es} data-studio={k} data-has={has ? "1" : "0"} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderTop: "1px solid #F1E8DB" }}>
        <div style={{ flex: 1, fontWeight: 700, fontSize: 15 }}>{has ? "✓ " : ""}{es}</div>
        {active && rec.state === "recording" ? <button onClick={stopRec} data-testid="studio-stop" style={{ border: 0, background: RED, color: "#fff", borderRadius: 10, padding: "6px 12px", fontWeight: 700 }}>Parar</button>
          : active && rec.state === "review" ? (<>
            <button onClick={() => { const a = audioEl(); a.src = rec.data; a.play().catch(() => {}); }} style={{ border: "2px solid #EADFCF", background: "#fff", borderRadius: 10, padding: "6px 10px", fontWeight: 700 }}>Escuchar</button>
            <button onClick={() => startRec(es)} data-testid="studio-redo" aria-label={"Record again " + es} style={{ border: `2px solid ${RED}`, background: "#fff", color: RED, borderRadius: 10, padding: "6px 10px", fontWeight: 700, display: "inline-flex", gap: 4, alignItems: "center" }}><MicIcon size={13} /> Otra vez</button>
            <button onClick={save} data-testid="studio-save" style={{ border: 0, background: "#2E9E5B", color: "#fff", borderRadius: 10, padding: "6px 12px", fontWeight: 700 }}>Guardar</button>
          </>) : (<>
            {has && <button onClick={() => speak(es)} aria-label={"Play " + es} style={{ border: "2px solid #EADFCF", background: "#fff", borderRadius: 10, padding: "6px 8px" }}><SpeakerIcon size={14} /></button>}
            {has && <button onClick={() => remove(es)} style={{ border: 0, background: "transparent", color: MUTED, fontWeight: 700, fontSize: 12 }}>Borrar</button>}
            <button onClick={() => startRec(es)} disabled={!supported || (!has && count >= VOICE_LIMIT)} data-testid="studio-rec" style={{ border: `2px solid ${RED}`, background: "#fff", color: RED, borderRadius: 10, padding: "6px 10px", fontWeight: 700, display: "inline-flex", gap: 4, alignItems: "center" }}><MicIcon size={13} /> {has ? "Otra vez" : "Grabar"}</button>
          </>)}
      </div>
    );
  };
  return (
    <div style={{ maxWidth: 560, margin: "0 auto", padding: "22px 18px 50px" }} data-testid="studio">
      <TopBar onExit={onExit} title="GRABAR MI VOZ" color="#A8435C" />
      <h2 style={{ fontFamily: F_SERIF, fontWeight: 400, fontSize: 28, color: INK, margin: "0 0 6px" }}>La voz de Mamá</h2>
      <p style={{ color: MUTED, fontSize: 14, margin: "0 0 12px" }}>Record a phrase once and the kids hear your voice instead of the computer's, everywhere it appears in the app. Start with Liam's words. {count}/{VOICE_LIMIT} recorded.</p>
      {!supported && <p style={{ ...card, color: "#8A5A06", fontSize: 13 }}>This browser can't record. Open the app in Safari (iPhone) or Chrome.</p>}
      {rec && rec.state === "error" && <p style={{ color: RED, fontSize: 13 }}>The mic couldn't start. Allow the microphone and try again.</p>}
      {rec && rec.state === "toolong" && <p style={{ color: RED, fontSize: 13 }}>That recording is too large. Keep it short and record again.</p>}
      <div style={{ ...card, marginBottom: 12 }}>
        <div style={monoLbl("#A8435C")}>CUALQUIER FRASE</div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Escribe una frase en español" style={{ flex: 1, border: "2px solid #EADFCF", borderRadius: 10, padding: "8px 10px", fontSize: 16 }} data-testid="studio-custom" />
        </div>
        {custom.trim() && row(custom.trim())}
      </div>
      {studioGroups().map((g) => (
        <div key={g.title} data-group={g.title} style={{ ...card, marginBottom: 12 }}>
          <div style={monoLbl("#A8435C")}>{g.title.toUpperCase()}</div>
          {g.note && <p style={{ color: MUTED, fontSize: 13, margin: "2px 0 6px" }} data-testid="studio-recent-note">{g.note}</p>}
          {g.items.map(row)}
        </div>
      ))}
    </div>
  );
}

// ---------- hot streak banner ----------
function HotBanner() {
  const [show, setShow] = useState(true);
  useEffect(() => { Sound.run(); const t = setTimeout(() => setShow(false), 1600); return () => clearTimeout(t); }, []);
  if (!show) return null;
  return (
    <div className="ec-pop" data-testid="hot" style={{ position: "fixed", left: 0, right: 0, top: 10, display: "flex", justifyContent: "center", pointerEvents: "none", zIndex: 40 }}>
      <div style={{ background: "#fff", color: INK, borderRadius: 16, padding: "6px 16px", fontWeight: 700, boxShadow: "0 10px 30px rgba(0,0,0,.15)" }}>¡En racha! 5 seguidas. Viene un reto.</div>
    </div>
  );
}



// ============================================================
// v14 CORE: 5-month course pace, checkpoints by date, the daily
// "Hoy" plan built from each person's placement, undo helpers.
// ============================================================
const COURSE_START = "2026-12-07"; // Monday of the first week
const LESSONS_PER_WEEK = 6; // Sunday is a light day
function addDays(dateStr, n) { const d = parseLocal(dateStr); d.setDate(d.getDate() + n); return localDate(d); }
// The date by which lesson n should be done at 6 lessons a week.
function lessonTargetDate(n) {
  const k = Math.max(0, n - 1);
  return addDays(COURSE_START, Math.floor(k / LESSONS_PER_WEEK) * 7 + (k % LESSONS_PER_WEEK));
}
const shortDate = (s) => parseLocal(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// A per-day record of what each person did, for the Hoy list.
const DAYLOG_KEEP = 21;
function markDay(p, key, on = true) {
  const t = todayStr();
  const log = { ...(p.daylog || {}) };
  const day = { ...(log[t] || {}) };
  const off = { ...(day.off || {}) };
  if (on) { day[key] = 1; delete off[key]; } else delete day[key];
  day.off = off;
  log[t] = day;
  const ks = Object.keys(log).sort();
  while (ks.length > DAYLOG_KEEP) delete log[ks.shift()];
  return { ...p, daylog: log };
}
function setOff(p, key, on) {
  const t = todayStr();
  const log = { ...(p.daylog || {}) };
  const day = { ...(log[t] || {}) };
  const off = { ...(day.off || {}) };
  if (on) off[key] = 1; else delete off[key];
  day.off = off;
  log[t] = day;
  return { ...p, daylog: log };
}
const dayRec = (p, date) => ((p.daylog || {})[date || todayStr()]) || {};

// Undo today's mission: take back exactly the XP it gave.
const MISSION_XP_DEFAULT = 40;
function undoMission(prev, fallbackXp) {
  const t = todayStr();
  const m = prev.missions || {};
  if (!m[t]) return prev;
  const xp = typeof m[t] === "number" ? m[t] : fallbackXp || MISSION_XP_DEFAULT;
  const missions = { ...m }; delete missions[t];
  const xpLog = { ...(prev.xpLog || {}) };
  xpLog[t] = Math.max(0, (xpLog[t] || 0) - xp);
  return { ...prev, missions, xpLog, xp: Math.max(0, (prev.xp || 0) - xp) };
}

// The next story to read: the first unlocked one not read yet.
function storyOfDay(profile, progress) {
  const read = progress.stories || {};
  return storiesFor(profile).find((s) => storyUnlocked(s, progress) && !read[s.id]) || null;
}

// What each person should do today, built from their placement.
function weakKeys(placement) {
  if (!placement) return [];
  try { return readSkills(placement).focus.map((f) => f.key); } catch (e) { return []; }
}
const OFFLINE_ITEM = {
  papa: { id: "m_drive", icon: "🚗", title: "Podcast o música en español", sub: "On the drive or while you work" },
  k5: { id: "m_bedtime", icon: "🌙", title: "Mamá en español a la hora de dormir", sub: "5 minutes, Spanish only" },
  kids: { id: "m_show", icon: "📺", title: "Un programa en español", sub: "One show or movie with Spanish audio" },
};
function offlineFor(profile) { return profile.id === "papa" ? OFFLINE_ITEM.papa : profile.level === "k5" ? OFFLINE_ITEM.k5 : OFFLINE_ITEM.kids; }
function dailyPlan(profile, progress, ctx) {
  const date = (ctx && ctx.date) || todayStr();
  const placement = ctx && ctx.placement;
  const isK5 = profile.level === "k5";
  if (!placement) {
    return [{ id: "placement", icon: "📝", title: "Prueba de nivel", sub: isK5 ? "3 minutes with Mamá or Papá. Lessons open after this." : "5 minutes. Your lessons open after this.", freq: "Primero", action: "placement", auto: true, done: false }];
  }
  const rec = dayRec(progress, date);
  const off = rec.off || {};
  const weak = weakKeys(placement);
  const sunday = parseLocal(date).getDay() === 0;
  const idx = Math.max(0, daysBetween(COURSE_START, date) || 0);
  const even = idx % 2 === 0;
  const doneDays = doneDaySet(progress).size;
  const next = nextDayFor(progress);
  const srs = (ctx && ctx.srsCount) || 0;
  const items = [];
  const add = (it) => items.push({ ...it, done: !!it.done && !off[it.id] });
  add({ id: "mission", icon: "🎙", title: isK5 ? "¡Al bat! Misión" : "Misión del día", sub: isK5 ? "1 minute with Mamá or Papá" : "2 minutes. Say 3 phrases out loud.", freq: "Diario", action: "mission", auto: true, done: !!(progress.missions || {})[date] });
  const lessonDone = ((progress.lessonLog || {})[date] || 0) > 0;
  if (!sunday && (next <= TOTAL_DAYS || lessonDone)) {
    const topic = TOPICS[Math.min(TOPICS.length - 1, Math.floor((next - 1) / 5))];
    add({ id: "lesson", icon: isK5 ? "⚾" : "📘", title: lessonDone ? "Lección de hoy" : `Lección ${next}`, sub: lessonDone ? "Done. Another one is optional." : (topic ? topic.title : ""), freq: "Lun a sáb", action: "lesson", auto: true, done: lessonDone });
  } else if (sunday && doneDays > 0) {
    add({ id: "practice", icon: "🔁", title: "Repaso del domingo", sub: "A light review of the week", freq: "Domingo", action: "practice", auto: true, done: !!rec.practice });
  }
  const sod = storyOfDay(profile, progress);
  add({ id: "story", icon: "📖", title: "Cuento del día", sub: sod ? sod.title : tutorReady() ? "A brand-new story from the tutor" : "Read your favorite again", freq: "Diario", action: "story", auto: true, done: !!rec.story, weak: weak.includes("listening") || weak.includes("reading") });
  if (!sunday && doneDays > 0 && (srs > 0 || weak.includes("vocab") || rec.practice)) {
    add({ id: "practice", icon: "🎯", title: srs > 0 ? `Práctica · ${srs}` : "Práctica", sub: srs > 0 ? `${srs} weak ${srs === 1 ? "word" : "words"} to fix` : "Words are your focus", freq: srs > 0 ? "Hoy toca" : "Diario", action: "practice", auto: true, done: !!rec.practice, weak: weak.includes("vocab") });
  }
  if (isK5) add({ id: "robo", icon: "🤖", title: "Robo-Amigos", sub: "5 minutes of the robot game", freq: "Diario", action: "robo", auto: true, done: !!rec.robo });
  if (tutorReady()) {
    const daily = weak.includes("speaking") || sunday;
    if (daily || even) add({ id: "conversa", icon: "💬", title: isK5 ? "Habla con Robo" : "Conversa", sub: isK5 ? "A short chat with Robo" : "5 minutes chatting with the tutor", freq: daily ? (sunday ? "Domingo" : "Diario") : "Cada 2 días", action: "conversa", auto: true, done: !!rec.conversa, weak: weak.includes("speaking") });
  }
  if (VOICE.ready) {
    const daily = weak.includes("speaking") || weak.includes("listening");
    if (daily || !even) add({ id: "sounds", icon: "🔊", title: "Mis sonidos", sub: "Pronunciation coach", freq: daily ? "Diario" : "Cada 2 días", action: "sounds", auto: true, done: !!rec.sounds, weak: daily });
  }
  const dn = ((ctx && ctx.dinner) || {})[date] || {};
  add({ id: "dinner", icon: "🍽️", title: "Frase de la cena", sub: "Say tonight's phrase at dinner", freq: "Diario", action: "dinner", auto: true, done: !!dn[profile.id] });
  const o = offlineFor(profile);
  add({ ...o, freq: "Diario", action: "manual", auto: false, done: !!rec[o.id] });
  return items;
}
// The same rules, written out for Mi plan.
function weeklySchedule(profile, placement) {
  const weak = weakKeys(placement);
  const isK5 = profile.level === "k5";
  const daily = [isK5 ? "🎙 ¡Al bat! Misión, 1 minute" : "🎙 Misión del día, 2 minutes", isK5 ? "⚾ One short lesson (Monday to Saturday)" : "📘 One lesson, 12 to 15 minutes (Monday to Saturday)", "📖 Cuento del día", "🍽️ Frase de la cena", offlineFor(profile).icon + " " + offlineFor(profile).title];
  if (isK5) daily.push("🤖 Robo-Amigos, 5 minutes");
  const other = [];
  const why = [];
  if (tutorReady()) { if (weak.includes("speaking")) { daily.push("💬 Conversa"); why.push("Speaking is a focus, so Conversa is every day."); } else other.push("💬 Conversa"); }
  if (VOICE.ready) { if (weak.includes("speaking") || weak.includes("listening")) { daily.push("🔊 Mis sonidos"); why.push("Mis sonidos is every day to train your ear and pronunciation."); } else other.push("🔊 Mis sonidos"); }
  if (weak.includes("vocab")) { daily.push("🎯 Práctica"); why.push("Words are a focus, so Práctica is every day."); }
  if (weak.includes("listening") || weak.includes("reading")) why.push("Read the Cuento del día out loud and tap 🔊 before reading.");
  if (weak.includes("grammar")) why.push("Grammar is a focus: read La Regla twice before each lesson.");
  return {
    daily, other,
    sunday: [isK5 ? "🎙 ¡Al bat! Misión" : "🎙 Misión del día", "🔁 Repaso del domingo (no new lesson)", "📖 Cuento del día", ...(tutorReady() ? ["💬 Conversa"] : []), "🍽️ Frase de la cena", offlineFor(profile).icon + " " + offlineFor(profile).title],
    whenNeeded: ["🎯 Práctica when weak words show up"],
    why,
  };
}


// ---------- v14: Hoy, the daily checklist. Tap opens the activity; it checks itself off. ----------
function HoyList({ items, onAction, onUncheck, onCheck, accent, kid }) {
  const [menu, setMenu] = useState(null);
  const done = items.filter((i) => i.done).length;
  const all = items.length;
  const pct = all ? Math.round((done / all) * 100) : 0;
  const tap = (it) => {
    if (it.done) { setMenu(menu === it.id ? null : it.id); return; }
    setMenu(null);
    if (it.auto) onAction(it); else onCheck(it);
  };
  return (
    <div data-testid="hoy" data-done={done} data-total={all} style={{ background: "#fff", borderRadius: 16, boxShadow: cardShadow, padding: "14px 14px 8px", marginBottom: 14, border: kid ? `3px solid ${NAVY}` : 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
        <div style={{ font: `700 11px ${F_MONO}`, letterSpacing: ".14em", color: accent }}>HOY · MI LISTA</div>
        <div style={{ font: `700 12px ${F_MONO}`, color: done === all ? "#2E9E5B" : MUTED }} data-testid="hoy-count">{done} DE {all}</div>
      </div>
      <div style={{ height: 6, background: "#F1E8DB", borderRadius: 6, overflow: "hidden", marginBottom: 6 }}><div style={{ height: "100%", width: pct + "%", background: done === all ? "#2E9E5B" : accent, borderRadius: 6, transition: "width .4s" }} /></div>
      {done === all && all > 1 && <div data-testid="hoy-all" style={{ textAlign: "center", fontWeight: 700, color: "#2E9E5B", fontSize: 14, padding: "4px 0" }}>¡Todo listo por hoy! 🎉</div>}
      {items.map((it) => (
        <div key={it.id} style={{ borderTop: "1px solid #F1E8DB" }}>
          <button onClick={() => tap(it)} data-hoy={it.id} data-done={it.done ? "1" : "0"} aria-label={(it.done ? "Done: " : "") + it.title}
            style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, background: "transparent", border: 0, padding: kid ? "11px 2px" : "9px 2px", textAlign: "left", cursor: "pointer", color: INK }}>
            <span aria-hidden="true" style={{ width: kid ? 30 : 26, height: kid ? 30 : 26, borderRadius: "50%", flexShrink: 0, border: `2.5px solid ${it.done ? "#2E9E5B" : "#CDBFAA"}`, background: it.done ? "#2E9E5B" : "#fff", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 15 }}>{it.done ? "✓" : ""}</span>
            <span style={{ fontSize: kid ? 22 : 19, flexShrink: 0 }} aria-hidden="true">{it.icon}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 700, fontSize: kid ? 17 : 15, color: it.done ? MUTED : INK, textDecoration: it.done ? "line-through" : "none" }}>{it.title}</span>
              <span style={{ display: "block", fontSize: 12, color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.sub}</span>
            </span>
            <span style={{ font: `700 9px ${F_MONO}`, letterSpacing: ".06em", color: it.weak ? "#B5523B" : MUTED, background: it.weak ? "#FBE7E1" : "#F6F0E6", borderRadius: 8, padding: "3px 6px", whiteSpace: "nowrap", flexShrink: 0 }}>{(it.weak ? "★ " : "") + it.freq.toUpperCase()}</span>
          </button>
          {menu === it.id && it.done && (
            <div data-testid="hoy-menu" style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "0 0 10px" }}>
              {it.auto && it.action !== "dinner" && it.action !== "mission" && <button onClick={() => { setMenu(null); onAction(it); }} style={{ border: `2px solid ${accent}`, background: "#fff", color: accent, borderRadius: 10, padding: "5px 10px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Abrir otra vez</button>}
              <button onClick={() => { setMenu(null); onUncheck(it); }} data-testid="hoy-uncheck" style={{ border: "2px solid #CDBFAA", background: "#fff", color: INK, borderRadius: 10, padding: "5px 10px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{it.id === "mission" ? "Deshacer misión" : "Desmarcar"}</button>
            </div>
          )}
        </div>
      ))}
      <div style={{ fontSize: 11, color: MUTED, padding: "6px 2px 4px" }}>Tap an item to start it. It checks itself off when you finish. ★ = picked for you from your Prueba de nivel.</div>
    </div>
  );
}

// ---------- v14: undo row under a finished mission ----------
function MissionUndo({ onUndo, kid }) {
  const [ask, setAsk] = useState(false);
  return (
    <div style={{ textAlign: "center", marginTop: 6 }}>
      {!ask ? (
        <button onClick={() => setAsk(true)} data-testid="mission-undo" style={{ border: 0, background: "transparent", color: MUTED, fontWeight: 700, fontSize: kid ? 14 : 13, textDecoration: "underline", cursor: "pointer", padding: 4 }}>Deshacer</button>
      ) : (
        <div style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>¿Deshacer la misión de hoy?</span>
          <button onClick={() => { setAsk(false); onUndo(); }} data-testid="mission-undo-yes" style={{ border: 0, background: RED, color: "#fff", borderRadius: 10, padding: "5px 12px", fontWeight: 700, cursor: "pointer" }}>Sí, deshacer</button>
          <button onClick={() => setAsk(false)} style={{ border: "2px solid #CDBFAA", background: "#fff", borderRadius: 10, padding: "4px 12px", fontWeight: 700, cursor: "pointer" }}>No</button>
        </div>
      )}
    </div>
  );
}

// ---------- v14: lessons wait for the Prueba de nivel ----------
function PlacementLock({ onPlacement, kid }) {
  return (
    <button onClick={onPlacement} data-testid="lesson-locked" style={{ display: "block", width: "100%", textAlign: "left", marginTop: 14, background: "#F6F0E6", color: INK, borderRadius: 16, padding: "14px 16px", border: "2px dashed #CDBFAA", cursor: "pointer" }}>
      <div style={{ font: `700 10px ${F_MONO}`, letterSpacing: ".14em", color: MUTED, marginBottom: 4 }}>🔒 LECCIONES</div>
      <div style={{ fontWeight: 700, fontSize: kid ? 18 : 16 }}>Primero: la Prueba de nivel</div>
      <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>{kid ? "It finds where he starts and builds his daily plan." : "It finds where you start and builds your daily plan around you."}</div>
    </button>
  );
}


// ============================================================
// APP ROOT
// ============================================================
const IDLE_MS = 10 * 60 * 1000;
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
  const [picking, setPicking] = useState(false);
  const [solo, setSolo] = useState(null);
  const [soundOn, setSoundOn] = useState(true);
  const [toast, setToast] = useState(null);
  const [pickFromHome, setPickFromHome] = useState(false);
  const [dinner, setDinner] = useState({});
  const [story, setStory] = useState(null);
  const actRef = useRef(null);
  const dinnerBusy = useRef(false);
  const roboStart = useRef(null);
  const storyFromHoy = useRef(false);
  const [, setTick] = useState(0);
  const busyRef = useRef(false);
  busyRef.current = !!(activeDay || activeGame);
  const soloRef = useRef(null);
  soloRef.current = solo;

  useEffect(() => {
    (async () => {
      const n = await loadNames();
      setNames(n);
      let last = "papa";
      try { const r = await window.storage.get("camino3-lastprofile"); if (r && r.value) last = r.value; } catch (e) {}
      const map = {};
      const pl = {};
      for (const p of PROFILES) { map[p.id] = await loadProgress(p.id); pl[p.id] = await loadPlacement(p.id); }
      let soloId = null;
      try { const r = await window.storage.get("camino3-solo"); if (r && r.value && PROFILES.some((p) => p.id === r.value)) soloId = r.value; } catch (e) {}
      let snd = true;
      try { const r = await window.storage.get("camino3-sound"); if (r && r.value === "off") snd = false; } catch (e) {}
      Sound.setOn(snd);
      setSoundOn(snd);
      setSolo(soloId);
      setProgressMap(map);
      setPlacements(pl);
      setProfileId(soloId || last);
      setPicking(!soloId);
      setLoaded(true);
    })();
    try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => getSpanishVoice(); } catch (e) {}
    initVoice().then(() => setTick((x) => x + 1));
    loadDinner().then(setDinner);
    (async () => { try { const r = await window.storage.get("camino3-calm"); if (r && r.value === "1") document.documentElement.classList.add("ec-calm"); } catch (e) {} })();
  }, []);
  useEffect(() => { if (!activeGame && !activeDay) loadDinner().then(setDinner); }, [activeGame, activeDay]);
  // Minutes practiced, for the parents' report: counted while a lesson, mission, story or game is open.
  useEffect(() => {
    const NOT_PRACTICE = ["parents", "parents-gate", "studio", "review", "plan", "protocol", "stories"];
    const practicing = !!activeDay || (activeGame && !NOT_PRACTICE.includes(activeGame));
    if (practicing && !actRef.current && profileId) actRef.current = { pid: profileId, t0: Date.now(), on: !document.hidden };
    if (!practicing && actRef.current) {
      const { pid, t0, on } = actRef.current;
      actRef.current = null;
      if (!on) return;
      const secs = Math.min(1800, Math.round((Date.now() - t0) / 1000));
      if (secs >= 5) setProgressMap((prev) => {
        const p = { ...(prev[pid] || defaultProgress) };
        const t = todayStr();
        p.timeLog = { ...(p.timeLog || {}), [t]: ((p.timeLog || {})[t] || 0) + secs };
        const k = Object.keys(p.timeLog).sort(); while (k.length > 70) delete p.timeLog[k.shift()];
        saveProgress(pid, p);
        return { ...prev, [pid]: p };
      });
    }
  }, [activeDay, activeGame, profileId]);
  // Phone locked or app in the background: pause the minutes, resume when it comes back.
  useEffect(() => {
    const onVis = () => {
      const a = actRef.current;
      if (!a) return;
      if (document.hidden && a.on) {
        const secs = Math.min(1800, Math.round((Date.now() - a.t0) / 1000));
        a.on = false;
        if (secs >= 5) setProgressMap((prev) => {
          const p = { ...(prev[a.pid] || defaultProgress) };
          const t = todayStr();
          p.timeLog = { ...(p.timeLog || {}), [t]: ((p.timeLog || {})[t] || 0) + secs };
          saveProgress(a.pid, p);
          return { ...prev, [a.pid]: p };
        });
      } else if (!document.hidden && !a.on) { a.on = true; a.t0 = Date.now(); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  useEffect(() => {
    (async () => {
      const raw = await loadProtocol();
      const rolled = rolloverProtocol(raw);
      setProtocol(rolled);
      if (rolled.weekKey !== raw.weekKey) saveProtocol(rolled);
    })();
  }, []);
  // Left open past midnight: redraw so today's keyboard and Liam's line score start fresh.
  useEffect(() => {
    let day = todayStr();
    const t = setInterval(() => { const d = todayStr(); if (d !== day) { day = d; setTick((x) => x + 1); } }, 60000);
    return () => clearInterval(t);
  }, []);
  // Shared phone or iPad: after 10 minutes away, ask who is practicing again.
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > IDLE_MS && !soloRef.current && !busyRef.current) { setPickFromHome(false); setPicking(true); }
      hiddenAt = 0;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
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
  CURRENT_PID = profile.id;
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
  const unsignProtocol = (id) => {
    setProtocol((prev) => {
      const p = prev || { ...defaultProtocol };
      const signed = { ...(p.signed || {}) }; delete signed[id];
      const np = { ...p, signed };
      if (np.counted && Object.keys(signed).length < PROTOCOL_ITEMS.length) { np.streak = Math.max(0, (np.streak || 0) - 1); np.counted = false; }
      saveProtocol(np);
      return np;
    });
  };
  const switchProfile = (pid) => {
    setProfileId(pid);
    setActiveDay(null);
    setActiveGame(null);
    setToast(null);
    try { window.storage.set("camino3-lastprofile", pid); } catch (e) {}
  };
  const rename = (pid, name) => { const n = { ...names, [pid]: name }; setNames(n); saveNames(n); };
  const pickProfile = (pid, only) => {
    switchProfile(pid);
    setPicking(false);
    const s = only ? pid : null;
    setSolo(s);
    try { window.storage.set("camino3-solo", s || ""); } catch (e) {}
  };
  const toggleSound = () => {
    const v = !soundOn;
    setSoundOn(v);
    Sound.setOn(v);
    try { window.storage.set("camino3-sound", v ? "on" : "off"); } catch (e) {}
    if (v) Sound.chime();
  };
  // Toast + sound when today's keyboard fills (or Liam hits his home run), or a week earns a stamp.
  const noteGains = (before, after, city, quiet) => {
    const goal = after.dailyGoal || profile.goal;
    const b = todayXP(before), a = todayXP(after);
    const filled = a > b && b < goal && a >= goal;
    const stadium = themeOf(profile.id).kind === "stadium";
    if (!filled && !city) return;
    let text;
    if (city && filled) text = `¡Nuevo sello: ${city}! Y teclado completo.`;
    else if (city) text = `¡Nuevo sello! ${city}`;
    else text = stadium ? "¡Llegaste a home! Meta de hoy cumplida." : "¡Bravo! Teclado completo.";
    setToast({ text, kind: stadium ? "stadium" : "journal", k: Date.now() });
    if (quiet) return;
    if (filled) { if (stadium) Sound.cheer(); else Sound.run(); } else Sound.chime();
  };
  const startDay = (dnum) => {
    if (!placements[profile.id]) { setActiveGame("placement"); return; }
    setActiveDay(buildDay(dnum, adaptProfile(profile, progress))); setIsPractice(false);
  };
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

  const updateProgress = (fn) => {
    const pid = profile.id;
    setProgressMap((prev) => {
      const before = prev[pid] || defaultProgress;
      const p = fn({ ...before });
      saveProgress(pid, p);
      Promise.resolve().then(() => noteGains(before, p, null));
      return { ...prev, [pid]: p };
    });
  };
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
      p.missions = { ...(p.missions || {}), [todayStr()]: 10 * results.length + 10 };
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
  const setGoalFor = (pid, xp) => setProgressMap((prev) => { const p = { ...(prev[pid] || defaultProgress), dailyGoal: xp }; saveProgress(pid, p); return { ...prev, [pid]: p }; });
  const finishStory = (res) => {
    updateProgress((p) => {
      const stories = { ...(p.stories || {}) };
      if (!res.ai) stories[res.id] = { date: todayStr(), correct: res.correct };
      p.stories = stories;
      p.aiStories = (p.aiStories || 0) + (res.ai ? 1 : 0);
      p = markDay(p, "story");
      let m = p.mastery || seedMastery(placements[profile.id]);
      for (let k = 0; k < (res.total || 0); k++) m = updateMastery(m, "reading", k < res.correct, false);
      p.mastery = m;
      return applyActivity(p, res.xp);
    });
    setStory(null);
    setActiveGame("stories");
  };
  const toggleDinner = async (pid) => {
    if (dinnerBusy.current) return;
    dinnerBusy.current = true;
    try {
    const d = await loadDinner();
    const t = todayStr();
    const day = { ...(d[t] || {}) };
    const xpGiven = { ...(day._xp || {}) };
    const on = !day[pid];
    if (on) day[pid] = true; else delete day[pid];
    let award = false;
    if (on && !xpGiven[pid]) { xpGiven[pid] = true; award = true; }
    day._xp = xpGiven;
    d[t] = day;
    setDinner({ ...d });
    await saveDinner(d);
    if (award) {
      Sound.chime();
      setProgressMap((prev) => { const p = applyActivity({ ...(prev[pid] || defaultProgress) }, DINNER_XP); saveProgress(pid, p); return { ...prev, [pid]: p }; });
    }
    } finally { dinnerBusy.current = false; }
  };
  const startTutorSession = (d) => {
    setActiveDay({ day: 0, title: d.title, unitTitle: "Tutor", unitColor: "#6D28D9", rule: { title: "", points: [] }, exercises: d.exercises, note: d.note });
    setIsPractice(true);
    setActiveGame(null);
  };
  const finishConversa = (res) => {
    const kidTurns = res.turns.filter((t) => t.who === "kid").length;
    updateProgress((p) => markDay(applyActivity(p, 10 * kidTurns + 10), "conversa"));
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
  const hoy = dailyPlan(profile, progress, { placement: placements[profile.id], srsCount, dinner, date: todayStr() });
  const openArcade = (g) => { if (g === "robo") roboStart.current = Date.now(); setActiveGame(g); };
  const onHoy = (it) => {
    switch (it.action) {
      case "placement": setActiveGame("placement"); break;
      case "mission": setActiveGame("mission"); break;
      case "lesson": startDay(Math.min(nextDayFor(progress), TOTAL_DAYS)); break;
      case "practice": startPractice(); break;
      case "story": { const s = storyOfDay(profile, progress); if (s && !it.done) { storyFromHoy.current = true; setStory(s); setActiveGame("story"); } else setActiveGame("stories"); break; }
      case "conversa": setActiveGame("conversa"); break;
      case "sounds": setActiveGame("sounds"); break;
      case "robo": openArcade("robo"); break;
      case "dinner": toggleDinner(profile.id); break;
      default: break;
    }
  };
  const onHoyCheck = (it) => updateProgress((p) => markDay(p, it.id));
  const onHoyUncheck = (it) => {
    if (it.id === "mission") { onUndoMission(); return; }
    if (it.id === "dinner") { toggleDinner(profile.id); return; }
    if (!it.auto) { updateProgress((p) => markDay(p, it.id, false)); return; }
    updateProgress((p) => setOff(p, it.id, true));
  };
  const onUndoMission = () => { const n = missionPhrases(profile, displayName, progress, todayStr()).length; updateProgress((p) => undoMission(p, 10 * n + 10)); };
  const handleComplete = (xpEarned, srResults, extra) => {
    const pid = profile.id;
    setProgressMap((prev) => {
    const before = prev[pid] || defaultProgress;
    let p = { ...before };
    if (!isPractice && activeDay.day > 0 && !p.completed.includes(activeDay.day)) p.completed = [...p.completed, activeDay.day];
    p = applyActivity(p, xpEarned + (isPractice ? 0 : 20));
    p = isPractice ? markDay(p, "practice") : setOff(p, "lesson", false);
    if (extra && Array.isArray(extra.events) && extra.events.length) {
      let m = p.mastery || seedMastery(placements[pid]);
      extra.events.forEach((e) => { m = updateMastery(m, e.skill, e.ok, e.retry); });
      p.mastery = m;
    }
    if (!isPractice && activeDay.day > 0 && extra && typeof extra.firstTryPct === "number") {
      p.acc = [...(p.acc || []), extra.firstTryPct].slice(-6);
      const t = todayStr();
      p.lessonLog = { ...(p.lessonLog || {}), [t]: ((p.lessonLog || {})[t] || 0) + 1 };
      const lk = Object.keys(p.lessonLog).sort(); while (lk.length > 70) delete p.lessonLog[lk.shift()];
    }
    if (profile.level === "k5" && extra && extra.runs > 0) {
      const t = todayStr();
      p.runs = (p.runs || 0) + extra.runs;
      p.runlog = { ...(p.runlog || {}), [t]: ((p.runlog || {})[t] || 0) + extra.runs };
      const rk = Object.keys(p.runlog).sort();
      while (rk.length > 21) delete p.runlog[rk.shift()];
    }
    let city = null;
    if (!isPractice && activeDay.day > 0 && profile.level !== "k5" && !(before.completed || []).includes(activeDay.day)) {
      const w = Math.floor((activeDay.day - 1) / 5);
      if (stampsFor(p).some((s) => s.w === w) && !(p.stampDates || {})[w]) {
        p.stampDates = { ...(p.stampDates || {}), [w]: todayStr() };
        city = WEEK_CITIES[w % WEEK_CITIES.length];
      }
    }
    saveProgress(pid, p);
    Promise.resolve().then(() => noteGains(before, p, city, true));
    return { ...prev, [pid]: p };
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
    return <div style={{ minHeight: "100vh", background: "#FFFAF3", display: "flex", alignItems: "center", justifyContent: "center", color: "#6B6455", fontWeight: 700, fontFamily: "system-ui, sans-serif" }}>Cargando el camino…</div>;
  }

  const cardIndex = activeDay && !isPractice && activeDay.day > 0 && !(progress.completed || []).includes(activeDay.day) ? (progress.completed || []).length : null;
  return (
    <div className={`ec ec-${profile.id} min-h-screen`} style={{ background: "#FFFAF3", fontFamily: "'Work Sans', system-ui, sans-serif", "--acc": themeOf(profile.id).acc }}>
      <style>{EC_CSS + THEME_CSS}</style>
      {picking ? (
        <Picker names={names} lastId={profileId} solo={solo} onPick={pickProfile} onBack={pickFromHome ? () => setPicking(false) : null} />
      ) : activeGame === "robo" ? (
        <RoboRescate profile={profile} names={names} progress={progress} protocol={protocol} onExit={() => { const s = roboStart.current; roboStart.current = null; if (s && Date.now() - s >= 45000) updateProgress((p) => markDay(p, "robo")); setActiveGame(null); }} />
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
      ) : activeGame === "stories" ? (
        <StoryList profile={profile} name={displayName} progress={progress} onOpen={(s) => { setStory(s); setActiveGame("story"); }} onExit={() => setActiveGame(null)} />
      ) : activeGame === "story" && story ? (
        <StoryReader key={story.id} story={story} profile={profile} onDone={(r) => { const h = storyFromHoy.current; storyFromHoy.current = false; finishStory(r); if (h) setActiveGame(null); }} onExit={() => { const h = storyFromHoy.current; storyFromHoy.current = false; setStory(null); setActiveGame(h ? null : "stories"); }} />
      ) : activeGame === "sounds" ? (
        <SoundCoach profile={profile} name={displayName} onExit={() => setActiveGame(null)} onXP={(x) => updateProgress((p) => markDay(applyActivity(p, x), "sounds"))} />
      ) : activeGame === "parents-gate" ? (
        <ParentGate onPass={() => setActiveGame("parents")} onExit={() => setActiveGame(null)} />
      ) : activeGame === "parents" ? (
        <ParentHub names={names} progressMap={progressMap} placements={placements} startId={profile.id} onExit={() => setActiveGame(null)} onReview={() => setActiveGame("review")} onStudio={() => setActiveGame("studio")} onGoal={setGoalFor} />
      ) : activeGame === "studio" ? (
        <VoiceStudio onExit={() => setActiveGame("parents")} />
      ) : activeGame === "review" ? (
        <MamaReview names={names} onExit={() => setActiveGame(null)} />
      ) : activeGame === "protocol" ? (
        protocol ? <FamilyProtocol protocol={protocol} onSign={signProtocol} onUnsign={unsignProtocol} onExit={() => setActiveGame(null)} />
        : <div className="min-h-screen flex items-center justify-center text-slate-500 font-extrabold">🏡 …</div>
      ) : activeDay ? (
        <Lesson dayData={activeDay} profile={profile} isPractice={isPractice} cardIndex={cardIndex}
          onExit={() => { setActiveDay(null); setIsPractice(false); }} onComplete={handleComplete} />
      ) : (
        <Home profile={profile} names={names} progress={progress} progressMap={progressMap} allProfiles={PROFILES} placement={placements[profile.id]}
          onSwitch={() => { setPickFromHome(true); setPicking(true); }} onStories={() => setActiveGame("stories")} onSounds={() => setActiveGame("sounds")} onParents={() => setActiveGame("parents-gate")} dinner={dinner} onDinner={toggleDinner} onRename={rename} soundOn={soundOn} onSound={toggleSound} onStartDay={startDay} onPractice={startPractice} onArcade={openArcade} srsCount={srsCount} hoy={hoy} onHoy={onHoy} onHoyCheck={onHoyCheck} onHoyUncheck={onHoyUncheck} onUndoMission={onUndoMission} protocol={protocol} onProtocol={() => setActiveGame("protocol")}
          onPlacement={() => setActiveGame("placement")} onPlan={() => setActiveGame("plan")} onMission={() => setActiveGame("mission")}
          onTutor={() => setActiveGame("tutor")} onConversa={() => setActiveGame("conversa")} onReview={() => setActiveGame("review")} reviewCount={reviewCount} />
      )}
      {!picking && !activeDay && !activeGame && progress.celebrate && <StreakCelebration data={progress.celebrate} name={displayName} onClose={clearCelebrate} />}
      {!picking && <GoalToast toast={toast} onDone={() => setToast(null)} />}
    </div>
  );
}
