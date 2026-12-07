// Round 14 (owner 1B): when the tablet app starts it deletes its own drawings older than a month.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canvasTime, oldCanvases, pruneGallery, MONTH_MS } from "../app/js/cleanup.js";

const DAY = 86400e3;
const now = Date.UTC(2026, 11, 7);
const id = (ms, t = 0, w = 0) => `${ms.toString(36)}t${t}w${w}`;

test("canvasTime reads the game start time from the canvas id", () => {
  assert.equal(canvasTime(id(now - 5 * DAY, 3, 1)), now - 5 * DAY);
  assert.equal(canvasTime(id(now, 12, 0)), now);
});

test("canvasTime: a game id that contains the letter t still parses", () => {
  const ms = parseInt("mit3abcd", 36);                  // base-36 times can contain "t"
  assert.equal(canvasTime("mit3abcdt2w0"), ms);
});

test("canvasTime: other canvases (free drawing, junk) have no time", () => {
  assert.equal(canvasTime("free"), null);
  assert.equal(canvasTime("abc"), null);
  assert.equal(canvasTime(""), null);
});

test("oldCanvases keeps the last month and anything without a time", () => {
  const keep1 = id(now - 29 * DAY), keep2 = id(now), old1 = id(now - 31 * DAY), old2 = id(now - 400 * DAY, 2, 1);
  assert.deepEqual(oldCanvases([keep1, old1, "free", keep2, old2], now).sort(), [old1, old2].sort());
});

test("oldCanvases: a game from the future (clock skew) is kept", () => {
  assert.deepEqual(oldCanvases([id(now + DAY)], now), []);
});

test("pruneGallery drops entries older than a month, keeps the rest in order", () => {
  const g = [{ cv: "a", at: now - 40 * DAY }, { cv: "b", at: now - 2 * DAY }, { cv: "c", at: now }, { cv: "d" }];
  assert.deepEqual(pruneGallery(g, now).map((x) => x.cv), ["b", "c", "d"]);
  assert.deepEqual(pruneGallery(undefined, now), []);
});

test("a month is 30 days", () => assert.equal(MONTH_MS, 30 * DAY));
