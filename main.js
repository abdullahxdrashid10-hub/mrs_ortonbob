/**
 * ============================================================================
 *  CONSTELLATION OF US — Configuration & Customization Guide
 * ============================================================================
 *
 *  1. PERSONALIZE THE GIFT:
 *     - Edit HER_NAME below (e.g., "Maya"). Leave "" for just "Happy Birthday".
 *     - Edit FINALE_MESSAGE below. Use blank lines (\n\n) to separate paragraphs;
 *       each paragraph fades in ~1.5 seconds apart during the finale.
 *     - Optional: To use a custom 3D constellation shape instead of the heart,
 *       set SHAPE_POINTS to an array of { x, y, z } normalized points (around -1..1).
 *
 *  2. ADD / EDIT MEMORIES:
 *     - Open `memories.js` and edit the `MEMORIES` array.
 *     - Each entry has `{ date, title, text, photo }`.
 *     - Place your photos in `/photos` (e.g., `./photos/01.jpg`) and update `photo`.
 *
 *  3. OPTIONAL AMBIENT MUSIC:
 *     - Drop an MP3 at `/audio/ambient.mp3` and set `AMBIENT_AUDIO_URL = "./audio/ambient.mp3"`.
 *     - When `null`, a gentle built-in WebAudio ambient pad plays instead.
 *
 *  4. DEPLOY:
 *     - No build step required. Upload this entire folder to any static host
 *       (GitHub Pages, Vercel, Netlify, Cloudflare Pages) and share the URL.
 * ============================================================================
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { MEMORIES } from "./memories.js";

// --- User-Editable Constants ------------------------------------------------
const HER_NAME = "";
const FINALE_MESSAGE = "";
const SHAPE_POINTS = null; // null = 3D heart; or [{ x, y, z }, ...] normalized
const AMBIENT_AUDIO_URL = null; // Set to "./audio/ambient.mp3" if you add a file

const STORAGE_KEY = "coi_opened_v1";
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const IS_MOBILE = window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches;

// ============================================================================
// 1. PERSISTENCE
// ============================================================================
function loadOpenedSet(total) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((i) => Number.isInteger(i) && i >= 0 && i < total));
  } catch {
    return new Set();
  }
}

function saveOpenedSet(set) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function clearOpenedSet() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

// ============================================================================
// 2. AUDIO ENGINE (WebAudio Chimes + Optional MP3 or Synth Ambient Pad)
// ============================================================================
function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let ambientAudio = null;
  let ambientSourceStarted = false;
  let isMuted = false;

  // C major / A minor warm pentatonic frequencies (Hz)
  const PENTATONIC = [
    261.63, 293.66, 329.63, 392.0, 440.0,
    523.25, 587.33, 659.25, 783.99, 880.0,
  ];

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = isMuted ? 0 : 1;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function startAmbient() {
    const audioCtx = ensureContext();
    if (ambientSourceStarted) return;
    ambientSourceStarted = true;

    if (AMBIENT_AUDIO_URL) {
      ambientAudio = new Audio(AMBIENT_AUDIO_URL);
      ambientAudio.loop = true;
      ambientAudio.volume = isMuted ? 0 : 0.35;
      ambientAudio.play().catch(() => {});
      return;
    }

    if (!audioCtx || !masterGain) return;

    // Gentle synthesized ambient pad (two detuned warm sines + soft low-pass)
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;

    const padGain = audioCtx.createGain();
    padGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    padGain.gain.exponentialRampToValueAtTime(0.045, audioCtx.currentTime + 2.5);

    filter.connect(padGain);
    padGain.connect(masterGain);

    const freqs = [130.81, 196.0, 261.63, 329.63]; // C3, G3, C4, E4
    freqs.forEach((f, idx) => {
      const osc = audioCtx.createOscillator();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 4;
      osc.connect(filter);
      osc.start();
    });
  }

  function playChime(starIndex) {
    if (isMuted) return;
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    const freq = PENTATONIC[starIndex % PENTATONIC.length];

    const osc = audioCtx.createOscillator();
    const overtone = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = "sine";
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = audioCtx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.5);
    overtone.stop(now + 1.5);
  }

  function toggleMute() {
    isMuted = !isMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(isMuted ? 0 : 1, ctx.currentTime, 0.05);
    }
    if (ambientAudio) {
      ambientAudio.volume = isMuted ? 0 : 0.35;
    }
    return isMuted;
  }

  return {
    startAmbient,
    playChime,
    toggleMute,
    get muted() {
      return isMuted;
    },
  };
}

// ============================================================================
// 3. STAR PLACEMENT (Swappable for SHAPE_POINTS or timeline-sorted order)
// ============================================================================
function computeStarPositions(count, shapePoints = SHAPE_POINTS) {
  if (count <= 0) return [];

  // Custom normalized shape points provided by user
  if (Array.isArray(shapePoints) && shapePoints.length >= count) {
    const scale = 14;
    const positions = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i / count) * shapePoints.length);
      const p = shapePoints[idx];
      positions.push(new THREE.Vector3(p.x * scale, p.y * scale, (p.z || 0) * scale));
    }
    return positions;
  }

  // Parametric 3D heart curve, sampled densely and spaced evenly by arc length
  const samples = 2400;
  const rawPoints = [];
  const cumLen = [0];

  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);
    const z = Math.sin(t * 3) * 1.9;
    const pt = new THREE.Vector3(x * 0.72, (y + 2.2) * 0.72, z);
    rawPoints.push(pt);
    if (i > 0) {
      cumLen.push(cumLen[i - 1] + pt.distanceTo(rawPoints[i - 1]));
    }
  }

  const totalLen = cumLen[cumLen.length - 1];
  const positions = [];
  let cursor = 0;

  for (let k = 0; k < count; k++) {
    const targetLen = (k / count) * totalLen;
    while (cursor < cumLen.length - 2 && cumLen[cursor + 1] < targetLen) {
      cursor++;
    }
    const segLen = cumLen[cursor + 1] - cumLen[cursor] || 1;
    const alpha = (targetLen - cumLen[cursor]) / segLen;
    const pt = new THREE.Vector3().lerpVectors(
      rawPoints[cursor],
      rawPoints[cursor + 1],
      alpha
    );
    positions.push(pt);
  }

  return positions;
}

// ============================================================================
// 4. PROCEDURAL TEXTURES
// ============================================================================
function createGlowTexture(size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.18, "rgba(255, 255, 255, 0.85)");
  grad.addColorStop(0.45, "rgba(255, 255, 255, 0.28)");
  grad.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createStarDotTexture(size = 32) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.4, "rgba(255, 255, 255, 0.55)");
  grad.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 5. WEBGL SCENE SETUP
// ============================================================================
function createThreeScene(container) {
  if (!window.WebGLRenderingContext) {
    throw new Error("WebGL not supported");
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / window.innerHeight,
    0.1,
    400
  );
  // Start far back for opening cinematic push
  camera.position.set(0, 0, 96);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 12;
  controls.maxDistance = 70;
  controls.autoRotate = !REDUCED_MOTION;
  controls.autoRotateSpeed = 0.45;
  controls.enabled = false; // Enabled after opening "Open" tap

  // --- 3-Layer Deep Starfield ----------------------------------------------
  const totalParticles = IS_MOBILE ? 4000 : 8000;
  const layerConfigs = [
    { ratio: 0.5, size: 0.75, color: 0xbcd4ff, opacity: 0.65, radius: [70, 170], speed: 0.006 },
    { ratio: 0.35, size: 1.25, color: 0xe6e8ff, opacity: 0.78, radius: [45, 110], speed: -0.01 },
    { ratio: 0.15, size: 1.9, color: 0xfff0d6, opacity: 0.88, radius: [28, 75], speed: 0.015 },
  ];

  const dotTex = createStarDotTexture();
  const starLayers = layerConfigs.map((cfg) => {
    const count = Math.floor(totalParticles * cfg.ratio);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = cfg.radius[0] + Math.random() * (cfg.radius[1] - cfg.radius[0]);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setDrawRange(0, count);

    const mat = new THREE.PointsMaterial({
      size: cfg.size,
      map: dotTex,
      color: cfg.color,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return { points, geo, count, speed: cfg.speed };
  });

  // --- Memory Stars (Glow Sprites) -----------------------------------------
  const glowTex = createGlowTexture();
  const starPositions = computeStarPositions(MEMORIES.length, SHAPE_POINTS);
  const UNOPENED_COLOR = new THREE.Color(0xc7e0ff);
  const OPENED_COLOR = new THREE.Color(0xffd275);
  const HIGHLIGHT_COLOR = new THREE.Color(0xffffff);

  const memoryStars = starPositions.map((pos, index) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: UNOPENED_COLOR.clone(),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(1.9, 1.9, 1);
    sprite.userData = { index, phase: index * 0.7 };
    scene.add(sprite);
    return sprite;
  });

  // --- Constellation Lines Group -------------------------------------------
  const linesGroup = new THREE.Group();
  scene.add(linesGroup);

  // --- Shooting Stars Group (for Finale) -----------------------------------
  const shootingStars = [];

  function spawnShootingStar() {
    if (REDUCED_MOTION) return;
    const start = new THREE.Vector3(
      (Math.random() - 0.5) * 44,
      14 + Math.random() * 14,
      (Math.random() - 0.5) * 20
    );
    const dir = new THREE.Vector3(
      (Math.random() > 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.5),
      -0.45 - Math.random() * 0.35,
      (Math.random() - 0.5) * 0.2
    ).normalize();

    const tail = start.clone();
    const head = start.clone().addScaledVector(dir, 3.2);

    const geo = new THREE.BufferGeometry().setFromPoints([tail, head]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffe6a8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    shootingStars.push({
      line,
      geo,
      mat,
      dir,
      speed: 26 + Math.random() * 12,
      life: 0,
      maxLife: 0.9 + Math.random() * 0.4,
    });
  }

  function halveParticles() {
    starLayers.forEach((layer) => {
      layer.geo.setDrawRange(0, Math.floor(layer.count / 2));
    });
  }

  return {
    renderer,
    scene,
    camera,
    controls,
    starLayers,
    memoryStars,
    starPositions,
    linesGroup,
    shootingStars,
    spawnShootingStar,
    halveParticles,
    UNOPENED_COLOR,
    OPENED_COLOR,
    HIGHLIGHT_COLOR,
  };
}

// ============================================================================
// 6. UI & FALLBACK
// ============================================================================
function showWebGLFallback() {
  document.body.classList.add("is-fallback");
  document.getElementById("scene-container").hidden = true;
  document.getElementById("opening-overlay").hidden = true;
  document.getElementById("hud").hidden = true;
  const fallback = document.getElementById("webgl-fallback");
  const list = document.getElementById("fallback-list");
  fallback.hidden = false;

  MEMORIES.forEach((m) => {
    const card = document.createElement("article");
    card.className = "fallback-item";
    card.innerHTML = `
      <img src="${m.photo}" alt="${m.title}" loading="lazy" />
      <div class="fallback-item-body">
        <p class="memory-date"></p>
        <h2></h2>
        <p class="fallback-text"></p>
      </div>
    `;
    card.querySelector(".memory-date").textContent = m.date;
    card.querySelector("h2").textContent = m.title;
    card.querySelector(".fallback-text").textContent = m.text;
    list.appendChild(card);
  });
}

// ============================================================================
// 7. MAIN APPLICATION CONTROLLER
// ============================================================================
function init() {
  const container = document.getElementById("scene-container");
  let gfx;
  try {
    gfx = createThreeScene(container);
  } catch {
    showWebGLFallback();
    return;
  }

  const audio = createAudioEngine();
  const openedSet = loadOpenedSet(MEMORIES.length);

  // DOM Elements
  const openingOverlay = document.getElementById("opening-overlay");
  const openingLines = Array.from(document.querySelectorAll(".opening-line"));
  const openBtn = document.getElementById("open-btn");
  const hud = document.getElementById("hud");
  const muteBtn = document.getElementById("mute-btn");
  const muteIconOn = muteBtn.querySelector(".mute-icon--on");
  const muteIconOff = muteBtn.querySelector(".mute-icon--off");
  const progressPill = document.getElementById("progress-pill");

  const memoryBackdrop = document.getElementById("memory-backdrop");
  const closeCardBtn = document.getElementById("close-card-btn");
  const cardPhoto = document.getElementById("card-photo");
  const cardDate = document.getElementById("card-date");
  const cardTitle = document.getElementById("card-title");
  const cardText = document.getElementById("card-text");
  const nextUnopenedBtn = document.getElementById("next-unopened-btn");

  const finaleOverlay = document.getElementById("finale-overlay");
  const finaleHeading = document.getElementById("finale-heading");
  const finaleParagraphs = document.getElementById("finale-paragraphs");
  const replayBtn = document.getElementById("replay-btn");

  // State
  let appPhase = "opening"; // "opening" | "exploring" | "focused" | "finale"
  let activeStarIndex = null;
  let idleResumeTimer = null;
  let finaleTriggered = false;
  let pulseAllBoost = 0;

  // Camera tween state
  const overviewDistance = IS_MOBILE ? 48 : 38;
  const overviewPos = new THREE.Vector3(0, 1.5, overviewDistance);
  const overviewTarget = new THREE.Vector3(0, 0, 0);
  let savedCameraPos = overviewPos.clone();
  let savedTargetPos = overviewTarget.clone();

  let tween = null;
  const lineAnimations = [];
  const activeLines = [];

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function startCameraTween(toPos, toTarget, durationMs = 900, onComplete = null) {
    const startPos = gfx.camera.position.clone();
    const startTarget = gfx.controls.target.clone();
    const startQuat = gfx.camera.quaternion.clone();

    const endCam = gfx.camera.clone();
    endCam.position.copy(toPos);
    endCam.lookAt(toTarget);
    const endQuat = endCam.quaternion.clone();

    tween = {
      startPos,
      toPos: toPos.clone(),
      startTarget,
      toTarget: toTarget.clone(),
      startQuat,
      endQuat,
      duration: REDUCED_MOTION ? 180 : durationMs,
      elapsed: 0,
      onComplete,
    };
  }

  // --- Star Appearance & Lines ---------------------------------------------
  function updateProgressUI() {
    progressPill.textContent = `${openedSet.size} of ${MEMORIES.length} opened`;
  }

  function refreshStarColors() {
    gfx.memoryStars.forEach((sprite, idx) => {
      if (idx === activeStarIndex) {
        sprite.material.color.copy(gfx.HIGHLIGHT_COLOR);
      } else if (openedSet.has(idx)) {
        sprite.material.color.copy(gfx.OPENED_COLOR);
      } else {
        sprite.material.color.copy(gfx.UNOPENED_COLOR);
      }
    });
  }

  function clearLines() {
    activeLines.forEach((line) => {
      gfx.linesGroup.remove(line);
      line.geometry.dispose();
      line.material.dispose();
    });
    activeLines.length = 0;
    lineAnimations.length = 0;
  }

  function addGlowingLine(fromIdx, toIdx, animate = true) {
    const p1 = gfx.starPositions[fromIdx];
    const p2 = gfx.starPositions[toIdx];
    const geo = new THREE.BufferGeometry().setFromPoints([
      p1.clone(),
      animate ? p1.clone() : p2.clone(),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    gfx.linesGroup.add(line);
    activeLines.push(line);

    if (animate && !REDUCED_MOTION) {
      lineAnimations.push({ geo, p1, p2, elapsed: 0, duration: 650 });
    }
  }

  function rebuildLines(animateLatest = false) {
    clearLines();
    const sorted = [...openedSet].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length - 1; i++) {
      const isLast = animateLatest && i === sorted.length - 2;
      addGlowingLine(sorted[i], sorted[i + 1], isLast);
    }
    if (sorted.length === MEMORIES.length && sorted.length > 2) {
      addGlowingLine(sorted[sorted.length - 1], sorted[0], animateLatest);
    }
  }

  // Initialize persisted state
  refreshStarColors();
  updateProgressUI();
  if (openedSet.size > 1) {
    rebuildLines(false);
  }

  // --- Opening Sequence ----------------------------------------------------
  function playOpeningText() {
    openingLines.forEach((el, i) => {
      el.classList.remove("is-visible");
      setTimeout(() => el.classList.add("is-visible"), REDUCED_MOTION ? 100 : 500 + i * 1100);
    });
    openBtn.classList.remove("is-visible");
    setTimeout(
      () => openBtn.classList.add("is-visible"),
      REDUCED_MOTION ? 200 : 500 + openingLines.length * 1100
    );
  }
  playOpeningText();

  openBtn.addEventListener("click", () => {
    audio.startAmbient();
    openingOverlay.classList.add("is-fading");
    setTimeout(() => {
      openingOverlay.hidden = true;
    }, 1100);

    hud.hidden = false;
    appPhase = "exploring";
    startCameraTween(overviewPos, overviewTarget, 1500, () => {
      gfx.controls.enabled = true;
      // If all stars were already opened on a previous visit, trigger finale
      if (openedSet.size === MEMORIES.length && !finaleTriggered) {
        triggerFinale();
      }
    });
  });

  // --- Mute Toggle ---------------------------------------------------------
  muteBtn.addEventListener("click", () => {
    const muted = audio.toggleMute();
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.setAttribute("aria-label", muted ? "Unmute audio" : "Mute audio");
    muteIconOn.hidden = muted;
    muteIconOff.hidden = !muted;
  });

  // --- OrbitControls Auto-Rotate Pause on Interaction ----------------------
  gfx.controls.addEventListener("start", () => {
    if (idleResumeTimer) clearTimeout(idleResumeTimer);
    gfx.controls.autoRotate = false;
  });

  gfx.controls.addEventListener("end", () => {
    if (REDUCED_MOTION || appPhase !== "exploring") return;
    if (idleResumeTimer) clearTimeout(idleResumeTimer);
    idleResumeTimer = setTimeout(() => {
      if (appPhase === "exploring") gfx.controls.autoRotate = true;
    }, 2200);
  });

  // --- Memory Card Open / Close --------------------------------------------
  function findNextUnopened(fromIdx) {
    for (let offset = 1; offset <= MEMORIES.length; offset++) {
      const candidate = (fromIdx + offset) % MEMORIES.length;
      if (!openedSet.has(candidate)) return candidate;
    }
    return null;
  }

  function openStar(index, saveReturnPosition = true) {
    if (appPhase === "opening" || appPhase === "finale") return;

    if (saveReturnPosition && appPhase === "exploring") {
      savedCameraPos = gfx.camera.position.clone();
      savedTargetPos = gfx.controls.target.clone();
    }

    appPhase = "focused";
    activeStarIndex = index;
    gfx.controls.enabled = false;
    gfx.controls.autoRotate = false;

    const wasAlreadyOpened = openedSet.has(index);
    openedSet.add(index);
    saveOpenedSet(openedSet);
    updateProgressUI();
    refreshStarColors();

    if (!wasAlreadyOpened && openedSet.size > 1) {
      rebuildLines(true);
    }

    audio.playChime(index);

    // Position camera facing the star
    const starPos = gfx.starPositions[index];
    const outward = starPos.clone().normalize();
    if (outward.lengthSq() < 0.001) outward.set(0, 0, 1);
    const focusCamPos = starPos.clone().addScaledVector(outward, 9.5);
    focusCamPos.z += 3.5;

    const mem = MEMORIES[index];
    cardPhoto.src = mem.photo;
    cardPhoto.alt = mem.title;
    cardDate.textContent = mem.date;
    cardTitle.textContent = mem.title;
    cardText.textContent = mem.text;

    const nextIdx = findNextUnopened(index);
    nextUnopenedBtn.hidden = nextIdx === null;
    nextUnopenedBtn.dataset.nextIndex = nextIdx !== null ? String(nextIdx) : "";

    startCameraTween(focusCamPos, starPos, 900, () => {
      memoryBackdrop.hidden = false;
      requestAnimationFrame(() => {
        memoryBackdrop.classList.add("is-open");
      });
    });
  }

  function closeCard() {
    if (appPhase !== "focused") return;
    memoryBackdrop.classList.remove("is-open");
    activeStarIndex = null;
    refreshStarColors();

    setTimeout(() => {
      memoryBackdrop.hidden = true;
    }, 280);

    startCameraTween(savedCameraPos, savedTargetPos, 900, () => {
      if (openedSet.size === MEMORIES.length && !finaleTriggered) {
        appPhase = "finale";
        setTimeout(triggerFinale, 1000);
      } else {
        appPhase = "exploring";
        gfx.controls.enabled = true;
        if (!REDUCED_MOTION) gfx.controls.autoRotate = true;
      }
    });
  }

  closeCardBtn.addEventListener("click", closeCard);
  memoryBackdrop.addEventListener("click", (e) => {
    if (e.target === memoryBackdrop) closeCard();
  });

  nextUnopenedBtn.addEventListener("click", () => {
    const nextIdx = Number(nextUnopenedBtn.dataset.nextIndex);
    if (!Number.isInteger(nextIdx)) return;
    memoryBackdrop.classList.remove("is-open");
    setTimeout(() => {
      memoryBackdrop.hidden = true;
      openStar(nextIdx, false);
    }, 220);
  });

  // --- Tap / Raycast with >= 44px Screen Hit Radius -------------------------
  let pointerDownPos = null;
  const domEl = gfx.renderer.domElement;

  domEl.addEventListener("pointerdown", (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  domEl.addEventListener("pointerup", (e) => {
    if (!pointerDownPos || appPhase !== "exploring" || tween) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    pointerDownPos = null;
    if (Math.hypot(dx, dy) > 10) return; // Dragged, not tapped

    const rect = domEl.getBoundingClientRect();
    const tapX = e.clientX - rect.left;
    const tapY = e.clientY - rect.top;

    let bestIndex = -1;
    let bestDist = Infinity;
    const proj = new THREE.Vector3();

    gfx.memoryStars.forEach((sprite, idx) => {
      proj.copy(sprite.position).project(gfx.camera);
      if (proj.z > 1) return; // Behind camera
      const sx = ((proj.x + 1) * 0.5) * rect.width;
      const sy = ((-proj.y + 1) * 0.5) * rect.height;
      const dist = Math.hypot(tapX - sx, tapY - sy);
      // 44px minimum diameter => 22px radius (use 28px for comfortable touch)
      if (dist <= 28 && dist < bestDist) {
        bestDist = dist;
        bestIndex = idx;
      }
    });

    if (bestIndex !== -1) {
      openStar(bestIndex, true);
    }
  });

  // --- Finale Sequence -----------------------------------------------------
  function triggerFinale() {
    if (finaleTriggered) return;
    finaleTriggered = true;
    appPhase = "finale";
    gfx.controls.enabled = false;
    gfx.controls.autoRotate = !REDUCED_MOTION;

    // Pulse all stars once + draw full heart
    pulseAllBoost = 1.0;
    rebuildLines(true);

    // Launch a few shooting stars
    if (!REDUCED_MOTION) {
      for (let i = 0; i < 5; i++) {
        setTimeout(() => gfx.spawnShootingStar(), i * 480);
      }
    }

    // Build finale card text
    finaleHeading.textContent = HER_NAME.trim()
      ? `Happy Birthday, ${HER_NAME.trim()}`
      : "Happy Birthday";

    const rawMsg =
      FINALE_MESSAGE.trim() ||
      "Every star in this sky is a moment I treasure with you.\n\nThank you for making every ordinary day feel like magic.\n\nHere's to another year of us.";
    const paragraphs = rawMsg.split(/\n\s*\n/).filter(Boolean);

    finaleParagraphs.innerHTML = "";
    replayBtn.classList.remove("is-visible");

    const pEls = paragraphs.map((text) => {
      const p = document.createElement("p");
      p.className = "finale-paragraph";
      p.textContent = text.trim();
      finaleParagraphs.appendChild(p);
      return p;
    });

    setTimeout(() => {
      finaleOverlay.hidden = false;
      requestAnimationFrame(() => finaleOverlay.classList.add("is-visible"));

      const stepMs = REDUCED_MOTION ? 250 : 1500;
      pEls.forEach((p, idx) => {
        setTimeout(() => p.classList.add("is-visible"), 400 + idx * stepMs);
      });
      setTimeout(
        () => replayBtn.classList.add("is-visible"),
        400 + pEls.length * stepMs
      );
    }, 900);
  }

  replayBtn.addEventListener("click", () => {
    clearOpenedSet();
    openedSet.clear();
    finaleTriggered = false;
    activeStarIndex = null;
    clearLines();
    refreshStarColors();
    updateProgressUI();

    finaleOverlay.classList.remove("is-visible");
    setTimeout(() => {
      finaleOverlay.hidden = true;
    }, 600);

    hud.hidden = true;
    appPhase = "opening";
    gfx.controls.enabled = false;
    gfx.camera.position.set(0, 0, 96);
    gfx.controls.target.set(0, 0, 0);

    openingOverlay.hidden = false;
    openingOverlay.classList.remove("is-fading");
    playOpeningText();
  });

  // --- Resize Handling -----------------------------------------------------
  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    gfx.camera.aspect = w / h;
    gfx.camera.updateProjectionMatrix();
    gfx.renderer.setSize(w, h);
  });

  // --- Visibility Pause & Adaptive Quality (FPS < 25 for 3s) ---------------
  let isPaused = document.hidden;
  let lastTime = performance.now();
  let fpsWindowStart = lastTime;
  let frameCount = 0;
  let lowFpsSeconds = 0;
  let qualityReduced = false;

  document.addEventListener("visibilitychange", () => {
    isPaused = document.hidden;
    if (!isPaused) {
      lastTime = performance.now();
      fpsWindowStart = lastTime;
      frameCount = 0;
    }
  });

  // --- Main Render Loop ----------------------------------------------------
  function animate(now) {
    requestAnimationFrame(animate);
    if (isPaused) return;

    const dtMs = Math.min(now - lastTime, 100);
    const dt = dtMs * 0.001;
    lastTime = now;

    // Adaptive quality check (1-second buckets)
    if (!qualityReduced && appPhase !== "opening") {
      frameCount++;
      if (now - fpsWindowStart >= 1000) {
        const fps = (frameCount * 1000) / (now - fpsWindowStart);
        lowFpsSeconds = fps < 25 ? lowFpsSeconds + 1 : 0;
        if (lowFpsSeconds >= 3) {
          qualityReduced = true;
          gfx.renderer.setPixelRatio(1);
          gfx.halveParticles();
        }
        fpsWindowStart = now;
        frameCount = 0;
      }
    }

    // Opening slow camera push
    if (appPhase === "opening" && !REDUCED_MOTION) {
      gfx.camera.position.z = Math.max(62, gfx.camera.position.z - dt * 2.2);
      gfx.camera.lookAt(0, 0, 0);
    }

    // Camera tweening
    if (tween) {
      tween.elapsed += dtMs;
      const t = Math.min(tween.elapsed / tween.duration, 1);
      const eased = easeInOutCubic(t);

      gfx.camera.position.lerpVectors(tween.startPos, tween.toPos, eased);
      gfx.controls.target.lerpVectors(tween.startTarget, tween.toTarget, eased);
      gfx.camera.quaternion.slerpQuaternions(tween.startQuat, tween.endQuat, eased);

      if (t >= 1) {
        const cb = tween.onComplete;
        tween = null;
        if (cb) cb();
      }
    } else if (gfx.controls.enabled) {
      gfx.controls.update();
    }

    // Starfield slow drift
    if (!REDUCED_MOTION) {
      gfx.starLayers.forEach((layer) => {
        layer.points.rotation.y += layer.speed * dt;
      });
    }

    // Memory stars gentle pulse + finale pulse
    if (pulseAllBoost > 0) {
      pulseAllBoost = Math.max(0, pulseAllBoost - dt * 0.8);
    }
    const timeSec = now * 0.001;
    gfx.memoryStars.forEach((sprite, idx) => {
      const base = idx === activeStarIndex ? 2.65 : openedSet.has(idx) ? 2.1 : 1.75;
      const pulse = REDUCED_MOTION
        ? 0
        : Math.sin(timeSec * 1.9 + sprite.userData.phase) * 0.14;
      const scale = base + pulse + pulseAllBoost * 1.1;
      sprite.scale.set(scale, scale, 1);
    });

    // Animate growing constellation lines
    for (let i = lineAnimations.length - 1; i >= 0; i--) {
      const anim = lineAnimations[i];
      anim.elapsed += dtMs;
      const t = Math.min(anim.elapsed / anim.duration, 1);
      const posAttr = anim.geo.getAttribute("position");
      const cur = new THREE.Vector3().lerpVectors(anim.p1, anim.p2, easeInOutCubic(t));
      posAttr.setXYZ(1, cur.x, cur.y, cur.z);
      posAttr.needsUpdate = true;
      if (t >= 1) lineAnimations.splice(i, 1);
    }

    // Update shooting stars
    for (let i = gfx.shootingStars.length - 1; i >= 0; i--) {
      const s = gfx.shootingStars[i];
      s.life += dt;
      const posAttr = s.geo.getAttribute("position");
      const move = s.speed * dt;
      for (let v = 0; v < 2; v++) {
        posAttr.setXYZ(
          v,
          posAttr.getX(v) + s.dir.x * move,
          posAttr.getY(v) + s.dir.y * move,
          posAttr.getZ(v) + s.dir.z * move
        );
      }
      posAttr.needsUpdate = true;
      s.mat.opacity = Math.max(0, 1 - s.life / s.maxLife);
      if (s.life >= s.maxLife) {
        gfx.scene.remove(s.line);
        s.geo.dispose();
        s.mat.dispose();
        gfx.shootingStars.splice(i, 1);
      }
    }

    gfx.renderer.render(gfx.scene, gfx.camera);
  }

  requestAnimationFrame(animate);
}

init();
