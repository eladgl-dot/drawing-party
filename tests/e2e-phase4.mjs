// Phase 4 / v0.4 browser check (local mode, same browser): first-visit "how to play" pop-up, big
// word arrows, TV "direct talk" text as large as fits, sounds (logged), "guessed" burst, confetti.
// Usage: node tests/e2e-phase4.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
// playwright-core is not a project dependency: set PW_DIR to a folder whose node_modules has it.
import { createRequire } from "node:module";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/");
const { chromium } = require("playwright-core");

const BASE = `http://127.0.0.1:${process.argv[2] || 8766}/`;
const OUT = process.argv[3] || ".";
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
const errors = [];
function watchErrors(p, tag) {
  p.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(tag + " console: " + m.text()); });
  p.on("dialog", (d) => d.accept());
}
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

// ---------- first visit: "how to play" pop-up, once per device ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
  await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; });   // in-app yes/no questions answer "yes"
  const p = await ctx.newPage(); watchErrors(p, "first");
  await p.goto(BASE + "?local");
  await p.waitForFunction(() => window.__dp && window.__dp.play);
  ok("first visit: intro card 1 (what is it)", (await p.isVisible("#welcomeUi")) && (await p.textContent("#welcomeUi")).includes("ברוכים הבאים"));
  await shot(p, "p4-tablet-welcome");
  await p.click("#wNo");
  ok("intro: skip closes it", !(await p.isVisible("#welcomeUi")));
  await p.reload();
  await p.waitForFunction(() => window.__dp && window.__dp.play);
  ok("second visit: no pop-up", !(await p.isVisible("#welcomeUi")));
  await p.setViewportSize({ width: 800, height: 600 });
  ok("800 px: setup header fits on one row", await p.$eval("#setup header", (e) => e.scrollWidth <= e.clientWidth + 1 && e.offsetHeight < 90));
  await shot(p, "p4-tablet-setup-800");
  await p.setViewportSize({ width: 1280, height: 800 });
  const how = await p.locator("#sHow").boundingBox();
  ok("❔ how to play button is at the top and big", how && how.y < 40 && how.height >= 48, JSON.stringify(how));
  await p.evaluate(() => { localStorage.removeItem("dp.introSeen"); window.__dpNoTv = true; });
  await p.reload();
  await p.waitForFunction(() => window.__dp && window.__dp.play);
  await p.evaluate(() => { window.__dpNoTv = true; });
  await p.click("#wNext");
  ok("intro card 2: Android tablet recommended", (await p.textContent("#welcomeUi")).includes("טאבלט אנדרואיד"));
  await p.click("#wPrev");
  ok("intro: back goes to card 1", (await p.textContent("#welcomeUi")).includes("ברוכים הבאים"));
  await p.click("#wNext"); await p.click("#wNext");
  ok("intro card 3: sideways + home screen", (await p.textContent("#welcomeUi")).includes("לרוחב"));
  await p.click("#wYes");
  ok("welcome: yes opens how to play", await p.isVisible("#howtoUi"));
  await ctx.close();
}

// ---------- a short game: 2 teams, multi-word (3), kids 10 s per word so turn 2 runs out ----------
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; });   // in-app yes/no questions answer "yes"
await ctx.addInitScript(() => { localStorage.setItem("dp.howtoSeen", "1"); localStorage.setItem("dp.introSeen", "1"); });
const tab = await ctx.newPage(); watchErrors(tab, "tablet");
const longName = "אלכסנדרה הגדולה מכולן";
const setup = {
  v: 1,
  players: [{ id: "pa", name: "אבא", icon: "🦁", age: "adult" }, { id: "pb", name: longName.slice(0, 20), age: "k" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", players: ["pb"] }],
  mode: "multi", wordsPerTurn: 3, cycles: 1,
  settings: { golden: false, timerOn: true, timer: { adult: 60, k: 10 }, showCategory: false, hotCold: true, tvDark: false, sounds: true },
  usedWords: [],
};
await tab.goto(BASE + "?local");
await tab.evaluate((s) => { localStorage.setItem("dp.setup", JSON.stringify(s)); }, setup);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const tv = await ctx.newPage(); watchErrors(tv, "tv");
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);
const T = (fn, arg) => tab.evaluate(fn, arg);
const V = (fn, arg) => tv.evaluate(fn, arg);
const tvSounds = () => V(() => window.__dp.sfx.log.slice());

await tab.click("[data-act=start]");
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 4000 });
await tv.waitForTimeout(200);
const pass = await tv.$eval("#passWho", (e) => ({ fs: parseFloat(getComputedStyle(e).fontSize), w: e.scrollWidth, vw: innerWidth, vh: innerHeight }));
ok("TV pass screen: short name is huge (≥ 25% of the height)", pass.fs >= pass.vh * 0.25, JSON.stringify(pass));
ok("TV pass screen: name fits the width", pass.w <= pass.vw * 0.95, JSON.stringify(pass));
await shot(tv, "p4-tv-pass");

await tab.click("#gReady");
await tv.waitForSelector("#scrCount", { state: "visible", timeout: 3000 });
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
ok("TV: countdown ticks", (await tvSounds()).filter((x) => x === "tick").length >= 2, (await tvSounds()).join(","));

// arrows on each side of the word, big
const box = (sel) => tab.locator(sel).boundingBox();
const [bk, wd, sk] = [await box("#gBack"), await box("#gWord"), await box("#gSkip")];
ok("arrows: ▶ right of the word, ◀ left of it", bk && sk && wd && bk.x >= wd.x + wd.width - 2 && sk.x + sk.width <= wd.x + 2, JSON.stringify({ bk, wd, sk }));
ok("arrows: big (≥ 60 px wide, as tall as the word)", bk.width >= 60 && sk.width >= 60 && Math.abs(bk.height - wd.height) < 4);
ok("word count shown under the word", (await tab.textContent("#gWord")).includes("1 / 3"));
await shot(tab, "p4-tablet-arrows");
// narrow tablet (800 px): a long word must not be cut ("…"), and nothing overlaps the timer
await tab.setViewportSize({ width: 800, height: 600 });
await T(() => { const el = document.getElementById("gWord"); el.firstChild.textContent = "תחנת כיבוי אש גדולה"; });
await tab.waitForTimeout(150);
const fitsW = await tab.$eval("#gWord", (e) => e.scrollWidth <= e.clientWidth + 1);
const [b2, t2] = [await box("#gSkip"), await box("#gTimer")];
ok("800 px: long word fits (wraps, not cut)", fitsW);
ok("800 px: arrows do not cover the timer", b2.x >= t2.x + t2.width - 1, JSON.stringify({ b2, t2 }));
await shot(tab, "p4-tablet-arrows-800");
await tab.setViewportSize({ width: 1280, height: 800 });

await tab.click("#gGuessed");
await tv.waitForTimeout(400);
ok("guessed (more words left): burst on the TV", await tv.isVisible(".fx-burst"));
ok("guessed: cheer on the TV", (await tvSounds()).includes("cheer"));
await shot(tv, "p4-tv-burst");
ok("tablet stays quiet while a TV is connected", (await T(() => window.__dp.play.sfx.log.length)) === 0);
await tab.click("#gHot");
await tv.waitForTimeout(300);
ok("hot: sound on the TV", (await tvSounds()).includes("hot"));
await tab.click("#gGuessed");
await tab.click("#gGuessed");
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 3000 });
await tv.waitForTimeout(300);
ok("all guessed: cheer again between turns", (await tvSounds()).filter((x) => x === "cheer").length >= 2);
const nx = await tv.$eval("#bNext b", (e) => parseFloat(getComputedStyle(e).fontSize) / innerHeight);
ok("TV between: next player's name is big (≥ 8% height)", nx >= 0.08, nx.toFixed(3));
await shot(tv, "p4-tv-between");

// turn 2: long name, then time runs out (kids: minimum 10 s × 3 words = 30 s)
await tab.click("#gContinue");
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 3000 });
await tv.waitForTimeout(200);
const pass2 = await tv.$eval("#passWho", (e) => ({ fs: parseFloat(getComputedStyle(e).fontSize), w: e.scrollWidth, vw: innerWidth, vh: innerHeight }));
ok("TV pass screen: long name shrinks to fit the width", pass2.w <= pass2.vw * 0.95 && pass2.fs > pass2.vh * 0.08, JSON.stringify(pass2));
await shot(tv, "p4-tv-pass-long");
await tab.click("#gReady");
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 45000 });
await tv.waitForTimeout(300);
const s2 = await tvSounds();
ok("last 10 s: clock ticks on the TV", s2.filter((x) => x === "tick" || x === "tickLast").length >= 8, s2.join(","));
ok("time up: buzzer on the TV", s2.includes("buzzer"));

await tab.click("#gContinue");
await tv.waitForSelector("#scrWin", { state: "visible", timeout: 3000 });
await tv.waitForTimeout(500);
ok("winner: confetti on the TV", (await tv.$$(".fx-confetti")).length === 1);
ok("winner: confetti on the tablet", (await tab.$$(".fx-confetti")).length === 1);
ok("winner: fanfare on the TV", (await tvSounds()).includes("fanfare"));
const win = await tv.$eval("#winWho", (e) => parseFloat(getComputedStyle(e).fontSize) / innerHeight);
ok("winner text is big (≥ 12% height)", win >= 0.12, win.toFixed(3));
await shot(tv, "p4-tv-win");
await shot(tab, "p4-tablet-win");
const tv2 = await ctx.newPage(); watchErrors(tv2, "tv2");
await tv2.setViewportSize({ width: 1280, height: 720 });
await tv2.goto(await tab.getAttribute("#viewerLink", "href"));
await tv2.waitForSelector("#scrWin", { state: "visible", timeout: 4000 });
await tv2.waitForTimeout(500);
ok("TV reloaded on the winner screen: no repeated fanfare or confetti",
  (await tv2.evaluate(() => window.__dp.sfx.log.length)) === 0 && (await tv2.$$(".fx-confetti")).length === 0);
await tv2.close();

// sounds setting off → silent
await tab.click("#gAgain");
await T(() => { const s = window.__dp.setupScreen.setup; window.__dp.setupScreen.update({ ...s, settings: { ...s.settings, sounds: false } }); });
const before = (await tvSounds()).length;
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 3000 });
await tab.click("#gReady");
await tv.waitForSelector("#hud", { state: "visible", timeout: 6000 });
ok("sounds off: TV stays quiet", (await tvSounds()).length === before);

ok("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
