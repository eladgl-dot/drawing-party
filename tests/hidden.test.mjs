// Words hidden on this device (⚙️ → 📚 כל המילים): the game skips them, but a level never runs dry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleBank, wordPool, emptyLevels } from "../app/js/hidden.js";

const bank = [
  { w: "כלב", age: "k", cat: "animals" }, { w: "חתול", age: "k", cat: "animals" },
  { w: "שעיר לעזאזל", age: "vhard", cat: "animals" }, { w: "מס הכנסה", age: "vhard", cat: "places" },
];

test("visibleBank drops hidden words", () => {
  assert.deepEqual(visibleBank(bank, new Set(["כלב"])).map((x) => x.w), ["חתול", "שעיר לעזאזל", "מס הכנסה"]);
  assert.equal(visibleBank(bank, new Set()), bank);
});

test("wordPool: hidden words left out while the level still has words", () => {
  const r = wordPool(bank, "k", new Set(["כלב"]));
  assert.equal(r.allHidden, false);
  assert.ok(!r.pool.some((x) => x.w === "כלב"));
});

test("wordPool: every word of the level hidden → the whole level comes back", () => {
  const r = wordPool(bank, "vhard", new Set(["שעיר לעזאזל", "מס הכנסה"]));
  assert.equal(r.allHidden, true);
  assert.equal(r.pool.filter((x) => x.age === "vhard").length, 2);
});

test("wordPool: a level with no words at all is not 'all hidden'", () => {
  assert.equal(wordPool(bank, "teen", new Set(["כלב"])).allHidden, false);
});

test("emptyLevels names the levels with every word hidden", () => {
  assert.deepEqual(emptyLevels(bank, ["k", "vhard", "teen"], new Set(["כלב", "חתול", "מס הכנסה"])), ["k"]);
  assert.deepEqual(emptyLevels(bank, ["k", "vhard"], new Set()), []);
});
