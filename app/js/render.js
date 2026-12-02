// Draws relay messages onto a canvas. Used by the tablet (its own strokes) and the TV.
// Coordinates are 0..1; brush width is a fraction of the canvas width, so every screen matches.
import { unflatten } from "./core.js";

export function createRenderer(canvas, background = "#ffffff") {
  const ctx = canvas.getContext("2d");
  const strokes = new Map(); // id -> {c, w, pts:[[x,y]...]}
  const order = [];

  function size() {
    const dpr = window.devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    redraw();
  }

  function wipe() {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function seg(s, from) {
    const W = canvas.width, H = canvas.height;
    ctx.strokeStyle = s.c;
    ctx.fillStyle = s.c;
    ctx.lineWidth = Math.max(1, s.w * W);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const p = s.pts;
    if (p.length === 1 && from === 0) {
      ctx.beginPath();
      ctx.arc(p[0][0] * W, p[0][1] * H, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    const start = Math.max(0, from - 1);
    ctx.moveTo(p[start][0] * W, p[start][1] * H);
    for (let i = start + 1; i < p.length; i++) ctx.lineTo(p[i][0] * W, p[i][1] * H);
    ctx.stroke();
  }

  function redraw() {
    wipe();
    for (const id of order) seg(strokes.get(id), 0);
  }

  function apply(msg) {
    if (msg.type === "start") {
      strokes.set(msg.id, { c: msg.c, w: msg.w, pts: [] });
      order.push(msg.id);
    } else if (msg.type === "pts") {
      const s = strokes.get(msg.id);
      if (!s) return;
      const from = s.pts.length;
      s.pts.push(...unflatten(msg.p));
      seg(s, from);
    } else if (msg.type === "clear") {
      strokes.clear();
      order.length = 0;
      wipe();
    }
  }

  window.addEventListener("resize", size);
  size();
  return { apply, redraw, size };
}
