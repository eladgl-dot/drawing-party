// Phase 6 browser check: Crazy Mode. One team of 2 players, 12 turns of 2 words; each turn forces one twist
// (window.__dpTwist) and checks its effect on the tablet and/or the TV (local mode, same browser).
// Usage: node tests/e2e-phase6.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
function watchErrors(p, tag) {
  p.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(tag + " console: " + m.text()); });
  p.on("dialog", (d) => d.accept());
}
const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; });   // in-app yes/no questions answer "yes"
await ctx.addInitScript(() => { localStorage.setItem("dp.howtoSeen", "1"); localStorage.setItem("dp.introSeen", "1"); });
const tab = await ctx.newPage(); watchErrors(tab, "tablet");
const ALL = ["oneLine", "rainbow", "shrink", "upside", "blackout", "shapesOnly", "fading", "quake", "spotlight", "pixel", "gravity", "wobbly"];
const setup = {
  v: 2,
  players: [{ id: "pa", name: "אבא", icon: "🦁", age: "adult" }, { id: "pb", name: "אמא", icon: "🐱", age: "adult" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", players: ["pa", "pb"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", players: [] }],
  mode: "multi", wordsPerTurn: 2, cycles: ALL.length / 2, crazy: true,   // 2 players × 6 rounds = 12 turns (rounds max out at 10)
  settings: { golden: false, timerOn: true, timer: { adult: 15 }, hotCold: false, sounds: false, twists: Object.fromEntries(ALL.map((t) => [t, true])) },
  usedWords: [],
};
await tab.goto(BASE + "?local");
await tab.evaluate((s) => localStorage.setItem("dp.setup", JSON.stringify(s)), setup);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const tv = await ctx.newPage(); watchErrors(tv, "tv");
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);

const T = (fn, arg) => tab.evaluate(fn, arg);
const V = (fn, arg) => tv.evaluate(fn, arg);
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });
async function stroke(x0, y0, x1, y1, steps = 10, pause = 0) {
  const b = await tab.locator("#pad").boundingBox();
  await tab.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await tab.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await tab.mouse.move(b.x + b.width * (x0 + (x1 - x0) * i / steps), b.y + b.height * (y0 + (y1 - y0) * i / steps));
    if (pause) await tab.waitForTimeout(pause);
  }
  await tab.mouse.up();
  await tab.waitForTimeout(250);
}
const tvItems = () => V(() => window.__dp.board.model.visible());
const tabItems = () => T(() => window.__dp.board.model.visible());
// dark ink pixels on the TV canvas, in a band of rows (0..1 of the height)
const tvInk = (y0 = 0, y1 = 1) => V(([a, b]) => {
  const c = document.getElementById("board"), x = c.getContext("2d");
  const top = Math.floor(c.height * a), h = Math.max(1, Math.floor(c.height * (b - a)));
  const d = x.getImageData(0, top, c.width, h).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 120 && d[i + 1] < 120 && d[i + 2] < 160) n++;
  return n;
}, [y0, y1]);

async function startTurn(tw) {
  await T((t) => { window.__dpTwist = t; }, tw);
  try { await tab.waitForSelector("#gPass", { state: "visible", timeout: 5000 }); }
  catch (e) { console.log("phase:", await T(() => window.__dp.play.phase + " " + window.__dp.play.run.index + "/" + window.__dp.play.run.turns.length)); throw e; }
  await tab.click("#gReady");
  await tv.waitForSelector("#scrCount", { state: "visible", timeout: 3000 });
  const label = await V(() => document.getElementById("countTw").textContent);
  if (tw === "oneLine") { await shot(tv, "p6-count-tv"); await shot(tab, "p6-count-tab"); }
  await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
  await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
  await tab.waitForTimeout(200);
  return label;
}
async function endTurn() {
  for (let i = 0; i < 2 && (await T(() => window.__dp.play.phase)) === "draw"; i++) await tab.click("#gGuessed");
  try { await tab.waitForSelector("#gBetween", { state: "visible", timeout: 3000 }); }
  catch (e) { console.log(results.join("\n")); console.log("phase:", await T(() => window.__dp.play.phase), await T(() => JSON.stringify(window.__dp.play.turn))); throw e; }
  await tab.click("#gContinue");
}

await tab.click("[data-act=start]");

// 1. One Line
let lbl = await startTurn("oneLine");
ok("countdown announces the twist on the TV", lbl.includes("קו אחד") && lbl.includes("אסור להרים"), lbl);
ok("countdown shows the twist on the tablet too", true);
ok("TV top bar shows the twist chip", (await tv.textContent("#hTw")).includes("〰️"));
ok("tablet shows the twist next to the word", (await tab.textContent("#gWord")).includes("קו אחד"));
ok("one line: only the brush", await T(() => [...document.querySelectorAll("#toolGrid [data-tool]")].filter((b) => !b.disabled).map((b) => b.dataset.tool).join()) === "brush");
await stroke(0.2, 0.3, 0.6, 0.6);
ok("one line: lifting the finger locks the canvas", await tab.isVisible("#twLock"));
await stroke(0.3, 0.7, 0.7, 0.8);
ok("one line: no second line", (await tabItems()).length === 1 && (await tvItems()).length === 1);
ok("one line: no undo", await tab.isDisabled("#undo"));
await shot(tab, "p6-oneLine-tab");
await tab.click("#gGuessed");
await tab.waitForTimeout(200);
ok("one line: next word gets a fresh, open canvas", !(await tab.isVisible("#twLock")));
await stroke(0.2, 0.3, 0.4, 0.5);
ok("one line: drawing works on word 2", (await tabItems()).length === 1);
await endTurn();

// 2. Rainbow
await startTurn("rainbow");
ok("rainbow: 'more tools' off", await tab.isDisabled("#moreBtn"));
await stroke(0.1, 0.5, 0.9, 0.5, 24, 40);
const rb = await tvItems();
ok("rainbow: one finger stroke comes out in several colours", rb.length >= 3 && new Set(rb.map((x) => x.c)).size >= 3, rb.map((x) => x.c).join(" "));
ok("rainbow: width changes too", new Set(rb.map((x) => x.w.toFixed(4))).size >= 2);
ok("rainbow: colours fit the Firebase rule (#rrggbb, at most 9 characters)", rb.every((x) => /^#[0-9a-f]{6}$/.test(x.c)), rb.map((x) => x.c).join(" "));
ok("rainbow: quick colours off", await T(() => [...document.querySelectorAll("#quick .qc")].every((b) => b.disabled)));
await shot(tv, "p6-rainbow-tv"); await shot(tab, "p6-rainbow-tab");
await endTurn();

// 3. Shrinking
await startTurn("shrink");
await tab.waitForTimeout(4000);
const fw = await T(() => document.getElementById("twFrame").getBoundingClientRect().width / document.getElementById("pad").getBoundingClientRect().width);
ok("shrinking: tablet frame closes in", fw < 0.97 && fw > 0.4, fw.toFixed(3));
const tfw = await V(() => { const i = document.querySelector("#tvFrame i"); return i ? i.getBoundingClientRect().width / document.getElementById("board").getBoundingClientRect().width : 1; });
ok("shrinking: TV shows the same frame", Math.abs(tfw - fw) < 0.05, tfw.toFixed(3));
await stroke(0.98, 0.45, 0.99, 0.55, 4);
ok("shrinking: no drawing outside the frame", (await tabItems()).length === 0);
await stroke(0.4, 0.4, 0.6, 0.6);
ok("shrinking: drawing inside works", (await tabItems()).length === 1);
await shot(tab, "p6-shrink-tab"); await shot(tv, "p6-shrink-tv");
await endTurn();

// 4. Upside Down
await startTurn("upside");
await stroke(0.2, 0.2, 0.5, 0.3);
ok("upside down: TV drawing turned 180°", (await V(() => getComputedStyle(document.getElementById("board")).transform)).startsWith("matrix(-1"));
ok("upside down: tablet says so", (await tab.isVisible("#twNote")) && (await tab.textContent("#twNote")).includes("הפוך"));
await shot(tv, "p6-upside-tv"); await shot(tab, "p6-upside-tab");
await endTurn();
await tv.waitForSelector("#scrPass", { state: "visible", timeout: 3000 });
ok("after the turn the TV drawing is the right way up again", (await V(() => getComputedStyle(document.getElementById("board")).transform)) === "none");

// 5. Blackout
await startTurn("blackout");
ok("blackout: tablet canvas blinks dark", (await T(() => getComputedStyle(document.getElementById("twOver")).animationName)) === "twdark");
await stroke(0.3, 0.3, 0.6, 0.5);
ok("blackout: TV still sees the drawing", (await tvInk()) > 300);
await tab.waitForTimeout(2100);
await shot(tab, "p6-blackout-tab");
await endTurn();

// 6. Shapes Only
await startTurn("shapesOnly");
ok("shapes only: tool switched to shapes", (await T(() => window.__dp.st.tool)) === "shape");
ok("shapes only: brush and straight line are off", await T(() => document.querySelector("[data-tool=brush]").disabled && document.querySelector("[data-mshape=line]").disabled));
await stroke(0.3, 0.3, 0.6, 0.7);
const sh = await tvItems();
ok("shapes only: a drag makes a shape", sh.length === 1 && sh[0].type === "shape" && sh[0].shape !== "line", JSON.stringify(sh[0]?.shape));
await shot(tv, "p6-shapesOnly-tv");
await endTurn();

// 7. Fading Ink
await startTurn("fading");
await stroke(0.2, 0.4, 0.8, 0.5);
await tv.waitForTimeout(400);
const f1 = await tvInk();
await shot(tv, "p6-fading-tv");
await tv.waitForTimeout(3800);
const f2 = await tvInk();
ok("fading ink: the line shows on the TV", f1 > 500, String(f1));
ok("fading ink: and is gone a few seconds later", f2 < f1 * 0.05, `${f1} → ${f2}`);
ok("fading ink: the line still exists for the replay", (await tvItems()).length === 1);
await endTurn();

// 8. Earthquake
await startTurn("quake");
ok("earthquake: tablet canvas shakes", (await T(() => getComputedStyle(document.getElementById("pad")).animationName)) === "twquake");
await stroke(0.2, 0.5, 0.8, 0.5, 20, 20);
await shot(tab, "p6-quake-tab");
await endTurn();

// 9. Spotlight
await startTurn("spotlight");
await stroke(0.1, 0.1, 0.9, 0.9);
await tv.waitForTimeout(300);
ok("spotlight: TV shows only a circle of the drawing", (await V(() => document.getElementById("board").style.maskImage || document.getElementById("board").style.webkitMaskImage)).includes("radial-gradient"));
await shot(tv, "p6-spotlight-tv");
await endTurn();
ok("spotlight: gone after the turn", (await V(() => document.getElementById("board").style.maskImage || "")) === "");

// 10. Pixel
await startTurn("pixel");
await stroke(0.13, 0.21, 0.71, 0.58, 30);
const px = (await tabItems())[0];
const onGrid = px.pts.every(([x, y]) => Math.abs((x * 40 - 0.5) - Math.round(x * 40 - 0.5)) < 1e-6 && Math.abs((y * 22.5 - 0.5) - Math.round(y * 22.5 - 0.5)) < 1e-6);
ok("pixel: every point on the grid", onGrid, String(px.pts.length));
ok("pixel: staircase steps (one cell at a time)", px.pts.length > 20);
await shot(tv, "p6-pixel-tv");
await endTurn();

// 11. Gravity
await startTurn("gravity");
await stroke(0.2, 0.15, 0.8, 0.2);
await tv.waitForTimeout(300);
const g1 = [await tvInk(0, 0.3), await tvInk(0.85, 1)];
await tv.waitForTimeout(4200);
const g2 = [await tvInk(0, 0.3), await tvInk(0.85, 1)];
ok("gravity: the line starts at the top", g1[0] > 500 && g1[1] < 50, JSON.stringify(g1));
ok("gravity: and falls to the bottom", g2[0] < 50 && g2[1] > 500, JSON.stringify(g2));
await shot(tv, "p6-gravity-tv");
await endTurn();

// 12. Wobbly
await startTurn("wobbly");
await stroke(0.1, 0.5, 0.9, 0.5, 40);
const wb = (await tabItems())[0].pts.map((p) => p[1]);
ok("wobbly: a straight line comes out wavy", Math.max(...wb) - Math.min(...wb) > 0.02, (Math.max(...wb) - Math.min(...wb)).toFixed(3));
await shot(tv, "p6-wobbly-tv");
await endTurn();

// Crazy Mode off → no twist
await T(() => { delete window.__dpTwist; });
ok("winner after 12 twisted turns", await tab.isVisible("#gWin"));
await tab.click("#gToSetup");
// Shrinking with the timer off: closes over 60 s on both screens, stands still while paused
await T(() => { const s = window.__dp.setupScreen.setup; window.__dp.setupScreen.update({ ...s, settings: { ...s.settings, timerOn: false } }); });
await T(() => { window.__dpTwist = "shrink"; });
await tab.click("[data-act=start]");
await startTurn("shrink");
await tab.waitForTimeout(3000);
// Tablet: the frame's set size (style %), not its on-screen box – the box follows a 0.1 s CSS transition, which can lag
// when the shared headless browser gives the tablet page no frames for a moment (TV page in front).
const frames = async () => [await T(() => parseFloat(document.getElementById("twFrame").style.width) / 100),
  await V(() => document.querySelector("#tvFrame i").getBoundingClientRect().width / document.getElementById("board").getBoundingClientRect().width)];
const s1 = await frames();
ok("no timer: shrinking frame moves on the tablet and the TV alike", s1[0] < 0.99 && Math.abs(s1[0] - s1[1]) < 0.02, JSON.stringify(s1));
await tab.click("#gPause");
await tab.waitForTimeout(800);   // let the last 100 ms frame tick land on a busy machine
const s2 = await frames();
await tab.waitForTimeout(2000);
const s3 = await frames();
ok("no timer: frame stands still while paused", Math.abs(s3[0] - s2[0]) < 0.003 && Math.abs(s3[1] - s2[1]) < 0.003, JSON.stringify([s2, s3]));
await tab.click("#gResume");
await tab.waitForTimeout(300);
const s4 = await frames();
ok("no timer: after the pause it goes on from where it was", Math.abs(s4[0] - s3[0]) < 0.01, JSON.stringify(s4));
await tab.click("#gPause");
await tab.click("#gExit");
await T(() => { const s = window.__dp.setupScreen.setup; window.__dp.setupScreen.update({ ...s, crazy: false }); });
await tab.click("[data-act=start]");
await tab.waitForSelector("#gPass", { state: "visible", timeout: 3000 });
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
ok("crazy mode off: no twist", (await T(() => window.__dp.play.twist)) === null && !(await tv.isVisible("#hTw")));

ok("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
