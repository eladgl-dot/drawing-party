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

// Round 12: the very hard words left their lists for "קשה ממש" (vhard) – most came from מבוגרים, so it is smaller now.
const MIN_WORDS = { adult: 300, vhard: 300 };
test("words.json: about 400 per age group (owner answer 31B; adult and vhard 300+) and 20 per age and category", () => {
  for (const a of AGES) {
    const mine = bank.filter((x) => x.age === a.id);
    assert.ok(mine.length >= (MIN_WORDS[a.id] || 380), `${a.id}: ${mine.length}`);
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

// Round 7: the owner found foreign and obscure words (e.g. קרלינג) and far too hard words for young kids.
test("words.json: none of the foreign or obscure words from the old lists", () => {
  const banned = ["קרלינג", "בייסבול", "קריקט", "פוטבול אמריקאי", "סקווש", "פומה", "ברדלס", "יאק", "ניבתן", "שרקן", "אלפקה",
    "איגואנה", "טירנוזאורוס", "ראביולי", "פומלה", "אוקאפי", "טפיר", "ארמדיל", "נרוול", "קזואר", "שפמנון", "אנשובי", "לוויתן גבן"];
  const words = new Set(bank.map((x) => x.w));
  assert.deepEqual(banned.filter((w) => words.has(w)), []);
});

test("words.json: kindergarten and grades 1–2 words are short (at most 3 words, like פרת משה רבנו)", () => {
  for (const x of bank.filter((b) => b.age === "k" || b.age === "g12")) assert.ok(x.w.split(" ").length <= 3, x.w);
});

// Round 12 (owner 1A): very hard words live only in "קשה ממש".
test("buildBank: a word in the vhard list leaves its old list", () => {
  const { words } = buildBank({ teen: [{ w: "תחנת אוטובוס", cat: "places" }, { w: "שעיר לעזאזל", cat: "animals" }], vhard: [{ w: "שעיר לעזאזל", cat: "animals" }] });
  assert.deepEqual(words.map((x) => x.age + ":" + x.w), ["teen:תחנת אוטובוס", "vhard:שעיר לעזאזל"]);
});
test("words.json: the owner's example 'תחנת אוטובוס מלאה' is קשה ממש, and sayings are not in the normal levels", () => {
  const ageOf = (w) => (bank.find((x) => x.w === w) || {}).age;
  assert.equal(ageOf("תחנת אוטובוס מלאה"), "vhard");
  for (const w of ["שעיר לעזאזל", "פיל בחנות חרסינה", "ביטוח לאומי", "להתגעגע"]) assert.equal(ageOf(w), "vhard", w);
});
test("words.json: every level got its round 12 simple words", () => {
  for (const [w, age] of [["כלבלב", "k"], ["פלסטלינה", "g12"], ["כינור", "g36"], ["גיטרה חשמלית", "teen"], ["מכסחת דשא", "adult"]])
    assert.equal((bank.find((x) => x.w === w) || {}).age, age, w);
});
