// Phase 6 Crazy Mode: pure twist logic (app/js/twists.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pickTwist, snapPoint, gridWalk, PIXEL, wobbleOffset, rainbowAt, shrinkFrame, clampTo, fadeAlpha, gravityDy, twistTools, shrinkProgress, boardFx,
} from "../app/js/twists.js";

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test("pickTwist: only ticked twists, never the one before", () => {
  const on = { oneLine: true, rainbow: true, shrink: false };
  for (let i = 0; i < 50; i++) {
    const t = pickTwist(on, "oneLine");
    assert.equal(t, "rainbow");
  }
  assert.ok(["oneLine", "rainbow"].includes(pickTwist(on, null, seq(0.9))));
});

test("pickTwist: one ticked twist is used every turn; none ticked → null", () => {
  assert.equal(pickTwist({ gravity: true }, "gravity"), "gravity");
  assert.equal(pickTwist({ gravity: false }, null), null);
  assert.equal(pickTwist({}, null), null);
});

test("pickTwist: unknown ids are ignored", () => {
  assert.equal(pickTwist({ nope: true, pixel: true }, null), "pixel");
});

test("snapPoint: to the centre of a square grid cell", () => {
  const [x, y] = snapPoint([0.001, 0.001]);
  assert.ok(Math.abs(x - PIXEL.cx / 2) < 1e-9 && Math.abs(y - PIXEL.cy / 2) < 1e-9);
  assert.ok(Math.abs(PIXEL.cx * 16 - PIXEL.cy * 9) < 1e-9);       // square on a 16:9 picture
  const p = snapPoint([0.5004, 0.5]);
  assert.deepEqual(snapPoint(p), p);                             // snapping twice changes nothing
});

test("gridWalk: one cell at a time, only straight steps (staircase)", () => {
  const a = snapPoint([0.1, 0.1]), b = snapPoint([0.1 + PIXEL.cx * 3, 0.1 + PIXEL.cy * 2]);
  const path = gridWalk(a, b);
  assert.deepEqual(path[path.length - 1], b);
  assert.equal(path.length, 5);                                  // 3 across + 2 down
  let prev = a;
  for (const p of path) {
    const dx = Math.round(Math.abs(p[0] - prev[0]) / PIXEL.cx), dy = Math.round(Math.abs(p[1] - prev[1]) / PIXEL.cy);
    assert.equal(dx + dy, 1);
    prev = p;
  }
  assert.deepEqual(gridWalk(a, a), []);
});

test("wobbleOffset: wave across the direction of the line, size limited", () => {
  const o1 = wobbleOffset(0, [1, 0]), o2 = wobbleOffset(0.02, [1, 0]);
  assert.equal(o1[0], 0);                                        // moving right → offset only up/down
  assert.notEqual(o1[1], o2[1]);
  for (let d = 0; d < 1; d += 0.013) assert.ok(Math.hypot(...wobbleOffset(d, [0.6, 0.8])) <= 0.02);
});

test("rainbowAt: colour and width change over time", () => {
  const a = rainbowAt(0), b = rainbowAt(400);
  assert.notEqual(a.c, b.c);
  // Firebase rules accept a colour of at most 9 characters: a plain #rrggbb always fits.
  for (let t = 0; t < 20000; t += 53) assert.match(rainbowAt(t).c, /^#[0-9a-f]{6}$/);
  for (let t = 0; t < 10000; t += 137) { const w = rainbowAt(t).w; assert.ok(w >= 0.003 && w <= 0.02, String(w)); }
});

test("shrinkFrame: full at the start, 40% at the end, centred", () => {
  assert.deepEqual(shrinkFrame(0), [0, 0, 1, 1]);
  const [x0, y0, x1, y1] = shrinkFrame(1);
  assert.ok(Math.abs(x1 - x0 - 0.4) < 1e-9 && Math.abs(y1 - y0 - 0.4) < 1e-9 && Math.abs(x0 + x1 - 1) < 1e-9);
  assert.deepEqual(shrinkFrame(5), shrinkFrame(1));
  assert.deepEqual(clampTo([0, 0.5], [0.3, 0.3, 0.7, 0.7]), [0.3, 0.5]);
});

test("fadeAlpha: fully visible, then fades out", () => {
  assert.equal(fadeAlpha(0), 1);
  assert.equal(fadeAlpha(2400), 1);
  const mid = fadeAlpha(3000);
  assert.ok(mid > 0 && mid < 1);
  assert.equal(fadeAlpha(4000), 0);
});

test("gravityDy: waits, falls faster and faster, stops at the bottom", () => {
  assert.equal(gravityDy(500, 0.5), 0);
  const a = gravityDy(2000, 0.3), b = gravityDy(3000, 0.3);
  assert.ok(a > 0 && b > a);
  assert.ok(b - a > a - gravityDy(1000, 0.3));                    // accelerating
  assert.ok(Math.abs(gravityDy(60000, 0.3) - (0.99 - 0.3)) < 1e-9); // lands with its lowest point at the bottom
  assert.equal(gravityDy(60000, 1), 0);                          // already at the bottom
});

test("twistTools: which tools the drawer may use", () => {
  assert.deepEqual(twistTools(null), null);                      // all
  assert.deepEqual(twistTools("oneLine"), ["brush"]);
  assert.deepEqual(twistTools("shapesOnly"), ["shape", "fill", "strokeErase"]);
  assert.deepEqual(twistTools("pixel"), ["brush", "erase"]);
  assert.deepEqual(twistTools("rainbow"), ["brush"]);
  assert.deepEqual(twistTools("gravity"), ["brush", "shape"]);
});

test("shrinkProgress: reads the state the tablet publishes, stands still while paused", () => {
  const on = { scr: "draw", timerOn: true, dur: 60000, ends: 130000, left: 0, twAt: 70000 };
  assert.equal(shrinkProgress(on, 100000), 0.5);
  assert.equal(shrinkProgress({ ...on, scr: "pause", left: 30000 }, 999999), 0.5);
  const off = { scr: "draw", timerOn: false, dur: 0, ends: 0, left: 0, twAt: 10000 };
  assert.equal(shrinkProgress(off, 40000), 0.5);
  assert.equal(shrinkProgress({ ...off, scr: "pause", pauseAt: 40000 }, 99999), 0.5);
  assert.ok(Number.isFinite(shrinkProgress({ scr: "draw", timerOn: false }, 5)));
});

test("boardFx: says when an item has finished moving / fading", () => {
  const low = () => 0.5, fade = boardFx("fading"), grav = boardFx("gravity");
  assert.equal(fade({}, 1000, low).done, false);
  assert.equal(fade({}, 5000, low).done, true);
  assert.equal(grav({}, 1500, low).done, false);
  assert.equal(grav({}, 60000, low).done, true);
  assert.equal(boardFx("quake"), null);
});
