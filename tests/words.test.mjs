// Phase 5 word bank: list parsing, de-duplication, and the built app/data/words.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseList, buildBank, normalizeWord } from "../tools/build_words.mjs";
import { AGES, CATEGORIES } from "../app/js/setup.js";
import { pickWords } from "../app/js/game.js";

const bank = JSON.parse(readFileSync(new URL("../app/data/words.json", import.meta.url), "utf8")).words;

test("normalizeWord: one geresh, single spaces", () => {
  assert.equal(normalizeWord("  ג'ירפה  "), "ג׳ירפה");
  assert.equal(normalizeWord("גן   שעשועים"), "גן שעשועים");
});

test("parseList: categories, commas, comments", () => {
  const r = parseList("# a comment line\n# animals\nחתול, כלב,\nדג\n# food\nתפוח");
  assert.deepEqual(r.words, [{ w: "חתול", cat: "animals" }, { w: "כלב", cat: "animals" }, { w: "דג", cat: "animals" }, { w: "תפוח", cat: "food" }]);
  assert.equal(r.problems.length, 0);
  assert.equal(parseList("חתול").problems.length, 1);            // words before any category
  assert.equal(parseList("# animals\ncat").problems.length, 1);  // not Hebrew
});

test("buildBank: a word stays only in the youngest age group", () => {
  const { words, dropped } = buildBank({ k: [{ w: "חתול", cat: "animals" }], adult: [{ w: "חתול", cat: "animals" }, { w: "דורבן", cat: "animals" }] });
  assert.deepEqual(words.map((x) => x.age + ":" + x.w), ["k:חתול", "adult:דורבן"]);
  assert.equal(dropped.length, 1);
});

test("words.json: valid ages and categories, no duplicates", () => {
  const ages = new Set(AGES.map((a) => a.id)), cats = new Set(CATEGORIES.map((c) => c.id));
  for (const x of bank) {
    assert.ok(ages.has(x.age), "age " + x.age);
    assert.ok(cats.has(x.cat), "cat " + x.cat);
    assert.ok(x.w && x.w === x.w.trim() && x.w.length <= 22, "word " + x.w);
  }
  assert.equal(new Set(bank.map((x) => x.w)).size, bank.length);
});

test("words.json: at least 450 per age group and 20 per age and category", () => {
  for (const a of AGES) {
    const mine = bank.filter((x) => x.age === a.id);
    assert.ok(mine.length >= 450, `${a.id}: ${mine.length}`);
    for (const c of CATEGORIES) {
      const n = mine.filter((x) => x.cat === c.id).length;
      assert.ok(n >= 20, `${a.id}/${c.id}: ${n}`);
    }
  }
});

test("words.json matches the lists in tools/words (rebuild after editing them)", () => {
  const lists = {};
  for (const a of AGES) lists[a.id] = parseList(readFileSync(new URL(`../tools/words/${a.id}.txt`, import.meta.url), "utf8")).words;
  assert.deepEqual(buildBank(lists).words, bank);
});

test("a whole game's worth of words without repeats (10 turns × 10 words, one category)", () => {
  for (const a of AGES) {
    let used = [];
    for (let i = 0; i < 10; i++) {
      const r = pickWords(bank, { age: a.id, categories: ["animals"], used, count: 10 });
      assert.equal(r.words.length, 10);
      used = used.concat(r.words.map((x) => x.w));
    }
    assert.equal(new Set(used).size, used.length, a.id);
  }
});
