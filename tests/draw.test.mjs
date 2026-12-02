import { test } from "node:test";
import assert from "node:assert/strict";
import { Model } from "../app/js/ops.js";
import { floodFill, dilate, encodeRuns, decodeRuns, runsContain } from "../app/js/fill.js";
import { shapeOutline, distToPolyline, hitItem, MODEL_W, MODEL_H } from "../app/js/geom.js";

const ids = (m) => m.visible().map((i) => i.id);

// ---------- operation model ----------
test("strokes collect points; pts on visible stroke is an append", () => {
  const m = new Model();
  assert.equal(m.apply({ type: "start", id: "a", tool: "brush", c: "#000", w: 0.01 }).kind, "add");
  const r = m.apply({ type: "pts", id: "a", p: [0.1, 0.1, 0.2, 0.2] });
  assert.equal(r.kind, "append");
  assert.equal(r.from, 0);
  assert.deepEqual(m.get("a").pts, [[0.1, 0.1], [0.2, 0.2]]);
  assert.equal(m.apply({ type: "pts", id: "a", p: [0.3, 0.3] }).from, 2);
  assert.equal(m.apply({ type: "pts", id: "nope", p: [0.3, 0.3] }).kind, "none");
});

test("old start messages without tool default to brush", () => {
  const m = new Model();
  m.apply({ type: "start", id: "a", c: "#000", w: 0.01 });
  assert.equal(m.get("a").tool, "brush");
});

test("undo hides an item, undo of a delete brings it back", () => {
  const m = new Model();
  m.apply({ type: "start", id: "a", tool: "brush", c: "#000", w: 0.01 });
  m.apply({ type: "shape", id: "b", shape: "rect", c: "#f00", w: 0.01, a: [0.1, 0.1, 0.3, 0.3] });
  assert.deepEqual(ids(m), ["a", "b"]);
  assert.equal(m.apply({ type: "undo", target: "b" }).kind, "rebuild");
  assert.deepEqual(ids(m), ["a"]);
  m.apply({ type: "del", id: "d1", target: "a" });
  assert.deepEqual(ids(m), []);
  m.apply({ type: "undo", target: "d1" });
  assert.deepEqual(ids(m), ["a"]);
  assert.ok(m.isUndone("b"));
});

test("clear hides earlier items, undo of clear restores them; background survives clear", () => {
  const m = new Model("#ffffff");
  m.apply({ type: "start", id: "a", tool: "brush", c: "#000", w: 0.01 });
  assert.equal(m.apply({ type: "bg", id: "g1", c: "#ffeeaa" }).kind, "bg");
  m.apply({ type: "clear", id: "c1" });
  m.apply({ type: "start", id: "b", tool: "brush", c: "#000", w: 0.01 });
  assert.deepEqual(ids(m), ["b"]);
  assert.equal(m.bg, "#ffeeaa");
  m.apply({ type: "undo", target: "c1" });
  assert.deepEqual(ids(m), ["a", "b"]);
  assert.equal(m.apply({ type: "undo", target: "g1" }).kind, "bg");
  assert.equal(m.bg, "#ffffff");
});

test("pts for a hidden stroke is not drawn incrementally", () => {
  const m = new Model();
  m.apply({ type: "start", id: "a", tool: "brush", c: "#000", w: 0.01 });
  m.apply({ type: "undo", target: "a" });
  assert.equal(m.apply({ type: "pts", id: "a", p: [0.1, 0.1] }).kind, "none");
});

// ---------- fill ----------
function canvas(w, h, wallX) { // white image with a black vertical wall at column wallX
  const a = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) { const i = (y * w + wallX) * 4; a[i] = a[i + 1] = a[i + 2] = 0; }
  return a;
}

test("flood fill stops at a wall", () => {
  const w = 10, h = 4, img = canvas(w, h, 4);
  const m = floodFill(img, w, h, 1, 1);
  assert.equal(m.reduce((s, v) => s + v, 0), 4 * 4);   // columns 0..3, all rows
  assert.equal(m[0 * w + 4], 0);
  assert.equal(m[0 * w + 5], 0);
});

test("flood fill on the wall itself fills just the wall", () => {
  const w = 10, h = 4;
  const m = floodFill(canvas(w, h, 4), w, h, 4, 0);
  assert.equal(m.reduce((s, v) => s + v, 0), 4);
});

test("dilate grows the mask by one pixel (covers anti-aliased edges)", () => {
  const w = 5, h = 5, m = new Uint8Array(w * h);
  m[2 * w + 2] = 1;
  const d = dilate(m, w, h);
  assert.equal(d.reduce((s, v) => s + v, 0), 5);
  assert.equal(d[1 * w + 2], 1);
  assert.equal(d[1 * w + 1], 0);
});

test("runs encode/decode round trip and lookup", () => {
  const w = 10, h = 3, m = new Uint8Array(w * h);
  for (const x of [1, 2, 3, 7]) m[0 * w + x] = 1;
  m[2 * w + 9] = 1;
  const s = encodeRuns(m, w, h);
  assert.equal(typeof s, "string");
  const runs = decodeRuns(s);
  assert.deepEqual(runs, [[0, 1, 3], [0, 7, 1], [2, 9, 1]]);
  assert.ok(runsContain(runs, 2, 0));
  assert.ok(!runsContain(runs, 4, 0));
  assert.ok(runsContain(runs, 9, 2));
  assert.ok(!runsContain(runs, 9, 1));
  assert.deepEqual(decodeRuns(""), []);
});

// ---------- shapes and hit test ----------
test("shape outlines", () => {
  assert.deepEqual(shapeOutline("line", [0.1, 0.2, 0.3, 0.4]), [[0.1, 0.2], [0.3, 0.4]]);
  const r = shapeOutline("rect", [0.1, 0.1, 0.3, 0.2]);
  assert.equal(r.length, 5);
  assert.deepEqual(r[0], r[4]);
  const t = shapeOutline("tri", [0.1, 0.1, 0.3, 0.3]);
  assert.deepEqual(t[0], [0.2, 0.1]);                  // apex top centre
  const e = shapeOutline("ellipse", [0, 0, 1, 1]);
  assert.ok(e.length > 30);
  assert.ok(e.every(([x, y]) => Math.abs(Math.hypot(x - 0.5, y - 0.5) - 0.5) < 1e-9));
});

test("distance to a polyline in model pixels", () => {
  assert.equal(distToPolyline(5, 5, [[0, 0], [10, 0]]), 5);
  assert.equal(distToPolyline(-3, 4, [[0, 0], [10, 0]]), 5);
  assert.equal(distToPolyline(1, 1, [[1, 1]]), 0);
});

test("hit test: stroke, shape outline, fill area", () => {
  const stroke = { type: "stroke", tool: "brush", w: 0.01, pts: [[0.1, 0.5], [0.9, 0.5]] };
  assert.ok(hitItem(stroke, 0.5, 0.5 + 5 / MODEL_H, 4));
  assert.ok(!hitItem(stroke, 0.5, 0.6, 4));
  assert.ok(!hitItem({ ...stroke, tool: "erase" }, 0.5, 0.5, 4));   // eraser strokes are not "things"
  const rect = { type: "shape", shape: "rect", w: 0.005, a: [0.2, 0.2, 0.4, 0.4] };
  assert.ok(hitItem(rect, 0.2, 0.3, 4));
  assert.ok(!hitItem(rect, 0.3, 0.3, 4));                           // inside, not on the line
  const fill = { type: "fill", runs: [[450, 700, 200]] };
  assert.ok(hitItem(fill, 750 / MODEL_W, 450 / MODEL_H, 0));
  assert.ok(!hitItem(fill, 750 / MODEL_W, 451 / MODEL_H, 0));
});
