// Phase 2 browser check: setup screen (players, teams, game options, settings, resets, persistence).
// Usage: node tests/e2e-phase2.mjs <port> [outDir]   (server: python -m http.server <port> --directory app)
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
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|cast_sender|net::ERR/.test(m.text())) errors.push("console: " + m.text()); });
page.on("dialog", (d) => d.accept());

await page.goto(BASE + "?local");
await page.waitForFunction(() => window.__dp && window.__dp.setupScreen);
const S = () => page.evaluate(() => window.__dp.setupScreen.setup);
const teamSizes = async () => (await S()).teams.map((t) => t.players.length);

ok("starts on the setup screen", (await page.isVisible("#setup")) && (await page.isHidden("#drawScreen")));
ok("page is RTL", (await page.evaluate(() => document.documentElement.dir)) === "rtl");

await page.click("[data-act=start]");
ok("start with no players shows a reason", (await page.textContent("#sStartErr")).includes("לפחות שחקן"));

async function add(name, age) {
  await page.selectOption("#sAge", age);
  await page.fill("#sName", name);
  await page.press("#sName", "Enter");
}
for (const [n, a] of [["נועה", "k"], ["איתי", "g12"], ["מאיה", "g36"], ["יונתן", "g36"], ["שירה", "teen"], ["אבא", "adult"]]) await add(n, a);
ok("6 players added", (await S()).players.length === 6 && (await page.textContent("#sPCount")).startsWith("6"));
ok("new players fill the smallest team", JSON.stringify(await teamSizes()) === "[3,3]", JSON.stringify(await teamSizes()));
ok("name box is cleared after adding", (await page.inputValue("#sName")) === "");

await add("נועה", "adult");
ok("duplicate name refused", (await page.textContent("#sErr")).includes("כבר ברשימה"));
await add("   ", "adult");
ok("empty name refused", (await page.textContent("#sErr")).includes("כתבו שם"));

const firstAge = () => page.textContent("#sPlayers .prow:first-child .age");
await page.click("#sPlayers .prow:first-child .age");
ok("tap age chip changes age", (await firstAge()) === "א׳–ב׳", await firstAge());
await page.click("#sPlayers .prow:last-child .x");
ok("remove player", (await S()).players.length === 5);

await page.click("#sTPlus");
ok("3 teams", (await S()).teams.length === 3 && (await page.locator(".team").count()) === 3);
await page.click("#sShuffle");
const sizes = await teamSizes();
ok("shuffle keeps teams balanced", Math.max(...sizes) - Math.min(...sizes) <= 1, JSON.stringify(sizes));

// a tap does nothing (owner answer round 5: drag only)
let s = await S();
const pid = s.teams[0].players[0];
await page.click(`.chip[data-pid="${pid}"]`);
s = await S();
ok("tap leaves the player in the team", s.teams[0].players.includes(pid));

// drag a chip to the third team
const chip = page.locator(`.chip[data-pid="${pid}"]`);
const cb = await chip.boundingBox(), tb = await page.locator(".team").nth(2).boundingBox();
await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
await page.mouse.down();
await page.mouse.move(cb.x + 30, cb.y + 10, { steps: 4 });
await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 8 });
await page.mouse.up();
s = await S();
ok("drag moves the player to the chosen team", s.teams[2].players.includes(pid) && !s.teams[0].players.includes(pid));

// game options
await page.click("[data-act=multi]");
await page.click("[data-act=wPlus]");
await page.click("[data-act=cMinus]");
await page.click("[data-act=crazy]");
s = await S();
ok("game options: multi, 4 words, 1 cycle, crazy on", s.mode === "multi" && s.wordsPerTurn === 4 && s.cycles === 1 && s.crazy === true);

// settings sheet
await page.click("#sOpenSettings");
ok("settings open", await page.isVisible(".sheet"));
await page.click('[data-tm="k"][data-d="15"]');
await page.click('[data-sw="zoom"]');
await page.click('[data-cat="sports"]');
await page.click('[data-tw="gravity"]');
await page.click('[data-sw="showCategory"]');
await page.screenshot({ path: `${OUT}/phase2-settings.png` });
s = await S();
ok("settings changed", s.settings.timer.k === 105 && !s.settings.zoom && !s.settings.categories.includes("sports") && !s.settings.twists.gravity && s.settings.showCategory);
await page.click("[data-close]");
ok("settings close", await page.isHidden(".sheet"));
await page.screenshot({ path: `${OUT}/phase2-setup.png` });

// everything survives a reload
await page.reload();
await page.waitForFunction(() => window.__dp && window.__dp.setupScreen);
const s2 = await S();
ok("setup saved after reload", s2.players.length === 5 && s2.teams.length === 3 && s2.settings.timer.k === 105 && s2.mode === "multi" && JSON.stringify(s2.teams) === JSON.stringify(s.teams));

// start → drawing screen; zoom is off so a pinch does nothing; 🏠 returns
await page.click("[data-act=start]");
ok("start shows the pass screen", (await page.isVisible("#gPass")) && (await page.isHidden("#setup")));
await page.click("#gReady");
await page.waitForSelector("#gCount", { state: "hidden", timeout: 6000 });
ok("after 3-2-1 the drawing screen shows", (await page.isVisible("#pad")) && (await page.isVisible("#gWord")));
const box = await page.locator("#pad").boundingBox();
ok("canvas has its size after showing", box.width > 1000, `${Math.round(box.width)}`);
await page.evaluate(([cx, cy]) => {
  const pad = document.getElementById("pad");
  const fire = (type, id, x, y) => pad.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch" }));
  fire("pointerdown", 21, cx - 50, cy); fire("pointerdown", 22, cx + 50, cy);
  for (let i = 1; i <= 5; i++) { fire("pointermove", 21, cx - 50 - i * 10, cy); fire("pointermove", 22, cx + 50 + i * 10, cy); }
  fire("pointerup", 21, cx - 100, cy); fire("pointerup", 22, cx + 100, cy);
}, [box.x + box.width / 2, box.y + box.height / 2]);
ok("zoom off: two fingers do not zoom", (await page.evaluate(() => window.__dp.board.view.s)) === 1);
await page.click("#gPause");
await page.click("#gQuit");
await page.click("#gToSetup");
ok("pause → end game → back to setup", await page.isVisible("#setup"));

// resets
await page.click("#sOpenSettings");
await page.click('[data-reset="players"]');
s = await S();
ok("reset players", s.players.length === 0 && s.teams.every((t) => !t.players.length) && s.mode === "multi");
await page.click('[data-reset="all"]');
ok("full reset keeps game options", (await S()).mode === "multi");
await page.click("[data-close]");

// ---------- player icons (owner round 3): icon alone, name alone, or both; each icon once ----------
await page.evaluate(() => { localStorage.removeItem("dp.setup"); });
await page.reload();
await page.waitForFunction(() => window.__dp && window.__dp.setupScreen);
await page.click("#sIcon");
await page.click('.ipick [data-i="🐶"]');
await page.press("#sName", "Enter");                         // icon only
await page.click("#sIcon");
ok("icon picker: a taken icon is greyed out", await page.isDisabled('.ipick [data-i="🐶"]'));
await page.click('.ipick [data-i="🦊"]');
await page.fill("#sName", "דנה");
await page.press("#sName", "Enter");                         // icon + name
await page.fill("#sName", "רון");
await page.press("#sName", "Enter");                         // name only
const pl = (await S()).players.map((p) => [p.icon, p.name]);
ok("players: icon only, icon + name, name only", JSON.stringify(pl) === JSON.stringify([["🐶", ""], ["🦊", "דנה"], ["", "רון"]]), JSON.stringify(pl));
await page.press("#sName", "Enter");
ok("nothing set → asks for a name or an animal", (await page.textContent("#sErr")).includes("חיה"));
ok("team chips show the icon", (await page.textContent("#sTeams")).includes("🦊 דנה"));
await page.click('#sPlayers .prow:nth-child(3) .pi');
await page.click('.ipick [data-i="🐼"]');
ok("change a player's icon from the list", (await S()).players[2].icon === "🐼");
await page.screenshot({ path: `${OUT}/phase2-icons.png` });
await page.click('#sPlayers .prow:nth-child(1) .pi');
await page.screenshot({ path: `${OUT}/phase2-icon-picker.png` });
await page.keyboard.press("Escape");

ok("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
