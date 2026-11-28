const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function samplePixel(u, v) {
  const cornerRadius = 28 / 120;
  const dxBox = Math.max(0, Math.abs(u - 0.5) - (0.5 - cornerRadius));
  const dyBox = Math.max(0, Math.abs(v - 0.5) - (0.5 - cornerRadius));
  const boxDist = Math.hypot(dxBox, dyBox) - cornerRadius;

  if (boxDist > 0) {
    return [0, 0, 0, 0];
  }

  // Deep field slate squircle #070B14 -> #0C1324 with subtle #1E293B border
  const bgT = (u + v) * 0.5;
  let r = lerp(7, 12, bgT);
  let g = lerp(11, 19, bgT);
  let b = lerp(20, 36, bgT);

  if (boxDist > -(1.8 / 120)) {
    r = lerp(r, 38, 0.85);
    g = lerp(g, 48, 0.85);
    b = lerp(b, 68, 0.85);
  }

  // Orbit Gap · Deep Field geometry scaled to 0.55 and optically centered vertically
  const scale = 0.55 / 120;
  const cx = 0.5;
  const cy = 0.4725;
  const ringR = 72 * scale;
  const ringHalfW = 11 * scale;

  const rdx = u - cx;
  const rdy = v - cy;
  const distFromCenter = Math.hypot(rdx, rdy);
  const angle = Math.atan2(rdy, rdx); // radians in [-PI, PI], +Y downward
  const inBottomGap = angle > Math.PI / 3 && angle < (2 * Math.PI) / 3;

  if (!inBottomGap && Math.abs(distFromCenter - ringR) <= ringHalfW) {
    const shadeT = (v - (cy - ringR)) / (2 * ringR);
    r = lerp(244, 212, shadeT);
    g = lerp(247, 221, shadeT);
    b = lerp(254, 238, shadeT);
  }

  // Escaping gravity sphere with #7C5CFF -> #22D3EE diagonal gradient & subtle highlight
  const sx = 0.5;
  const sy = cy + 78 * scale;
  const sr = 17 * scale;
  const sdx = u - sx;
  const sdy = v - sy;
  if (sdx * sdx + sdy * sdy <= sr * sr) {
    const lu = sdx / sr;
    const lv = sdy / sr;
    const gradT = ((lu + 1) * 0.5 + (1 - (lv + 1) * 0.5)) * 0.5;
    r = lerp(124, 34, gradT);
    g = lerp(92, 211, gradT);
    b = lerp(255, 238, gradT);

    // Subtle 3D specular highlight on upper-left of sphere
    const hlDist = Math.hypot((lu + 0.34) / 0.36, (lv + 0.36) / 0.24);
    if (hlDist < 1) {
      const hl = (1 - hlDist) * 0.42;
      r = lerp(r, 255, hl);
      g = lerp(g, 255, hl);
      b = lerp(b, 255, hl);
    }
  }

  return [r, g, b, 255];
}

function renderRgbaIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = size >= 256 ? 2 : 4;
  const invSamples = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          const [pr, pg, pb, pa] = samplePixel(u, v);
          if (pa > 0) {
            const af = pa / 255;
            accR += pr * af;
            accG += pg * af;
            accB += pb * af;
            accA += pa;
          }
        }
      }

      const idx = (y * size + x) * 4;
      const avgA = accA * invSamples;
      if (avgA > 0.5) {
        const aNorm = (avgA / 255) / invSamples;
        rgba[idx] = Math.round(Math.min(255, (accR * invSamples) / (avgA / 255)));
        rgba[idx + 1] = Math.round(Math.min(255, (accG * invSamples) / (avgA / 255)));
        rgba[idx + 2] = Math.round(Math.min(255, (accB * invSamples) / (avgA / 255)));
        rgba[idx + 3] = Math.round(Math.min(255, avgA));
      }
    }
  }
  return rgba;
}

function encodePng(size, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function wrapPngInIco(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...entries, ...pngBuffersWithSizes.map((p) => p.png)]);
}

function wrapPngsInIcns(entriesWithTypes) {
  const blocks = entriesWithTypes.map(({ type, png }) => {
    const header = Buffer.alloc(8);
    header.write(type, 0, 4, 'ascii');
    header.writeUInt32BE(8 + png.length, 4);
    return Buffer.concat([header, png]);
  });
  const totalLen = 8 + blocks.reduce((acc, b) => acc + b.length, 0);
  const rootHeader = Buffer.alloc(8);
  rootHeader.write('icns', 0, 4, 'ascii');
  rootHeader.writeUInt32BE(totalLen, 4);
  return Buffer.concat([rootHeader, ...blocks]);
}

const root = path.resolve(__dirname, '..');
const buildDir = path.join(root, 'build');
const publicDir = path.join(root, 'public');
fs.mkdirSync(buildDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

const png512 = encodePng(512, renderRgbaIcon(512));
const png256 = encodePng(256, renderRgbaIcon(256));
const png128 = encodePng(128, renderRgbaIcon(128));
const png64 = encodePng(64, renderRgbaIcon(64));
const png48 = encodePng(48, renderRgbaIcon(48));
const png32 = encodePng(32, renderRgbaIcon(32));
const png16 = encodePng(16, renderRgbaIcon(16));

const ico = wrapPngInIco([
  { size: 256, png: png256 },
  { size: 128, png: png128 },
  { size: 64, png: png64 },
  { size: 48, png: png48 },
  { size: 32, png: png32 },
  { size: 16, png: png16 },
]);
const icns = wrapPngsInIcns([
  { type: 'ic08', png: png256 },
  { type: 'ic09', png: png512 },
]);

fs.writeFileSync(path.join(publicDir, 'icon.png'), png512);
fs.writeFileSync(path.join(buildDir, 'icon.png'), png512);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
fs.writeFileSync(path.join(buildDir, 'icon.icns'), icns);
console.log('Generated Orbit Gap Deep Field icons in public/icon.png, build/icon.png, build/icon.ico, build/icon.icns');
