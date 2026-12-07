// Round 10 browser check: every twist in a 3-word turn (word 1 → ✔ → word 2 → pause → ◀ word 3 → ◀ back to word 2),
// plus the team-coloured pause screen on the tablet and the TV. Local mode, same browser.
// Usage: node tests/e2e-round10.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
const watchErrors = (p, tag) => {
  p.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(tag + " console: " + m.text()); });
};
const ALL = process.env.TW ? process.env.TW.split(",") : ["oneLine", "rainbow", "shrink", "upside", "blackout", "shapesOnly", "fading", "quake", "spotlight", "pixel", "gravity", "wobbly",
  "wiper", "cloudy", "puzzle", "inkLimit", "construction", "slippery"];
const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; localStorage.setItem("dp.howtoSeen", "1"), localStorage.setItem("dp.introSeen", "1"); });
const tab = await ctx.newPage(); watchErrors(tab, "tablet");
const setup = { v: 2,
  players: [{ id: "pa", name: "אבא", icon: "🦁", age: "adult" }, { id: "pb", name: "אמא", icon: "🐱", age: "adult" }, { id: "pc", name: "דנה", icon: "🦊", age: "adult" }],   // 3 players × 10 rounds = 30 turns (the test plays ~22)
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", logo: "🔥", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", logo: "🚀", players: ["pb", "pc"] }],
  mode: "multi", wordsPerTurn: 3, cycles: 10, crazy: true,
  settings: { golden: false, timerOn: true, timer: { adult: 60 }, hotCold: false, sounds: false, twists: Object.fromEntries(ALL.map((t) => [t, true])) }, usedWords: [] };
await tab.goto(BASE + "?local");
await tab.evaluate((s) => localStorage.setItem("dp.setup", JSON.stringify(s)), setup);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const tv = await ctx.newPage(); watchErrors(tv, "tv");
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);
const T = (fn, a) => tab.evaluate(fn, a);
const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png` });
async function stroke(x0, y0, x1, y1, steps = 12) {
  const b = await tab.locator("#pad").boundingBox();
  await tab.mouse.move(b.x + b.width * x0, b.y + b.height * y0); await tab.mouse.down();
  for (let i = 1; i <= steps; i++) { await tab.mouse.move(b.x + b.width * (x0 + (x1 - x0) * i / steps), b.y + b.height * (y0 + (y1 - y0) * i / steps)); await tab.waitForTimeout(15); }
  await tab.mouse.up(); await tab.waitForTimeout(250);
}
// dark pixels on a canvas (every 4th pixel)
const ink = (page, sel) => page.evaluate((sel) => { const c = document.querySelector(sel), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] < 500) n++; return n; }, sel);
// Both pages share one headless browser: a TV running a non-stop animation (spotlight, puzzle) can starve the tablet
// page's animation frames, so the tablet canvas would show a stale frame. Give each page a frame before reading it.
const frame = (p) => p.evaluate(() => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 1500); }));
const both = async () => { await tab.bringToFront(); await frame(tab); const a = await ink(tab, "#pad"); await tv.bringToFront(); await frame(tv); return { tab: a, tv: await ink(tv, "#board") }; };
const near = (a, b) => Math.abs(a - b) <= Math.max(25, b * 0.05);

await tab.click("[data-act=start]");
for (const tw of ALL) {
  const errBefore = errors.length;
  await T((t) => { window.__dpTwist = t; }, tw);
  await tab.waitForSelector("#gPass", { state: "visible", timeout: 8000 });
  await tab.click("#gReady");
  await tab.waitForSelector("#gCount", { state: "hidden", timeout: 8000 });
  await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
  await tab.waitForTimeout(300);
  await stroke(0.2, 0.3, 0.6, 0.5);
  await tab.waitForTimeout(4500);
  await tab.click("#gGuessed"); await tab.waitForTimeout(600);
  const fresh = await both();
  ok(`${tw}: word 2 starts on a clean page (tablet + TV)`, fresh.tab === 0 && fresh.tv === 0, JSON.stringify(fresh));
  await stroke(0.3, 0.6, 0.7, 0.3);
  await tab.click("#gPause"); await tab.waitForTimeout(400);
  if (tw === "fading") { await shot(tab, "r10-pause-tab"); await shot(tv, "r10-pause-tv"); }
  await tab.click("#gResume"); await tab.waitForTimeout(4400);
  const w2 = await both();
  await tab.click("#gSkip"); await tab.waitForTimeout(600);
  const w3 = await both();
  ok(`${tw}: word 3 starts on a clean page`, w3.tab === 0 && w3.tv === 0, JSON.stringify(w3));
  await tab.click("#gSkip"); await tab.waitForTimeout(800);
  const back = await both();
  if (tw === "fading") ok("fading: back on word 2 the faded line stays gone (tablet + TV)", back.tab === 0 && back.tv === 0 && w2.tab === 0, JSON.stringify({ w2, back }));
  else if (tw === "gravity" || tw === "pixel" || tw === "oneLine" || tw === "shapesOnly")
    ok(`${tw}: back on word 2 the picture is as it was`, near(back.tab, w2.tab) && near(back.tv, w2.tv), JSON.stringify({ w2, back }));
  else ok(`${tw}: back on word 2 the drawing is still there`, back.tab > 0 && back.tv > 0, JSON.stringify({ w2, back }));
  ok(`${tw}: no script errors`, errors.length === errBefore, errors.slice(errBefore).join(" | "));
  for (let i = 0; i < 3 && (await T(() => window.__dp.play.phase)) === "draw"; i++) { await tab.click("#gGuessed"); await tab.waitForTimeout(300); }
  await tab.waitForSelector("#gBetween", { state: "visible", timeout: 4000 });
  await tab.click("#gContinue");
}

// ---------- word moves on the TV, ✔ cooldown, a clean replay (owner round 10, second list) ----------
const burstText = () => tv.evaluate(() => [...document.querySelectorAll(".fx-burst")].map((b) => b.textContent).join(" | "));
const clearBursts = () => tv.evaluate(() => document.querySelectorAll(".fx-burst").forEach((b) => b.remove()));
const box = (page, sel, x0, y0, x1, y1) => page.evaluate(([sel, x0, y0, x1, y1]) => {
  const c = document.querySelector(sel), g = c.getContext("2d");
  const d = g.getImageData(Math.floor(c.width * x0), Math.floor(c.height * y0), Math.max(1, Math.floor(c.width * (x1 - x0))), Math.max(1, Math.floor(c.height * (y1 - y0)))).data;
  let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] < 300) n++; return n;
}, [sel, x0, y0, x1, y1]);
async function turnStart(tw) {
  await T((t) => { window.__dpTwist = t; }, tw);
  await tab.waitForSelector("#gPass", { state: "visible", timeout: 8000 });
  await tab.click("#gReady");
  await tab.waitForSelector("#gCount", { state: "hidden", timeout: 8000 });
  await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
  await tab.waitForTimeout(300);
}
await turnStart("wobbly");
await stroke(0.05, 0.08, 0.3, 0.2);                       // turn X, word 1: top-left only
ok("TV word chip: 'word 1 / 3'", /מילה/.test(await tv.textContent("#hDone")) && (await tv.textContent("#hDone")).includes("1 / 3"), await tv.textContent("#hDone"));
await clearBursts(); await tab.click("#gSkip"); await tab.waitForTimeout(400);
ok("TV says the drawer skipped to another word", /דילוג/.test(await burstText()) && (await burstText()).includes("2 / 3"), await burstText());
await clearBursts(); await tab.click("#gBack"); await tab.waitForTimeout(400);
ok("TV says the drawer went back a word", /חזרה/.test(await burstText()) && (await burstText()).includes("1 / 3"), await burstText());
await clearBursts(); await tab.click("#gGiveUp"); await tab.waitForTimeout(500);
ok("TV says the drawer gave up a word", /ויתור/.test(await burstText()), await burstText());
await T(() => { window.__dpGuessCool = 2000; });
await clearBursts(); await tab.click("#gGuessed"); await tab.waitForTimeout(150);
ok("a guess is not shown as a skip on the TV", !/דילוג|חזרה|ויתור/.test(await burstText()), await burstText());
ok("✔ rests after a press (dimmed, bar draining)", await T(() => document.getElementById("gGuessed").classList.contains("cool")));
const turnBefore = await T(() => JSON.stringify(window.__dp.play.turn.words.map((w) => w.status)));
// press from inside the page: a Playwright click can wait out the 2 s on a busy machine and then rightly count
const coolAtPress = await T(() => { const b = document.getElementById("gGuessed"); const c = b.classList.contains("cool"); b.click(); return c; });
await tab.waitForTimeout(200);
ok("a second ✔ within 2 s is ignored", coolAtPress && (await T(() => JSON.stringify(window.__dp.play.turn.words.map((w) => w.status)))) === turnBefore && (await T(() => window.__dp.play.phase)) === "draw", turnBefore);
await tab.waitForTimeout(2000);
ok("✔ is ready again after 2 s", !(await T(() => document.getElementById("gGuessed").classList.contains("cool"))));
await tab.click("#gGuessed");                              // the last word: the turn ends
await T(() => { window.__dpGuessCool = 0; window.__dpNoCard = true; });
await tab.waitForSelector("#gBetween", { state: "visible", timeout: 4000 });
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 3000 });
await tab.waitForTimeout(3500);                            // turn X's replay is drawing word 1 (top-left) – leave now, as players do
await tv.bringToFront(); await frame(tv);
ok("turn X's replay shows its picture (top-left)", (await box(tv, "#replayCv", 0, 0, 0.4, 0.3)) > 0);
await tab.click("#gContinue");
await turnStart("wobbly");
await stroke(0.65, 0.7, 0.95, 0.9);                       // turn Y: bottom-right only
// Watch the TV's replay canvas on every frame (and every 10 ms) from the moment the between screen shows:
// in local mode the new drawing arrives in ~0.35 s, so a slower check would miss the old picture.
await tv.bringToFront();
await tv.evaluate(() => {
  window.__stale = 0; let until = 0;
  const look = () => {
    if (document.getElementById("scrBetween").hidden) return;
    if (!until) until = performance.now() + 1200;
    if (performance.now() > until) return;
    const c = document.getElementById("replayCv"), d = c.getContext("2d").getImageData(0, 0, Math.floor(c.width * 0.4), Math.floor(c.height * 0.3)).data;
    let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] < 300) n++;
    window.__stale = Math.max(window.__stale, n);
  };
  new MutationObserver(look).observe(document.getElementById("scrBetween"), { attributes: true });
  const t = setInterval(() => { look(); if (window.__stale < 0) clearInterval(t); }, 10);
});
for (let i = 0; i < 3 && (await T(() => window.__dp.play.phase)) === "draw"; i++) { await tab.click("#gGuessed"); await tab.waitForTimeout(250); }
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 4000 });
await tv.waitForTimeout(1400);
const stale = await tv.evaluate(() => window.__stale);
ok("turn Y's replay never shows turn X's picture first", stale === 0, "dark px in X's corner: " + stale);
ok("turn Y's replay starts with no old word label", await tv.isHidden("#bReveal"));
await tab.click("#gContinue");

// pause screen in team colours (owner round 10)
await tab.waitForSelector("#gPass", { state: "visible" });
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 8000 });
await tab.click("#gPause"); await tab.waitForTimeout(400);
const team = await T(() => window.__dp.play.turn && document.getElementById("gPauseWho").textContent);
const tabBg = await T(() => document.getElementById("gPauseScr").style.background);
ok("tablet pause: background in the playing team's colour", /255, 90, 95|45, 156, 255/.test(tabBg), tabBg);
ok("tablet pause: says whose turn it is", /קבוצת/.test(team), team);
ok("tablet pause: one coloured score chip per team", (await T(() => document.querySelectorAll("#gPauseScores .pchip").length)) === 2);
const tvBg = await tv.evaluate(() => getComputedStyle(document.getElementById("scrPause")).backgroundImage + " " + getComputedStyle(document.getElementById("scrPause")).backgroundColor);
ok("TV pause: background in the playing team's colour", /255, 90, 95|45, 156, 255/.test(tvBg), tvBg);
ok("TV pause: one coloured score chip per team", (await tv.evaluate(() => document.querySelectorAll("#pauseScores .ps").length)) === 2);
ok("TV pause: the playing team's chip stands out", (await tv.evaluate(() => document.querySelectorAll("#pauseScores .ps.now").length)) === 1);

// ---------- limited ink refills in a game started after ending one from the pause menu ----------
await tab.click("#gQuit");
await tab.waitForSelector("#gWin", { state: "visible", timeout: 4000 });
await tab.click("#gAgain");
await turnStart("inkLimit");
const inkPct = () => T(() => parseFloat(document.querySelector("#twInk i").style.width));
{                                                           // one long zig-zag line, finger down all the time
  const b = await tab.locator("#pad").boundingBox();
  await tab.mouse.move(b.x + 20, b.y + 20); await tab.mouse.down();
  for (let i = 0; i < 8; i++) await tab.mouse.move(b.x + (i % 2 ? 20 : b.width - 20), b.y + 20 + i * 12, { steps: 8 });
  await tab.mouse.up();
}
ok("limited ink: emptied", (await inkPct()) <= 1, String(await inkPct()));
await tab.waitForTimeout(2000);
ok("limited ink: refills after the finger lifts (new game after 🏁 from the pause menu)", (await inkPct()) >= 30, String(await inkPct()));

console.log(results.join("\n"));
if (errors.length) console.log("ERRORS:\n" + errors.join("\n"));
await browser.close();
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
