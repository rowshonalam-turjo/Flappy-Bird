/**
 * Flappy Bird Arcade
 * Engine: HTML5 Canvas 2D
 * Logical Resolution: 480 x 600
 */

// ==========================================
// 1. CONFIGURATION & CONSTANTS
// ==========================================
const CONFIG = {
  // Canvas Resolution
  CANVAS_WIDTH: 480,
  CANVAS_HEIGHT: 600,

  // World & Ground
  GROUND_Y: 520,
  GROUND_HEIGHT: 80,

  // Bird Physical Properties
  BIRD_START_X: 100,
  BIRD_START_Y: 260,
  BIRD_WIDTH: 46,
  BIRD_HEIGHT: 32,
  BIRD_HITBOX_PADDING: { x: 4, y: 3, w: 38, h: 26 },
  MAX_ROTATION_UP: -0.38, // ~ -22 degrees
  MAX_ROTATION_DOWN: 1.25, // ~ 72 degrees

  // Pipe Dimensions
  PIPE_WIDTH: 64,

  // Gap Center Safe Margins
  MIN_GAP_CENTER: 135,
  MAX_GAP_CENTER: 375,

  // Animation Timers
  WING_ANIM_SPEED_READY: 140, // ms per frame
  WING_ANIM_SPEED_PLAY: 90,   // ms per frame

  // Storage Keys
  STORAGE_KEY_HIGHSCORE: 'flappyBirdHighScore',
  STORAGE_KEY_MUTED: 'flappyBirdMuted',
  STORAGE_KEY_DIFFICULTY: 'flappyBirdSelectedDifficulty'
};

// ==========================================
// DIFFICULTY SPECIFICATIONS (Easy, Medium, Hard)
// ==========================================
const DIFFICULTIES = {
  easy: {
    id: 'easy',
    name: 'EASY',
    shortName: 'EASY',
    color: '#22c55e',
    dotColor: '#22c55e',
    gravity: 0.28,
    flapImpulse: -5.8,
    maxFallSpeed: 7.6,
    baseGap: 224,
    minGap: 186,
    baseSpeed: 2.2,
    maxSpeed: 3.9,
    speedPerPoint: 0.04,
    pipeSpacing: 330,
    firstPipeDistance: 350,
    maxGapShift: 55,
    storageKey: 'flappyBirdHighScore_easy'
  },
  medium: {
    id: 'medium',
    name: 'MEDIUM',
    shortName: 'MED',
    color: '#f59e0b',
    dotColor: '#f59e0b',
    gravity: 0.38,
    flapImpulse: -6.8,
    maxFallSpeed: 9.0,
    baseGap: 170,
    minGap: 140,
    baseSpeed: 3.0,
    maxSpeed: 5.5,
    speedPerPoint: 0.055,
    pipeSpacing: 275,
    firstPipeDistance: 310,
    maxGapShift: 92,
    storageKey: 'flappyBirdHighScore_medium'
  },
  hard: {
    id: 'hard',
    name: 'HARD',
    shortName: 'HARD',
    color: '#ef4444',
    dotColor: '#ef4444',
    gravity: 0.46,
    flapImpulse: -7.6,
    maxFallSpeed: 10.4,
    baseGap: 134,
    minGap: 112,
    baseSpeed: 3.9,
    maxSpeed: 6.4,
    speedPerPoint: 0.065,
    pipeSpacing: 235,
    firstPipeDistance: 280,
    maxGapShift: 125,
    storageKey: 'flappyBirdHighScore_hard'
  }
};

const MAX_LIVES = 5;
const KEYS_PER_LIFE = 3;
const MEGA_GIFT_PIPE_INTERVAL = 30;

// Game States
const GAME_STATE = {
  READY: 'READY',
  PLAYING: 'PLAYING',
  GAME_OVER: 'GAME_OVER'
};

// ==========================================
// 2. STATE STORAGE
// ==========================================
let canvas = null;
let ctx = null;
let container = null;

let currentState = GAME_STATE.READY;
let selectedDifficulty = 'medium';
let score = 0;
let highScore = 0; // High score for active difficulty
const highScores = {
  easy: 0,
  medium: 0,
  hard: 0
};
let isMuted = false;
let gameOverTime = 0; // For input restart cooldown
let lastTime = 0;
let animationFrameId = null;
let dieSoundTimeout = null;

// Bird Runtime State
const bird = {
  x: CONFIG.BIRD_START_X,
  y: CONFIG.BIRD_START_Y,
  width: CONFIG.BIRD_WIDTH,
  height: CONFIG.BIRD_HEIGHT,
  vy: 0,
  rotation: 0,
  frameIndex: 0,
  animTimer: 0,
  bobTimer: 0,
  hasShield: false,
  groundCooldown: 0,
  blinkTimer: 0
};

// Pipe Array & Spawning State
let pipes = [];
let pipeSpawnCount = 0;
let pipesCleared = 0;
let nextMegaGiftPipe = MEGA_GIFT_PIPE_INTERVAL;
let pendingMegaGift = false;
let lastMegaVariant = -1;
let speedScoreProgress = 0;
let lastGapCenter = 250;
let groundScrollOffset = 0;

// Attractive Arcade Pickups, Lives, Keys & Effects
let collectibles = [];
let floatingTexts = [];
let shockwaves = [];
let lives = 0;
let keysCollected = 0;
let doubleScoreTimer = 0;
let shakeTimer = 0;
let shakeIntensity = 0;
let lastMilestoneAwarded = 0;

function prefersReducedMotion() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function triggerScreenShake(intensity = 8, durationMs = 240) {
  if (prefersReducedMotion()) return;
  shakeIntensity = Math.max(shakeIntensity, intensity);
  shakeTimer = Math.max(shakeTimer, durationMs);
}

function addFloatingText(x, y, text, color = '#fbbf24', size = 18) {
  floatingTexts.push({
    x,
    y,
    text,
    color,
    size,
    vy: -1.4,
    alpha: 1.0,
    scale: 0.7,
    life: 0,
    maxLife: 1100
  });
}

function spawnShockwave(x, y, color = '#fb923c', maxRadius = 210) {
  shockwaves.push({
    x,
    y,
    radius: 12,
    maxRadius,
    color,
    alpha: 0.95,
    lineWidth: 7
  });
}

// Speed Streaks (Disabled as requested for clean visuals)
let speedParticles = [];

function spawnSpeedStreak(boost = false) {
  // Trail effect removed for clean classic gameplay
  return;
}

function updateSpeedParticles(dt) {
  if (speedParticles.length > 0) {
    speedParticles = [];
  }
}

function drawSpeedParticles() {
  // Trail effect removed
}

// ==========================================
// COLLISION BURST PARTICLE SYSTEM (Colored Squares)
// ==========================================
let collisionParticles = [];

const BURST_COLORS = {
  pipe: [
    { fill: '#06b6d4', glow: '#0891b2' }, // Neon Cyan
    { fill: '#38bdf8', glow: '#0284c7' }, // Electric Blue
    { fill: '#d946ef', glow: '#c026d3' }, // Neon Magenta
    { fill: '#fef08a', glow: '#eab308' }, // Golden Spark
    { fill: '#f43f5e', glow: '#e11d48' }, // Neon Rose
    { fill: '#ffffff', glow: '#38bdf8' }, // Flash White
    { fill: '#4ade80', glow: '#16a34a' }  // Neon Emerald
  ],
  ground: [
    { fill: '#facc15', glow: '#ca8a04' }, // Gold Spark
    { fill: '#fb923c', glow: '#ea580c' }, // Neon Orange
    { fill: '#f43f5e', glow: '#e11d48' }, // Hot Coral
    { fill: '#d946ef', glow: '#c026d3' }, // Magenta Spark
    { fill: '#e879f9', glow: '#a855f7' }, // Bright Violet
    { fill: '#ffffff', glow: '#facc15' }, // White Flash
    { fill: '#22c55e', glow: '#15803d' }  // Neon Grass Green
  ],
  gift: [
    { fill: '#fde047', glow: '#eab308' }, // Gold
    { fill: '#f43f5e', glow: '#e11d48' }, // Ribbon Red
    { fill: '#4ade80', glow: '#16a34a' }, // Emerald
    { fill: '#38bdf8', glow: '#0284c7' }, // Sky
    { fill: '#ffffff', glow: '#fde047' }  // Sparkle
  ],
  boom: [
    { fill: '#ef4444', glow: '#b91c1c' }, // Blast Red
    { fill: '#f97316', glow: '#ea580c' }, // Fire Orange
    { fill: '#fde047', glow: '#eab308' }, // Core Yellow
    { fill: '#ffffff', glow: '#f97316' }, // Flash White
    { fill: '#73bf2e', glow: '#4d7c0f' }  // Shattered Pipe Green
  ],
  key: [
    { fill: '#fde047', glow: '#eab308' }, // Pure Gold
    { fill: '#f59e0b', glow: '#d97706' }, // Amber
    { fill: '#ffffff', glow: '#fde047' }, // Shine
    { fill: '#fef08a', glow: '#ca8a04' }  // Pale Gold
  ],
  mega: [
    { fill: '#fde047', glow: '#eab308' }, // Royal Gold
    { fill: '#c084fc', glow: '#9333ea' }, // Royal Purple
    { fill: '#fb7185', glow: '#e11d48' }, // Heart Ruby
    { fill: '#38bdf8', glow: '#0284c7' }, // Diamond Cyan
    { fill: '#ffffff', glow: '#fde047' }  // Flash Spark
  ]
};

function spawnCollisionBurst(originX, originY, type = 'pipe', count = 38) {
  const palette = BURST_COLORS[type] || BURST_COLORS.pipe;

  for (let i = 0; i < count; i++) {
    const colorChoice = palette[Math.floor(Math.random() * palette.length)];

    let vx, vy;
    const speed = 2.8 + Math.random() * 8.8;

    if (type === 'ground') {
      // Fan explosion upward and outward from ground impact point
      const angle = -Math.PI * (0.12 + Math.random() * 0.76); // -22 to -158 degrees
      vx = Math.cos(angle) * speed * 1.15;
      vy = Math.sin(angle) * speed;
    } else {
      // 360-degree omnidirectional burst with slight backward rebound
      const angle = Math.random() * Math.PI * 2;
      vx = Math.cos(angle) * speed - 1.2;
      vy = Math.sin(angle) * speed;
    }

    // Small colored squares (3px, 4.5px, 6px)
    const size = Math.random() < 0.35 ? 6 : (Math.random() < 0.65 ? 4.5 : 3);

    collisionParticles.push({
      x: originX + (Math.random() - 0.5) * 10,
      y: originY + (Math.random() - 0.5) * 10,
      size: size,
      vx: vx,
      vy: vy,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.45,
      gravity: type === 'ground' ? 0.34 : 0.28,
      drag: 0.965,
      color: colorChoice.fill,
      glowColor: colorChoice.glow,
      alpha: 1.0,
      decay: 0.015 + Math.random() * 0.022 // ~45-65 frames
    });
  }
}

function updateCollisionParticles(dt) {
  for (let i = collisionParticles.length - 1; i >= 0; i--) {
    const p = collisionParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.vx *= Math.pow(p.drag, dt);
    p.vy *= Math.pow(p.drag, dt);
    p.rotation += p.rotationSpeed * dt;
    p.alpha -= p.decay * dt;

    // Bounce off ground
    if (p.y >= CONFIG.GROUND_Y - p.size / 2) {
      p.y = CONFIG.GROUND_Y - p.size / 2;
      p.vy = -Math.abs(p.vy) * 0.38;
      p.vx *= 0.72;
    }

    if (p.alpha <= 0 || p.x < -30 || p.x > CONFIG.CANVAS_WIDTH + 30) {
      collisionParticles.splice(i, 1);
    }
  }
}

function drawCollisionParticles() {
  if (collisionParticles.length === 0) return;
  ctx.save();
  for (let i = 0; i < collisionParticles.length; i++) {
    const p = collisionParticles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    ctx.fillStyle = p.color;

    // Render rotated small colored square cleanly without blur
    ctx.translate(Math.round(p.x), Math.round(p.y));
    ctx.rotate(p.rotation);
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.restore();
  }
  ctx.restore();
}

// ==========================================
// 3. ASSET MANAGEMENT & AUDIO ENGINE
// ==========================================
const assets = {
  images: {
    bg: null,
    bird: null,
    birdFrames: [],
    topPipe: null,
    bottomPipe: null
  },
  sounds: {
    wing: null,
    point: null,
    hit: null,
    die: null,
    swoosh: null
  },
  imagesLoaded: false
};

// Web Audio API Synthesizer Fallback (Ensures zero missing-audio errors)
let audioCtx = null;
function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playSynthesizedSound(type) {
  if (isMuted) return;
  try {
    const actx = getAudioContext();
    if (!actx) return;

    const now = actx.currentTime;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.connect(gain);
    gain.connect(actx.destination);

    if (type === 'wing') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(750, now + 0.12);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'point') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(987.77, now); // B5
      osc.frequency.setValueAtTime(1318.51, now + 0.11); // E6
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === 'hit') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.15);
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === 'die') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(450, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.36);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.start(now);
      osc.stop(now + 0.38);
    } else if (type === 'swoosh') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.15);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === 'gift') {
      // Cheerful 3-note mystery gift chime (C5 -> E5 -> G5 -> C6)
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.06);
      osc.frequency.setValueAtTime(783.99, now + 0.12);
      osc.frequency.setValueAtTime(1046.5, now + 0.18);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.34);
    } else if (type === 'boom') {
      // Punchy retro arcade BOOM blast
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.38);
      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.42);
    } else if (type === 'shield') {
      // Crisp protective shield resonance
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'key') {
      // Crisp sparkling golden key pickup
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1174.66, now + 0.07);
      osc.frequency.setValueAtTime(1567.98, now + 0.14);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === 'life') {
      // Uplifting extra life fanfare
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.07);
      osc.frequency.setValueAtTime(783.99, now + 0.14);
      osc.frequency.setValueAtTime(1046.5, now + 0.21);
      osc.frequency.setValueAtTime(1318.51, now + 0.28);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === 'mega') {
      // Grand Mega Gift royal fanfare
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(739.99, now + 0.08);
      osc.frequency.setValueAtTime(880.0, now + 0.16);
      osc.frequency.setValueAtTime(1174.66, now + 0.24);
      osc.frequency.setValueAtTime(1479.98, now + 0.34);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      osc.start(now);
      osc.stop(now + 0.56);
    }
  } catch (e) {
    console.warn('Synthesizer sound error:', e);
  }
}

function playSound(name) {
  if (isMuted) return;

  const sound = assets.sounds[name];
  if (sound && sound.readyState >= 2) {
    try {
      sound.currentTime = 0;
      const playPromise = sound.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // If browser restricts audio or file fails, use synth fallback
          playSynthesizedSound(name);
        });
      }
    } catch {
      playSynthesizedSound(name);
    }
  } else {
    // Audio file not yet ready or failed, trigger synth fallback
    playSynthesizedSound(name);
  }
}

function loadAssets() {
  return new Promise((resolve) => {
    let loadedCount = 0;
    const imageSources = [
      { key: 'bg', src: './flappybirdbg.png' },
      { key: 'bird', src: './flappybird.png' },
      { key: 'bird0', src: './flappybird0.png' },
      { key: 'bird1', src: './flappybird1.png' },
      { key: 'bird2', src: './flappybird2.png' },
      { key: 'bird3', src: './flappybird3.png' },
      { key: 'topPipe', src: './toppipe.png' },
      { key: 'bottomPipe', src: './bottompipe.png' }
    ];

    const soundSources = [
      { key: 'wing', src: './sfx_wing.wav' },
      { key: 'swoosh', src: './sfx_swooshing.wav' },
      { key: 'point', src: './sfx_point.wav' },
      { key: 'hit', src: './sfx_hit.wav' },
      { key: 'die', src: './sfx_die.wav' }
    ];

    // Load Audio files
    soundSources.forEach((s) => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = s.src;
      assets.sounds[s.key] = audio;
    });

    // Helper to finish image loading without halting on 404
    function onItemLoaded() {
      loadedCount++;
      if (loadedCount >= imageSources.length) {
        assets.imagesLoaded = true;
        resolve();
      }
    }

    // Load Images
    imageSources.forEach((item) => {
      const img = new Image();
      img.onload = () => {
        if (item.key === 'bird0') assets.images.birdFrames[0] = img;
        else if (item.key === 'bird1') assets.images.birdFrames[1] = img;
        else if (item.key === 'bird2') assets.images.birdFrames[2] = img;
        else if (item.key === 'bird3') assets.images.birdFrames[3] = img;
        else assets.images[item.key] = img;
        onItemLoaded();
      };
      img.onerror = (e) => {
        console.warn(`Asset image ${item.src} failed to load, procedural fallback enabled.`, e);
        onItemLoaded();
      };
      img.src = item.src;
    });
  });
}

// ==========================================
// 4. GAME LIFECYCLE & STATE TRANSITIONS
// ==========================================
function initializeGame() {
  canvas = document.getElementById('board');
  if (!canvas) {
    console.error('Canvas #board element not found!');
    return;
  }
  ctx = canvas.getContext('2d');
  container = document.getElementById('game-container');

  // Enforce internal resolution
  canvas.width = CONFIG.CANVAS_WIDTH;
  canvas.height = CONFIG.CANVAS_HEIGHT;

  // Crisp pixel-art rendering
  ctx.imageSmoothingEnabled = false;

  // Restore saved High Score & Mute states
  loadHighScores();
  try {
    const savedMute = localStorage.getItem(CONFIG.STORAGE_KEY_MUTED);
    if (savedMute !== null) {
      isMuted = savedMute === 'true';
    }
  } catch (e) {
    console.warn('localStorage access failed:', e);
  }

  updateMuteUI();
  updateDifficultyUI();
  bindControls();
  resetGame();

  // Start game animation loop immediately
  lastTime = performance.now();
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(gameLoop);

  // Load assets asynchronously in background
  loadAssets().catch((e) => {
    console.warn('Asset loading notice:', e);
  });
}

function loadHighScores() {
  try {
    // Read previous single high score for backward compatibility
    const legacyBest = parseInt(localStorage.getItem(CONFIG.STORAGE_KEY_HIGHSCORE) || '0', 10) || 0;

    Object.keys(DIFFICULTIES).forEach((key) => {
      const saved = localStorage.getItem(DIFFICULTIES[key].storageKey);
      if (saved !== null) {
        highScores[key] = parseInt(saved, 10) || 0;
      } else if (key === 'medium' && legacyBest > 0) {
        highScores[key] = legacyBest;
      } else {
        highScores[key] = 0;
      }
    });

    const savedDiff = localStorage.getItem(CONFIG.STORAGE_KEY_DIFFICULTY);
    if (savedDiff && DIFFICULTIES[savedDiff]) {
      selectedDifficulty = savedDiff;
    }
    highScore = highScores[selectedDifficulty] || 0;
  } catch (e) {
    console.warn('Failed to load high scores:', e);
  }
}

function saveHighScore(level, scoreVal) {
  if (scoreVal > highScores[level]) {
    highScores[level] = scoreVal;
    highScore = scoreVal;
    try {
      localStorage.setItem(DIFFICULTIES[level].storageKey, scoreVal.toString());
      if (level === 'medium') {
        localStorage.setItem(CONFIG.STORAGE_KEY_HIGHSCORE, scoreVal.toString());
      }
    } catch (e) {
      console.warn('Failed to save high score:', e);
    }
    updateDifficultyUI();
  }
}

function setDifficulty(level, playSoundEffect = true) {
  if (!DIFFICULTIES[level]) return;
  selectedDifficulty = level;
  highScore = highScores[level] || 0;

  try {
    localStorage.setItem(CONFIG.STORAGE_KEY_DIFFICULTY, level);
  } catch {}

  if (playSoundEffect) {
    playSound('swoosh');
  }

  updateDifficultyUI();

  // If currently in ready state, re-seed pipes matching new difficulty distance
  if (currentState === GAME_STATE.READY) {
    pipes = [];
    const diff = DIFFICULTIES[selectedDifficulty];
    spawnPipe(CONFIG.BIRD_START_X + diff.firstPipeDistance);
  }
}

function updateDifficultyUI() {
  // Difficulty level badges removed as requested
}

function resetGame() {
  if (dieSoundTimeout) {
    clearTimeout(dieSoundTimeout);
    dieSoundTimeout = null;
  }

  currentState = GAME_STATE.READY;
  score = 0;
  speedScoreProgress = 0;
  highScore = highScores[selectedDifficulty] || 0;

  bird.x = CONFIG.BIRD_START_X;
  bird.y = CONFIG.BIRD_START_Y;
  bird.vy = 0;
  bird.rotation = 0;
  bird.frameIndex = 0;
  bird.animTimer = 0;
  bird.bobTimer = 0;
  bird.hasShield = false;
  bird.groundCooldown = 0;
  bird.blinkTimer = 0;

  pipes = [];
  pipeSpawnCount = 0;
  pipesCleared = 0;
  nextMegaGiftPipe = MEGA_GIFT_PIPE_INTERVAL;
  pendingMegaGift = false;
  lastMegaVariant = -1;
  collectibles = [];
  floatingTexts = [];
  shockwaves = [];
  lives = 0;
  keysCollected = 0;
  doubleScoreTimer = 0;
  shakeTimer = 0;
  shakeIntensity = 0;
  lastMilestoneAwarded = 0;
  speedParticles = [];
  collisionParticles = [];
  lastGapCenter = 250;
  groundScrollOffset = 0;

  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  spawnPipe(CONFIG.BIRD_START_X + diff.firstPipeDistance);

  updateDifficultyUI();
}

function startGame() {
  if (currentState === GAME_STATE.GAME_OVER) {
    resetGame();
  }
  currentState = GAME_STATE.PLAYING;
  updateDifficultyUI();
  playSound('swoosh');
  flap();
}

function endGame(instantGround = false, impactX = null, impactY = null, hitType = 'pipe') {
  if (currentState === GAME_STATE.GAME_OVER) return;

  currentState = GAME_STATE.GAME_OVER;
  gameOverTime = performance.now();
  bird.hasShield = false;
  bird.groundCooldown = 0;
  bird.blinkTimer = 0;
  doubleScoreTimer = 0;
  speedScoreProgress = 0;

  playSound('hit');
  triggerScreenShake(instantGround ? 7 : 9, 260);

  // Trigger vibrant particle burst of colored squares at collision point
  const burstX = impactX !== null ? impactX : (bird.x + bird.width / 2);
  const burstY = impactY !== null ? impactY : (bird.y + bird.height / 2);
  spawnCollisionBurst(burstX, burstY, hitType, instantGround ? 36 : 42);

  if (!instantGround) {
    if (dieSoundTimeout) clearTimeout(dieSoundTimeout);
    dieSoundTimeout = setTimeout(() => {
      dieSoundTimeout = null;
      if (currentState === GAME_STATE.GAME_OVER) {
        playSound('die');
      }
    }, 180);
  }

  // Update high score for active difficulty
  if (score > highScores[selectedDifficulty]) {
    saveHighScore(selectedDifficulty, score);
  }
  updateDifficultyUI();
}

function restartGame() {
  resetGame();
  startGame();
}

// ==========================================
// 5. PIPE GENERATION & COLLECTIBLES (GIFTS & BOOM)
// ==========================================
function getDifficultySpeed() {
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  // Speed climbs steadily with score and resets to baseSpeed upon any impact
  const speedBonus = speedScoreProgress * diff.speedPerPoint;
  return Math.min(diff.maxSpeed, diff.baseSpeed + speedBonus);
}

function getDifficultyGap() {
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  // Gap shrinks slightly as speed progress climbs
  const gapReduction = Math.min(28, Math.floor(speedScoreProgress / 8) * 5);
  return Math.max(diff.minGap, diff.baseGap - gapReduction);
}

function getSafeGapCenter() {
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  const maxShift = diff.maxGapShift;
  const rawShift = (Math.random() * 2 - 1) * maxShift;
  let newCenter = lastGapCenter + rawShift;

  // Clamp within safe margins
  if (newCenter < CONFIG.MIN_GAP_CENTER) {
    newCenter = CONFIG.MIN_GAP_CENTER + Math.random() * 25;
  } else if (newCenter > CONFIG.MAX_GAP_CENTER) {
    newCenter = CONFIG.MAX_GAP_CENTER - Math.random() * 25;
  }

  lastGapCenter = newCenter;
  return newCenter;
}

function spawnPipe(xPosition) {
  const gapSize = getDifficultyGap();
  const gapCenter = getSafeGapCenter();

  const topPipeBottomY = Math.round(gapCenter - gapSize / 2);
  const bottomPipeTopY = Math.round(gapCenter + gapSize / 2);

  pipeSpawnCount++;
  pipes.push({
    x: xPosition,
    width: CONFIG.PIPE_WIDTH,
    gapTop: topPipeBottomY,
    gapBottom: bottomPipeTopY,
    passed: false,
    countedClear: false,
    blasted: false
  });

  // Spawn Mega Gift (after 30 pipes cleared), Gifts, Golden Keys, or BOOM Orbs
  const itemX = xPosition + CONFIG.PIPE_WIDTH / 2;
  const safeOffsetY = (Math.random() - 0.5) * Math.max(16, gapSize * 0.25);
  const itemY = Math.max(92, Math.min(CONFIG.GROUND_Y - 72, gapCenter + safeOffsetY));

  if (pendingMegaGift) {
    pendingMegaGift = false;
    collectibles.push({
      type: 'mega_gift',
      x: itemX,
      baseY: gapCenter,
      y: gapCenter,
      size: 38,
      bobPhase: 0,
      collected: false
    });
    return;
  }

  if (pipeSpawnCount === 2 || (pipeSpawnCount > 2 && pipeSpawnCount % 3 === 0)) {
    // Mystery Gift Box centered cleanly inside/at pipe gap
    collectibles.push({
      type: 'gift',
      x: itemX,
      baseY: itemY,
      y: itemY,
      size: 30,
      bobPhase: Math.random() * Math.PI * 2,
      collected: false
    });
  } else if (pipeSpawnCount >= 4 && pipeSpawnCount % 5 === 4) {
    // BOOM Power Orb between/near pipes
    const boomX = xPosition - 58;
    const boomY = Math.max(110, Math.min(CONFIG.GROUND_Y - 90, gapCenter + (Math.random() - 0.5) * 60));
    collectibles.push({
      type: 'boom',
      x: boomX,
      baseY: boomY,
      y: boomY,
      size: 30,
      bobPhase: Math.random() * Math.PI * 2,
      collected: false
    });
  }
}

function recordPipeCleared(pipe) {
  if (!pipe.countedClear) {
    pipe.countedClear = true;
    pipesCleared++;
    if (pipesCleared >= nextMegaGiftPipe) {
      nextMegaGiftPipe += MEGA_GIFT_PIPE_INTERVAL;
      pendingMegaGift = true;
      spawnShockwave(CONFIG.CANVAS_WIDTH / 2, 145, '#c084fc', 180);
      addFloatingText(CONFIG.CANVAS_WIDTH / 2, 145, `👑 ${pipesCleared} PIPES! MEGA GIFT!`, '#fde047', 19);
    }
  }
}

function addScorePoints(points) {
  score += points;
  speedScoreProgress += points;
  if (score > highScores[selectedDifficulty]) {
    saveHighScore(selectedDifficulty, score);
  }
  checkMilestoneCelebration();
}

function checkMilestoneCelebration() {
  const tier = Math.floor(score / 10) * 10;
  if (tier >= 10 && tier > lastMilestoneAwarded) {
    lastMilestoneAwarded = tier;
    let label = `${tier}! BRONZE!`;
    let color = '#f59e0b';
    if (tier >= 40) {
      label = `${tier}! PLATINUM!`;
      color = '#e2e8f0';
    } else if (tier >= 30) {
      label = `${tier}! GOLD!`;
      color = '#fde047';
    } else if (tier >= 20) {
      label = `${tier}! SILVER!`;
      color = '#cbd5e1';
    }
    spawnShockwave(CONFIG.CANVAS_WIDTH / 2, 120, color, 170);
    spawnCollisionBurst(CONFIG.CANVAS_WIDTH / 2, 120, 'gift', 28);
    addFloatingText(CONFIG.CANVAS_WIDTH / 2, 115, `🎆 ${label}`, color, 20);
  }
}

function grantLife(cx, cy, labelPrefix = '❤️ +1 LIFE!') {
  if (lives < MAX_LIVES) {
    lives++;
    playSynthesizedSound('life');
    spawnShockwave(cx, cy, '#fb7185', 145);
    addFloatingText(cx, cy - 28, labelPrefix, '#fb7185', 19);
  } else {
    addScorePoints(5);
    playSynthesizedSound('gift');
    addFloatingText(cx, cy - 28, '❤️ MAX LIFE! +5', '#fbbf24', 18);
  }
}

function grantKey(cx, cy, amount = 1) {
  keysCollected += amount;
  playSynthesizedSound('key');
  spawnCollisionBurst(cx, cy, 'key', 26);

  if (keysCollected >= KEYS_PER_LIFE) {
    const earnedLives = Math.floor(keysCollected / KEYS_PER_LIFE);
    keysCollected = keysCollected % KEYS_PER_LIFE;
    for (let i = 0; i < earnedLives; i++) {
      grantLife(cx, cy, '🔑x3 = ❤️ +1 LIFE!');
    }
  } else {
    addFloatingText(cx, cy - 14, `🔑 KEY (${keysCollected}/${KEYS_PER_LIFE})`, '#fde047', 18);
  }
}

function triggerGiftReward(cx, cy) {
  playSynthesizedSound('gift');
  spawnCollisionBurst(cx, cy, 'gift', 30);
  spawnShockwave(cx, cy, '#fde047', 120);

  // Regular Mystery Gift Box rewards: Shield, 2X Score, or +3 Bonus (Keys stay exclusive to 30-pipe Mega Gift)
  const roll = Math.random();
  if (!bird.hasShield && roll < 0.34) {
    bird.hasShield = true;
    playSynthesizedSound('shield');
    addFloatingText(cx, cy - 12, '🛡️ SHIELD ON!', '#38bdf8', 18);
  } else if (doubleScoreTimer <= 2000 && roll < 0.68) {
    doubleScoreTimer = 8500;
    addFloatingText(cx, cy - 12, '⚡ 2X SCORE!', '#fde047', 19);
  } else {
    addScorePoints(3);
    addFloatingText(cx, cy - 12, '🎁 +3 GIFT!', '#4ade80', 20);
  }
}

function triggerMegaGiftReward(cx, cy) {
  playSynthesizedSound('mega');
  triggerScreenShake(7, 220);
  spawnShockwave(cx, cy, '#c084fc', 240);
  spawnShockwave(cx, cy, '#fde047', 165);
  spawnCollisionBurst(cx, cy, 'mega', 52);

  // Rotate/pick varied Mega Gift rewards (Mega Bonus, Extra Life, and Keys where 3 Keys = +1 Life)
  let variant = Math.floor(Math.random() * 4);
  if (variant === lastMegaVariant) {
    variant = (variant + 1) % 4;
  }
  lastMegaVariant = variant;

  if (variant === 0) {
    // Mega Key + 2X Score + +8 Bonus
    addScorePoints(8);
    doubleScoreTimer = Math.max(doubleScoreTimer, 10000);
    grantKey(cx, cy, 1);
    addFloatingText(cx, cy + 14, '👑 MEGA! +8 & ⚡2X!', '#c084fc', 18);
  } else if (variant === 1) {
    // Direct Extra Life + Shield + +6 Bonus
    addScorePoints(6);
    if (!bird.hasShield) bird.hasShield = true;
    grantLife(cx, cy, '👑 MEGA! ❤️+1 LIFE + SHIELD!');
  } else if (variant === 2) {
    // Double Key Chest (+2 Keys -> 3 Keys = +1 Life) + Mega Blast + +5 Bonus
    addScorePoints(5);
    blastUpcomingPipes(3);
    grantKey(cx, cy, 2);
    addFloatingText(cx, cy + 14, '👑 MEGA BLAST! +5!', '#fde047', 18);
  } else {
    // Royal Jackpot: +1 Key + Shield + +10 Mega Bonus
    addScorePoints(10);
    if (!bird.hasShield) bird.hasShield = true;
    grantKey(cx, cy, 1);
    addFloatingText(cx, cy + 14, '👑 MEGA JACKPOT! +10!', '#4ade80', 18);
  }
}

function blastUpcomingPipes(maxPipes = 2) {
  let blastedCount = 0;
  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    if (!p.blasted && p.x + p.width >= bird.x - 10 && p.x <= bird.x + 560) {
      p.blasted = true;
      blastedCount++;

      // Pipe debris burst from top & bottom collars
      spawnCollisionBurst(p.x + p.width / 2, Math.max(40, p.gapTop - 20), 'boom', 22);
      spawnCollisionBurst(p.x + p.width / 2, Math.min(CONFIG.GROUND_Y - 20, p.gapBottom + 20), 'boom', 22);

      if (!p.passed) {
        p.passed = true;
        recordPipeCleared(p);
        const pts = doubleScoreTimer > 0 ? 2 : 1;
        addScorePoints(pts);
      }
      if (blastedCount >= maxPipes) break;
    }
  }
}

function triggerBoomBlast(cx, cy) {
  playSynthesizedSound('boom');
  triggerScreenShake(10, 280);
  spawnShockwave(cx, cy, '#f97316', 250);
  spawnCollisionBurst(cx, cy, 'boom', 46);

  blastUpcomingPipes(2);

  const bonusPts = 2;
  addScorePoints(bonusPts);
  addFloatingText(cx, cy - 14, `💥 BOOM! +${bonusPts}`, '#fb923c', 22);
}

// ==========================================
// 6. PHYSICS, COLLISION & UPDATES
// ==========================================
function flap() {
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  bird.vy = diff.flapImpulse;
  spawnSpeedStreak(true);
  playSound('wing');
}

function handleInput() {
  // Resume Web Audio context on user gesture
  getAudioContext();

  if (currentState === GAME_STATE.READY) {
    startGame();
  } else if (currentState === GAME_STATE.PLAYING) {
    flap();
  } else if (currentState === GAME_STATE.GAME_OVER) {
    // 250ms cooldown prevents accidental skips on rapid tapping
    if (performance.now() - gameOverTime > 250) {
      restartGame();
    }
  }
}

function update(deltaTime) {
  // Clamp huge or negative spikes (e.g. first frame or returning from background tab)
  const safeDelta = (deltaTime < 0 || deltaTime > 200) ? 16.67 : deltaTime;
  const dt = Math.min(2.5, safeDelta / 16.67);

  // Update visual effects across all states
  updateCollisionParticles(dt);
  updateEffects(dt, safeDelta);

  if (currentState === GAME_STATE.READY) {
    updateReadyState(dt, safeDelta);
  } else if (currentState === GAME_STATE.PLAYING) {
    updatePlayingState(dt, safeDelta);
  } else if (currentState === GAME_STATE.GAME_OVER) {
    updateGameOverState(dt);
  }
}

function updateEffects(dt, deltaMs) {
  if (shakeTimer > 0) {
    shakeTimer = Math.max(0, shakeTimer - deltaMs);
    if (shakeTimer === 0) shakeIntensity = 0;
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.radius += (sw.maxRadius - sw.radius) * 0.16 * dt + 4 * dt;
    sw.alpha -= 0.045 * dt;
    sw.lineWidth = Math.max(1, sw.lineWidth * 0.96);
    if (sw.alpha <= 0 || sw.radius >= sw.maxRadius) {
      shockwaves.splice(i, 1);
    }
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.life += deltaMs;
    ft.y += ft.vy * dt;
    ft.scale += (1.0 - ft.scale) * 0.18 * dt;
    const progress = ft.life / ft.maxLife;
    ft.alpha = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;
    if (ft.life >= ft.maxLife) {
      floatingTexts.splice(i, 1);
    }
  }
}

function updateReadyState(dt, deltaTime) {
  // Gentle floating bob
  bird.bobTimer += 0.05 * dt;
  bird.y = CONFIG.BIRD_START_Y + Math.sin(bird.bobTimer) * 7;
  bird.rotation = 0;

  // Gentle wing animation
  bird.animTimer += deltaTime;
  if (bird.animTimer >= CONFIG.WING_ANIM_SPEED_READY) {
    bird.animTimer = 0;
    bird.frameIndex = (bird.frameIndex + 1) % 4;
  }

  // Occasional light trail in ready state
  if (Math.random() < 0.25) {
    spawnSpeedStreak(false);
  }
  updateSpeedParticles(dt);

  // Ground scrolls gently
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  groundScrollOffset = (groundScrollOffset + (diff.baseSpeed * 0.5) * dt) % 24;
}

function updatePlayingState(dt, deltaTime) {
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;

  // Update active buff & cooldown timers
  if (doubleScoreTimer > 0) {
    doubleScoreTimer = Math.max(0, doubleScoreTimer - deltaTime);
  }
  if (bird.groundCooldown > 0) {
    bird.groundCooldown = Math.max(0, bird.groundCooldown - deltaTime);
  }
  if (bird.blinkTimer > 0) {
    bird.blinkTimer = Math.max(0, bird.blinkTimer - deltaTime);
  }

  // 1. Bird Physics
  bird.vy += diff.gravity * dt;
  if (bird.vy > diff.maxFallSpeed) {
    bird.vy = diff.maxFallSpeed;
  }
  bird.y += bird.vy * dt;

  // Rotation based on vertical velocity
  if (bird.vy < 0) {
    bird.rotation = Math.max(CONFIG.MAX_ROTATION_UP, bird.vy * 0.055);
  } else {
    bird.rotation = Math.min(CONFIG.MAX_ROTATION_DOWN, (bird.vy - 1.5) * 0.14);
  }

  // Wing Animation
  bird.animTimer += deltaTime;
  if (bird.animTimer >= CONFIG.WING_ANIM_SPEED_PLAY) {
    bird.animTimer = 0;
    bird.frameIndex = (bird.frameIndex + 1) % 4;
  }

  // Speed streak particle emission behind bird
  spawnSpeedStreak(false);
  updateSpeedParticles(dt);

  // 2. Pipes Update
  const currentSpeed = getDifficultySpeed();
  groundScrollOffset = (groundScrollOffset + currentSpeed * dt) % 24;

  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    pipe.x -= currentSpeed * dt;

    // Scoring check: passed pipe pair
    if (!pipe.passed && (pipe.x + pipe.width) < bird.x) {
      pipe.passed = true;
      recordPipeCleared(pipe);
      const pts = doubleScoreTimer > 0 ? 2 : 1;
      addScorePoints(pts);
      playSound('point');
      if (doubleScoreTimer > 0) {
        addFloatingText(bird.x + 20, bird.y - 16, '+2', '#fde047', 16);
      }
    }
  }

  // Remove pipes that moved past left edge
  if (pipes.length > 0 && pipes[0].x < -CONFIG.PIPE_WIDTH) {
    pipes.shift();
  }

  // Spawn new pipe when rightmost pipe gets close enough
  const lastPipe = pipes[pipes.length - 1];
  if (lastPipe && lastPipe.x <= CONFIG.CANVAS_WIDTH - diff.pipeSpacing) {
    spawnPipe(lastPipe.x + diff.pipeSpacing);
  }

  // 3. Collectibles (Gifts, Mega Gifts, Keys & Boom Orbs) Update & Pickup Check
  const birdCx = bird.x + bird.width / 2;
  const birdCy = bird.y + bird.height / 2;

  for (let i = collectibles.length - 1; i >= 0; i--) {
    const item = collectibles[i];
    item.x -= currentSpeed * dt;
    item.bobPhase += 0.07 * dt;
    item.y = item.baseY + Math.sin(item.bobPhase) * 6;

    // Pickup collision check (generous radius for fun gameplay)
    const dx = birdCx - item.x;
    const dy = birdCy - item.y;
    const pickupDist = item.type === 'mega_gift' ? 36 : 30;
    if (!item.collected && (dx * dx + dy * dy) <= pickupDist * pickupDist) {
      item.collected = true;
      if (item.type === 'gift') {
        triggerGiftReward(item.x, item.y);
      } else if (item.type === 'mega_gift') {
        triggerMegaGiftReward(item.x, item.y);
      } else if (item.type === 'key') {
        grantKey(item.x, item.y, 1);
      } else if (item.type === 'boom') {
        triggerBoomBlast(item.x, item.y);
      }
      collectibles.splice(i, 1);
      continue;
    }

    if (item.x < -55) {
      collectibles.splice(i, 1);
    }
  }

  // 4. Collision Checks
  checkCollisions();
}

function updateGameOverState(dt) {
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  // Bird falls to ground after collision
  if (bird.y + bird.height < CONFIG.GROUND_Y) {
    bird.vy += diff.gravity * 1.2 * dt;
    bird.y += bird.vy * dt;
    bird.rotation = Math.min(CONFIG.MAX_ROTATION_DOWN, bird.rotation + 0.1 * dt);

    if (bird.y + bird.height >= CONFIG.GROUND_Y) {
      bird.y = CONFIG.GROUND_Y - bird.height;
      if (bird.vy > 1.8) {
        // Impact burst when falling bird hits ground
        spawnCollisionBurst(bird.x + bird.width / 2, CONFIG.GROUND_Y - 2, 'ground', 18);
      }
      bird.vy = 0;
    }
  }
}

function handleSurvivableImpact(hitType, pipe = null) {
  const boomX = bird.x + bird.width / 2;
  const boomY = bird.y + bird.height / 2;
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;

  bird.blinkTimer = 600;

  if (pipe) {
    pipe.blasted = true;
    if (!pipe.passed) {
      pipe.passed = true;
      recordPipeCleared(pipe);
      addScorePoints(doubleScoreTimer > 0 ? 2 : 1);
    }
  }

  // Reset speed strictly back to normal upon any impact as requested
  speedScoreProgress = 0;

  if (hitType === 'ground') {
    bird.groundCooldown = 340;
    bird.y = CONFIG.GROUND_Y - bird.height - 8;
    bird.vy = diff.flapImpulse * 0.92;
  } else {
    bird.vy = Math.min(bird.vy, -2.5);
  }

  if (bird.hasShield) {
    bird.hasShield = false;
    playSynthesizedSound('boom');
    triggerScreenShake(8, 220);
    spawnShockwave(boomX, boomY, '#38bdf8', 200);
    spawnCollisionBurst(boomX, boomY, 'boom', 32);
    addFloatingText(boomX, boomY - 20, '🛡️ SHIELD! SPEED NORMAL', '#38bdf8', 17);
  } else if (lives > 0) {
    lives--;
    playSynthesizedSound('hit');
    triggerScreenShake(9, 250);
    spawnShockwave(boomX, boomY, '#fb7185', 210);
    spawnCollisionBurst(boomX, boomY, hitType, 34);
    addFloatingText(boomX, boomY - 20, '❤️ -1 LIFE! SPEED NORMAL', '#fb7185', 17);
  }
}

function checkCollisions() {
  const pad = CONFIG.BIRD_HITBOX_PADDING;
  const birdBox = {
    left: bird.x + pad.x,
    right: bird.x + pad.x + pad.w,
    top: bird.y + pad.y,
    bottom: bird.y + pad.y + pad.h
  };

  // Ceiling check: clamp bird at top
  if (bird.y < 0) {
    bird.y = 0;
    bird.vy = 0;
  }

  // Ground collision check
  if (birdBox.bottom >= CONFIG.GROUND_Y) {
    if (bird.groundCooldown > 0) {
      bird.y = CONFIG.GROUND_Y - bird.height - 2;
      bird.vy = Math.min(bird.vy, -3.5);
      return;
    }
    if (bird.hasShield || lives > 0) {
      handleSurvivableImpact('ground');
      return;
    }
    bird.y = CONFIG.GROUND_Y - bird.height;
    endGame(true, bird.x + bird.width / 2, CONFIG.GROUND_Y - 4, 'ground');
    return;
  }

  // Pipe collisions (always active for every intact pipe — never ghost through pipes)
  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    if (pipe.blasted) continue;

    const pipeLeft = pipe.x;
    const pipeRight = pipe.x + pipe.width;

    // Check horizontal overlap
    if (birdBox.right > pipeLeft && birdBox.left < pipeRight) {
      // Top pipe collision (from y=0 to pipe.gapTop)
      const hitTop = birdBox.top < pipe.gapTop;
      // Bottom pipe collision (from pipe.gapBottom to CONFIG.GROUND_Y)
      const hitBottom = birdBox.bottom > pipe.gapBottom;

      if (hitTop || hitBottom) {
        if (bird.hasShield || lives > 0) {
          handleSurvivableImpact('pipe', pipe);
          return;
        }

        const impactX = Math.min(birdBox.right, pipeLeft + 16);
        const impactY = hitTop
          ? Math.max(birdBox.top, pipe.gapTop - 12)
          : Math.min(birdBox.bottom, pipe.gapBottom + 12);
        endGame(false, impactX, impactY, 'pipe');
        return;
      }
    }
  }
}

// ==========================================
// 7. RENDERING PIPELINE
// ==========================================
function draw() {
  ctx.save();
  ctx.clearRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

  // Subtle screen shake on BOOM blasts & collisions
  if (shakeTimer > 0 && shakeIntensity > 0) {
    const sx = (Math.random() - 0.5) * shakeIntensity * 2;
    const sy = (Math.random() - 0.5) * shakeIntensity * 2;
    ctx.translate(sx, sy);
  }

  drawBackground();
  drawPipes();
  drawCollectibles();
  drawGround();
  drawSpeedParticles();
  drawBird();
  drawShockwaves();
  drawCollisionParticles();
  drawFloatingTexts();

  if (currentState === GAME_STATE.READY) {
    drawReadyUI();
  } else if (currentState === GAME_STATE.PLAYING) {
    drawScoreHUD();
  } else if (currentState === GAME_STATE.GAME_OVER) {
    drawGameOverUI();
  }

  ctx.restore();
}

function drawBackground() {
  const bgImg = assets.images.bg;
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    ctx.drawImage(bgImg, 0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
  } else {
    // Procedural Fallback Sky & Hills
    const skyGradient = ctx.createLinearGradient(0, 0, 0, CONFIG.GROUND_Y);
    skyGradient.addColorStop(0, '#1e1145');
    skyGradient.addColorStop(1, '#6b21a8');
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.GROUND_Y);

    // Cityscape buildings
    ctx.fillStyle = '#3b0764';
    for (let x = 0; x < CONFIG.CANVAS_WIDTH; x += 55) {
      const bh = 50 + ((x * 13) % 45);
      ctx.fillRect(x, CONFIG.GROUND_Y - bh, 52, bh);
    }
  }
}

function drawPipes() {
  const topImg = assets.images.topPipe;
  const bottomImg = assets.images.bottomPipe;
  const hasImages = topImg && bottomImg && topImg.complete && bottomImg.complete && topImg.naturalWidth > 0;

  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    if (pipe.blasted) continue;

    ctx.save();
    if (hasImages) {
      ctx.drawImage(
        topImg,
        pipe.x,
        pipe.gapTop - 480,
        pipe.width,
        480
      );

      ctx.drawImage(
        bottomImg,
        pipe.x,
        pipe.gapBottom,
        pipe.width,
        480
      );
    } else {
      // Procedural Pixel Art Pipe Fallback
      drawFallbackPipe(pipe.x, 0, pipe.width, pipe.gapTop, true);
      drawFallbackPipe(pipe.x, pipe.gapBottom, pipe.width, CONFIG.GROUND_Y - pipe.gapBottom, false);
    }
    ctx.restore();
  }
}

function drawCollectibles() {
  if (collectibles.length === 0) return;
  const now = performance.now();

  for (let i = 0; i < collectibles.length; i++) {
    const item = collectibles[i];
    ctx.save();
    ctx.translate(Math.round(item.x), Math.round(item.y));

    if (item.type === 'gift') {
      // Glowing aura behind gift box
      const pulse = 1 + Math.sin(now * 0.008 + item.bobPhase) * 0.12;
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Gift Box Base (Vibrant Crimson Box + Golden Ribbon)
      const s = 26;
      const half = s / 2;
      ctx.fillStyle = '#e11d48';
      roundRect(ctx, -half, -half + 2, s, s - 2, 4);
      ctx.fill();
      ctx.strokeStyle = '#881337';
      ctx.lineWidth = 2;
      roundRect(ctx, -half, -half + 2, s, s - 2, 4);
      ctx.stroke();

      // Gift Lid
      ctx.fillStyle = '#f43f5e';
      roundRect(ctx, -half - 2, -half - 1, s + 4, 8, 3);
      ctx.fill();
      ctx.strokeRect(-half - 2, -half - 1, s + 4, 8);

      // Gold Ribbon Cross
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-3, -half - 1, 6, s + 1);
      ctx.fillRect(-half, 2, s, 5);

      // Bow Loops on Top
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-4, -half - 3, 4, 0, Math.PI * 2);
      ctx.arc(4, -half - 3, 4, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling sparkle dot
      if (Math.sin(now * 0.015 + i) > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(half - 2, -half - 5, 3, 3);
      }
    } else if (item.type === 'mega_gift') {
      // Royal Gold & Purple Crowned Mega Gift Chest
      const pulse = 1 + Math.sin(now * 0.01 + item.bobPhase) * 0.14;
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(192, 132, 252, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const s = 34;
      const half = s / 2;
      // Royal Purple Box
      ctx.fillStyle = '#9333ea';
      roundRect(ctx, -half, -half + 4, s, s - 4, 6);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -half, -half + 4, s, s - 4, 6);
      ctx.stroke();

      // Golden Lid
      ctx.fillStyle = '#a855f7';
      roundRect(ctx, -half - 2, -half, s + 4, 10, 4);
      ctx.fill();
      ctx.strokeRect(-half - 2, -half, s + 4, 10);

      // Gold Ribbon Cross
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-3.5, -half, 7, s + 1);
      ctx.fillRect(-half, 3, s, 6);

      // Crown Badge above Lid
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-8, -half);
      ctx.lineTo(-9, -half - 8);
      ctx.lineTo(-3, -half - 4);
      ctx.lineTo(0, -half - 10);
      ctx.lineTo(3, -half - 4);
      ctx.lineTo(9, -half - 8);
      ctx.lineTo(8, -half);
      ctx.closePath();
      ctx.fill();

      // Crisp 'MEGA' label beneath
      ctx.font = '900 10px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText('MEGA', 0, half + 4);
      ctx.fillStyle = '#fde047';
      ctx.fillText('MEGA', 0, half + 4);
    } else if (item.type === 'key') {
      // Glowing Golden Key
      const pulse = 1 + Math.sin(now * 0.011 + item.bobPhase) * 0.12;
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.rotate(-0.35);
      // Key Bow (ring)
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(-6, 0, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-6, 0, 6.5, 0, Math.PI * 2);
      ctx.stroke();

      // Key Blade & Teeth
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.5;
      ctx.fillRect(0, -2, 14, 4);
      ctx.strokeRect(0, -2, 14, 4);
      ctx.fillRect(7, 2, 3, 5);
      ctx.fillRect(11, 2, 3, 4);
    } else if (item.type === 'boom') {
      // Pulsing orange-red aura
      const pulse = 1 + Math.sin(now * 0.012 + item.bobPhase) * 0.14;
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.30)';
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Spiky Starburst BOOM Orb
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      const spikes = 8;
      for (let k = 0; k < spikes * 2; k++) {
        const r = k % 2 === 0 ? 17 : 10;
        const a = (k * Math.PI) / spikes + now * 0.003;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Bright Yellow Core
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();

      // Crisp '!' Core Symbol
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 13px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }

    ctx.restore();
  }
}

function drawShockwaves() {
  if (shockwaves.length === 0) return;
  ctx.save();
  for (let i = 0; i < shockwaves.length; i++) {
    const sw = shockwaves[i];
    ctx.globalAlpha = Math.max(0, sw.alpha);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = sw.lineWidth;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFloatingTexts() {
  if (floatingTexts.length === 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < floatingTexts.length; i++) {
    const ft = floatingTexts[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.alpha);
    ctx.translate(Math.round(ft.x), Math.round(ft.y));
    ctx.scale(ft.scale, ft.scale);
    ctx.font = `900 ${ft.size}px "Outfit", sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#090d16';
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawFallbackPipe(x, y, width, height, isTop) {
  ctx.save();
  const collarHeight = 24;
  const collarOverhang = 3;

  // Shaft
  ctx.fillStyle = '#73bf2e';
  ctx.fillRect(x, y, width, height);

  // Shaft Highlight & Shadow
  ctx.fillStyle = '#9ce659';
  ctx.fillRect(x + 5, y, 6, height);
  ctx.fillStyle = '#558022';
  ctx.fillRect(x + width - 10, y, 8, height);

  // Border
  ctx.strokeStyle = '#2b3f12';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x, y, width, height);

  // Collar
  const collarY = isTop ? (y + height - collarHeight) : y;
  const collarX = x - collarOverhang;
  const collarW = width + collarOverhang * 2;

  ctx.fillStyle = '#73bf2e';
  ctx.fillRect(collarX, collarY, collarW, collarHeight);
  ctx.fillStyle = '#9ce659';
  ctx.fillRect(collarX + 6, collarY, 6, collarHeight);
  ctx.fillStyle = '#558022';
  ctx.fillRect(collarX + collarW - 12, collarY, 10, collarHeight);
  ctx.strokeRect(collarX, collarY, collarW, collarHeight);

  ctx.restore();
}

function drawGround() {
  const groundY = CONFIG.GROUND_Y;
  const groundH = CONFIG.GROUND_HEIGHT;

  // Pixel Grass Top (vibrant neon arcade green matching uploaded background)
  ctx.fillStyle = '#00e020';
  ctx.fillRect(0, groundY, CONFIG.CANVAS_WIDTH, 14);

  // Grass highlight band
  ctx.fillStyle = '#65ff3a';
  ctx.fillRect(0, groundY, CONFIG.CANVAS_WIDTH, 4);

  // Grass shadow strip
  ctx.fillStyle = '#059918';
  ctx.fillRect(0, groundY + 12, CONFIG.CANVAS_WIDTH, 3);

  // Rich Earth / Soil Base
  ctx.fillStyle = '#d36712';
  ctx.fillRect(0, groundY + 15, CONFIG.CANVAS_WIDTH, groundH - 15);

  // Soil darker shade line
  ctx.fillStyle = '#9e4600';
  ctx.fillRect(0, groundY + 15, CONFIG.CANVAS_WIDTH, 5);

  // Soil diagonal hash marks (scrolling arcade effect)
  ctx.fillStyle = '#f48628';
  for (let x = -groundScrollOffset; x < CONFIG.CANVAS_WIDTH + 30; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, groundY + 20);
    ctx.lineTo(x + 12, groundY + 34);
    ctx.lineTo(x + 7, groundY + 34);
    ctx.lineTo(x - 5, groundY + 20);
    ctx.fill();
  }
}

function drawBird() {
  ctx.save();
  ctx.translate(bird.x + bird.width / 2, bird.y + bird.height / 2);

  // Brief blink feedback after shield or life save
  if (bird.blinkTimer > 0 && Math.floor(performance.now() / 80) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  // Golden halo if 2X Fever active
  if (doubleScoreTimer > 0 && currentState === GAME_STATE.PLAYING) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 26 + Math.sin(performance.now() * 0.01) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.rotate(bird.rotation);

  // Get active animated frame
  let frameImg = null;
  if (assets.images.birdFrames.length === 4) {
    const frameSeq = [0, 1, 2, 1]; // flap cycle
    frameImg = assets.images.birdFrames[frameSeq[bird.frameIndex]];
  }
  if (!frameImg) frameImg = assets.images.bird;

  if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
    ctx.drawImage(
      frameImg,
      -bird.width / 2,
      -bird.height / 2,
      bird.width,
      bird.height
    );
  } else {
    // Procedural Bird Fallback
    drawFallbackBird();
  }
  ctx.restore();

  // Protective Bubble Shield Aura around Bird
  if (bird.hasShield) {
    const shieldPulse = 27 + Math.sin(performance.now() * 0.008) * 1.8;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, shieldPulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Specular highlight arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, shieldPulse - 4, -Math.PI * 0.75, -Math.PI * 0.35);
    ctx.stroke();
  }

  ctx.restore();
}

function drawFallbackBird() {
  const w = bird.width;
  const h = bird.height;
  const ox = -w / 2;
  const oy = -h / 2;

  ctx.save();
  // Violet/Purple Main Body
  ctx.fillStyle = '#a855f7';
  ctx.fillRect(ox + 12, oy + 4, 18, 16);
  ctx.fillRect(ox + 16, oy + 2, 8, 4);

  // Golden Yellow Belly & Tail
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(ox + 12, oy + 18, 16, 8);
  ctx.fillRect(ox + 6, oy + 20, 8, 5);

  // Big White Pixel Eye
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 22, oy + 5, 12, 12);
  // Dark Pupil & Specular Shine
  ctx.fillStyle = '#0f0a1e';
  ctx.fillRect(ox + 27, oy + 7, 5, 7);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 27, oy + 7, 2, 2);

  // Orange & Gold Beak
  ctx.fillStyle = '#f97316';
  ctx.fillRect(ox + 28, oy + 16, 14, 4);
  ctx.fillRect(ox + 28, oy + 21, 12, 4);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(ox + 29, oy + 16, 12, 1.5);

  // Crisp White Wing
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 4, oy + 10, 14, 8);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(ox + 4, oy + 16, 14, 2);

  ctx.restore();
}

// ==========================================
// 8. HUD & UI OVERLAYS
// ==========================================
function drawScoreHUD() {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const text = score.toString();
  ctx.font = '900 48px "Outfit", "Courier New", sans-serif';

  // Crisp black outline & shadow
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#000000';
  ctx.strokeText(text, CONFIG.CANVAS_WIDTH / 2, 55);

  ctx.fillStyle = doubleScoreTimer > 0 ? '#fde047' : '#ffffff';
  ctx.fillText(text, CONFIG.CANVAS_WIDTH / 2, 55);

  // Top-Left Compact Status HUD (Lives, Keys & Speed / Mega Gift Progress)
  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;
  const speedRatio = getDifficultySpeed() / diff.baseSpeed;
  const pipesIntoCycle = pipesCleared % MEGA_GIFT_PIPE_INTERVAL;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  roundRect(ctx, 12, 12, 140, 44, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.85)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, 12, 12, 140, 44, 8);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 12px "Outfit", sans-serif';
  ctx.fillStyle = lives > 0 ? '#fb7185' : '#cbd5e1';
  ctx.fillText(`❤️ ${lives}`, 20, 25);

  ctx.fillStyle = '#fde047';
  ctx.fillText(`🔑 ${keysCollected}/${KEYS_PER_LIFE}`, 72, 25);

  ctx.font = '700 10.5px "Outfit", sans-serif';
  ctx.fillStyle = speedRatio > 1.25 ? '#fb923c' : '#94a3b8';
  ctx.fillText(`SPD ${speedRatio.toFixed(1)}x`, 20, 44);

  ctx.fillStyle = '#c084fc';
  ctx.fillText(`👑 ${pipesIntoCycle}/${MEGA_GIFT_PIPE_INTERVAL}`, 82, 44);

  // Active Power-Up Badges below main status chip
  let badgeY = 62;
  if (bird.hasShield) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    roundRect(ctx, 12, badgeY, 102, 24, 7);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 12, badgeY, 102, 24, 7);
    ctx.stroke();

    ctx.font = '800 11px "Outfit", sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('🛡️ SHIELD', 20, badgeY + 12);
    badgeY += 29;
  }

  if (doubleScoreTimer > 0) {
    const secs = Math.ceil(doubleScoreTimer / 1000);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    roundRect(ctx, 12, badgeY, 102, 24, 7);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 12, badgeY, 102, 24, 7);
    ctx.stroke();

    ctx.font = '800 11px "Outfit", sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`⚡ 2X (${secs}s)`, 20, badgeY + 12);
  }

  ctx.restore();
}

function drawReadyUI() {
  ctx.save();
  ctx.textAlign = 'center';

  // Title Banner
  ctx.font = '900 42px "Outfit", sans-serif';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#1e293b';
  ctx.strokeText('FLAPPY BIRD', CONFIG.CANVAS_WIDTH / 2, 140);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('FLAPPY BIRD', CONFIG.CANVAS_WIDTH / 2, 140);

  // Subtitle / Tap to Fly
  const pulse = 1.0 + Math.sin(bird.bobTimer * 2) * 0.04;
  ctx.save();
  ctx.translate(CONFIG.CANVAS_WIDTH / 2, 350);
  ctx.scale(pulse, pulse);

  ctx.font = '700 22px "Outfit", sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText('TAP OR SPACE TO FLY', 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TAP OR SPACE TO FLY', 0, 0);
  ctx.restore();

  // High Score Display Pill
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  const pillW = 210;
  const pillH = 34;
  const pillX = (CONFIG.CANVAS_WIDTH - pillW) / 2;
  const pillY = 392;
  roundRect(ctx, pillX, pillY, pillW, pillH, 8);
  ctx.fill();

  ctx.font = '700 14px "Outfit", sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`BEST SCORE: ${highScore}`, CONFIG.CANVAS_WIDTH / 2, 414);

  // Attractive Feature Teaser Line
  ctx.font = '600 12px "Outfit", sans-serif';
  ctx.fillStyle = '#fde047';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#090d16';
  ctx.strokeText('🎁 Gifts  •  💥 Boom  •  👑 Mega Gift @30 (🔑 & ❤️)', CONFIG.CANVAS_WIDTH / 2, 452);
  ctx.fillText('🎁 Gifts  •  💥 Boom  •  👑 Mega Gift @30 (🔑 & ❤️)', CONFIG.CANVAS_WIDTH / 2, 452);

  ctx.restore();
}

function drawGameOverUI() {
  ctx.save();

  // Dim background slightly
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

  const panelW = 320;
  const panelH = 265;
  const panelX = (CONFIG.CANVAS_WIDTH - panelW) / 2;
  const panelY = 155;

  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.medium;

  // Dialog Box Background
  ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.fill();

  // Difficulty Accent Border
  ctx.lineWidth = 3;
  ctx.strokeStyle = diff.color;
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.stroke();

  // Header Banner: "GAME OVER"
  ctx.textAlign = 'center';
  ctx.font = '900 30px "Outfit", sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#020617';
  ctx.strokeText('GAME OVER', CONFIG.CANVAS_WIDTH / 2, panelY + 45);
  ctx.fillStyle = '#ef4444';
  ctx.fillText('GAME OVER', CONFIG.CANVAS_WIDTH / 2, panelY + 45);

  // Score Info Columns
  ctx.textAlign = 'left';
  ctx.font = '700 13px "Outfit", sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('SCORE', panelX + 35, panelY + 98);
  ctx.fillText('BEST', panelX + 35, panelY + 152);

  // Medal Box
  const medalBoxX = panelX + 195;
  const medalBoxY = panelY + 84;
  ctx.fillStyle = '#1e293b';
  roundRect(ctx, medalBoxX, medalBoxY, 80, 80, 8);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  roundRect(ctx, medalBoxX, medalBoxY, 80, 80, 8);
  ctx.stroke();

  // Draw Medal
  drawMedal(medalBoxX + 40, medalBoxY + 35);
  ctx.textAlign = 'center';
  ctx.font = '600 10px "Outfit", sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('MEDAL', medalBoxX + 40, medalBoxY + 68);

  // Score Numbers
  ctx.textAlign = 'left';
  ctx.font = '900 28px "Outfit", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(score.toString(), panelX + 35, panelY + 128);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(highScore.toString(), panelX + 35, panelY + 182);

  // New High Score Badge
  if (score > 0 && score === highScore) {
    ctx.save();
    ctx.fillStyle = '#22c55e';
    roundRect(ctx, panelX + 105, panelY + 164, 42, 18, 4);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '800 10px "Outfit", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('NEW', panelX + 126, panelY + 177);
    ctx.restore();
  }

  // Play Again Button / Tap Prompt
  const pulse = 1.0 + Math.sin(performance.now() * 0.007) * 0.03;
  ctx.save();
  ctx.translate(CONFIG.CANVAS_WIDTH / 2, panelY + panelH - 30);
  ctx.scale(pulse, pulse);

  ctx.textAlign = 'center';
  ctx.font = '700 15px "Outfit", sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('PRESS SPACE OR TAP TO RETRY', 0, 0);
  ctx.restore();

  ctx.restore();
}

function drawMedal(cx, cy) {
  let color = null;
  let shadow = null;

  if (score >= 40) {
    color = '#e2e8f0'; // Platinum
    shadow = '#94a3b8';
  } else if (score >= 30) {
    color = '#fbbf24'; // Gold
    shadow = '#d97706';
  } else if (score >= 20) {
    color = '#cbd5e1'; // Silver
    shadow = '#64748b';
  } else if (score >= 10) {
    color = '#d97706'; // Bronze
    shadow = '#92400e';
  }

  if (color) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Star inside
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // No medal placeholder
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

// ==========================================
// 9. GAME LOOP
// ==========================================
function gameLoop(timestamp) {
  const deltaTime = timestamp - lastTime;
  lastTime = timestamp;

  update(deltaTime);
  draw();

  animationFrameId = requestAnimationFrame(gameLoop);
}

// ==========================================
// 10. INPUT & EVENT BINDINGS
// ==========================================
let controlsBound = false;
function bindControls() {
  if (controlsBound) return;
  controlsBound = true;

  // Keyboard Events (Space bar, ArrowUp, W, X, 1, 2, 3, Enter, etc.)
  window.addEventListener('keydown', (e) => {
    const targetTag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const isInteractiveFocus =
      targetTag === 'BUTTON' || targetTag === 'A' || targetTag === 'INPUT' || targetTag === 'SUMMARY';

    // 1, 2, 3 Difficulty Selection keys - switch difficulty smoothly
    if (e.code === 'Digit1' || e.code === 'Numpad1' || e.key === '1') {
      e.preventDefault();
      getAudioContext();
      setDifficulty('easy', true);
      return;
    }
    if (e.code === 'Digit2' || e.code === 'Numpad2' || e.key === '2') {
      e.preventDefault();
      getAudioContext();
      setDifficulty('medium', true);
      return;
    }
    if (e.code === 'Digit3' || e.code === 'Numpad3' || e.key === '3') {
      e.preventDefault();
      getAudioContext();
      setDifficulty('hard', true);
      return;
    }

    const isJumpKey =
      e.code === 'Space' ||
      e.key === ' ' ||
      e.key === 'Spacebar' ||
      e.keyCode === 32 ||
      e.code === 'ArrowUp' ||
      e.key === 'ArrowUp' ||
      e.keyCode === 38 ||
      e.code === 'Enter' ||
      e.key === 'Enter' ||
      e.code === 'KeyX' ||
      e.key === 'x' ||
      e.key === 'X' ||
      e.code === 'KeyW' ||
      e.key === 'w' ||
      e.key === 'W';

    if (isJumpKey) {
      if (isInteractiveFocus) return;
      e.preventDefault();
      if (!e.repeat) {
        handleInput();
      }
    }
  });

  // Pointer & Touch Events on Game Container (covers canvas cleanly without double-firing)
  if (container) {
    container.addEventListener('pointerdown', (e) => {
      // Ignore clicks on top-right toolbar buttons
      if (e.target.closest('.arcade-toolbar')) {
        return;
      }
      e.preventDefault();
      handleInput();
    });
  }

  // Mute Button
  const muteBtn = document.getElementById('btn-mute');
  if (muteBtn) {
    muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail > 0) muteBtn.blur();
      toggleMute();
    });
  }

  // Fullscreen Button
  const fsBtn = document.getElementById('btn-fullscreen');
  if (fsBtn) {
    fsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail > 0) fsBtn.blur();
      toggleFullscreen();
    });
  }

  // Fullscreen State Listener
  document.addEventListener('fullscreenchange', updateFullscreenUI);
  document.addEventListener('webkitfullscreenchange', updateFullscreenUI);
}

function toggleMute() {
  isMuted = !isMuted;
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY_MUTED, isMuted.toString());
  } catch (e) {
    console.warn('Failed to save mute preference:', e);
  }
  updateMuteUI();
}

function updateMuteUI() {
  const soundOn = document.getElementById('icon-sound-on');
  const soundOff = document.getElementById('icon-sound-off');
  const btn = document.getElementById('btn-mute');

  if (soundOn && soundOff) {
    soundOn.style.display = isMuted ? 'none' : 'block';
    soundOff.style.display = isMuted ? 'block' : 'none';
  }
  if (btn) {
    btn.setAttribute('aria-label', isMuted ? 'Unmute Sound' : 'Mute Sound');
    btn.title = isMuted ? 'Unmute Sound' : 'Mute Sound';
  }
}

function toggleFullscreen() {
  if (!container) return;

  const isFullscreen =
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement;

  if (!isFullscreen) {
    if (container.requestFullscreen) {
      container.requestFullscreen().catch(() => {});
    } else if (container.webkitRequestFullscreen) {
      container.webkitRequestFullscreen();
    }
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  }
}

function updateFullscreenUI() {
  const isFullscreen =
    !!(document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement);

  const iconEnter = document.getElementById('icon-enter-fullscreen');
  const iconExit = document.getElementById('icon-exit-fullscreen');
  const btn = document.getElementById('btn-fullscreen');

  if (iconEnter && iconExit) {
    iconEnter.style.display = isFullscreen ? 'none' : 'block';
    iconExit.style.display = isFullscreen ? 'block' : 'none';
  }
  if (btn) {
    btn.setAttribute('aria-label', isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen');
    btn.title = isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen';
  }
}

// ==========================================
// 11. BOOTSTRAP
// ==========================================
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeGame);
} else {
  initializeGame();
}
