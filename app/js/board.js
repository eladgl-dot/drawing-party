// The drawing board: a fixed 1920x1080 ink layer (transparent) over a background colour,
// shown scaled on a screen canvas. Used by the tablet (with zoom) and the TV (always full).
import { Model } from "./ops.js";
import { MODEL_W, MODEL_H } from "./geom.js";
import { smearStrip, newCarry, dripBox, DRIP } from "./smear.js";
import { WIPE_MS } from "./twists.js";

const DEFAULT_BG = "#ffffff";

/** wipeMs: how long a Wiper sweep takes on screen (0 = at once); onWipe(): a sweep starts (sound). */
export function createBoard(canvas, { bg = DEFAULT_BG, wipeMs = WIPE_MS, onWipe = () => {} } = {}) {
  let model = new Model(bg);
  const ink = document.createElement("canvas");
  ink.width = MODEL_W; ink.height = MODEL_H;
  const ictx = ink.getContext("2d");
  const ctx = canvas.getContext("2d");
  const view = { s: 1, ox: 0, oy: 0 };          // zoom and pan, in CSS px of the screen canvas
  let preview = null;                            // (ctx) => draws a temporary shape, model px
  let frame = 0, dirty = false;                  // dirty: ink must be redrawn from the model (once per frame)
  // Crazy Mode effects (Phase 6): fx(item, ageMs) → {alpha, dy}; age = time since the item last changed here.
  // The effect clock stands still while the game is paused (pauseFx), so nothing fades or falls under the pause screen.
  let fx = null, fxLoop = 0, fxPausedAt = 0, fxShift = 0;
  const fxNow = () => (fxPausedAt || performance.now()) - fxShift;
  const born = new WeakMap(), low = new WeakMap();
  const touch = (item) => born.set(item, fxNow());
  // An op carries t (shared clock) when it was drawn. With a clock set, an item's fade / fall age starts then, so a
  // word revisited in a multi-word turn (or a TV that joins late) shows old ink already faded / fallen, not again.
  let clock = null;
  function stamp(item, msg, old) {
    if (clock && typeof msg.t === "number") born.set(item, fxNow() - Math.max(0, clock() - msg.t));
    else if (old) born.set(item, fxNow() - 1e9);   // loaded with no time: drawn long ago
    else touch(item);
  }
  function lowest(it) {                          // lowest point of an item, cached until a stroke grows
    const c = low.get(it), n = it.pts ? it.pts.length : 0;
    if (c && c.n === n) return c.y;
    let y = 0;
    if (it.type === "stroke") for (const p of it.pts) { if (p[1] > y) y = p[1]; }
    else if (it.type === "shape") y = Math.max(it.a[1], it.a[3]);
    else if (it.type === "fill" && it.runs.length) y = it.runs[it.runs.length - 1][0] / MODEL_H;
    low.set(it, { n, y });
    return y;
  }
  let fxActive = false;                          // some item is still fading / falling

  // ---------- drawing items on the ink layer ----------
  function style(c, w) {
    ictx.strokeStyle = c; ictx.fillStyle = c;
    ictx.lineWidth = Math.max(1, w * MODEL_W);
    ictx.lineCap = "round"; ictx.lineJoin = "round";
  }

  function drawStroke(item, from = 0) {
    const p = item.pts;
    if (!p.length) return;
    ictx.save();
    ictx.globalCompositeOperation = item.tool === "erase" ? "destination-out" : "source-over";
    style(item.tool === "erase" ? "#000" : item.c, item.w);
    if (p.length === 1) {
      ictx.beginPath();
      ictx.arc(p[0][0] * MODEL_W, p[0][1] * MODEL_H, ictx.lineWidth / 2, 0, Math.PI * 2);
      ictx.fill();
    } else {
      const start = Math.max(0, from - 1);
      ictx.beginPath();
      ictx.moveTo(p[start][0] * MODEL_W, p[start][1] * MODEL_H);
      for (let i = start + 1; i < p.length; i++) ictx.lineTo(p[i][0] * MODEL_W, p[i][1] * MODEL_H);
      ictx.stroke();
    }
    ictx.restore();
  }

  function shapePath(c, shape, [x0, y0, x1, y1]) {
    const X0 = x0 * MODEL_W, Y0 = y0 * MODEL_H, X1 = x1 * MODEL_W, Y1 = y1 * MODEL_H;
    c.beginPath();
    if (shape === "line") { c.moveTo(X0, Y0); c.lineTo(X1, Y1); }
    else if (shape === "rect") c.rect(Math.min(X0, X1), Math.min(Y0, Y1), Math.abs(X1 - X0), Math.abs(Y1 - Y0));
    else if (shape === "tri") { c.moveTo((X0 + X1) / 2, Y0); c.lineTo(X1, Y1); c.lineTo(X0, Y1); c.closePath(); }
    else c.ellipse((X0 + X1) / 2, (Y0 + Y1) / 2, Math.abs(X1 - X0) / 2, Math.abs(Y1 - Y0) / 2, 0, 0, Math.PI * 2);
  }

  function drawShape(item) {
    style(item.c, item.w);
    shapePath(ictx, item.shape, item.a);
    ictx.stroke();
  }

  function drawFill(item) {
    ictx.fillStyle = item.c;
    for (const [y, x, len] of item.runs) ictx.fillRect(x, y, len, 1);
  }

  function drawItem(item, from) {
    if (item.type === "stroke") drawStroke(item, from);
    else if (item.type === "shape") drawShape(item);
    else if (item.type === "fill") drawFill(item);
    else if (item.type === "wipe") smearCols(0, MODEL_W, newCarry(MODEL_H));
    else if (item.type === "rain") drip(item);
  }
  function drip({ x, y }) {                       // Cloudy day (round 9): the ink under the drop runs down
    const x0 = Math.max(0, Math.round(x * MODEL_W - DRIP.w / 2)), y0 = Math.max(0, Math.round(y * MODEL_H - DRIP.up));
    const w = Math.min(MODEL_W - x0, DRIP.w), h = Math.min(MODEL_H - y0, DRIP.h);
    if (w <= 0 || h <= 0) return;
    const im = ictx.getImageData(x0, y0, w, h);
    dripBox(im.data, w, h);
    ictx.putImageData(im, x0, y0);
  }

  // ---------- Wiper (round 8): smear the ink right → left; on screen the blade sweeps over wipeMs ----------
  function smearCols(x0, x1, carry) {
    if (x1 <= x0) return;
    const im = ictx.getImageData(x0, 0, x1 - x0, MODEL_H);
    smearStrip(im.data, x1 - x0, MODEL_H, carry);
    ictx.putImageData(im, x0, 0);
  }
  let sweep = null;                              // {x: blade position, sx: columns left of sx still to smear, carry, t0, raf}
  function settleSweep() {                       // smear the rest now; the blade still slides on, only for the look.
    if (!sweep || sweep.sx <= 0) return;         // Used when new ink comes during a sweep: it lies on top of the smear,
    smearCols(0, sweep.sx, sweep.carry);         // as in a rebuilt picture (replay, gallery, a TV that joins late).
    sweep.sx = 0;
  }
  function finishSweep() {                       // do the rest at once (a new sweep, a new picture)
    if (!sweep) return;
    cancelAnimationFrame(sweep.raf);
    settleSweep();
    sweep = null;
  }
  function startSweep() {
    finishSweep();
    onWipe();
    if (!wipeMs) { smearCols(0, MODEL_W, newCarry(MODEL_H)); schedule(); return; }
    sweep = { x: MODEL_W, sx: MODEL_W, carry: newCarry(MODEL_H), t0: performance.now(), raf: 0 };
    const step = () => {
      if (!sweep) return;
      const to = Math.max(0, Math.floor(MODEL_W * (1 - (performance.now() - sweep.t0) / wipeMs)));
      if (to < sweep.sx) { smearCols(to, sweep.sx, sweep.carry); sweep.sx = to; }
      sweep.x = to;
      render();                                  // a full redraw in render() may end the sweep (sweep = null)
      if (!sweep) return;
      if (to > 0) sweep.raf = requestAnimationFrame(step);
      else { sweep = null; schedule(); }
    };
    sweep.raf = requestAnimationFrame(step);
  }
  function drawBlade(W, H, k) {                  // the wiper blade at the sweep's edge, over the picture
    const x = view.ox * k + (sweep.x / MODEL_W) * W * view.s, top = view.oy * k, h = H * view.s, bw = Math.max(6, W * 0.012 * view.s);
    ctx.save();
    ctx.translate(x, top + h / 2);
    ctx.rotate(0.12);
    ctx.fillStyle = "#1f2140";
    ctx.shadowColor = "#0006"; ctx.shadowBlur = bw;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-bw / 2, -h * 0.62, bw, h * 1.24, bw / 2) : ctx.rect(-bw / 2, -h * 0.62, bw, h * 1.24);
    ctx.fill();
    ctx.fillStyle = "#9aa0a6";                   // rubber edge
    ctx.fillRect(-bw / 2 - bw * 0.35, -h * 0.62, bw * 0.35, h * 1.24);
    ctx.restore();
  }

  function rebuild() {
    if (sweep) { cancelAnimationFrame(sweep.raf); sweep = null; }   // the redraw smears every wipe in full
    ictx.clearRect(0, 0, MODEL_W, MODEL_H);
    const now = fxNow();
    fxActive = false;
    for (const item of model.layers()) {
      if (!fx || item.type === "wipe") { drawItem(item, 0); continue; }
      if (!born.has(item)) touch(item);
      const e = fx(item, now - born.get(item), lowest);
      if (!e.done) fxActive = true;
      if (e.alpha <= 0) continue;
      ictx.save();
      ictx.globalAlpha = e.alpha;
      ictx.translate(0, (e.dy || 0) * MODEL_H);
      drawItem(item, 0);
      ictx.restore();
    }
  }
  function animate() {                           // effects change with time: redraw each frame while something moves
    fxLoop = 0;
    if (!fx) return;
    dirty = true; render();
    if (fxActive && !fxPausedAt) fxLoop = requestAnimationFrame(animate);
  }
  const wake = () => { if (fx && !fxLoop && !fxPausedAt) fxLoop = requestAnimationFrame(animate); };

  // ---------- screen ----------
  function render() {
    frame = 0;
    if (dirty) { dirty = false; rebuild(); }
    const W = canvas.width, H = canvas.height, k = W / canvas.getBoundingClientRect().width || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = paperStyle(W, H, k);
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(ink, view.ox * k, view.oy * k, W * view.s, H * view.s);
    if (preview) {
      ctx.setTransform((W * view.s) / MODEL_W, 0, 0, (H * view.s) / MODEL_H, view.ox * k, view.oy * k);
      preview(ctx, shapePath);
    }
    if (sweep) { ctx.setTransform(1, 0, 0, 1, 0, 0); drawBlade(W, H, Number.isFinite(k) ? k : 1); }
  }
  // The default white background is shown as "paper": white in the middle, fading to light grey at the
  // edges (owner request). It follows zoom. A chosen background colour is flat. The fill bucket still
  // sees plain white (pixels()), so a fill is not stopped by the shading.
  function paperStyle(W, H, k) {
    if (model.bg.toLowerCase() !== DEFAULT_BG) return model.bg;
    if (!Number.isFinite(k)) k = 1;               // canvas hidden (no size yet)
    const cx = view.ox * k + (W * view.s) / 2, cy = view.oy * k + (H * view.s) / 2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * 0.55 * view.s);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.55, "#fcfcfd");
    g.addColorStop(1, "#dfe0e6");
    return g;
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(render); };

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    clampView();
    render();
  }

  function clampView() {
    const r = canvas.getBoundingClientRect();
    view.s = Math.min(4, Math.max(1, view.s));
    view.ox = Math.min(0, Math.max(r.width - r.width * view.s, view.ox));
    view.oy = Math.min(0, Math.max(r.height - r.height * view.s, view.oy));
  }

  return {
    get model() { return model; },
    view,
    /** Show another picture: replace everything with these ops (one canvas per word). */
    load(msgs = []) {
      if (sweep) { cancelAnimationFrame(sweep.raf); sweep = null; }
      model = new Model(bg);
      for (const m of msgs) {
        try { const r = model.apply(m); if (r && r.item) stamp(r.item, m, true); } catch (e) { console.warn("bad op skipped", m, e); }
      }
      Object.assign(view, { s: 1, ox: 0, oy: 0 });
      preview = null;
      dirty = true;
      schedule(); wake();
    },
    apply(msg) {
      const r = model.apply(msg);
      if (r.kind === "drip") {
        if (sweep) settleSweep();
        if (dirty) { dirty = false; rebuild(); }
        drip(r.item);
        schedule();
        return r;
      }
      if (r.kind === "wipe") {
        if (dirty) { dirty = false; rebuild(); }    // the smear must see the picture as it is now
        startSweep();
        return r;
      }
      if (sweep && r.kind !== "none") settleSweep();   // new ink during a sweep goes on top of the finished smear
      if (r.item) stamp(r.item, msg, false);
      if (fx) { if (r.kind !== "none") { dirty = true; if (fxPausedAt) schedule(); else wake(); } return r; }   // the effect loop redraws
      else if (dirty) { /* a full redraw is pending and will include this item */ }
      else if (r.kind === "add") drawItem(r.item, 0);
      else if (r.kind === "append") drawItem(r.item, r.from);
      else if (r.kind === "rebuild") dirty = true;      // many undos/deletes in a row = one redraw
      if (r.kind !== "none") schedule();
      return r;
    },
    /** Screen point (clientX/Y) → 0..1 picture coordinates, taking zoom into account. */
    toNorm(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const x = (clientX - r.left - view.ox) / (r.width * view.s);
      const y = (clientY - r.top - view.oy) / (r.height * view.s);
      return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
    },
    setView(s, ox, oy) { Object.assign(view, { s, ox, oy }); clampView(); schedule(); },
    resetView() { Object.assign(view, { s: 1, ox: 0, oy: 0 }); schedule(); },
    setPreview(fn) { preview = fn; schedule(); },
    /** Crazy Mode: per-item effect fn(item, ageMs, lowestY) → {alpha, dy}, or null for none. */
    /** The shared clock (relay.now) that ops' t is measured on; see stamp(). */
    setClock(fn) { clock = fn || null; },
    setFx(fn) {
      fx = fn || null;
      fxPausedAt = 0; fxShift = 0;
      cancelAnimationFrame(fxLoop); fxLoop = 0;
      dirty = true;
      if (fx) wake(); else schedule();
    },
    /** Freeze (true) or continue (false) the fade / gravity clock, e.g. during the pause screen. */
    pauseFx(on) {
      if (on && !fxPausedAt) fxPausedAt = performance.now();
      else if (!on && fxPausedAt) { fxShift += performance.now() - fxPausedAt; fxPausedAt = 0; wake(); }
    },
    /** Draw the whole picture (background + ink, no zoom) into another canvas, e.g. a gallery thumbnail. */
    snapshot(target) {
      finishSweep();
      if (dirty) { dirty = false; rebuild(); }
      const x = target.getContext("2d");
      x.fillStyle = model.bg; x.fillRect(0, 0, target.width, target.height);
      x.imageSmoothingQuality = "high";
      x.drawImage(ink, 0, 0, target.width, target.height);
    },
    /** The full picture (background + ink) as RGBA pixels, 1920x1080, for the fill bucket. */
    /** Ink at a picture point (0..1): its alpha 0..255 (0 = background). Cloudy day: drops only count on ink. */
    inkAt(nx, ny) {
      if (dirty) { dirty = false; rebuild(); }
      const x = Math.min(MODEL_W - 1, Math.max(0, Math.floor(nx * MODEL_W))), y = Math.min(MODEL_H - 1, Math.max(0, Math.floor(ny * MODEL_H)));
      return ictx.getImageData(x, y, 1, 1).data[3];
    },
    pixels() {
      finishSweep();                                 // a fill mid-sweep sees the finished smear, like the TV will
      if (dirty) { dirty = false; rebuild(); }       // a fill right after an undo must see the new picture
      const c = document.createElement("canvas");
      c.width = MODEL_W; c.height = MODEL_H;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.fillStyle = model.bg; x.fillRect(0, 0, MODEL_W, MODEL_H);
      x.drawImage(ink, 0, 0);
      return x.getImageData(0, 0, MODEL_W, MODEL_H).data;
    },
    resize,
    render,
  };
}
