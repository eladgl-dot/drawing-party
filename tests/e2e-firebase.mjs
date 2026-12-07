// Live check against the real Firebase project: sign-in, rules, drawing reaches the TV, lag, game state.
// Usage: node tests/e2e-firebase.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
  p.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(tag + " console: " + m.text()); });
  p.on("dialog", (d) => d.accept());
};
const tab = await ctx.newPage(); watch(tab, "tablet");
await tab.goto(BASE);
await tab.waitForFunction(() => window.__dp && window.__dp.play, null, { timeout: 30000 }).catch(() => {});
const mode = await tab.evaluate(() => window.__dp && window.__dp.relay.mode).catch(() => null);
ok("tablet connects to Firebase", mode === "firebase", String(mode) + " " + (await tab.textContent("#hint")));
if (mode !== "firebase") { console.log(results.join("\n") + "\n" + errors.join("\n")); process.exit(1); }

// Without a Cast session the game must not start.
await tab.evaluate(() => window.__dp.setupScreen.update({ ...window.__dp.setupScreen.setup,
  players: [{ id: "pa", name: "אבא", age: "adult" }], teams: window.__dp.setupScreen.setup.teams.map((t, i) => ({ ...t, players: i ? [] : ["pa"] })) }));
await tab.click("[data-act=start]");
await tab.waitForTimeout(300);
ok("no TV connected: start is refused with a reason", (await tab.isHidden("#gPass")) && (await tab.textContent("#sStartErr")).includes("טלוויזיה"));

const tv = await ctx.newPage(); watch(tv, "tv");
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board, null, { timeout: 30000 });
await tv.waitForFunction(() => window.__dp.state, null, { timeout: 10000 }).catch(() => {});
ok("TV gets the game state", (await tv.evaluate(() => window.__dp.state && window.__dp.state.scr)) === "setup");

let syncErr = false;
await tab.evaluate(() => window.__dp.showScreen("draw"));
await tv.waitForFunction(() => window.__dp.cv === "free", null, { timeout: 10000 }).catch(() => {});
const b = await tab.locator("#pad").boundingBox();
for (let k = 0; k < 6; k++) {
  await tab.mouse.move(b.x + 100 + k * 150, b.y + 200);
  await tab.mouse.down();
  for (let i = 1; i <= 20; i++) { await tab.mouse.move(b.x + 100 + k * 150 + i * 5, b.y + 200 + i * 15); await tab.waitForTimeout(16); }
  await tab.mouse.up();
}
await tv.waitForTimeout(1500);
const n = await tv.evaluate(() => window.__dp.board.model.visible().length);
ok("TV shows the 6 strokes", n === 6, String(n));
const lags = await tv.evaluate(() => window.__dp.lags.slice());
const avg = lags.length ? Math.round(lags.reduce((a, x) => a + x, 0) / lags.length) : -1;
const max = lags.length ? Math.round(Math.max(...lags)) : -1;
ok("lag measured", lags.length > 5, `avg ${avg} ms, max ${max} ms, ${lags.length} chunks`);
syncErr = await tab.isVisible("#syncErr");
ok("no refused writes (rules accept the drawing)", !syncErr);

// Rainbow (round 7 bug): its colour pieces must pass the rules and reach the TV.
await tab.evaluate(() => window.__dp.setTwist("rainbow", { at: window.__dp.relay.now(), state: () => ({}) }));
const before = await tv.evaluate(() => window.__dp.board.model.visible().length);
await tab.mouse.move(b.x + 100, b.y + 600); await tab.mouse.down();
for (let i = 1; i <= 50; i++) { await tab.mouse.move(b.x + 100 + i * 18, b.y + 600); await tab.waitForTimeout(25); }
await tab.mouse.up();
await tv.waitForTimeout(1500);
const rbItems = await tv.evaluate((n0) => window.__dp.board.model.visible().slice(n0).map((x) => x.c), before);
ok("rainbow stroke reaches the TV in several colours", rbItems.length >= 3 && new Set(rbItems).size >= 3, rbItems.join(" "));
ok("rainbow: no refused writes", !(await tab.isVisible("#syncErr")));
await tab.evaluate(() => window.__dp.setTwist(null));

// Wiper (round 8): the sweep travels as a "del" with target "*wipe" (no rule change) and reaches the TV.
await tab.evaluate(() => window.__dp.relay.sendOp("free", { type: "del", id: "w" + Date.now().toString(36), target: "*wipe", t: window.__dp.relay.now() }));
await tv.waitForTimeout(1500);
const wipes = await tv.evaluate(() => window.__dp.board.model.layers().filter((x) => x.type === "wipe").length);
ok("wiper: the sweep passes the rules and reaches the TV", wipes === 1 && !(await tab.isVisible("#syncErr")), String(wipes));

// Gallery / phone video (round 8): a fresh reader loads the whole drawing back from Firebase.
const sid = await tab.evaluate(() => window.__dp.relay.sessionId);
const phone = await ctx.newPage(); watch(phone, "phone");
await phone.setViewportSize({ width: 390, height: 844 });
await phone.goto(`${BASE}clip.html?s=${sid}&c=free&w=${encodeURIComponent("בדיקה")}&p=${encodeURIComponent("ליב")}`);
await phone.waitForFunction(() => window.__clip && window.__clip.ops.length > 0, null, { timeout: 20000 }).catch(() => {});
const phoneOps = await phone.evaluate(() => (window.__clip ? window.__clip.ops.length : 0));
const tvOps = await tv.evaluate(() => window.__dp.board.model.layers().length);
ok("phone page loads the drawing from Firebase", phoneOps >= tvOps && tvOps > 6, `phone ${phoneOps} ops, TV ${tvOps} layers`);
await phone.waitForSelector("#save:not([hidden]), .err", { timeout: 20000 }).catch(() => {});
ok("phone page makes the video", await phone.isVisible("#save"), await phone.textContent("#status"));
await phone.screenshot({ path: `${OUT}/fb-phone.png` });
await phone.close();
await tab.evaluate(() => window.__dp.relay.setState({ scr: "setup", dark: false, t: Date.now() }));

// a bad write must be refused by the rules
const refused = await tab.evaluate(async () => {
  let err = null;
  window.__dp.relay.onError((e) => { err = e; });
  await window.__dp.relay.sendOp("free", { type: "hack", id: "x" });
  await new Promise((r) => setTimeout(r, 1500));
  return err ? String(err.code || err.message) : null;
});
ok("rules refuse a bad message", !!refused, String(refused));
await tv.screenshot({ path: `${OUT}/fb-tv.png` });
ok("no page errors", errors.filter((e) => !/PERMISSION_DENIED|permission_denied/i.test(e)).length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
