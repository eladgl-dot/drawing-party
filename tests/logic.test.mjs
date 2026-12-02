import { test } from "node:test";
import assert from "node:assert/strict";
import {
  makeSessionId, isValidSessionId, getOrCreateSessionId, fitCanvas, normPoint,
  flatten, unflatten, viewerUrl, dashcastMessage, mmss,
} from "../app/js/core.js";

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}

test("session id: 8 readable chars, valid", () => {
  const id = makeSessionId();
  assert.equal(id.length, 8);
  assert.ok(isValidSessionId(id));
  assert.doesNotMatch(id, /[01lo]/);
});

test("session id validation rejects bad keys", () => {
  for (const bad of [null, "", "abc", "ABCDEFGH", "abc.defg", "abc/defg", "a".repeat(21)]) {
    assert.equal(isValidSessionId(bad), false, String(bad));
  }
});

test("getOrCreateSessionId keeps the saved id, replaces a broken one", () => {
  const s1 = memStorage({ "dp.sessionId": "k7m2qx9a" });
  assert.equal(getOrCreateSessionId(s1), "k7m2qx9a");
  const s2 = memStorage({ "dp.sessionId": "bad/id" });
  const id = getOrCreateSessionId(s2, () => 0);
  assert.equal(id, "aaaaaaaa");
  assert.equal(s2.getItem("dp.sessionId"), "aaaaaaaa");
  assert.equal(getOrCreateSessionId(s2), "aaaaaaaa"); // same device → same session
});

test("fitCanvas letterboxes a 16:10 tablet to 16:9", () => {
  const r = fitCanvas(1600, 1000);
  assert.deepEqual(r, { x: 0, y: 50, w: 1600, h: 900 });
});

test("fitCanvas pillarboxes a too-wide box", () => {
  const r = fitCanvas(2000, 900);
  assert.deepEqual(r, { x: 200, y: 0, w: 1600, h: 900 });
});

test("normPoint maps to 0..1, clamps and rounds", () => {
  const rect = { x: 0, y: 50, w: 1600, h: 900 };
  assert.deepEqual(normPoint(800, 500, rect), [0.5, 0.5]);
  assert.deepEqual(normPoint(-10, 2000, rect), [0, 1]);
  assert.deepEqual(normPoint(1, 50, rect), [0.0006, 0]);
});

test("flatten/unflatten round trip", () => {
  const pts = [[0.1, 0.2], [0.3, 0.4]];
  assert.deepEqual(flatten(pts), [0.1, 0.2, 0.3, 0.4]);
  assert.deepEqual(unflatten(flatten(pts)), pts);
  assert.deepEqual(unflatten([0.1]), []);
});

test("viewerUrl and DashCast message", () => {
  const url = viewerUrl("https://eladgl-dot.github.io/drawing-party/", "k7m2qx9a");
  assert.equal(url, "https://eladgl-dot.github.io/drawing-party/viewer.html?s=k7m2qx9a");
  assert.deepEqual(dashcastMessage(url), { url, force: false, reload: false, reload_time: 0 });
  assert.equal(dashcastMessage(url, true).force, true);
});

test("viewerUrl extras: local, since, reconnect count", () => {
  const url = viewerUrl("https://x/", "k7m2qx9a", { local: true, since: 1700000000123.7, r: 3 });
  assert.equal(url, "https://x/viewer.html?s=k7m2qx9a&local&since=1700000000123&r=3");
  assert.equal(viewerUrl("https://x/", "k7m2qx9a", { r: 0 }), "https://x/viewer.html?s=k7m2qx9a");
  assert.equal(viewerUrl("https://x/", "k7m2qx9a", { awake: true }), "https://x/viewer.html?s=k7m2qx9a&awake");
});

test("mmss countdown", () => {
  assert.equal(mmss(120000), "2:00");
  assert.equal(mmss(61001), "1:02");
  assert.equal(mmss(-5), "0:00");
});
