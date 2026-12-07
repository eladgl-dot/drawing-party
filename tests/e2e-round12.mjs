// Round 12 browser check: the "קשה ממש" level in setup, and the all-words viewer under ⚙️ → מתקדם.
// Usage: node tests/e2e-round12.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
// playwright-core is not a project dependency: set PW_DIR to a folder whose node_modules has it.
import { createRequire } from "node:module";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/");
const { chromium } = require("playwright-core");

const BASE = `http://127.0.0.1:${process.argv[2] || 8766}/`;
const OUT = process.argv[3] || ".";
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
const errors = [];
const bail = (e) => { console.log(results.join("\n")); console.log("STOPPED:", e.message.split("\n")[0]); process.exit(1); };
process.on("uncaughtException", bail); process.on("unhandledRejection", bail);
const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; localStorage.setItem("dp.howtoSeen", "1"), localStorage.setItem("dp.introSeen", "1"); });
const tab = await ctx.newPage();
tab.on("pageerror", (e) => errors.push("pageerror: " + e.message));
await tab.goto(BASE + "?local");
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const bank = (await (await fetch(BASE + "data/words.json")).json()).words;

// ---------- settings: the timer grid has the 6th level ----------
await tab.click("#sOpenSettings");
await tab.waitForSelector(".sheet .box");
ok("settings: timer for 'קשה ממש'", (await tab.textContent(".sheet .agegrid")).includes("קשה ממש"));
ok("settings: '📚 כל המילים במשחק' button under מתקדם", await tab.isVisible("[data-words]"));

// ---------- the viewer ----------
await tab.click("[data-words]");
await tab.waitForSelector(".wsheet .wtabs");
const title = await tab.textContent(".wsheet h2");
ok("viewer: title shows the total", title.includes(bank.length.toLocaleString("he-IL")), title);
const tabs = await tab.$$eval(".wsheet [data-lv]", (b) => b.map((x) => x.textContent.trim()));
ok("viewer: 6 level tabs, last is קשה ממש", tabs.length === 6 && tabs[5].startsWith("קשה ממש"), tabs.join(" | "));
const kCount = bank.filter((x) => x.age === "k").length;
ok("viewer: opens on גן with all its words", (await tab.$$eval(".wsheet .ww", (w) => w.length)) === kCount, String(kCount));
ok("viewer: words grouped under category headings", (await tab.$$eval(".wsheet .wlist h3", (h) => h.length)) >= 8);
await tab.screenshot({ path: `${OUT}/r12-viewer-k.png` });

await tab.click(".wsheet [data-lv=vhard]");
const vh = await tab.$$eval(".wsheet .ww", (w) => w.map((x) => x.textContent));
ok("viewer: קשה ממש tab lists its words", vh.length === bank.filter((x) => x.age === "vhard").length && vh.includes("תחנת אוטובוס מלאה"), String(vh.length));
ok("viewer: only that tab is lit", (await tab.$$eval(".wsheet .tog.on", (b) => b.map((x) => x.dataset.lv))).join() === "vhard");
await tab.screenshot({ path: `${OUT}/r12-viewer-vhard.png` });

await tab.fill(".wsheet .wsearch", "כלב");
const hits = await tab.$$eval(".wsheet .ww", (w) => w.map((x) => x.textContent));
const want = bank.filter((x) => x.w.includes("כלב")).length;
ok("search: looks in every level", hits.length === want && new Set(hits.map((h) => h.split("·")[0])).size > 1, `${hits.length}/${want}`);
ok("search: each hit shows its level and category", hits.every((h) => h.includes("·")), hits[0]);
ok("search: no tab lit while searching", (await tab.$$eval(".wsheet .tog.on", (b) => b.length)) === 0);
await tab.screenshot({ path: `${OUT}/r12-viewer-search.png` });
await tab.fill(".wsheet .wsearch", "ללללל");
ok("search: nothing found message", (await tab.textContent(".wsheet .wlist")).includes("לא נמצאה"));

// ---------- tap a word = take it out of the game on this tablet ----------
await tab.fill(".wsheet .wsearch", "כלב");
ok("restore-all button hidden while nothing is out", !(await tab.isVisible("[data-unhide]")));
await tab.click('.wsheet .ww[data-w="כלב"]');
ok("tap: the word is struck out", await tab.$eval('.wsheet .ww[data-w="כלב"]', (w) => w.classList.contains("off")));
ok("tap: saved on this device", (await tab.evaluate(() => localStorage.getItem("dp.hiddenWords"))).includes("כלב"));
ok("restore-all button shows the count", (await tab.textContent("[data-unhide]")).includes("(1)"));
await tab.screenshot({ path: `${OUT}/r12-viewer-hidden.png` });
await tab.click('.wsheet .ww[data-w="כלב"]');
ok("second tap brings it back", !(await tab.$eval('.wsheet .ww[data-w="כלב"]', (w) => w.classList.contains("off"))) &&
  !(await tab.evaluate(() => localStorage.getItem("dp.hiddenWords"))).includes("כלב"));
await tab.click('.wsheet .ww[data-w="כלב"]');
await tab.click(".wsheet [data-close]");
ok("viewer closes, settings still open", !(await tab.$(".wsheet")) && !!(await tab.$(".sheet .box")));
await tab.click("[data-words]");
await tab.waitForSelector(".wsheet .wtabs");
ok("reopened: כלב is still struck out (גן tab)", await tab.$eval('.wsheet .ww[data-w="כלב"]', (w) => w.classList.contains("off")));
await tab.click("[data-unhide]");
await tab.waitForTimeout(300);
ok("restore all: nothing struck out, list empty", (await tab.$$eval(".wsheet .ww.off", (w) => w.length)) === 0 &&
  (await tab.evaluate(() => localStorage.getItem("dp.hiddenWords"))) === "[]");

// ---------- the game never picks a hidden word ----------
const kWords = bank.filter((x) => x.age === "k").map((x) => x.w), keep = kWords.slice(0, 3);
const setup = { v: 2,
  players: [{ id: "pa", name: "אבא", icon: "🦁", age: "k" }, { id: "pb", name: "נועה", icon: "🐻", age: "k" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", logo: "🔥", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", logo: "🚀", players: ["pb"] }],
  mode: "multi", wordsPerTurn: 3, cycles: 1, crazy: false,
  settings: { golden: false, timerOn: false, hotCold: true, sounds: false }, usedWords: [] };
await tab.evaluate(([s, hide]) => { localStorage.removeItem("dp.run"); localStorage.setItem("dp.setup", JSON.stringify(s)); localStorage.setItem("dp.hiddenWords", JSON.stringify(hide)); },
  [setup, kWords.slice(3)]);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const tv = await ctx.newPage();
tv.on("pageerror", (e) => errors.push("tv pageerror: " + e.message));
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);
await tab.bringToFront();
await tab.click("[data-act=start]");
await tab.waitForSelector("#gPass", { state: "visible" });
// owner 2026-12-05 (Chromecast: white until the drawing began): behind "next player" no white board, the page is the team colour
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 4000 });
const behind = await tv.evaluate(() => ({ board: getComputedStyle(document.getElementById("board")).visibility,
  html: getComputedStyle(document.documentElement).backgroundColor, body: getComputedStyle(document.body).backgroundColor }));
ok("TV pass: the white board is hidden", behind.board === "hidden", behind.board);
ok("TV pass: page background is the team colour", behind.html === "rgb(255, 90, 95)" && behind.body === "rgb(255, 90, 95)", behind.html + " / " + behind.body);
await tab.click("#gReady");
await tab.waitForFunction(() => window.__dp.play.turn);
const picked = await tab.evaluate(() => window.__dp.play.turn.words.map((x) => x.w));
ok("game: only words that are not hidden", picked.length === 3 && picked.every((w) => keep.includes(w)), picked.join(", "));

// ---------- review v0.9: ≈ flash leaves with the turn; ✔ rest does not carry into the next turn ----------
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 8000 });
await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
const drawing = await tv.evaluate(() => ({ board: getComputedStyle(document.getElementById("board")).visibility, tc: document.documentElement.classList.contains("tcbg") }));
ok("TV draw: the board is back and the team-colour page is off", drawing.board === "visible" && !drawing.tc, JSON.stringify(drawing));
await tab.click("#gSim");
await tv.waitForSelector(".simflash", { timeout: 2000 }).catch(() => {});
ok("TV shows the ≈ flash", (await tv.$$(".simflash")).length === 1);
await tab.click("#gSim");
await tv.waitForTimeout(400);
ok("a second ≈ press replaces the flash (no stack)", (await tv.$$(".simflash")).length === 1);
await tab.click("#gGuessed"); await tab.click("#gGuessed");
await tab.evaluate(() => { window.__dpGuessCool = 2000; });
await tab.click("#gGuessed");                                       // last word: the turn ends, ✔ starts resting
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 4000 });
ok("TV: the ≈ flash is gone once the turn ended", (await tv.$$(".simflash")).length === 0);
await tab.bringToFront();
await tab.click("#gContinue");
await tab.waitForSelector("#gPass", { state: "visible" });
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 8000 });
ok("next turn: ✔ is ready at once (no rest carried over)", !(await tab.evaluate(() => document.getElementById("gGuessed").classList.contains("cool"))));
await tab.evaluate(() => { window.__dpGuessCool = 0; window.__dpNoCard = true; });

// ---------- review v0.9: every word of the level hidden → the level still plays, the tablet says why ----------
await tab.evaluate(([s, hide]) => { localStorage.removeItem("dp.run"); localStorage.setItem("dp.setup", JSON.stringify(s)); localStorage.setItem("dp.hiddenWords", JSON.stringify(hide)); },
  [setup, kWords]);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
await tab.click("#sOpenSettings"); await tab.click("[data-words]");
await tab.waitForSelector(".wsheet .wtabs");
const warn = await tab.textContent(".wsheet .wwarn");
ok("viewer warns: all words of גן hidden", (await tab.isVisible(".wsheet .wwarn")) && warn.includes("גן"), warn);
await tab.screenshot({ path: `${OUT}/r12-viewer-warn.png` });
await tab.click(".wsheet [data-close]"); await tab.click(".sheet [data-close]");
await tab.click("[data-act=start]");
await tab.waitForSelector("#gPass", { state: "visible" });
await tab.click("#gReady");
await tab.waitForFunction(() => window.__dp.play.turn, null, { timeout: 3000 }).catch(() => {});
const all = await tab.evaluate(() => window.__dp.play.turn && window.__dp.play.turn.words.map((x) => x.w));
ok("game: a level with every word hidden still gets words", !!all && all.length === 3 && all.every((w) => kWords.includes(w)), String(all));
ok("tablet says the level's words were all hidden", (await tab.$$eval(".toast", (t) => t.map((x) => x.textContent).join(" | "))).includes("הוסתרו"));
ok("no page errors", errors.length === 0, errors.join(" ; "));

await browser.close();
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
