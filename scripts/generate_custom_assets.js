import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function createPNG(width, height, getPixel) {
  const rawBytes = Buffer.alloc(height * (1 + width * 4));
  let offset = 0;
  for (let y = 0; y < height; y++) {
    rawBytes[offset++] = 0; // Filter None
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

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    signature,
    createChunk('IHDR', ihdr),
    createChunk('IDAT', deflated),
    createChunk('IEND', Buffer.alloc(0))
  ]);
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

// =========================================================================
// 1. TOP PIPE (Collar at bottom, exactly matching user's toppipe.png)
// Width: 64, Height: 480. Collar height: 32px at bottom (y = 448..479).
// =========================================================================
function generateUserTopPipePNG() {
  const W = 64;
  const H = 480;
  const collarHeight = 32;

  // Colors extracted from user's toppipe.png:
  const BLACK = [0, 0, 0, 255];
  const LIME = [139, 214, 18, 255];      // Bright highlight green
  const MED_GREEN = [76, 175, 12, 255];   // Mid green
  const DARK_GREEN = [28, 142, 8, 255];   // Dark green shadow stripe
  const LINE_GREEN = [14, 108, 5, 255];   // Notch green line in collar
  const TRANSPARENT = [0, 0, 0, 0];

  return createPNG(W, H, (x, y) => {
    const isCollar = y >= (H - collarHeight);

    // Shaft is x: 4..59 (width 56, indented 4px on each side)
    // Collar is x: 0..63 (width 64)
    if (!isCollar) {
      if (x < 4 || x > 59) return TRANSPARENT;
      // Shaft outlines
      if (x === 4 || x === 59) return BLACK;

      // Shaft interior: x from 5 to 58 (width 54)
      const relX = x - 5;
      // Checkerboard highlight band on left (relX 0..5)
      if (relX < 6) {
        const isCheck = ((relX + y) % 2 === 0);
        return isCheck ? LIME : MED_GREEN;
      }
      // Solid mid-green band
      if (relX < 24) return DARK_GREEN;
      // Bright thin vertical stripe
      if (relX >= 24 && relX <= 26) return LIME;
      // Dark green vertical stripe
      if (relX > 26 && relX < 32) return DARK_GREEN;
      // Lime green body band
      return LIME;
    } else {
      // Collar region: y >= 448
      // Outer borders
      if (x === 0 || x === 63 || y === H - 1) return BLACK;
      // Divider line between shaft and collar (at y = 448 and 449)
      if (y === H - collarHeight || y === H - collarHeight + 1) return BLACK;

      // Collar body
      const relX = x;
      // Notch line: vertical line at x=34 from y=450..472, horizontal at bottom
      if (relX === 34 && y >= H - collarHeight + 4 && y <= H - 6) return DARK_GREEN;
      if (relX >= 34 && relX <= 54 && y === H - 6) return DARK_GREEN;

      // Checkerboard on left of collar (x: 1..7)
      if (relX >= 1 && relX <= 7 && y >= H - collarHeight + 4) {
        return ((relX + y) % 2 === 0) ? LIME : MED_GREEN;
      }

      if (relX < 28) return LIME;
      if (relX >= 28 && relX <= 30) return DARK_GREEN;
      return LIME;
    }
  });
}

// =========================================================================
// 2. BOTTOM PIPE (Collar at top, matching user's bottompipe.png)
// Width: 64, Height: 480. Collar height: 32px at top (y = 0..31).
// =========================================================================
function generateUserBottomPipePNG() {
  const W = 64;
  const H = 480;
  const collarHeight = 32;

  const BLACK = [0, 0, 0, 255];
  const LIME = [139, 214, 18, 255];
  const MED_GREEN = [76, 175, 12, 255];
  const DARK_GREEN = [28, 142, 8, 255];
  const TRANSPARENT = [0, 0, 0, 0];

  return createPNG(W, H, (x, y) => {
    const isCollar = y < collarHeight;

    if (isCollar) {
      // Collar borders
      if (x === 0 || x === 63 || y === 0) return BLACK;
      // Divider line between collar and shaft
      if (y === collarHeight - 1 || y === collarHeight - 2) return BLACK;

      // Collar interior
      const relX = x;
      // Notch on left of collar
      if (relX === 10 && y >= 4 && y <= 24) return DARK_GREEN;
      if (relX >= 10 && relX <= 26 && y === 4) return DARK_GREEN;

      // Checkerboard band on right (relX: 52..59)
      if (relX >= 52 && relX <= 59 && y <= 24) {
        return ((relX + y) % 2 === 0) ? LIME : MED_GREEN;
      }

      if (relX < 32) return LIME;
      if (relX >= 32 && relX <= 35) return DARK_GREEN;
      return LIME;
    } else {
      // Shaft
      if (x < 4 || x > 59) return TRANSPARENT;
      if (x === 4 || x === 59) return BLACK;

      const relX = x - 5;
      // Solid lime body on left
      if (relX < 24) return LIME;
      // Bright thin vertical stripe
      if (relX >= 24 && relX <= 26) return DARK_GREEN;
      if (relX > 26 && relX < 34) return LIME;
      if (relX >= 34 && relX <= 42) return DARK_GREEN;

      // Checkerboard highlight band on right (relX: 43..52)
      if (relX >= 43) {
        const isCheck = ((relX + y) % 2 === 0);
        return isCheck ? LIME : MED_GREEN;
      }
      return LIME;
    }
  });
}

// =========================================================================
// 3. CYBERPUNK NEON GLOW BIRD (From User's uploaded image)
// Violet/purple body, golden-yellow belly, crisp wing, huge pixel eye,
// orange/gold beak, and neon purple glowing edge!
// Width: 46, Height: 32 (with built-in neon rim and pixel depth)
// =========================================================================
function generateCyberpunkBirdPNG(wingState = 1) {
  // wingState: 0=up, 1=mid, 2=down, 3=glide
  const W = 46;
  const H = 32;

  const T = [0, 0, 0, 0];
  // Palette:
  const OUTLINE = [18, 8, 38, 255];        // Deep dark violet outline
  const GLOW_PURPLE = [192, 38, 211, 255]; // Neon magenta/purple rim
  const PURPLE_LIGHT = [216, 110, 255, 255]; // Vibrant lilac highlight
  const PURPLE_MID = [168, 85, 247, 255];    // Violet body
  const PURPLE_DARK = [126, 34, 206, 255];   // Deep purple shadow

  const GOLD_LIGHT = [253, 224, 71, 255];   // Bright yellow
  const GOLD_MID = [245, 158, 11, 255];     // Golden belly
  const GOLD_DARK = [217, 119, 6, 255];     // Orange/amber belly shadow

  const EYE_WHITE = [255, 255, 255, 255];
  const EYE_SHADE = [224, 231, 255, 255];
  const EYE_PUPIL = [15, 10, 30, 255];
  const EYE_GLINT = [255, 255, 255, 255];

  const BEAK_TOP_HI = [254, 240, 138, 255];
  const BEAK_ORANGE = [249, 115, 22, 255];
  const BEAK_DARK = [194, 65, 12, 255];
  const CHEEK_RED = [239, 68, 68, 255];

  const WING_WHITE = [255, 255, 255, 255];
  const WING_SHADE = [203, 213, 225, 255];
  const WING_ACCENT = [245, 158, 11, 255];

  const grid = Array.from({ length: H }, () => Array(W).fill(T));

  function fill(x1, y1, w, h, col) {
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

  // --- Head Feather Tuft ---
  fill(16, 5, 8, 4, PURPLE_MID);
  fill(18, 3, 6, 3, PURPLE_LIGHT);
  fill(12, 7, 5, 3, PURPLE_LIGHT);

  // --- Main Body (Purple) ---
  fill(14, 8, 12, 12, PURPLE_MID);
  fill(16, 7, 9, 3, PURPLE_LIGHT);
  fill(13, 11, 4, 8, PURPLE_DARK);

  // --- Lower Belly (Golden Yellow) ---
  fill(12, 20, 14, 6, GOLD_MID);
  fill(14, 19, 11, 2, GOLD_LIGHT);
  fill(13, 25, 12, 3, GOLD_DARK);
  // Tail tuft (sticking backwards)
  fill(8, 22, 5, 3, GOLD_MID);
  fill(8, 24, 4, 2, GOLD_DARK);

  // --- Big Pixel Eye (White + Pupil) ---
  // Eye block spans x: 23..33, y: 7..17
  fill(24, 7, 10, 10, EYE_WHITE);
  fill(25, 6, 8, 2, EYE_WHITE);
  fill(23, 9, 2, 7, EYE_SHADE);
  fill(25, 16, 8, 2, EYE_SHADE);

  // Pupil & Glint
  fill(29, 9, 4, 6, EYE_PUPIL);
  fill(29, 9, 2, 2, EYE_GLINT);

  // --- Cheek / Corner Accent ---
  fill(24, 18, 3, 3, CHEEK_RED);

  // --- Beak (Top bill & bottom bill) ---
  // Top bill
  fill(27, 16, 14, 4, BEAK_ORANGE);
  fill(28, 16, 12, 1, BEAK_TOP_HI);
  // Bottom bill
  fill(27, 21, 12, 4, BEAK_ORANGE);
  fill(28, 21, 10, 1, BEAK_TOP_HI);
  fill(27, 24, 12, 1, BEAK_DARK);

  // --- Wing Animation ---
  if (wingState === 0) {
    // Wing flapped UP
    fill(4, 9, 13, 6, WING_WHITE);
    fill(6, 6, 10, 4, WING_WHITE);
    fill(4, 14, 12, 3, WING_SHADE);
    fill(3, 10, 3, 3, WING_ACCENT);
  } else if (wingState === 2) {
    // Wing flapped DOWN
    fill(4, 17, 13, 6, WING_WHITE);
    fill(6, 22, 10, 3, WING_SHADE);
    fill(4, 16, 12, 2, WING_WHITE);
    fill(3, 17, 3, 3, WING_ACCENT);
  } else {
    // Wing MID / GLIDE (Matches the uploaded picture perfectly)
    // Horizontal wide wing: x: 5..18, y: 12..18
    fill(5, 12, 13, 6, WING_WHITE);
    fill(7, 11, 10, 2, WING_WHITE);
    fill(5, 17, 13, 2, WING_SHADE);
    fill(4, 13, 3, 4, WING_ACCENT);
  }

  // --- Thick Dark Outline ---
  const outlined = Array.from({ length: H }, () => Array(W).fill(T));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x][3] > 0) {
        outlined[y][x] = grid[y][x];
      }
    }
  }

  // Add 1px dark border around solid pixels
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x][3] === 0) {
        let hasSolid = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = y + dy;
            const nx = x + dx;
            if (nx >= 0 && nx < W && ny >= 0 && ny < H && grid[ny][nx][3] > 0) {
              hasSolid = true;
              break;
            }
          }
          if (hasSolid) break;
        }
        if (hasSolid) {
          outlined[y][x] = OUTLINE;
        }
      }
    }
  }

  // Add 1px Neon Violet Outer Glow Rim (as seen in the uploaded asset)
  const finalImage = Array.from({ length: H }, () => Array(W).fill(T));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (outlined[y][x][3] > 0) {
        finalImage[y][x] = outlined[y][x];
      }
    }
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (outlined[y][x][3] === 0) {
        let hasOutline = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = y + dy;
            const nx = x + dx;
            if (nx >= 0 && nx < W && ny >= 0 && ny < H && outlined[ny][nx] === OUTLINE) {
              hasOutline = true;
              break;
            }
          }
          if (hasOutline) break;
        }
        if (hasOutline) {
          // Neon glow halo
          finalImage[y][x] = [GLOW_PURPLE[0], GLOW_PURPLE[1], GLOW_PURPLE[2], 210];
        }
      }
    }
  }

  return createPNG(W, H, (x, y) => finalImage[y][x]);
}

// =========================================================================
// 4. Generate and write all files
// =========================================================================
const topPipeBuf = generateUserTopPipePNG();
const bottomPipeBuf = generateUserBottomPipePNG();
const bird0 = generateCyberpunkBirdPNG(0);
const bird1 = generateCyberpunkBirdPNG(1);
const bird2 = generateCyberpunkBirdPNG(2);
const bird3 = generateCyberpunkBirdPNG(3);
const birdMain = generateCyberpunkBirdPNG(1);

const updates = [
  { name: 'toppipe.png', buf: topPipeBuf },
  { name: 'bottompipe.png', buf: bottomPipeBuf },
  { name: 'flappybird.png', buf: birdMain },
  { name: 'flappybird0.png', buf: bird0 },
  { name: 'flappybird1.png', buf: bird1 },
  { name: 'flappybird2.png', buf: bird2 },
  { name: 'flappybird3.png', buf: bird3 }
];

for (const dir of ['/', '/public']) {
  for (const item of updates) {
    const p = path.join(dir, item.name);
    fs.writeFileSync(p, item.buf);
    console.log(`Saved: ${p} (${item.buf.length} bytes)`);
  }
}

console.log('Custom user assets successfully built!');
