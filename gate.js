// ============================================================================
//  GATE — Trusted Midnight Countdown & Riddle Lock
// ============================================================================

const LAUNCH_AT = "2026-12-01T00:00:00+05:00";
const RIDDLE_TEXT =
  "Not just for a season, not just for today—\nwhat do two hearts promise when they choose to stay?";
const HINT_1 =
  "Two words: the first means side by side, the second means without end.";
const HINT_2 = "T _ _ _ _ _ _ R   F _ _ _ _ _ R";
const SALT = "coi-2026";
const ANSWER_HASH =
  "6b99889606bef936f2f5fd500a14aecc90c72d4ec3c0c702a5cab157468768f9";
const ACCEPT = [
  "ae1e0ad2247e8c93d84a6a0517b7fe0565a54fbac022c9e615d81411363ee1a8",
];

const UNLOCK_KEY = "coi_unlocked_v1";
const LAUNCH_MS = Date.parse(LAUNCH_AT);
const REDUCED_MOTION = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;
const IS_MOBILE =
  window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches;

const WRONG_LINES = [
  "Not quite, my love — try another guess ♡",
  "Close… think of what two hearts promise.",
  "Take your time, the stars aren't going anywhere.",
];

// --- Trusted Time -----------------------------------------------------------
let timeOffset = 0;

function trustedNow() {
  return Date.now() + timeOffset;
}

async function syncTrustedTime() {
  try {
    const res = await fetch(location.href, {
      method: "HEAD",
      cache: "no-store",
    });
    const dateHdr = res.headers.get("Date");
    if (dateHdr) {
      const serverMs = Date.parse(dateHdr);
      if (Number.isFinite(serverMs)) {
        timeOffset = serverMs - Date.now();
      }
    }
  } catch {
    timeOffset = 0;
  }
}

// --- Persistence ------------------------------------------------------------
function isUnlocked() {
  try {
    return localStorage.getItem(UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

function markUnlocked() {
  try {
    localStorage.setItem(UNLOCK_KEY, "1");
  } catch {
    // Ignore private browsing / quota errors
  }
}

// --- Answer Normalization & Hashing -----------------------------------------
function normalizeAnswer(raw) {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ");
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function checkAnswer(raw) {
  const norm = normalizeAnswer(raw);
  if (!norm) return false;
  const hash = await sha256Hex(SALT + norm);
  return hash === ANSWER_HASH || ACCEPT.includes(hash);
}

// --- Twinkling Starfield Canvas ---------------------------------------------
function startTwinkleCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const count = IS_MOBILE ? 60 : 120;
  let width = 0;
  let height = 0;
  let rafId = null;

  const stars = Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.6 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 1.4,
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener("resize", resize);

  function draw(now) {
    ctx.clearRect(0, 0, width, height);
    const t = now * 0.001;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const alpha = REDUCED_MOTION
        ? 0.5
        : 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.fillStyle = `rgba(235, 240, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!REDUCED_MOTION) {
      rafId = requestAnimationFrame(draw);
    }
  }

  rafId = requestAnimationFrame(draw);

  return () => {
    window.removeEventListener("resize", resize);
    if (rafId !== null) cancelAnimationFrame(rafId);
  };
}

// --- Main Gate Controller ---------------------------------------------------
async function initGate() {
  const gateOverlay = document.getElementById("gate-overlay");
  const gateCanvas = document.getElementById("gate-canvas");
  const countdownPanel = document.getElementById("gate-countdown");
  const burstPanel = document.getElementById("gate-burst");
  const riddlePanel = document.getElementById("gate-riddle");
  const openingOverlay = document.getElementById("opening-overlay");

  const daysEl = document.getElementById("cd-days");
  const hoursEl = document.getElementById("cd-hours");
  const minsEl = document.getElementById("cd-mins");
  const secsEl = document.getElementById("cd-secs");

  const riddleTextEl = document.getElementById("riddle-text");
  const riddleForm = document.getElementById("riddle-form");
  const riddleInput = document.getElementById("riddle-input");
  const riddleFeedback = document.getElementById("riddle-feedback");
  const riddleHint1 = document.getElementById("riddle-hint-1");
  const riddleHint2 = document.getElementById("riddle-hint-2");

  await syncTrustedTime();
  const resyncTimer = setInterval(syncTrustedTime, 5 * 60 * 1000);

  let stopCanvas = null;

  function enterMainApp() {
    clearInterval(resyncTimer);
    if (stopCanvas) stopCanvas();
    gateOverlay.classList.add("is-leaving");
    openingOverlay.hidden = false;
    setTimeout(() => {
      gateOverlay.hidden = true;
    }, 900);
    import("./main.js");
  }

  // Already unlocked and past launch time -> skip countdown & riddle
  if (trustedNow() >= LAUNCH_MS && isUnlocked()) {
    if (stopCanvas) stopCanvas();
    clearInterval(resyncTimer);
    gateOverlay.hidden = true;
    openingOverlay.hidden = false;
    import("./main.js");
    return;
  }

  stopCanvas = startTwinkleCanvas(gateCanvas);

  function showRiddle() {
    countdownPanel.hidden = true;
    burstPanel.hidden = true;
    riddleTextEl.textContent = RIDDLE_TEXT;
    riddleHint1.textContent = HINT_1;
    riddleHint2.textContent = HINT_2;
    riddlePanel.hidden = false;
    riddleInput.focus();
  }

  function playMidnightBurst() {
    countdownPanel.hidden = true;
    burstPanel.hidden = false;
    burstPanel.innerHTML = `
      <div class="gate-burst-bloom"></div>
      <p class="gate-burst-text">Happy Birthday</p>
    `;
    if (!REDUCED_MOTION) {
      const symbols = ["♡", "✦", "❀", "♡", "✧", "♡", "❀", "✦", "♡", "✧"];
      symbols.forEach((sym, i) => {
        const span = document.createElement("span");
        span.className = "gate-petal";
        span.textContent = sym;
        span.style.left = `${8 + i * 9}%`;
        span.style.animationDelay = `${(i % 5) * 0.18}s`;
        burstPanel.appendChild(span);
      });
    }
    setTimeout(showRiddle, REDUCED_MOTION ? 600 : 3000);
  }

  // Countdown vs straight to riddle
  if (trustedNow() < LAUNCH_MS) {
    countdownPanel.hidden = false;
    const pad2 = (n) => String(n).padStart(2, "0");

    const tick = () => {
      const remaining = Math.max(0, LAUNCH_MS - trustedNow());
      const totalSec = Math.floor(remaining / 1000);
      const d = Math.floor(totalSec / 86400);
      const h = Math.floor((totalSec % 86400) / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;

      daysEl.textContent = pad2(d);
      hoursEl.textContent = pad2(h);
      minsEl.textContent = pad2(m);
      secsEl.textContent = pad2(s);

      if (remaining <= 0) {
        clearInterval(cdTimer);
        playMidnightBurst();
      }
    };

    tick();
    const cdTimer = setInterval(tick, 250);
  } else {
    showRiddle();
  }

  // Riddle submission
  let wrongTries = 0;

  riddleForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await checkAnswer(riddleInput.value);

    if (ok) {
      // Initialize AudioContext on this user gesture tap
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !window.__coiAudioCtx) {
        try {
          window.__coiAudioCtx = new AudioCtx();
          if (window.__coiAudioCtx.state === "suspended") {
            window.__coiAudioCtx.resume().catch(() => {});
          }
        } catch {
          // Ignore
        }
      }
      markUnlocked();
      riddleFeedback.textContent = "";
      riddlePanel.classList.add("is-glowing");
      setTimeout(enterMainApp, REDUCED_MOTION ? 150 : 550);
      return;
    }

    wrongTries++;
    riddleFeedback.textContent =
      WRONG_LINES[(wrongTries - 1) % WRONG_LINES.length];

    if (wrongTries >= 2 && HINT_1) riddleHint1.hidden = false;
    if (wrongTries >= 4 && HINT_2) riddleHint2.hidden = false;

    riddlePanel.classList.remove("is-shaking");
    void riddlePanel.offsetWidth;
    riddlePanel.classList.add("is-shaking");
    riddleInput.select();
  });
}

initGate();
