// "How to play" (round 9 redo, owner 53A): a demo in 8 chapters that plays by itself on the TV (or the tablet),
// showing the real 0.7+ screens – the tablet with the game buttons on the left and the tool bar under the page –
// plus two teasers: the golden word and Crazy Mode. Driven by one shared clock {at, pauseAt}, so the tablet can
// jump between chapters and pause (owner round 9, item 9): the TV just follows the numbers.

export const CHAPTERS = [
  { id: "teams", at: 0, icon: "👥", label: "קבוצות", text: "מתחלקים לקבוצות. מציירים בתורות – וכל הקבוצה מנחשת" },
  { id: "secret", at: 7000, icon: "🔒", label: "מילה סודית", text: "מעבירים את הטאבלט. „מוכנים?” – והמילה מופיעה רק למי שמצייר" },
  { id: "tools", at: 14000, icon: "🖌️", label: "הכלים", text: "צבעים ועובי מתחת לדף, ↶ אחורה, ועוד צורות ב־⋯ – בלי אותיות ובלי מספרים!" },
  { id: "hot", at: 33000, icon: "🔥", label: "חם / קר", text: "מותר לרמוז: 🔥 חם – מתקרבים, 🧊 קר – מתרחקים" },
  { id: "guess", at: 40000, icon: "✔", label: "ניחשו!", text: "שמעתם „בית”? ✔ ניחשו – נקודה! מילה קשה מדי? 🏳️ ויתור" },
  { id: "gold", at: 49000, icon: "⭐", label: "מילת זהב", text: "בכל משחק, לכל קבוצה, מסתתרת מילת זהב – שווה פי 2!" },
  { id: "crazy", at: 57000, icon: "🤪", label: "מצב מטורף", text: "מצב מטורף: בכל תור הפתעה אחרת – ו־30 שניות נוספות" },
  { id: "win", at: 70000, icon: "🏆", label: "מנצחים", text: "הכי הרבה נקודות – מנצחים! וכל ציור נשמר בגלריה, עם סרטון לטלפון" },
];
export const HOWTO_MS = 78000;
/** Chapter index at demo time t (ms). */
export const chapterAt = (t) => CHAPTERS.reduce((a, c, i) => (t >= c.at ? i : a), 0);

// The house, stroke by stroke (viewBox 160 × 90); the last one (smoke) is taken back with ↶ in the tools chapter.
const STROKES = [
  "M55 72 L55 45 L105 45 L105 72 L55 72",
  "M49 47 L80 22 L111 47",
  "M74 72 L74 56 L86 56 L86 72",
  "M60 51 L70 51 L70 61 L60 61 L60 51",
  "M93 35 L93 24 L100 24 L100 41",
  "M96.5 20 q3 -3 0 -6 q-3 -3 0 -6",
];
const COLORS = ["#1f2140", "#ff5a5f", "#8b5a2b", "#2d9cff", "#1f2140", "#9aa0a6"];
const T3 = CHAPTERS[2].at;
const DRAW = [T3 + 3000, T3 + 12000];             // the house is drawn in the tools chapter
const UNDO_AT = T3 + 13000, REDO_AT = T3 + 15000;  // ↶ takes the smoke back, then it is drawn again
// where the hand taps (percent of the tablet picture) and when
const TAPS = [
  { at: T3 + 900, x: 33.5, y: 93, mark: "q1", note: "צבעים מהירים" },
  { at: T3 + 2100, x: 49, y: 93, mark: "s3", note: "עובי" },
  { at: UNDO_AT - 400, x: 84, y: 93, mark: "undo", note: "↶ אחורה" },
  { at: T3 + 16200, x: 22, y: 93, mark: "more", note: "⋯ עוד כלים וצורות" },
  { at: CHAPTERS[3].at + 1500, x: 6.5, y: 45, mark: "hot", note: "" },
  { at: CHAPTERS[3].at + 4300, x: 6.5, y: 60, mark: "cold", note: "" },
  { at: CHAPTERS[4].at + 1200, x: 6.5, y: 26, mark: "ok", note: "" },
  { at: CHAPTERS[4].at + 5200, x: 6.5, y: 78, mark: "give", note: "" },
];
const GUESSES = [{ at: T3 + 6000, w: "אוהל?", x: 6, y: 30 }, { at: T3 + 9000, w: "חתול?!", x: 82, y: 24 }, { at: T3 + 11500, w: "מגדל?", x: 8, y: 60 }];

const CSS = `
.howto{position:fixed;inset:0;z-index:70;background:linear-gradient(#f6f4ff,#e8ebf4);color:#1f2140;font-family:Rubik,system-ui,sans-serif;overflow:hidden;direction:rtl}
.howto .hbar{position:absolute;top:2.4vh;left:50%;transform:translateX(-50%);background:#1f2140;color:#fff;border-radius:2.4vh;padding:1.2vh 3vw;font-size:4.2vh;font-weight:800;white-space:nowrap;z-index:5}
.howto .cap{position:absolute;bottom:3vh;right:3vw;left:3vw;background:#fff;border:.3vh solid #e4e0f0;border-radius:2.4vh;padding:1.6vh 2vw;
  font-size:3.6vh;font-weight:700;box-shadow:0 .8vh 2.4vh #0002;display:flex;gap:1.4vw;align-items:center;z-index:5}
.howto .cap b{flex:none;width:6vh;height:6vh;border-radius:50%;background:#7b5cff;color:#fff;display:grid;place-items:center;font-size:3.2vh}
.howto .cap .chs{margin-inline-start:auto;display:flex;gap:.5vw;flex:none}
.howto .cap .chs i{width:1.4vh;height:1.4vh;border-radius:50%;background:#d7d2ea}.howto .cap .chs i.on{background:#7b5cff}
.howto .lay{position:absolute;inset:0;transition:opacity .45s}
.howto .lay.off{opacity:0;pointer-events:none}
@keyframes hpop{0%{transform:scale(.3);opacity:0}70%{transform:scale(1.1);opacity:1}100%{transform:scale(1)}}
/* 1 teams */
.howto .teams{display:flex;gap:5vw;justify-content:center;align-items:center;height:86%}
.howto .team{border-radius:3vh;padding:3vh 3vw;font-size:5.4vh;font-weight:900;text-align:center;border:.6vh solid;background:#fff;min-width:24vw}
.howto .team .lg{font-size:8vh;display:block}
.howto .team div{font-size:4.2vh;font-weight:600;margin-top:1.4vh;color:#1f2140;line-height:1.5}
/* 2 secret */
.howto .sec{display:flex;gap:6vw;justify-content:center;align-items:center;height:86%}
.howto .devs{width:46vh;height:30vh;border:1.4vh solid #1c1c22;border-radius:3vh;background:#fff;display:grid;place-items:center;position:relative}
.howto .devs .rd{background:#7b5cff;color:#fff;border-radius:2vh;padding:1.6vh 3vh;font-size:4.6vh;font-weight:800;transition:opacity .3s}
.howto .devs .w{position:absolute;background:#9b84ff;color:#fff;border-radius:2vh;padding:1vh 4vh;font-size:6.4vh;font-weight:900;animation:hpop .5s}
.howto .devt{width:44vh;height:25vh;border:1vh solid #111;border-bottom-width:2vh;border-radius:1vh;background:#15162a;color:#eceaff;display:grid;place-items:center;font-size:7vh}
.howto .sec small{display:block;text-align:center;font-size:3vh;color:#5a5d80;margin-top:1vh;font-weight:700}
/* 3–5 the tablet */
.howto .tb{position:absolute;top:10vh;left:50%;transform:translateX(-50%);width:min(74vw,118vh);aspect-ratio:16/10;border:1.4vh solid #23232b;border-radius:3.4vh;background:#15162a;overflow:hidden}
.howto .tb .lc{position:absolute;left:1.2%;top:12%;bottom:13%;width:10.6%;display:flex;flex-direction:column;gap:2.2%}
.howto .tb .lc span{flex:1;border-radius:1.4vh;display:grid;place-items:center;font-size:2.3vh;font-weight:800;color:#fff;transition:transform .2s,box-shadow .2s}
.howto .tb .lc .ok{flex:1.7;background:#22b573}.howto .tb .lc .hot{background:linear-gradient(#ffb347,#ff5a2a)}.howto .tb .lc .cold{background:linear-gradient(#8fd3ff,#2d8cff)}.howto .tb .lc .give{background:#3a3420;color:#ffd36b;border:.3vh solid #8a6d1c}
.howto .tb .wd{position:absolute;top:2.2%;left:40%;right:20%;height:7.6%;display:flex;gap:1.4%;justify-content:center;align-items:center}
.howto .tb .wd b{background:#9b84ff;color:#fff;border-radius:1.4vh;padding:.4vh 3vh;font-size:3.6vh;font-weight:900}.howto .tb .wd i{font-style:normal;background:#2a2c48;color:#fff;border-radius:1vh;padding:.4vh 1.4vh;font-size:2.8vh;font-weight:800}
.howto .tb .pg{position:absolute;left:13.5%;right:1.4%;top:12%;bottom:13%;background:#fff;border-radius:1.2vh;overflow:hidden}
.howto .tb .pg svg{position:absolute;inset:0;width:100%;height:100%}
.howto .tb .bar{position:absolute;left:13.5%;right:1.4%;bottom:2%;height:9%;display:flex;gap:1%;align-items:center;justify-content:center;direction:ltr}
.howto .tb .bar span{height:80%;aspect-ratio:1;border-radius:1vh;background:#2a2c48;display:grid;place-items:center;font-size:2.4vh;color:#fff;transition:transform .2s,box-shadow .2s}
.howto .tb .bar span.c{border-radius:50%;height:64%}
.howto .tb .bar span.wide{aspect-ratio:auto;padding:0 1.2vh;font-size:2vh;font-weight:700}
.howto .tb .bar .sep{width:.3vh;background:#3a3d5c;height:60%;border-radius:0;aspect-ratio:auto}
.howto .tb .on{box-shadow:0 0 0 .5vh #9b84ff;transform:scale(1.12)}
.howto .tb .pop{position:absolute;left:15%;bottom:12%;background:#1e2036;border:.3vh solid #3a3d5c;border-radius:1.6vh;padding:1.4vh;display:flex;gap:1vh;font-size:4vh;color:#fff;animation:hpop .35s}
.howto .tb .note{position:absolute;background:#ffd36b;color:#1f2140;border-radius:1.2vh;padding:.5vh 1.2vh;font-size:2.6vh;font-weight:800;white-space:nowrap;transform:translate(-50%,-150%);animation:hpop .35s}
.howto .tb .gs{position:absolute;background:#fff;border:.3vh solid #d7d2ea;border-radius:2vh;padding:.6vh 1.4vw;font-size:3.2vh;font-weight:700;box-shadow:0 .6vh 1.6vh #0002;animation:hpop .4s}
.howto .tb .fl{position:absolute;top:30%;font-size:7vh;font-weight:900;animation:hpop .5s;text-shadow:0 .4vh 1vh #0003}
.howto .tb .big{position:absolute;left:0;right:0;top:30%;text-align:center;font-size:9vh;font-weight:900;color:#22b573;animation:hpop .5s;text-shadow:0 .4vh 1.2vh #fff}
.howto .tb .big small{display:block;font-size:4.4vh;color:#ff5a5f}
.howto .tb .big.give{color:#8a5a00;font-size:5vh}
.howto .hand{position:absolute;font-size:6vh;transform:translate(-30%,-10%);transition:left .55s ease,top .55s ease;z-index:3;filter:drop-shadow(0 .4vh .6vh #0005)}
/* 6 golden */
.howto .gold{position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,#fff3b0,#f5c518 45%,#b8860b 100%);color:#4a3200;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
.howto .gold .rays{position:absolute;inset:-50%;background:repeating-conic-gradient(#fff3 0 8deg,#fff0 8deg 20deg);animation:hspin 20s linear infinite}
@keyframes hspin{to{transform:rotate(1turn)}}
.howto .gold>*:not(.rays){position:relative}
.howto .gold .st{font-size:22vh;animation:hpop .6s;filter:drop-shadow(0 0 3vh #fff)}
.howto .gold b{font-size:9vh;font-weight:900}.howto .gold p{font-size:4.4vh;font-weight:700;margin:1vh 0 12vh}
/* 7 crazy */
.howto .crazy{position:absolute;inset:0;background:linear-gradient(135deg,#2a1450,#15162a);color:#fff;display:flex;flex-direction:column;align-items:center;padding-top:11vh}
.howto .crazy h2{margin:0;font-size:7vh}
.howto .cz{position:relative;width:min(64vw,102vh);aspect-ratio:16/9;max-height:52vh;background:#fff;border-radius:2vh;overflow:hidden;margin-top:2vh}
.howto .cz svg{position:absolute;inset:0;width:100%;height:100%}
.howto .cz .lbl{position:absolute;top:1.4vh;right:1.4vw;background:#ffd36b;color:#1f2140;border-radius:1.4vh;padding:.6vh 1.4vw;font-size:3.4vh;font-weight:900;animation:hpop .4s;z-index:3}
.howto .cz .blade{position:absolute;top:-10%;bottom:-10%;width:1.4vh;background:#1f2140;border-radius:1vh;transform:rotate(7deg);animation:hwipe 2.4s linear infinite}
.howto .cz .trail{position:absolute;top:0;bottom:0;right:0;background:linear-gradient(90deg,#fff0,#d9dbe8aa);animation:htrail 2.4s linear infinite}
@keyframes hwipe{from{left:104%}to{left:-6%}} @keyframes htrail{from{width:0}to{width:100%}}
.howto .cz .drop{position:absolute;top:-6%;width:.5vh;height:4vh;border-radius:.3vh;background:#5ea8ffcc;animation:hfall .9s linear infinite}
@keyframes hfall{to{transform:translateY(60vh)}}
.howto .cz .cloud{position:absolute;top:10%;width:28%;height:26%;border-radius:999px;background:#c3c9d8;animation:hdrift 6s linear infinite}
@keyframes hdrift{from{left:-30%}to{left:104%}}
.howto .cz .frame{position:absolute;border:.6vh dashed #ff9f1c;box-shadow:0 0 0 100vw #15162acc;border-radius:1vh;animation:hshrink 3.6s ease-in forwards}
@keyframes hshrink{from{inset:2%}to{inset:24% 30%}}
.howto .crazy p{font-size:4vh;font-weight:800;margin:2.4vh 0 0;color:#ffd36b}
/* 8 win */
.howto .win{display:flex;flex-direction:column;align-items:center;justify-content:center;height:86%;gap:2vh}
.howto .win .tr{font-size:20vh;animation:hpop .6s}
.howto .win .gal{display:flex;gap:1.4vw;align-items:center}
.howto .win .gal i{display:block;width:16vh;height:9vh;background:#fff;border-radius:1vh;box-shadow:0 .4vh 1.2vh #0002;font-style:normal;font-size:5vh;text-align:center;line-height:9vh}
.howto .win .gal .qr{width:9vh;height:9vh;background:repeating-conic-gradient(#111 0 25%,#fff 0 50%) 0 0/1.8vh 1.8vh;border:.8vh solid #fff;outline:.3vh solid #111}
.howto .paused{position:absolute;top:2.4vh;right:3vw;background:#ff5a5f;color:#fff;border-radius:1.6vh;padding:.8vh 1.6vw;font-size:3.4vh;font-weight:800;z-index:6}
`;

const svgHouse = (cls = "") => `<svg class="${cls}" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet">${STROKES.map((d, i) =>
  `<path d="${d}" fill="none" stroke="${COLORS[i]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`;

/** Start the demo inside `el`. Time = (pauseAt || now()) − at, on one clock shared by the tablet and the TV.
 *  Returns stop(); stop.sync({at, pauseAt}) follows a jump or a pause from the tablet. */
export function runHowto(el, { startAt, pauseAt = 0, now = Date.now, onEnd = () => {} }) {
  if (!document.getElementById("howtoCss2")) document.head.append(Object.assign(document.createElement("style"), { id: "howtoCss2", textContent: CSS }));
  let at = startAt, paused = pauseAt;
  el.classList.add("howto");
  el.innerHTML = `
    <div class="hbar">❔ איך משחקים?</div>
    <div class="lay" data-l="teams"><div class="teams">
      <div class="team" style="border-color:#ff5a5f;color:#ff5a5f"><span class="lg">🔥</span>האדומים<div>🐶 דנה · 🦊 יואב</div></div>
      <div class="team" style="border-color:#2d9cff;color:#2d9cff"><span class="lg">🚀</span>הכחולים<div>🐼 מאיה · 🐸 עומר</div></div></div></div>
    <div class="lay" data-l="secret"><div class="sec">
      <div><div class="devs"><span class="rd">מוכנים? ◀</span></div><small>📱 הטאבלט – רק למי שמצייר</small></div>
      <div><div class="devt">🙈</div><small>📺 הטלוויזיה לא מגלה</small></div></div></div>
    <div class="lay" data-l="tb"><div class="tb">
      <div class="wd"><i>1:24</i><b>בית</b></div>
      <div class="lc"><span class="ok" data-m="ok">✔ ניחשו!</span><span class="hot" data-m="hot">🔥 חם</span><span class="cold" data-m="cold">🧊 קר</span><span class="give" data-m="give">🏳️ ויתור</span></div>
      <div class="pg">${svgHouse("house")}<div class="fx"></div></div>
      <div class="bar"><span class="wide" data-m="more">⋯</span><span class="sep"></span>
        <span class="c" data-m="q0" style="background:#1f2140"></span><span class="c" data-m="q1" style="background:#ff5a5f"></span><span class="c" data-m="q2" style="background:#2d9cff"></span><span class="c" data-m="q3" style="background:#22b573"></span><span class="sep"></span>
        <span data-m="s1">•</span><span data-m="s2">●</span><span data-m="s3" style="font-size:3.4vh">⬤</span><span class="sep"></span>
        <span>🪣</span><span>🧽</span><span>🖌️</span><span class="sep"></span><span class="wide" data-m="undo">↶ אחורה</span><span class="wide">🗑️ ניקוי</span></div>
      <div class="marks"></div><div class="hand">👆</div></div></div>
    <div class="lay" data-l="gold"><div class="gold"><div class="rays"></div><div class="st">⭐</div><b>מילת זהב!</b><p>ניקוד כפול ×2</p></div></div>
    <div class="lay" data-l="crazy"><div class="crazy"><h2>🤪 מצב מטורף</h2><div class="cz">${svgHouse()}<div class="czfx"></div></div><p>+30 שניות לכל תור</p></div></div>
    <div class="lay" data-l="win"><div class="win"><div class="tr">🏆</div>
      <div class="gal"><i>🏠</i><i>🐱</i><i>🌳</i><span class="qr"></span><b style="font-size:3.4vh">📲 סרטון לטלפון</b></div></div></div>
    <div class="cap"><b></b><span class="tx"></span><span class="chs">${CHAPTERS.map(() => "<i></i>").join("")}</span></div>
    <div class="paused" hidden>⏸ בהפסקה</div>`;
  const q = (s) => el.querySelector(s);
  const paths = [...el.querySelectorAll(".house path")];
  const lens = paths.map((p) => p.getTotalLength());
  const total = lens.reduce((a, b) => a + b, 0);
  paths.forEach((p, i) => { p.style.strokeDasharray = lens[i]; p.style.strokeDashoffset = lens[i]; });
  const hand = q(".hand");
  let ch = -1, raf = 0, done = false, key = "";

  const layerOf = (id) => (id === "tools" || id === "hot" || id === "guess" ? "tb" : id);
  function frame() {
    const t = (paused || now()) - at;
    if (t >= HOWTO_MS) { stop(); onEnd(); return; }
    const ci = chapterAt(Math.max(0, t)), c = CHAPTERS[ci], tc = t - c.at;
    if (ci !== ch) {
      ch = ci;
      q(".cap b").textContent = c.icon;
      q(".cap .tx").textContent = c.text;
      el.querySelectorAll(".cap .chs i").forEach((d, i) => d.classList.toggle("on", i === ci));
      for (const l of el.querySelectorAll(".lay")) l.classList.toggle("off", l.dataset.l !== layerOf(c.id));
    }
    q(".paused").hidden = !paused;
    // what the moment shows – rebuilt only when it changes
    const parts = [];
    if (c.id === "secret") parts.push(tc > 3000 ? "word" : "ready");
    if (c.id === "tools" || c.id === "hot" || c.id === "guess") {
      const tap = [...TAPS].reverse().find((x) => t >= x.at && t < x.at + 1600);
      parts.push("tap:" + (tap ? tap.mark : ""));
      parts.push("g:" + GUESSES.filter((x) => t >= x.at && c.id === "tools").length);
      if (c.id === "tools" && t >= T3 + 16200 && t < T3 + 18800) parts.push("pop");
      if (c.id === "hot") parts.push(tc > 4300 ? "cold" : tc > 1500 ? "hot" : "");
      if (c.id === "guess") parts.push(tc > 5200 ? "give" : tc > 1200 ? "ok" : "");
    }
    if (c.id === "crazy") parts.push("cz" + Math.min(2, Math.floor(tc / 4300)));
    const k = ci + "|" + parts.join("|");
    if (k !== key) { key = k; scene(c, t, tc); }
    // the house: drawn in the tools chapter, the smoke taken back by ↶ and drawn again
    if (c.id === "tools" || c.id === "hot" || c.id === "guess") {
      const p = Math.max(0, Math.min(1, (t - DRAW[0]) / (DRAW[1] - DRAW[0])));
      let left = p * total, tip = null;
      paths.forEach((path, i) => {
        const part = Math.max(0, Math.min(lens[i], left));
        path.style.strokeDashoffset = lens[i] - part;
        if (left > 0 && left <= lens[i]) tip = path.getPointAtLength(part);
        left -= lens[i];
      });
      const smoke = paths[paths.length - 1];
      smoke.style.opacity = t >= UNDO_AT && t < REDO_AT ? 0 : 1;
      // the hand: at the drawing tip while drawing, else at the last tap target
      const tap = [...TAPS].reverse().find((x) => t >= x.at - 600 && t < x.at + 1600);
      if (tap) { hand.style.left = tap.x + "%"; hand.style.top = tap.y + "%"; hand.hidden = false; }
      else if (tip && p < 1) { hand.style.left = 13.5 + (tip.x / 160) * 85.1 + "%"; hand.style.top = 12 + (tip.y / 90) * 75 + "%"; hand.hidden = false; }
      else hand.hidden = true;
    }
    raf = requestAnimationFrame(frame);
  }
  function scene(c, t, tc) {
    if (c.id === "secret") {
      const d = q(".devs");
      d.querySelector(".rd").style.opacity = tc > 3000 ? 0 : 1;
      d.querySelector(".w")?.remove();
      if (tc > 3000) d.insertAdjacentHTML("beforeend", `<span class="w">בית 🤫</span>`);
    }
    if (c.id === "tools" || c.id === "hot" || c.id === "guess") {
      const tap = [...TAPS].reverse().find((x) => t >= x.at && t < x.at + 1600);
      el.querySelectorAll(".tb [data-m]").forEach((b) => b.classList.toggle("on", !!tap && b.dataset.m === tap.mark));
      const marks = q(".tb .marks");
      marks.innerHTML = tap && tap.note ? `<span class="note" style="left:${tap.x}%;top:${tap.y}%">${tap.note}</span>` : "";
      if (c.id === "tools" && t >= T3 + 16200 && t < T3 + 18800) marks.insertAdjacentHTML("beforeend", `<div class="pop">⬭ ▭ △ ╱</div>`);
      const fx = q(".tb .fx");
      if (c.id === "tools") fx.innerHTML = GUESSES.filter((x) => t >= x.at).map((x) => `<div class="gs" style="left:${x.x}%;top:${x.y}%">${x.w}</div>`).join("");
      else if (c.id === "hot") fx.innerHTML = (tc > 1500 ? `<div class="fl" style="left:8%;color:#ff5a2a">🔥 חם!</div>` : "") + (tc > 4300 ? `<div class="fl" style="right:8%;color:#2d8cff">🧊 קר!</div>` : "");
      else fx.innerHTML = tc > 5200 ? `<div class="big give">🏳️ מילה קשה מדי? ויתור – ממשיכים הלאה</div>` : tc > 1200 ? `<div class="big">בית ✔<small><bdi dir="ltr">+1</bdi> לאדומים</small></div>` : "";
    }
    if (c.id === "crazy") {
      const n = Math.min(2, Math.floor(tc / 4300));
      q(".czfx").innerHTML = [
        `<span class="lbl">🧽 מגב</span><div class="trail"></div><div class="blade"></div>`,
        `<span class="lbl">☁️ יום מעונן</span>${[8, 20, 33, 47, 58, 70, 84, 93].map((x, i) => `<i class="drop" style="left:${x}%;animation-delay:-${i * 0.13}s"></i>`).join("")}<div class="cloud"></div>`,
        `<span class="lbl">🔲 דף מתכווץ</span><div class="frame"></div>`,
      ][n];
    }
  }
  function stop() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    el.classList.remove("howto");
    el.innerHTML = "";
  }
  stop.sync = (s) => { at = s.at; paused = s.pauseAt || 0; };
  frame();
  return stop;
}
