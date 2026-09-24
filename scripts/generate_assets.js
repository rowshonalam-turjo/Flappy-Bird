import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// Simple PNG encoder
function createPNG(width, height, getPixel) {
  // getPixel(x, y) returns [r, g, b, a] in 0-255
  const rawBytes = Buffer.alloc(height * (1 + width * 4));
  let offset = 0;
  for (let y = 0; y < height; y++) {
    rawBytes[offset++] = 0; // Filter type 0 (None)
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = getPixel(x, y);
      rawBytes[offset++] = r & 0xff;
      rawBytes[offset++] = g & 0xff;
      rawBytes[offset++] = b & 0xff;
      rawBytes[offset++] = a & 0xff;
    }
  }

  const deflated = zlib.deflateSync(rawBytes, { level: 9 });

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = createChunk('IHDR', ihdr);
  const idatChunk = createChunk('IDAT', deflated);
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(12 + len);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const crc = crc32(chunk.subarray(4, 8 + len));
  chunk.writeUInt32BE(crc, 8 + len);
  return chunk;
}

// Standard CRC-32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Simple 16-bit PCM WAV Generator
function createWAV(sampleRate, durationSec, generateSample) {
  const numSamples = Math.floor(sampleRate * durationSec);
  const blockAlign = 2; // 1 channel * 16 bits / 8
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF identifier
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);

  // fmt chunk
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // Chunk size
  buffer.writeUInt16LE(1, 20);  // Audio format 1 (PCM)
  buffer.writeUInt16LE(1, 22);  // Channels (mono)
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(16, 34); // Bits per sample

  // data chunk
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const sample = Math.max(-1, Math.min(1, generateSample(t, i, numSamples)));
    const intSample = Math.floor(sample * 32767);
    buffer.writeInt16LE(intSample, 44 + i * 2);
  }

  return buffer;
}

// 1. Generate Background (480 x 600)
function generateBackgroundPNG() {
  const W = 480;
  const H = 600;

  return createPNG(W, H, (x, y) => {
    // Sky gradient
    if (y < 420) {
      const t = y / 420;
      // Sky blue to softer light turquoise
      const r = Math.round(78 + (150 - 78) * t);
      const g = Math.round(192 + (220 - 192) * t);
      const b = Math.round(202 + (230 - 202) * t);

      // Fluffy clouds around y: 90-150, 240-290
      // Cloud 1
      const c1dx = (x - 120) / 75;
      const c1dy = (y - 120) / 28;
      if (c1dx * c1dx + c1dy * c1dy <= 1.0) {
        if (y > 125) return [235, 248, 252, 255];
        return [255, 255, 255, 255];
      }
      const c1bdx = (x - 90) / 45;
      const c1bdy = (y - 130) / 22;
      if (c1bdx * c1bdx + c1bdy * c1bdy <= 1.0) {
        return [250, 253, 255, 255];
      }
      const c1cdx = (x - 160) / 50;
      const c1cdy = (y - 128) / 24;
      if (c1cdx * c1cdx + c1cdy * c1cdy <= 1.0) {
        return [248, 252, 255, 255];
      }

      // Cloud 2
      const c2dx = (x - 360) / 80;
      const c2dy = (y - 190) / 30;
      if (c2dx * c2dx + c2dy * c2dy <= 1.0) {
        if (y > 195) return [235, 248, 252, 255];
        return [255, 255, 255, 255];
      }
      const c2bdx = (x - 325) / 50;
      const c2bdy = (y - 200) / 25;
      if (c2bdx * c2bdx + c2bdy * c2bdy <= 1.0) return [250, 253, 255, 255];

      return [r, g, b, 255];
    }

    // Cityscape buildings (y: 420 -> 480)
    if (y < 480) {
      // Repeat building pattern every 60px
      const bx = x % 60;
      const bIdx = Math.floor(x / 60);
      const bHeights = [380, 410, 395, 430, 390, 420, 400, 415];
      const h = bHeights[bIdx % bHeights.length];

      if (y >= h) {
        // Building body
        const isRoof = (y === h || y === h + 1);
        if (isRoof) return [72, 160, 115, 255];
        // Windows
        const wy = (y - h) % 12;
        const wx = bx % 12;
        if (wy >= 4 && wy <= 8 && wx >= 4 && wx <= 8) {
          return [140, 218, 175, 255]; // Lit windows
        }
        return [90, 185, 138, 255];
      }

      // Hills behind city
      const hillY = 440 + Math.sin(x * 0.03) * 15;
      if (y >= hillY) {
        return [110, 195, 130, 255];
      }

      // Fallback sky
      return [160, 225, 232, 255];
    }

    // Green rolling bushes / foreground trees (y: 480 -> 520)
    if (y < 520) {
      const bushOffset = Math.sin(x * 0.08) * 8 + Math.sin(x * 0.02) * 6;
      if (y >= 490 + bushOffset) {
        if (y <= 494 + bushOffset) return [120, 210, 60, 255]; // Highlights
        return [74, 168, 52, 255];
      }
      return [90, 185, 138, 255];
    }

    // Ground & Dirt (y >= 520)
    if (y < 535) {
      // Grass strip
      if (y === 520) return [115, 191, 46, 255];
      if (y <= 523) return [156, 230, 89, 255]; // Vibrant grass highlight
      if (y <= 530) return [115, 191, 46, 255]; // Core grass green
      return [85, 128, 34, 255]; // Dark grass under-shadow
    }

    // Dirt base with pixel speckles
    const isDark = ((x * 7 + y * 13) % 23) < 4;
    const isLight = ((x * 11 + y * 5) % 19) < 3;
    if (isDark) return [198, 160, 90, 255];
    if (isLight) return [235, 218, 140, 255];
    return [222, 216, 149, 255];
  });
}

// 2. Generate Bird Frames (36 x 26)
function generateBirdPNG(wingState = 1) {
  // wingState: 0=up, 1=mid, 2=down, 3=glide
  const W = 36;
  const H = 26;

  // Bitmap layout for 36x26 bird
  // Color palette:
  const O = [40, 30, 20, 255];    // Outline dark brown
  const Y = [248, 212, 40, 255];  // Body yellow
  const YD = [224, 168, 16, 255]; // Yellow shadow
  const WHT = [255, 255, 255, 255]; // Eye white / wing
  const BLK = [10, 10, 10, 255];   // Eye pupil
  const ORG = [242, 90, 48, 255];  // Beak orange
  const ORD = [200, 50, 25, 255];  // Beak shadow
  const WG = [245, 245, 245, 255]; // Wing white
  const WGD = [210, 215, 220, 255]; // Wing shadow
  const T = [0, 0, 0, 0];        // Transparent

  // We define bird grid (26 rows of 36 pixels)
  const grid = Array.from({ length: H }, () => Array(W).fill(T));

  // Helper to draw filled rect
  function fillRect(x1, y1, w, h, col) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const px = x1 + dx;
        const py = y1 + dy;
        if (px >= 0 && px < W && py >= 0 && py < H) {
          grid[py][px] = col;
        }
      }
    }
  }

  // Bird body oval (centered around x=16, y=14)
  fillRect(7, 4, 18, 18, Y);
  fillRect(9, 2, 14, 22, Y);
  fillRect(5, 7, 22, 12, Y);

  // Body shading (lower/back side)
  fillRect(6, 16, 18, 4, YD);
  fillRect(8, 19, 14, 3, YD);

  // Eye
  fillRect(19, 4, 8, 8, WHT);
  fillRect(21, 3, 5, 10, WHT);
  // Pupil
  fillRect(24, 5, 3, 5, BLK);
  // Eye highlight
  fillRect(24, 5, 1, 1, WHT);

  // Beak
  fillRect(26, 11, 8, 8, ORG);
  fillRect(27, 13, 8, 5, ORG);
  fillRect(26, 15, 9, 2, ORD); // Beak mouth slit/shadow

  // Wing according to wingState
  if (wingState === 0) {
    // Wing UP
    fillRect(6, 4, 11, 7, WG);
    fillRect(8, 2, 8, 5, WG);
    fillRect(6, 9, 10, 2, WGD);
  } else if (wingState === 2) {
    // Wing DOWN
    fillRect(6, 15, 11, 7, WG);
    fillRect(8, 19, 8, 4, WG);
    fillRect(6, 15, 10, 2, WGD);
  } else {
    // Wing MID / GLIDE
    fillRect(5, 11, 12, 6, WG);
    fillRect(7, 10, 9, 8, WG);
    fillRect(5, 15, 12, 2, WGD);
  }

  // Dark outline around non-transparent pixels
  const outlined = Array.from({ length: H }, () => Array(W).fill(T));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x][3] > 0) {
        outlined[y][x] = grid[y][x];
      }
    }
  }

  // Draw outline borders
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x][3] === 0) {
        // check neighbors
        const hasNeighbor =
          (x > 0 && grid[y][x - 1][3] > 0) ||
          (x < W - 1 && grid[y][x + 1][3] > 0) ||
          (y > 0 && grid[y - 1][x][3] > 0) ||
          (y < H - 1 && grid[y + 1][x][3] > 0);
        if (hasNeighbor) {
          outlined[y][x] = O;
        }
      }
    }
  }

  return createPNG(W, H, (x, y) => outlined[y][x]);
}

// 3. Generate Pipes (Width: 64, Height: 480)
function generatePipePNG(isTop = false) {
  const W = 64;
  const H = 480;
  const collarHeight = 28;

  // Colors:
  const BORDER = [30, 48, 12, 255];
  const SHADOW = [85, 128, 34, 255];
  const BODY = [115, 191, 46, 255];
  const LIGHT = [156, 230, 89, 255];
  const BRIGHT = [190, 245, 120, 255];

  return createPNG(W, H, (x, y) => {
    // Check if within collar or shaft
    const isCollar = isTop ? (y >= H - collarHeight) : (y < collarHeight);

    // Collar has slight overhang (x: 0 -> 63)
    // Shaft is slightly inset by 3px (x: 3 -> 60)
    if (!isCollar && (x < 3 || x > 60)) {
      return [0, 0, 0, 0]; // Transparent edge beside shaft
    }

    const minX = isCollar ? 0 : 3;
    const maxX = isCollar ? 63 : 60;

    // Outlines
    if (x === minX || x === maxX) return BORDER;
    if (isTop && y === H - 1) return BORDER;
    if (!isTop && y === 0) return BORDER;
    if (isCollar && (isTop ? y === H - collarHeight : y === collarHeight - 1)) return BORDER;

    // Light shading from left to right:
    // minX+1 -> minX+4: SHADOW
    // minX+5 -> minX+9: BRIGHT highlight line
    // minX+10 -> minX+14: LIGHT
    // minX+15 -> maxX-12: BODY green
    // maxX-11 -> maxX-1: SHADOW green
    const relX = x - minX;
    const width = maxX - minX;

    if (relX <= 4) return SHADOW;
    if (relX >= 5 && relX <= 8) return BRIGHT;
    if (relX >= 9 && relX <= 14) return LIGHT;
    if (relX >= width - 10) return SHADOW;
    return BODY;
  });
}

// 4. Generate Audio WAVs
function generateSFX() {
  const sampleRate = 22050;

  // Wing flap: Quick rising whoosh/chirp
  const wing = createWAV(sampleRate, 0.15, (t) => {
    const f = 400 + 450 * (t / 0.15);
    const env = Math.exp(-t * 18);
    return Math.sin(2 * Math.PI * f * t) * env * 0.7;
  });

  // Point score chime: two crisp square tones (B5 then E6)
  const point = createWAV(sampleRate, 0.28, (t) => {
    const env = Math.exp(-((t % 0.14)) * 14);
    const f = t < 0.14 ? 987.77 : 1318.51;
    // Square wave with soft harmonics
    const s = Math.sin(2 * Math.PI * f * t);
    const sq = s > 0 ? 0.6 : -0.6;
    return (sq * 0.7 + s * 0.3) * env * 0.55;
  });

  // Hit: sudden punch thud / noise crunch
  const hit = createWAV(sampleRate, 0.16, (t) => {
    const noise = (Math.random() * 2 - 1) * 0.6;
    const tone = Math.sin(2 * Math.PI * (180 - t * 600) * t) * 0.4;
    const env = Math.exp(-t * 24);
    return (noise + tone) * env * 0.9;
  });

  // Die: descending sad slide
  const die = createWAV(sampleRate, 0.38, (t) => {
    const f = Math.max(80, 520 - t * 1100);
    const env = Math.exp(-t * 7);
    const s = Math.sin(2 * Math.PI * f * t);
    const sq = s > 0 ? 0.4 : -0.4;
    return (sq * 0.6 + s * 0.4) * env * 0.7;
  });

  // Swooshing: wind whoosh
  const swoosh = createWAV(sampleRate, 0.2, (t) => {
    const noise = (Math.random() * 2 - 1);
    const env = Math.sin(Math.PI * (t / 0.2)) * Math.exp(-t * 6);
    return noise * env * 0.5;
  });

  return { wing, point, hit, die, swoosh };
}

// Main execution
console.log('Generating game assets...');

const bgBuffer = generateBackgroundPNG();
const bird0 = generateBirdPNG(0);
const bird1 = generateBirdPNG(1);
const bird2 = generateBirdPNG(2);
const bird3 = generateBirdPNG(3);
const birdDefault = generateBirdPNG(1);
const topPipeBuffer = generatePipePNG(true);
const bottomPipeBuffer = generatePipePNG(false);

const sfx = generateSFX();

const files = [
  { name: 'flappybirdbg.png', buf: bgBuffer },
  { name: 'flappybird0.png', buf: bird0 },
  { name: 'flappybird1.png', buf: bird1 },
  { name: 'flappybird2.png', buf: bird2 },
  { name: 'flappybird3.png', buf: bird3 },
  { name: 'flappybird.png', buf: birdDefault },
  { name: 'toppipe.png', buf: topPipeBuffer },
  { name: 'bottompipe.png', buf: bottomPipeBuffer },
  { name: 'sfx_wing.wav', buf: sfx.wing },
  { name: 'sfx_point.wav', buf: sfx.point },
  { name: 'sfx_hit.wav', buf: sfx.hit },
  { name: 'sfx_die.wav', buf: sfx.die },
  { name: 'sfx_swooshing.wav', buf: sfx.swoosh },
];

const targetDirs = ['/', '/public'];

for (const dir of targetDirs) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  for (const item of files) {
    const fullPath = path.join(dir, item.name);
    fs.writeFileSync(fullPath, item.buf);
    console.log(`Saved: ${fullPath} (${item.buf.length} bytes)`);
  }
}

console.log('All assets successfully generated!');
