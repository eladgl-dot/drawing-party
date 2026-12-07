// Round 14 browser check: start card + clock hold, thin time bars, one-line TV top row, no scores while drawing,
// big category pill, "ציירו:" label, resume after a reload, equal end-screen bars, cleanup of month-old drawings.
// Usage: node tests/e2e-round14.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
// playwright-core is not a project dependency: set PW_DIR to a folder whose node_modules has it.
import { createRequire } from "node:module";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/");
const { chromium } = require("playwright-core");

const BASE = `http://127.0.0.1:${process.argv[2] || 8766}/`;
const OUT = process.argv[3] || ".";
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
const errors = [];
const bail = (e) => { console.log(results.join("\n")); console.log("STOPPED:", e.message.split("\n").slice(0, 30).join(" / ")); process.exit(1); };
process.on("uncaughtException", bail); process.on("unhandledRejection", bail);
const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
const DAY = 86400e3, oldRid = (Date.now() - 40 * DAY).toString(36), newRid = (Date.now() - 2 * DAY).toString(36);
await ctx.addInitScript(() => {
  window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpGold = true; window.__dpTwist = "cloudy";
  localStorage.setItem("dp.howtoSeen", "1"); localStorage.setItem("dp.introSeen", "1");
});
const SETUP = { v: 2,
  players: [{ id: "pa", name: "ליב", icon: "🐧", age: "adult" }, { id: "pb", name: "נועה", icon: "🐶", age: "adult" }, { id: "pc", name: "אבא", icon: "🦁", age: "adult" }],
  teams: [{ id: "t1", name: "הטורקיזים המהירים מאוד", color: "#1fb5a8", logo: "🛸", players: ["pa"] },
    { id: "t2", name: "הכחולים", color: "#1d6fe0", logo: "👑", players: ["pb"] },
    { id: "t3", name: "הירוקים", color: "#1fbf5a", logo: "⚽", players: ["pc"] }],
  mode: "multi", wordsPerTurn: 2, cycles: 1, crazy: true,
  settings: { golden: true, timerOn: true, timer: { adult: 60, g36: 60, k: 60, teen: 60, g12: 60, vhard: 60 }, hotCold: true, sounds: false,
    showCategory: true, twists: ["cloudy"] }, usedWords: [] };

const tab = await ctx.newPage();
tab.on("pageerror", (e) => errors.push("pageerror: " + e.message));
tab.on("dialog", (d) => d.accept());
await tab.goto(BASE + "?local");
await tab.waitForFunction(() => window.__dp && window.__dp.play);
await tab.evaluate((s) => localStorage.setItem("dp.setup", JSON.stringify(s)), SETUP);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);

// ---------- cleanup: month-old drawings go, newer ones stay (local relay) ----------
await tab.evaluate(async ([o, n]) => {
  const r = window.__dp.relay;
  await r.sendOp(`${o}t0w0`, { type: "clear" }); await r.sendOp(`${n}t0w0`, { type: "clear" }); await r.sendOp("free", { type: "clear" });
  localStorage.removeItem("dp.cleanAt");
}, [oldRid, newRid]);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
await tab.waitForTimeout(400);
// the local relay lives in the page, so check the logic through the page's own module after a reload with the ids put back
const left = await tab.evaluate(async ([o, n]) => {
  const r = window.__dp.relay, { oldCanvases } = await import("./js/cleanup.js");
  await r.sendOp(`${o}t0w0`, { type: "clear" }); await r.sendOp(`${n}t0w0`, { type: "clear" }); await r.sendOp("free", { type: "clear" });
  await r.removeCanvases(oldCanvases(await r.listCanvases(), Date.now()));
  return (await r.listCanvases()).sort();
}, [oldRid, newRid]);
ok("cleanup: month-old canvas deleted, 2-day-old + free kept", left.join() === [`${newRid}t0w0`, "free"].sort().join(), left.join());
ok("cleanup: ran on start (dp.cleanAt set)", !!(await tab.evaluate(() => localStorage.getItem("dp.cleanAt"))));

// ---------- TV ----------
const tv = await ctx.newPage();
tv.on("pageerror", (e) => errors.push("tv pageerror: " + e.message));
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);
await tab.bringToFront();

async function toCard() {
  await tab.waitForSelector("#gPass", { state: "visible" });
  await tab.click("#gReady");
  await tab.waitForSelector("#gCard", { state: "visible", timeout: 6000 });
}
async function goCard() {
  await tab.bringToFront();
  try { await tab.click("#gCardGo", { timeout: 4000 }); }
  catch (e) {
    console.log("DBG", JSON.stringify(await tab.evaluate(() => {
      const r = (id) => { const b = document.querySelector(id).getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
      return { go: r("#gCardGo"), inn: r("#gCard .gc-in"), card: r("#gCard"), sc: [scrollX, scrollY, document.documentElement.scrollTop, document.body.scrollTop],
        vv: [innerWidth, innerHeight], cls: document.getElementById("gCard").className, tf: getComputedStyle(document.querySelector("#gCard .gc-in")).transform };
    })));
    await tab.screenshot({ path: `${OUT}/r14-fail.png` });
    throw e;
  }
}
async function draw() {
  const b = await tab.$eval("#pad", (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await tab.mouse.move(b.x + b.w * 0.3, b.y + b.h * 0.4); await tab.mouse.down();
  await tab.mouse.move(b.x + b.w * 0.5, b.y + b.h * 0.6, { steps: 6 }); await tab.mouse.up();
}

// ---------- turn 1: start card, the clock waits ----------
await tab.click("[data-act=start]");
await toCard();
const card = await tab.textContent("#gCard");
ok("card: 'המילה שלך – ציירו:' + both words + start button", card.includes("ציירו") && card.includes("התחל לצייר") && (await tab.$$eval("#gCardW span", (s) => s.length)) === 2);
const cg = await tab.$eval("#gCardGo", (b) => { const r = b.getBoundingClientRect(), i = document.querySelector("#gCard .gc-in").getBoundingClientRect(); return { bot: r.bottom, h: i.height, vh: innerHeight }; });
ok("card: fits the screen, button inside it", cg.bot < cg.vh && cg.h < cg.vh * 0.9, JSON.stringify(cg));
ok("card: game buttons wait (dimmed)", await tab.$eval("#gActs", (e) => e.classList.contains("wait")));
ok("card: ⏸ hidden while it shows", !(await tab.isVisible("#gPause")));
await tab.screenshot({ path: `${OUT}/r14-card.png` });
await tv.waitForFunction(() => !document.getElementById("hClock").hidden, null, { timeout: 4000 });
const c1 = await tv.textContent("#hClock"); await tab.waitForTimeout(1300); const c2 = await tv.textContent("#hClock");
ok("TV: clock holds at the full time while the card shows", c1 === c2 && c1.includes("2:30"), `${c1} → ${c2}`);   // 2 words × 60 s + 30 s Crazy
ok("TV: time bar full while holding", (await tv.$eval("#hTbar i", (i) => i.style.width)) === "100%");
ok("TV: no twist chip yet (it starts with the clock)", await tv.$eval("#hTw", (e) => e.hidden));
ok("tablet: clock shows the full time", (await tab.textContent("#gTimer")).includes("2:30"));

await goCard();
await tab.waitForTimeout(200);
await tab.screenshot({ path: `${OUT}/r14-fly.png` });
await tab.waitForSelector("#gCard", { state: "hidden", timeout: 2000 });
ok("after 'התחל לצייר': phase draw", (await tab.evaluate(() => window.__dp.play.phase)) === "draw");
ok("word pill glows once and has a small 'ציירו:'", await tab.$eval("#gWord", (w) => w.classList.contains("glow") && w.querySelector(".lbl")?.textContent === "ציירו:"));
const lblPx = await tab.$eval("#gWord .lbl", (l) => parseFloat(getComputedStyle(l).fontSize)), wordPx = await tab.$eval("#gWord", (w) => parseFloat(getComputedStyle(w).fontSize));
ok("'ציירו:' is small next to the word", lblPx < wordPx * 0.6, `${lblPx}/${wordPx}`);
await tab.waitForTimeout(1500);
ok("tablet: clock running", !(await tab.textContent("#gTimer")).includes("2:30"));
const tb = await tab.$eval("#gTbar", (b) => { const r = b.getBoundingClientRect(); return { top: r.top, h: r.height, vis: !b.hidden, w: parseFloat(b.firstElementChild.style.width) }; });
ok("tablet: thin time bar on the very top edge, emptying", tb.vis && tb.top === 0 && tb.h <= 8 && tb.w < 100 && tb.w > 90, JSON.stringify(tb));
ok("tablet: bar in the team colour", (await tab.$eval("#gTbar i", (i) => getComputedStyle(i).backgroundColor)) === "rgb(31, 181, 168)");
const g1 = await tab.$eval("#gWord", (w) => w.getBoundingClientRect().bottom), clk = await tab.$eval("#gTimer", (p) => p.getBoundingClientRect().bottom);
ok("tablet: word pill no taller than the clock row (label on the word's line)", g1 <= clk + 1, `${g1}/${clk}`);

// TV while drawing
await tv.waitForFunction(() => !document.getElementById("hTw").hidden, null, { timeout: 3000 });
const tvClock = await tv.textContent("#hClock");
ok("TV: clock running after the tap", !tvClock.includes("2:30"), tvClock);
const tvb = await tv.$eval("#hTbar", (b) => { const r = b.getBoundingClientRect(); return { top: r.top, h: r.height, vis: !b.hidden, w: parseFloat(b.firstElementChild.style.width) }; });
ok("TV: thin time bar at the very top edge, emptying", tvb.vis && tvb.top === 0 && tvb.h < 12 && tvb.w < 100, JSON.stringify(tvb));
const hud = await tv.$eval("#hud", (h) => {
  const kids = [...h.children].filter((c) => !c.hidden && c.offsetWidth > 1 && !c.classList.contains("sp"));
  return { fits: h.scrollWidth <= h.clientWidth + 1, tops: kids.map((c) => Math.round(c.getBoundingClientRect().top)),
    oneLine: kids.every((c) => c.getClientRects().length === 1 && c.querySelectorAll("br").length === 0 && c.offsetHeight < innerHeight * 0.16), hs: h.style.getPropertyValue("--hs") };
});
ok("TV: top row fits on one line (long name + twist + gold + multi-word)", hud.fits && hud.oneLine && new Set(hud.tops).size === 1, JSON.stringify(hud));
ok("TV: no team scores while drawing", await tv.$eval("#hScores", (s) => s.hidden));
const cat = await tv.$eval("#hCat", (c) => { const r = c.getBoundingClientRect(); return { vis: !c.hidden, mid: Math.abs(r.left + r.width / 2 - innerWidth / 2), fs: parseFloat(getComputedStyle(c).fontSize), t: c.textContent }; });
ok("TV: category is a big pill in the middle", cat.vis && cat.mid < 4 && cat.fs >= 40 && cat.t.startsWith("קטגוריה"), JSON.stringify(cat));
await tv.screenshot({ path: `${OUT}/r14-tv-draw.png` });
await tab.screenshot({ path: `${OUT}/r14-tab-draw.png` });

// ---------- resume after a reload in the middle of turn 1 ----------
await draw();
const before = await tab.evaluate(() => ({ i: window.__dp.play.run.index, s: JSON.stringify(window.__dp.play.run.scores), w: window.__dp.play.turn.words.map((x) => x.w) }));
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
await tab.waitForSelector("#gPass", { state: "visible", timeout: 4000 });
const after = await tab.evaluate(() => ({ i: window.__dp.play.run.index, s: JSON.stringify(window.__dp.play.run.scores), running: window.__dp.play.running }));
ok("resume: back on 'pass the tablet' for the same turn, scores unchanged", after.running && after.i === before.i && after.s === before.s, JSON.stringify([before, after]));
ok("resume: same player", (await tab.textContent("#gPassWho")).includes("ליב"));
const used = await tab.evaluate(() => window.__dp.setupScreen.setup.usedWords);
ok("resume: the cut-off turn's words are back in the deck", before.w.length === 2 && before.w.every((w) => !used.includes(w)), before.w.join());
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 4000 });
ok("resume: TV follows (pass screen)", true);

// ---------- play the 3 turns: t1 and t2 guess 2 words each (×2 gold on one), t3 gives up ----------
for (let t = 0; t < 3; t++) {
  await toCard();
  await goCard();
  await tab.waitForSelector("#gCard", { state: "hidden", timeout: 2000 });
  await draw();
  if (t < 2) { await tab.click("#gGuessed"); await tab.waitForTimeout(150); await draw(); await tab.click("#gGuessed"); }
  else { await tab.click("#gGiveUp"); await tab.waitForTimeout(150); await tab.click("#gGiveUp"); }
  await tab.waitForSelector("#gBetween", { state: "visible", timeout: 3000 });
  await tab.click("#gContinue");
}
await tab.waitForSelector("#gWin", { state: "visible", timeout: 3000 });
ok("win: saved game forgotten", (await tab.evaluate(() => localStorage.getItem("dp.run"))) === null);
await tv.waitForSelector("#sWin", { state: "visible", timeout: 6000 });
await tv.waitForTimeout(500);
const bars = await tv.$$eval("#sWinBars .fill", (f) => f.map((x) => ({ s: x.textContent.replace(/[^\d]/g, ""), w: Math.round(x.getBoundingClientRect().width) })));
const s3 = bars.find((b) => b.s === "3"), eq = bars.filter((b) => b.s === bars[0].s);
ok("end screen: equal scores → equal bars (long name or not)", eq.length >= 2 && eq.every((b) => Math.abs(b.w - eq[0].w) <= 1), JSON.stringify(bars));
ok("end screen: lower score → shorter bar", bars.some((b) => b.w < eq[0].w) || !s3, JSON.stringify(bars));
await tv.screenshot({ path: `${OUT}/r14-tv-end.png` });

// ---------- a reload after the game: no resume question ----------
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
await tab.waitForTimeout(300);
ok("after the game: reload opens setup, no game running", !(await tab.evaluate(() => window.__dp.play.running)));

ok("no page errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
await browser.close();
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
