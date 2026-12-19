// Minimal PNG codec for the build tools: decode (a palette of up to 8 bits,
// or RGBA, no interlace, which is all the game uses) and encode (RGBA). Node built-ins only.

import { inflateSync, deflateSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";

/** @typedef {{ width: number, height: number, rgba: Uint8Array }} Image four bytes a pixel */

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** @type {Record<number, number>} */
const CHANNELS = { 3: 1, 6: 4 }; // by color type

const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

/** @type {(buf: Uint8Array) => number} */
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** @type {(type: string, data: Uint8Array) => Buffer} */
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

/** @type {(a: number, b: number, c: number) => number} */
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** @typedef {{ w: number, h: number, depth: number, ctype: number, interlace: number, palette: Buffer | null, trns: Buffer | null, idat: Buffer[] }} PngHeader */

/** Read the PNG signature and chunks we support.
 *  @type {(buf: Buffer) => PngHeader} */
function parsePng(buf) {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error("not a PNG");
  let pos = 8, w = 0, h = 0, depth = 8, ctype = 0, interlace = 0;
  /** @type {Buffer | null} */
  let palette = null;
  /** @type {Buffer | null} */
  let trns = null;
  /** @type {Buffer[]} */
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      ctype = data[9];
      interlace = data[12];
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
  }
  return { w, h, depth, ctype, interlace, palette, trns, idat };
}

/** @type {(filter: number, v: number, a: number, b: number, c: number) => number} */
function unfilterByte(filter, v, a, b, c) {
  if (filter === 0) return v;
  if (filter === 1) return v + a;
  if (filter === 2) return v + b;
  if (filter === 3) return v + ((a + b) >> 1);
  return v + paeth(a, b, c);
}

/** Remove the per-row filters from the inflated image data.
 *  @type {(raw: Buffer, w: number, h: number, depth: number, bpp: number) => { px: Uint8Array, stride: number }} */
function unfilter(raw, w, h, depth, bpp) {
  const stride = Math.ceil((w * bpp * depth) / 8);
  const px = new Uint8Array(raw.length - h); // filtered rows removed
  const prev = new Uint8Array(stride);
  let src = 0, dst = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[src++];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      px[dst + x] = unfilterByte(f, raw[src + x], a, b, c);
    }
    prev.set(px.subarray(dst, dst + stride));
    src += stride;
    dst += stride;
  }
  return { px, stride };
}

/** Turn unfiltered rows into RGBA pixels, expanding palettes when needed.
 *  @type {(px: Uint8Array, w: number, h: number, depth: number, stride: number, ctype: number, palette: Buffer | null, trns: Buffer | null) => Uint8Array} */
function toRgba(px, w, h, depth, stride, ctype, palette, trns) {
  const rgba = new Uint8Array(w * h * 4);
  if (ctype === 6) { rgba.set(px); return rgba; }
  if (!palette) throw new Error("unsupported PNG: it has no palette");
  for (let i = 0; i < w * h; i++) {
    // pixels of fewer than 8 bits are packed, the leftmost in the highest bits
    const x = i % w, byte = px[Math.floor(i / w) * stride + Math.floor((x * depth) / 8)];
    const idx = (byte >> (8 - depth - ((x * depth) % 8))) & ((1 << depth) - 1);
    rgba.set(palette.subarray(idx * 3, idx * 3 + 3), i * 4);
    rgba[i * 4 + 3] = trns && idx < trns.length ? trns[idx] : 255;
  }
  return rgba;
}

/** Decode a PNG into { width, height, rgba: Uint8Array }
 *  @type {(buf: Buffer) => Image} */
function decodePng(buf) {
  const { w, h, depth, ctype, interlace, palette, trns, idat } = parsePng(buf);
  const bpp = CHANNELS[ctype]; // bytes per pixel
  if ((depth !== 8 && ctype !== 3) || depth > 8 || interlace || !bpp) throw new Error(`unsupported PNG: bit depth ${depth}, color type ${ctype}, interlace ${interlace}`);
  const raw = inflateSync(Buffer.concat(idat));
  const { px, stride } = unfilter(raw, w, h, depth, bpp);
  return { width: w, height: h, rgba: toRgba(px, w, h, depth, stride, ctype, palette, trns) };
}

/** Encode RGBA 8-bit PNG data ({ width, height, rgba }) to a Buffer
 *  @type {(img: Image) => Buffer} */
function encodePng(img) {
  const { width: w, height: h, rgba } = img;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    SIG,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** @type {(path: string) => Image} */
export const readPng = (path) => decodePng(readFileSync(path));
/** @type {(path: string, img: Image) => void} */
export const writePng = (path, img) => writeFileSync(path, encodePng(img));

/** Crop an image to a sub-rectangle
 *  @type {(img: Image, x: number, y: number, w: number, h: number) => Image} */
export function crop(img, x, y, w, h) {
  x = Math.round(x); y = Math.round(y);
  const rgba = new Uint8Array(w * h * 4);
  for (let r = 0; r < h; r++) {
    const s = ((y + r) * img.width + x) * 4;
    rgba.set(img.rgba.subarray(s, s + w * 4), r * w * 4);
  }
  return { width: w, height: h, rgba };
}

/** Flip horizontally
 *  @type {(img: Image) => Image} */
export function flipH(img) {
  const rgba = new Uint8Array(img.width * img.height * 4);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const from = (y * img.width + (img.width - 1 - x)) * 4;
      rgba.set(img.rgba.subarray(from, from + 4), (y * img.width + x) * 4);
    }
  }
  return { width: img.width, height: img.height, rgba };
}

/** Composite src over dst at (x, y) (alpha blend)
 *  @type {(dst: Image, src: Image, x: number, y: number) => Image} */
export function composite(dst, src, x, y) {
  for (let r = 0; r < src.height; r++) {
    const dy = y + r;
    if (dy < 0 || dy >= dst.height) continue;
    for (let c = 0; c < src.width; c++) {
      const dx = x + c;
      if (dx < 0 || dx >= dst.width) continue;
      const s = (r * src.width + c) * 4, d = (dy * dst.width + dx) * 4;
      const a = src.rgba[s + 3] / 255;
      if (a === 0) continue;
      dst.rgba[d] = Math.round(src.rgba[s] * a + dst.rgba[d] * (1 - a));
      dst.rgba[d + 1] = Math.round(src.rgba[s + 1] * a + dst.rgba[d + 1] * (1 - a));
      dst.rgba[d + 2] = Math.round(src.rgba[s + 2] * a + dst.rgba[d + 2] * (1 - a));
      dst.rgba[d + 3] = Math.max(dst.rgba[d + 3], src.rgba[s + 3]);
    }
  }
  return dst;
}

/** An image ready for the mod: a 1px transparent border, and transparent pixels
 *  beside the art given its colour, so smoothing at an edge blends in nothing else.
 *  @type {(img: Image) => Image} */
export function bordered(img) {
  const w = img.width + 2, h = img.height + 2;
  const out = composite(blank(w, h), img, 1, 1), src = out.rgba.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (src[(y * w + x) * 4 + 3]) continue;
    const sum = [0, 0, 0];
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, i = (ny * w + nx) * 4;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !src[i + 3]) continue;
      for (let k = 0; k < 3; k++) sum[k] += src[i + k];
      n++;
    }
    if (n) out.rgba.set(sum.map((v) => Math.round(v / n)), (y * w + x) * 4);
  }
  return out;
}

/** A blank RGBA image
 *  @type {(w: number, h: number) => Image} */
export const blank = (w, h) => ({ width: w, height: h, rgba: new Uint8Array(w * h * 4) });
