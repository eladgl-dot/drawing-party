// Round 9 – unit tests: MP4 fix (3 s video bug), twist bag, new twists' pure parts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defragment, isFragmented } from "../app/js/mp4fix.js";

const frag = new Uint8Array(readFileSync(new URL("./fixtures/chrome-fragmented.mp4", import.meta.url)));

function tops(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = [];
  for (let o = 0; o + 8 <= u8.length;) { const n = dv.getUint32(o); out.push({ t: String.fromCharCode(...u8.subarray(o + 4, o + 8)), o, n }); if (n < 8) break; o += n; }
  return out;
}
function findDeep(u8, type) {                       // first box of this type anywhere (simple byte search on the type)
  for (let i = 4; i < u8.length - 4; i++) if (String.fromCharCode(u8[i], u8[i + 1], u8[i + 2], u8[i + 3]) === type) return i - 4;
  return -1;
}

test("mp4fix: Chrome's recording is fragmented (the 3 s bug)", () => {
  assert.equal(isFragmented(frag), true);
  assert.equal(tops(frag).filter((b) => b.t === "moof").length, 3);
});

test("mp4fix: the fixed file is one plain MP4 with every frame and the full length", () => {
  const out = defragment(frag);
  const t = tops(out);
  assert.deepEqual(t.map((b) => b.t), ["ftyp", "moov", "mdat"]);
  assert.equal(isFragmented(out), false);
  assert.ok(t.every((b) => b.o + b.n <= out.length) && t.at(-1).o + t.at(-1).n === out.length, "box sizes add up");
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  // 101 + 101 + 62 frames
  const stsz = findDeep(out, "stsz");
  assert.equal(dv.getUint32(stsz + 16), 264);
  // length: mvhd duration / timescale ≈ 8.8 s
  const mvhd = findDeep(out, "mvhd"), v = out[mvhd + 8];
  const ts = dv.getUint32(mvhd + 12 + (v ? 16 : 8)), dur = v ? Number(dv.getBigUint64(mvhd + 12 + 20)) : dv.getUint32(mvhd + 12 + 12);
  assert.ok(dur / ts > 8.5 && dur / ts < 9.2, `length ${dur / ts}`);
  // the frame bytes are all there, in order: mdat holds exactly the old mdats' payloads
  const oldData = tops(frag).filter((b) => b.t === "mdat").map((b) => frag.subarray(b.o + 8, b.o + b.n));
  const joined = new Uint8Array(oldData.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of oldData) { joined.set(x, o); o += x.length; }
  const mdat = t.at(-1);
  assert.deepEqual(out.subarray(mdat.o + 8, mdat.o + mdat.n), joined);
  // the chunk offset points at the first frame
  const stco = findDeep(out, "stco");
  assert.equal(dv.getUint32(stco + 16), mdat.o + 8);
  // no mvex left (players would expect fragments)
  assert.equal(findDeep(out, "mvex"), -1);
});

test("mp4fix: a plain file comes back unchanged", () => {
  const plain = defragment(frag);
  assert.equal(defragment(plain), plain);
});

import { loadSetup, TEAM_LOGOS, PLAYER_ICONS, defaultSetup } from "../app/js/setup.js";
test("logos: team logos are never player icons; 18 player icons", () => {
  assert.equal(PLAYER_ICONS.length, 18);
  assert.equal(new Set(PLAYER_ICONS).size, 18);
  assert.ok(TEAM_LOGOS.every((l) => !PLAYER_ICONS.includes(l)));
  assert.ok(defaultSetup().teams.every((t) => TEAM_LOGOS.includes(t.logo)));
});
test("logos: an old animal team logo becomes the first free team logo, no two teams share one", () => {
  const raw = JSON.stringify({ v: 2, players: [], teams: [
    { id: "t1", name: "א", color: "#ff5a5f", logo: "🦁", players: [] },
    { id: "t2", name: "ב", color: "#2d9cff", logo: "🔥", players: [] },
    { id: "t3", name: "ג", color: "#22b573", logo: "🦄", players: [] }] });
  const s = loadSetup(raw);
  assert.equal(s.teams[1].logo, "🔥");
  assert.ok(s.teams.every((t) => TEAM_LOGOS.includes(t.logo)));
  assert.equal(new Set(s.teams.map((t) => t.logo)).size, 3);
});

import { TWISTS } from "../app/js/setup.js";
import { nextFromBag, puzzleLayout, puzzleSwap, PUZZLE, inkAfter, inkRefill, slipPoints, SLIP, pickPiece, workId, workAt, seeded } from "../app/js/twists.js";
import { Model, rainTarget } from "../app/js/ops.js";
import { dripBox } from "../app/js/smear.js";

test("twists: 18 in all, the 5 new ones listed", () => {
  assert.equal(TWISTS.length, 18);
  for (const id of ["cloudy", "puzzle", "inkLimit", "construction", "slippery"]) assert.ok(TWISTS.some((t) => t.id === id), id);
});

test("bag: every ticked twist once before any repeats; never twice in a row", () => {
  const enabled = Object.fromEntries(TWISTS.map((t) => [t.id, true]));
  const r = seeded(7);
  let bag = [], prev = null;
  const seen = [];
  for (let i = 0; i < TWISTS.length * 3; i++) { const n = nextFromBag(enabled, bag, prev, r); assert.notEqual(n.id, prev); seen.push(n.id); bag = n.bag; prev = n.id; }
  for (let k = 0; k < 3; k++) assert.equal(new Set(seen.slice(k * 18, k * 18 + 18)).size, 18, `round ${k}`);
});
test("bag: only ticked twists; one ticked → always it; none → null", () => {
  assert.equal(nextFromBag({ puzzle: true }, [], "puzzle").id, "puzzle");
  assert.equal(nextFromBag({}, [], null).id, null);
  const en = { puzzle: true, cloudy: true };
  assert.ok(["puzzle", "cloudy"].includes(nextFromBag(en, ["wiper"], null).id));
});

test("puzzle: a shuffled 3×3 with 3 tiles turned; the same seed gives the same layout; one swap moves two cells", () => {
  const a = puzzleLayout("abc"), b = puzzleLayout("abc");
  assert.deepEqual(a, b);
  assert.equal(a.length, 9);
  assert.deepEqual(a.map((c) => c.tile).sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(a.filter((c, i) => c.tile === i).length <= 1, "at most one piece starts at home");
  assert.equal(a.filter((c) => c.rot).length, PUZZLE.turned);
  const s = puzzleSwap("abc", 1);
  assert.equal(s.length, 2);
  const after = puzzleLayout("abc", 1);
  assert.deepEqual(after[s[0]], a[s[1]]);
});

test("limited ink: a line across the page uses a third; refills in 4 s", () => {
  assert.ok(Math.abs(inkAfter(1, [0, 0.5], [1, 0.5]) - 2 / 3) < 1e-9);
  assert.equal(inkAfter(0.1, [0, 0], [1, 1]), 0);
  assert.equal(inkRefill(0, 2000), 0.5);
  assert.equal(inkRefill(0.9, 4000), 1);
});

test("slippery: the line slides on in the same direction, slowing down, never too far", () => {
  const p = slipPoints([0.5, 0.5], [0.001, 0]);
  assert.equal(p.length, SLIP.steps);
  assert.ok(p.every((q, i) => q[0] > 0.5 && (i === 0 || q[0] >= p[i - 1][0]) && q[1] === 0.5));
  const steps = p.map((q, i) => q[0] - (i ? p[i - 1][0] : 0.5));
  assert.ok(steps[0] > steps.at(-1), "slows down");
  assert.ok(p.at(-1)[0] - 0.5 <= SLIP.max + 1e-9);
  assert.deepEqual(slipPoints([0.5, 0.5], [0, 0]), []);
});

test("construction: a piece about 5% long along a stroke; the worker id carries its place", () => {
  const stroke = { type: "stroke", tool: "brush", w: 0.01, pts: [[0.1, 0.5], [0.3, 0.5], [0.6, 0.5]] };
  const p = pickPiece([stroke], seeded(3));
  assert.ok(p && p.pts.length >= 2 && p.w > stroke.w);
  const len = p.pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p.pts[i][0], q[1] - p.pts[i][1]), 0);
  assert.ok(Math.abs(len - 0.05) < 1e-6, String(len));
  assert.equal(pickPiece([{ ...stroke, tool: "erase" }]), null);
  const id = workId(0.25, 0.75, "x1");
  assert.ok(id.length <= 40);
  assert.deepEqual(workAt(id).map((v) => Math.round(v * 100)), [25, 75]);
  assert.equal(workAt("abc"), null);
});

test("cloudy: a raindrop is a short del target the model keeps as an effect, in order", () => {
  const t = rainTarget(0.12345, 0.5);
  assert.ok(t.length <= 40);
  const m = new Model();
  m.apply({ type: "start", id: "s1", tool: "brush", c: "#000000", w: 0.01 });
  m.apply({ type: "pts", id: "s1", p: [0.1, 0.1, 0.2, 0.2] });
  const r = m.apply({ type: "del", id: "d1", target: t });
  assert.equal(r.kind, "drip");
  assert.deepEqual(m.layers().map((x) => x.type), ["stroke", "rain"]);
  assert.equal(m.visible().length, 1);
  assert.equal(m.apply({ type: "del", id: "d2", target: "*rain:7,7" }).kind, "none");
});

test("cloudy: a drop on ink makes it run down; a drop on the background changes nothing", () => {
  const w = 26, h = 130, ink = new Uint8ClampedArray(w * h * 4);
  for (let y = 4; y < 10; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; ink[i + 3] = 255; }   // a black line near the top
  dripBox(ink, w, h);
  const below = (d) => { let n = 0; for (let y = 20; y < h; y++) { const i = (y * w + 13) * 4; if (d[i + 3] > 10) n++; } return n; };
  assert.ok(below(ink) > 20, "ink ran down under the middle of the drop: " + below(ink));
  const empty = new Uint8ClampedArray(w * h * 4);
  dripBox(empty, w, h);
  assert.ok(empty.every((v) => v === 0));
});
