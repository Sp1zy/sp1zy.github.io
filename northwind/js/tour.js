/* tour.js
 * First-time user tour. Edit the STEPS array to change the text or add steps.
 * Each step points at a CSS selector: the page dims, the element is lit up (spotlight) and the
 * tooltip sits next to it. A step without a target shows the tooltip in the middle of the screen.
 * Tip: run nwTour.reset() in the console, then reload, to see it again.
 */
/* ================= First-time user tour ================= */
const tour = (function () {
  const TOUR_KEY = "nw-tour-done-v2";
  const STEPS = [
    {
      target: null,
      title: "Welcome, <span class=\"name\">Alex!</span>",
      text: "This is your company intranet. Let me show you around. It only takes 30 seconds.",
      next: "Let’s go",
    },
    {
      target: "#chat-form",
      title: "Ask anything",
      text: "Type a question about policies, projects or developer guides. Press Enter to ask, Shift + Enter for a new line.",
    },
    {
      target: ".suggestions",
      title: "Not sure where to start?",
      text: "Tap a suggestion and I’ll fill in a ready-made question for you.",
    },
    {
      target: ".rail .nav",
      title: "Find your way",
      text: "Jump between News, the Knowledge Hub and the Bulletin Board from this menu.",
    },
    {
      target: ".quick-nav",
      title: "Your shortcuts",
      text: "One click to Jira, GitHub and the architecture wiki. Use Edit to make them your own.",
    },
    {
      target: "#notif-btn",
      title: "Notifications",
      text: "New updates and mentions land here. The yellow badge shows how many you haven’t read yet.",
    },
    {
      target: "#profile-btn",
      title: "Your profile",
      text: "Your profile and sign-out live up here.",
    },
    {
      target: "#settings-btn",
      title: "Your settings",
      text: "The gear opens your settings: light or dark mode (or press D), language, and help. We’ll remember your choices.",
    },
    {
      target: "#news-home",
      title: "Stay in the loop",
      text: "The newest company updates, as a slideshow. Click one to read it.",
    },
    {
      target: "#cal",
      title: "What’s coming up",
      text: "Meetings, events and deadlines for the week. Pick a day to see its agenda, or use the arrows to change week.",
    },
    {
      target: "#search-trigger",
      title: "Jump anywhere",
      text: "Search pages, tools and actions here, or press Cmd/Ctrl + K from anywhere.",
    },
    {
      target: "#settings-btn",
      title: "That’s the tour!",
      text: "Replay it any time from the gear (Take the tour) in the top bar.",
      next: "Finish",
    },
  ];
  const layer = $("#tour-layer"),
    spot = $("#tour-spot"),
    tip = $("#tip");
  let steps = [],
    i = 0,
    busy = false,
    lastFocus = null;
  const api = { active: false };
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return (
      r.width > 0 &&
      r.height > 0 &&
      getComputedStyle(el).visibility !== "hidden" &&
      getComputedStyle(el).display !== "none"
    );
  };
  const store = {
    get() {
      try {
        return localStorage.getItem(TOUR_KEY);
      } catch (e) {
        return null;
      }
    },
    set() {
      try {
        localStorage.setItem(TOUR_KEY, "1");
      } catch (e) {}
    },
  };

  /* Resolves once the page has stopped scrolling (a smooth scroll can take well over half a second on a
     long page), so the spotlight is measured where the element really ends up. */
  function scrollSettled(max = 1500) {
    return new Promise((done) => {
      const t0 = performance.now();
      let last = NaN,
        still = 0;
      (function check() {
        still = scrollY === last ? still + 1 : 0;
        last = scrollY;
        if (still >= 3 || performance.now() - t0 > max) done();
        else requestAnimationFrame(check);
      })();
    });
  }
  function renderTip() {
    const s = steps[i],
      last = i === steps.length - 1;
    tip.innerHTML = `<button class="tip-skip" data-act="skip" aria-label="Skip tour">${last ? "Close" : "Skip tour"}</button>
  <div class="tip-step">Step ${i + 1} of ${steps.length}</div><h3 id="tip-title">${s.title}</h3><p>${s.text}</p>
  <div class="tip-foot"><div class="tip-dots">${steps.map((_, n) => `<i class="${n === i ? "on" : ""}"></i>`).join("")}</div>
  <div class="tip-btns">${i > 0 ? '<button data-act="back">Back</button>' : ""}<button class="primary" data-act="next">${s.next || "Next"}</button></div></div>`;
  }
  function layout() {
    const s = steps[i],
      el = s.target ? $(s.target) : null,
      vw = innerWidth,
      vh = innerHeight,
      m = 14,
      g = 14;
    const tw = tip.offsetWidth,
      th = tip.offsetHeight;
    let r = null;
    if (el) {
      const b = el.getBoundingClientRect(),
        p = 8;
      r = { left: b.left - p, top: b.top - p, width: b.width + p * 2, height: b.height + p * 2 };
      r.right = r.left + r.width;
      r.bottom = r.top + r.height;
    }
    let x, y;
    if (!r) {
      x = (vw - tw) / 2;
      y = (vh - th) / 2;
    } else if (r.bottom + g + th < vh - m) {
      x = clamp(r.left + r.width / 2 - tw / 2, m, vw - tw - m);
      y = r.bottom + g;
    } else if (r.top - g - th > m) {
      x = clamp(r.left + r.width / 2 - tw / 2, m, vw - tw - m);
      y = r.top - g - th;
    } else if (r.right + g + tw < vw - m) {
      x = r.right + g;
      y = clamp(r.top + r.height / 2 - th / 2, m, vh - th - m);
    } else if (r.left - g - tw > m) {
      x = r.left - g - tw;
      y = clamp(r.top + r.height / 2 - th / 2, m, vh - th - m);
    } else {
      x = (vw - tw) / 2;
      y = vh - th - m;
    }
    if (r && r.width > tw * 1.6 && r.bottom + g + th < vh - m) x = clamp(r.left, m, vw - tw - m); /* wide targets: align to the left edge */
    return { r, t: { x, y } };
  }
  function placeSpot(r) {
    if (!r) {
      spot.classList.add("empty");
      Object.assign(spot.style, {
        left: innerWidth / 2 + "px",
        top: innerHeight / 2 + "px",
        width: "0px",
        height: "0px",
      });
      return;
    }
    spot.classList.remove("empty");
    Object.assign(spot.style, {
      left: r.left + "px",
      top: r.top + "px",
      width: r.width + "px",
      height: r.height + "px",
    });
  }
  async function go(n) {
    if (busy) return;
    busy = true;
    i = clamp(n, 0, steps.length - 1);
    tip.classList.remove("on");
    const s = steps[i],
      el = s.target ? $(s.target) : null;
    if (el) {
      const b = el.getBoundingClientRect();
      if (b.top < 70 || b.bottom > innerHeight - 70) {
        el.scrollIntoView({ block: "center", behavior: reduce() ? "auto" : "smooth" });
        await scrollSettled();
      }
    }
    renderTip();
    const L = layout();
    placeSpot(L.r);
    await sleep(reduce() ? 0 : 180); // the spotlight glides to its place first
    tip.style.left = L.t.x + "px";
    tip.style.top = L.t.y + "px";
    tip.classList.add("on");
    tip.querySelector('[data-act="next"]').focus({ preventScroll: true });
    busy = false;
  }
  function reflow() {
    if (!api.active) return;
    const L = layout();
    placeSpot(L.r);
    if (busy) return;
    tip.style.left = L.t.x + "px";
    tip.style.top = L.t.y + "px";
  }
  async function start() {
    if (api.active) return;
    api.active = true;
    busy = true;
    lastFocus = document.activeElement;
    closeMenus();
    if (window.nw) window.nw.closeOverlays();
    showView("dashboard"); // the tour points at dashboard elements
    steps = STEPS.filter((s) => !s.target || visible($(s.target)));
    if (scrollY > 10) {
      scrollTo({ top: 0, behavior: reduce() ? "auto" : "smooth" });
      await scrollSettled();
    }
    document.body.classList.add("is-touring");
    layer.classList.add("on");
    spot.classList.add("on");
    tip.setAttribute("role", "dialog");
    tip.setAttribute("aria-modal", "true");
    tip.setAttribute("aria-labelledby", "tip-title");
    busy = false;
    go(0);
  }
  async function end() {
    if (!api.active) return;
    busy = true;
    store.set();
    tip.classList.remove("on");
    spot.classList.remove("on");
    layer.classList.remove("on");
    document.body.classList.remove("is-touring");
    api.active = false;
    busy = false;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  tip.addEventListener("click", (e) => {
    const a = e.target.closest("[data-act]");
    if (!a || busy) return;
    const act = a.dataset.act;
    if (act === "next") {
      i === steps.length - 1 ? end() : go(i + 1);
    } else if (act === "back") go(i - 1);
    else if (act === "skip") end();
  });
  document.addEventListener("keydown", (e) => {
    if (!api.active || busy) return;
    if (e.key === "Escape") end();
    else if (e.key === "ArrowRight") i === steps.length - 1 ? end() : go(i + 1);
    else if (e.key === "ArrowLeft" && i > 0) go(i - 1);
  });
  addEventListener("resize", reflow);
  addEventListener("scroll", reflow, { passive: true });
  $("#settings-tour").addEventListener("click", start);
  if (!store.get()) addEventListener("load", () => setTimeout(start, 900));
  api.start = start;
  api.reset = () => {
    try {
      localStorage.removeItem(TOUR_KEY);
    } catch (e) {}
  };
  window.nwTour = api;
  return api;
})();
