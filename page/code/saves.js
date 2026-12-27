/* =====================================================================
   READING THE SAVE FILES (read-only)
   Every save file carries its own list of fields, so they are found by name.
   ===================================================================== */
const bytesOf = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
// Minimal reader for the game's self-describing "ADF" save format.
// Every file carries its own type table, so fields are looked up by name.
const PRIM = {
  0x580D0A62: ["getInt8", 1], 0x0CA2821D: ["getUint8", 1], 0xD13FCF93: ["getInt16", 2], 0x86D152BD: ["getUint16", 2],
  0x192FE633: ["getInt32", 4], 0x075E4E4F: ["getUint32", 4], 0xAF41354F: ["getBigInt64", 8], 0xA139E01F: ["getBigUint64", 8],
  0x7515A207: ["getFloat32", 4], 0xC609F663: ["getFloat64", 8]
};
const STR = 0x8955583E;
async function inflate(bytes) {
  const out = [], rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); }
  return new Uint8Array(await new Blob(out).arrayBuffer());
}
async function readSave(buf) {
  let b = new Uint8Array(buf);
  if (b.length > 32 && String.fromCharCode(...b.subarray(0, 4)) === "SAVE") b = await inflate(b.subarray(32));
  let at = -1;
  for (let i = 0; i < Math.min(b.length - 4, 128); i++) if (b[i] === 32 && b[i + 1] === 70 && b[i + 2] === 68 && b[i + 3] === 65) { at = i; break; }
  if (at < 0) throw new Error("not a save file");
  return parseAdf(b.subarray(at));
}
function parseAdf(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u = o => v.getUint32(o, true);
  const text = (from, to) => new TextDecoder().decode(b.subarray(from, to));
  const nameCount = u(32), nameAt = u(36), names = [];
  for (let i = 0, p = nameAt + nameCount; i < nameCount; i++) { const n = b[nameAt + i]; names.push(text(p, p + n)); p += n + 1; }
  const types = new Map();
  for (let i = 0, p = u(20); i < u(16); i++) {
    const t = { kind: u(p), size: u(p + 4), elem: u(p + 28), len: u(p + 32), fields: [] }, id = u(p + 12), n = u(p + 36);
    p += 40;
    if (t.kind === 1) for (let k = 0; k < n; k++, p += 32) t.fields.push([names[u(p)], u(p + 8), u(p + 16) & 0xFFFFFF, u(p + 16) >>> 24]);
    else if (t.kind === 8) p += 12 * n;
    types.set(id, t);
  }
  const result = {};
  for (let i = 0; i < u(8); i++) {
    const e = u(12) + i * 24, base = u(e + 8);
    const prim = (pos, id) => { const x = v[PRIM[id][0]](base + pos, true); return typeof x === "bigint" ? Number(x) : x; };
    const read = (pos, id, bit) => {
      if (PRIM[id]) return prim(pos, id);
      if (id === STR) { const s = base + u(base + pos); let q = s; while (b[q]) q++; return text(s, q); }
      const t = types.get(id);
      if (!t) return null;
      if (t.kind === 1) { const o = {}; for (const [n, f, off, bt] of t.fields) o[n] = read(pos + off, f, bt); return o; }
      if (t.kind === 3 || t.kind === 4) {
        const from = t.kind === 3 ? u(base + pos) : pos, n = t.kind === 3 ? u(base + pos + 8) : t.len;
        const step = PRIM[t.elem] ? PRIM[t.elem][1] : (types.get(t.elem)?.size ?? 8);
        return Array.from({ length: n }, (_, k) => read(from + k * step, t.elem, 0));
      }
      if (t.kind === 7) return (b[base + pos + (bit >> 3)] >> (bit & 7)) & 1;
      return t.size === 4 || t.kind === 8 ? u(base + pos) : null;
    };
    result[names[u(e + 16)]] = read(0, u(e + 4), 0);
  }
  return Object.values(result)[0];
}


// The game's name hash (Jenkins lookup3). The trophy lodge file identifies
// animals by the hash of their key, e.g. "whitetail_deer".
function hash32(s) {
  const d = new TextEncoder().encode(s), rot = (x, k) => (x << k) | (x >>> (32 - k));
  let n = d.length, p = 0, a, b, c; a = b = c = (0xDEADBEEF + n) | 0;
  const w = i => (d[i] | 0) | (d[i + 1] | 0) << 8 | (d[i + 2] | 0) << 16 | (d[i + 3] | 0) << 24;
  while (n > 12) {
    a = (a + w(p)) | 0; b = (b + w(p + 4)) | 0; c = (c + w(p + 8)) | 0;
    a = (a - c) | 0; a ^= rot(c, 4); c = (c + b) | 0;   b = (b - a) | 0; b ^= rot(a, 6); a = (a + c) | 0;
    c = (c - b) | 0; c ^= rot(b, 8); b = (b + a) | 0;   a = (a - c) | 0; a ^= rot(c, 16); c = (c + b) | 0;
    b = (b - a) | 0; b ^= rot(a, 19); a = (a + c) | 0;  c = (c - b) | 0; c ^= rot(b, 4); b = (b + a) | 0;
    p += 12; n -= 12;
  }
  if (n) {
    a = (a + w(p)) | 0; b = (b + w(p + 4)) | 0; c = (c + w(p + 8)) | 0;
    c ^= b; c = (c - rot(b, 14)) | 0; a ^= c; a = (a - rot(c, 11)) | 0; b ^= a; b = (b - rot(a, 25)) | 0;
    c ^= b; c = (c - rot(b, 16)) | 0; a ^= c; a = (a - rot(c, 4)) | 0;  b ^= a; b = (b - rot(a, 14)) | 0;
    c ^= b; c = (c - rot(b, 24)) | 0;
  }
  return c >>> 0;
}
const BY_ID = {};
for (const [key, s] of Object.entries(SPECIES)) { if (s.id) BY_ID[s.id] = key; BY_ID[hash32(key)] = key; }
