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

function renderRgbaIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const cornerRadius = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Rounded square SDF
      const dx = Math.max(0, Math.abs(x - half + 0.5) - (half - cornerRadius));
      const dy = Math.max(0, Math.abs(y - half + 0.5) - (half - cornerRadius));
      const dist = Math.hypot(dx, dy) - cornerRadius;

      if (dist > 0.75) {
        rgba[idx + 3] = 0;
        continue;
      }

      const edgeAlpha = dist > -0.75 ? Math.max(0, Math.min(1, (0.75 - dist) / 1.5)) : 1;

      // Warm dark background #191918 -> subtle top highlight #242321
      const grad = (y / size) * 10;
      let r = Math.round(33 - grad * 0.6);
      let g = Math.round(32 - grad * 0.6);
      let b = Math.round(30 - grad * 0.6);

      // Subtle warm border
      if (dist > -size * 0.03) {
        r = 65;
        g = 58;
        b = 52;
      }

      // Terracotta #D97757 8-ray starburst in center
      const rx = (x - half + 0.5) / (size * 0.34);
      const ry = (y - half + 0.5) / (size * 0.34);
      const rad = Math.hypot(rx, ry);
      const ang = Math.atan2(ry, rx);

      // 8 rays (every 45 deg) + center hub
      const rayWidth = 0.14;
      let onStar = rad < 0.24;
      for (let k = 0; k < 4; k++) {
        const theta = (k * Math.PI) / 4;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const proj = Math.abs(rx * cos + ry * sin);
        const perp = Math.abs(-rx * sin + ry * cos);
        const maxLen = k % 2 === 0 ? 0.96 : 0.84;
        if (proj < maxLen && perp < rayWidth * (1 - proj * 0.35)) {
          onStar = true;
        }
      }

      if (onStar) {
        // #D97757 with slight center warmth
        r = 217;
        g = 119;
        b = 87;
        if (rad < 0.22) {
          r = 235;
          g = 136;
          b = 102;
        }
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = Math.round(255 * edgeAlpha);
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
const png64 = encodePng(64, renderRgbaIcon(64));
const png32 = encodePng(32, renderRgbaIcon(32));
const ico = wrapPngInIco([
  { size: 256, png: png256 },
  { size: 64, png: png64 },
  { size: 32, png: png32 },
]);
const icns = wrapPngsInIcns([
  { type: 'ic08', png: png256 },
  { type: 'ic09', png: png512 },
]);

fs.writeFileSync(path.join(publicDir, 'icon.png'), png512);
fs.writeFileSync(path.join(buildDir, 'icon.png'), png512);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
fs.writeFileSync(path.join(buildDir, 'icon.icns'), icns);
console.log('Generated public/icon.png (512x512), build/icon.png, build/icon.ico, and build/icon.icns');
