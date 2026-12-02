// Tablet game flow: pass screen → 3-2-1 → drawing turn → between turns → winner.
// Rules live in game.js; this file draws the screens, runs the timer and tells the TV what to show.
// The TV state (relay.setState) never holds the secret word while a turn runs.
import {
  newRun, pickWords, newTurn, currentWord, turnDone, guessed, skip, back, finishTurn,
  applyResult, runOver, standings, turnsPerCycle,
} from "./game.js";
import { CATEGORIES, playingTeams } from "./setup.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const catLabel = (id) => (CATEGORIES.find((c) => c.id === id) || { label: "" }).label;
const iso = (x) => "⁦" + x + "⁩";               // keep numbers and times in order inside Hebrew
const fsi = (x) => "⁨" + x + "⁩";               // names: own direction (an English name inside Hebrew)
export const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
const COUNT_MS = 3000;

export function initPlay({ relay, bank, getSetup, updateSetup, openCanvas, forgetCanvases, showScreen, toast, stopGesture = () => {} }) {
  // ---------- DOM ----------
  const draw = document.getElementById("drawScreen");
  draw.insertAdjacentHTML("beforeend", `
    <div class="gtop" id="gTop" hidden>
      <div class="gw" id="gWords"><button id="gBack" title="המילה הקודמת">▶</button><span id="gWi"></span><button id="gSkip" title="דלג למילה הבאה">◀</button></div>
      <div class="gword" id="gWord"></div>
      <div class="gtimer" id="gTimer"></div>
    </div>
    <div class="side l" id="gActs" hidden>
      <button class="act ok" id="gGuessed">✔ ניחשו!</button>
      <button class="act" id="gHot" title="חם">🔥</button>
      <button class="act" id="gCold" title="קר">🧊</button>
      <button class="act" id="gEnd">⏹ סיום תור</button>
    </div>`);
  draw.querySelector(".corner").insertAdjacentHTML("afterbegin",
    `<button class="fab" id="gPause" title="הפסקה" hidden>⏸</button>`);
  document.body.insertAdjacentHTML("beforeend", `
    <div class="gscr" id="gPass" hidden>
      <div class="sub">תנו את הטאבלט ל־</div><div class="who" id="gPassWho"></div>
      <div class="sub" id="gPassSub"></div>
      <button class="go" id="gReady">אני מוכן!</button>
    </div>
    <div class="gscr" id="gCount" hidden><div class="num" id="gCountNum">3</div><div class="sub" id="gCountWord"></div></div>
    <div class="gscr dark" id="gPauseScr" hidden>
      <div class="who">⏸ הפסקה</div>
      <div class="menu">
        <button class="go" id="gResume">▶ המשך</button>
        <label><span>רמז קטגוריה בטלוויזיה</span><input type="checkbox" id="gOptCat"></label>
        <label><span>כפתורי חם/קר</span><input type="checkbox" id="gOptHot"></label>
        <label><span>טלוויזיה כהה</span><input type="checkbox" id="gOptDark"></label>
        <button class="btn2" id="gQuit">🏁 סיום המשחק</button>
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
      <div class="gbtns"><button class="go" id="gAgain">🔁 משחק נוסף</button><button class="btn2" id="gToSetup">⚙️ חזרה להגדרות</button></div>
    </div>`);
  const $ = (id) => document.getElementById(id);
  const screens = ["gPass", "gCount", "gPauseScr", "gBetween", "gWin"];
  const only = (id) => { for (const x of screens) $(x).hidden = x !== id; };

  // ---------- state ----------
  let snap = null;          // setup at the start of the run (teams and players stay fixed during a run)
  let run = null, rid = "", turn = null, phase = "idle";
  let ends = 0, left = 0, timerOn = true, goAt = 0, flash = null, tick = null, lastState = null;

  const teamInfo = (id) => { const t = snap.teams.find((x) => x.id === id); return { id, name: t.name, color: t.color }; };
  const player = (id) => snap.players.find((p) => p.id === id) || { name: "?", age: "adult" };
  const cvId = (i) => `${rid}t${run.index}w${i}`;
  const scores = () => snap.teams.map((t) => ({ ...teamInfo(t.id), score: run.scores[t.id] }));
  const settings = () => getSetup().settings;
  function common() {
    const t = run.turns[Math.min(run.index, run.turns.length - 1)];
    return {
      rid, team: teamInfo(t.teamId), player: player(t.playerId).name,
      round: Math.floor(run.index / turnsPerCycle(snap)) + 1, rounds: snap.cycles, scores: scores(),
    };
  }
  function publish(st) {
    lastState = JSON.parse(JSON.stringify({ ...st, dark: !!settings().tvDark, t: relay.now() }));   // no undefined for Firebase
    relay.setState(lastState);
  }

  // ---------- run ----------
  function start() {
    snap = structuredClone(getSetup());
    snap.teams = playingTeams(snap);              // teams nobody is in sit this game out
    run = newRun(snap);
    rid = Date.now().toString(36);
    forgetCanvases();
    relay.clearCanvases();
    guardOn();
    showScreen("draw");
    toPass();
  }

  function toPass() {
    phase = "pass";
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
    const t = run.turns[run.index];
    const s = getSetup();
    const count = snap.mode === "multi" ? snap.wordsPerTurn : 1;
    const r = pickWords(bank, { age: player(t.playerId).age, categories: snap.settings.categories, used: s.usedWords, count });
    if (!r.words.length) { toast("אין מילים לקבוצת הגיל הזו – בדקו את החיבור לאינטרנט ונסו שוב"); return; }
    if (r.widened === "categories") toast("נגמרו המילים בקטגוריות שנבחרו – נוספו קטגוריות אחרות");
    if (r.widened === "reused") toast("נגמרו המילים החדשות – חוזרות מילים שכבר היו");
    updateSetup({ ...s, usedWords: [...new Set([...s.usedWords, ...r.words.map((x) => x.w)])] });
    turn = newTurn(r.words);
    phase = "count";
    goAt = relay.now() + COUNT_MS;
    $("gCount").style.background = common().team.color;
    $("gCountWord").textContent = count > 1 ? `${iso(count)} מילים מחכות לך` : "המילה שלך: " + currentWord(turn).w;
    only("gCount");
    publish({ scr: "count", goAt, ...common() });
    clearInterval(tick);
    tick = setInterval(() => {
      const ms = goAt - relay.now();
      $("gCountNum").textContent = Math.max(1, Math.ceil(ms / 1000));
      if (ms <= 0) beginDraw();
    }, 100);
  }

  function beginDraw() {
    clearInterval(tick);
    phase = "draw";
    timerOn = snap.settings.timerOn;
    const secs = snap.settings.timer[player(run.turns[run.index].playerId).age] || 60;
    ends = timerOn ? relay.now() + secs * 1000 : 0;
    flash = null;
    only(null);
    setDrawUi(true);
    openCanvas(cvId(turn.cur));
    showTurn();
    tick = setInterval(onTick, 200);
    onTick();
  }

  function onTick() {
    if (phase !== "draw" || !timerOn) return;
    const rem = ends - relay.now();
    $("gTimer").textContent = iso(mmss(rem));
    $("gTimer").classList.toggle("low", rem <= 10000);
    if (rem <= 0) endTurn();
  }

  function showTurn() {
    const w = currentWord(turn), n = turn.words.length, done = turn.words.filter((x) => x.status === "guessed").length;
    $("gWord").innerHTML = `${esc(w.w)}<small>${esc(catLabel(w.cat))}</small>`;
    $("gWords").hidden = n < 2;
    $("gWi").textContent = `מילה ${iso(turn.cur + 1 + " / " + n)}` + (done ? ` · ✔ ${iso(done)}` : "");
    $("gTimer").hidden = !timerOn;
    $("gEnd").hidden = timerOn;
    const hc = !!settings().hotCold;
    $("gHot").hidden = $("gCold").hidden = !hc;
    publishDraw();
  }

  function publishDraw() {
    const w = currentWord(turn), n = turn.words.length;
    publish({
      scr: phase === "pause" ? "pause" : "draw", ...common(), cv: cvId(turn.cur),
      timerOn, ends, left, wi: turn.cur + 1, wn: n, done: turn.words.filter((x) => x.status === "guessed").length,
      cat: settings().showCategory ? catLabel(w.cat) : null, flash,
    });
  }

  function moveTo(next) {
    if (next === turn) return;                    // nowhere else to go: keep the canvas as it is
    turn = next;
    if (turnDone(turn)) return endTurn();
    openCanvas(cvId(turn.cur));
    showTurn();
  }

  function endTurn() {
    if (phase !== "draw" && phase !== "pause") return;
    clearInterval(tick);
    stopGesture();                                // a finger still down must not draw on the finished picture
    phase = "between";
    setDrawUi(false);
    const words = turn.words.map((x, i) => ({ ...x, cv: cvId(i) }));
    const result = finishTurn(turn);
    const before = common();
    run = applyResult(run, result);
    const n = words.length;
    $("gResTitle").textContent = n > 1 ? `✔ ${iso(result.points)} מתוך ${iso(n)} נוחשו!` : result.points ? "✔ ניחשו! +1" : "✖ לא ניחשו הפעם";
    $("gResWords").innerHTML = result.words.map((x) =>
      `<span dir="auto" class="${x.status === "guessed" ? "yes" : "no"}">${x.status === "guessed" ? "✔" : "✖"} ${esc(x.w)}</span>`).join("");
    bars($("gBars"));
    const over = runOver(run);
    const nx = over ? null : run.turns[run.index];
    $("gNext").textContent = over ? "זה היה התור האחרון!" : `הבא בתור: ${fsi(player(nx.playerId).name)} (${fsi(teamInfo(nx.teamId).name)})`;
    $("gContinue").textContent = over ? "🏆 לתוצאות" : "המשך";
    only("gBetween");
    publish({
      scr: "between", ...before, scores: scores(),
      result: { points: result.points, words: result.words.map((x, i) => ({ w: x.w, cv: words[i].cv, ok: x.status === "guessed" })) },
      next: nx ? { player: player(nx.playerId).name, team: teamInfo(nx.teamId) } : null,
    });
  }

  function bars(el) {
    const list = scores(), max = Math.max(1, ...list.map((x) => x.score));
    el.innerHTML = list.map((x) => `<div class="bar"><span>${esc(x.name)}</span>
      <div class="fill" style="width:${Math.max(8, (x.score / max) * 100)}%;background:${x.color}">${iso(x.score)}</div></div>`).join("");
  }

  function toWin() {
    clearInterval(tick);
    phase = "win";
    setDrawUi(false);
    const st = standings(run);
    const names = st.winners.map((id) => teamInfo(id).name);
    const solo = snap.teams.length === 1;
    $("gWinWho").textContent = solo ? `כל הכבוד! ${iso(st.order[0].score)} נקודות` :
      names.length > 1 ? "תיקו! " + names.map(fsi).join(" ו") : fsi(names[0]) + " ניצחו!";
    $("gWinWho").style.color = names.length > 1 || solo ? "" : teamInfo(st.winners[0]).color;
    bars($("gWinBars"));
    only("gWin");
    publish({ scr: "win", rid, scores: scores(), winners: st.winners.map(teamInfo) });
  }

  function exit() {
    clearInterval(tick);
    phase = "idle"; run = null; turn = null;
    guardOff();
    setDrawUi(false);
    only(null);
    showScreen("setup");
  }

  // ---------- pause ----------
  function pause() {
    if (phase !== "draw") return;
    stopGesture();
    left = timerOn ? Math.max(0, ends - relay.now()) : 0;
    phase = "pause";
    const s = settings();
    $("gOptCat").checked = !!s.showCategory; $("gOptHot").checked = !!s.hotCold; $("gOptDark").checked = !!s.tvDark;
    only("gPauseScr");
    publishDraw();
  }
  function resume() {
    if (phase !== "pause") return;
    if (timerOn) ends = relay.now() + left;
    left = 0;
    phase = "draw";
    only(null);
    showTurn();
  }
  for (const [id, key] of [["gOptCat", "showCategory"], ["gOptHot", "hotCold"], ["gOptDark", "tvDark"]]) {
    $(id).onchange = () => {
      const s = getSetup();
      updateSetup({ ...s, settings: { ...s.settings, [key]: $(id).checked } });
      publishDraw();
    };
  }

  // ---------- buttons ----------
  $("gReady").onclick = ready;
  $("gGuessed").onclick = () => phase === "draw" && moveTo(guessed(turn));
  $("gSkip").onclick = () => phase === "draw" && moveTo(skip(turn));
  $("gBack").onclick = () => phase === "draw" && moveTo(back(turn));
  $("gEnd").onclick = () => { if (phase === "draw" && confirm("לסיים את התור?")) endTurn(); };
  $("gHot").onclick = () => hotCold("hot");
  $("gCold").onclick = () => hotCold("cold");
  $("gPause").onclick = pause;
  $("gResume").onclick = resume;
  $("gQuit").onclick = () => { if (confirm("לסיים את המשחק עכשיו? התור הזה לא ייספר")) toWin(); };
  $("gContinue").onclick = () => (runOver(run) ? toWin() : toPass());
  $("gAgain").onclick = start;
  $("gToSetup").onclick = exit;

  function hotCold(k) {
    if (phase !== "draw") return;
    flash = { k, n: (flash ? flash.n : 0) + 1, at: relay.now() };
    publishDraw();
  }

  function setDrawUi(on) {
    $("gTop").hidden = $("gActs").hidden = $("gPause").hidden = !on;
    $("home").hidden = !!run;                    // during a run, leave only through pause → end game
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
    if (confirm("לצאת מהמשחק?")) exit();
    else history.pushState({ dp: "game" }, "");
  });
  addEventListener("beforeunload", (e) => { if (guarded) e.preventDefault(); });

  return {
    start,
    get phase() { return phase; },
    get running() { return !!run; },
    get turn() { return turn; },
    get run() { return run; },
    get state() { return lastState; },
    /** Tell the TV what the tablet shows when no game turn is running. */
    idle(which) { if (!run) publish({ scr: which === "draw" ? "free" : "setup", cv: which === "draw" ? "free" : null }); },
  };
}
