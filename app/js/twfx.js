// Round 9 twists – the moving pictures on top of the drawing, shared by the tablet and the TV:
// ☁️ Cloudy day: falling rain (both screens) and drifting clouds (tablet only, owner 55A).
// 🚧 Under construction: two workers stroll along the bottom; when a piece is taken, a worker appears there and
//    walks off with it (the gap itself is a real eraser op, so both screens and the replay agree – owner 58C).
// Pure decoration: nothing here changes the drawing. `layer` must cover the picture exactly (position:absolute).

const CSS = `
.twfx{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:3}
.twfx .drop{position:absolute;top:-8%;width:.35%;min-width:2px;height:5%;border-radius:2px;background:linear-gradient(#8ec5ff00,#5ea8ffcc);animation:twfall linear infinite}
@keyframes twfall{to{transform:translateY(2200%)}}
.twfx .cloud{position:absolute;width:30%;height:22%;animation:twdrift linear infinite}
.twfx .cloud i{position:absolute;border-radius:50%;background:#c3c9d8;box-shadow:inset -.6vw -.5vw 0 #aab1c4}
.twfx .cloud i:nth-child(1){left:0;right:0;bottom:0;height:55%;border-radius:999px}
.twfx .cloud i:nth-child(2){left:16%;width:38%;height:72%;bottom:22%}
.twfx .cloud i:nth-child(3){left:44%;width:32%;height:60%;bottom:26%}
@keyframes twdrift{from{left:-34%}to{left:104%}}
.twfx .walker{position:absolute;bottom:1%;font-size:min(5.5vh,46px);line-height:1;animation:twwalk linear infinite}
.twfx .walker.back{animation-name:twwalkb}
@keyframes twwalk{from{left:-8%}to{left:104%}}
@keyframes twwalkb{from{left:104%;transform:scaleX(-1)}to{left:-8%;transform:scaleX(-1)}}
.twfx .worker{position:absolute;font-size:min(6vh,50px);line-height:1;transform:translate(-50%,-80%);transition:left 2.6s linear,opacity .3s;animation:twpop .35s ease-out}
.twfx .worker b{position:absolute;left:-30%;top:-22%;width:160%;height:16%;border-radius:4px;transform:rotate(-8deg)}
@keyframes twpop{from{transform:translate(-50%,-80%) scale(.2)}}
`;
let styled = false;

export function createTwistFx(layer, { clouds = false } = {}) {
  if (!styled) { styled = true; document.head.append(Object.assign(document.createElement("style"), { textContent: CSS })); }
  const box = Object.assign(document.createElement("div"), { className: "twfx" });
  box.hidden = true;
  layer.append(box);
  let now = null;
  const add = (cls, html, style) => { const e = Object.assign(document.createElement("div"), { className: cls, innerHTML: html }); Object.assign(e.style, style); box.append(e); return e; };
  return {
    /** Show the moving pictures of this twist (or none). */
    set(tw) {
      if (tw === now) return;
      now = tw;
      box.replaceChildren();
      box.hidden = !(tw === "cloudy" || tw === "construction");
      if (tw === "cloudy") {
        for (let i = 0; i < 26; i++) add("drop", "", { left: (i * 37 % 100) + "%", animationDuration: (0.8 + (i * 13 % 7) / 10) + "s", animationDelay: (-(i * 0.29) % 1.5) + "s" });
        if (clouds) {
          [[6, 14, 0], [40, 19, -9], [22, 23, -15]].forEach(([top, s, d]) => add("cloud", "<i></i><i></i><i></i>", { top: top + "%", animationDuration: s + "s", animationDelay: d + "s" }));
        }
      }
      if (tw === "construction") {
        add("walker", "👷", { animationDuration: "13s" });
        add("walker back", "👷‍♀️", { animationDuration: "17s", animationDelay: "-6s" });
      }
    },
    /** A worker takes a piece at x, y (0..1) of colour c and walks off with it to the nearer side. */
    grab(x, y, c = "#1f2140") {
      if (box.hidden) return;
      const w = add("worker", `👷<b style="background:${/^#[0-9a-f]{3,8}$/i.test(c) ? c : "#1f2140"}"></b>`, { left: x * 100 + "%", top: y * 100 + "%" });
      setTimeout(() => { w.style.left = x < 0.5 ? "-10%" : "110%"; }, 450);
      setTimeout(() => w.remove(), 3300);
    },
  };
}
