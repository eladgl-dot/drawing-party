// "How to play": a demo turn that plays by itself (owner answer 19B) – a hand draws a house
// while captions explain the rules. Runs on the TV (viewer.html) or, without a TV, on the tablet.
// Driven by a shared start time, so the tablet and the TV agree on where the demo is.

export const HOWTO_MS = 54000;

const STEPS = [
  { at: 0, text: "מתחלקים לקבוצות. בכל תור שחקן אחד מצייר, והקבוצה שלו מנחשת", show: "teams" },
  { at: 7000, text: "הצייר מקבל מילה סודית בטאבלט – רק הוא רואה אותה!", show: "secret" },
  { at: 14000, text: "מציירים בלי אותיות ובלי מספרים. כולם צועקים ניחושים!", show: "draw" },
  { at: 30000, text: "הצייר יכול לרמוז: 🔥 חם – מתקרבים, 🧊 קר – מתרחקים", show: "hot" },
  { at: 38000, text: "מישהו צעק „בית”? הצייר לוחץ ✔ ניחשו! – נקודה לקבוצה", show: "point" },
  { at: 46000, text: "הזמן נגמר? התור עובר לקבוצה הבאה. הכי הרבה נקודות – מנצחים!", show: "win" },
];
// The house, stroke by stroke (viewBox 160 × 90), drawn between 14 s and 28 s.
const STROKES = [
  "M55 72 L55 45 L105 45 L105 72 L55 72",
  "M49 47 L80 22 L111 47",
  "M74 72 L74 56 L86 56 L86 72",
  "M60 51 L70 51 L70 61 L60 61 L60 51",
  "M93 35 L93 24 L100 24 L100 41",
  "M96.5 20 q3 -3 0 -6 q-3 -3 0 -6",
];
const COLORS = ["#1f2140", "#ff5a5f", "#8b5a2b", "#2d9cff", "#1f2140", "#9aa0a6"];
const DRAW_FROM = 14000, DRAW_TO = 28000;
const GUESSES = [{ at: 19000, w: "אוהל?", x: 14, y: 30 }, { at: 23500, w: "חתול?!", x: 74, y: 22 }, { at: 27000, w: "מגדל?", x: 20, y: 62 }];

const CSS = `
.howto{position:fixed;inset:0;z-index:70;background:linear-gradient(#fff,#eceef2);color:#1f2140;font-family:Rubik,system-ui,sans-serif;overflow:hidden;direction:rtl}
.howto .hbar{position:absolute;top:3vh;left:50%;transform:translateX(-50%);background:#1f2140;color:#fff;border-radius:2.4vh;padding:1.4vh 3.4vw;
  font-size:4.6vh;font-weight:800;text-align:center;white-space:nowrap}
.howto .hbar small{display:block;font-size:2.6vh;font-weight:400;opacity:.85}
.howto svg.pic{position:absolute;inset:0;width:100%;height:100%}
.howto .cap{position:absolute;bottom:4vh;right:3vw;left:16vw;background:#fff;border:.3vh solid #e4e0f0;border-radius:2.4vh;padding:2vh 2.4vw;
  font-size:3.6vh;font-weight:700;box-shadow:0 .8vh 2.4vh #0002;display:flex;gap:1.4vw;align-items:center}
.howto .cap b{flex:none;width:6vh;height:6vh;border-radius:50%;background:#7b5cff;color:#fff;display:grid;place-items:center;font-size:3.4vh}
.howto .dots{position:absolute;bottom:6vh;left:3vw;display:flex;gap:.8vw}
.howto .dots i{width:1.6vh;height:1.6vh;border-radius:50%;background:#d7d2ea} .howto .dots i.on{background:#7b5cff}
.howto .lay{position:absolute;inset:0;pointer-events:none;transition:opacity .5s}
.howto .lay.off{opacity:0}
.howto .teams{display:flex;gap:6vw;justify-content:center;align-items:center;height:100%}
.howto .team{border-radius:3vh;padding:3vh 3vw;color:#fff;font-size:5vh;font-weight:800;text-align:center;box-shadow:0 1vh 3vh #0002}
.howto .team div{font-size:7vh;margin-top:1vh}
.howto .tab{position:absolute;top:22vh;left:50%;transform:translateX(-50%);width:44vh;height:30vh;border:1.6vh solid #1c1c22;border-radius:3vh;background:#fff;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1vh}
.howto .tab .w{background:#9b84ff;color:#fff;border-radius:2vh;padding:1vh 4vh;font-size:6vh;font-weight:800}
.howto .tab .sh{font-size:6vh}
.howto .gs{position:absolute;background:#fff;border:.3vh solid #d7d2ea;border-radius:3vh;padding:1vh 2vw;font-size:4vh;font-weight:700;
  box-shadow:0 .6vh 1.6vh #0002;animation:hpop .4s ease}
.howto .fl{position:absolute;top:28vh;font-size:9vh;font-weight:800;animation:hpop .5s ease}
.howto .big{position:absolute;top:26vh;left:50%;transform:translateX(-50%);font-size:11vh;font-weight:800;color:#22b573;white-space:nowrap;animation:hpop .5s ease}
.howto .big small{display:block;text-align:center;font-size:6vh;color:#ff5a5f}
.howto .trophy{position:absolute;top:22vh;left:50%;transform:translateX(-50%);font-size:20vh;animation:hpop .6s ease}
@keyframes hpop{0%{transform:scale(.3);opacity:0}70%{transform:scale(1.1);opacity:1}100%{transform:scale(1)}}
.howto .trophy,.howto .big{animation-name:hpopc}
@keyframes hpopc{0%{transform:translateX(-50%) scale(.3);opacity:0}70%{transform:translateX(-50%) scale(1.1);opacity:1}100%{transform:translateX(-50%) scale(1)}}
`;

/** Start the demo inside `el`. startAt / now share one clock (relay.now on both screens). Returns stop(). */
export function runHowto(el, { startAt, now = Date.now, onEnd = () => {} }) {
  if (!document.getElementById("howtoCss")) {
    document.head.append(Object.assign(document.createElement("style"), { id: "howtoCss", textContent: CSS }));
  }
  el.classList.add("howto");
  el.innerHTML = `
    <div class="hbar">איך משחקים? <small>דוגמה: המילה הסודית היא „בית”</small></div>
    <div class="lay" data-l="teams"><div class="teams">
      <div class="team" style="background:#ff5a5f">האדומים<div>🐶 🦊</div></div>
      <div class="team" style="background:#2d9cff">הכחולים<div>🐼 🐸</div></div></div></div>
    <div class="lay" data-l="secret"><div class="tab"><div class="w">בית</div><div class="sh">🤫</div></div></div>
    <svg class="pic" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet">
      ${STROKES.map((d, i) => `<path d="${d}" fill="none" stroke="${COLORS[i]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}
      <text class="hand" font-size="9" x="-20" y="-20" direction="ltr" text-anchor="start">✍️</text>
    </svg>
    <div class="lay" data-l="guesses"></div>
    <div class="lay" data-l="hot"></div>
    <div class="lay" data-l="point"><div class="big">בית ✔<small>+1 לאדומים</small></div></div>
    <div class="lay" data-l="win"><div class="trophy">🏆</div></div>
    <div class="cap"><b></b><span></span></div>
    <div class="dots">${STEPS.map(() => "<i></i>").join("")}</div>`;
  const q = (s) => el.querySelector(s);
  const paths = [...el.querySelectorAll("path")];
  const lens = paths.map((p) => p.getTotalLength());
  const total = lens.reduce((a, b) => a + b, 0);
  paths.forEach((p, i) => { p.style.strokeDasharray = lens[i]; p.style.strokeDashoffset = lens[i]; });
  const hand = q(".hand");
  let step = -1, guessShown = 0, hotShown = 0, raf = 0, done = false;

  function frame() {
    const t = now() - startAt;
    if (t >= HOWTO_MS) { stop(); onEnd(); return; }
    const si = STEPS.reduce((a, s, i) => (t >= s.at ? i : a), 0);
    if (si !== step) {
      step = si;
      q(".cap b").textContent = si + 1;
      q(".cap span").textContent = STEPS[si].text;
      el.querySelectorAll(".dots i").forEach((d, i) => d.classList.toggle("on", i === si));
      for (const l of el.querySelectorAll(".lay")) {
        const name = l.dataset.l, show = STEPS[si].show;
        l.classList.toggle("off", !(name === show || (name === "guesses" && show === "draw")));
      }
    }
    // the house: drawn 14–28 s, stays until the trophy
    const p = Math.max(0, Math.min(1, (t - DRAW_FROM) / (DRAW_TO - DRAW_FROM)));
    let left = p * total, tip = null;
    paths.forEach((path, i) => {
      const part = Math.max(0, Math.min(lens[i], left));
      path.style.strokeDashoffset = lens[i] - part;
      path.style.opacity = t < DRAW_FROM || t >= STEPS[5].at ? 0 : 1;
      if (left > 0 && left <= lens[i]) tip = path.getPointAtLength(part);
      left -= lens[i];
    });
    if (tip && p < 1) { hand.setAttribute("x", tip.x - 0.6); hand.setAttribute("y", tip.y + 1.2); hand.style.visibility = "visible"; }
    else hand.style.visibility = "hidden";
    // shouted guesses
    const g = GUESSES.filter((x) => t >= x.at).length;
    if (g !== guessShown) {
      guessShown = g;
      q('[data-l="guesses"]').innerHTML = GUESSES.slice(0, g).map((x) => `<div class="gs" style="left:${x.x}vw;top:${x.y}vh">${x.w}</div>`).join("");
    }
    // hot / cold flashes
    const h = t >= 34000 ? 2 : t >= 31000 ? 1 : 0;
    if (h !== hotShown) {
      hotShown = h;
      q('[data-l="hot"]').innerHTML = (h >= 1 ? `<div class="fl" style="right:12vw;color:#2d8cff">🧊 קר!</div>` : "") +
        (h >= 2 ? `<div class="fl" style="left:12vw;color:#ff5a2a">🔥 חם!</div>` : "");
    }
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    el.classList.remove("howto");
    el.innerHTML = "";
  }
  frame();
  return stop;
}
