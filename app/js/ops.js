// Operation model shared by the tablet and the TV. Pure: no DOM. Unit tested in tests/draw.test.mjs.
// Messages (in relay order):
//   {type:"start", id, tool:"brush"|"erase", c, w}   then {type:"pts", id, p:[x,y,...]}
//   {type:"shape", id, shape:"line"|"rect"|"ellipse"|"tri", c, w, a:[x0,y0,x1,y1]}
//   {type:"fill",  id, c, runs:"<encoded>"}           (see fill.js)
//   {type:"bg",    id, c}                             background colour
//   {type:"del",   id, target}                        stroke eraser removed `target`
//   {type:"undo",  target}                            undo any earlier op (also del / bg / clear)
//   {type:"clear", id}
//   {type:"del",   id, target:WIPE}                    Wiper twist: smear everything drawn so far (round 8). Sent as a
//                                                     "del" so the published database rules need no change.
//   {type:"del",   id, target:"*rain:x,y"}             Cloudy day (round 9): a raindrop at x,y (0..1) makes the ink run down.
//   Wipes and drops are "effects": they change the pixels of what was drawn before them, in order.
// apply() returns {kind}: "add" (draw only the new item), "append" (+item, from: first new point),
// "bg" (background changed, ink unchanged), "rebuild" (redraw everything), "none".
import { unflatten } from "./core.js";
import { decodeRuns } from "./fill.js";

export const WIPE = "*wipe";
export const RAIN = "*rain:";
/** The target of a raindrop at x, y (0..1), short enough for the database rule (≤ 40 chars). */
export const rainTarget = (x, y) => RAIN + x.toFixed(4) + "," + y.toFixed(4);

export class Model {
  constructor(defaultBg = "#ffffff") {
    this.defaultBg = defaultBg;
    this.ops = [];            // every op except undo, in order
    this.byId = new Map();
    this.undone = new Set();
    this._cache = null;
  }

  get(id) { return this.byId.get(id); }
  isUndone(id) { return this.undone.has(id); }

  apply(msg) {
    switch (msg.type) {
      case "start": {
        const item = { id: msg.id, type: "stroke", tool: msg.tool || "brush", c: msg.c, w: msg.w, pts: [] };
        this._push(item);
        return { kind: "add", item };
      }
      case "pts": {
        const item = this.byId.get(msg.id);
        if (!item || item.type !== "stroke") return { kind: "none" };
        const from = item.pts.length;
        for (const p of unflatten(msg.p)) item.pts.push(p);
        return this._isVisible(item) ? { kind: "append", item, from } : { kind: "none" };
      }
      case "shape": {
        const item = { id: msg.id, type: "shape", shape: msg.shape, c: msg.c, w: msg.w, a: msg.a };
        this._push(item);
        return { kind: "add", item };
      }
      case "fill": {
        const item = { id: msg.id, type: "fill", c: msg.c, runs: decodeRuns(msg.runs) };
        this._push(item);
        return { kind: "add", item };
      }
      case "bg":
        this._push({ id: msg.id, type: "bg", c: msg.c });
        return { kind: "bg" };
      case "del":
        if (msg.target === WIPE) {
          const item = { id: msg.id, type: "wipe" };
          this._push(item);
          return { kind: "wipe", item };
        }
        if (typeof msg.target === "string" && msg.target.startsWith(RAIN)) {
          const [x, y] = msg.target.slice(RAIN.length).split(",").map(Number);
          if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return { kind: "none" };
          const item = { id: msg.id, type: "rain", x, y };
          this._push(item);
          return { kind: "drip", item };
        }
        this._push({ id: msg.id, type: "del", target: msg.target });
        return { kind: "rebuild" };
      case "clear":
        this._push({ id: msg.id, type: "clear" });
        return { kind: "rebuild" };
      case "undo": {
        const target = this.byId.get(msg.target);
        this.undone.add(msg.target);
        this._cache = null;
        return { kind: target && target.type === "bg" ? "bg" : "rebuild" };
      }
      default:
        return { kind: "none" };
    }
  }

  /** Background colour: the last background op that was not undone. */
  get bg() { return this._state().bg; }

  /** Drawable items (stroke, shape, fill) in draw order, after undo / delete / clear. */
  visible() { return this._state().items; }

  /** What the board paints, in order: the drawable items plus the wipes (smears) between them. */
  layers() { return this._state().layers; }

  _push(op) {
    this.ops.push(op);
    if (op.id) this.byId.set(op.id, op);
    this._cache = null;
  }

  _isVisible(item) { return this._state().set.has(item); }

  _state() {
    if (this._cache) return this._cache;
    const live = this.ops.filter((o) => !this.undone.has(o.id));
    const deleted = new Set(live.filter((o) => o.type === "del").map((o) => o.target));
    let lastClear = -1, bg = this.defaultBg;
    live.forEach((o, i) => {
      if (o.type === "clear") lastClear = i;
      if (o.type === "bg") bg = o.c;
    });
    const layers = live.filter((o, i) => i > lastClear && (o.type === "stroke" || o.type === "shape" || o.type === "fill" || o.type === "wipe" || o.type === "rain") && !deleted.has(o.id));
    const items = layers.filter((o) => o.type !== "wipe" && o.type !== "rain");
    this._cache = { bg, items, layers, set: new Set(items) };
    return this._cache;
  }
}
