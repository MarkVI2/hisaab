// Minimal reader for legacy binary .xls (BIFF8 inside an OLE2 compound file), the format ICICI exports.
// Returns the first worksheet as rows of cell values (strings / numbers). No formatting, formulas give cached numbers.
// ponytail: covers what bank exports use (SST strings with CONTINUE, LABEL, NUMBER, RK, MULRK, FORMULA numbers);
// add record types here if another bank's file comes back with gaps.

const ENDOFCHAIN = 0xfffffffe;

function cfbStream(buf, wanted) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (v.getUint32(0, true) !== 0xe011cfd0) throw new Error('Not an .xls (OLE) file');
  const ssz = 1 << v.getUint16(0x1e, true), msz = 1 << v.getUint16(0x20, true), cutoff = v.getUint32(0x38, true);
  const sector = n => (n + 1) * ssz;
  // FAT sector ids: 109 in the header, the rest via the DIFAT chain
  const fatIds = [];
  for (let i = 0; i < 109; i++) { const id = v.getUint32(0x4c + i * 4, true); if (id < ENDOFCHAIN - 1) fatIds.push(id); }
  for (let d = v.getUint32(0x44, true), n = v.getUint32(0x48, true); n-- > 0 && d < ENDOFCHAIN - 1; d = v.getUint32(sector(d) + ssz - 4, true))
    for (let i = 0; i < ssz / 4 - 1; i++) { const id = v.getUint32(sector(d) + i * 4, true); if (id < ENDOFCHAIN - 1) fatIds.push(id); }
  const fat = fatIds.flatMap(id => Array.from({ length: ssz / 4 }, (_, i) => v.getUint32(sector(id) + i * 4, true)));
  const chain = (start, table) => { const out = []; for (let s = start; s < ENDOFCHAIN - 1 && out.length <= table.length; s = table[s]) out.push(s); return out; };
  const read = (start, size) => { const parts = chain(start, fat).map(s => buf.subarray(sector(s), sector(s) + ssz)); return concat(parts).subarray(0, size); };

  const dir = read(v.getUint32(0x30, true), Infinity), dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const entries = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const nameLen = dv.getUint16(o + 0x40, true);
    entries.push({ name: String.fromCharCode(...new Uint16Array(dir.slice(o, o + Math.max(0, nameLen - 2)).buffer)), type: dir[o + 0x42],
      start: dv.getUint32(o + 0x74, true), size: dv.getUint32(o + 0x78, true) });
  }
  const e = entries.find(x => x.type === 2 && wanted.includes(x.name));
  if (!e) throw new Error('No workbook stream in this .xls');
  if (e.size >= cutoff) return read(e.start, e.size);
  // small streams live in the mini stream (held by the root entry), chained through the mini FAT
  const root = entries.find(x => x.type === 5), mini = read(root.start, root.size);
  const mfatRaw = read(v.getUint32(0x3c, true), v.getUint32(0x40, true) * ssz), mv = new DataView(mfatRaw.buffer, mfatRaw.byteOffset, mfatRaw.byteLength);
  const mfat = Array.from({ length: mfatRaw.length / 4 }, (_, i) => mv.getUint32(i * 4, true));
  return concat(chain(e.start, mfat).map(s => mini.subarray(s * msz, (s + 1) * msz))).subarray(0, e.size);
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const rk = x => {
  const n = x & 2 ? x >> 2 : new DataView(new Uint32Array([0, x & 0xfffffffc]).buffer).getFloat64(0, true);
  return x & 1 ? n / 100 : n;
};

// Shared string table: strings may continue across CONTINUE records, which restart with a fresh "16-bit chars?" flag.
function readSST(segs) {
  let si = 0, p = 8; // skip total + unique counts
  const seg = () => segs[si], need = n => { if (p + n > seg().length) { si++; p = 0; } };
  const u8 = () => (need(1), seg()[p++]), u16 = () => (need(2), (p += 2), seg()[p - 2] | (seg()[p - 1] << 8));
  const u32 = () => (need(4), (p += 4), new DataView(seg().buffer, seg().byteOffset + p - 4, 4).getUint32(0, true));
  const out = [], total = new DataView(segs[0].buffer, segs[0].byteOffset + 4, 4).getUint32(0, true);
  while (out.length < total && si < segs.length) {
    const cch = u16(), flags = u8(), runs = flags & 8 ? u16() : 0, ext = flags & 4 ? u32() : 0;
    let wide = flags & 1, s = '';
    for (let i = 0; i < cch; i++) {
      if (p >= seg().length) { si++; p = 0; wide = seg()[p++] & 1; } // string carried into a CONTINUE record
      s += String.fromCharCode(wide ? seg()[p] | (seg()[p + 1] << 8) : seg()[p]);
      p += wide ? 2 : 1;
    }
    for (let skip = runs * 4 + ext; skip > 0;) { if (p >= seg().length) { si++; p = 0; } const k = Math.min(skip, seg().length - p); p += k; skip -= k; }
    out.push(s);
  }
  return out;
}

export function readXls(input) {
  const buf = input instanceof Uint8Array ? input : new Uint8Array(input);
  const wb = cfbStream(buf, ['Workbook', 'Book']), v = new DataView(wb.buffer, wb.byteOffset, wb.byteLength);
  let sst = [], sstSegs = null, inSheet = false;
  const cells = [];
  const put = (r, c, val) => ((cells[r] ??= [])[c] = val);
  for (let o = 0; o + 4 <= wb.length;) {
    const type = v.getUint16(o, true), len = v.getUint16(o + 2, true), d = o + 4;
    o = d + len;
    if (sstSegs && type !== 0x3c) { sst = readSST(sstSegs); sstSegs = null; }
    if (type === 0xfc) sstSegs = [wb.subarray(d, d + len)];
    else if (type === 0x3c && sstSegs) sstSegs.push(wb.subarray(d, d + len));
    else if (type === 0x809) inSheet = v.getUint16(d + 2, true) === 0x10; // BOF: 0x10 = worksheet
    else if (type === 0x0a && inSheet) break; // EOF of the first worksheet
    else if (!inSheet) continue;
    else if (type === 0xfd) put(v.getUint16(d, true), v.getUint16(d + 2, true), sst[v.getUint32(d + 6, true)]);
    else if (type === 0x203) put(v.getUint16(d, true), v.getUint16(d + 2, true), v.getFloat64(d + 6, true));
    else if (type === 0x27e) put(v.getUint16(d, true), v.getUint16(d + 2, true), rk(v.getUint32(d + 6, true)));
    else if (type === 0xbd) { const r = v.getUint16(d, true), c0 = v.getUint16(d + 2, true); for (let i = 0; 6 * i + 10 <= len; i++) put(r, c0 + i, rk(v.getUint32(d + 6 + 6 * i, true))); }
    else if (type === 0x204) { const n = v.getUint16(d + 6, true), wide = wb[d + 8] & 1; let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(wide ? v.getUint16(d + 9 + 2 * i, true) : wb[d + 9 + i]); put(v.getUint16(d, true), v.getUint16(d + 2, true), s); }
    else if (type === 0x06 && v.getUint16(d + 12, true) !== 0xffff) put(v.getUint16(d, true), v.getUint16(d + 2, true), v.getFloat64(d + 6, true));
  }
  return Array.from(cells, r => Array.from(r ?? [], c => c ?? ''));
}
