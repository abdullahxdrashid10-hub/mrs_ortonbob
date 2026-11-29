/**
 * ============================================================================
 *  CONSTELLATION OF US — Configuration & Customization Guide
 * ============================================================================
 *
 *  1. PERSONALIZE THE GIFT:
 *     - Edit HER_NAME below (e.g., "Maya"). Leave "" for just "Happy Birthday".
 *     - Edit FINALE_MESSAGE below. Use blank lines (\n\n) to separate paragraphs;
 *       each paragraph fades in ~1.5 seconds apart during the finale.
 *
 *  2. ADD / EDIT MEMORIES:
 *     - Open `memories.js` and edit the `MEMORIES` array (36 entries matching
 *       the 36 anchor stars in `face_shape.js`).
 *     - Each entry has `{ date, title, text, photo }`. Empty `date` is hidden.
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
import { FACE } from "./face_shape.js";

// --- User-Editable Constants ------------------------------------------------
const HER_NAME = "";
const FINALE_MESSAGE = "";
const AMBIENT_AUDIO_URL = null; // Set to "./audio/ambient.mp3" if you add a file

const STORAGE_KEY = "coi_opened_v1";
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const IS_MOBILE = window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches;
const FACE_SCALE = 12;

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

  const PENTATONIC = [
    261.63, 293.66, 329.63, 392.0, 440.0,
    523.25, 587.33, 659.25, 783.99, 880.0,
  ];

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx && !window.__coiAudioCtx) return null;
      ctx = window.__coiAudioCtx || new AudioCtx();
      window.__coiAudioCtx = ctx;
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

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;

    const padGain = audioCtx.createGain();
    padGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    padGain.gain.exponentialRampToValueAtTime(0.045, audioCtx.currentTime + 2.5);

    filter.connect(padGain);
    padGain.connect(masterGain);

    const freqs = [130.81, 196.0, 261.63, 329.63];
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
// 3. FACE CONSTELLATION PLACEMENT & GEOMETRY HELPERS
// ============================================================================
function computeFaceCenter() {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const [x, y, z] of [...FACE.anchors, ...FACE.features]) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return {
    x: (minX + maxX) * 0.5,
    y: (minY + maxY) * 0.5,
    z: (minZ + maxZ) * 0.5,
  };
}

const FACE_CENTER = computeFaceCenter();

function toSceneVec(x, y, z) {
  return new THREE.Vector3(
    (x - FACE_CENTER.x) * FACE_SCALE,
    (y - FACE_CENTER.y) * FACE_SCALE,
    (z - FACE_CENTER.z) * FACE_SCALE
  );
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
  const initialPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(initialPixelRatio);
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
  // Start frontal and far back for the opening push
  camera.position.set(0, 0, 96);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.autoRotate = false; // Replaced by ±25° frontal sway
  controls.minDistance = 12;
  controls.maxDistance = 64;
  controls.minAzimuthAngle = -55 * (Math.PI / 180);
  controls.maxAzimuthAngle = 55 * (Math.PI / 180);
  controls.minPolarAngle = Math.PI / 2 - 0.35;
  controls.maxPolarAngle = Math.PI / 2 + 0.35;
  controls.enabled = false;

  // --- 3-Layer Deep Starfield (capped with FACE.dust budget) ---------------
  const dustCount = FACE.dust.length;
  const maxParticles = (IS_MOBILE ? 4000 : 8000) - dustCount;
  const layerConfigs = [
    { ratio: 0.5, size: 0.75, color: 0xbcd4ff, opacity: 0.6, radius: [70, 170], speed: 0.005 },
    { ratio: 0.35, size: 1.2, color: 0xe6e8ff, opacity: 0.72, radius: [45, 110], speed: -0.008 },
    { ratio: 0.15, size: 1.8, color: 0xfff0d6, opacity: 0.82, radius: [28, 75], speed: 0.012 },
  ];

  const dotTex = createStarDotTexture();
  const starLayers = layerConfigs.map((cfg) => {
    const count = Math.max(0, Math.floor(maxParticles * cfg.ratio));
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

  // --- FACE.dust (THREE.Points with per-particle size & brightness) --------
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBaseBrightness = new Float32Array(dustCount);
  const dustBoosts = new Float32Array(dustCount);
  const dustSizes = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const [dx, dy, dz, b] = FACE.dust[i];
    const v = toSceneVec(dx, dy, dz);
    dustPositions[i * 3] = v.x;
    dustPositions[i * 3 + 1] = v.y;
    dustPositions[i * 3 + 2] = v.z;
    dustBaseBrightness[i] = 0.14 + b * 0.38;
    dustBoosts[i] = 0;
    dustSizes[i] = 1.6 + b * 3.4;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setAttribute("aSize", new THREE.BufferAttribute(dustSizes, 1));
  dustGeo.setAttribute(
    "aAlpha",
    new THREE.BufferAttribute(new Float32Array(dustBaseBrightness), 1)
  );
  dustGeo.setDrawRange(0, dustCount);

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: initialPixelRatio },
      uGlobalBoost: { value: 0.0 },
      uColor: { value: new THREE.Color(0xaecbff) },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      varying float vAlpha;
      uniform float uPixelRatio;
      uniform float uGlobalBoost;
      void main() {
        vAlpha = clamp(aAlpha + uGlobalBoost * 0.48, 0.0, 1.0);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (38.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      uniform vec3 uColor;
      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uColor, glow * vAlpha);
      }
    `,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // --- FACE.features (Small Dim Star Sprites) ------------------------------
  const glowTex = createGlowTexture();
  FACE.features.forEach(([fx, fy, fz]) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xa9c8ff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(toSceneVec(fx, fy, fz));
    sprite.scale.set(0.68, 0.68, 1);
    scene.add(sprite);
  });

  // --- FACE.anchors (36 Memory Star Sprites) -------------------------------
  const starPositions = FACE.anchors.map(([ax, ay, az]) => toSceneVec(ax, ay, az));
  const UNOPENED_COLOR = new THREE.Color(0xc7e0ff);
  const OPENED_COLOR = new THREE.Color(0xffd275);
  const HIGHLIGHT_COLOR = new THREE.Color(0xffffff);

  const memoryStars = starPositions.map((pos, index) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: UNOPENED_COLOR.clone(),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(1.55, 1.55, 1);
    sprite.userData = { index, phase: index * 0.7 };
    scene.add(sprite);
    return sprite;
  });

  // --- FACE.lines (Single THREE.LineSegments assigned to nearest anchor) ---
  const segCount = FACE.lines.length;
  const linePositions = new Float32Array(segCount * 6);
  const lineColors = new Float32Array(segCount * 6); // Initially 0 (invisible)
  const lineAnchors = new Int16Array(segCount);
  const lineOpacities = new Float32Array(segCount);
  const lineTargets = new Float32Array(segCount);

  for (let i = 0; i < segCount; i++) {
    const [pA, pB] = FACE.lines[i];
    const vA = toSceneVec(pA[0], pA[1], pA[2]);
    const vB = toSceneVec(pB[0], pB[1], pB[2]);
    linePositions[i * 6] = vA.x;
    linePositions[i * 6 + 1] = vA.y;
    linePositions[i * 6 + 2] = vA.z;
    linePositions[i * 6 + 3] = vB.x;
    linePositions[i * 6 + 4] = vB.y;
    linePositions[i * 6 + 5] = vB.z;

    const mid = new THREE.Vector3().addVectors(vA, vB).multiplyScalar(0.5);
    let nearest = 0;
    let bestDist = Infinity;
    for (let a = 0; a < starPositions.length; a++) {
      const d = mid.distanceToSquared(starPositions[a]);
      if (d < bestDist) {
        bestDist = d;
        nearest = a;
      }
    }
    lineAnchors[i] = nearest;
  }

  const linesGeo = new THREE.BufferGeometry();
  linesGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
  linesGeo.setAttribute("color", new THREE.BufferAttribute(lineColors, 3));

  const linesMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const faceLines = new THREE.LineSegments(linesGeo, linesMat);
  scene.add(faceLines);

  // --- Shooting Stars Group (for Finale) -----------------------------------
  const shootingStars = [];

  function spawnShootingStar() {
    if (REDUCED_MOTION) return;
    const start = new THREE.Vector3(
      (Math.random() - 0.5) * 38,
      14 + Math.random() * 12,
      (Math.random() - 0.5) * 16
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
    dustGeo.setDrawRange(0, Math.floor(dustCount / 2));
    dustMat.uniforms.uPixelRatio.value = 1;
  }

  return {
    renderer,
    scene,
    camera,
    controls,
    starLayers,
    dustGeo,
    dustMat,
    dustPositions,
    dustBaseBrightness,
    dustBoosts,
    dustCount,
    memoryStars,
    starPositions,
    linesGeo,
    lineAnchors,
    lineOpacities,
    lineTargets,
    segCount,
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
    const dateEl = card.querySelector(".memory-date");
    dateEl.textContent = m.date;
    dateEl.hidden = !m.date || !m.date.trim();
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
  const cardPhotoBlur = document.getElementById("card-photo-blur");
  const cardPhoto = document.getElementById("card-photo");
  const cardDate = document.getElementById("card-date");
  const cardTitle = document.getElementById("card-title");
  const cardText = document.getElementById("card-text");
  const nextUnopenedBtn = document.getElementById("next-unopened-btn");
  const lightboxOverlay = document.getElementById("lightbox-overlay");
  const lightboxImg = document.getElementById("lightbox-img");

  const finaleOverlay = document.getElementById("finale-overlay");
  const finaleHeading = document.getElementById("finale-heading");
  const finaleParagraphs = document.getElementById("finale-paragraphs");
  const replayBtn = document.getElementById("replay-btn");

  // State
  let appPhase = "opening"; // "opening" | "exploring" | "focused" | "finale"
  let activeStarIndex = null;
  let isUserInteracting = false;
  let idleResumeTimer = null;
  let swayElapsed = 0;
  let finaleTriggered = false;
  let pulseAllBoost = 0;
  let finaleGlow = 0;
  let finaleGlowTarget = 0;

  // Frontal camera overview (scaled to fit 390px portrait with margin)
  const overviewDistance = IS_MOBILE ? 44 : 32;
  const overviewPos = new THREE.Vector3(0, 0, overviewDistance);
  const overviewTarget = new THREE.Vector3(0, 0, 0);
  let savedCameraPos = overviewPos.clone();
  let savedTargetPos = overviewTarget.clone();

  let tween = null;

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

  // --- Star Appearance, Lines & Nearby Dust -------------------------------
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

  function syncLineTargets() {
    for (let i = 0; i < gfx.segCount; i++) {
      gfx.lineTargets[i] = openedSet.has(gfx.lineAnchors[i]) ? 1.0 : 0.0;
    }
  }

  function boostNearbyDust(anchorIdx) {
    const anchor = gfx.starPositions[anchorIdx];
    const radiusSq = 4.2 * 4.2;
    const alphaAttr = gfx.dustGeo.getAttribute("aAlpha");

    for (let i = 0; i < gfx.dustCount; i++) {
      const dx = gfx.dustPositions[i * 3] - anchor.x;
      const dy = gfx.dustPositions[i * 3 + 1] - anchor.y;
      const dz = gfx.dustPositions[i * 3 + 2] - anchor.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < radiusSq) {
        const falloff = 1 - Math.sqrt(d2) / 4.2;
        gfx.dustBoosts[i] = Math.max(gfx.dustBoosts[i], falloff * 0.24);
        alphaAttr.setX(i, gfx.dustBaseBrightness[i] + gfx.dustBoosts[i]);
      }
    }
    alphaAttr.needsUpdate = true;
  }

  function resetDustAndLines() {
    gfx.lineOpacities.fill(0);
    gfx.lineTargets.fill(0);
    const colAttr = gfx.linesGeo.getAttribute("color");
    colAttr.array.fill(0);
    colAttr.needsUpdate = true;

    gfx.dustBoosts.fill(0);
    const alphaAttr = gfx.dustGeo.getAttribute("aAlpha");
    for (let i = 0; i < gfx.dustCount; i++) {
      alphaAttr.setX(i, gfx.dustBaseBrightness[i]);
    }
    alphaAttr.needsUpdate = true;
    finaleGlow = 0;
    finaleGlowTarget = 0;
    gfx.dustMat.uniforms.uGlobalBoost.value = 0;
  }

  // Initialize persisted state
  refreshStarColors();
  updateProgressUI();
  syncLineTargets();
  if (openedSet.size > 0) {
    for (let i = 0; i < gfx.segCount; i++) {
      gfx.lineOpacities[i] = gfx.lineTargets[i];
    }
    openedSet.forEach((idx) => boostNearbyDust(idx));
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

  // --- OrbitControls Sway Pause on Interaction -----------------------------
  gfx.controls.addEventListener("start", () => {
    isUserInteracting = true;
    if (idleResumeTimer) clearTimeout(idleResumeTimer);
  });

  gfx.controls.addEventListener("end", () => {
    if (idleResumeTimer) clearTimeout(idleResumeTimer);
    idleResumeTimer = setTimeout(() => {
      isUserInteracting = false;
    }, 2000);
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

    const wasAlreadyOpened = openedSet.has(index);
    openedSet.add(index);
    saveOpenedSet(openedSet);
    updateProgressUI();
    refreshStarColors();

    if (!wasAlreadyOpened) {
      syncLineTargets();
      boostNearbyDust(index);
    }

    audio.playChime(index);

    // Frontal focus position facing the star
    const starPos = gfx.starPositions[index];
    const focusCamPos = starPos.clone().add(
      new THREE.Vector3(starPos.x * 0.12, starPos.y * 0.08, 11.0)
    );

    const mem = MEMORIES[index];
    cardPhotoBlur.src = mem.photo;
    cardPhoto.src = mem.photo;
    cardPhoto.alt = mem.title;
    cardDate.textContent = mem.date;
    cardDate.hidden = !mem.date || !mem.date.trim();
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
      }
    });
  }

  closeCardBtn.addEventListener("click", closeCard);
  memoryBackdrop.addEventListener("click", (e) => {
    if (e.target === memoryBackdrop) closeCard();
  });

  cardPhoto.addEventListener("click", () => {
    if (!cardPhoto.src) return;
    lightboxImg.src = cardPhoto.src;
    lightboxImg.alt = cardPhoto.alt;
    lightboxOverlay.hidden = false;
    requestAnimationFrame(() => lightboxOverlay.classList.add("is-open"));
  });

  lightboxOverlay.addEventListener("click", () => {
    lightboxOverlay.classList.remove("is-open");
    setTimeout(() => {
      lightboxOverlay.hidden = true;
    }, 240);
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
    if (Math.hypot(dx, dy) > 10) return;

    const rect = domEl.getBoundingClientRect();
    const tapX = e.clientX - rect.left;
    const tapY = e.clientY - rect.top;

    let bestIndex = -1;
    let bestDist = Infinity;
    const proj = new THREE.Vector3();

    gfx.memoryStars.forEach((sprite, idx) => {
      proj.copy(sprite.position).project(gfx.camera);
      if (proj.z > 1) return;
      const sx = ((proj.x + 1) * 0.5) * rect.width;
      const sy = ((-proj.y + 1) * 0.5) * rect.height;
      const dist = Math.hypot(tapX - sx, tapY - sy);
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

    // Pull camera back to dead-center frontal, brighten lines & dust, pulse once
    startCameraTween(overviewPos, overviewTarget, 1100, () => {
      pulseAllBoost = 1.0;
      finaleGlowTarget = 1.0;
      gfx.lineTargets.fill(1.0);

      if (!REDUCED_MOTION) {
        for (let i = 0; i < 5; i++) {
          setTimeout(() => gfx.spawnShootingStar(), i * 450);
        }
      }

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
    });
  }

  replayBtn.addEventListener("click", () => {
    clearOpenedSet();
    openedSet.clear();
    finaleTriggered = false;
    activeStarIndex = null;
    resetDustAndLines();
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
  const swaySpherical = new THREE.Spherical();
  const swayOffset = new THREE.Vector3();
  const maxSwayRad = 25 * (Math.PI / 180);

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

    // Camera tweening vs OrbitControls + ±25° frontal sway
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
      if (appPhase === "exploring" && !isUserInteracting && !REDUCED_MOTION) {
        swayElapsed += dt;
        const targetTheta = Math.sin(swayElapsed * 0.32) * maxSwayRad;
        swayOffset.copy(gfx.camera.position).sub(gfx.controls.target);
        swaySpherical.setFromVector3(swayOffset);
        swaySpherical.theta += (targetTheta - swaySpherical.theta) * Math.min(1, dt * 1.4);
        swayOffset.setFromSpherical(swaySpherical);
        gfx.camera.position.copy(gfx.controls.target).add(swayOffset);
      }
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
      pulseAllBoost = Math.max(0, pulseAllBoost - dt * 0.75);
    }
    const timeSec = now * 0.001;
    gfx.memoryStars.forEach((sprite, idx) => {
      const base = idx === activeStarIndex ? 2.2 : openedSet.has(idx) ? 1.75 : 1.45;
      const pulse = REDUCED_MOTION
        ? 0
        : Math.sin(timeSec * 1.9 + sprite.userData.phase) * 0.12;
      const scale = base + pulse + pulseAllBoost * 1.05;
      sprite.scale.set(scale, scale, 1);
    });

    // Smoothly fade in FACE.lines segments (700ms) & finale glow
    if (finaleGlow < finaleGlowTarget) {
      finaleGlow = Math.min(finaleGlowTarget, finaleGlow + dt / 0.9);
      gfx.dustMat.uniforms.uGlobalBoost.value = finaleGlow;
    }

    let linesDirty = false;
    const colAttr = gfx.linesGeo.getAttribute("color");
    const fadeSpeed = REDUCED_MOTION ? 10 : 1 / 0.7; // 700ms fade-in
    const glowMul = 1.0 + finaleGlow * 0.55;

    for (let i = 0; i < gfx.segCount; i++) {
      const cur = gfx.lineOpacities[i];
      const tgt = gfx.lineTargets[i];
      if (Math.abs(cur - tgt) > 0.001 || finaleGlow > 0) {
        const next =
          cur < tgt
            ? Math.min(tgt, cur + dt * fadeSpeed)
            : Math.max(tgt, cur - dt * fadeSpeed);
        gfx.lineOpacities[i] = next;
        const r = Math.min(1, next * 0.85 * glowMul);
        const g = Math.min(1, next * 0.78 * glowMul);
        const b = Math.min(1, next * 0.58 * glowMul);
        const idx6 = i * 6;
        colAttr.array[idx6] = r;
        colAttr.array[idx6 + 1] = g;
        colAttr.array[idx6 + 2] = b;
        colAttr.array[idx6 + 3] = r;
        colAttr.array[idx6 + 4] = g;
        colAttr.array[idx6 + 5] = b;
        linesDirty = true;
      }
    }
    if (linesDirty) colAttr.needsUpdate = true;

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
