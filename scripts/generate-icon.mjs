import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const SIZE = 256;

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function insideRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false;
  const cx = Math.min(Math.max(x, rx + radius), rx + rw - radius - 1);
  const cy = Math.min(Math.max(y, ry + radius), ry + rh - radius - 1);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function renderAppIconRgba() {
  const buf = Buffer.alloc(SIZE * SIZE * 4);

  const setPx = (x, y, r, g, b, a = 255) => {
    const idx = (y * SIZE + x) * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = a;
  };

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!insideRoundedRect(x, y, 8, 8, SIZE - 16, SIZE - 16, 44)) {
        setPx(x, y, 0, 0, 0, 0);
        continue;
      }

      // Deep dark-navy studio backdrop matching the desktop console
      const t = (x + y) / (SIZE * 2);
      const bgR = Math.round(2 + t * 7);
      const bgG = Math.round(10 + t * 22);
      const bgB = Math.round(25 + t * 44);
      setPx(x, y, bgR, bgG, bgB, 255);

      // Glowing electric-cyan frame border
      if (!insideRoundedRect(x, y, 13, 13, SIZE - 26, SIZE - 26, 39)) {
        setPx(x, y, 34, 211, 238, 255);
        continue;
      }

      // Crisp dark inner card sheet with bright cyan rim
      if (insideRoundedRect(x, y, 44, 38, 168, 180, 18)) {
        if (!insideRoundedRect(x, y, 48, 42, 160, 172, 15)) {
          setPx(x, y, 125, 211, 252, 255);
          continue;
        }
        setPx(x, y, 240, 249, 255, 255);

        // Deep cyan-blue photo backdrop square inside card
        if (insideRoundedRect(x, y, 62, 56, 132, 114, 12)) {
          const gVal = Math.round(105 + ((y - 56) / 114) * 65);
          setPx(x, y, 6, gVal, 212, 255);

          // Portrait head silhouette (crisp white)
          const hdx = x - 128;
          const hdy = y - 100;
          if (hdx * hdx + hdy * hdy <= 23 * 23) {
            setPx(x, y, 255, 255, 255, 255);
          }

          // Portrait shoulders silhouette (crisp white)
          const sdx = (x - 128) / 42;
          const sdy = (y - 160) / 30;
          if (sdx * sdx + sdy * sdy <= 1 && y >= 130 && y < 170) {
            setPx(x, y, 255, 255, 255, 255);
          }
        }

        // CMYK studio print bars at bottom of card
        if (insideRoundedRect(x, y, 62, 184, 40, 13, 4)) {
          setPx(x, y, 6, 182, 212, 255);
        }
        if (insideRoundedRect(x, y, 108, 184, 40, 13, 4)) {
          setPx(x, y, 236, 72, 153, 255);
        }
        if (insideRoundedRect(x, y, 154, 184, 40, 13, 4)) {
          setPx(x, y, 250, 204, 21, 255);
        }
      }
    }
  }

  return buf;
}

function downsampleRgba(rgba, srcSize, dstSize) {
  const out = Buffer.alloc(dstSize * dstSize * 4);
  const scale = srcSize / dstSize;
  for (let y = 0; y < dstSize; y++) {
    const sy0 = Math.floor(y * scale);
    const sy1 = Math.min(srcSize, Math.max(sy0 + 1, Math.floor((y + 1) * scale)));
    for (let x = 0; x < dstSize; x++) {
      const sx0 = Math.floor(x * scale);
      const sx1 = Math.min(srcSize, Math.max(sx0 + 1, Math.floor((x + 1) * scale)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const idx = (sy * srcSize + sx) * 4;
          r += rgba[idx];
          g += rgba[idx + 1];
          b += rgba[idx + 2];
          a += rgba[idx + 3];
          count += 1;
        }
      }
      const dIdx = (y * dstSize + x) * 4;
      out[dIdx] = Math.round(r / count);
      out[dIdx + 1] = Math.round(g / count);
      out[dIdx + 2] = Math.round(b / count);
      out[dIdx + 3] = Math.round(a / count);
    }
  }
  return out;
}

function encodeBmpDibEntry(rgba, size) {
  const headerSize = 40;
  const xorSize = size * size * 4;
  const andRowBytes = Math.ceil(size / 32) * 4;
  const andSize = andRowBytes * size;
  const dib = Buffer.alloc(headerSize + xorSize + andSize);

  dib.writeUInt32LE(headerSize, 0);
  dib.writeInt32LE(size, 4);
  dib.writeInt32LE(size * 2, 8); // ICO DIB height includes AND mask
  dib.writeUInt16LE(1, 12); // planes
  dib.writeUInt16LE(32, 14); // 32bpp BGRA
  dib.writeUInt32LE(0, 16); // BI_RGB
  dib.writeUInt32LE(xorSize + andSize, 20);

  for (let y = 0; y < size; y++) {
    const srcY = size - 1 - y; // bottom-up DIB
    for (let x = 0; x < size; x++) {
      const sIdx = (srcY * size + x) * 4;
      const dIdx = headerSize + (y * size + x) * 4;
      dib[dIdx] = rgba[sIdx + 2]; // B
      dib[dIdx + 1] = rgba[sIdx + 1]; // G
      dib[dIdx + 2] = rgba[sIdx]; // R
      dib[dIdx + 3] = rgba[sIdx + 3]; // A

      if (rgba[sIdx + 3] < 128) {
        const maskByte = headerSize + xorSize + y * andRowBytes + (x >> 3);
        dib[maskByte] |= 0x80 >> (x & 7);
      }
    }
  }
  return dib;
}

function buildMultiSizeIco(rgba256, png256) {
  const images = [
    { size: 32, data: encodeBmpDibEntry(downsampleRgba(rgba256, SIZE, 32), 32) },
    { size: 48, data: encodeBmpDibEntry(downsampleRgba(rgba256, SIZE, 48), 48) },
    { size: 256, data: png256 },
  ];

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  const entries = [];
  let offset = 6 + images.length * 16;
  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry[0] = img.size >= 256 ? 0 : img.size;
    entry[1] = img.size >= 256 ? 0 : img.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(img.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += img.data.length;
  }

  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

const buildDir = path.resolve(process.cwd(), 'build');
fs.mkdirSync(buildDir, { recursive: true });

const rgba = renderAppIconRgba();
const png = encodePng(SIZE, SIZE, rgba);
const ico = buildMultiSizeIco(rgba, png);

fs.writeFileSync(path.join(buildDir, 'icon.png'), png);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);

console.log('Generated build/icon.png and multi-size build/icon.ico successfully.');
