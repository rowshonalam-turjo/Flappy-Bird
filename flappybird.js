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
  BIRD_HITBOX_PADDING: { x: 8, y: 5, w: 30, h: 22 },
  GRAVITY: 0.38,
  FLAP_IMPULSE: -6.8,
  MAX_FALL_SPEED: 9.0,
  MAX_ROTATION_UP: -0.38, // ~ -22 degrees
  MAX_ROTATION_DOWN: 1.25, // ~ 72 degrees

  // Pipe Dimensions & Spacing
  PIPE_WIDTH: 64,
  FIRST_PIPE_DISTANCE: 310, // Starts at BIRD_START_X + 310 = 410px
  PIPE_SPACING: 285,
  BASE_GAP: 182,
  MIN_GAP: 154,
  BASE_SPEED: 3.1,
  MAX_SPEED: 4.2,

  // Gap Center Safe Margins
  MIN_GAP_CENTER: 135,
  MAX_GAP_CENTER: 375,
  MAX_GAP_SHIFT: 95, // Max vertical delta from previous gap center

  // Animation Timers
  WING_ANIM_SPEED_READY: 140, // ms per frame
  WING_ANIM_SPEED_PLAY: 90,   // ms per frame

  // Storage Keys
  STORAGE_KEY_HIGHSCORE: 'flappyBirdHighScore',
  STORAGE_KEY_MUTED: 'flappyBirdMuted'
};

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
let score = 0;
let highScore = 0;
let isMuted = false;
let gameOverTime = 0; // For input restart cooldown
let lastTime = 0;
let animationFrameId = null;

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
  bobTimer: 0
};

// Pipe Array & Spawning State
let pipes = [];
let lastGapCenter = 250;
let groundScrollOffset = 0;

// Speed Streaks / Neon Thruster Particles (Cyberpunk Bird Trail)
let speedParticles = [];

function spawnSpeedStreak(boost = false) {
  // Continuous dense stream of horizontal pixel streaks as seen in the reference image
  const count = boost ? 9 : 3;
  for (let i = 0; i < count; i++) {
    const isBrightGold = Math.random() < 0.6;
    const isMagenta = Math.random() < 0.5;
    const color = isBrightGold ? '#fef08a' : (isMagenta ? '#f43f5e' : '#fbbf24');
    const glow = isBrightGold ? '#f59e0b' : '#ec4899';

    speedParticles.push({
      x: bird.x + 2 - Math.random() * 4,
      y: bird.y + 10 + Math.random() * (bird.height - 18),
      length: boost ? (35 + Math.random() * 45) : (22 + Math.random() * 38),
      thickness: Math.random() < 0.4 ? 4 : (Math.random() < 0.7 ? 3 : 2),
      speed: boost ? (7.5 + Math.random() * 4.5) : (4.8 + Math.random() * 3.2),
      color: color,
      glowColor: glow,
      alpha: 1.0,
      decay: boost ? 0.026 : 0.034
    });
  }
}

function updateSpeedParticles(dt) {
  for (let i = speedParticles.length - 1; i >= 0; i--) {
    const p = speedParticles[i];
    p.x -= p.speed * dt;
    p.alpha -= p.decay * dt;
    if (p.alpha <= 0 || p.x + p.length < 0) {
      speedParticles.splice(i, 1);
    }
  }
}

function drawSpeedParticles() {
  ctx.save();
  for (let i = 0; i < speedParticles.length; i++) {
    const p = speedParticles[i];
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.glowColor;
    ctx.shadowBlur = 10;
    // Pixel-perfect horizontal streaks trailing directly from the bird's tail and wing
    ctx.fillRect(Math.round(p.x - p.length), Math.round(p.y), Math.round(p.length), p.thickness);
  }
  ctx.restore();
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
    ctx.shadowColor = p.glowColor || p.color;
    ctx.shadowBlur = 8;

    // Render rotated small colored square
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
  try {
    const savedHighScore = localStorage.getItem(CONFIG.STORAGE_KEY_HIGHSCORE);
    if (savedHighScore !== null) {
      highScore = parseInt(savedHighScore, 10) || 0;
    }
    const savedMute = localStorage.getItem(CONFIG.STORAGE_KEY_MUTED);
    if (savedMute !== null) {
      isMuted = savedMute === 'true';
    }
  } catch (e) {
    console.warn('localStorage access failed:', e);
  }

  updateMuteUI();
  bindControls();
  resetGame();

  loadAssets().then(() => {
    // Start game animation loop
    lastTime = performance.now();
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    animationFrameId = requestAnimationFrame(gameLoop);
  });
}

function resetGame() {
  currentState = GAME_STATE.READY;
  score = 0;

  bird.x = CONFIG.BIRD_START_X;
  bird.y = CONFIG.BIRD_START_Y;
  bird.vy = 0;
  bird.rotation = 0;
  bird.frameIndex = 0;
  bird.animTimer = 0;
  bird.bobTimer = 0;

  pipes = [];
  speedParticles = [];
  collisionParticles = [];
  lastGapCenter = 250;
  groundScrollOffset = 0;

  // Pre-seed first pipe pair at comfortable initial distance
  spawnPipe(CONFIG.BIRD_START_X + CONFIG.FIRST_PIPE_DISTANCE);
}

function startGame() {
  if (currentState !== GAME_STATE.READY) return;
  currentState = GAME_STATE.PLAYING;
  playSound('swoosh');
  flap();
}

function endGame(instantGround = false, impactX = null, impactY = null, hitType = 'pipe') {
  if (currentState === GAME_STATE.GAME_OVER) return;

  currentState = GAME_STATE.GAME_OVER;
  gameOverTime = performance.now();
  playSound('hit');

  // Trigger vibrant particle burst of colored squares at collision point
  const burstX = impactX !== null ? impactX : (bird.x + bird.width / 2);
  const burstY = impactY !== null ? impactY : (bird.y + bird.height / 2);
  spawnCollisionBurst(burstX, burstY, hitType, instantGround ? 36 : 42);

  if (!instantGround) {
    setTimeout(() => {
      playSound('die');
    }, 180);
  }

  // Update high score
  if (score > highScore) {
    highScore = score;
    try {
      localStorage.setItem(CONFIG.STORAGE_KEY_HIGHSCORE, highScore.toString());
    } catch (e) {
      console.warn('Failed to save high score:', e);
    }
  }
}

function restartGame() {
  resetGame();
}

// ==========================================
// 5. PIPE GENERATION & DYNAMICS
// ==========================================
function getDifficultySpeed() {
  // Speed escalates gently after score 5, 20
  const speedBonus = Math.min(1.1, Math.floor(score / 5) * 0.22);
  return Math.min(CONFIG.MAX_SPEED, CONFIG.BASE_SPEED + speedBonus);
}

function getDifficultyGap() {
  // Gap shrinks slightly after score 10
  const gapReduction = Math.min(26, Math.floor(score / 10) * 8);
  return Math.max(CONFIG.MIN_GAP, CONFIG.BASE_GAP - gapReduction);
}

function getSafeGapCenter() {
  // Controlled randomness prevents impossible vertical jumps
  const maxShift = CONFIG.MAX_GAP_SHIFT;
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

  pipes.push({
    x: xPosition,
    width: CONFIG.PIPE_WIDTH,
    gapTop: topPipeBottomY,
    gapBottom: bottomPipeTopY,
    passed: false
  });
}

// ==========================================
// 6. PHYSICS, COLLISION & UPDATES
// ==========================================
function flap() {
  bird.vy = CONFIG.FLAP_IMPULSE;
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
    // 350ms cooldown prevents accidental skips on rapid tapping
    if (performance.now() - gameOverTime > 350) {
      restartGame();
    }
  }
}

function update(deltaTime) {
  // Normalize delta time to 60fps baseline (~16.67ms)
  const dt = Math.min(2.5, deltaTime / 16.67);

  // Update collision burst particles across states
  updateCollisionParticles(dt);

  if (currentState === GAME_STATE.READY) {
    updateReadyState(dt, deltaTime);
  } else if (currentState === GAME_STATE.PLAYING) {
    updatePlayingState(dt, deltaTime);
  } else if (currentState === GAME_STATE.GAME_OVER) {
    updateGameOverState(dt);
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
  groundScrollOffset = (groundScrollOffset + (CONFIG.BASE_SPEED * 0.5) * dt) % 24;
}

function updatePlayingState(dt, deltaTime) {
  // 1. Bird Physics
  bird.vy += CONFIG.GRAVITY * dt;
  if (bird.vy > CONFIG.MAX_FALL_SPEED) {
    bird.vy = CONFIG.MAX_FALL_SPEED;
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
      score += 1;
      playSound('point');

      if (score > highScore) {
        highScore = score;
        try {
          localStorage.setItem(CONFIG.STORAGE_KEY_HIGHSCORE, highScore.toString());
        } catch {
          // ignore
        }
      }
    }
  }

  // Remove pipes that moved past left edge
  if (pipes.length > 0 && pipes[0].x < -CONFIG.PIPE_WIDTH) {
    pipes.shift();
  }

  // Spawn new pipe when rightmost pipe gets close enough
  const lastPipe = pipes[pipes.length - 1];
  if (lastPipe && lastPipe.x <= CONFIG.CANVAS_WIDTH - CONFIG.PIPE_SPACING) {
    spawnPipe(lastPipe.x + CONFIG.PIPE_SPACING);
  }

  // 3. Collision Checks
  checkCollisions();
}

function updateGameOverState(dt) {
  // Bird falls to ground after collision
  if (bird.y + bird.height < CONFIG.GROUND_Y) {
    bird.vy += CONFIG.GRAVITY * 1.2 * dt;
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
    bird.y = CONFIG.GROUND_Y - bird.height;
    endGame(true, bird.x + bird.width / 2, CONFIG.GROUND_Y - 4, 'ground');
    return;
  }

  // Pipe collisions
  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    const pipeLeft = pipe.x;
    const pipeRight = pipe.x + pipe.width;

    // Check horizontal overlap
    if (birdBox.right > pipeLeft && birdBox.left < pipeRight) {
      // Top pipe collision (from y=0 to pipe.gapTop)
      if (birdBox.top < pipe.gapTop) {
        const impactX = Math.min(birdBox.right, pipeLeft + 16);
        const impactY = Math.max(birdBox.top, pipe.gapTop - 12);
        endGame(false, impactX, impactY, 'pipe');
        return;
      }
      // Bottom pipe collision (from pipe.gapBottom to CONFIG.GROUND_Y)
      if (birdBox.bottom > pipe.gapBottom) {
        const impactX = Math.min(birdBox.right, pipeLeft + 16);
        const impactY = Math.min(birdBox.bottom, pipe.gapBottom + 12);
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
  ctx.clearRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

  drawBackground();
  drawPipes();
  drawGround();
  drawSpeedParticles();
  drawBird();
  drawCollisionParticles();

  if (currentState === GAME_STATE.READY) {
    drawReadyUI();
  } else if (currentState === GAME_STATE.PLAYING) {
    drawScoreHUD();
  } else if (currentState === GAME_STATE.GAME_OVER) {
    drawGameOverUI();
  }
}

function drawBackground() {
  const bgImg = assets.images.bg;
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    ctx.drawImage(bgImg, 0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    // Subtle dark ambient scrim (22% opacity) so foreground sprites (bird, pipes, score) pop brilliantly
    ctx.save();
    ctx.fillStyle = 'rgba(10, 10, 24, 0.22)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    ctx.restore();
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

    ctx.save();
    // Cyan neon outer glow rim matching the reference image pipes
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 12;

    if (hasImages) {
      // Draw Top Pipe: collar at bottom (at y = pipe.gapTop - collarHeight)
      // Destination: (pipe.x, pipe.gapTop - 480, pipe.width, 480)
      ctx.drawImage(
        topImg,
        pipe.x,
        pipe.gapTop - 480,
        pipe.width,
        480
      );

      // Draw Bottom Pipe: collar at top (at y = pipe.gapBottom)
      // Destination: (pipe.x, pipe.gapBottom, pipe.width, 480)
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
  ctx.rotate(bird.rotation);

  // Soft luminous aura behind bird for high visibility against the sunset & night sky
  ctx.save();
  const auraGradient = ctx.createRadialGradient(0, 0, 8, 0, 0, bird.width * 0.72);
  auraGradient.addColorStop(0, 'rgba(253, 224, 71, 0.42)'); // Bright warm gold core
  auraGradient.addColorStop(0.65, 'rgba(244, 63, 94, 0.25)'); // Magenta/Rose rim
  auraGradient.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = auraGradient;
  ctx.beginPath();
  ctx.arc(0, 0, bird.width * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Get active animated frame
  let frameImg = null;
  if (assets.images.birdFrames.length === 4) {
    const frameSeq = [0, 1, 2, 1]; // flap cycle
    frameImg = assets.images.birdFrames[frameSeq[bird.frameIndex]];
  }
  if (!frameImg) frameImg = assets.images.bird;

  if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
    // Vibrant neon purple/magenta outer glow contour matching the reference picture
    ctx.shadowColor = '#d946ef';
    ctx.shadowBlur = 14;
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
}

function drawFallbackBird() {
  const w = bird.width;
  const h = bird.height;
  const ox = -w / 2;
  const oy = -h / 2;

  ctx.save();
  // Neon violet glow aura
  ctx.shadowColor = '#c026d3';
  ctx.shadowBlur = 8;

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

  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, CONFIG.CANVAS_WIDTH / 2, 55);
  ctx.restore();
}

function drawReadyUI() {
  ctx.save();
  ctx.textAlign = 'center';

  // Title Banner
  ctx.font = '900 38px "Outfit", sans-serif';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#1e293b';
  ctx.strokeText('FLAPPY BIRD', CONFIG.CANVAS_WIDTH / 2, 130);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('FLAPPY BIRD', CONFIG.CANVAS_WIDTH / 2, 130);

  // Subtitle / Tap to Fly
  const pulse = 1.0 + Math.sin(bird.bobTimer * 2) * 0.04;
  ctx.save();
  ctx.translate(CONFIG.CANVAS_WIDTH / 2, 360);
  ctx.scale(pulse, pulse);

  ctx.font = '700 22px "Outfit", sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText('TAP OR SPACE TO FLY', 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TAP OR SPACE TO FLY', 0, 0);
  ctx.restore();

  // High Score Display Pill
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  const pillW = 200;
  const pillH = 34;
  const pillX = (CONFIG.CANVAS_WIDTH - pillW) / 2;
  const pillY = 405;
  roundRect(ctx, pillX, pillY, pillW, pillH, 8);
  ctx.fill();

  ctx.font = '600 14px "Outfit", sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`BEST SCORE: ${highScore}`, CONFIG.CANVAS_WIDTH / 2, 427);

  ctx.restore();
}

function drawGameOverUI() {
  ctx.save();

  // Dim background slightly
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

  const panelW = 320;
  const panelH = 250;
  const panelX = (CONFIG.CANVAS_WIDTH - panelW) / 2;
  const panelY = 160;

  // Dialog Box Background
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.fill();

  // Golden / Accent Border
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fbbf24';
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.stroke();

  // Header Banner: "GAME OVER"
  ctx.textAlign = 'center';
  ctx.font = '900 30px "Outfit", sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#020617';
  ctx.strokeText('GAME OVER', CONFIG.CANVAS_WIDTH / 2, panelY + 42);
  ctx.fillStyle = '#ef4444';
  ctx.fillText('GAME OVER', CONFIG.CANVAS_WIDTH / 2, panelY + 42);

  // Score Info Columns
  ctx.textAlign = 'left';
  ctx.font = '700 13px "Outfit", sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('SCORE', panelX + 35, panelY + 88);
  ctx.fillText('BEST', panelX + 35, panelY + 140);

  // Medal Box
  const medalBoxX = panelX + 195;
  const medalBoxY = panelY + 76;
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
  ctx.fillText(score.toString(), panelX + 35, panelY + 118);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(highScore.toString(), panelX + 35, panelY + 170);

  // New High Score Badge
  if (score > 0 && score === highScore) {
    ctx.save();
    ctx.fillStyle = '#22c55e';
    roundRect(ctx, panelX + 105, panelY + 152, 42, 18, 4);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '800 10px "Outfit", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('NEW', panelX + 126, panelY + 165);
    ctx.restore();
  }

  // Play Again Button / Tap Prompt
  const pulse = 1.0 + Math.sin(performance.now() * 0.007) * 0.03;
  ctx.save();
  ctx.translate(CONFIG.CANVAS_WIDTH / 2, panelY + panelH - 32);
  ctx.scale(pulse, pulse);

  ctx.textAlign = 'center';
  ctx.font = '700 14px "Outfit", sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('PRESS SPACE OR TAP TO PLAY', 0, 0);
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
function bindControls() {
  // Keyboard Events (Space bar, ArrowUp, W, X, etc.)
  window.addEventListener('keydown', (e) => {
    const isJumpKey =
      e.code === 'Space' ||
      e.key === ' ' ||
      e.key === 'Spacebar' ||
      e.keyCode === 32 ||
      e.code === 'ArrowUp' ||
      e.key === 'ArrowUp' ||
      e.keyCode === 38 ||
      e.code === 'KeyX' ||
      e.key === 'x' ||
      e.key === 'X' ||
      e.code === 'KeyW' ||
      e.key === 'w' ||
      e.key === 'W';

    if (isJumpKey) {
      e.preventDefault();
      if (!e.repeat) {
        handleInput();
      }
    }
  });

  // Canvas Mouse & Touch Events
  canvas.addEventListener('mousedown', (e) => {
    e.preventDefault();
    handleInput();
  });

  canvas.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      handleInput();
    },
    { passive: false }
  );

  // Mute Button
  const muteBtn = document.getElementById('btn-mute');
  if (muteBtn) {
    muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMute();
    });
  }

  // Fullscreen Button
  const fsBtn = document.getElementById('btn-fullscreen');
  if (fsBtn) {
    fsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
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
