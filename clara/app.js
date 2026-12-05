// Clara — a voice assistant for my mom, powered by Claude.
// One file on purpose (no build step): state, voice loop, streaming, storage, UI.
'use strict';

const VERSION = 'v1';
const CFG = Object.assign({ apiBase: '' }, window.CLARA_CONFIG || {});
const $ = (s, r = document) => r.querySelector(s);
const params = new URLSearchParams(location.search);
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

// ------------------------------------------------------------------ text

const STR = {
  es: {
    'setup.title': 'Hola, soy Clara',
    'setup.lead': 'Tu asistente de voz. Pregúntame lo que quieras, en voz alta, sin esperas ni anuncios.',
    'setup.installTitle': 'Primero, ponme en tu pantalla de inicio',
    'setup.install1': 'Toca el botón Compartir',
    'setup.install2': 'Elige «Añadir a pantalla de inicio»',
    'setup.install3': 'Abre Clara desde el icono nuevo',
    'setup.codeTitle': 'Código de acceso',
    'setup.codePh': 'El código que te han dado',
    'setup.connect': 'Conectar',
    'setup.checking': 'Comprobando…',
    'setup.badCode': 'Ese código no funciona. Revísalo.',
    'setup.demo': 'Probar la demo',
    'a11y.new': 'Nueva conversación', 'a11y.history': 'Conversaciones', 'a11y.settings': 'Ajustes',
    'a11y.photo': 'Enseñar una foto', 'a11y.talk': 'Hablar con Clara', 'a11y.type': 'Escribir', 'a11y.close': 'Cerrar',
    idle: 'Toca para hablar',
    listening: 'Te escucho…',
    listeningManual: 'Te escucho… toca cuando termines',
    transcribing: 'Un momento…',
    thinking: 'Pensando…',
    searching: 'Buscando en internet…',
    speaking: 'Hablando · toca para parar',
    followup: 'Toca para seguir hablando',
    noHear: 'No te he oído. Toca y vuelve a intentarlo.',
    'greet.m': 'Buenos días', 'greet.a': 'Buenas tardes', 'greet.e': 'Buenas noches',
    emptyLead: 'Toca el botón de abajo y háblame. También puedes enseñarme una foto.',
    suggest: ['¿Qué puedo cocinar con arroz, pollo y pimientos?', 'Cuéntame una curiosidad sobre los delfines', '¿Cómo hago una videollamada por WhatsApp?', '¿Qué tiempo hará mañana en Madrid?'],
    repeat: 'Repetir',
    photoReady: 'Foto lista. Toca el botón y pregúntame por ella.',
    photoRemoved: 'Foto quitada',
    describePhoto: '¿Qué ves en esta foto?',
    'type.title': 'Escribir', 'type.ph': 'Escribe tu pregunta…', 'type.send': 'Enviar',
    'history.title': 'Conversaciones', 'history.empty': 'Todavía no hay conversaciones.', 'history.delete': 'Borrar',
    'history.confirm': '¿Borrar esta conversación?', 'history.photo': 'Foto',
    'settings.title': 'Ajustes', 'settings.size': 'Tamaño del texto', 'settings.voice': 'Voz de Clara',
    'settings.voiceHint': 'En iPhone hay voces más naturales en Ajustes › Accesibilidad › Contenido leído › Voces › Español.',
    'settings.rate': 'Velocidad al hablar', 'settings.slow': 'Despacio', 'settings.normal': 'Normal', 'settings.fast': 'Rápido',
    'settings.test': 'Probar la voz', 'settings.testPhrase': 'Hola, soy Clara. Así sueno cuando te hablo.',
    'settings.speak': 'Leer las respuestas en voz alta', 'settings.loop': 'Conversación continua',
    'settings.loopHint': 'Después de responder, Clara vuelve a escucharte para que sigas hablando sin tocar nada.',
    'settings.search': 'Buscar en internet cuando haga falta',
    'settings.profile': 'Lo que Clara sabe de ti',
    'settings.profilePh': 'Por ejemplo: Me llamo Carmen, vivo en Málaga, tengo dos nietos y me encanta cocinar.',
    'settings.profileHint': 'Clara lo tendrá en cuenta en cada conversación. Solo se guarda en este teléfono.',
    'settings.lang': 'Idioma de la app', 'settings.disconnect': 'Desconectar este teléfono', 'settings.exitDemo': 'Salir de la demo',
    'settings.confirmDisconnect': '¿Desconectar? Necesitarás el código otra vez.', 'settings.defaultVoice': 'Automática (la mejor disponible)',
    'err.network': 'No tengo conexión a internet. Revisa el wifi e inténtalo otra vez.',
    'err.mic': 'Necesito el micrófono. Cuando el teléfono lo pregunte, toca «Permitir».',
    'err.auth': 'El código ya no es válido. Pide uno nuevo.',
    'err.limit': 'Hoy ya hemos hablado mucho. Mañana seguimos.',
    'err.busy': 'Ahora mismo hay mucha gente usando Claude. Inténtalo en un minuto.',
    'err.server': 'Algo ha fallado. Inténtalo otra vez.',
    'err.noVoice': 'Aquí no puedo escucharte. Escribe tu pregunta.',
    demoNote: 'Demo: respuestas de ejemplo, sin conexión a Claude.',
    demo: [
      '¡Qué buena combinación! Puedes hacer un arroz con pollo y pimientos en una sola sartén. Primero doras el pollo troceado con un poco de aceite, después añades el pimiento y una cebolla, y cuando estén blanditos echas el arroz y el doble de caldo. En unos veinte minutos lo tienes listo. ¿Quieres que te diga las cantidades para dos personas?',
      'Los delfines duermen con medio cerebro cada vez. Una mitad descansa mientras la otra sigue despierta, para poder respirar y vigilar. Por eso pueden nadar durante días sin parar. ¿Quieres otra curiosidad?',
      'Es muy fácil. Abre WhatsApp y entra en el chat de la persona. Arriba a la derecha verás el dibujo de una cámara: tócalo y empieza la videollamada. Si quieres, te guío paso a paso mientras lo haces.',
      'En la demo no puedo mirar el tiempo de verdad. En la app conectada busco en internet y te digo la previsión de tu ciudad en un momento, sin leerte páginas web.',
    ],
    demoPhoto: 'En la demo no veo la foto de verdad. En la app conectada puedo leerte una carta, decirte qué planta es o explicarte una etiqueta.',
    demoHeard: (q) => `Te he oído decir: «${q}». Esto es una demo con respuestas de ejemplo, así que no puedo contestarte de verdad. En la app conectada, Claude te respondería al momento.`,
  },
  en: {
    'setup.title': "Hi, I'm Clara",
    'setup.lead': 'Your voice assistant. Ask me anything out loud — no waiting, no ads.',
    'setup.installTitle': 'First, add me to your home screen',
    'setup.install1': 'Tap the Share button',
    'setup.install2': 'Choose “Add to Home Screen”',
    'setup.install3': 'Open Clara from the new icon',
    'setup.codeTitle': 'Access code',
    'setup.codePh': 'The code you were given',
    'setup.connect': 'Connect',
    'setup.checking': 'Checking…',
    'setup.badCode': "That code doesn't work. Check it and try again.",
    'setup.demo': 'Try the demo',
    'a11y.new': 'New conversation', 'a11y.history': 'Conversations', 'a11y.settings': 'Settings',
    'a11y.photo': 'Show a photo', 'a11y.talk': 'Talk to Clara', 'a11y.type': 'Type', 'a11y.close': 'Close',
    idle: 'Tap to talk',
    listening: "I'm listening…",
    listeningManual: "I'm listening… tap when you're done",
    transcribing: 'One moment…',
    thinking: 'Thinking…',
    searching: 'Searching the web…',
    speaking: 'Speaking · tap to stop',
    followup: 'Tap to keep talking',
    noHear: "I didn't hear you. Tap and try again.",
    'greet.m': 'Good morning', 'greet.a': 'Good afternoon', 'greet.e': 'Good evening',
    emptyLead: 'Tap the button below and talk to me. You can also show me a photo.',
    suggest: ['What can I cook with rice, chicken and peppers?', 'Tell me a fun fact about dolphins', 'How do I make a WhatsApp video call?', "What's the weather tomorrow in Madrid?"],
    repeat: 'Repeat',
    photoReady: 'Photo ready. Tap the button and ask me about it.',
    photoRemoved: 'Photo removed',
    describePhoto: 'What do you see in this photo?',
    'type.title': 'Type', 'type.ph': 'Type your question…', 'type.send': 'Send',
    'history.title': 'Conversations', 'history.empty': 'No conversations yet.', 'history.delete': 'Delete',
    'history.confirm': 'Delete this conversation?', 'history.photo': 'Photo',
    'settings.title': 'Settings', 'settings.size': 'Text size', 'settings.voice': "Clara's voice",
    'settings.voiceHint': 'On iPhone, nicer voices are in Settings › Accessibility › Spoken Content › Voices.',
    'settings.rate': 'Speaking speed', 'settings.slow': 'Slow', 'settings.normal': 'Normal', 'settings.fast': 'Fast',
    'settings.test': 'Test the voice', 'settings.testPhrase': "Hi, I'm Clara. This is how I sound.",
    'settings.speak': 'Read answers out loud', 'settings.loop': 'Continuous conversation',
    'settings.loopHint': 'After answering, Clara listens again so you can keep talking hands-free.',
    'settings.search': 'Search the web when needed',
    'settings.profile': 'What Clara knows about you',
    'settings.profilePh': "For example: My name is Carmen, I live in Málaga, I have two grandchildren and I love cooking.",
    'settings.profileHint': 'Clara keeps this in mind in every conversation. It is only stored on this phone.',
    'settings.lang': 'App language', 'settings.disconnect': 'Disconnect this phone', 'settings.exitDemo': 'Leave the demo',
    'settings.confirmDisconnect': "Disconnect? You'll need the code again.", 'settings.defaultVoice': 'Automatic (best available)',
    'err.network': "I'm not connected to the internet. Check the Wi-Fi and try again.",
    'err.mic': 'I need the microphone. When the phone asks, tap “Allow”.',
    'err.auth': 'The code is no longer valid. Ask for a new one.',
    'err.limit': "We've talked a lot today. Let's continue tomorrow.",
    'err.busy': 'Claude is very busy right now. Try again in a minute.',
    'err.server': 'Something went wrong. Please try again.',
    'err.noVoice': "I can't listen in this browser. Type your question.",
    demoNote: 'Demo: sample answers, not connected to Claude.',
    demo: [
      'Great combination! Make a one-pan chicken and pepper rice. First brown the chopped chicken in a little oil, then add the peppers and an onion, and once they are soft stir in the rice and twice as much stock. It is ready in about twenty minutes. Shall I tell you the amounts for two people?',
      'Dolphins sleep with half their brain at a time. One half rests while the other stays awake, so they can keep breathing and watch for danger. That is why they can swim for days without stopping. Want another one?',
      'It is easy. Open WhatsApp and go to the chat with that person. At the top right you will see a little camera: tap it and the video call starts. If you like, I can guide you step by step while you do it.',
      'In the demo I cannot check the real weather. In the connected app I search the web and tell you the forecast for your city in a moment, without reading web pages to you.',
    ],
    demoPhoto: 'In the demo I cannot really see the photo. In the connected app I can read a letter to you, tell you what plant it is or explain a label.',
    demoHeard: (q) => `I heard you say: “${q}”. This is a demo with sample answers, so I can't really reply. In the connected app, Claude would answer you right away.`,
  },
};
const t = (k) => STR[S.lang]?.[k] ?? STR.es[k] ?? k;

// ------------------------------------------------------------------ settings + mode

const DEFAULTS = { size: 'm', voice: '', rate: 1, speak: true, loop: true, search: true, profile: '', lang: 'es' };
const S = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('clara.settings') || '{}'));
if (params.get('lang') === 'en' || params.get('lang') === 'es') S.lang = params.get('lang');
const saveSettings = () => localStorage.setItem('clara.settings', JSON.stringify(S));

let code = localStorage.getItem('clara.code') || '';
const demoChosen = () => !CFG.apiBase || localStorage.getItem('clara.demo') === '1' || params.has('demo');
const isDemo = () => demoChosen() || !code;

// ------------------------------------------------------------------ storage (IndexedDB)

const db = {
  _p: null,
  open() {
    return (this._p ||= new Promise((res, rej) => {
      const r = indexedDB.open('clara', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('convos', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  },
  async run(mode, fn) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction('convos', mode);
      const req = fn(tx.objectStore('convos'));
      tx.oncomplete = () => res(req?.result);
      tx.onerror = () => rej(tx.error);
    });
  },
  put: (c) => db.run('readwrite', (s) => s.put(c)),
  del: (id) => db.run('readwrite', (s) => s.delete(id)),
  get: (id) => db.run('readonly', (s) => s.get(id)),
  all: () => db.run('readonly', (s) => s.getAll()),
};

let convo = null; // { id, created, updated, title, messages: [{ role, text, image? }] }

function newConvo() {
  convo = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: Date.now(), updated: Date.now(), title: '', messages: [] };
  localStorage.setItem('clara.current', convo.id);
}

async function saveConvo() {
  if (!convo || !convo.messages.length) return;
  convo.updated = Date.now();
  convo.title = convo.title || (convo.messages.find((m) => m.role === 'user')?.text || t('history.photo')).slice(0, 80);
  const clean = { ...convo, messages: convo.messages.filter((m) => m.text || m.image).map(({ role, text, image }) => ({ role, text, ...(image ? { image } : {}) })) };
  await db.put(clean).catch(() => {});
  const all = await db.all().catch(() => []);
  if (all.length > 60) all.sort((a, b) => a.updated - b.updated).slice(0, all.length - 60).forEach((c) => db.del(c.id));
}

// ------------------------------------------------------------------ UI state

let state = 'idle';
let session = 0;         // bumping this cancels whatever voice loop is running
let active = null;       // the current listener: { finish(), cancel() }
let speaker = null;      // the current Speaker
let abortCtl = null;
let pendingPhoto = null; // { dataUrl }
let wakeLock = null;

function setState(s, label) {
  state = s;
  const orb = $('#orb');
  orb.dataset.state = s;
  setStatus(label ?? t(s === 'idle' ? 'idle' : s), s !== 'idle');
  if (s === 'idle') { setLevel(0); releaseWake(); }
}
function setStatus(text, live = false) {
  const el = $('#status');
  el.textContent = text;
  el.classList.toggle('live', live);
}
function setLevel(v) { document.documentElement.style.setProperty('--level', v.toFixed(3)); }

function toast(msg, ms = 3200) {
  document.querySelectorAll('.toast').forEach((n) => n.remove());
  const n = document.createElement('div');
  n.className = 'toast';
  n.textContent = msg;
  document.body.appendChild(n);
  setTimeout(() => n.remove(), ms);
}

async function holdWake() { try { wakeLock = (await navigator.wakeLock?.request('screen')) || null; } catch {} }
function releaseWake() { wakeLock?.release?.().catch(() => {}); wakeLock = null; }

// ------------------------------------------------------------------ thread rendering

const ICON_SPEAKER = '<svg class="ico" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>';
const ICON_SEARCH = '<svg class="ico" viewBox="0 0 24 24" style="width:20px;height:20px"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

const display = (s) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|\s)[*_](.+?)[*_](?=\s|$)/g, '$1$2').replace(/^#+\s*/gm, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

function greeting() {
  const h = new Date().getHours();
  return t(h < 13 ? 'greet.m' : h < 20 ? 'greet.a' : 'greet.e');
}

function renderThread() {
  const el = $('#thread');
  el.innerHTML = '';
  if (!convo || !convo.messages.length) {
    const wrap = document.createElement('div');
    wrap.className = 'empty';
    wrap.innerHTML = `<h1></h1><p></p><div class="suggest"></div>`;
    const name = (S.profile.match(/(?:[Mm]e llamo|[Ss]oy|[Mm]y name is|I'm|I am)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)/) || [])[1];
    wrap.querySelector('h1').textContent = greeting() + (name ? `, ${name}` : '');
    wrap.querySelector('p').textContent = isDemo() ? `${t('emptyLead')} ${t('demoNote')}` : t('emptyLead');
    t('suggest').forEach((q) => {
      const b = document.createElement('button');
      b.textContent = q;
      b.onclick = () => { unlockAudio(); stopAll(); converse(q, { loop: false }); };
      wrap.querySelector('.suggest').appendChild(b);
    });
    el.appendChild(wrap);
    return;
  }
  convo.messages.forEach((m, i) => el.appendChild(msgNode(m, i)));
  el.scrollTop = el.scrollHeight;
}

function msgNode(m, i) {
  const n = document.createElement('div');
  n.className = `msg ${m.role === 'user' ? 'user' : 'clara'}`;
  n.dataset.i = i;
  if (m.role === 'user') {
    if (m.image) { const img = new Image(); img.src = m.image; img.alt = ''; n.appendChild(img); }
    if (m.text) { const b = document.createElement('div'); b.className = 'bubble'; b.textContent = m.text; n.appendChild(b); }
  } else {
    if (m.searching) { const s = document.createElement('div'); s.className = 'searching'; s.innerHTML = ICON_SEARCH + `<span>${t('searching')}</span>`; n.appendChild(s); }
    const b = document.createElement('div');
    b.className = 'bubble' + (m.streaming && (m.text || !m.searching) ? ' caret' : '');
    b.textContent = display(m.text || '');
    n.appendChild(b);
    if (!m.streaming && m.text) {
      const tools = document.createElement('div');
      tools.className = 'tools';
      const rep = document.createElement('button');
      rep.className = 'chip';
      rep.innerHTML = ICON_SPEAKER + `<span>${t('repeat')}</span>`;
      rep.onclick = () => { unlockAudio(); repeat(m.text); };
      tools.appendChild(rep);
      n.appendChild(tools);
    }
  }
  return n;
}

function updateMsg(m) {
  const i = convo.messages.indexOf(m);
  const old = $(`#thread .msg[data-i="${i}"]`);
  if (!old) return renderThread();
  old.replaceWith(msgNode(m, i));
  const el = $('#thread');
  el.scrollTop = el.scrollHeight;
}

// ------------------------------------------------------------------ voice output

let voices = [];
const NOVELTY = /grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|good news/i;

function loadVoices() {
  voices = (window.speechSynthesis?.getVoices() || []).filter((v) => /^(es|en)/i.test(v.lang));
  fillVoiceSelect();
}
function voiceScore(v) {
  let s = 0;
  if (/premium|enhanced|mejorada|natural|neural/i.test(v.name)) s += 4;
  if (/m[oó]nica|paulina|marisol|isabela|google español|samantha|ava|google us/i.test(v.name)) s += 3;
  if (v.localService) s += 1;
  if (NOVELTY.test(v.name)) s -= 10;
  return s;
}
function pickVoice() {
  const want = S.lang === 'en' ? 'en' : 'es';
  const chosen = voices.find((v) => v.voiceURI === S.voice && v.lang.toLowerCase().startsWith(want));
  if (chosen) return chosen;
  return voices.filter((v) => v.lang.toLowerCase().startsWith(want)).sort((a, b) => voiceScore(b) - voiceScore(a))[0] || null;
}
const speechLang = () => pickVoice()?.lang || (S.lang === 'en' ? 'en-US' : 'es-ES');

// What gets read aloud: no markdown symbols, no URLs.
const speakable = (s) => s
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .replace(/https?:\/\/\S+/g, '')
  .replace(/[*_#`>|~]/g, '')
  .replace(/^\s*[-•]\s+/gm, '')
  .replace(/\s+/g, ' ')
  .trim();

// Speaks a streaming answer sentence by sentence, so Clara starts talking while
// Claude is still writing. Resolves `done` when everything has been spoken.
class Speaker {
  constructor(id) {
    this.id = id; this.buf = ''; this.queue = []; this.busy = false; this.ended = false; this.stopped = false;
    this.done = new Promise((r) => (this._resolve = r));
    this.enabled = S.speak && 'speechSynthesis' in window;
  }
  feed(text) {
    if (!this.enabled) return;
    this.buf += text;
    // cut at a sentence end that is followed by whitespace (so "1.5" or "3.000" stay whole)
    const re = /[.!?…:;\n](?=\s)/g;
    let m, cut = -1;
    while ((m = re.exec(this.buf))) { if (m.index + 1 >= 12) { cut = m.index + 1; break; } }
    if (cut === -1 && this.buf.length > 220) cut = this.buf.lastIndexOf(',', 200) + 1 || 0; // very long sentence
    if (cut > 0) { this.push(this.buf.slice(0, cut)); this.buf = this.buf.slice(cut); this.feed(''); }
  }
  push(sentence) {
    const s = speakable(sentence);
    if (!s) return;
    this.queue.push(s);
    this.pump();
  }
  pump() {
    if (this.busy || this.stopped) return;
    const next = this.queue.shift();
    if (!next) { if (this.ended) this._resolve(); return; }
    this.busy = true;
    const u = new SpeechSynthesisUtterance(next);
    const v = pickVoice();
    if (v) u.voice = v;
    u.lang = speechLang();
    u.rate = Number(S.rate) || 1;
    let finished = false;
    const fin = () => { if (finished) return; finished = true; clearTimeout(watchdog); this.busy = false; this.pump(); };
    // iOS sometimes never fires onend; don't let the conversation hang on it.
    const watchdog = setTimeout(fin, 4000 + (next.length * 110) / u.rate);
    u.onstart = () => { if (this.id === session && !this.stopped) setState('speaking'); };
    u.onend = fin;
    u.onerror = fin;
    speechSynthesis.speak(u);
  }
  end() {
    if (this.buf.trim()) this.push(this.buf);
    this.buf = '';
    this.ended = true;
    if (!this.enabled || (!this.busy && !this.queue.length)) this._resolve();
  }
  stop() { this.stopped = true; this.queue = []; try { speechSynthesis.cancel(); } catch {} this._resolve(); }
}

async function repeat(text) {
  stopAll();
  const id = ++session;
  speaker = new Speaker(id);
  speaker.enabled = 'speechSynthesis' in window; // "Repeat" works even with auto-speak off
  speaker.feed(text);
  speaker.end();
  await speaker.done;
  if (id === session) setState('idle');
}

// ------------------------------------------------------------------ audio unlock

let actx = null;
function audioCtx() {
  if (!actx) { const C = window.AudioContext || window.webkitAudioContext; actx = C ? new C() : null; }
  return actx;
}
// iOS only allows audio and speech that start inside a tap. Call this on every tap.
function unlockAudio() {
  try { audioCtx()?.resume(); } catch {}
  if (!unlockAudio.done && 'speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
    unlockAudio.done = true;
  }
}

// ------------------------------------------------------------------ voice input

class AppError extends Error { constructor(code) { super(code); this.code = code; } }

function listen(followUp) {
  if (!isDemo() && window.MediaRecorder && navigator.mediaDevices?.getUserMedia) return listenWhisper(followUp);
  if (SR) return listenBrowser(followUp);
  openType();
  return Promise.resolve('');
}

// Real app: record with MediaRecorder, detect the end of speech ourselves (simple
// energy-based VAD), then send the clip to Whisper through the Worker. This works in
// an installed iPhone web app, where the Web Speech API is unreliable.
async function listenWhisper(followUp) {
  const id = session;
  setState('listening');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch { throw new AppError('mic'); }
  if (id !== session) { stream.getTracks().forEach((tr) => tr.stop()); return ''; }

  const ctx = audioCtx();
  // resume() never settles if the browser refuses (no recent tap), so don't wait forever:
  // the VAD below notices a silent graph and switches to "tap when you're done".
  try { await Promise.race([ctx?.resume(), new Promise((r) => setTimeout(r, 300))]); } catch {}
  const src = ctx?.createMediaStreamSource(stream);
  const an = ctx?.createAnalyser();
  if (an) { an.fftSize = 1024; src.connect(an); }
  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const heard = await new Promise((resolve) => {
    const buf = new Float32Array(1024);
    const start = performance.now();
    let floor = 0, floorN = 0, loud = 0, heardSpeech = false, lastVoice = 0, manual = !an, zeroSince = 0, ended = false;
    const finish = (keep) => {
      if (ended) return; ended = true;
      clearInterval(iv); active = null;
      const done = () => resolve(keep && (heardSpeech || manual));
      if (rec.state !== 'inactive') { rec.onstop = done; rec.stop(); } else done();
    };
    active = { finish: () => finish(true), cancel: () => finish(false) };
    rec.start(250);
    const iv = setInterval(() => {
      const now = performance.now(), el = now - start;
      if (manual) { if (el > 45000) finish(true); return; }
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      // Audio graph not running (iOS can suspend it): fall back to "tap when done".
      if (rms === 0) { zeroSince ||= now; if (now - zeroSince > 1500 && !heardSpeech) { manual = true; setStatus(t('listeningManual'), true); } return; }
      zeroSince = 0;
      if (el < 300) { floor = (floor * floorN + rms) / ++floorN; return; } // learn the room noise
      const threshold = Math.max(floor * 3, 0.012);
      setLevel(Math.min(1, rms / 0.12));
      if (rms > threshold) { lastVoice = now; if (++loud >= 3) heardSpeech = true; } else loud = 0;
      if (heardSpeech && now - lastVoice > 1300) finish(true);           // pause after speaking
      else if (!heardSpeech && el > (followUp ? 6000 : 8000)) finish(false); // nobody spoke
      else if (el > 60000) finish(true);
    }, 50);
  });

  stream.getTracks().forEach((tr) => tr.stop()); // release the mic before speaking (iOS routes audio to the earpiece otherwise)
  try { src?.disconnect(); } catch {}
  setLevel(0);
  if (!heard || id !== session) return '';

  setState('transcribing');
  const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
  const r = await api(`/transcribe?lang=${speechLang().slice(0, 2)}`, { body: blob, headers: { 'content-type': blob.type } });
  return ((await r.json()).text || '').trim();
}

// Demo / fallback: the browser's built-in speech recognition (Chrome, Safari tab).
function listenBrowser(followUp) {
  const id = session;
  setState('listening');
  return new Promise((resolve, reject) => {
    const rec = new SR();
    rec.lang = speechLang();
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = '', interim = '', failed = false;
    const timer = setTimeout(() => { if (!finalText && !interim) rec.abort(); }, followUp ? 6000 : 9000);
    rec.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
      }
      setStatus(`«${(finalText + interim).trim()}»`, true);
      setLevel(0.5);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { failed = true; reject(new AppError('mic')); }
    };
    rec.onend = () => { clearTimeout(timer); active = null; setLevel(0); if (!failed) resolve(id === session ? (finalText || interim).trim() : ''); };
    active = { finish: () => rec.stop(), cancel: () => { finalText = interim = ''; rec.abort(); } };
    rec.start();
  });
}

// ------------------------------------------------------------------ talking to Claude

async function api(path, opts = {}) {
  let r;
  try {
    r = await fetch(CFG.apiBase.replace(/\/$/, '') + '/api' + path, {
      method: 'POST', ...opts,
      headers: { authorization: `Bearer ${code}`, ...(opts.headers || {}) },
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new AppError('network');
  }
  if (r.ok) return r;
  throw new AppError(r.status === 401 ? 'auth' : r.status === 429 ? 'limit' : r.status === 503 ? 'busy' : 'server');
}

// The last 16 turns go to Claude; photos only while they are among the last 4 messages
// (max 2), so an old photo doesn't get paid for on every follow-up question.
function buildPayload() {
  const recent = convo.messages.filter((m) => m.text || m.image).slice(-16);
  let photos = 0;
  const withImage = new Set();
  for (let i = recent.length - 1; i >= Math.max(0, recent.length - 4); i--) {
    if (recent[i].image && photos < 2) { withImage.add(recent[i]); photos++; }
  }
  const out = [];
  for (const m of recent) {
    const content = [];
    if (m.image && withImage.has(m)) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: m.image.split(',')[1] } });
    content.push({ type: 'text', text: m.text || (m.image ? t('describePhoto') : '…') });
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.content.push(...content); // e.g. after a failed answer
    else out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return {
    messages: out,
    profile: S.profile,
    now: new Date().toLocaleString(S.lang === 'en' ? 'en-GB' : 'es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    search: S.search,
  };
}

// Reads Claude's server-sent events and yields only what the UI needs.
async function* claudeStream(payload, signal) {
  const r = await api('/chat', { body: JSON.stringify(payload), headers: { 'content-type': 'application/json' }, signal });
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
      if (!data) continue;
      let ev;
      try { ev = JSON.parse(data); } catch { continue; }
      if (ev.type === 'content_block_start') {
        if (ev.content_block?.type === 'server_tool_use') yield { type: 'search' };
        else if (ev.content_block?.type === 'text') yield { type: 'block' };
      } else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
        yield { type: 'text', text: ev.delta.text };
      } else if (ev.type === 'error') {
        throw new AppError(ev.error?.type === 'overloaded_error' ? 'busy' : 'server');
      }
    }
  }
}

// Demo mode: scripted answers streamed word by word, so the whole voice loop can be
// tried on the portfolio without an API key.
async function* demoStream(text, hadPhoto) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pos = [...STR.es.suggest, ...STR.en.suggest].indexOf(text);
  const idx = pos >= 0 ? pos % 4 : -1;
  await sleep(700);
  const answer = hadPhoto ? t('demoPhoto') : idx >= 0 ? t('demo')[idx] : t('demoHeard')(text);
  if (idx === 3) { yield { type: 'search' }; await sleep(1400); }
  for (const word of answer.split(/(?<=\s)/)) { yield { type: 'text', text: word }; await sleep(28 + Math.random() * 40); }
}

async function ask(text, id) {
  if (!convo) newConvo();
  const photo = pendingPhoto;
  clearPhoto(true);
  convo.messages.push({ role: 'user', text, ...(photo ? { image: photo.dataUrl } : {}) });
  const payload = isDemo() ? null : buildPayload();
  const reply = { role: 'assistant', text: '', streaming: true };
  convo.messages.push(reply);
  renderThread();
  setState('thinking');

  speaker = new Speaker(id);
  abortCtl = new AbortController();
  try {
    const events = isDemo() ? demoStream(text, !!photo) : claudeStream(payload, abortCtl.signal);
    for await (const ev of events) {
      if (id !== session) return;
      if (ev.type === 'search') { reply.searching = true; setStatus(t('searching'), true); updateMsg(reply); }
      if (ev.type === 'block' && reply.text && !/\s$/.test(reply.text)) { reply.text += ' '; speaker.feed(' '); }
      if (ev.type === 'text') {
        reply.text += ev.text;
        reply.searching = false;
        if (state !== 'speaking') setStatus(t('thinking'), true);
        speaker.feed(ev.text);
        updateMsg(reply);
      }
    }
  } finally {
    reply.streaming = false;
    reply.searching = false;
    if (convo.messages.includes(reply)) updateMsg(reply);
    if (!reply.text) convo.messages.splice(convo.messages.indexOf(reply), 1);
    saveConvo();
  }
  speaker.end();
  await speaker.done;
}

// One tap starts a conversation: listen → answer → (listen again) … until silence or a tap.
async function converse(firstText, { loop = true } = {}) {
  const id = ++session;
  holdWake();
  let text = firstText ?? null;
  let turns = 0;
  try {
    for (;;) {
      if (text === null) {
        text = await listen(turns > 0);
        if (id !== session) return;
        if (!text) {
          if (turns === 0 && state !== 'idle') { setState('idle', t('noHear')); return; }
          break;
        }
      }
      await ask(text, id);
      if (id !== session) return;
      text = null;
      turns++;
      if (!loop || !S.loop || !S.speak || (isDemo() && !SR)) break;
    }
    if (id === session) setState('idle', turns > 0 ? t('followup') : t('idle'));
  } catch (e) {
    if (id !== session || e.name === 'AbortError') return;
    handleError(e);
  }
}

function stopAll() {
  session++;
  active?.cancel();
  active = null;
  abortCtl?.abort();
  speaker?.stop();
  setState('idle');
}

function handleError(e) {
  const codeName = e instanceof AppError ? e.code : 'server';
  if (!(e instanceof AppError)) console.error(e);
  const msg = t(`err.${codeName}`);
  setState('idle', msg);
  toast(msg, 5000);
  if (S.speak && codeName !== 'mic') repeat(msg).then(() => setStatus(msg));
  if (codeName === 'auth') { localStorage.removeItem('clara.code'); code = ''; setTimeout(() => showSetup(msg), 1500); }
}

// ------------------------------------------------------------------ photos

function clearPhoto(silent) {
  pendingPhoto = null;
  $('#photoDot').hidden = true;
  $('#btnPhoto').classList.remove('on');
  if (!silent) toast(t('photoRemoved'));
}

function pickPhoto() {
  if (pendingPhoto) return clearPhoto();
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      pendingPhoto = { dataUrl: await downscale(file, 1280) };
      $('#photoDot').hidden = false;
      $('#btnPhoto').classList.add('on');
      setStatus(t('photoReady'), true);
    } catch { toast(t('err.server')); }
  };
  input.click();
}

// Phone photos are 3–5 MB; Claude reads a 1280px JPEG just as well for a fraction of the tokens.
async function downscale(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

// ------------------------------------------------------------------ sheets

function openSheet(id) { $(id).hidden = false; }
function closeSheets() { document.querySelectorAll('.sheet-bg').forEach((s) => (s.hidden = true)); }
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') || e.target.classList.contains('sheet-bg')) closeSheets();
});

function openType() {
  openSheet('#sheetType');
  setTimeout(() => $('#typeInput').focus(), 50);
}

async function openHistory() {
  const list = $('#historyList');
  list.innerHTML = '';
  const all = (await db.all().catch(() => [])).sort((a, b) => b.updated - a.updated);
  if (!all.length) list.innerHTML = `<p class="hint">${t('history.empty')}</p>`;
  const fmt = new Intl.DateTimeFormat(S.lang === 'en' ? 'en-GB' : 'es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  for (const c of all) {
    const row = document.createElement('div');
    row.className = 'convo' + (convo?.id === c.id ? ' current' : '');
    const open = document.createElement('button');
    open.className = 'open';
    open.innerHTML = '<span></span><small></small>';
    open.firstChild.textContent = c.title;
    open.lastChild.textContent = fmt.format(c.updated);
    open.onclick = () => { stopAll(); convo = c; localStorage.setItem('clara.current', c.id); closeSheets(); renderThread(); };
    const del = document.createElement('button');
    del.className = 'iconbtn';
    del.setAttribute('aria-label', t('history.delete'));
    del.innerHTML = '<svg class="ico" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
    del.onclick = async () => {
      if (!confirm(t('history.confirm'))) return;
      await db.del(c.id);
      if (convo?.id === c.id) { newConvo(); renderThread(); }
      openHistory();
    };
    row.append(open, del);
    list.appendChild(row);
  }
  openSheet('#sheetHistory');
}

function fillVoiceSelect() {
  const sel = $('#voiceSel');
  if (!sel) return;
  const want = S.lang === 'en' ? 'en' : 'es';
  const list = voices.filter((v) => v.lang.toLowerCase().startsWith(want) && !NOVELTY.test(v.name)).sort((a, b) => voiceScore(b) - voiceScore(a));
  sel.innerHTML = '';
  sel.add(new Option(t('settings.defaultVoice'), ''));
  for (const v of list) sel.add(new Option(`${v.name} (${v.lang})`, v.voiceURI));
  sel.value = list.some((v) => v.voiceURI === S.voice) ? S.voice : '';
}

function syncSeg(id, value) {
  document.querySelectorAll(`${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(value))));
}

function openSettings() {
  syncSeg('#segSize', S.size);
  syncSeg('#segRate', S.rate);
  syncSeg('#segLang', S.lang);
  $('#swSpeak').checked = S.speak;
  $('#swLoop').checked = S.loop;
  $('#swSearch').checked = S.search;
  $('#profile').value = S.profile;
  $('#btnDisconnect').textContent = isDemo() ? t('settings.exitDemo') : t('settings.disconnect');
  $('#accountField').hidden = !CFG.apiBase;
  $('#versionFoot').textContent = `Clara ${VERSION} · ${isDemo() ? 'demo' : 'Claude'} · ${voices.length} voices`;
  fillVoiceSelect();
  openSheet('#sheetSettings');
}

function bindSettings() {
  const seg = (id, key, after) => $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    S[key] = key === 'rate' ? Number(b.dataset.v) : b.dataset.v;
    saveSettings();
    syncSeg(id, S[key]);
    after?.();
  });
  seg('#segSize', 'size', applySize);
  seg('#segRate', 'rate');
  seg('#segLang', 'lang', () => { applyI18n(); openSettings(); renderThread(); setState(state); });
  $('#swSpeak').onchange = (e) => { S.speak = e.target.checked; saveSettings(); };
  $('#swLoop').onchange = (e) => { S.loop = e.target.checked; saveSettings(); };
  $('#swSearch').onchange = (e) => { S.search = e.target.checked; saveSettings(); };
  $('#voiceSel').onchange = (e) => { S.voice = e.target.value; saveSettings(); };
  $('#profile').oninput = (e) => { S.profile = e.target.value; saveSettings(); };
  $('#profile').onblur = () => renderThread();
  $('#btnTestVoice').onclick = () => { unlockAudio(); repeat(t('settings.testPhrase')); };
  $('#btnDisconnect').onclick = () => {
    if (isDemo()) { localStorage.removeItem('clara.demo'); closeSheets(); return boot(); }
    if (!confirm(t('settings.confirmDisconnect'))) return;
    localStorage.removeItem('clara.code');
    code = '';
    closeSheets();
    boot();
  };
}

function applySize() { document.documentElement.dataset.size = S.size; }

function applyI18n() {
  document.documentElement.lang = S.lang;
  document.querySelectorAll('[data-i18n]').forEach((n) => (n.textContent = t(n.dataset.i18n)));
  document.querySelectorAll('[data-i18n-ph]').forEach((n) => (n.placeholder = t(n.dataset.i18nPh)));
  document.querySelectorAll('[data-i18n-aria]').forEach((n) => n.setAttribute('aria-label', t(n.dataset.i18nAria)));
}

// ------------------------------------------------------------------ screens

function showSetup(error = '') {
  $('#main').hidden = true;
  $('#setup').hidden = false;
  $('#installCard').hidden = !(IS_IOS && !STANDALONE);
  $('#codeErr').textContent = error;
}

async function showMain() {
  $('#setup').hidden = true;
  $('#main').hidden = false;
  $('#demoFlag').hidden = !isDemo();
  // Pick up where she left off if it was recent; otherwise start with a clean screen.
  const last = localStorage.getItem('clara.current');
  const prev = last && (await db.get(last).catch(() => null));
  if (prev && Date.now() - prev.updated < 6 * 3600e3) convo = prev; else newConvo();
  renderThread();
  setState('idle');
}

function boot() {
  applySize();
  applyI18n();
  if (CFG.apiBase && !code && !demoChosen()) showSetup(); else showMain();
}

function bindUI() {
  $('#orb').onclick = () => {
    unlockAudio();
    if (state === 'idle') converse();
    else if (state === 'listening') active?.finish();   // done talking
    else stopAll();                                      // stop thinking / speaking
  };
  $('#btnPhoto').onclick = pickPhoto;
  $('#btnType').onclick = openType;
  $('#btnNew').onclick = () => { stopAll(); newConvo(); renderThread(); };
  $('#btnHistory').onclick = openHistory;
  $('#btnSettings').onclick = openSettings;
  $('#typeForm').onsubmit = (e) => {
    e.preventDefault();
    const text = $('#typeInput').value.trim();
    if (!text) return;
    $('#typeInput').value = '';
    closeSheets();
    unlockAudio();
    stopAll();
    converse(text, { loop: false }); // she chose to type, so don't open the mic afterwards
  };
  $('#typeInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#typeForm').requestSubmit(); }
  });
  $('#codeForm').onsubmit = async (e) => {
    e.preventDefault();
    const value = $('#codeInput').value.trim();
    if (!value) return;
    const btn = $('#codeBtn');
    btn.disabled = true;
    btn.textContent = t('setup.checking');
    $('#codeErr').textContent = '';
    code = value;
    try {
      await api('/auth');
      localStorage.setItem('clara.code', value);
      localStorage.removeItem('clara.demo');
      showMain();
    } catch (err) {
      code = '';
      $('#codeErr').textContent = err.code === 'auth' ? t('setup.badCode') : t(`err.${err.code || 'server'}`);
    } finally {
      btn.disabled = false;
      btn.textContent = t('setup.connect');
    }
  };
  $('#tryDemo').onclick = () => { localStorage.setItem('clara.demo', '1'); showMain(); };
  // Leaving the app mid-conversation (home button, call) stops listening and speaking.
  document.addEventListener('visibilitychange', () => { if (document.hidden && state !== 'idle') stopAll(); });
  bindSettings();
}

if ('speechSynthesis' in window) {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}
bindUI();
boot();

if ('serviceWorker' in navigator && isSecureContext && !params.has('nosw')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
