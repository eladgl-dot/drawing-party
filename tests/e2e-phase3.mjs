// Phase 3 browser check: a whole short run on tablet + TV (local mode, same browser).
// 2 teams × 1 player, 1 cycle, 3 words per turn. Turn 1: skip/back/hot/pause, all guessed. Turn 2: time runs out.
// Usage: node tests/e2e-phase3.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
// playwright-core is not a project dependency: set PW_DIR to a folder whose node_modules has it.
import { createRequire } from "node:module";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/");
const { chromium } = require("playwright-core");

const BASE = `http://127.0.0.1:${process.argv[2] || 8766}/`;
const OUT = process.argv[3] || ".";
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);

const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; });   // in-app yes/no questions answer "yes"
await ctx.addInitScript(() => { localStorage.setItem("dp.howtoSeen", "1"); localStorage.setItem("dp.introSeen", "1"); });   // no first-visit pop-up in tests
const errors = [];
function watchErrors(p, tag) {
  p.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(tag + " console: " + m.text()); });
  p.on("dialog", (d) => d.accept());
}
const tab = await ctx.newPage();
watchErrors(tab, "tablet");

const setup = {
  v: 2,
  players: [{ id: "pa", name: "אבא", age: "adult" }, { id: "pb", name: "נועה", age: "k" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", players: ["pb"] }],
  mode: "multi", wordsPerTurn: 3, cycles: 1,
  settings: { golden: false, timerOn: true, timer: { adult: 60, k: 10 }, showCategory: true, hotCold: true, tvDark: false },
  usedWords: [],
};
await tab.goto(BASE + "?local");
await tab.evaluate((s) => { localStorage.clear(); localStorage.setItem("dp.setup", JSON.stringify(s)); }, setup);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);

const tv = await ctx.newPage();
await tv.setViewportSize({ width: 1280, height: 720 });
watchErrors(tv, "tv");
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);
await tv.waitForTimeout(300);
ok("TV waits while the tablet is on setup (round 9: shows the setup – the lobby)", (await tv.isVisible("#wait")) || (await tv.isVisible("#scrLobby")));

const T = (fn, arg) => tab.evaluate(fn, arg);
const V = (fn, arg) => tv.evaluate(fn, arg);
const words = () => T(() => window.__dp.play.turn.words.map((x) => x.w));
// The secret words must not be anywhere on the TV page or in the state it receives.
async function tvLeaks(list) {
  const text = await tv.evaluate(() => document.body.innerText + JSON.stringify(window.__dp.state));
  // whole words only: the kids' word "יד" is inside "וידאו", which is not a leak
  return list.filter((w) => new RegExp(`(^|[^א-ת])${w}($|[^א-ת])`).test(text));
}
async function stroke(x0, y0, x1, y1) {
  const b = await tab.locator("#pad").boundingBox();
  await tab.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await tab.mouse.down();
  for (let i = 1; i <= 8; i++) await tab.mouse.move(b.x + b.width * (x0 + (x1 - x0) * i / 8), b.y + b.height * (y0 + (y1 - y0) * i / 8));
  await tab.mouse.up();
  await tab.waitForTimeout(250);
}
const tvItems = () => V(() => window.__dp.board.model.visible().length);
const plain = (t) => t.replace(/[⁦-⁩]/g, "");
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

// ---------- turn 1 ----------
await tab.click("[data-act=start]");
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 4000 });
ok("tablet pass screen names the drawer", (await tab.textContent("#gPassWho")) === "אבא");
ok("TV pass screen names the drawer", plain(await tv.textContent("#passWho")) === "אבא");
await shot(tab, "p3-tablet-pass");

await tab.click("#gReady");
await tv.waitForSelector("#scrCount", { state: "visible", timeout: 3000 });
ok("TV shows the countdown", true);
const w1 = await words();
ok("3 different words picked", new Set(w1).size === 3, w1.join(","));
ok("no secret word on TV during countdown", (await tvLeaks(w1)).length === 0);
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
ok("tablet shows word 1 at the top", (await tab.textContent("#gWord")).replace(/^ציירו:/, "").startsWith(w1[0]));
const t0 = plain(await tab.textContent("#gTimer"));
ok("3 words → 3 × 60 s on the clock", /^(3:00|2:5\d)$/.test(t0), t0);
ok("word is large (≥ 40px)", (await tab.$eval("#gWord", (e) => parseFloat(getComputedStyle(e).fontSize))) >= 40);
ok("test options ⚙️ hidden during a game", !(await tab.isVisible("#setBtn")));
ok("undo says 'אחורה'", (await tab.textContent("#undo")).includes("אחורה"));
ok("TV shows the drawer and team", (await tv.textContent("#hTeam")).includes("אבא") && (await tv.textContent("#hTeam")).includes("האדומים"));
ok("TV shows the timer", await tv.isVisible("#hClock"));
ok("TV shows the category hint (setting on)", (await tv.isVisible("#hCat")) && (await tv.textContent("#hCat")).includes("קטגוריה"));

await stroke(0.2, 0.3, 0.5, 0.6);
const cv1 = await T(() => window.__dp.cv);
await tv.waitForTimeout(300);
ok("TV follows the word's canvas", (await V(() => window.__dp.cv)) === cv1, cv1);
ok("TV shows the drawing of word 1", (await tvItems()) === 1);
ok("no secret word on TV while drawing", (await tvLeaks(w1)).length === 0, (await tvLeaks(w1)).join(","));
await shot(tab, "p3-tablet-draw");
await shot(tv, "p3-tv-draw");

await tab.click("#gSkip");
await tv.waitForTimeout(300);
ok("skip: tablet moves to word 2 with an empty canvas", (await tab.textContent("#gWord")).replace(/^ציירו:/, "").startsWith(w1[1]) && (await T(() => window.__dp.board.model.visible().length)) === 0);
ok("skip: TV shows the new empty canvas", (await tvItems()) === 0 && (await V(() => window.__dp.cv)) !== cv1);
await stroke(0.6, 0.2, 0.8, 0.8);
await stroke(0.1, 0.8, 0.3, 0.9);
ok("TV shows word 2's two lines", (await tvItems()) === 2);

await tab.click("#gBack");
await tv.waitForTimeout(400);
ok("back: word 1 and its drawing return on the tablet", (await tab.textContent("#gWord")).replace(/^ציירו:/, "").startsWith(w1[0]) && (await T(() => window.__dp.board.model.visible().length)) === 1);
ok("back: TV shows word 1's drawing again", (await tvItems()) === 1);

await tab.click("#gHot");
await tv.waitForSelector(".emoji", { timeout: 2000 }).catch(() => {});
ok("hot: 🔥 flashes on the TV", (await tv.textContent("body")).includes("🔥"));
ok("hot: button shows ×1 on the tablet", plain(await tab.textContent("#gHot .badge")) === "×1");
ok("hot: 'חם!' flashes on the tablet", (await tab.isVisible("#gFlash")) && (await tab.textContent("#gFlash")).includes("חם!"));
await shot(tab, "p3-tablet-hot");

// TV disconnects → the game pauses by itself; continue waits for the TV (or "without TV")
await T(() => { window.__dpNoTv = true; window.__dp.play.tvLost(); });
await tab.waitForTimeout(200);
ok("TV lost: pause menu opens", await tab.isVisible("#gPauseScr"));
ok("TV lost: notice shown", await tab.isVisible("#gTvLost"));
ok("TV lost: continue is off", await tab.isDisabled("#gResume"));
await shot(tab, "p3-tablet-tvlost");
await T(() => { window.__dpNoTv = false; window.__dp.play.tvBack(); });
ok("TV back: continue is on again", !(await tab.isDisabled("#gResume")) && !(await tab.isVisible("#gTvLost")));
await tab.click("#gResume");

await tab.click("#gPause");
await tv.waitForTimeout(300);
ok("pause covers the tablet", await tab.isVisible("#gPauseScr"));
ok("pause covers the drawing on the TV", await tv.isVisible("#scrPause"));
const c1 = await tv.textContent("#hClock");
await tv.waitForTimeout(1300);
ok("TV clock stands still while paused", (await tv.textContent("#hClock")) === c1, c1);
ok("no secret word on TV during pause", (await tvLeaks(w1)).length === 0);
await shot(tv, "p3-tv-pause");
await tab.click("#gResume");
await tv.waitForSelector("#scrPause", { state: "hidden", timeout: 2000 });
ok("resume removes the cover", true);

for (let i = 0; i < 3; i++) { await tab.click("#gGuessed"); await tab.waitForTimeout(150); }
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 3000 });
ok("all guessed → between turns on tablet", await tab.isVisible("#gBetween"));
ok("TV result: 3 of 3", plain(await tv.textContent("#bTitle")).includes("3 מתוך 3"));
ok("TV shows the scores", (await tv.textContent("#bBars")).includes("האדומים"));
await tv.waitForFunction(() => window.__dp.replay && window.__dp.replay.model.visible().length === 1, null, { timeout: 4000 }).catch(() => {});
ok("TV replay: word 1's drawing is replayed", (await V(() => window.__dp.replay.model.visible().length)) === 1);
ok("TV replay: fast-forward badge", await tv.isVisible("#bFF"));
await tv.waitForSelector("#bReveal", { state: "visible", timeout: 7000 }).catch(() => {});
ok("TV replay: the word pops up when its replay ends", (await tv.textContent("#bReveal")).includes(w1[0]));
await shot(tv, "p3-tv-replay-reveal");
await tv.waitForFunction(() => [...document.querySelectorAll("#bThumbs span")].indexOf(document.querySelector("#bThumbs .on")) === 1
  && window.__dp.replay.model.visible().length >= 1, null, { timeout: 5000 }).catch(() => {});
ok("TV replay: then the next word's drawing", (await V(() => window.__dp.replay.model.visible().length)) >= 1 && (await tv.textContent("#bThumbs .on")).includes(w1[1]));
ok("TV between screen lists the words now", w1.every((w) => "".concat(w)) && (await tv.textContent("#bThumbs")).includes(w1[0]));
await shot(tv, "p3-tv-between");
await shot(tab, "p3-tablet-between");

// ---------- turn 2: the timer runs out ----------
await tab.click("#gContinue");
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 3000 });
ok("next drawer is the other team's player", plain(await tv.textContent("#passWho")) === "נועה");
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
const w2 = await words();
ok("turn 2 words are new", w2.every((w) => !w1.includes(w)), w2.join(","));
await stroke(0.3, 0.3, 0.7, 0.3);
ok("no secret word on TV in turn 2", (await tvLeaks(w2)).length === 0);
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 36000 });   // kids 10 s × 3 words
ok("time up → between turns by itself", true);
ok("time up: nothing guessed", plain(await tv.textContent("#bTitle")).includes("0 מתוך 3"));

await tab.click("#gContinue");
await tv.waitForFunction(() => !document.getElementById("scrWin").hidden || !document.getElementById("scrShow").hidden, null, { timeout: 3000 });   // round 11: the slideshow is the end screen when there are drawings
ok("winner on TV", plain(await tv.textContent("#winWho")).includes("האדומים ניצחו"));
ok("winner on tablet", plain(await tab.textContent("#gWinWho")).includes("האדומים ניצחו"));
await shot(tv, "p3-tv-win");
await shot(tab, "p3-tablet-win");

const used = await T(() => window.__dp.setupScreen.setup.usedWords);
ok("used words saved in the setup", [...w1, ...w2].every((w) => used.includes(w)), used.length + "");

await tab.click("#gToSetup");
await tv.waitForFunction(() => !document.getElementById("wait").hidden || !document.getElementById("scrLobby").hidden, null, { timeout: 3000 });   // round 9: the TV shows the setup (lobby)
ok("back to setup: TV waits again", await tab.isVisible("#setup"));

// ---------- one player is enough ----------
await T(() => window.__dp.setupScreen.update({ ...window.__dp.setupScreen.setup,
  players: [{ id: "pa", name: "אבא", age: "adult" }],
  teams: window.__dp.setupScreen.setup.teams.map((t, i) => ({ ...t, players: i ? [] : ["pa"] })) }));
await tab.click("[data-act=start]");
await tab.waitForSelector("#gPass", { state: "visible", timeout: 3000 }).catch(() => {});
ok("1 player: the game starts", await tab.isVisible("#gPass"));
ok("1 player: only the team with a player plays", (await T(() => window.__dp.play.run.turns.length)) === 1);
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
await tab.click("#gPause"); await tab.click("#gQuit");
await tv.waitForFunction(() => !document.getElementById("scrWin").hidden || !document.getElementById("scrShow").hidden, null, { timeout: 3000 });   // round 11: the slideshow is the end screen when there are drawings
ok("1 player: end screen shows the points, not a winner", plain(await tv.textContent("#winWho")).includes("0 נקודות"));
await tab.click("#gToSetup");

// ---------- leave a game to the main menu from the "pass the tablet" screen ----------
await tab.click("[data-act=start]");
await tab.waitForSelector("#gPass", { state: "visible", timeout: 3000 });
ok("⏸ shown on the pass screen", await tab.isVisible("#gPause"));
await tab.click("#gPause");
await tab.click("#gOptDark");                       // an option while paused on the pass screen (no turn yet)
await tv.waitForTimeout(300);
ok("pause on pass screen: option works, TV stays on the pass screen", await tv.isVisible("#scrPass"));
await tab.click("#gOptDark");
await shot(tab, "p3-tablet-pause-menu");
await tab.click("#gExit");
await tab.waitForSelector("#setup", { state: "visible", timeout: 3000 }).catch(() => {});
ok("🏠 exit returns to the main menu", (await tab.isVisible("#setup")) && !(await T(() => window.__dp.play.running)));
await tv.waitForFunction(() => !document.getElementById("wait").hidden || !document.getElementById("scrLobby").hidden, null, { timeout: 3000 }).catch(() => {});
ok("exit: TV waits again (round 9: the lobby)", (await tv.isVisible("#wait")) || (await tv.isVisible("#scrLobby")));

// ---------- how to play: on the TV by default; without a TV, ask and play it on the tablet ----------
await tab.click("[data-act=how]");
await tv.waitForSelector("#howtoBox.howto", { timeout: 3000 }).catch(() => {});
ok("how to play: demo plays on the TV", await tv.isVisible("#howtoBox .cap"));
ok("how to play: tablet shows a stop button", await tab.isVisible("#hStop"));
await tv.waitForTimeout(15500);                      // into the tools chapter (round 9 redo)
ok("how to play: TV shows the tablet and its tools", (await tv.textContent("#howtoBox .cap")).includes("צבעים") && await tv.isVisible("#howtoBox .tb"));
await shot(tv, "p3-tv-howto");
await tab.click("#hStop");
await tv.waitForFunction(() => !document.getElementById("wait").hidden || !document.getElementById("scrLobby").hidden, null, { timeout: 3000 }).catch(() => {});
ok("how to play: stop returns the TV to waiting", ((await tv.isVisible("#wait")) || (await tv.isVisible("#scrLobby"))) && !(await tv.isVisible("#howtoBox")));
await T(() => { window.__dpNoTv = true; });
await tab.click("[data-act=how]");
ok("no TV: asks first", (await tab.textContent("#howtoUi")).includes("אין טלוויזיה"));
await shot(tab, "p3-tablet-howto-ask");
await tab.click("#hHere");
await tab.waitForTimeout(800);
ok("no TV: demo plays on the tablet", await tab.isVisible("#howtoHere .cap"));
await shot(tab, "p3-tablet-howto");
await tab.click(".hclose");
ok("no TV: ✕ closes it", !(await tab.isVisible("#howtoUi")));
await T(() => { window.__dpNoTv = false; });

ok("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
