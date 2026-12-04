import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLAYER_ICONS, playerLabel, freeIcons, setIcon, AGES, MAX_PLAYERS, MAX_TEAMS, CATEGORIES, TWISTS, defaultSetup, addPlayer, removePlayer, setAge, cycleAge,
  setTeamCount, movePlayer, moveToNextTeam, shuffleTeams, canStart, playingTeams, resetPlayers, resetWords, resetAll,
  loadSetup, teamOf,
} from "../app/js/setup.js";

// Repeatable "random": a tiny seeded generator.
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const names = (s, team) => team.players.map((id) => s.players.find((p) => p.id === id).name);

test("defaults: 2 teams, single word, timer per age, all categories and twists on", () => {
  const s = defaultSetup();
  assert.equal(s.teams.length, 2);
  assert.equal(s.teams[0].name, "האדומים");
  assert.equal(s.mode, "single");
  assert.equal(s.settings.timer.k, 90);
  assert.equal(s.settings.timer.adult, 45);
  assert.deepEqual(s.settings.categories, CATEGORIES.map((c) => c.id));
  assert.equal(Object.keys(s.settings.twists).length, 18);           // 12 + Wiper (round 8) + 5 (round 9)
  assert.ok(Object.values(s.settings.twists).every(Boolean));
  assert.equal(s.settings.showCategory, false);
  assert.equal(s.settings.hotCold, true);
  assert.equal(AGES.length, 6);                                     // + "קשה ממש" (round 12)
  assert.equal(s.settings.timer.vhard, 60);
  assert.equal(TWISTS.length, 18);
});

test("add player: trimmed, joins the smallest team, validation", () => {
  let s = defaultSetup();
  let r = addPlayer(s, "  נועה ", "k");
  assert.equal(r.ok, true);
  s = r.setup;
  assert.equal(s.players[0].name, "נועה");
  assert.equal(teamOf(s, s.players[0].id).id, s.teams[0].id);
  s = addPlayer(s, "איתי", "g12").setup;
  assert.equal(teamOf(s, s.players[1].id).id, s.teams[1].id);   // smallest team
  assert.equal(addPlayer(s, "   ", "k").error, "empty");
  assert.equal(addPlayer(s, "נועה", "adult").error, "duplicate");
  assert.equal(addPlayer(s, "א".repeat(21), "k").error, "long");
  assert.equal(addPlayer(s, "דנה", "zzz").error, "age");
});

test("at most 20 players", () => {
  let s = defaultSetup();
  for (let i = 0; i < MAX_PLAYERS; i++) s = addPlayer(s, "p" + i, "adult").setup;
  assert.equal(addPlayer(s, "extra", "adult").error, "full");
});

test("remove player also leaves the team; setup is not mutated", () => {
  const s0 = addPlayer(defaultSetup(), "נועה", "k").setup;
  const id = s0.players[0].id;
  const s1 = removePlayer(s0, id);
  assert.equal(s1.players.length, 0);
  assert.ok(s1.teams.every((t) => !t.players.includes(id)));
  assert.equal(s0.players.length, 1);
});

test("age: set and cycle", () => {
  let s = addPlayer(defaultSetup(), "נועה", "k").setup;
  const id = s.players[0].id;
  s = setAge(s, id, "teen");
  assert.equal(s.players[0].age, "teen");
  s = cycleAge(s, id);
  assert.equal(s.players[0].age, "adult");
  s = cycleAge(s, id);
  assert.equal(s.players[0].age, "vhard");                    // round 12: קשה ממש after מבוגרים
  s = cycleAge(s, id);
  assert.equal(s.players[0].age, "k");
});

test("team count: up to 5, removed teams' players go to the smallest remaining teams", () => {
  let s = defaultSetup();
  s = setTeamCount(s, 4);
  for (let i = 0; i < 8; i++) s = addPlayer(s, "p" + i, "adult").setup;
  assert.deepEqual(s.teams.map((t) => t.players.length), [2, 2, 2, 2]);
  s = setTeamCount(s, 2);
  assert.deepEqual(s.teams.map((t) => t.players.length), [4, 4]);
  assert.equal(setTeamCount(s, 9).teams.length, MAX_TEAMS);
  assert.equal(setTeamCount(s, 1).teams.length, 2);
  assert.equal(s.teams[1].color, defaultSetup().teams[1].color);
});

test("move player to a team, and tap = next team (wraps)", () => {
  let s = setTeamCount(defaultSetup(), 3);
  s = addPlayer(s, "נועה", "k").setup;
  const id = s.players[0].id;
  s = movePlayer(s, id, s.teams[2].id);
  assert.equal(teamOf(s, id).id, s.teams[2].id);
  s = moveToNextTeam(s, id);
  assert.equal(teamOf(s, id).id, s.teams[0].id);
  assert.equal(s.teams.reduce((n, t) => n + t.players.filter((p) => p === id).length, 0), 1);
});

test("shuffle: sizes differ by at most 1 and every age group is spread", () => {
  for (const seed of [1, 7, 42, 99]) {
    let s = setTeamCount(defaultSetup(), 3);
    const ages = ["k", "k", "k", "g12", "g12", "g36", "g36", "g36", "teen", "adult", "adult", "adult", "adult"];
    ages.forEach((a, i) => { s = addPlayer(s, "p" + i, a).setup; });
    s = shuffleTeams(s, seeded(seed));
    const sizes = s.teams.map((t) => t.players.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `sizes ${sizes}`);
    for (const age of AGES.map((a) => a.id)) {
      const per = s.teams.map((t) => t.players.filter((id) => s.players.find((p) => p.id === id).age === age).length);
      assert.ok(Math.max(...per) - Math.min(...per) <= 1, `age ${age}: ${per}`);
    }
    assert.equal(sizes.reduce((a, b) => a + b, 0), ages.length);
  }
});

test("shuffle is random (different seeds can differ)", () => {
  let s = defaultSetup();
  for (let i = 0; i < 8; i++) s = addPlayer(s, "p" + i, "adult").setup;
  const a = names(shuffleTeams(s, seeded(1)), shuffleTeams(s, seeded(1)).teams[0]);
  const runs = new Set([1, 2, 3, 4, 5, 6].map((k) => { const x = shuffleTeams(s, seeded(k)); return names(x, x.teams[0]).sort().join(); }));
  assert.ok(runs.size > 1);
  assert.equal(a.length, 4);
});

test("can start: one player is enough; empty teams are left out", () => {
  let s = defaultSetup();
  assert.equal(canStart(s).ok, false);
  assert.equal(canStart(s).reason, "few");
  s = addPlayer(s, "a", "adult").setup;
  assert.equal(canStart(s).ok, true);
  assert.deepEqual(playingTeams(s).map((t) => t.players.length), [1]);
  s = addPlayer(s, "b", "adult").setup;
  assert.equal(canStart(s).ok, true);
  assert.equal(playingTeams(s).length, 2);
});

test("resets", () => {
  let s = addPlayer(defaultSetup(), "a", "adult").setup;
  s = { ...s, mode: "multi", usedWords: ["חתול"], gallery: [{ id: 1 }] };
  const p = resetPlayers(s);
  assert.equal(p.players.length, 0);
  assert.ok(p.teams.every((t) => t.players.length === 0));
  assert.equal(p.mode, "multi");
  assert.deepEqual(p.usedWords, ["חתול"]);
  const w = resetWords(s);
  assert.deepEqual(w.usedWords, []);
  assert.equal(w.players.length, 1);
  const all = resetAll(s);
  assert.equal(all.players.length, 0);
  assert.deepEqual(all.usedWords, []);
  assert.deepEqual(all.gallery, []);
  assert.equal(all.mode, "multi");                      // game options are kept
});

test("load: bad or missing data gives defaults; old saves get new settings filled in", () => {
  assert.deepEqual(loadSetup(null), defaultSetup());
  assert.deepEqual(loadSetup("{not json"), defaultSetup());
  const old = JSON.stringify({ v: 1, players: [{ id: "x1", name: "נועה", age: "k" }], teams: [{ id: "t1", name: "א", color: "#f00", players: ["x1", "ghost"] }, { id: "t2", name: "ב", color: "#00f", players: [] }], settings: { sounds: false } });
  const s = loadSetup(old);
  assert.equal(s.players[0].name, "נועה");
  assert.deepEqual(s.teams[0].players, ["x1"]);           // unknown ids dropped
  assert.equal(s.settings.sounds, false);
  assert.equal(s.settings.timer.k, 90);                   // filled from defaults
  assert.equal(s.wordsPerTurn, 3);
});

test("player icons: icon alone, name alone, or both; each icon once", () => {
  assert.equal(PLAYER_ICONS.length, 18);
  let s = defaultSetup();
  let r = addPlayer(s, "", "k", "🐶");
  assert.ok(r.ok, "icon alone is enough");
  s = r.setup;
  assert.deepEqual([s.players[0].name, s.players[0].icon], ["", "🐶"]);
  assert.equal(addPlayer(s, "", "k", "").error, "empty", "no name and no icon");
  assert.equal(addPlayer(s, "דנה", "k", "🐶").error, "iconTaken");
  assert.equal(addPlayer(s, "דנה", "k", "🐲").error, "icon", "only the listed icons");
  s = addPlayer(s, "דנה", "adult", "🐱").setup;
  s = addPlayer(s, "רון", "adult").setup;
  assert.equal(s.players[2].icon, "");
  assert.equal(playerLabel(s.players[0]), "🐶");
  assert.equal(playerLabel(s.players[1]), "🐱 דנה");
  assert.equal(playerLabel(s.players[2]), "רון");
  assert.deepEqual(freeIcons(s).length, 16);
  // two icon-only players are not "duplicate names"
  assert.ok(addPlayer(s, "", "k", "🐼").ok);
  // set / change / clear an icon later
  s = setIcon(s, s.players[2].id, "🦊");
  assert.equal(s.players[2].icon, "🦊");
  assert.equal(setIcon(s, s.players[2].id, "🐶"), s, "taken by someone else: unchanged");
  assert.equal(setIcon(s, s.players[0].id, "").players[0].icon, "🐶", "icon-only player keeps an icon");
  // saved and loaded
  const back = loadSetup(JSON.stringify(s));
  assert.deepEqual(back.players.map(playerLabel), ["🐶", "🐱 דנה", "🦊 רון"]);
  // broken saved data: unknown icon dropped; nameless + iconless player dropped
  const bad = loadSetup(JSON.stringify({ ...s, players: [{ id: "a", name: "", icon: "🐲", age: "k" }, { id: "b", name: "x", icon: "🐲", age: "k" }] }));
  assert.deepEqual(bad.players.map((p) => [p.id, p.icon]), [["b", ""]]);
});
