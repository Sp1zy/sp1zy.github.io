# Clara — a voice assistant for my mom

**Live demo:** https://sp1zy.github.io/clara/?demo&lang=en (sample answers, no API key needed)

My mom uses ChatGPT and Gemini but kept hitting "upgrade to continue" walls, and typing on a phone isn't how she wants to use an assistant. Clara is an installable web app she opens from her iPhone home screen: she taps one big button, asks out loud in Spanish, and Claude answers out loud. She can keep talking hands-free, show it a photo (a letter, a plant, a medicine label), and it searches the web for current things like the weather or news.

<p>
  <img src="docs/screens/main.png" width="260" alt="Conversation screen">
  <img src="docs/screens/search.png" width="260" alt="Searching the web">
  <img src="docs/screens/settings.png" width="260" alt="Settings">
</p>

## How it works

```
iPhone (PWA)                          Cloudflare Worker                 Services
─────────────                         ─────────────────                 ────────
tap → mic (MediaRecorder)
  └ energy-based VAD ends the turn
  └ audio clip  ───── POST /api/transcribe ──► Workers AI Whisper ──► text
text + history ────── POST /api/chat ───────► checks access code ──► Claude API (streaming,
  ◄──────────── server-sent events ──────────  passes SSE through      web search tool)
  └ sentence-by-sentence speechSynthesis
  └ listens again (continuous mode)
```

| Part | What it does | Why |
|---|---|---|
| `app/` (vanilla JS PWA, no build) | Voice loop, streaming UI, photo upload, history in IndexedDB, settings | Static hosting on GitHub Pages, installs to the home screen, nothing to maintain |
| `worker/` (Cloudflare Worker) | Holds the API key, access codes, daily cap, Whisper, proxies Claude's stream | A static site can't keep a secret; the free tier covers one family |
| Claude Haiku 5.5, `effort: low` | Answers | Fast first words matter more than depth for speech; about a cent per question |

## The interesting problems

**1. Starting to talk before the answer is finished.** Waiting for the whole reply before speaking felt slow. The app reads Claude's SSE stream as it arrives, cuts it into sentences (a `.!?…` followed by whitespace, so `1.5` or `3.000` stay whole) and queues each sentence to `speechSynthesis`. Clara starts speaking after the first sentence, while the rest is still streaming.

**2. Knowing when she has stopped talking.** iPhone home-screen apps don't reliably support the Web Speech API, so the app records with `MediaRecorder` and decides the end of a turn itself. It measures the room's noise for 300 ms, treats 150 ms above 3× that level as speech, and stops after 1.3 s of silence. If nobody speaks for 8 s (6 s in a follow-up), it gives up quietly. If iOS suspends the audio graph, the app notices the all-zero signal and switches to "tap when you're done" instead of hanging. I hit that hang myself while testing: `AudioContext.resume()` never settles without a fresh tap.

**3. Whisper hallucinations.** When Whisper gets silence it sometimes returns phrases from its subtitle training data, such as *"Subtítulos realizados por la comunidad de Amara.org"*. The Worker drops these, so Clara doesn't answer a question nobody asked.

**4. iOS audio quirks.** Speech only works if it first starts inside a tap, so the first tap plays a silent utterance. The mic is released before Clara speaks (otherwise iOS routes audio to the earpiece). A watchdog moves on if `onend` never fires, and a wake lock keeps the screen on during a conversation.

**5. Keeping it cheap and safe.** The Worker accepts only text and downscaled JPEG/PNG/WebP photos in an alternating user/assistant history. That stops it being usable as an open proxy. Access codes are compared as SHA-256 digests in constant time. An optional KV counter caps requests per day, and the real hard limit is the monthly spend limit in the Anthropic Console. Photos are resized to 1280 px on the phone and only resent while they're among the last four messages.

## Accessibility choices

- **Atkinson Hyperlegible** font (designed by the Braille Institute for low-vision readers), 19 px base, three text sizes.
- One primary action: a 128 px button. All tap targets are at least 48 px.
- Voice-first system prompt: short spoken answers, no lists or markdown, numbers written as they're said.
- Spanish UI with an English toggle. Light and dark themes follow the phone. Reduced motion is respected.
- Plain-language errors are spoken aloud ("No tengo conexión a internet…").

## Run it locally

```bash
cd worker && npm test                 # 11 tests: auth, streaming passthrough, validation, limits, Whisper filter
node tools/dev-server.mjs             # app + real Worker code + fake Claude/Whisper → http://localhost:5197/?nosw
                                      # access code: test-1234 (DEMO=1 for demo mode)
```

## Deploy your own

See [docs/SETUP.md](docs/SETUP.md): an Anthropic API key with a spend limit, a Cloudflare Worker (`wrangler deploy`), then paste the Worker URL into `app/config.js`.

## Files

```
app/        index.html (markup + CSS), app.js, config.js, sw.js, manifest, icons, fonts
worker/     src/index.js, test/worker.test.js, wrangler.toml
tools/      dev-server.mjs (local end-to-end), icon.html (icon source)
docs/       SETUP.md, screens/
```

## Honest limits

- Voice quality depends on the phone's built-in voices. iOS has better Spanish voices to download in Settings › Accessibility › Spoken Content.
- History and settings live only on that phone.
- End-to-end tests run in desktop Chromium with a simulated microphone and a fake Claude. The real-iPhone behaviour (speech routing, mic permission prompts) has to be checked on the device.

Built by [Christian Stråhle](https://sp1zy.github.io/).
