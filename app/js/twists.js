// Crazy Mode twists (Phase 6): the pure parts – picking a twist and the maths each twist uses.
// No DOM. Unit tested in tests/twists.test.mjs. Coordinates are 0..1 of the 16:9 picture.
import { TWISTS } from "./setup.js";

/** A random ticked twist, not the same as `prev` unless it is the only one ticked. null if none ticked. */
export function pickTwist(enabled, prev, rand = Math.random) {
  const on = TWISTS.map((t) => t.id).filter((id) => enabled && enabled[id]);
  if (!on.length) return null;
  const pool = on.length > 1 ? on.filter((id) => id !== prev) : on;
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

/** Tools the drawer may use during a twist (null = all). */
export function twistTools(tw) {
  return {
    oneLine: ["brush"], rainbow: ["brush"], shapesOnly: ["shape", "fill", "strokeErase"], pixel: ["brush", "erase"],
    fading: ["brush", "shape"], gravity: ["brush", "shape"],        // moving / fading ink: erasers and fill would hit the wrong place
  }[tw] || null;
}
// ---------- Wiper (round 8): a blade sweeps right → left every 6–8 s (owner 36A) and smears the ink (smear.js) ----------
export const WIPE_MS = 900;                       // one sweep across the picture
export const nextWipeDelay = (rand = Math.random) => 6000 + Math.round(2000 * Math.min(1, Math.max(0, rand())));

/** Twists that turn undo and clear off. */
export const noUndo = (tw) => tw === "oneLine" || tw === "rainbow";

// ---------- Pixel: a square grid, 40 cells across ----------
export const PIXEL = { cx: 1 / 40, cy: (1 / 40) * 16 / 9 };
const cellOf = (v, c) => Math.min(Math.floor(v / c), Math.ceil(1 / c) - 1);
export function snapPoint([x, y]) {
  return [(cellOf(x, PIXEL.cx) + 0.5) * PIXEL.cx, (cellOf(y, PIXEL.cy) + 0.5) * PIXEL.cy];
}
/** Cell centres from a to b (a not included), one straight step at a time, so lines look like stairs. */
export function gridWalk(a, b) {
  let i = cellOf(a[0], PIXEL.cx), j = cellOf(a[1], PIXEL.cy);
  const bi = cellOf(b[0], PIXEL.cx), bj = cellOf(b[1], PIXEL.cy), out = [];
  const di = Math.sign(bi - i), dj = Math.sign(bj - j), ni = Math.abs(bi - i), nj = Math.abs(bj - j);
  let si = 0, sj = 0;
  while (si < ni || sj < nj) {
    // step along the axis that is further behind its share of the line
    if (sj >= nj || (si < ni && (si + 0.5) / ni <= (sj + 0.5) / nj)) { i += di; si++; } else { j += dj; sj++; }
    out.push([(i + 0.5) * PIXEL.cx, (j + 0.5) * PIXEL.cy]);
  }
  return out;
}

// ---------- Wobbly: a wave across the direction of the line ----------
const WOBBLE_A = 0.012, WOBBLE_L = 0.06;
/** Offset for a point `dist` along the line, moving in direction `dir`. */
export function wobbleOffset(dist, dir) {
  const n = Math.hypot(dir[0], dir[1]) || 1;
  const s = WOBBLE_A * Math.sin((2 * Math.PI * dist) / WOBBLE_L);
  return [0 - (dir[1] / n) * s, (dir[0] / n) * s];
}

// ---------- Rainbow: colour turns around the colour wheel, width breathes ----------
// The colour is sent as #rrggbb: the Firebase rules take at most 9 characters, so "hsl(…)" was rejected and the TV showed nothing.
export function rainbowAt(ms) {
  return { c: hslHex(Math.round(ms / 6) % 360, 0.9, 0.5), w: 0.0115 + 0.0075 * Math.sin(ms / 700) };
}
function hslHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return "#" + f(0) + f(8) + f(4);
}

// ---------- Shrinking: frame from the full picture down to 40 % ----------
export function shrinkFrame(progress) {
  const p = Math.min(1, Math.max(0, progress)), half = 0.5 - 0.3 * p;
  return p === 0 ? [0, 0, 1, 1] : [0.5 - half, 0.5 - half, 0.5 + half, 0.5 + half];
}
export const clampTo = ([x, y], [x0, y0, x1, y1]) => [Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y))];

// ---------- Fading: visible 2.5 s, gone after 3.5 s ----------
export function fadeAlpha(ageMs) {
  return ageMs <= 2500 ? 1 : Math.max(0, 1 - (ageMs - 2500) / 1000);
}

// ---------- Gravity: wait 1 s, then fall faster and faster until the lowest point is at the bottom ----------
const FLOOR = 0.99, G = 0.16;     // picture heights per second²
export function gravityDy(ageMs, maxY) {
  const t = (ageMs - 1000) / 1000;
  if (t <= 0) return 0;
  return Math.max(0, Math.min(0.5 * G * t * t, FLOOR - maxY));
}

/** The board effect of a twist (fade / gravity), shared by the tablet and the TV; null for the others. */
export function boardFx(tw) {
  if (tw === "fading") return (it, age) => { const alpha = fadeAlpha(age); return { alpha, dy: 0, done: alpha === 0 }; };
  if (tw === "gravity") return (it, age, lowest) => {
    const low = lowest(it), dy = gravityDy(age, low);
    return { alpha: 1, dy, done: age > 1000 && dy >= FLOOR - low - 1e-9 };
  };
  return null;
}
/** How far the Shrinking frame has closed: by the turn's clock, or over 60 s when the timer is off.
 *  Takes the state the tablet publishes: {timerOn, dur, ends, left, twAt, pauseAt, scr}. Stands still while paused. */
export function shrinkProgress({ timerOn, dur, ends, left, twAt, pauseAt, scr }, now) {
  const paused = scr === "pause";
  if (timerOn && dur > 0) return 1 - (paused ? left : ends - now) / dur;
  return ((paused && pauseAt ? pauseAt : now) - (twAt || now)) / 60000;
}
