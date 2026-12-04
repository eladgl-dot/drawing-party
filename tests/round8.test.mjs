// Round 8 logic: give up, golden word, Crazy Mode bonus time, team logo + colour, TV dark by default,
// the Wiper twist (smear + timing + op), gallery list helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newTurn, guessed, skip, giveUp, turnDone, finishTurn, currentWord, goldenTurns, buildTurns, turnSeconds, cheersFor } from "../app/js/game.js";
import { defaultSetup, loadSetup, setTeamLook, setTeamCount, TEAM_COLORS, TEAM_LOGOS, TWISTS } from "../app/js/setup.js";
import { nextWipeDelay, twistTools, WIPE_MS } from "../app/js/twists.js";
import { smearStrip, newCarry } from "../app/js/smear.js";
import { Model, WIPE } from "../app/js/ops.js";
import { addEntries, byGame, clipUrl, MAX_GALLERY } from "../app/js/gallery.js";

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---------- give up ----------
test("give up: one word → the turn is over, nothing scored", () => {
  const t = giveUp(newTurn([{ w: "א" }]));
  assert.equal(t.words[0].status, "gaveup");
  assert.ok(turnDone(t));
  assert.equal(finishTurn(t).points, 0);
  assert.equal(finishTurn(t).words[0].status, "missed");
});
test("give up: several words → only this word, then the next one; it never comes back", () => {
  let t = newTurn([{ w: "א" }, { w: "ב" }, { w: "ג" }]);
  t = giveUp(t);
  assert.equal(currentWord(t).w, "ב");
  assert.ok(!turnDone(t));
  t = skip(t);                                     // ב skipped → ג
  assert.equal(currentWord(t).w, "ג");
  t = skip(t);                                     // back round: ב again, never the given-up א
  assert.equal(currentWord(t).w, "ב");
  t = guessed(t);
  assert.equal(currentWord(t).w, "ג");
  t = giveUp(t);                                   // last open word given up → turn over
  assert.ok(turnDone(t));
  const r = finishTurn(t);
  assert.equal(r.points, 1);
  assert.deepEqual(r.words.map((x) => x.status), ["missed", "guessed", "missed"]);
});

// ---------- golden word ----------
test("golden: a golden word counts double; cheers use words guessed, not points", () => {
  let t = newTurn([{ w: "א", gold: true }, { w: "ב" }]);
  t = guessed(guessed(t));
  const r = finishTurn(t);
  assert.equal(r.points, 3);
  assert.equal(r.hits, 2);
  assert.ok(cheersFor(r.hits, 2));
  assert.equal(finishTurn(guessed(newTurn([{ w: "א", gold: true }]))).points, 2);
});
test("golden turns: exactly one per playing team, on that team's own turn", () => {
  const s = { cycles: 2, teams: [{ id: "t1", players: ["a", "b"] }, { id: "t2", players: ["c"] }, { id: "t3", players: ["d"] }] };
  const turns = buildTurns(s);
  for (let seed = 1; seed < 30; seed++) {
    const g = goldenTurns(turns, seeded(seed));
    assert.equal(g.length, 3);
    assert.deepEqual(g.map((i) => turns[i].teamId).sort(), ["t1", "t2", "t3"]);
  }
});

// ---------- Crazy Mode: +30 s ----------
test("turn seconds: Crazy Mode bonus is added once per turn", () => {
  assert.equal(turnSeconds(45, 1, 30), 75);
  assert.equal(turnSeconds(45, 3, 30), 165);
  assert.equal(turnSeconds(45, 1), 45);
});

// ---------- setup: golden toggle, TV dark, team logo + colour ----------
test("defaults: golden word on, TV dark, every team has a logo", () => {
  const s = defaultSetup();
  assert.equal(s.settings.golden, true);
  assert.equal(s.settings.tvDark, true);
  assert.ok(s.teams.every((t) => TEAM_LOGOS.includes(t.logo)));
});
test("old saved setups (v1) switch the TV to dark once; new ones keep the owner's choice", () => {
  const v1 = loadSetup(JSON.stringify({ v: 1, settings: { tvDark: false, golden: false } }));
  assert.equal(v1.settings.tvDark, true);
  assert.equal(v1.settings.golden, false);
  const v2 = loadSetup(JSON.stringify({ v: 2, settings: { tvDark: false } }));
  assert.equal(v2.settings.tvDark, false);
});
test("team look: logo and colour; the colour brings its name; a taken colour is refused", () => {
  let s = defaultSetup();
  const blue = TEAM_COLORS.find((c) => c.color === s.teams[1].color);
  const pink = TEAM_COLORS.find((c) => !s.teams.some((t) => t.color === c.color));
  assert.equal(setTeamLook(s, "t1", { color: blue.color }), s);           // t2 has it
  s = setTeamLook(s, "t1", { color: pink.color, logo: TEAM_LOGOS[5] });
  assert.equal(s.teams[0].color, pink.color);
  assert.equal(s.teams[0].name, pink.name);
  assert.equal(s.teams[0].logo, TEAM_LOGOS[5]);
  assert.equal(setTeamLook(s, "t1", { logo: "💩" }), s);                   // not in the list
  const back = loadSetup(JSON.stringify(s));
  assert.equal(back.teams[0].logo, TEAM_LOGOS[5]);
  assert.equal(back.teams[0].color, pink.color);
});
test("adding a team never repeats a colour another team took", () => {
  let s = defaultSetup();
  const third = TEAM_COLORS.find((c) => c.color === "#22b573");           // the 3rd team's usual colour
  s = setTeamLook(s, "t1", { color: third.color });
  s = setTeamCount(s, 3);
  const colors = s.teams.map((t) => t.color);
  assert.equal(new Set(colors).size, 3);
});

// ---------- Wiper ----------
test("wiper: a twist with every tool; sweeps every 6–8 s", () => {
  assert.ok(TWISTS.some((t) => t.id === "wiper"));
  assert.equal(twistTools("wiper"), null);
  for (const r of [0, 0.5, 0.999]) { const d = nextWipeDelay(() => r); assert.ok(d >= 6000 && d <= 8000, String(d)); }
  assert.ok(WIPE_MS >= 600 && WIPE_MS <= 1500);
});
function img(W, H, paint) {                       // RGBA, transparent except the painted columns
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (const x of paint) { const i = (y * W + x) * 4; d[i] = 255; d[i + 3] = 255; }
  return d;
}
const alphaAt = (d, W, x, y = 0) => d[(y * W + x) * 4 + 3];
test("smear: paint is dragged left (right → left), nothing appears to the right", () => {
  const W = 60, H = 2, d = img(W, H, [40, 41, 42]);
  smearStrip(d, W, H, newCarry(H));
  assert.ok(alphaAt(d, W, 39) > 0 && alphaAt(d, W, 20) > 0, "trail to the left");
  assert.ok(alphaAt(d, W, 39) >= alphaAt(d, W, 20), "fades with distance");
  for (let x = 43; x < W; x++) assert.equal(alphaAt(d, W, x), 0, "right of the paint stays clean");
  assert.ok(alphaAt(d, W, 42) < 255, "the paint itself is smudged");
  assert.equal(d[(0 * W + 30) * 4 + 0], 255, "colour kept (red)");
});
test("smear: same result in one pass or in strips (tablet animates strips, TV/rebuild may do one pass)", () => {
  const W = 50, H = 3, a = img(W, H, [10, 30, 31]), b = img(W, H, [10, 30, 31]);
  smearStrip(a, W, H, newCarry(H));
  const carry = newCarry(H);
  // strips from the right: [35..50), [12..35), [0..12)
  for (const [x0, x1] of [[35, 50], [12, 35], [0, 12]]) {
    const sw = x1 - x0, part = new Uint8ClampedArray(sw * H * 4);
    for (let y = 0; y < H; y++) part.set(b.subarray((y * W + x0) * 4, (y * W + x1) * 4), y * sw * 4);
    smearStrip(part, sw, H, carry);
    for (let y = 0; y < H; y++) b.set(part.subarray(y * sw * 4, (y + 1) * sw * 4), (y * W + x0) * 4);
  }
  assert.deepEqual([...a], [...b]);
});
test("wipe op: sent as a stroke-eraser message (the database rules stay the same); cleared by clear", () => {
  const m = new Model();
  m.apply({ type: "start", id: "s1", tool: "brush", c: "#000", w: 0.01 });
  const r = m.apply({ type: "del", id: "w1", target: WIPE });
  assert.equal(r.kind, "wipe");
  assert.equal(m.visible().length, 1, "the stroke stays (it is smeared, not deleted)");
  assert.deepEqual(m.layers().map((x) => x.type), ["stroke", "wipe"]);
  m.apply({ type: "clear", id: "c1" });
  assert.deepEqual(m.layers(), []);
});

// ---------- gallery ----------
const entry = (rid, i, at) => ({ rid, cv: `${rid}t${i}w0`, w: "חתול", player: "ליב", team: "האדומים", color: "#ff5a5f", ok: true, gold: false, at });
test("gallery: keeps the newest entries, groups by game, newest game first", () => {
  let g = addEntries([], [entry("a", 0, 1), entry("a", 1, 2)]);
  g = addEntries(g, [entry("b", 0, 10)]);
  const games = byGame(g);
  assert.deepEqual(games.map((x) => x.rid), ["b", "a"]);
  assert.equal(games[1].items.length, 2);
  const many = addEntries([], Array.from({ length: MAX_GALLERY + 5 }, (_, i) => entry("c", i, i)));
  assert.equal(many.length, MAX_GALLERY);
  assert.equal(many[0].cv, "ct5w0");
});
test("gallery: clip link carries session, canvas, word and player", () => {
  const u = new URL(clipUrl("https://x.io/dp/", "abc123", entry("a", 0, 1)));
  assert.equal(u.pathname, "/dp/clip.html");
  assert.equal(u.searchParams.get("s"), "abc123");
  assert.equal(u.searchParams.get("c"), "at0w0");
  assert.equal(u.searchParams.get("w"), "חתול");
  assert.equal(u.searchParams.get("p"), "ליב");
});

test("loadSetup: a team colour must be a colour code (no markup through localStorage)", () => {
  const raw = JSON.stringify({ v: 2, players: [], teams: [{ id: "t1", name: "א", color: "red\"><img src=x onerror=alert(1)>", players: [] }, { id: "t2", name: "ב", color: "#2d9cff", players: [] }] });
  const s = loadSetup({ getItem: () => raw });
  assert.match(s.teams[0].color, /^#[0-9a-f]{6}$/i);
  assert.equal(s.teams[1].color, "#2d9cff");
});
