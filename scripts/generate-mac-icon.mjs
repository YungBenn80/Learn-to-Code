#!/usr/bin/env node
/**
 * Generates a crisp 1024x1024 RGBA PNG macOS app icon at build/icon.png
 * using only Node's built-in zlib and fs modules (zero native dependencies).
 * electron-builder automatically converts build/icon.png into icon.icns on macOS.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 1024;
const OUT_DIR = path.resolve(process.cwd(), 'build');
const OUT_FILE = path.join(OUT_DIR, 'icon.png');

// Standard PNG CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Signed distance to a rounded rectangle centered at (0, 0)
function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

// Distance from point (px, py) to line segment (ax, ay)-(bx, by)
function distToSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

// macOS Big Sur+ icon inset geometry (leaves subtle macOS squircle margin)
const HALF = SIZE / 2;
const BOX_HALF = 432;
const BOX_RADIUS = 196;

// Raw scanlines: 1 filter byte (0) + RGBA * SIZE per row
const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);

for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (SIZE * 4 + 1);
  raw[rowStart] = 0; // filter type None

  const ny = (y - HALF + 0.5) / HALF; // -1..1
  const py = y - HALF + 0.5;

  for (let x = 0; x < SIZE; x++) {
    const nx = (x - HALF + 0.5) / HALF; // -1..1
    const px = x - HALF + 0.5;

    // Outer squircle mask with smooth 2px anti-aliasing
    const dBox = sdRoundedBox(px, py, BOX_HALF, BOX_HALF, BOX_RADIUS);
    const alphaMask = 1 - smoothstep(-1.5, 1.5, dBox);
    if (alphaMask <= 0.001) {
      continue;
    }

    // Deep slate studio gradient background (#0f172a -> #182946)
    const gradT = clamp((nx * 0.35 + ny * 0.65 + 0.7) * 0.72);
    let r = 15 + gradT * 14;
    let g = 23 + gradT * 22;
    let b = 42 + gradT * 34;

    // Subtle coral warmth glow top-right
    const dCoral = Math.hypot(nx - 0.42, ny + 0.44);
    const coralGlow = Math.exp(-dCoral * dCoral * 3.1) * 0.28;
    r += 249 * coralGlow;
    g += 115 * coralGlow;
    b += 86 * coralGlow;

    // Subtle sky-emerald glow bottom-left
    const dSky = Math.hypot(nx + 0.44, ny - 0.46);
    const skyGlow = Math.exp(-dSky * dSky * 3.4) * 0.24;
    r += 34 * skyGlow;
    g += 197 * skyGlow;
    b += 160 * skyGlow;

    // Inner glass specular rim along squircle border
    const rim = Math.exp(-Math.pow((dBox + 6) / 4.2, 2)) * 0.22;
    const rimShade = clamp(0.75 - ny * 0.35);
    r += 255 * rim * rimShade;
    g += 255 * rim * rimShade;
    b += 255 * rim * rimShade;

    // Crisp geometric </> code emblem centered in the studio card
    const strokeRadius = 33;

    // Left chevron '<'
    const dL1 = distToSegment(px, py, -112, -138, -242, 0);
    const dL2 = distToSegment(px, py, -242, 0, -112, 138);
    const dLeft = Math.min(dL1, dL2) - strokeRadius;

    // Right chevron '>'
    const dR1 = distToSegment(px, py, 112, -138, 242, 0);
    const dR2 = distToSegment(px, py, 242, 0, 112, 138);
    const dRight = Math.min(dR1, dR2) - strokeRadius;

    // Center slash '/' (coral-amber accent)
    const dSlash = distToSegment(px, py, 46, -172, -46, 172) - (strokeRadius - 2);

    const chevronAlpha = 1 - smoothstep(-2.0, 2.0, Math.min(dLeft, dRight));
    const slashAlpha = 1 - smoothstep(-2.0, 2.0, dSlash);

    // Subtle drop shadow beneath emblem
    const dShL = Math.min(
      distToSegment(px, py - 14, -112, -138, -242, 0),
      distToSegment(px, py - 14, -242, 0, -112, 138),
    ) - strokeRadius;
    const dShR = Math.min(
      distToSegment(px, py - 14, 112, -138, 242, 0),
      distToSegment(px, py - 14, 242, 0, 112, 138),
    ) - strokeRadius;
    const dShS = distToSegment(px, py - 14, 46, -172, -46, 172) - strokeRadius;
    const shadowAlpha = (1 - smoothstep(-8, 24, Math.min(dShL, dShR, dShS))) * 0.35;

    r *= 1 - shadowAlpha;
    g *= 1 - shadowAlpha;
    b *= 1 - shadowAlpha;

    // Composite crisp off-white chevrons
    if (chevronAlpha > 0) {
      const cr = 248;
      const cg = 250;
      const cb = 252;
      r = r * (1 - chevronAlpha) + cr * chevronAlpha;
      g = g * (1 - chevronAlpha) + cg * chevronAlpha;
      b = b * (1 - chevronAlpha) + cb * chevronAlpha;
    }

    // Composite vibrant coral-to-amber gradient center slash
    if (slashAlpha > 0) {
      const sT = clamp((py + 172) / 344);
      const sr = 251 - sT * 12;
      const sg = 113 + sT * 42;
      const sb = 82 + sT * 10;
      r = r * (1 - slashAlpha) + sr * slashAlpha;
      g = g * (1 - slashAlpha) + sg * slashAlpha;
      b = b * (1 - slashAlpha) + sb * slashAlpha;
    }

    const idx = rowStart + 1 + x * 4;
    raw[idx] = Math.round(clamp(r / 255) * 255);
    raw[idx + 1] = Math.round(clamp(g / 255) * 255);
    raw[idx + 2] = Math.round(clamp(b / 255) * 255);
    raw[idx + 3] = Math.round(clamp(alphaMask) * 255);
  }
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // color type RGBA
ihdr[10] = 0; // compression
ihdr[11] = 0; // filter
ihdr[12] = 0; // interlace

const idat = zlib.deflateSync(raw, { level: 9 });
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const png = Buffer.concat([
  signature,
  pngChunk('IHDR', ihdr),
  pngChunk('IDAT', idat),
  pngChunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, png);
console.log(`Generated ${OUT_FILE} (${SIZE}x${SIZE} PNG, ${png.length} bytes)`);
