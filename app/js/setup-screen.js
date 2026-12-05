// Setup screen (tablet): players, teams, game options, ⚙️ settings and resets.
// State and rules live in setup.js; this file only draws it and handles taps.
import {
  AGES, CATEGORIES, TWISTS, MAX_PLAYERS, MAX_TEAMS, MIN_TEAMS,
  addPlayer, removePlayer, cycleAge, setTeamCount, movePlayer, shuffleTeams,
  canStart, resetPlayers, resetWords, resetAll, loadSetup, PLAYER_ICONS, playerLabel, freeIcons, setIcon,
  setTeamLook, TEAM_LOGOS, TEAM_COLORS,
} from "./setup.js";
import { VERSION, serverVersion, hardRefresh } from "./version.js";
import { ask } from "./dialog.js";
import { hiddenWords, toggleHidden, showAllWords, emptyLevels } from "./hidden.js";

const KEY = "dp.setup";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ageLabel = (id) => AGES.find((a) => a.id === id).label;
const ERR = {
  empty: "כתבו שם או בחרו חיה", icon: "בחרו חיה מהרשימה", iconTaken: "החיה הזו כבר נבחרה", long: "השם ארוך מדי (עד 20 אותיות)", duplicate: "השם הזה כבר ברשימה",
  full: "אפשר עד 20 שחקנים", age: "בחרו קבוצת גיל",
};
const START_ERR = { few: "הוסיפו לפחות שחקן אחד או שחקנית אחת" };

export function initSetupScreen(root, { onStart, onChange = () => {}, onHowto = () => {}, onIntro = () => {}, onGallery = () => {}, onResetAll = () => {} }) {
  let s = loadSetup(localStorage.getItem(KEY));
  let lastAge = localStorage.getItem("dp.lastAge") || "adult";

  root.innerHTML = `
    <header>
      <div class="logo">🎨 מסיבת <span>ציורים</span></div>
      <button class="howbig" data-act="how" id="sHow" title="הסבר קצר על המשחק">❔ איך משחקים?</button>
      <div class="sp"></div>
      <span class="tvpill tv-sync">📺 לא משודר</span>
      <div class="hbtn" title="שידור לטלוויזיה"><google-cast-launcher></google-cast-launcher></div>
      <button class="hbtn" id="sGallery" title="כל הציורים">🖼️ גלריה</button>
      <button class="hbtn" id="sOpenSettings" title="הגדרות">⚙️</button>
    </header>
    <main data-tab="players">
      <nav class="ptabs" id="sTabs">
        <button data-tab="players" class="on">👥 שחקנים <small id="sTabP"></small></button>
        <button data-tab="teams">🚩 קבוצות <small id="sTabT"></small></button>
        <button data-tab="game">🎮 משחק</button>
        <button class="start" id="sStart2">▶ מתחילים!</button>
      </nav>
      <section class="card" data-tab="players">
        <h2>שחקנים <span class="count" id="sPCount"></span></h2>
        <form class="addrow" id="sAdd" autocomplete="off">
          <button type="button" class="ibtn" id="sIcon" title="בחרו חיה (לא חובה)"></button>
          <input id="sName" placeholder="שם (לא חובה)" maxlength="20" dir="auto" enterkeyhint="done">
          <select id="sAge">${AGES.map((a) => `<option value="${a.id}">${a.label}</option>`).join("")}</select>
          <button class="plus" title="הוספה">+</button>
        </form>
        <div class="err" id="sErr"></div>
        <div class="plist" id="sPlayers"></div>
      </section>
      <section class="card" data-tab="teams">
        <h2>קבוצות <span class="count">גוררים שם לקבוצה אחרת</span></h2>
        <div class="teams" id="sTeams"></div>
        <div class="trow">
          <span>מספר קבוצות</span><div class="sp"></div>
          <div class="stepper big"><button id="sTMinus">−</button><span id="sTCount"></span><button id="sTPlus">+</button></div>
        </div>
        <button class="btn2 shufrow" id="sShuffle">🎲 ערבוב קבוצות</button>
      </section>
      <section class="card" id="sGame" data-tab="game"></section>
    </main>`;
  const $ = (id) => root.querySelector("#" + id);
  $("sAge").value = lastAge;
  let newIcon = "";                                // icon chosen for the next player
  const showNewIcon = () => {
    $("sIcon").textContent = newIcon || "🙂";
    $("sIcon").classList.toggle("empty", !newIcon);
  };
  showNewIcon();

  // ---------- icon picker (10 animals, each once per game) ----------
  let pickerFor = null;
  function openPicker(anchor, current, exceptId, onPick, allowNone = true) {
    const open = document.querySelector(".ipick");
    if (open) { open.remove(); if (pickerFor === anchor) { pickerFor = null; return; } }
    pickerFor = anchor;
    const free = freeIcons(s, exceptId);
    const pop = document.createElement("div");
    pop.className = "ipick";
    pop.innerHTML = `<div class="ipt">בחרו חיה</div><div class="g">${PLAYER_ICONS.map((i) =>
      `<button data-i="${i}" class="${i === current ? "on" : ""}" ${free.includes(i) ? "" : "disabled"}>${i}</button>`).join("")}</div>
      ${allowNone ? `<button class="inone" data-i="">בלי חיה</button>` : ""}`;
    document.body.append(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = Math.min(innerHeight - pop.offsetHeight - 8, r.bottom + 6) + "px";
    pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.right - pop.offsetWidth)) + "px";
    pop.onclick = (e) => {
      const b = e.target.closest("[data-i]");
      if (!b || b.disabled) return;
      pop.remove();
      onPick(b.dataset.i);
    };
    setTimeout(() => document.addEventListener("pointerdown", function off(e) {
      if (pop.contains(e.target) || anchor.contains(e.target)) return;   // the button itself toggles on click
      pop.remove(); pickerFor = null; document.removeEventListener("pointerdown", off, true);
    }, true));
  }
  $("sIcon").onclick = () => openPicker($("sIcon"), newIcon, null, (i) => { newIcon = i; showNewIcon(); $("sErr").textContent = ""; });

  function commit(next) {
    s = next;
    localStorage.setItem(KEY, JSON.stringify(s));
    render();
    onChange(s);
  }
  function toast(text) {
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = text;
    document.body.append(t);
    setTimeout(() => t.remove(), 2200);
  }

  // ---------- players ----------
  $("sAdd").onsubmit = (e) => {
    e.preventDefault();
    const r = addPlayer(s, $("sName").value, $("sAge").value, newIcon);
    if (!r.ok) { $("sErr").textContent = ERR[r.error]; return; }
    lastAge = $("sAge").value;
    localStorage.setItem("dp.lastAge", lastAge);
    $("sErr").textContent = "";
    $("sName").value = "";
    newIcon = ""; showNewIcon();
    commit(r.setup);
    $("sName").focus();
  };
  $("sName").oninput = () => { $("sErr").textContent = ""; };
  $("sPlayers").onclick = (e) => {
    const row = e.target.closest("[data-pid]");
    if (!row) return;
    if (e.target.closest(".age")) commit(cycleAge(s, row.dataset.pid));
    else if (e.target.closest(".pi")) {
      const p = s.players.find((x) => x.id === row.dataset.pid);
      openPicker(e.target.closest(".pi"), p.icon, p.id, (i) => commit(setIcon(s, p.id, i)), !!p.name);
    }
    else if (e.target.closest(".x")) commit(removePlayer(s, row.dataset.pid));
  };

  // ---------- teams: drag a name to another team (owner answer round 5: drag only) ----------
  $("sTMinus").onclick = () => commit(setTeamCount(s, s.teams.length - 1));
  $("sTPlus").onclick = () => commit(setTeamCount(s, s.teams.length + 1));
  $("sShuffle").onclick = () => { commit(shuffleTeams(s)); toast("🎲 הקבוצות עורבבו"); };

  let drag = null;
  $("sTeams").addEventListener("pointerdown", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    drag = { pid: chip.dataset.pid, chip, x: e.clientX, y: e.clientY, moving: false, ghost: null, over: null };
    try { chip.setPointerCapture(e.pointerId); } catch {}
  });
  $("sTeams").addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      drag.moving = true;
      drag.chip.classList.add("drag");
      drag.ghost = Object.assign(document.createElement("div"), { className: "ghost", textContent: drag.chip.textContent });
      document.body.append(drag.ghost);
    }
    if (!drag.moving) return;
    Object.assign(drag.ghost.style, { left: e.clientX + "px", top: e.clientY + "px" });
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest(".team");
    if (over !== drag.over) { drag.over?.classList.remove("over"); over?.classList.add("over"); drag.over = over; }
  });
  const endDrag = (e, cancelled) => {
    if (!drag) return;
    const d = drag; drag = null;
    d.ghost?.remove(); d.over?.classList.remove("over"); d.chip.classList.remove("drag");
    if (cancelled) return;
    if (d.moving && d.over) commit(movePlayer(s, d.pid, d.over.dataset.tid));
  };
  $("sTeams").addEventListener("pointerup", (e) => endDrag(e, false));
  $("sTeams").addEventListener("pointercancel", (e) => endDrag(e, true));

  // ---------- sideways phone: side tabs, one card at a time (round 13, owner 4A; CSS shows them only on phones) ----------
  $("sTabs").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "sStart2") {                     // same as the big start button in the game card
      root.querySelector("#sGame [data-act=start]").click();
      const err = root.querySelector("#sStartErr").textContent;
      if (err) toast(err);
      return;
    }
    root.querySelector("main").dataset.tab = b.dataset.tab;
    $("sTabs").querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("on", x === b));
  };

  $("sHow").onclick = () => onHowto();
  $("sGallery").onclick = () => onGallery();

  // ---------- team logo + colour (round 8, idea 7): tap the logo on a team card ----------
  $("sTeams").addEventListener("click", (e) => {
    const b = e.target.closest(".tlogo");
    if (!b) return;
    const tid = b.closest("[data-tid]").dataset.tid;
    const open = document.querySelector(".tpick");
    if (open) { open.remove(); if (open.dataset.tid === tid) return; }
    const t = s.teams.find((x) => x.id === tid);
    const pop = Object.assign(document.createElement("div"), { className: "tpick" });
    pop.dataset.tid = tid;
    pop.innerHTML = `<b>לוגו</b><div class="lg">${TEAM_LOGOS.map((l) => `<button data-logo="${l}" class="${l === t.logo ? "on" : ""}">${l}</button>`).join("")}</div>
      <b style="margin-top:12px">צבע</b><div class="cl">${TEAM_COLORS.map((c) => {
        const taken = s.teams.some((x) => x.id !== tid && x.color === c.color);
        return `<button data-color="${c.color}" title="${esc(c.name)}" style="background:${c.color}" class="${c.color === t.color ? "on" : ""}" ${taken ? "disabled" : ""}></button>`;
      }).join("")}</div>`;
    document.body.append(pop);
    const r = b.getBoundingClientRect();
    pop.style.top = Math.min(innerHeight - pop.offsetHeight - 8, r.bottom + 6) + "px";
    pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.right - pop.offsetWidth)) + "px";
    pop.onclick = (ev) => {
      const x = ev.target.closest("button");
      if (!x || x.disabled) return;
      pop.remove();
      commit(setTeamLook(s, tid, x.dataset.logo ? { logo: x.dataset.logo } : { color: x.dataset.color }));
    };
    setTimeout(() => document.addEventListener("pointerdown", function off(ev) {
      if (pop.contains(ev.target) || b.contains(ev.target)) return;
      pop.remove(); document.removeEventListener("pointerdown", off, true);
    }, true));
  });

  // ---------- game options ----------
  $("sGame").onclick = (e) => {
    const b = e.target.closest("[data-act]");
    if (!b || b.disabled) return;
    const a = b.dataset.act, n = structuredClone(s);
    if (a === "single" || a === "multi") n.mode = a;
    else if (a === "wMinus") n.wordsPerTurn = Math.max(1, n.wordsPerTurn - 1);
    else if (a === "wPlus") n.wordsPerTurn = Math.min(10, n.wordsPerTurn + 1);
    else if (a === "cMinus") n.cycles = Math.max(1, n.cycles - 1);
    else if (a === "cPlus") n.cycles = Math.min(10, n.cycles + 1);
    else if (a === "crazy") n.crazy = !n.crazy;
    else if (a === "start") {
      const r = canStart(s);
      if (!r.ok) { root.querySelector("#sStartErr").textContent = START_ERR[r.reason]; return; }
      const err = onStart(s);                     // e.g. "connect the TV first"
      root.querySelector("#sStartErr").textContent = err || "";
      return;
    }
    commit(n);
  };

  // ---------- settings sheet ----------
  $("sOpenSettings").onclick = () => openSettings();
  function openSettings() {
    const sheet = document.createElement("div");
    sheet.className = "sheet";
    document.body.append(sheet);
    const draw = () => {
      const top = sheet.querySelector(".box")?.scrollTop || 0;   // a tap redraws the sheet: keep its scroll place
      const st = s.settings;
      const sw = (key, on) => `<button class="switch" role="switch" data-sw="${key}" aria-checked="${on}"></button>`;
      sheet.innerHTML = `<div class="box">
        <h2>⚙️ הגדרות <span class="sp"></span><button class="hbtn" data-close title="סגירה">✕</button></h2>
        <h3>טיימר</h3>
        <p class="hint2">זמן לכל מילה. בתור של כמה מילים הזמן מוכפל (למשל 45 ש׳ × 3 מילים = 2:15)</p>
        <div class="row">טיימר פעיל ${sw("timerOn", st.timerOn)}</div>
        <div class="agegrid" ${st.timerOn ? "" : 'style="opacity:.45"'}>${AGES.map((a) => `
          <div>${a.label}<div class="stepper"><button data-tm="${a.id}" data-d="-15">−</button><span>${st.timer[a.id]} ש׳</span><button data-tm="${a.id}" data-d="15">+</button></div></div>`).join("")}
        </div>
        <h3>קטגוריות מילים</h3>
        <div class="chips">${CATEGORIES.map((c) => `<button class="tog ${st.categories.includes(c.id) ? "on" : ""}" data-cat="${c.id}">${c.label}</button>`).join("")}</div>
        <h3>טלוויזיה</h3>
        <div class="row">הקטגוריה כרמז ${sw("showCategory", st.showCategory)}</div>
        <div class="row">טלוויזיה במצב כהה ${sw("tvDark", st.tvDark)}</div>
        <h3>מצב מטורף – אילו הפתעות</h3>
        <div class="chips">${TWISTS.map((t) => `<button class="tog ${st.twists[t.id] ? "on" : ""}" data-tw="${t.id}">${t.icon} ${t.label}</button>`).join("")}</div>
        <h3>ציור</h3>
        <div class="row">הגדלה בשתי אצבעות ${sw("zoom", st.zoom)}</div>
        <div class="row">כפתורי חם/קר/מילה דומה 🔥🧊≈ ${sw("hotCold", st.hotCold)}</div>
        <div class="row">צלילים ${sw("sounds", st.sounds)}</div>
        <h3>איפוס</h3>
        <div class="resets">
          <button class="danger" data-reset="players">איפוס שחקנים</button>
          <button class="danger" data-reset="words">איפוס מילים (${s.usedWords.length} בשימוש)</button>
          <button class="danger big" data-reset="all">איפוס מלא</button>
        </div>
        <h3>מתקדם</h3>
        <div class="row">⭐ מילת זהב – ניקוד כפול, פעם אחת לכל קבוצה במשחק ${sw("golden", st.golden !== false)}</div>
        <div class="row">מצב בדיקה (מידע טכני על המסכים) ${sw("debug", st.debug)}</div>
        <button class="btn2 wbtn" data-words>📚 כל המילים במשחק</button>
        <button class="btn2 wbtn" data-intro>👋 היכרות עם המשחק</button>
        <h3>גרסה</h3>
        <div class="vrow">
          <span class="v" id="sVer">גרסה <b dir="ltr">${esc(VERSION)}</b></span>
          <button class="btn2" data-upd="check">🔍 בדיקת עדכון</button>
          <button class="btn2" data-upd="hard" title="מוחק את הקבצים השמורים וטוען מחדש מהשרת. השחקנים וההגדרות נשמרים">🔄 רענון מלא</button>
        </div>
      </div>`;
      sheet.querySelector(".box").scrollTop = top;
    };
    draw();
    sheet.onclick = (e) => {
      if (e.target === sheet || e.target.closest("[data-close]")) { sheet.remove(); return; }
      const n = structuredClone(s), st = n.settings;
      const u = e.target.closest("[data-upd]");
      if (u) { update(u.dataset.upd); return; }
      if (e.target.closest("[data-words]")) { openWords(); return; }
      if (e.target.closest("[data-intro]")) { sheet.remove(); onIntro(); return; }
      const t = e.target.closest("[data-sw],[data-tm],[data-cat],[data-tw],[data-reset]");
      if (!t) return;
      if (t.dataset.sw) st[t.dataset.sw] = t.dataset.sw === "golden" ? st.golden === false : !st[t.dataset.sw];
      else if (t.dataset.tm) st.timer[t.dataset.tm] = Math.min(300, Math.max(15, st.timer[t.dataset.tm] + Number(t.dataset.d)));
      else if (t.dataset.cat) {
        const c = t.dataset.cat;
        st.categories = st.categories.includes(c) ? st.categories.filter((x) => x !== c) : [...st.categories, c];
        if (!st.categories.length) { toast("צריך לפחות קטגוריה אחת"); return; }
      } else if (t.dataset.tw) {
        st.twists[t.dataset.tw] = !st.twists[t.dataset.tw];
        if (!Object.values(st.twists).some(Boolean)) { toast("צריך לפחות הפתעה אחת"); return; }
      } else if (t.dataset.reset) {
        const r = t.dataset.reset;
        const q = { players: "למחוק את כל השחקנים?", words: "להחזיר את כל המילים לחפיסה?", all: "איפוס מלא: שחקנים, מילים וגלריה. בטוחים?" }[r];
        ask(q, { yes: "כן, לאפס", icon: "🧹" }).then((y) => {
          if (!y) return;
          commit(r === "players" ? resetPlayers(s) : r === "words" ? resetWords(s) : resetAll(s));
          if (r === "all") onResetAll();
          toast("✔ אופס");
          draw();
        });
        return;
      }
      commit(n);
      draw();
    };
  }

  // ---------- all words (view only): level tabs, words by category, search across every level ----------
  async function openWords() {
    const sheet = document.createElement("div");
    sheet.className = "sheet wsheet";
    sheet.innerHTML = `<div class="box"><h2>📚 כל המילים <span class="sp"></span><button class="hbtn" data-close title="סגירה">✕</button></h2>
      <p class="hint2">טוען…</p></div>`;
    document.body.append(sheet);
    sheet.onclick = (e) => { if (e.target === sheet || e.target.closest("[data-close]")) sheet.remove(); };
    let bank;
    try { bank = (await (await fetch("data/words.json")).json()).words; }
    catch { sheet.querySelector(".hint2").textContent = "לא הצלחנו לטעון את המילים – נסו שוב"; return; }
    const catLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || id;
    const count = (id) => bank.filter((x) => x.age === id).length;
    let level = AGES[0].id, q = "";
    const box = sheet.querySelector(".box");
    box.innerHTML = `<h2>📚 כל המילים (${bank.length.toLocaleString("he-IL")}) <span class="sp"></span><button class="hbtn" data-close title="סגירה">✕</button></h2>
      <input class="wsearch" type="search" dir="rtl" placeholder="🔍 חיפוש מילה בכל הקבוצות…" autocomplete="off">
      <div class="chips wtabs">${AGES.map((a) => `<button class="tog" data-lv="${a.id}">${a.label} ${count(a.id)}</button>`).join("")}</div>
      <div class="whint"><span>לחיצה על מילה מוציאה אותה מהמשחק (רק בטאבלט הזה). לחיצה נוספת מחזירה.</span>
        <button class="btn2" data-unhide></button></div>
      <p class="wwarn" hidden></p>
      <div class="wlist"></div>`;
    const list = box.querySelector(".wlist"), input = box.querySelector(".wsearch"), unhide = box.querySelector("[data-unhide]");
    let hidden = hiddenWords();
    const chip = (x, note = "") => `<span class="ww${hidden.has(x.w) ? " off" : ""}" data-w="${esc(x.w)}">${esc(x.w)}${note}</span>`;
    const warn = box.querySelector(".wwarn");
    const tally = () => {
      unhide.textContent = `↩️ החזרת הכל (${hidden.size})`; unhide.hidden = !hidden.size;
      const empty = emptyLevels(bank, AGES.map((a) => a.id), hidden).map(ageLabel);
      warn.hidden = !empty.length;
      warn.textContent = empty.length ? `⚠️ כל המילים של ${empty.join(", ")} הוסתרו – במשחק יחזרו כולן` : "";
    };
    const show = () => {
      tally();
      box.querySelectorAll("[data-lv]").forEach((b) => b.classList.toggle("on", !q && b.dataset.lv === level));
      if (q) {
        const hits = bank.filter((x) => x.w.includes(q));
        list.innerHTML = hits.length
          ? `<h3>${hits.length} תוצאות</h3><div class="wwords">${hits.map((x) => chip(x, `<i>${ageLabel(x.age)} · ${catLabel(x.cat)}</i>`)).join("")}</div>`
          : `<p class="hint2">לא נמצאה מילה כזאת</p>`;
        return;
      }
      const mine = bank.filter((x) => x.age === level);
      list.innerHTML = CATEGORIES.map((c) => {
        const ws = mine.filter((x) => x.cat === c.id);
        return ws.length ? `<h3>${c.label} · ${ws.length}</h3><div class="wwords">${ws.map((x) => chip(x)).join("")}</div>` : "";
      }).join("");
    };
    input.oninput = () => { q = input.value.trim(); show(); };
    sheet.onclick = (e) => {
      if (e.target === sheet || e.target.closest("[data-close]")) { sheet.remove(); return; }
      const b = e.target.closest("[data-lv]");
      if (b) { level = b.dataset.lv; q = ""; input.value = ""; show(); box.scrollTop = 0; return; }
      const w = e.target.closest("[data-w]");
      if (w) {
        const off = toggleHidden(w.dataset.w);
        hidden = hiddenWords();
        box.querySelectorAll(".ww").forEach((c) => { if (c.dataset.w === w.dataset.w) c.classList.toggle("off", off); });
        tally();
        return;
      }
      if (e.target.closest("[data-unhide]")) {
        ask(`להחזיר למשחק את כל ${hidden.size} המילים שהוצאו?`, { yes: "כן, להחזיר", icon: "↩️" }).then((y) => {
          if (!y) return;
          showAllWords(); hidden = hiddenWords(); show(); toast("✔ כל המילים חזרו למשחק");
        });
      }
    };
    show();
  }

  async function update(kind) {
    if (kind === "hard") { toast("🔄 טוען מחדש מהשרת…"); hardRefresh(); return; }
    const v = await serverVersion();
    if (!v) toast("אין חיבור לשרת – נסו שוב");
    else if (v === VERSION) toast("✔ זו הגרסה האחרונה (" + v + ")");
    else { toast("נמצאה גרסה " + v + " – מעדכנים…"); hardRefresh(); }
  }

  // ---------- render ----------
  function render() {
    const main = root.querySelector("main"), top = main.scrollTop;   // narrow screens scroll the page: stay put
    $("sPCount").textContent = `${s.players.length} / ${MAX_PLAYERS}`;
    $("sTabP").textContent = s.players.length;
    $("sTabT").textContent = s.teams.length;
    $("sPlayers").innerHTML = s.players.length
      ? s.players.map((p) => `<div class="prow" data-pid="${p.id}"><button class="pi ${p.icon ? "" : "empty"}" title="החלפת חיה">${p.icon || "🙂"}</button><span class="n" dir="auto">${p.name ? esc(p.name) : '<i class="noname">(בלי שם)</i>'}</span>
          <button class="age" title="שינוי גיל">${ageLabel(p.age)}</button><button class="x" title="הסרה">✕</button></div>`).join("")
      : `<div class="empty">עוד אין שחקנים. כתבו שם ולחצו +</div>`;

    const byId = new Map(s.players.map((p) => [p.id, p]));
    $("sTeams").className = "teams" + (s.teams.length > 2 ? " many" : "");
    $("sTeams").innerHTML = s.teams.map((t) => `
      <div class="team" data-tid="${t.id}" style="border-color:${t.color};background:${t.color}1f">
        <h3><button class="tlogo" title="לוגו וצבע" style="background:${t.color}">${t.logo || "⭐"}</button><span class="tn">${esc(t.name)}</span><span class="count">${t.players.length}</span></h3>
        ${t.players.map((id) => `<button class="chip" data-pid="${id}" dir="auto">${esc(playerLabel(byId.get(id)))}</button>`).join("")}
      </div>`).join("");
    $("sTCount").textContent = s.teams.length;
    $("sTMinus").disabled = s.teams.length <= MIN_TEAMS;
    $("sTPlus").disabled = s.teams.length >= MAX_TEAMS;

    const multi = s.mode === "multi";
    $("sGame").innerHTML = `
      <h2>משחק</h2>
      <div class="row">סוג תור <div class="seg"><button data-act="single" class="${multi ? "" : "on"}">מילה אחת</button><button data-act="multi" class="${multi ? "on" : ""}">כמה מילים</button></div></div>
      <div class="row ${multi ? "" : "off"}">מילים בתור <div class="stepper"><button data-act="wMinus" ${multi ? "" : "disabled"}>−</button><span>${s.wordsPerTurn}</span><button data-act="wPlus" ${multi ? "" : "disabled"}>+</button></div></div>
      <div class="row">סבבים <div class="stepper"><button data-act="cMinus">−</button><span>${s.cycles}</span><button data-act="cPlus">+</button></div></div>
      <div class="row crazy">🤪 מצב מטורף <button class="switch" role="switch" data-act="crazy" aria-checked="${s.crazy}"></button></div>
      <div class="err" id="sStartErr" style="margin-top:8px"></div>
      <button class="start" data-act="start">▶ מתחילים!</button>`;
    main.scrollTop = top;
  }

  render();
  return { get setup() { return s; }, update: (next) => commit(next) };
}
