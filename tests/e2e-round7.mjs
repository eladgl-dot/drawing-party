// Round 7 browser check (local mode): in-app yes/no dialogs, quick colours, tool reset per turn,
// clear/undo order, gender-neutral TV header, tie screen fits the TV.
// Usage: node tests/e2e-round7.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
await ctx.addInitScript(() => { window.__dpNoCard = true; localStorage.setItem("dp.howtoSeen", "1"); localStorage.setItem("dp.introSeen", "1"); });
const errors = [];
let browserDialogs = 0;
const watch = (p, tag) => {
  p.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(tag + " console: " + m.text()); });
  p.on("dialog", (d) => { browserDialogs++; d.accept(); });
};
const tab = await ctx.newPage(); watch(tab, "tablet");
const setup = { v: 2,
  players: [{ id: "pa", name: "ליב", age: "adult" }, { id: "pb", name: "נועה", age: "k" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", players: ["pb"] }],
  mode: "multi", wordsPerTurn: 1, cycles: 1,
  settings: { golden: false, timerOn: true, timer: { adult: 60, k: 60 }, showCategory: true, hotCold: true, tvDark: true }, usedWords: [] };
await tab.goto(BASE + "?local");
await tab.evaluate((s) => { localStorage.clear(); localStorage.setItem("dp.howtoSeen", "1"), localStorage.setItem("dp.introSeen", "1"); localStorage.setItem("dp.setup", JSON.stringify(s)); }, setup);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const tv = await ctx.newPage(); watch(tv, "tv");
await tv.setViewportSize({ width: 1920, height: 1080 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);

const T = (fn, arg) => tab.evaluate(fn, arg);
const items = () => T(() => window.__dp.board.model.visible().length);
async function stroke(x0, y0, x1, y1) {
  const b = await tab.locator("#pad").boundingBox();
  await tab.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await tab.mouse.down();
  for (let i = 1; i <= 8; i++) await tab.mouse.move(b.x + b.width * (x0 + (x1 - x0) * i / 8), b.y + b.height * (y0 + (y1 - y0) * i / 8));
  await tab.mouse.up();
}

// ---------- turn 1 ----------
await tab.click("[data-act=start]");
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 3000 });
ok("TV pass screen: gender-neutral \"התור של\"", (await tv.textContent("#passTop")).includes("התור של"));
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
const head = await tv.textContent("#hTeam");
ok("TV header: \"🎨 התור של ליב\" (no מצייר)", head.includes("התור של") && head.includes("ליב") && !head.includes("מצייר"), head);

// clear is the outer button, undo next to it (RTL: clear further right)
const cx = (await tab.locator("#clear").boundingBox()).x, ux = (await tab.locator("#undo").boundingBox()).x;
ok("clear and undo swapped (clear on the outside)", cx > ux, `clear ${cx} undo ${ux}`);

// quick colours
ok("4 quick colours in the tool bar", (await tab.locator("#quick .qc[data-c]").count()) === 4);
await T(() => window.__dp.setTool("erase"));
await tab.click("#quick .qc[title='אדום']");
ok("quick colour: picks the colour and the brush", (await T(() => window.__dp.st.color + " " + window.__dp.st.tool)) === "#ff5a5f brush");
ok("quick colour: marked as chosen", await tab.locator("#quick .qc[title='אדום']").evaluate((b) => b.classList.contains("on")));
await stroke(0.2, 0.3, 0.6, 0.5);
ok("stroke drawn", (await items()) === 1);
await tab.screenshot({ path: `${OUT}/r7-tab-quick.png` });

// in-app dialog for clear: "no" keeps the drawing, "yes" clears it, Chrome's dialog never shows
await tab.click("#clear");
await tab.waitForSelector(".askUi", { state: "visible", timeout: 2000 });
ok("clear asks in an in-app dialog", (await tab.textContent(".askUi h3")).includes("לנקות"));
await tab.screenshot({ path: `${OUT}/r7-tab-dialog.png` });
await tab.click(".askUi [data-a='0']");
ok("dialog: \"ביטול\" keeps the drawing", (await items()) === 1 && (await tab.locator(".askUi").count()) === 0);
await tab.click("#clear");
await tab.click(".askUi [data-a='1']");
await tab.waitForTimeout(150);
ok("dialog: \"כן\" clears the drawing", (await items()) === 0);

// shapes only has no brush: a quick colour changes the colour, not the tool (review fix)
await T(() => window.__dp.setTwist("shapesOnly", { at: 0, state: () => ({}) }));
await T(() => window.__dp.setTool("strokeErase"));
await tab.click("#quick .qc[title='כחול']");
ok("shapes only: quick colour keeps a shapes-only tool", (await T(() => window.__dp.st.tool + " " + window.__dp.st.color)) === "strokeErase #2d9cff");
await T(() => window.__dp.setTwist(null));

// pause menu: hot/cold toggle there; end-turn asks in-app
await tab.click("#gPause");
ok("pause menu has the hot/cold toggle", (await tab.textContent("#gPauseBox, #gPauseScr, body")).includes("כפתורי חם/קר"));
await tab.click("#gResume");
await T(() => window.__dp.setTool("erase"));
await T(() => window.__dp.setColor("#22b573"));
// a question left open when the turn ends is closed, and answers "no" (review fix)
await stroke(0.2, 0.3, 0.6, 0.5);
await tab.click("#clear");
await tab.waitForSelector(".askUi", { state: "visible", timeout: 2000 });
await T(() => document.getElementById("gGuessed").click());   // the turn ends under the open question
await tab.waitForSelector("#gBetween", { state: "visible", timeout: 3000 });
ok("turn end closes an open question", (await tab.locator(".askUi").count()) === 0);
const cvLeft = await T(() => window.__dp.cv);
ok("…and the finished drawing was not cleared", (await T(() => window.__dp.board.model.visible().length)) >= 1, cvLeft);
await tab.click("#gContinue");

// ---------- turn 2: tools start fresh ----------
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
ok("new turn: tool back to the black brush", (await T(() => window.__dp.st.tool + " " + window.__dp.st.color)) === "brush #1f2140");

// "end the game" asks in-app; "ביטול" keeps playing. Then a point here too → tie 1:1
await tab.click("#gPause"); await tab.click("#gQuit");
ok("end game asks in an in-app dialog", (await tab.textContent(".askUi h3")).includes("לסיים את המשחק"));
await tab.click(".askUi [data-a='0']");
ok("dialog \"ביטול\": still paused, game goes on", (await T(() => window.__dp.play.phase)) === "pause");
await tab.click("#gResume");
await tab.click("#gGuessed");
await tab.waitForSelector("#gBetween", { state: "visible", timeout: 3000 });
await tab.click("#gContinue");
// round 11: with drawings the end screen is the slideshow, the winner title + bars sit in its side panel
await tv.waitForFunction(() => !document.getElementById("scrWin").hidden || !document.getElementById("scrShow").hidden, null, { timeout: 3000 });
await tv.waitForTimeout(800);
const fit = await tv.evaluate(() => {
  const show = !document.getElementById("scrShow").hidden;
  const h = document.getElementById(show ? "sWinWho" : "winWho"), r = h.getBoundingClientRect();
  const box = show ? h.parentElement.getBoundingClientRect() : { left: 0, right: innerWidth };
  const names = [...document.querySelectorAll(show ? "#sWinBars .bar>span" : "#winBars .bar>span")].map((s) => s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().right <= s.nextElementSibling.getBoundingClientRect().left + 1 || s.getBoundingClientRect().left >= s.nextElementSibling.getBoundingClientRect().right - 1);
  return { inside: r.left >= box.left - 1 && r.right <= box.right + 1 && h.scrollWidth <= h.clientWidth + 1, names, text: h.textContent };
});
ok("tie title fits inside the TV", fit.inside && fit.text.startsWith("תיקו"), fit.text);
ok("team names on the bars are whole (not under the bar)", fit.names.length === 2 && fit.names.every(Boolean), JSON.stringify(fit.names));
await tv.screenshot({ path: `${OUT}/r7-tv-tie.png` });

ok("no Chrome dialogs used", browserDialogs === 0, String(browserDialogs));
ok("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
