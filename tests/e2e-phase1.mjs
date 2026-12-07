// Phase 1 browser check: every drawing tool on the tablet gives the same picture on the TV (local mode).
// Usage: node tests/e2e-phase1.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
const watch = (p, tag) => {
  p.on("pageerror", (e) => errors.push(`${tag} pageerror: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(`${tag} console: ${m.text()}`); });
};

const tab = await ctx.newPage(); watch(tab, "tablet");
await tab.goto(BASE + "?local");
await tab.waitForFunction(() => window.__dp && window.__dp.board);
await tab.evaluate(() => window.__dp.showScreen("draw"));
const link = await tab.getAttribute("#viewerLink", "href");
const tv = await ctx.newPage(); watch(tv, "tv");
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(link);
await tv.waitForFunction(() => window.__dp && window.__dp.board);

const box = await tab.locator("#pad").boundingBox();
const P = (x, y) => [box.x + box.width * x, box.y + box.height * y];       // picture 0..1 → screen
async function drag(pts) {
  await tab.mouse.move(...P(...pts[0]));
  await tab.mouse.down();
  for (const p of pts.slice(1)) await tab.mouse.move(...P(...p), { steps: 6 });
  await tab.mouse.up();
  await tab.waitForTimeout(120);
}
async function tap(x, y) { await tab.mouse.click(...P(x, y)); await tab.waitForTimeout(150); }
const tool = (t, extra = {}) => tab.evaluate(([t, extra]) => { Object.assign(window.__dp.st, extra); window.__dp.setTool(t); }, [t, extra]);
const color = (c) => tab.evaluate((c) => window.__dp.setColor(c), c);

// Same picture on both sides: compare the 1920x1080 picture pixel by pixel.
let lastDiff = "";
async function samePicture() {
  await tv.waitForTimeout(250);
  // 192x108 grid of average colours, computed inside each page (moving 8 million numbers out is too slow).
  // Tolerance: anti-aliasing of the same line can differ by a few levels between canvases; a missing
  // or extra item changes a cell by far more.
  const grab = (p) => p.evaluate(() => {
    const d = window.__dp.board.pixels(), out = new Array(192 * 108 * 3).fill(0);
    for (let y = 0; y < 1080; y++) for (let x = 0; x < 1920; x++) {
      const i = (y * 1920 + x) * 4, c = (Math.floor(y / 10) * 192 + Math.floor(x / 10)) * 3;
      out[c] += d[i]; out[c + 1] += d[i + 1]; out[c + 2] += d[i + 2];
    }
    return out.map((v) => v / 100);
  });
  const [a, b] = await Promise.all([grab(tab), grab(tv)]);
  let worst = 0;
  for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
  const bad = worst > 4 ? [1] : [];
  lastDiff = `largest cell difference ${worst.toFixed(2)}`;
  if (bad.length) {
    const model = (p) => p.evaluate(() => JSON.stringify(window.__dp.board.model.visible().map((i) => ({ ...i, runs: i.runs && i.runs.length }))));
    const [ma, mb] = await Promise.all([model(tab), model(tv)]);
    lastDiff += ma === mb ? " · same data" : ` · DATA DIFFERS
TAB ${ma}
TV  ${mb}`;
  }
  return bad.length === 0;
}
const pixelAt = (p, x, y) => p.evaluate(([x, y]) => {
  const d = window.__dp.board.pixels(), i = (Math.floor(y * 1080) * 1920 + Math.floor(x * 1920)) * 4;
  return [d[i], d[i + 1], d[i + 2]].join(",");
}, [x, y]);
const count = (p) => p.evaluate(() => window.__dp.board.model.visible().length);

// 1. brush
await tool("brush"); await color("#1f2140");
await drag([[0.1, 0.2], [0.3, 0.25], [0.45, 0.2]]);
ok("brush: TV matches tablet", await samePicture(), lastDiff);

// 2. rectangle, then fill inside it
await tool("shape", { shape: "rect" }); await color("#2d9cff");
await drag([[0.55, 0.3], [0.85, 0.7]]);
ok("rectangle drawn (1 item more)", (await count(tab)) === 2);
await tool("fill"); await color("#ffd23f");
await tap(0.7, 0.5);
ok("fill: inside is yellow on the TV", (await pixelAt(tv, 0.7, 0.5)) === "255,210,63", await pixelAt(tv, 0.7, 0.5));
ok("fill: outside stays white on the TV", (await pixelAt(tv, 0.5, 0.9)) === "255,255,255");
ok("fill: TV matches tablet", await samePicture());

// 3. other shapes
for (const [shape, a, b] of [["ellipse", [0.1, 0.45], [0.3, 0.8]], ["tri", [0.32, 0.45], [0.5, 0.8]], ["line", [0.05, 0.95], [0.95, 0.9]]]) {
  await tool("shape", { shape }); await color("#ff5a5f");
  await drag([a, b]);
}
ok("ellipse, triangle, line drawn", (await count(tab)) === 6);
ok("shapes: TV matches tablet", await samePicture());

// 4. area eraser cuts through the brush stroke
await tool("erase", { eraseN: 20 });
await drag([[0.2, 0.1], [0.2, 0.35]]);
ok("area eraser: hole in the stroke on the TV", (await pixelAt(tv, 0.2, 0.225)) === "255,255,255", await pixelAt(tv, 0.2, 0.225));
ok("area eraser: TV matches tablet", await samePicture());

// 5. stroke eraser removes the whole brush stroke
const before = await count(tab);
await tool("strokeErase");
await tap(0.3, 0.25);
ok("stroke eraser removed one item", (await count(tab)) === before - 1 && (await count(tv)) === before - 1);
ok("stroke eraser: TV matches tablet", await samePicture(), lastDiff);

// 6. background colour, then undo it
await color("#ffeeaa");
await tab.evaluate(() => document.getElementById("bgBtn").click());
ok("background changed on the TV", (await pixelAt(tv, 0.02, 0.02)) === "255,238,170");
await tab.click("#undo");
ok("undo restores the background", (await pixelAt(tv, 0.02, 0.02)) === "255,255,255");
ok("undo: TV matches tablet", await samePicture(), lastDiff);

// 7. clear (confirm) and undo the clear
tab.once("dialog", (d) => d.accept());
await tab.click("#clear");
await tv.waitForTimeout(200);
ok("clear empties the TV", (await count(tv)) === 0);
await tab.click("#undo");
await tv.waitForTimeout(200);
ok("undo brings the picture back", (await count(tv)) === before - 1 && await samePicture());

// 8. tools pop-up opens, closes on an outside tap, and that tap does not draw
await tab.click("#moreBtn");
ok("tools pop-up opens", await tab.isVisible("#toolsPop"));
await tab.screenshot({ path: `${OUT}/phase1-tablet-tools.png` });
const n0 = await count(tab);
await tool("brush");
await tab.mouse.click(...P(0.5, 0.15));
ok("outside tap closes the pop-up", await tab.isHidden("#toolsPop"));
ok("that tap did not draw", (await count(tab)) === n0);

// 9. two-finger zoom: tablet zooms, TV does not; drawing while zoomed lands in the right place
const pinch = (pts) => tab.evaluate((pts) => {
  const pad = document.getElementById("pad");
  const fire = (type, id, x, y) => pad.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch", isPrimary: id === 11 }));
  const [[a0, b0], [a1, b1]] = pts;
  fire("pointerdown", 11, ...a0); fire("pointerdown", 12, ...b0);
  for (let i = 1; i <= 10; i++) {
    const t = i / 10, L = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    fire("pointermove", 11, ...L(a0, a1)); fire("pointermove", 12, ...L(b0, b1));
  }
  fire("pointerup", 11, ...a1); fire("pointerup", 12, ...b1);
}, pts);
const c = P(0.5, 0.5);
await pinch([[[c[0] - 50, c[1]], [c[0] + 50, c[1]]], [[c[0] - 100, c[1]], [c[0] + 100, c[1]]]]);
const s = await tab.evaluate(() => window.__dp.board.view.s);
ok("pinch zooms the tablet ×2", Math.abs(s - 2) < 0.05, s.toFixed(2));
ok("zoom badge shown", (await tab.isVisible("#zoomBadge")) && (await tab.textContent("#zoomBadge")).includes("2.0"));
ok("pinch drew nothing", (await count(tab)) === n0);
await tool("brush"); await color("#22b573");
await tap(0.5, 0.5);                                   // screen centre while zoomed = picture centre
const dot = await tab.evaluate(() => { const v = window.__dp.board.model.visible(); return v[v.length - 1].pts[0]; });
ok("drawing while zoomed lands at the right spot", Math.abs(dot[0] - 0.5) < 0.01 && Math.abs(dot[1] - 0.5) < 0.01, dot.join(","));
ok("zoom: TV matches tablet", await samePicture());
await tab.screenshot({ path: `${OUT}/phase1-tablet-zoomed.png` });
await tab.click("#zoomBadge");
ok("tap badge resets zoom", (await tab.evaluate(() => window.__dp.board.view.s)) === 1 && await tab.isHidden("#zoomBadge"));

// 10. a TV that opens late replays everything (Firebase only; local mode has no history)
await tv.screenshot({ path: `${OUT}/phase1-tv.png` });
await tab.screenshot({ path: `${OUT}/phase1-tablet.png` });
ok("no page errors", errors.length === 0, errors.join(" | "));

await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
