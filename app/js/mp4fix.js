// Round 9 bug "the saved video is only 3 s": Chrome's MediaRecorder writes a *fragmented* MP4 (a header, then
// pieces of ~3 s). Browsers play all the pieces, but phone galleries and WhatsApp often read only the first one.
// defragment() rewrites such a file as a plain MP4: one sample table in the header and all the frames in one block.
// No DOM; unit tested in tests/round9.test.mjs with a file Chrome recorded.

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "mvex", "moof", "traf", "edts", "dinf"]);

function boxes(u8, start = 0, end = u8.length) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = [];
  for (let o = start; o + 8 <= end;) {
    let size = dv.getUint32(o), head = 8;
    const type = String.fromCharCode(u8[o + 4], u8[o + 5], u8[o + 6], u8[o + 7]);
    if (size === 1) { size = Number(dv.getBigUint64(o + 8)); head = 16; }
    else if (size === 0) size = end - o;
    if (size < head || o + size > end) break;
    const box = { type, start: o, head, size, end: o + size };
    if (CONTAINERS.has(type)) box.kids = boxes(u8, o + head, o + size);
    out.push(box);
    o += size;
  }
  return out;
}
const find = (list, type) => list && list.find((b) => b.type === type);
const path = (list, ...types) => types.reduce((l, t) => l && find(l.kids || l, t), { kids: list });

/** True when the file has fragments (moof boxes). */
export const isFragmented = (u8) => boxes(u8).some((b) => b.type === "moof");

/** Fragmented MP4 (Uint8Array) → plain MP4 (Uint8Array). A file without fragments comes back unchanged. */
export function defragment(u8) {
  const top = boxes(u8);
  const moov = find(top, "moov");
  if (!moov || !top.some((b) => b.type === "moof")) return u8;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const u32 = (o) => dv.getUint32(o), full = (b) => ({ v: u8[b.start + b.head], f: u32(b.start + b.head) & 0xffffff, o: b.start + b.head + 4 });

  // defaults per track from mvex/trex
  const trex = new Map();
  for (const t of (find(moov.kids, "mvex")?.kids || []).filter((b) => b.type === "trex")) {
    const { o } = full(t);
    trex.set(u32(o), { dur: u32(o + 8), size: u32(o + 12), flags: u32(o + 16) });
  }
  // every sample of every fragment, per track, in file order
  const tracks = new Map();                         // track_ID → [{off, size, dur, flags, cto}]
  for (const moof of top.filter((b) => b.type === "moof")) {
    for (const traf of moof.kids.filter((b) => b.type === "traf")) {
      const tfhd = find(traf.kids, "tfhd"), h = full(tfhd);
      let o = h.o;
      const id = u32(o); o += 4;
      const d = { ...(trex.get(id) || { dur: 0, size: 0, flags: 0 }) };
      let base = moof.start;                        // default-base-is-moof (Chrome), also the usual fallback
      if (h.f & 0x1) { base = Number(dv.getBigUint64(o)); o += 8; }
      if (h.f & 0x2) o += 4;
      if (h.f & 0x8) { d.dur = u32(o); o += 4; }
      if (h.f & 0x10) { d.size = u32(o); o += 4; }
      if (h.f & 0x20) { d.flags = u32(o); o += 4; }
      const list = tracks.get(id) || [];
      tracks.set(id, list);
      for (const trun of traf.kids.filter((b) => b.type === "trun")) {
        const r = full(trun);
        let p = r.o;
        const count = u32(p); p += 4;
        let off = base;
        if (r.f & 0x1) { off = base + dv.getInt32(p); p += 4; }
        let firstFlags = null;
        if (r.f & 0x4) { firstFlags = u32(p); p += 4; }
        for (let i = 0; i < count; i++) {
          const s = { dur: d.dur, size: d.size, flags: i === 0 && firstFlags !== null ? firstFlags : d.flags, cto: 0 };
          if (r.f & 0x100) { s.dur = u32(p); p += 4; }
          if (r.f & 0x200) { s.size = u32(p); p += 4; }
          if (r.f & 0x400) { s.flags = u32(p); p += 4; }
          if (r.f & 0x800) { s.cto = r.v ? dv.getInt32(p) : u32(p); p += 4; }
          s.off = off; off += s.size;
          list.push(s);
        }
      }
    }
  }

  // ---- write the new file: ftyp, moov (rebuilt sample tables, no mvex), one mdat ----
  const parts = [];
  const ftyp = find(top, "ftyp");
  if (ftyp) parts.push(u8.subarray(ftyp.start, ftyp.end));
  const be = (n, bytes = 4) => { const a = new Uint8Array(bytes); for (let i = bytes - 1; i >= 0; i--) { a[i] = n % 256; n = Math.floor(n / 256); } return a; };
  const cat = (...xs) => { const n = xs.reduce((a, x) => a + x.length, 0), out = new Uint8Array(n); let o = 0; for (const x of xs) { out.set(x, o); o += x.length; } return out; };
  const box = (type, ...body) => { const b = cat(...body); return cat(be(8 + b.length), new TextEncoder().encode(type), b); };
  const fbox = (type, v, f, ...body) => box(type, be(v, 1), be(f, 3), ...body);
  const copy = (b) => u8.slice(b.start, b.end);
  const setDur = (bytes, b, dur, afterTimescale) => {   // write a duration into a copied mvhd / tkhd / mdhd
    const v = bytes[b.head], o = b.head + 4 + afterTimescale(v);
    bytes.set(be(dur, v ? 8 : 4), o);
  };

  const mvhd = find(moov.kids, "mvhd");
  const mvTs = u32(mvhd.start + mvhd.head + 4 + (u8[mvhd.start + mvhd.head] ? 16 : 8));
  // mdat layout: the tracks one after another (one chunk per track)
  const mdatHead = 8;
  let chunkAt = 0;
  const trakOut = [], data = [];
  let movieDur = 0;
  const traks = moov.kids.filter((b) => b.type === "trak");
  const offsets = [];                                // stco values are patched once the moov size is known
  for (const trak of traks) {
    const tkhd = find(trak.kids, "tkhd");
    const id = u32(tkhd.start + tkhd.head + 4 + (u8[tkhd.start + tkhd.head] ? 16 : 8));
    const samples = tracks.get(id) || [];
    const mdhd = path(trak.kids, "mdia", "mdhd");
    const ts = u32(mdhd.start + mdhd.head + 4 + (u8[mdhd.start + mdhd.head] ? 16 : 8));
    const total = samples.reduce((a, s) => a + s.dur, 0);
    const mdur = ts ? Math.round(total / ts * mvTs) : 0;
    movieDur = Math.max(movieDur, mdur);
    // sample tables
    const stts = [];
    for (const s of samples) { const last = stts[stts.length - 1]; if (last && last[1] === s.dur) last[0]++; else stts.push([1, s.dur]); }
    const sync = samples.map((s, i) => (s.flags & 0x10000 ? 0 : i + 1)).filter(Boolean);
    const anyCto = samples.some((s) => s.cto);
    const stsdBox = path(trak.kids, "mdia", "minf", "stbl", "stsd");
    const stco = fbox("stco", 0, 0, be(samples.length ? 1 : 0), samples.length ? be(0) : new Uint8Array(0));
    const stbl = box("stbl",
      copy(stsdBox),
      fbox("stts", 0, 0, be(stts.length), ...stts.flatMap(([n, d]) => [be(n), be(d)])),
      ...(anyCto ? [fbox("ctts", 1, 0, be(samples.length), ...samples.flatMap((s) => [be(1), be(s.cto < 0 ? s.cto + 2 ** 32 : s.cto)]))] : []),
      fbox("stsc", 0, 0, be(samples.length ? 1 : 0), ...(samples.length ? [be(1), be(samples.length), be(1)] : [])),
      fbox("stsz", 0, 0, be(0), be(samples.length), ...samples.map((s) => be(s.size))),
      stco,
      ...(sync.length < samples.length ? [fbox("stss", 0, 0, be(sync.length), ...sync.map((n) => be(n)))] : []));
    const minf = path(trak.kids, "mdia", "minf");
    const minfOut = box("minf", ...minf.kids.filter((b) => b.type !== "stbl").map(copy), stbl);
    const mdia = find(trak.kids, "mdia");
    const mdhdOut = copy(mdhd);
    setDur(mdhdOut, mdhd, total, (v) => (v ? 20 : 12));
    const mdiaOut = box("mdia", ...mdia.kids.map((b) => (b.type === "mdhd" ? mdhdOut : b.type === "minf" ? minfOut : copy(b))));
    const tkhdOut = copy(tkhd);
    setDur(tkhdOut, tkhd, mdur, (v) => (v ? 24 : 16));
    const trakBytes = box("trak", ...trak.kids.filter((b) => b.type !== "edts").map((b) => (b.type === "tkhd" ? tkhdOut : b.type === "mdia" ? mdiaOut : copy(b))));
    trakOut.push(trakBytes);
    offsets.push({ trak: trakOut.length - 1, at: chunkAt, has: samples.length > 0 });
    for (const s of samples) { data.push(u8.subarray(s.off, s.off + s.size)); chunkAt += s.size; }
  }
  const mvhdOut = copy(mvhd);
  setDur(mvhdOut, mvhd, movieDur, (v) => (v ? 20 : 12));
  const moovOut = box("moov", mvhdOut, ...trakOut, ...moov.kids.filter((b) => !["mvhd", "trak", "mvex"].includes(b.type)).map(copy));
  const dataStart = (ftyp ? ftyp.size : 0) + moovOut.length + mdatHead;
  // patch each track's single stco entry: find its stco box inside the new moov
  const mb = boxes(moovOut);
  const newTraks = mb[0].kids.filter((b) => b.type === "trak");
  const mdv = new DataView(moovOut.buffer);
  offsets.forEach(({ trak, at, has }) => {
    if (!has) return;
    const stco = path(newTraks[trak].kids, "mdia", "minf", "stbl", "stco");
    mdv.setUint32(stco.start + stco.head + 8, dataStart + at);
  });
  const dataLen = data.reduce((a, x) => a + x.length, 0);
  return cat(...parts, moovOut, be(mdatHead + dataLen), new TextEncoder().encode("mdat"), ...data);
}
