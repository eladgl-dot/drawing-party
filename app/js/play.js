// Tablet game flow: pass screen → 3-2-1 → drawing turn → between turns → winner.
// Rules live in game.js; this file draws the screens, runs the timer and tells the TV what to show.
// The TV state (relay.setState) never holds the secret word while a turn runs.
import {
  newRun, pickWords, newTurn, currentWord, turnDone, guessed, skip, back, giveUp, finishTurn,
  applyResult, runOver, standings, turnsPerCycle, turnSeconds, cheersFor, goldenTurns,
} from "./game.js";
import { addEntries } from "./gallery.js";
import { wordPool } from "./hidden.js";
import { FLAME, SNOW } from "./icons.js";
import { CATEGORIES, TWISTS, playingTeams, playerLabel } from "./setup.js";
import { nextFromBag } from "./twists.js";
import { confetti, burst, createSounds } from "./fx.js";
import { ask, asking, closeAsk } from "./dialog.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const catLabel = (id) => (CATEGORIES.find((c) => c.id === id) || { label: "" }).label;
const iso = (x) => "⁦" + x + "⁩";               // keep numbers and times in order inside Hebrew
const fsi = (x) => "⁨" + x + "⁩";               // names: own direction (an English name inside Hebrew)
export const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
const COUNT_MS = 3000;
export const SAVE_KEY = "dp.run";                 // round 14: the running game, to continue after a reload
const GOLD_BG = "radial-gradient(circle at 50% 45%, #fff3b0, #f5c518 45%, #b8860b 100%)";   // golden word turn start

export const CRAZY_BONUS = 30;                    // Crazy Mode: every turn gets 30 s more (owner round 8)

export function initPlay({ relay, bank, getSetup, updateSetup, openCanvas, forgetCanvases, showScreen, toast, setTwist = () => {}, resetTools = () => {}, pauseTwist = () => {}, stopGesture = () => {}, hasTv = () => true, drawn = () => true, openGallery = () => {}, onDrawStart = () => {} }) {
  // ---------- DOM ----------
  const draw = document.getElementById("drawScreen");
  draw.insertAdjacentHTML("beforeend", `
    <div class="gtop" id="gTop" hidden>
      <button class="garrow" id="gBack" title="המילה הקודמת">▶</button>
      <div class="gword" id="gWord"></div>
      <button class="garrow" id="gSkip" title="דלג למילה הבאה">◀</button>
      <div class="gtimer" id="gTimer"></div>
    </div>
    <div class="side l" id="gActs" hidden>
      <button class="act ok" id="gGuessed">✔ ניחשו!</button>
      <button class="act hc hot" id="gHot" title="חם – מתקרבים!">${FLAME()}<span>חם</span><b class="badge" hidden></b></button>
      <button class="act hc cold" id="gCold" title="קר – מתרחקים">${SNOW()}<span>קר</span><b class="badge" hidden></b></button>
      <button class="act hc sim" id="gSim" title="מילה דומה – כמעט, תגידו את זה במילה אחרת"><b class="simi">≈</b><span>מילה דומה</span><b class="badge" hidden></b></button>
      <button class="act give" id="gGiveUp" title="ויתור על המילה">🏳️ ויתור</button>
      <button class="act" id="gEnd">⏹ סיום תור</button>
    </div>
    <div class="hcflash" id="gFlash" hidden></div>
    <div class="gtbar" id="gTbar" hidden><i></i></div>
    <div class="gcard" id="gCard" hidden><div class="gc-in"><div class="gc-l">המילה שלך – ציירו:</div><div class="gc-w" id="gCardW"></div>
      <div class="gc-c" id="gCardC"></div><button class="gc-go" id="gCardGo">התחל לצייר</button><div class="gc-t">בלי מילים ובלי אותיות!</div></div></div>`);
  document.body.insertAdjacentHTML("beforeend", `
    <div class="gscr" id="gPass" hidden>
      <div class="sub">תנו את הטאבלט ל־</div><div class="who" id="gPassWho"></div>
      <div class="sub" id="gPassSub"></div>
      <button class="go" id="gReady">▶ יאללה, מתחילים!</button>
    </div>
    <div class="gscr" id="gCount" hidden><div class="num" id="gCountNum">3</div><div class="sub" id="gCountWord"></div><div class="twbig" id="gCountTw" hidden></div></div>
    <button class="act gpause" id="gPause" title="הפסקה ותפריט" hidden>⏸ הפסקה</button>
    <div class="gscr dark" id="gPauseScr" hidden>
      <div class="who">⏸ הפסקה</div>
      <div class="sub" id="gPauseWho"></div>
      <div class="pchips" id="gPauseScores"></div>
      <div class="tvlost" id="gTvLost" hidden>
        <span>📺 הטלוויזיה התנתקה – המשחק עוצר</span>
        <div class="castbtn" title="חיבור מחדש לטלוויזיה"><google-cast-launcher></google-cast-launcher></div>
        <span class="small">לחצו על כפתור השידור ובחרו את הטלוויזיה</span>
      </div>
      <div class="menu">
        <button class="go" id="gResume">▶ המשך</button>
        <button class="linkbtn" id="gNoTv" hidden>המשך בלי טלוויזיה</button>
        <label><span>רמז קטגוריה בטלוויזיה</span><input type="checkbox" id="gOptCat"></label>
        <label><span>🔥🧊≈ כפתורי חם/קר/מילה דומה</span><input type="checkbox" id="gOptHot"></label>
        <label><span>טלוויזיה כהה</span><input type="checkbox" id="gOptDark"></label>
        <button class="btn2" id="gQuit">🏁 סיום המשחק והצגת המנצחים</button>
        <button class="btn2" id="gExit">🏠 יציאה לתפריט הראשי</button>
      </div>
    </div>
    <div class="gscr dark" id="gBetween" hidden>
      <div class="card2"><h2 id="gResTitle"></h2><div class="res" id="gResWords"></div></div>
      <div class="card2"><div id="gBars"></div><div class="sub" id="gNext"></div></div>
      <button class="go" id="gContinue">המשך</button>
    </div>
    <div class="gscr dark" id="gWin" hidden>
      <div class="trophy">🏆</div><div class="who" id="gWinWho"></div>
      <div id="gWinBars"></div>
      <div class="gbtns"><button class="go" id="gAgain">🔁 משחק נוסף</button><button class="btn2" id="gGallery">🖼️ גלריה</button><button class="btn2" id="gToSetup">⚙️ חזרה להגדרות</button></div>
    </div>`);
  const $ = (id) => document.getElementById(id);
  const screens = ["gPass", "gCount", "gPauseScr", "gBetween", "gWin"];
  const only = (id) => { for (const x of screens) $(x).hidden = x !== id; };

  // ---------- state ----------
  let snap = null;          // setup at the start of the run (teams and players stay fixed during a run)
  let run = null, rid = "", turn = null, phase = "idle";
  let ends = 0, left = 0, timerOn = true, goAt = 0, flash = null, tick = null, lastState = null, galleryBack = null;
  let pausedFrom = null;                  // the screen the pause menu covers: "draw" | "pass" | "between"
  let tvLost = false, noTvOk = false;     // TV disconnected / players chose to go on without it
  let hc = { hot: 0, cold: 0, sim: 0 };   // hot/cold/similar-word presses on this word (badge on the button)
  let mv = null;                          // last move between words this turn {k:"skip"|"back"|"giveUp", n, at} – the TV says it (round 10)
  let flyT = 0;                           // the start card's 600 ms flight into the word pill
  let twist = null, prevTwist = null, twAt = 0, dur = 0, pauseAt = 0;   // Crazy Mode: this turn's twist, the one before, its clock
  const twistOf = (id) => TWISTS.find((t) => t.id === id);

  const teamInfo = (id) => {
    const t = snap.teams.find((x) => x.id === id);
    const color = /^#[0-9a-f]{3,8}$/i.test(t.color || "") ? t.color : "#7b5cff";   // goes into style attributes (review v0.9)
    return { id, name: t.name, color, logo: t.logo || "" };
  };
  const player = (id) => { const p = snap.players.find((x) => x.id === id); return p ? { ...p, name: playerLabel(p) } : { name: "?", age: "adult" }; };
  const cvId = (i) => `${rid}t${run.index}w${i}`;
  const scores = () => snap.teams.map((t) => ({ ...teamInfo(t.id), score: run.scores[t.id] }));
  const settings = () => getSetup().settings;
  // Sounds: the TV plays them; the tablet only when no TV is connected (owner default 26A)
  const sfx = createSounds(() => settings().sounds !== false && !hasTv());
  let lastSec = -1, lastCount = -1, stopConfetti = () => {};
  function common() {
    const t = run.turns[Math.min(run.index, run.turns.length - 1)];
    return {
      rid, team: teamInfo(t.teamId), player: player(t.playerId).name,
      round: Math.floor(run.index / turnsPerCycle(snap)) + 1, rounds: snap.cycles, scores: scores(),
    };
  }
  function publish(st) {
    if (st.scr !== "gallery") galleryBack = null;   // a newer screen wins over the gallery's "back"
    lastState = JSON.parse(JSON.stringify({ ...st, dark: !!settings().tvDark, debug: !!settings().debug, sounds: settings().sounds !== false, t: relay.now() }));   // no undefined for Firebase
    relay.setState(lastState);
  }

  // ---------- run ----------
  function start() {
    snap = structuredClone(getSetup());
    snap.teams = playingTeams(snap);              // teams nobody is in sit this game out
    run = newRun(snap);
    run.golden = snap.settings.golden !== false ? goldenTurns(run.turns) : [];   // one golden turn per team
    rid = Date.now().toString(36);
    tvLost = false; noTvOk = false; pausedFrom = null;
    twist = null; prevTwist = null;
    forgetCanvases();                             // the stored canvases stay: the gallery shows them (cleared by "clear gallery")
    guardOn();
    showScreen("draw");
    toPass();
  }

  // ---------- resume after a reload (round 14, feature 1) ----------
  // The run is saved on this tablet at each "pass the tablet" and between-turns screen. A turn cut off by a reload
  // was never applied, so it is replayed by the same player with a new word and nothing counts twice.
  // pick: the words drawn for the turn now running; a reload puts them back in the deck (review r14)
  function save(pick = []) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, at: Date.now(), snap, run, rid, prevTwist, pick })); } catch {}
  }
  function forget() { try { localStorage.removeItem(SAVE_KEY); } catch {} }
  function resumeSaved(g) {
    snap = g.snap; run = g.run; rid = g.rid; prevTwist = g.prevTwist || null;
    if (g.pick && g.pick.length) {                // the cut-off turn's words go back to the deck
      const s = getSetup(), back = new Set(g.pick);
      updateSetup({ ...s, usedWords: s.usedWords.filter((w) => !back.has(w)) });
    }
    tvLost = false; noTvOk = false; pausedFrom = null; twist = null; turn = null;
    forgetCanvases();
    guardOn();
    showScreen("draw");
    if (runOver(run)) toWin(); else toPass();
  }

  function toPass() {
    phase = "pass";
    save();
    setDrawUi(false);
    const t = run.turns[run.index], c = common();
    $("gPass").style.background = `linear-gradient(135deg, #ffffff00, #ffffff40), ${c.team.color}`;
    $("gPassWho").textContent = c.player;
    $("gPassSub").textContent = `קבוצת ${fsi(c.team.name)} · סבב ${iso(c.round)} מתוך ${iso(c.rounds)}`;
    only("gPass");
    publish({ scr: "pass", ...c });
  }

  function ready() {
    if (phase !== "pass") return;
    sfx.unlock();                                 // a tap: the browser now allows sound
    if (tvLost && !noTvOk) { pause(); return; }
    const t = run.turns[run.index];
    const s = getSetup();
    const count = snap.mode === "multi" ? snap.wordsPerTurn : 1;
    const age = player(t.playerId).age;
    const { pool, allHidden } = wordPool(bank, age);  // every word of the level hidden on this tablet → use them all
    const r = pickWords(pool, { age, categories: snap.settings.categories, used: s.usedWords, count });
    if (!r.words.length) { toast("אין מילים לקבוצת הגיל הזו – בדקו את החיבור לאינטרנט ונסו שוב"); return; }
    if (allHidden) toast("כל המילים של הרמה הזו הוסתרו – משתמשים בכולן (⚙️ ← 📚 כל המילים)");
    if (r.widened === "categories") toast("נגמרו המילים בקטגוריות שנבחרו – נוספו קטגוריות אחרות");
    if (r.widened === "reused") toast("נגמרו המילים החדשות – חוזרות מילים שכבר היו");
    updateSetup({ ...s, usedWords: [...new Set([...s.usedWords, ...r.words.map((x) => x.w)])] });
    const isGold = window.__dpGold ?? run.golden.includes(run.index);   // __dpGold: tests
    const gold = isGold ? Math.floor(Math.random() * r.words.length) : -1;
    turn = newTurn(r.words.map((x, i) => (i === gold ? { ...x, gold: true } : x)));
    if (snap.crazy && !window.__dpTwist) {          // round 9 (owner 51A): a bag – every ticked twist once before repeats
      const n = nextFromBag(snap.settings.twists, run.twBag, prevTwist);
      run.twBag = n.bag; twist = n.id;
    } else twist = snap.crazy ? window.__dpTwist : null;                  // __dpTwist: tests
    if (twist) prevTwist = twist;
    save(r.words.map((x) => x.w));
    phase = "count";
    setDrawUi(false);
    goAt = relay.now() + COUNT_MS;
    lastCount = -1;
    const golden = gold >= 0;
    $("gCount").style.background = golden ? GOLD_BG : common().team.color;
    $("gCount").classList.toggle("golden", golden);
    $("gCountWord").textContent = (golden ? "⭐ מילת זהב – ניקוד כפול! · " : "") + (count > 1 ? `${iso(count)} מילים מחכות לך` : "המילה שלך: " + currentWord(turn).w);
    if (golden) sfx.play("golden");
    const tw = twistOf(twist);
    $("gCountTw").hidden = !tw;
    $("gCountTw").innerHTML = tw ? `<b>🤪 ${tw.icon} ${esc(tw.label)}</b><span>${esc(tw.desc)}</span>` : "";
    only("gCount");
    publish({ scr: "count", goAt, tw: twist, gold: golden, ...common() });
    clearInterval(tick);
    tick = setInterval(() => {
      const ms = goAt - relay.now();
      const n = Math.max(1, Math.ceil(ms / 1000));
      if (n !== lastCount) { lastCount = n; sfx.play("tick"); }
      $("gCountNum").textContent = n;
      if (ms <= 0) beginDraw();
    }, 100);
  }

  // Round 14 (owner 3A): after 3-2-1 the board shows with a big card of the word(s); the clock waits ("hold")
  // until the drawer taps "התחל לצייר", then the card shrinks into the word pill and the turn starts.
  function beginDraw() {
    clearInterval(tick);
    phase = "card";
    timerOn = snap.settings.timerOn;
    const secs = turnSeconds(snap.settings.timer[player(run.turns[run.index].playerId).age], turn.words.length, snap.crazy ? CRAZY_BONUS : 0);
    dur = timerOn ? secs * 1000 : 0;
    ends = timerOn ? relay.now() + dur : 0;
    twAt = relay.now();
    flash = null; mv = null;
    resetHc();
    coolUntil = 0; clearTimeout(coolT); $("gGuessed").classList.remove("cool");   // a new turn: ✔ is ready at once (not in resetHc: that runs on every word move)
    only(null);
    setDrawUi(true);
    pauseAt = 0;
    resetTools();
    openCanvas(cvId(turn.cur));
    showTurn();
    timerShow(dur);
    if (window.__dpNoCard) return go();             // tests: straight into the turn
    const ws = turn.words;
    $("gCardW").innerHTML = ws.map((x) => `<span${x.gold ? ' class="gold"' : ""}>${x.gold ? "⭐ " : ""}${esc(x.w)}</span>`).join("");
    $("gCardW").classList.toggle("many", ws.length > 1);
    $("gCardC").textContent = ws.length > 1 ? `${ws.length} מילים · מתחילים מהראשונה` : "קטגוריה: " + catLabel(ws[0].cat);
    const c = $("gCard");
    c.classList.remove("fly"); c.style.removeProperty("--dx"); c.style.removeProperty("--dy");
    c.hidden = false;
  }
  function go() {
    if (phase !== "card") return;
    const c = $("gCard");
    if (!c.hidden && !window.__dpNoCard) {
      const a = c.querySelector(".gc-in").getBoundingClientRect(), b = $("gWord").getBoundingClientRect();
      c.style.setProperty("--dx", (b.left + b.width / 2 - (a.left + a.width / 2)) + "px");
      c.style.setProperty("--dy", (b.top + b.height / 2 - (a.top + a.height / 2)) + "px");
      c.style.setProperty("--sc", Math.max(0.15, Math.min(0.6, b.width / a.width)).toFixed(2));
      c.classList.add("fly");
      phase = "flying";
      flyT = setTimeout(() => { c.hidden = true; c.classList.remove("fly"); startClock(); }, 600);
      return;
    }
    c.hidden = true;
    startClock();
  }
  function startClock() {
    if (phase !== "card" && phase !== "flying") return;
    phase = "draw";
    ends = timerOn ? relay.now() + dur : 0;
    twAt = relay.now();
    setDrawUi(true);
    $("gWord").classList.remove("glow"); void $("gWord").offsetWidth; $("gWord").classList.add("glow");
    setTwist(twist, { at: twAt, state: () => ({ timerOn, dur, ends, left, twAt, pauseAt, scr: phase === "pause" ? "pause" : "draw" }) });
    publishDraw();
    onDrawStart();                                  // e.g. the two-finger zoom tip (round 13)
    tick = setInterval(onTick, 200);
    onTick();
    if (tvLost && !noTvOk) pause();               // the TV dropped while the card showed (review r14)
  }
  // the number clock and the thin bar on the top edge (round 14, owner 2): team colour, red in the last 20 s
  function timerShow(rem) {
    $("gTimer").textContent = iso(mmss(rem));
    $("gTimer").classList.toggle("low", rem <= 10000);
    $("gTbar").hidden = !timerOn;
    $("gTbar").style.setProperty("--tc", run ? common().team.color : "#7b5cff");
    $("gTbar").firstElementChild.style.width = (dur ? Math.max(0, Math.min(1, rem / dur)) * 100 : 100) + "%";
    $("gTbar").classList.toggle("late", rem <= 20000 && dur > 20000 && phase === "draw");
  }

  function onTick() {
    if (phase !== "draw" || !timerOn) return;
    const rem = ends - relay.now();
    timerShow(rem);
    const sec = Math.ceil(rem / 1000);
    if (sec <= 10 && sec >= 1 && sec !== lastSec) { lastSec = sec; sfx.play(sec <= 3 ? "tickLast" : "tick"); }
    if (sec > 10) lastSec = -1;
    if (rem <= 0) endTurn();
  }

  function showTurn() {
    const w = currentWord(turn), n = turn.words.length, done = turn.words.filter((x) => x.status === "guessed").length;
    // multi-word: ▶ previous and ◀ next sit on each side of the word; the count goes under the word
    const count = n > 1 ? ` · מילה ${iso(turn.cur + 1 + " / " + n)}` + (done ? ` · ✔ ${iso(done)}` : "") : "";
    const tw = twistOf(twist), twTxt = tw ? `${tw.icon} ${esc(tw.label)} · ` : "";
    $("gWord").innerHTML = `<span class="wrow"><span class="lbl">ציירו:</span>${w.gold ? "⭐ " : ""}${esc(w.w)}</span><small><span id="gWi">${w.gold ? "מילת זהב " + iso("×2") + " · " : ""}${twTxt}${esc(catLabel(w.cat))}${count}</span></small>`;
    $("gWord").classList.toggle("golden", !!w.gold);
    $("gBack").hidden = $("gSkip").hidden = n < 2;
    $("gTop").classList.toggle("multi", n > 1);
    $("gTimer").hidden = !timerOn;
    $("gEnd").hidden = timerOn;
    const hc = !!settings().hotCold;
    $("gHot").hidden = $("gCold").hidden = $("gSim").hidden = !hc;
    publishDraw();
  }

  function publishDraw() {
    const w = currentWord(turn), n = turn.words.length;
    publish({
      scr: phase === "pause" ? "pause" : "draw", ...common(), cv: cvId(turn.cur),
      hold: phase === "card" || phase === "flying",   // round 14: the TV clock waits while the start card shows
      timerOn, ends, left, wi: turn.cur + 1, wn: n, done: turn.words.filter((x) => x.status === "guessed").length,
      cat: settings().showCategory ? catLabel(w.cat) : null, flash, mv, tw: phase === "card" || phase === "flying" ? null : twist, twAt, dur, pauseAt, gold: !!w.gold,
    });
  }

  function moveTo(next, k = null) {
    if (next === turn) return;                    // nowhere else to go: keep the canvas as it is
    const from = turn.cur;
    turn = next;
    resetHc();
    if (turnDone(turn)) return endTurn();
    if (k && turn.cur !== from) mv = { k, n: (mv ? mv.n : 0) + 1, at: relay.now() };   // skip / back / give up: the TV says so
    openCanvas(cvId(turn.cur));
    showTurn();
  }

  function endTurn() {
    closeAsk();
    if (phase !== "draw" && phase !== "pause") return;
    clearInterval(tick);
    stopGesture();                                // a finger still down must not draw on the finished picture
    setTwist(null);
    phase = "between";
    setDrawUi(false);
    const words = turn.words.map((x, i) => ({ ...x, cv: cvId(i) }));
    const result = finishTurn(turn);
    const before = common();
    run = applyResult(run, result);
    const n = words.length;
    $("gResTitle").textContent = n > 1 ? `✔ ${iso(result.hits)} מתוך ${iso(n)} נוחשו!` + (result.points > result.hits ? ` (${iso("+" + result.points)})` : "")
      : result.points ? `✔ ניחשו! ${iso("+" + result.points)}` : "✖ לא ניחשו הפעם";
    $("gResWords").innerHTML = result.words.map((x) =>
      `<span dir="auto" class="${x.status === "guessed" ? "yes" : "no"}">${x.status === "guessed" ? "✔" : "✖"} ${x.gold ? "⭐ " : ""}${esc(x.w)}</span>`).join("");
    saveToGallery(before, words, result);
    save();
    bars($("gBars"));
    const over = runOver(run);
    const nx = over ? null : run.turns[run.index];
    $("gNext").textContent = over ? "זה היה התור האחרון!" : `התור הבא: ${fsi(player(nx.playerId).name)} (${fsi(teamInfo(nx.teamId).name)})`;
    $("gContinue").textContent = over ? "🏆 לתוצאות" : "המשך";
    only("gBetween");
    sfx.play(cheersFor(result.hits, n) ? "cheer" : "buzzer");
    publish({
      scr: "between", ...before, scores: scores(),
      result: { points: result.points, hits: result.hits, words: result.words.map((x, i) => ({ w: x.w, cv: words[i].cv, ok: x.status === "guessed", gold: !!x.gold })) },
      next: nx ? { player: player(nx.playerId).name, team: teamInfo(nx.teamId) } : null,
    });
  }

  // Gallery (round 8): every drawn word of the turn, kept on the tablet until "clear gallery".
  function saveToGallery(c, words, result) {
    const at = Date.now();
    const entries = words.filter((x) => drawn(x.cv)).map((x, i) => ({
      rid, cv: x.cv, w: x.w, player: c.player, team: c.team.name, color: c.team.color, logo: teamLogo(c.team.id),
      ok: result.words[words.indexOf(x)].status === "guessed", gold: !!x.gold, at: at + i,
    }));
    if (!entries.length) return;
    const s = getSetup();
    updateSetup({ ...s, gallery: addEntries(s.gallery, entries) });
  }
  const teamLogo = (id) => (snap.teams.find((t) => t.id === id) || {}).logo || "";
  const gameGallery = () => (getSetup().gallery || []).filter((g) => g.rid === rid)
    .map(({ cv, w, player, team, color, ok, gold }) => ({ cv, w, player, team, color, ok: !!ok, gold: !!gold }));

  function bars(el) {
    const list = scores(), max = Math.max(1, ...list.map((x) => x.score));
    el.innerHTML = list.map((x) => `<div class="bar"><span><bdi>${esc(x.name)}</bdi></span>
      <div class="fill" style="width:${Math.max(8, (x.score / max) * 100)}%;background:${x.color}">${iso(x.score)}</div></div>`).join("");
  }

  function toWin() {
    closeAsk();
    clearInterval(tick);
    setTwist(null);
    phase = "win";
    forget();
    setDrawUi(false);
    const st = standings(run);
    const names = st.winners.map((id) => teamInfo(id).name);
    const solo = snap.teams.length === 1;
    $("gWinWho").textContent = solo ? `כל הכבוד! ${iso(st.order[0].score)} נקודות` :
      names.length > 1 ? "תיקו! " + names.map(fsi).join(" ו") : fsi(names[0]) + " ניצחו!";
    $("gWinWho").style.color = names.length > 1 || solo ? "" : teamInfo(st.winners[0]).color;
    bars($("gWinBars"));
    only("gWin");
    stopConfetti = confetti(document.body, 7000);
    sfx.play("fanfare");
    publish({ scr: "win", rid, scores: scores(), winners: st.winners.map(teamInfo), gallery: gameGallery() });   // TV: slideshow after the winner
  }

  function exit() {
    closeAsk();
    stopConfetti();
    setTwist(null);
    clearInterval(tick);
    phase = "idle"; run = null; turn = null;
    forget();
    tvLost = false; noTvOk = false;
    guardOff();
    setDrawUi(false);
    only(null);
    showScreen("setup");
  }

  // ---------- pause ----------
  // The pause menu covers the drawing, the "pass the tablet" screen or the between-turns screen.
  function pause() {
    if (phase === "count") {                      // countdown: back to "pass the tablet", words go back to the deck
      clearInterval(tick);
      const s = getSetup(), picked = new Set(turn.words.map((x) => x.w));
      updateSetup({ ...s, usedWords: s.usedWords.filter((w) => !picked.has(w)) });
      toPass();
    }
    if (phase !== "draw" && phase !== "pass" && phase !== "between") return;
    pausedFrom = phase;
    if (phase === "draw") {
      stopGesture();
      left = timerOn ? Math.max(0, ends - relay.now()) : 0;
      pauseAt = relay.now();
      pauseTwist(true);                           // fading / falling ink stands still under the pause screen
    }
    phase = "pause";
    const s = settings();
    $("gOptCat").checked = !!s.showCategory; $("gOptHot").checked = !!s.hotCold; $("gOptDark").checked = !!s.tvDark;
    $("gPause").hidden = true;
    pauseLook();
    showTvWarning();
    only("gPauseScr");
    if (pausedFrom === "draw") publishDraw();
  }
  function resume() {
    if (phase !== "pause" || (tvLost && !noTvOk)) return;
    phase = pausedFrom;
    $("gPause").hidden = false;
    if (phase === "draw") {
      if (timerOn) ends = relay.now() + left;
      twAt += relay.now() - pauseAt;              // the twist's own clock skips the pause (Shrinking with no timer)
      pauseAt = 0;
      pauseTwist(false);
      left = 0;
      only(null);
      showTurn();
    } else only(phase === "pass" ? "gPass" : "gBetween");
  }
  // Owner round 10: the pause screen wears the playing team's colour (like "pass the tablet") and shows each team's score in its colour
  function pauseLook() {
    const c = common();
    $("gPauseScr").style.background = `linear-gradient(160deg, #0000, #0007), ${c.team.color}`;
    $("gPauseWho").textContent = `${c.player} · קבוצת ${c.team.logo ? c.team.logo + " " : ""}${fsi(c.team.name)}`;
    $("gPauseScores").innerHTML = scores().map((x) => `<span class="pchip${x.id === c.team.id ? " now" : ""}" style="background:${x.color}">${x.logo ? esc(x.logo) + " " : ""}<bdi>${esc(x.name)}</bdi> ${iso(x.score)}</span>`).join("");
  }
  function showTvWarning() {
    $("gTvLost").hidden = !tvLost;
    $("gNoTv").hidden = !tvLost || noTvOk;
    $("gResume").disabled = tvLost && !noTvOk;
  }
  for (const [id, key] of [["gOptCat", "showCategory"], ["gOptHot", "hotCold"], ["gOptDark", "tvDark"]]) {
    $(id).onchange = () => {
      const s = getSetup();
      updateSetup({ ...s, settings: { ...s.settings, [key]: $(id).checked } });
      if (pausedFrom === "draw") publishDraw();
      else if (lastState) publish({ ...lastState });   // pass / between screens: only the TV look (dark) changes
    };
  }

  // ---------- buttons ----------
  $("gReady").onclick = ready;
  $("gCardGo").onclick = go;
  // Owner round 10: after ✔ the button rests 2 s (a bar drains across it), so a double tap does not skip a word.
  // window.__dpGuessCool: tests set it (0 = off).
  let coolUntil = 0, coolT = 0;
  function coolGuessed() {
    const ms = window.__dpGuessCool ?? 2000;
    if (!ms) return;
    coolUntil = performance.now() + ms;
    const b = $("gGuessed");
    b.style.setProperty("--cool", ms + "ms");
    b.classList.remove("cool"); void b.offsetWidth; b.classList.add("cool");
    clearTimeout(coolT); coolT = setTimeout(() => b.classList.remove("cool"), ms);
  }
  $("gGuessed").onclick = () => {
    if (phase !== "draw" || performance.now() < coolUntil) return;
    coolGuessed();
    const next = guessed(turn);
    if (!turnDone(next)) { burst("✔ ניחשו!", { size: "90px", ms: 1200 }); sfx.play("cheer"); }   // more words to go
    moveTo(next);
  };
  $("gSkip").onclick = () => phase === "draw" && moveTo(skip(turn), "skip");
  $("gBack").onclick = () => phase === "draw" && moveTo(back(turn), "back");
  $("gGiveUp").onclick = () => {
    if (phase !== "draw") return;
    const at = turn, cur = turn.cur;
    ask("לוותר על המילה?", { yes: "🏳️ כן, לוותר", icon: "🏳️" }).then((y) => {
      if (y && phase === "draw" && turn === at && turn.cur === cur) moveTo(giveUp(turn), "giveUp");   // still the same word
    });
  };
  $("gEnd").onclick = () => { if (phase === "draw") ask("לסיים את התור?", { yes: "⏹ כן, לסיים", icon: "⏹" }).then((y) => { if (y && phase === "draw") endTurn(); }); };
  $("gHot").onclick = () => hotCold("hot");
  $("gCold").onclick = () => hotCold("cold");
  $("gSim").onclick = () => hotCold("sim");          // round 11: ≈ similar word (owner 1A: with the hot/cold switch)
  $("gPause").onclick = pause;
  $("gResume").onclick = resume;
  $("gQuit").onclick = () => {
    const q = pausedFrom === "draw" ? "לסיים את המשחק עכשיו? התור הזה לא ייספר" : "לסיים את המשחק עכשיו ולהציג את המנצחים?";
    ask(q, { yes: "🏁 כן, לסיים", icon: "🏁" }).then((y) => { if (y) toWin(); });
  };
  $("gExit").onclick = () => ask("לצאת לתפריט הראשי? המשחק הזה ייגמר בלי תוצאות", { yes: "🏠 כן, לצאת", icon: "🏠" }).then((y) => { if (y) exit(); });
  $("gNoTv").onclick = () => { noTvOk = true; showTvWarning(); };
  $("gContinue").onclick = () => (runOver(run) ? toWin() : toPass());
  $("gAgain").onclick = () => {
    stopConfetti();
    if (!hasTv()) { toast("חברו קודם את הטלוויזיה: לחצו על כפתור השידור 📺"); return; }
    start();
  };
  $("gToSetup").onclick = exit;
  $("gGallery").onclick = () => openGallery(rid);

  function hotCold(k) {
    if (phase !== "draw") return;
    flash = { k, n: (flash ? flash.n : 0) + 1, at: relay.now() };
    publishDraw();
    sfx.play(k);
    // feedback on the tablet: the button glows and counts, and the word flashes over the drawing (as on the TV)
    hc[k]++;
    const b = $({ hot: "gHot", cold: "gCold", sim: "gSim" }[k]), badge = b.querySelector(".badge");
    badge.hidden = false; badge.textContent = "⁦×" + hc[k] + "⁩";
    b.classList.remove("pressed"); void b.offsetWidth; b.classList.add("pressed");
    const f = $("gFlash");
    f.className = "hcflash " + k;
    f.innerHTML = k === "sim" ? `<b class="simi">≈</b><span>מילה דומה!</span>`
      : (k === "hot" ? FLAME("#ff5a2a", 64) : SNOW("#2d8cff", 64)) + `<span>${k === "hot" ? "חם!" : "קר!"}</span>`;
    f.hidden = false; void f.offsetWidth; f.classList.add("go");
    clearTimeout(f._t); f._t = setTimeout(() => { f.hidden = true; }, 1300);
  }
  function resetHc() {
    hc = { hot: 0, cold: 0, sim: 0 };
    for (const id of ["gHot", "gCold", "gSim"]) { $(id).classList.remove("pressed"); $(id).querySelector(".badge").hidden = true; }
    $("gFlash").hidden = true;
  }

  function setDrawUi(on) {
    if (!on) { $("gCard").hidden = true; clearTimeout(flyT); }
    $("gTop").hidden = $("gActs").hidden = !on;
    // ⏸ stays on every screen of a running game except the countdown, the pause menu and the winner screen
    $("gPause").hidden = !run || phase === "count" || phase === "card" || phase === "flying" || phase === "win" || phase === "pause";
    $("gTbar").hidden = !on || !timerOn;
    $("gActs").classList.toggle("wait", phase === "card" || phase === "flying");   // no ✔ / give up before the turn starts
    $("home").hidden = !!run;                    // during a run, leave through ⏸ → exit
    $("setBtn").hidden = !!run || !settings().debug;   // test options: only in debug mode, never in a game
    document.body.classList.toggle("running", !!run);
  }

  // ---------- the TV ----------
  function onTvLost() {
    if (!run || hasTv()) return;
    if (tvLost) { if (phase === "pause") showTvWarning(); return; }   // already known (statuses repeat)
    tvLost = true;
    if (phase === "pause") showTvWarning();
    else if (phase !== "win") pause();
  }
  function onTvBack() {
    if (!tvLost) return;
    tvLost = false; noTvOk = false;
    if (phase === "pause") { showTvWarning(); toast("📺 הטלוויזיה חזרה – לחצו המשך"); }
  }

  // ---------- leaving by accident ----------
  let guarded = false;
  function guardOn() {
    if (guarded) return;
    guarded = true;
    history.pushState({ dp: "game" }, "");
  }
  function guardOff() { guarded = false; }
  addEventListener("popstate", () => {
    if (!guarded) return;
    history.pushState({ dp: "game" }, "");         // stay until the answer is "yes"
    if (asking()) return;                          // back pressed again while asking: one question is enough
    ask("לצאת מהמשחק?", { yes: "🏠 כן, לצאת", icon: "🏠" }).then((y) => {
      if (!y || !guarded) return;
      exit();
      history.back();                              // drop the entry pushed above, so "back" leaves the app as before
    });
  });
  addEventListener("beforeunload", (e) => { if (guarded) e.preventDefault(); });

  return {
    start,
    /** A game this tablet left in the middle (page reload), or null. Older than 12 hours = forgotten. */
    saved() {
      try {
        const g = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
        if (!g || g.v !== 1 || !g.run || !g.snap || Date.now() - g.at > 12 * 3600e3) { forget(); return null; }
        return g;
      } catch { forget(); return null; }
    },
    resume: (g) => { if (!run) resumeSaved(g); },
    forgetSaved: forget,
    tvLost: onTvLost,
    tvBack: onTvBack,
    get phase() { return phase; },
    get running() { return !!run; },
    get turn() { return turn; },
    get twist() { return twist; },
    get run() { return run; },
    get state() { return lastState; },
    sfx,
    /** "How to play" demo on the TV, starting at relay time `at` (only between games). */
    howto(at, pauseAt = 0) { if (!run) publish({ scr: "howto", at, pauseAt }); },
    /** Gallery (round 9, owner 49A): show one drawing on the TV (big replay + QR); null = put the TV back as it was. */
    gallery(e) {
      if (e) { if (!galleryBack) galleryBack = lastState; publish({ scr: "gallery", g: e }); }
      else if (galleryBack) { const b = galleryBack; galleryBack = null; lastState = b; relay.setState({ ...b, t: relay.now() }); }
    },
    /** Tell the TV what the tablet shows when no game turn is running. */
    idle(which) {
      if (run) return;
      if (which === "draw") { publish({ scr: "free", cv: "free" }); return; }
      const s = getSetup();                         // round 9 (owner 60A): the TV shows the setup live – teams, logos, colours, players
      publish({ scr: "setup", cv: null, lobby: {
        teams: s.teams.map((t) => ({ name: t.name, color: t.color, logo: t.logo || "",
          players: t.players.map((id) => s.players.find((p) => p.id === id)).filter(Boolean).map((p) => ({ id: p.id, l: playerLabel(p), a: p.age || "adult" })) })),   // a: the level tag (round 11)
        cycles: s.cycles, crazy: !!s.crazy, golden: s.settings.golden !== false, words: s.mode === "multi" ? s.wordsPerTurn : 1 } });
    },
  };
}
