import { test } from "node:test";
import assert from "node:assert/strict";
import {
  turnsPerCycle, buildTurns, newRun, pickWords, newTurn, guessed, skip, back, turnDone, finishTurn,
  applyResult, runOver, standings, currentWord, turnSeconds,
} from "../app/js/game.js";

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const setupWith = (teams, cycles = 1) => ({
  cycles,
  teams: teams.map((ps, i) => ({ id: "t" + (i + 1), name: "T" + (i + 1), color: "#000", players: ps })),
  players: teams.flat().map((id) => ({ id, name: id.toUpperCase(), age: "adult" })),
});

// ---------- turn order ----------
test("teams alternate, players rotate inside a team", () => {
  const s = setupWith([["a1", "a2"], ["b1", "b2"]]);
  const t = buildTurns(s).map((x) => x.playerId);
  assert.deepEqual(t, ["a1", "b1", "a2", "b2"]);
});

test("unequal teams: same number of turns per team, smaller team repeats players", () => {
  const s = setupWith([["a1", "a2", "a3"], ["b1"]]);
  assert.equal(turnsPerCycle(s), 6);
  const t = buildTurns(s).map((x) => x.playerId);
  assert.deepEqual(t, ["a1", "b1", "a2", "b1", "a3", "b1"]);
});

test("cycles continue the rotation", () => {
  const s = setupWith([["a1", "a2", "a3"], ["b1", "b2"]], 2);
  const t = buildTurns(s);
  assert.equal(t.length, 12);
  assert.deepEqual(t.slice(6).map((x) => x.playerId), ["a1", "b2", "a2", "b1", "a3", "b2"]);
  assert.deepEqual(t.map((x) => x.teamId).slice(0, 4), ["t1", "t2", "t1", "t2"]);
});

test("new run: scores at zero for every team", () => {
  const r = newRun(setupWith([["a1"], ["b1"], ["c1"]]));
  assert.deepEqual(r.scores, { t1: 0, t2: 0, t3: 0 });
  assert.equal(r.index, 0);
  assert.equal(r.turns.length, 3);
});

// ---------- words ----------
const bank = [
  { w: "חתול", age: "k", cat: "animals" }, { w: "כלב", age: "k", cat: "animals" },
  { w: "תפוח", age: "k", cat: "food" }, { w: "בננה", age: "k", cat: "food" },
  { w: "פיל", age: "adult", cat: "animals" }, { w: "מחשב", age: "adult", cat: "objects" },
];

test("words: from the age group and categories, never a used one", () => {
  const r = pickWords(bank, { age: "k", categories: ["animals"], used: ["חתול"], count: 1, rand: seeded(3) });
  assert.deepEqual(r.words.map((x) => x.w), ["כלב"]);
  assert.equal(r.widened, "none");
});

test("words: no repeats inside one turn", () => {
  const r = pickWords(bank, { age: "k", categories: ["animals", "food"], used: [], count: 4, rand: seeded(5) });
  assert.equal(new Set(r.words.map((x) => x.w)).size, 4);
  assert.ok(r.words.every((x) => x.cat));
});

test("words: widen categories first, then reuse used words", () => {
  let r = pickWords(bank, { age: "k", categories: ["animals"], used: ["חתול", "כלב"], count: 1, rand: seeded(1) });
  assert.equal(r.widened, "categories");
  assert.ok(["תפוח", "בננה"].includes(r.words[0].w));
  r = pickWords(bank, { age: "k", categories: ["animals"], used: ["חתול", "כלב", "תפוח", "בננה"], count: 2, rand: seeded(1) });
  assert.equal(r.widened, "reused");
  assert.equal(r.words.length, 2);
});

// ---------- one turn ----------
test("multi-word turn: guessed, skip, back, results", () => {
  let t = newTurn([{ w: "א", cat: "x" }, { w: "ב", cat: "x" }, { w: "ג", cat: "x" }]);
  assert.equal(currentWord(t).w, "א");
  t = skip(t);                               // א skipped → ב
  assert.equal(currentWord(t).w, "ב");
  assert.equal(t.words[0].status, "skipped");
  t = guessed(t);                            // ב guessed → ג
  assert.equal(currentWord(t).w, "ג");
  t = back(t);                               // back skips the guessed ב → א
  assert.equal(currentWord(t).w, "א");
  t = guessed(t);                            // א guessed → ג (next not guessed)
  assert.equal(currentWord(t).w, "ג");
  assert.equal(turnDone(t), false);
  const res = finishTurn(t);                 // time out: ג missed
  assert.deepEqual(res.words.map((x) => x.status), ["guessed", "guessed", "missed"]);
  assert.equal(res.points, 2);
});

test("turn is done when every word is guessed; skip/back with one word left stay put", () => {
  let t = newTurn([{ w: "א" }, { w: "ב" }]);
  t = guessed(t);
  assert.equal(currentWord(t).w, "ב");
  assert.equal(skip(t).cur, t.cur);
  assert.equal(back(t).cur, t.cur);
  t = guessed(t);
  assert.equal(turnDone(t), true);
  assert.equal(finishTurn(t).points, 2);
});

test("single word: miss gives 0 points", () => {
  assert.equal(finishTurn(newTurn([{ w: "א" }])).points, 0);
});

// ---------- run ----------
test("results add to the drawer's team; run ends after the last turn; standings and ties", () => {
  let r = newRun(setupWith([["a1"], ["b1"]]));
  r = applyResult(r, { points: 2, words: [] });          // t1
  assert.equal(runOver(r), false);
  r = applyResult(r, { points: 2, words: [] });          // t2
  assert.equal(runOver(r), true);
  assert.deepEqual(r.scores, { t1: 2, t2: 2 });
  const st = standings(r);
  assert.equal(st.winners.length, 2);                    // tie
  r = { ...r, scores: { t1: 3, t2: 2 } };
  assert.deepEqual(standings(r).winners, ["t1"]);
  assert.deepEqual(standings(r).order.map((x) => x.teamId), ["t1", "t2"]);
  assert.equal(r.history.length, 2);
});

test("turn time: seconds per word × number of words", () => {
  assert.equal(turnSeconds(30, 1), 30);
  assert.equal(turnSeconds(30, 3), 90);          // owner: 30 s for an adult, 3 words → 1:30
  assert.equal(turnSeconds(undefined, 2), 120);  // missing age time → 60 s per word
  assert.equal(turnSeconds(45, 0), 45);          // at least one word
});
