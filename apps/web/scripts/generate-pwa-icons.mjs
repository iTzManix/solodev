/**
 * Generates clean monochrome Notion/Vercel-style PNG icons for Android PWA installation
 * without external binary dependencies (pure PNG encoder with zlib).
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', compressed), chunk('IEND', Buffer.alloc(0))]);
}

function drawIcon(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const bg = [10, 10, 10, 255]; // #0A0A0A
  const border = [46, 46, 46, 255]; // #2E2E2E
  const fg = [237, 237, 237, 255]; // #EDEDED
  const emerald = [52, 211, 153, 255]; // #34D399 subtle semantic dot

  const pad = maskable ? Math.round(size * 0.2) : Math.round(size * 0.14);
  const cornerRadius = maskable ? 0 : Math.round(size * 0.2);

  function inRoundedRect(x, y, rx, ry, rw, rh, r) {
    if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false;
    if (r <= 0) return true;
    const dx = Math.max(rx + r - x, 0, x - (rx + rw - r - 1));
    const dy = Math.max(ry + r - y, 0, y - (ry + rh - r - 1));
    return dx * dx + dy * dy <= r * r;
  }

  // Minimal geometric monogram: sharp 2x2 grid mark (planner/blocks) + single emerald completion node
  const inner = size - pad * 2;
  const gap = Math.max(4, Math.round(inner * 0.12));
  const cell = Math.floor((inner - gap) / 2);
  const cellR = Math.max(3, Math.round(cell * 0.18));
  const x0 = pad;
  const y0 = pad;
  const x1 = pad + cell + gap;
  const y1 = pad + cell + gap;
  const strokeW = Math.max(2, Math.round(size * 0.015));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      let col = [0, 0, 0, 0];

      if (inRoundedRect(x, y, 0, 0, size, size, cornerRadius)) {
        col = bg;
        if (
          !maskable &&
          !inRoundedRect(x, y, strokeW, strokeW, size - strokeW * 2, size - strokeW * 2, Math.max(0, cornerRadius - strokeW))
        ) {
          col = border;
        }
      }

      // Top-left solid block (deep work / primary)
      if (inRoundedRect(x, y, x0, y0, cell, cell, cellR)) col = fg;
      // Top-right outlined block
      if (inRoundedRect(x, y, x1, y0, cell, cell, cellR)) {
        const innerStroke = Math.max(3, Math.round(cell * 0.14));
        if (!inRoundedRect(x, y, x1 + innerStroke, y0 + innerStroke, cell - innerStroke * 2, cell - innerStroke * 2, Math.max(1, cellR - innerStroke))) {
          col = fg;
        }
      }
      // Bottom-left wide-ish block
      if (inRoundedRect(x, y, x0, y1, cell, cell, cellR)) {
        const innerStroke = Math.max(3, Math.round(cell * 0.14));
        if (!inRoundedRect(x, y, x0 + innerStroke, y1 + innerStroke, cell - innerStroke * 2, cell - innerStroke * 2, Math.max(1, cellR - innerStroke))) {
          col = fg;
        }
      }
      // Bottom-right semantic emerald dot (completed habit/block)
      const cx = x1 + cell / 2;
      const cy = y1 + cell / 2;
      const dotR = cell * 0.36;
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= dotR * dotR) {
        col = emerald;
      }

      buf[idx] = col[0];
      buf[idx + 1] = col[1];
      buf[idx + 2] = col[2];
      buf[idx + 3] = col[3];
    }
  }
  return encodePng(size, size, buf);
}

const outDir = join(process.cwd(), 'public', 'icons');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'icon-192.png'), drawIcon(192, false));
writeFileSync(join(outDir, 'icon-512.png'), drawIcon(512, false));
writeFileSync(join(outDir, 'icon-maskable-512.png'), drawIcon(512, true));
writeFileSync(join(outDir, 'apple-touch-icon.png'), drawIcon(180, false));
console.log('Generated PWA PNG icons in public/icons');
