// Round 8 browser check (local mode): tablet layout (game column left, tool bar under the canvas), quick tools,
// give up, golden word, Crazy Mode +30 s, Wiper twist on tablet + TV, TV between turns (drawing right + QR),
// gallery (save, grid, big view, clear), TV slideshow after the winner, team logo + colour, phone clip page.
// Usage: node tests/e2e-round8.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
// playwright-core is not a project dependency: set PW_DIR to a folder whose node_modules has it.
import { createRequire } from "node:module";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/");
const { chromium } = require("playwright-core");

const BASE = `http://127.0.0.1:${process.argv[2] || 8766}/`;
const OUT = process.argv[3] || ".";
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);

const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
await ctx.addInitScript(() => { localStorage.setItem("dp.howtoSeen", "1"), localStorage.setItem("dp.introSeen", "1"); window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; });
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
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", logo: "🔥", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", logo: "🚀", players: ["pb"] }],
  mode: "single", wordsPerTurn: 2, cycles: 1, crazy: false,
  settings: { golden: false, timerOn: true, timer: { adult: 60, k: 60 }, showCategory: false, hotCold: true, sounds: true }, usedWords: [], gallery: [] };
await tab.goto(BASE + "?local");
await tab.evaluate((s) => { localStorage.clear(); localStorage.setItem("dp.howtoSeen", "1"), localStorage.setItem("dp.introSeen", "1"); localStorage.setItem("dp.setup", JSON.stringify(s)); }, setup);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const tv = await ctx.newPage(); watch(tv, "tv");
await tv.setViewportSize({ width: 1920, height: 1080 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);

const T = (fn, arg) => tab.evaluate(fn, arg);
const V = (fn, arg) => tv.evaluate(fn, arg);
const S = () => T(() => window.__dp.setupScreen.setup);
const plain = (t) => t.replace(/[⁦-⁩]/g, "").trim();
async function stroke(x0, y0, x1, y1, n = 10) {
  const b = await tab.locator("#pad").boundingBox();
  await tab.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await tab.mouse.down();
  for (let i = 1; i <= n; i++) await tab.mouse.move(b.x + b.width * (x0 + (x1 - x0) * i / n), b.y + b.height * (y0 + (y1 - y0) * i / n));
  await tab.mouse.up();
}
async function startTurn() {
  await tab.waitForSelector("#gPass", { state: "visible", timeout: 4000 });
  await tab.click("#gReady");
  await tab.waitForSelector("#gCount", { state: "visible", timeout: 3000 });
}
async function drawPhase() {
  await tab.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
  await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
}
const box = (sel, page = tab) => page.locator(sel).boundingBox();

// ---------- team logo + colour on the main screen ----------
await tab.click(".team[data-tid=t1] .tlogo");
await tab.waitForSelector(".tpick", { state: "visible", timeout: 2000 });
ok("team picker: the other team's colour is greyed out", await tab.locator(".tpick [data-color='#2d9cff']").isDisabled());
await tab.screenshot({ path: `${OUT}/r8-tab-teampick.png` });
await tab.click(".tpick [data-logo='🎸']");
ok("team picker: logo chosen", (await S()).teams[0].logo === "🎸");
await tab.click(".team[data-tid=t1] .tlogo");
await tab.click(".tpick [data-color='#ff6fb5']");
let s = await S();
ok("team picker: colour chosen and the name follows it", s.teams[0].color === "#ff6fb5" && s.teams[0].name === "הוורודים", s.teams[0].name);
ok("team card shows the logo", (await tab.textContent(".team[data-tid=t1] .tlogo")).includes("🎸"));

// ---------- settings: golden word switch under "advanced" ----------
await tab.click("#sOpenSettings");
const goldRow = tab.locator(".sheet .row", { hasText: "מילת זהב" });
ok("settings: golden word switch under advanced", (await goldRow.count()) === 1 && (await goldRow.locator(".switch").getAttribute("aria-checked")) === "false");
await tab.click(".sheet [data-close]");

// ---------- turn 1 (ליב, golden, Crazy +30 s, give up) ----------
await T(() => { const x = window.__dp.setupScreen.setup; window.__dp.setupScreen.update({ ...x, crazy: true }); });
await T(() => { window.__dpTwist = "wiper"; window.__dpGold = true; });
await tab.click("[data-act=start]");
await startTurn();
await tv.waitForSelector("#scrCount", { state: "visible", timeout: 3000 });
ok("golden: TV turn start has the gold backdrop", await tv.locator("#scrCount.golden").isVisible() && await tv.locator("#countGold").isVisible());
ok("golden: tablet countdown is gold too", await tab.locator("#gCount.golden").isVisible());
await tv.screenshot({ path: `${OUT}/r8-tv-golden.png` });
ok("golden: TV plays the golden sound", (await V(() => window.__dp.sfx.log.join())).includes("golden"));
await drawPhase();
ok("golden: TV shows ⭐ ×2 during the turn", await tv.locator("#hGold").isVisible());
ok("golden: tablet word is marked gold", await tab.locator("#gWord.golden").isVisible());
const t0 = plain(await tab.textContent("#gTimer"));
ok("Crazy Mode: 60 s + 30 s = 1:30 on the clock", /^(1:30|1:2\d)$/.test(t0), t0);

// layout: game column left of the canvas, tool bar under it, nothing over the drawing
const pad = await box("#pad"), acts = await box("#gActs"), bar = await box("#tbar");
ok("layout: game buttons in a column left of the canvas", acts.x + acts.width <= pad.x + 1 && acts.height > 400, JSON.stringify({ acts, pad }));
ok("layout: tool bar under the canvas", bar.y >= pad.y + pad.height - 1 && bar.y + bar.height <= 800, JSON.stringify({ bar, pad }));
ok("layout: give-up button in the column", await tab.locator("#gActs #gGiveUp").isVisible());
const cx = (await box("#clear")).x, ux = (await box("#undo")).x;
ok("tool bar: clear stays the outer button (round 7)", cx > ux);
await tab.screenshot({ path: `${OUT}/r8-tab-draw.png` });

// quick tools
await tab.click("#toolGrid [data-tool=erase]");
ok("bar: eraser starts thick", (await T(() => window.__dp.st.tool + " " + window.__dp.st.eraseN)) === "erase 30");
await tab.click("#sizes [data-size='0']");
ok("bar: size dots set the eraser size", (await T(() => window.__dp.st.eraseN)) === 8);
await tab.click("#toolGrid [data-tool=brush]");
await tab.click("#sizes [data-size='2']");
ok("bar: size dots set the brush width", (await T(() => window.__dp.st.brushN)) === 10);
await tab.click("#curColor");
ok("bar: the current-colour circle opens all colours", await tab.locator("#toolsPop").isVisible());
await tab.click("#moreTools [data-mshape=rect]");
ok("more: picking a shape sets the shape tool and closes", (await T(() => window.__dp.st.tool + " " + window.__dp.st.shape)) === "shape rect" && await tab.locator("#toolsPop").isHidden());
await tab.click("#toolGrid [data-tool=brush]");

// Wiper: draw, wait for a sweep, check tablet + TV
await stroke(0.55, 0.25, 0.55, 0.75, 12);
await stroke(0.7, 0.3, 0.85, 0.3, 8);
await tab.waitForFunction(() => window.__dp.board.model.layers().some((x) => x.type === "wipe"), null, { timeout: 9500 });
await tab.waitForTimeout(250);
await tab.screenshot({ path: `${OUT}/r8-tab-wiper-mid.png` });
await tv.screenshot({ path: `${OUT}/r8-tv-wiper-mid.png` });
await tab.waitForTimeout(1200);
ok("wiper: the sweep reached the TV", await V(() => window.__dp.board.model.layers().some((x) => x.type === "wipe")));
ok("wiper: TV played the swish", (await V(() => window.__dp.sfx.log.join())).includes("swish"));
const smear = async (page) => page.evaluate(() => {          // paint found left of the vertical line (x = 0.55) where nothing was drawn
  const px = window.__dp.board.pixels(), W = 1920, y = Math.round(1080 * 0.5);
  let n = 0;
  for (let x = Math.round(W * 0.45); x < Math.round(W * 0.54); x++) { const i = (y * W + x) * 4; if (px[i] < 250 || px[i + 1] < 250) n++; }
  return n;
});
const smT = await smear(tab), smV = await smear(tv);
const lineA = async (page) => page.evaluate(() => { const px = window.__dp.board.pixels(), i = (540 * 1920 + 1056) * 4; return px[i]; });
ok("wiper: ink is dragged to the left (tablet)", smT > 40, String(smT));
ok("wiper: TV shows the same smear", smV > 40 && Math.abs(smT - smV) < Math.max(25, smT * 0.25), `${smT} / ${smV}`);
const la = await lineA(tab);
ok("wiper: the line itself is thinned (lighter than the ink)", la > 70 && la < 245, String(la));
await tv.screenshot({ path: `${OUT}/r8-tv-wiper.png` });
await tab.screenshot({ path: `${OUT}/r8-tab-wiper.png` });

// round 9 bug "no wiper came": a finger that stays down (or whose "lift" got lost on the tablet) must not stop the wiper.
// The sweep comes anyway and splits the line, so the TV and a rebuilt picture still match the tablet.
const wipes = () => T(() => window.__dp.board.model.layers().filter((x) => x.type === "wipe").length);
const w0 = await wipes();
{
  const b = await tab.locator("#pad").boundingBox();
  await tab.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.85);
  await tab.mouse.down();
  for (let i = 0; i < 100 && (await wipes()) === w0; i++) {
    await tab.mouse.move(b.x + b.width * (0.2 + 0.6 * ((i % 50) / 50)), b.y + b.height * (0.85 - 0.002 * i));
    await tab.waitForTimeout(100);
  }
  for (let i = 0; i < 5; i++) { await tab.mouse.move(b.x + b.width * (0.3 + i * 0.05), b.y + b.height * 0.6); await tab.waitForTimeout(60); }
  ok("wiper: comes even while the finger stays down", (await wipes()) > w0, `${w0} → ${await wipes()}`);
  await tab.mouse.up();
}
await tab.waitForTimeout(1500);
const sameAll = await T(async () => {    // the live picture equals the picture rebuilt from the ops (what the replay / gallery show)
  const live = window.__dp.board.pixels();
  const { createBoard } = await import("./js/board.js");
  const fresh = createBoard(document.createElement("canvas"), { wipeMs: 0 });
  fresh.load(window.__dp.store.get(window.__dp.cv));
  const again = fresh.pixels();
  let diff = 0;
  for (let i = 0; i < live.length; i += 4) if (Math.abs(live[i] - again[i]) > 24) diff++;
  return diff;
});
ok("wiper: live picture = rebuilt picture after a sweep mid-stroke", sameAll < 400, String(sameAll));
const tvDiff = await (async () => {
  const a = await T(() => Array.from(window.__dp.board.pixels().filter((_, i) => i % 4 === 0 && (i / 4) % 7 === 0)));
  const v = await V(() => Array.from(window.__dp.board.pixels().filter((_, i) => i % 4 === 0 && (i / 4) % 7 === 0)));
  let d = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - v[i]) > 24) d++;
  return d;
})();
ok("wiper: the TV shows the same picture as the tablet", tvDiff < 200, String(tvDiff));

// give up (single word): asks, then the turn ends as missed
await tab.click("#gGiveUp");
await tab.waitForSelector("#gBetween", { state: "visible", timeout: 3000 });
ok("give up: the turn ends, word missed, no points", (await tab.textContent("#gResTitle")).includes("לא ניחשו") && (await S()).gallery.length === 1);
await tv.waitForSelector("#scrBetween", { state: "visible", timeout: 3000 });
await tv.waitForTimeout(2200);
const rp = await box(".split .replay", tv), info = await box(".split .info", tv);
ok("TV between turns: drawing on the right and bigger", rp.x > info.x && rp.width > info.width * 1.4, JSON.stringify({ rp: rp.width, info: info.width }));
ok("TV between turns: QR code for the video", await tv.locator("#bQr canvas").isVisible());
const qrUrl = await tv.getAttribute("#bQr", "data-url");
ok("QR link: clip page with session, canvas and word", /clip\.html\?s=[a-z0-9]+&c=[a-z0-9]+&w=/.test(qrUrl || ""), qrUrl);
ok("TV between turns: team logo on the scores", (await tv.textContent("#bBars")).includes("🎸"));
await tv.screenshot({ path: `${OUT}/r8-tv-between.png` });

// ---------- phone clip page (same browser, local mode) ----------
const clip = await ctx.newPage(); watch(clip, "clip");
await clip.setViewportSize({ width: 400, height: 860 });
await clip.goto(qrUrl.replace("clip.html?", "clip.html?local&"));
await clip.waitForSelector("#save", { state: "visible", timeout: 20000 }).catch(() => {});
const clipState = await clip.evaluate(() => ({ status: document.getElementById("status").textContent, href: document.getElementById("save").href, name: document.getElementById("save").download,
  ops: window.__clip ? window.__clip.ops.length : 0 }));
ok("clip page: the drawing loads on the phone", clipState.ops > 0, String(clipState.ops));
ok("clip page: the video is ready to save", clipState.href.startsWith("blob:") && /\.(mp4|webm)$/.test(clipState.name), `${clipState.status} ${clipState.name}`);
await clip.screenshot({ path: `${OUT}/r8-phone-clip.png` });
// round 9 bug: the saved file held only ~3 s. Play the saved file in a fresh video element and read its real length.
const vlen = await clip.evaluate(async () => {
  const url = document.getElementById("save").href;
  const v = Object.assign(document.createElement("video"), { muted: true, preload: "metadata", src: url });
  await new Promise((r) => { v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 5000); });
  const meta = v.duration;
  if (!isFinite(v.duration)) { v.currentTime = 1e9; await new Promise((r) => { v.ondurationchange = r; setTimeout(r, 3000); }); }
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  window.__clipBytes = buf;
  const boxes = []; const dv = new DataView(buf.buffer);   // top-level MP4 boxes (moof = fragmented file)
  for (let o = 0; o + 8 <= buf.length && boxes.length < 400;) { const n = dv.getUint32(o); const t = String.fromCharCode(...buf.slice(o + 4, o + 8)); boxes.push(t); if (n < 8) break; o += n; }
  const count = {}; boxes.forEach((b) => count[b] = (count[b] || 0) + 1);
  return { meta, real: v.duration, type: (await (await fetch(url)).blob()).type, boxes: count };
});
if (process.env.SAVE_CLIP) {        // writes a recorded file for the unit test of the MP4 fix
  const b64 = await clip.evaluate(() => { let s = ""; const b = window.__clipRaw || window.__clipBytes; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); });
  (await import("node:fs")).writeFileSync(process.env.SAVE_CLIP, Buffer.from(b64, "base64"));
}
ok("clip page: the saved video holds the whole replay (≥ 8 s) and says so in its header", vlen.real >= 8 && isFinite(vlen.meta) && vlen.meta >= 8, JSON.stringify(vlen));
ok("clip page: the saved MP4 is one piece (no fragments a phone gallery would cut at 3 s)", vlen.type !== "video/mp4" || (!vlen.boxes.moof && vlen.boxes.mdat === 1), JSON.stringify(vlen.boxes));
await clip.close();

// ---------- turn 2 (נועה): normal word, guessed ----------
await T(() => { window.__dpGold = false; window.__dpTwist = "fading"; });
await tab.click("#gContinue");
await startTurn();
await drawPhase();
ok("not golden: no ⭐ on the TV", await tv.locator("#hGold").isHidden());
await stroke(0.3, 0.3, 0.6, 0.6);
await tab.click("#gGuessed");
await tab.waitForSelector("#gBetween", { state: "visible", timeout: 3000 });
await tab.click("#gContinue");
await tv.waitForFunction(() => !document.getElementById("scrWin").hidden || !document.getElementById("scrShow").hidden, null, { timeout: 3000 });   // round 11: the slideshow is the end screen
ok("gallery: both drawings saved", (await S()).gallery.length === 2);

// TV slideshow after the winner
await tv.waitForFunction(() => window.__dp.show, null, { timeout: 12000 }).catch(() => {});
ok("TV: the end screen is the slideshow of the game's drawings, with the winner + results on the side (round 11)", await V(() => window.__dp.show) && await tv.locator("#scrShow").isVisible() && await tv.locator("#sWin").isVisible() && (await V(() => document.querySelectorAll("#sWinBars .bar").length)) === 2);
await tv.waitForTimeout(2500);
ok("TV slideshow: QR for each drawing", await tv.locator("#sQr canvas").isVisible());
await tv.screenshot({ path: `${OUT}/r8-tv-slideshow.png` });

// tablet gallery from the winner screen
await tab.click("#gGallery");
await tab.waitForSelector("#galUi", { state: "visible", timeout: 2000 });
ok("gallery: opens with 2 drawings", (await tab.locator(".galcard").count()) === 2);
await tab.waitForTimeout(800);
const thumb = await tab.evaluate(() => {
  const c = document.querySelector(".galcard canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200) ink++;
  return ink;
});
ok("gallery: thumbnails show the drawings", thumb > 50, String(thumb));
await tab.screenshot({ path: `${OUT}/r8-tab-gallery.png` });
await tab.click(".galcard >> nth=0");
await tab.waitForSelector(".galbig", { state: "visible", timeout: 2000 });
ok("gallery: big view – with a TV the drawing and its QR go to the TV (round 9)", (await tab.locator(".galbig .gbtv").isVisible()) && (await tv.locator("#sQr canvas").isVisible()));
await tab.waitForTimeout(1500);
await tab.screenshot({ path: `${OUT}/r8-tab-gallery-big.png` });
await tab.click(".galbig [data-back]");
await tab.click("#galClear");
await tab.waitForTimeout(300);
ok("gallery: cleared (list and drawings)", (await S()).gallery.length === 0 && (await tab.locator(".galcard").count()) === 0);
await tab.click("#galClose");

ok("no Chrome dialogs used", browserDialogs === 0, String(browserDialogs));
ok("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
