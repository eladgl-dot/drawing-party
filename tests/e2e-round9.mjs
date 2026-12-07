// Round 9 browser check (local mode): TV lobby while setting up, team logos on the TV screens, the team-count row,
// gallery drawing shown on the TV, bigger QR, and the 5 new twists (cloudy, puzzle, limited ink, construction, slippery).
// Usage: node tests/e2e-round9.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
const watch = (p, tag) => {
  p.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push(tag + " console: " + m.text()); });
  p.on("dialog", (d) => d.accept());
};
const tab = await ctx.newPage(); watch(tab, "tablet");
const setup = { v: 2,
  players: [{ id: "pa", name: "ליב", icon: "🦁", age: "adult" }, { id: "pb", name: "נועה", icon: "🐯", age: "adult" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", logo: "🦁", players: ["pa"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", logo: "🚀", players: ["pb"] }],
  mode: "single", wordsPerTurn: 1, cycles: 4, crazy: true,
  settings: { golden: false, timerOn: true, timer: { adult: 120, k: 120 }, showCategory: false, hotCold: true, sounds: true }, usedWords: [], gallery: [] };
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
async function stroke(x0, y0, x1, y1, n = 10, page = tab, wait = 0) {
  const b = await page.locator("#pad").boundingBox();
  await page.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await page.mouse.down();
  for (let i = 1; i <= n; i++) { await page.mouse.move(b.x + b.width * (x0 + (x1 - x0) * i / n), b.y + b.height * (y0 + (y1 - y0) * i / n)); if (wait) await page.waitForTimeout(wait); }
  await page.mouse.up();
}
async function startTurn(tw) {
  await T((t) => { window.__dpTwist = t; }, tw);
  await tab.waitForSelector("#gPass", { state: "visible", timeout: 5000 });
  await tab.click("#gReady");
  await tab.waitForSelector("#gCount", { state: "hidden", timeout: 7000 });
  await tv.waitForSelector("#hud", { state: "visible", timeout: 3000 });
}
async function endTurn() {
  await tab.click("#gGuessed");
  await tab.waitForSelector("#gBetween", { state: "visible", timeout: 4000 });
}
const items = (page = tab) => page.evaluate(() => window.__dp.board.model.layers().map((x) => x.type + (x.tool === "erase" ? "-erase" : "")));
const pix = (page) => page.evaluate(() => { const p = window.__dp.board.pixels(); const out = []; for (let i = 0; i < p.length; i += 4 * 11) out.push(p[i]); return out; });
const diff = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 30 ? 1 : 0), 0);

// ---------- old animal team logo → a team logo that is a thing; players keep animals ----------
const s0 = await S();
ok("old animal team logo replaced by a thing", s0.teams[0].logo !== "🦁" && !["🦁", "🐯"].includes(s0.teams[0].logo), s0.teams[0].logo);

// ---------- TV lobby ----------
await tv.waitForSelector("#scrLobby", { state: "visible", timeout: 4000 });
const lobby = await V(() => document.getElementById("lTeams").textContent);
ok("TV lobby: teams, logos and players while setting up", lobby.includes("האדומים") && lobby.includes("הכחולים") && lobby.includes("ליב") && lobby.includes("🚀") && lobby.includes("🐯"), lobby.replace(/\s+/g, " "));
ok("TV lobby: settings line (rounds, Crazy Mode)", (await V(() => document.getElementById("lSet").textContent)).includes("מצב מטורף"));
await tab.fill("#sName", "תום");
await tab.press("#sName", "Enter");
await tv.waitForFunction(() => document.getElementById("lTeams").textContent.includes("תום"), null, { timeout: 3000 }).catch(() => {});
ok("TV lobby: a new player shows up at once, popping in", await V(() => [...document.querySelectorAll("#lTeams .pop")].some((e) => e.textContent.includes("תום"))));
await tv.screenshot({ path: `${OUT}/r9-tv-lobby.png` });

// ---------- how to play: the tablet is the remote (owner 53A) ----------
await tab.click("[data-act=how]");
await tv.waitForSelector("#howtoBox.howto", { timeout: 3000 }).catch(() => {});
ok("how to play: 8 chapter buttons on the tablet", (await tab.locator("#howtoUi [data-ch]").count()) === 8);
await tab.click("#howtoUi [data-ch='5']");
await tv.waitForTimeout(700);
ok("how to play: a chapter button jumps the TV (golden word teaser)", (await tv.textContent("#howtoBox .cap")).includes("מילת זהב") && await tv.isVisible("#howtoBox .gold .st"));
await tv.screenshot({ path: `${OUT}/r9-tv-howto-gold.png` });
await tab.click("#hNext");
await tv.waitForTimeout(1200);
ok("how to play: next → Crazy Mode teaser with a twist", (await tv.textContent("#howtoBox .cap")).includes("מצב מטורף") && (await tv.locator("#howtoBox .czfx .lbl").count()) === 1);
await tv.screenshot({ path: `${OUT}/r9-tv-howto-crazy.png` });
await tab.click("#hPause");
await tv.waitForTimeout(300);
const pz1 = await tv.textContent("#howtoBox .czfx .lbl");
await tv.waitForTimeout(4800);
ok("how to play: pause stops the TV (shows ⏸, the picture stays)", (await tv.isVisible("#howtoBox .paused")) && (await tv.textContent("#howtoBox .czfx .lbl")) === pz1, pz1);
await tab.click("#hPause");
await tab.click("#howtoUi [data-ch='2']");
await tv.waitForTimeout(9000);
ok("how to play: tools chapter shows the real tablet, the hand and the house", (await tv.isVisible("#howtoBox .tb .bar")) && (await tv.isVisible("#howtoBox .tb .hand")));
await tv.screenshot({ path: `${OUT}/r9-tv-howto-tools.png` });
await tab.screenshot({ path: `${OUT}/r9-tab-howto-remote.png` });
await tab.click("#hStop");
await tv.waitForSelector("#scrLobby", { state: "visible", timeout: 3000 }).catch(() => {});
ok("how to play: ✕ ends it, the TV goes back to the lobby", await tv.isVisible("#scrLobby"));

// ---------- team count row ----------
const plus = await tab.locator("#sTPlus").boundingBox(), card = await tab.locator("#sTPlus").evaluate((b) => b.closest(".card").getBoundingClientRect().toJSON());
ok("team count: + is big and fully inside its card", plus.width >= 48 && plus.height >= 48 && plus.x >= card.x && plus.x + plus.width <= card.x + card.width, JSON.stringify(plus));
await tab.screenshot({ path: `${OUT}/r9-tab-setup.png` });
await tab.click("#sTPlus");
ok("team count: + adds a team", (await S()).teams.length === 3);
await tab.click("#sTMinus");
await T(() => { const s = window.__dp.setupScreen.setup; window.__dp.setupScreen.update({ ...s, players: s.players.filter((p) => p.name !== "תום"), teams: s.teams.map((t) => ({ ...t, players: t.players.filter((id) => s.players.find((p) => p.id === id)?.name !== "תום") })) }); });

// ---------- turn 1: cloudy day ----------
await tab.click("[data-act=start]");
await startTurn("cloudy");
ok("TV: team logo on the turn header", (await V(() => document.getElementById("hTeam").textContent)).includes((await S()).teams[0].logo));
ok("cloudy: clouds on the tablet", (await T(() => document.querySelectorAll("#twOver .cloud").length)) === 3);
ok("cloudy: rain on the TV, no clouds there", (await V(() => [document.querySelectorAll("#tvFx .drop").length, document.querySelectorAll("#tvFx .cloud").length].join())) === "26,0");
await stroke(0.2, 0.3, 0.8, 0.3, 14);
await stroke(0.5, 0.15, 0.5, 0.6, 10);
await tab.waitForFunction(() => window.__dp.board.model.layers().filter((x) => x.type === "rain").length >= 3, null, { timeout: 9000 }).catch(() => {});
const rains = (await items()).filter((x) => x === "rain").length;
ok("cloudy: raindrops land on the ink (about one a second)", rains >= 3, String(rains));
await tab.waitForTimeout(800);
const dripped = await T(async () => {     // pixels the drops changed: the picture with the drops vs the same ops without them
  const { createBoard } = await import("./js/board.js");
  const ops = window.__dp.store.get(window.__dp.cv);
  const a = createBoard(document.createElement("canvas"), { wipeMs: 0 }), b = createBoard(document.createElement("canvas"), { wipeMs: 0 });
  a.load(ops); b.load(ops.filter((m) => !(m.type === "del" && String(m.target).startsWith("*rain:"))));
  const pa = a.pixels(), pb = b.pixels();
  let n = 0, below = 0;
  for (let i = 0; i < pa.length; i += 4) if (Math.abs(pa[i] - pb[i]) > 40) { n++; if (pa[i] < pb[i]) below++; }
  return { n, darker: below };
});
ok("cloudy: the drops made the ink run (new ink under the lines)", dripped.n > 50 && dripped.darker > 20, JSON.stringify(dripped));
await tab.click("#gPause");                 // the pause stops the rain: compare a still picture
await tab.waitForTimeout(900);
const rd = diff(await pix(tab), await pix(tv));
ok("cloudy: the TV shows the same drips", rd < 30, String(rd));
await tab.click("#gResume");
const emptyStill = await T(() => { const p = window.__dp.board.pixels(), W = 1920; let n = 0; for (let y = 900; y < 1060; y++) for (let x = 0; x < 300; x++) if (p[(y * W + x) * 4] < 250) n++; return n; });
ok("cloudy: the empty background stays clean", emptyStill === 0, String(emptyStill));
await tab.screenshot({ path: `${OUT}/r9-tab-cloudy.png` });
await tv.screenshot({ path: `${OUT}/r9-tv-cloudy.png` });
await endTurn();
await tv.waitForSelector("#bQr canvas", { state: "visible", timeout: 8000 }).catch(() => {});
const qrH = await V(() => document.querySelector("#bQr canvas")?.getBoundingClientRect().height || 0);
ok("TV between: QR about 30% of the screen height", Math.abs(qrH / 1080 - 0.3) < 0.02, String(qrH));
await tv.screenshot({ path: `${OUT}/r9-tv-between.png` });
await tab.click("#gContinue");

// ---------- turn 2: puzzle ----------
await startTurn("puzzle");
ok("TV pass/count screens carry the logo", (await V(() => document.getElementById("passSub").textContent + document.getElementById("countWho").textContent)).includes((await S()).teams[1].logo));
await stroke(0.1, 0.2, 0.4, 0.8, 12);
await stroke(0.6, 0.2, 0.9, 0.2, 8);
await tv.waitForTimeout(600);
ok("puzzle: the TV shows the tile picture on top", await V(() => !document.getElementById("tvPuzzle").hidden));
const puzzled = await V(() => {                              // the tiles do not show the picture where it really is
  const a = document.getElementById("tvPuzzle"), b = document.getElementById("board");
  const ga = a.getContext("2d").getImageData(0, 0, a.width, a.height).data, gb = b.getContext("2d").getImageData(0, 0, b.width, b.height).data;
  let d = 0; for (let i = 0; i < ga.length; i += 4 * 17) if (Math.abs(ga[i] - gb[i]) > 40) d++;
  return d;
});
ok("puzzle: pieces are shuffled (TV picture ≠ the drawing)", puzzled > 200, String(puzzled));
ok("puzzle: the tablet shows the normal drawing", await T(() => !document.getElementById("tvPuzzle")));
await tv.screenshot({ path: `${OUT}/r9-tv-puzzle.png` });
await endTurn();
await tv.waitForTimeout(300);
ok("puzzle: at the end the tiles fly home over the TV", await V(() => document.getElementById("tvPuzzle").classList.contains("home") && !document.getElementById("tvPuzzle").hidden));
await tv.waitForTimeout(1700);
ok("puzzle: then the overlay is gone", await V(() => document.getElementById("tvPuzzle").hidden));
await tab.click("#gContinue");

// ---------- turn 3: limited ink ----------
await startTurn("inkLimit");
ok("limited ink: the bar shows, full", await T(() => !document.getElementById("twInk").hidden && document.querySelector("#twInk i").style.width === "100%"));
const n0 = await T(() => window.__dp.board.model.visible().reduce((a, x) => a + (x.pts ? x.pts.length : 0), 0));
for (let k = 0; k < 2; k++) await stroke(0.02, 0.2 + k * 0.2, 0.98, 0.2 + k * 0.2, 30);
ok("limited ink: two long lines use most of the bar", await T(() => parseFloat(document.querySelector("#twInk i").style.width) < 50));
await stroke(0.02, 0.7, 0.98, 0.7, 30);
await stroke(0.02, 0.9, 0.98, 0.9, 30);
const inkTxt = await T(() => document.getElementById("twInk").textContent);
ok("limited ink: empty – says so", inkTxt.includes("נגמר הדיו"), inkTxt);
const last = await T(() => { const v = window.__dp.board.model.visible(); const s = v[v.length - 1]; return s.pts.length ? s.pts[s.pts.length - 1][0] : 0; });
ok("limited ink: the last line stops where the ink ran out", last < 0.9, String(last));
await tab.screenshot({ path: `${OUT}/r9-tab-ink.png` });
await tab.waitForTimeout(2200);
ok("limited ink: refills with the finger up", await T(() => parseFloat(document.querySelector("#twInk i").style.width) >= 45));
await endTurn();
await tab.click("#gContinue");

// ---------- turn 4: construction ----------
await startTurn("construction");
ok("construction: workers stroll on both screens", (await T(() => document.querySelectorAll("#twOver .walker").length)) === 2 && (await V(() => document.querySelectorAll("#tvFx .walker").length)) === 2);
await stroke(0.1, 0.5, 0.9, 0.5, 20);
await stroke(0.3, 0.2, 0.7, 0.8, 20);
await tab.waitForFunction(() => window.__dp.board.model.layers().some((x) => x.tool === "erase" && x.id.startsWith("cw")), null, { timeout: 7000 }).catch(() => {});
ok("construction: a worker takes a piece (an eraser op)", (await items()).includes("stroke-erase"));
await tv.waitForTimeout(300);
ok("construction: a worker carries it off on the TV", (await V(() => document.querySelectorAll("#tvFx .worker").length)) >= 1);
ok("construction: and on the tablet", (await T(() => document.querySelectorAll("#twOver .worker").length)) >= 1);
await tv.screenshot({ path: `${OUT}/r9-tv-construction.png` });
await tab.waitForTimeout(400);
ok("construction: TV picture = tablet picture (same gap)", diff(await pix(tab), await pix(tv)) < 60, String(diff(await pix(tab), await pix(tv))));
await endTurn();
await tab.click("#gContinue");

// ---------- turn 5: slippery ----------
await startTurn("slippery");
await stroke(0.2, 0.5, 0.45, 0.5, 8, tab, 16);
await tab.waitForTimeout(700);
const end = await T(() => { const v = window.__dp.board.model.visible(); const s = v[v.length - 1]; return s.pts[s.pts.length - 1][0]; });
ok("slippery: the line slid on after the finger lifted", end > 0.47, String(end));
await tv.waitForTimeout(300);
ok("slippery: the TV got the slide too", diff(await pix(tab), await pix(tv)) < 30);
await endTurn();
await tab.click("#gContinue");

// ---------- turns 6–8 quickly, to the winner ----------
for (let i = 0; i < 3; i++) { await startTurn(null); await stroke(0.3, 0.3, 0.6, 0.6); await endTurn(); await tab.click("#gContinue"); }
await tab.waitForSelector("#gWin", { state: "visible", timeout: 4000 });
ok("TV winner title carries the logo", (await V(() => document.getElementById("winWho").textContent)).match(/[🔥🚀⚽⚡👑🌈🍕🎸💎🎯🛸]/u) !== null);

// ---------- gallery: an opened drawing goes to the TV ----------
await tab.click("#gGallery");
await tab.waitForSelector(".galcard", { timeout: 4000 });
await tab.click(".galcard >> nth=0");
await tv.waitForSelector("#scrShow", { state: "visible", timeout: 3000 }).catch(() => {});
ok("gallery: the opened drawing plays on the TV", await V(() => !document.getElementById("scrShow").hidden && document.getElementById("sTitle").textContent.includes("מהגלריה")));
await tv.waitForTimeout(400);
const gq = [await V(() => !document.getElementById("sQr").hidden), await T(() => document.querySelector(".gbtv")?.textContent || "")];
ok("gallery: its QR is on the TV, the tablet says so", gq[0] && gq[1].includes("בטלוויזיה"), JSON.stringify(gq));
await tv.screenshot({ path: `${OUT}/r9-tv-gallery.png` });
await tab.click(".galbig [data-back]");
await tv.waitForTimeout(500);
ok("gallery: back → the TV returns to the end screen (drawings + results)", await V(() => window.__dp.state.scr === "win" && !document.getElementById("scrShow").hidden && !document.getElementById("sWin").hidden));

ok("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
