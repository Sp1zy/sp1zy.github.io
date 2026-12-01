# Christian Stråhle — portfolio

Live: https://sp1zy.github.io/

My developer portfolio and CV. No build step: plain HTML, Tailwind (CDN) and vanilla JavaScript.

- `projects.json` — the project cards. Add an object and a new card appears; each one has its own colour theme, logo and preview.
- `cv.json` — the CV content, used by both `cv.html` (web CV) and `cv-print.html` (A4 print layout).
- `Christian-Strahle-CV.pdf` — made from `cv-print.html` (Print → Save as PDF, A4, no margins, background graphics on).

Run locally: `python3 -m http.server 5191` in this folder, then open http://localhost:5191.
