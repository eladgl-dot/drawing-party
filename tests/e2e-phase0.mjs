// Phase 0 browser check: draw on the tablet page, the TV page shows it (local mode, same browser).
// Usage: node tests/e2e-phase0.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
// playwright-core is not a project dependency: set PW_DIR to a folder whose node_modules has it.
import { createRequire } from "node:module";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/");
const { chromium } = require("playwright-core");

const BASE = `http://127.0.0.1:${process.argv[2] || 8766}/`;
const OUT = process.argv[3] || ".";
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);

const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL", hasTouch: true });
await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; });   // in-app yes/no questions answer "yes"
await ctx.addInitScript(() => { localStorage.setItem("dp.howtoSeen", "1"); localStorage.setItem("dp.introSeen", "1"); });   // no first-visit pop-up in tests
const errors = [];
const watch = (p, tag) => {
  p.on("pageerror", (e) => errors.push(`${tag} pageerror: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(`${tag} console: ${m.text()}`); });
};

const tab = await ctx.newPage(); watch(tab, "tablet");
await tab.goto(BASE + "?local");
await tab.waitForFunction(() => window.__dp && window.__dp.relay);
await tab.evaluate(() => window.__dp.showScreen("draw"));
ok("tablet uses local mode", (await tab.textContent("#mode")).includes("מקומי"));
ok("page is RTL", (await tab.evaluate(() => document.documentElement.dir)) === "rtl");
const sid = await tab.evaluate(() => window.__dp.sessionId);
ok("session id shown", (await tab.textContent("#sid")).includes(sid), sid);

const link = await tab.getAttribute("#viewerLink", "href");
ok("viewer link has session and local flag", link.includes("viewer.html?s=" + sid) && link.includes("&local"), link);

const tv = await ctx.newPage(); watch(tv, "tv");
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(link);
await tv.waitForFunction(() => window.__dp && window.__dp.relay);

// Same session after reload → same id (device reopens its game).
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.relay);
await tab.evaluate(() => window.__dp.showScreen("draw"));
ok("same session after reload", (await tab.evaluate(() => window.__dp.sessionId)) === sid);

// Draw a zig-zag on the tablet canvas.
const box = await tab.locator("#pad").boundingBox();
ok("canvas is 16:9", Math.abs(box.width / box.height - 16 / 9) < 0.02, `${Math.round(box.width)}x${Math.round(box.height)}`);
await tab.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
await tab.mouse.down();
for (let i = 1; i <= 20; i++) {
  await tab.mouse.move(box.x + box.width * (0.3 + i * 0.02), box.y + box.height * (i % 2 ? 0.6 : 0.3), { steps: 3 });
  await tab.waitForTimeout(15);
}
await tab.mouse.up();
await tv.waitForTimeout(400);

const inked = (p, sel) => p.evaluate((s) => {
  const c = document.querySelector(s), g = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 0; i < g.length; i += 4) if (g[i] < 200) n++;
  return n;
}, sel);
const tabInk = await inked(tab, "#pad"), tvInk = await inked(tv, "#board");
ok("tablet shows its own stroke", tabInk > 500, `${tabInk} dark px`);
ok("TV shows the stroke", tvInk > 500, `${tvInk} dark px`);
ok("TV waiting text hidden", await tv.isHidden("#wait"));
ok("TV lag measured", /ms/.test(await tv.textContent("#lag")), await tv.textContent("#lag"));
await tab.screenshot({ path: `${OUT}/phase0-tablet.png` });
await tv.screenshot({ path: `${OUT}/phase0-tv.png` });

// Clear (confirm dialog accepted) empties the TV.
tab.once("dialog", (d) => d.accept());
await tab.click("#clear");
await tv.waitForTimeout(300);
ok("clear empties the TV", (await inked(tv, "#board")) === 0);

// Timed-reconnect look: TV opened as reconnect #2, first cast 125 s ago.
ok("tablet test settings default to awake + no reconnect",
  (await tab.inputValue("#tvMode")) === "awake" && (await tab.inputValue("#recast")) === "0");
const tv2 = await ctx.newPage(); watch(tv2, "tv2");
await tv2.setViewportSize({ width: 1280, height: 720 });
await tv2.goto(link + `&since=${Date.now() - 125000}&r=2&awake`);
await tv2.waitForFunction(() => window.__dp && window.__dp.relay);
await tv2.waitForTimeout(600);
ok("reconnect banner shown", (await tv2.isVisible("#toast")) && (await tv2.textContent("#toast")).includes("#2"));
const up = await tv2.textContent("#uptime");
ok("uptime counts from first cast", /פתוח 2:0[5-9]/.test(up) && up.includes("חיבורים מחדש: 2"), up);
ok("keep-awake video plays", (await tv2.textContent("#awake")).includes("וידאו ✔"), await tv2.textContent("#awake"));
ok("receiver pill says browser", (await tv2.textContent("#recv")).includes("דפדפן"));
await tv2.screenshot({ path: `${OUT}/phase0-tv-reconnect.png` });

ok("cast status shown", (await tab.textContent("#castStatus")).length > 0, await tab.textContent("#castStatus"));
ok("no page errors", errors.length === 0, errors.join(" | "));

await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
