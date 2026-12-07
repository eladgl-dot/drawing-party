// Round 13 browser check: settings never scroll sideways, intro cards, "turn sideways" page, phone side tabs,
// phone drawing layout, how-to back/next on the device, two-finger zoom tip.
// Usage: node tests/e2e-round13.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
const SETUP = { players: [{ id: "pa", name: "אבא", icon: "🦁", age: "adult" }, { id: "pb", name: "נועה", icon: "🐶", age: "g36" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", logo: "🔥", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", logo: "🚀", players: ["pb"] }],
  mode: "single", wordsPerTurn: 1, cycles: 1, crazy: false,
  settings: { golden: false, timerOn: true, timer: { adult: 60, g36: 60, k: 60, teen: 60, g12: 60, vhard: 60 }, hotCold: true, sounds: false }, usedWords: [] };

async function open(w, h, touch, { intro = false, setup = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "he-IL", isMobile: touch, hasTouch: touch });
  await ctx.addInitScript(({ intro, setup }) => {
    window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; window.__dpNoTv = true;
    if (sessionStorage.getItem("r13init")) return;            // only the first load: later reloads keep what the page stored
    sessionStorage.setItem("r13init", "1");
    localStorage.setItem("dp.howtoSeen", "1");
    if (!intro) localStorage.setItem("dp.introSeen", "1");
    if (setup) localStorage.setItem("dp.setup", JSON.stringify(setup));
  }, { intro, setup });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`pageerror ${w}x${h}: ${e.message}`));
  await p.goto(BASE + "?local");
  await p.waitForFunction(() => window.__dp && window.__dp.play);
  return { ctx, p };
}

// ---------- 1. settings: no sideways scroll at any size ----------
for (const [w, h, t] of [[1280, 800, false], [1024, 600, false], [844, 390, true], [740, 360, true]]) {
  const { ctx, p } = await open(w, h, t);
  await p.evaluate(() => document.getElementById("sOpenSettings").click());
  await p.waitForSelector(".sheet .box");
  const [sw, cw] = await p.$eval(".sheet .box", (b) => [b.scrollWidth, b.clientWidth]);
  ok(`settings ${w}x${h}: no sideways scroll`, sw <= cw, `${sw}/${cw}`);
  ok(`settings ${w}x${h}: timers 3 per row`, (await p.$eval(".agegrid", (g) => getComputedStyle(g).gridTemplateColumns.split(" ").length)) === 3);
  ok(`settings ${w}x${h}: '👋 היכרות' button`, await p.isVisible("[data-intro]"));
  await ctx.close();
}

// ---------- 2. intro: 3 cards, back/next, once per device, again from ⚙️ ----------
{
  const { ctx, p } = await open(1280, 800, false, { intro: true });
  ok("intro shows on first visit", (await p.textContent("#welcomeUi")).includes("ברוכים הבאים"));
  await p.click("#wNext");
  const c2 = await p.textContent("#welcomeUi");
  ok("intro card 2: Android tablet recommended, iPhone not yet", c2.includes("טאבלט אנדרואיד") && c2.includes("מומלץ") && c2.includes("אייפון"));
  await p.click("#wNext");
  const c3 = await p.textContent("#welcomeUi");
  ok("intro card 3: sideways + zoom + home screen", c3.includes("לרוחב") && c3.includes("שתי אצבעות") && c3.includes("מסך הבית"));
  await p.screenshot({ path: `${OUT}/r13-intro3.png` });
  await p.click("#wNo");
  await p.reload(); await p.waitForFunction(() => window.__dp && window.__dp.play);
  ok("intro: not again after a reload", !(await p.isVisible("#welcomeUi")));
  await p.click("#sOpenSettings"); await p.click("[data-intro]");
  ok("intro: ⚙️ → היכרות opens it again", (await p.isVisible("#welcomeUi")) && !(await p.isVisible(".sheet")));
  await ctx.close();
}

// ---------- 3. turn sideways: upright touch only, skip link ----------
{
  const { ctx, p } = await open(390, 844, true);
  ok("upright phone: 'turn sideways' page", await p.isVisible("#rotUi"));
  await p.screenshot({ path: `${OUT}/r13-rotate.png` });
  await p.click("#rotSkip");
  ok("upright phone: 'להמשיך בכל זאת' hides it", !(await p.isVisible("#rotUi")));
  ok("upright phone: header wraps, ⚙️ reachable", await p.$eval("#sOpenSettings", (b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  await ctx.close();
  const t = await open(1280, 800, false);
  ok("tablet sideways: no 'turn sideways' page", !(await t.p.isVisible("#rotUi")));
  await t.ctx.close();
}

// ---------- 4. phone menu: side tabs, one card at a time, ▶ under the tabs ----------
{
  const { ctx, p } = await open(844, 390, true, { setup: SETUP });
  ok("phone: side tabs shown", await p.isVisible("#sTabs"));
  ok("phone: players card only", (await p.isVisible("[data-tab=players].card")) && !(await p.isVisible("[data-tab=teams].card")) && !(await p.isVisible("#sGame")));
  ok("phone: tab counts", (await p.textContent("#sTabP")) === "2" && (await p.textContent("#sTabT")) === "2");
  await p.click("#sTabs [data-tab=teams]");
  ok("phone: teams tab", (await p.isVisible("[data-tab=teams].card")) && !(await p.isVisible("[data-tab=players].card")));
  await p.click("#sTabs [data-tab=game]");
  ok("phone: game tab, its own ▶ hidden (the rail has it)", (await p.isVisible("#sGame")) && !(await p.isVisible("#sGame .start")));
  ok("phone: ▶ visible on the rail", await p.isVisible("#sStart2"));
  await p.screenshot({ path: `${OUT}/r13-phone-menu.png` });
  // ---------- 5. phone drawing: bigger board, tools on the right, nothing off screen ----------
  await p.click("#sStart2");
  await p.waitForSelector("#gPass", { state: "visible" });
  await p.click("#gReady");
  await p.waitForSelector("#gCount", { state: "hidden", timeout: 8000 });
  await p.waitForTimeout(300);
  const pad = await p.$eval("#pad", (e) => e.getBoundingClientRect().width);
  ok("phone drawing: board at least 560 px wide (was 370)", pad >= 560, String(Math.round(pad)));
  const off = await p.evaluate(() => [...document.querySelectorAll("#tbar button, #gActs .act, .gtop > *")].filter((e) => e.offsetWidth)
    .filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map((e) => e.id || e.className));
  ok("phone drawing: no button off the screen", off.length === 0, off.join(","));
  ok("phone drawing: tools column right of the board", await p.evaluate(() => document.getElementById("tbar").getBoundingClientRect().left >= document.getElementById("pad").getBoundingClientRect().right));
  ok("zoom tip on a phone's first turn", (await p.isVisible("#zoomTip")) && (await p.textContent("#zoomTip")).includes("שתי אצבעות"));
  await p.screenshot({ path: `${OUT}/r13-phone-draw.png` });
  ok("zoom tip counted", (await p.evaluate(() => localStorage.getItem("dp.zoomTips"))) === "1");
  await p.click("#moreBtn");
  const [psw, pcw] = await p.$eval("#toolsPop", (e) => [e.scrollWidth, e.clientWidth]);
  ok("⋯ pop-up: no sideways scroll", psw <= pcw, `${psw}/${pcw}`);
  ok("⋯ pop-up: on screen", await p.$eval("#toolsPop", (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  await p.click("#moreBtn");
  await p.click("#gPause"); await p.waitForTimeout(200);
  ok("phone pause menu fits without scrolling", await p.$eval("#gPauseScr", (e) => e.scrollHeight <= e.clientHeight + 1));
  await ctx.close();
}

// ---------- tablet: unchanged layout, zoom tip once ----------
{
  const { ctx, p } = await open(1280, 800, false, { setup: SETUP });
  ok("tablet: no side tabs", !(await p.isVisible("#sTabs")));
  ok("tablet: 3 cards side by side", (await p.$$eval("#setup main > .card", (c) => c.filter((x) => x.offsetWidth).length)) === 3);
  await p.evaluate(() => window.__dp.showScreen("draw"));
  ok("tablet: zoom tip on the first drawing", await p.isVisible("#zoomTip"));
  ok("tablet: tool bar under the board", await p.evaluate(() => document.getElementById("tbar").getBoundingClientRect().top >= document.getElementById("pad").getBoundingClientRect().bottom - 1));
  await p.evaluate(() => { window.__dp.showScreen("setup"); document.getElementById("zoomTip")?.remove(); window.__dp.showScreen("draw"); });
  ok("tablet: zoom tip only once", !(await p.isVisible("#zoomTip")));
  // ---------- how-to on this device: back / pause / next ----------
  await p.evaluate(() => window.__dp.showScreen("setup"));
  await p.click("#sHow"); await p.click("#hHere"); await p.waitForTimeout(400);
  ok("how-to here: back disabled on chapter 1", await p.isDisabled("#hhPrev"));
  const t1 = await p.textContent(".howto .cap .tx");
  await p.click("#hhNext"); await p.waitForTimeout(300);
  const t2 = await p.textContent(".howto .cap .tx");
  ok("how-to here: next jumps a chapter", t1 !== t2, t2);
  await p.click("#hhPrev"); await p.waitForTimeout(300);
  ok("how-to here: back returns", (await p.textContent(".howto .cap .tx")) === t1);
  await p.click("#hhPause"); await p.waitForTimeout(200);
  ok("how-to here: pause shows ⏸ בהפסקה", await p.isVisible(".howto .paused"));
  await p.screenshot({ path: `${OUT}/r13-howto-here.png` });
  await p.click(".hclose");
  ok("how-to here: ✕ closes", !(await p.isVisible("#howtoUi")));
  await ctx.close();
}

ok("no page errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
await browser.close();
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
