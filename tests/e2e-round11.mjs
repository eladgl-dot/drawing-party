// Round 11 browser check: ≈ similar-word button (tablet + TV), level tags in the TV lobby, end screen = drawings + results.
// Usage: node tests/e2e-round11.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
await ctx.addInitScript(() => { window.__dpAutoYes = true; window.__dpGuessCool = 0; window.__dpNoCard = true; localStorage.setItem("dp.howtoSeen", "1"), localStorage.setItem("dp.introSeen", "1"); });
const tab = await ctx.newPage(); watchErrors(tab, "tablet");
const setup = { v: 2,
  players: [{ id: "pa", name: "אבא", icon: "🦁", age: "adult" }, { id: "pb", name: "נועה", icon: "🐻", age: "g36" },
    { id: "pc", name: "תום", icon: "🐣", age: "k" }, { id: "pd", name: "יואב", icon: "🦊", age: "teen" }],
  teams: [{ id: "t1", name: "האדומים", color: "#ff5a5f", logo: "🔥", players: ["pa", "pc"] }, { id: "t2", name: "הכחולים", color: "#2d9cff", logo: "🚀", players: ["pb", "pd"] }],
  mode: "single", wordsPerTurn: 1, cycles: 1, crazy: false,
  settings: { golden: false, timerOn: true, timer: { adult: 60, g36: 60, k: 60, teen: 60 }, hotCold: true, sounds: false }, usedWords: [] };
await tab.goto(BASE + "?local");
await tab.evaluate((s) => localStorage.setItem("dp.setup", JSON.stringify(s)), setup);
await tab.reload();
await tab.waitForFunction(() => window.__dp && window.__dp.play);
const tv = await ctx.newPage(); watchErrors(tv, "tv");
await tv.setViewportSize({ width: 1280, height: 720 });
await tv.goto(await tab.getAttribute("#viewerLink", "href"));
await tv.waitForFunction(() => window.__dp && window.__dp.board);
const T = (fn, a) => tab.evaluate(fn, a), V = (fn, a) => tv.evaluate(fn, a);

// ---------- lobby: a level tag after every player (owner 4A: always) ----------
await tv.waitForSelector("#scrLobby", { state: "visible", timeout: 5000 });
const tags = await V(() => [...document.querySelectorAll("#lTeams .lpl .lvl")].map((x) => x.textContent));
ok("lobby: one level tag per player", tags.length === 4, tags.join(","));
ok("lobby: the tags say each player's level", ["מבוגרים", "ג׳–ו׳", "גן", "נוער"].every((l) => tags.includes(l)), tags.join(","));
ok("lobby: level tags are coloured by level", (await V(() => new Set([...document.querySelectorAll("#lTeams .lvl")].map((x) => x.style.background)).size)) === 4);
await tv.screenshot({ path: `${OUT}/r11-lobby.png` });

// ---------- ≈ similar word ----------
await tab.click("[data-act=start]");
await tab.waitForSelector("#gPass", { state: "visible" });
await tab.click("#gReady");
await tab.waitForSelector("#gCount", { state: "hidden", timeout: 8000 });
ok("≈ button is there when hot/cold is on (owner 1A)", await tab.isVisible("#gSim"));
await tab.click("#gSim");
await tv.waitForSelector(".simflash", { timeout: 2000 }).catch(() => {});
const sim = await V(() => document.querySelector(".simflash")?.textContent || "");
ok("TV flashes '≈ מילה דומה!' with the hint line (owner 2A)", sim.includes("≈ מילה דומה!") && sim.includes("כמעט – תגידו את זה במילה אחרת"), sim);
await tv.screenshot({ path: `${OUT}/r11-tv-sim.png` });
ok("tablet: the ≈ button counts ×1", (await tab.textContent("#gSim .badge")).includes("×1"));
ok("tablet: the word flashes '≈ מילה דומה!' over the drawing", (await tab.textContent("#gFlash")).includes("מילה דומה"));
await tab.screenshot({ path: `${OUT}/r11-tab-sim.png` });
await tab.click("#gPause"); await tab.waitForTimeout(200);
ok("pause menu switch names all three hint buttons", (await tab.textContent("#gPauseScr")).includes("חם/קר/מילה דומה"));
await tab.click("#gOptHot"); await tab.click("#gResume"); await tab.waitForTimeout(200);
ok("hot/cold switch off hides ≈ too", await tab.isHidden("#gSim") && await tab.isHidden("#gHot"));

// ---------- end screen: drawings at once, results on the side (owner 3A) ----------
const b = await tab.locator("#pad").boundingBox();
await tab.mouse.move(b.x + 200, b.y + 200); await tab.mouse.down(); await tab.mouse.move(b.x + 600, b.y + 400, { steps: 8 }); await tab.mouse.up();
await tab.click("#gGuessed");
await tab.waitForSelector("#gBetween", { state: "visible", timeout: 3000 });
await tab.click("#gPause"); await tab.click("#gQuit");
await tv.waitForFunction(() => !document.getElementById("scrShow").hidden || !document.getElementById("scrWin").hidden, null, { timeout: 3000 });
const t0 = Date.now();
ok("end screen: the drawings slideshow shows right away", await tv.isVisible("#scrShow") && Date.now() - t0 < 1500);
ok("end screen: winner + bars in the side panel", await tv.isVisible("#sWin") && (await V(() => document.querySelectorAll("#sWinBars .bar").length)) === 2);
ok("end screen: the old 🏆-only screen is not shown", await tv.isHidden("#scrWin"));
await tv.waitForTimeout(1500);
await tv.screenshot({ path: `${OUT}/r11-end.png` });

ok("no page errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
await browser.close();
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
