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

// ================= round 9 =================
/** Twist "bag" (owner 51A): every ticked twist once, in random order, before any repeats. Returns {id, bag}.
 *  `bag` is what is left; a new bag never starts with the twist just played (unless it is the only one). */
export function nextFromBag(enabled, bag, prev, rand = Math.random) {
  const on = TWISTS.map((t) => t.id).filter((id) => enabled && enabled[id]);
  if (!on.length) return { id: null, bag: [] };
  let left = (Array.isArray(bag) ? bag : []).filter((id) => on.includes(id));
  if (!left.length) left = on.slice();                          // a full new bag
  const pool = left.length > 1 ? left.filter((id) => id !== prev) : left;   // never the same twice in a row
  const id = pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
  left = left.filter((x) => x !== id);
  return { id, bag: left };
}

/** Small seeded random (mulberry32) so the tablet and the TV agree. */
export function seeded(seed) {
  let a = typeof seed === "number" ? seed >>> 0 : [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 1779033703);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Puzzle (owner 57A): 3×3 tiles, shuffled, two swap every 10 s, all fly home at the end ----------
export const PUZZLE = { n: 3, swapMs: 10000, slideMs: 600, homeMs: 1500, turned: 3 };
/** Layout after `k` swaps: cell → {tile, rot} (tile = where the piece really belongs, rot in half turns). */
export function puzzleLayout(seed, k = 0) {
  const r = seeded(seed), N = PUZZLE.n * PUZZLE.n;
  const cells = [...Array(N).keys()];
  do { for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; } }
  while (cells.some((t, i) => t === i) && cells.filter((t, i) => t === i).length > 1);   // at most one piece already home
  const rot = new Array(N).fill(0);
  [...Array(N).keys()].sort(() => r() - 0.5).slice(0, PUZZLE.turned).forEach((t) => { rot[t] = 1; });
  const layout = cells.map((tile) => ({ tile, rot: rot[tile] }));
  for (let s = 0; s < k; s++) {
    const a = Math.floor(r() * N); let b = Math.floor(r() * (N - 1)); if (b >= a) b++;
    [layout[a], layout[b]] = [layout[b], layout[a]];
  }
  return layout;
}
/** The two cells that swap at swap number k (1-based), for the slide. */
export function puzzleSwap(seed, k) {
  const before = puzzleLayout(seed, k - 1), after = puzzleLayout(seed, k);
  return before.map((c, i) => (c.tile !== after[i].tile ? i : -1)).filter((i) => i >= 0);
}

// ---------- Limited ink: a full bar draws about 3 lines across the page; refills in 4 s with the finger up ----------
export const INK = { full: 3, refillMs: 4000, shape: 0.12, fill: 0.15 };
/** Ink left after drawing from a to b (picture coords, 16:9). */
export const inkAfter = (level, a, b) => Math.max(0, level - Math.hypot(b[0] - a[0], (b[1] - a[1]) * 9 / 16) / INK.full);
export const inkRefill = (level, ms) => Math.min(1, level + ms / INK.refillMs);

// ---------- Slippery ink: a lifted line slides on, slowing down ----------
export const SLIP = { ms: 450, steps: 9, max: 0.18 };
/** Extra points after the finger lifts: from `last`, moving at `v` (picture units per ms), slowing to 0. */
export function slipPoints(last, v) {
  const speed = Math.hypot(v[0], v[1]);
  if (!(speed > 0.00005)) return [];
  const k = Math.min(1, SLIP.max / (speed * SLIP.ms / 2));          // cap the slide length
  const out = [];
  for (let i = 1; i <= SLIP.steps; i++) {
    const t = (i / SLIP.steps) * SLIP.ms, d = (t - (t * t) / (2 * SLIP.ms)) * k;   // decelerating: v·t − v·t²/2T
    out.push([Math.min(1, Math.max(0, last[0] + v[0] * d)), Math.min(1, Math.max(0, last[1] + v[1] * d))]);
  }
  return out;
}

// ---------- Under construction (owner 58C): workers take a short piece of a line away, on both screens ----------
export const WORK = { everyMs: 5000, len: 0.05 };
/** A piece to take: along one stroke, about `len` long. Returns {pts, w} or null. `strokes` = model stroke items. */
export function pickPiece(strokes, rand = Math.random) {
  const ok = strokes.filter((s) => s.tool !== "erase" && s.pts && s.pts.length >= 2);
  if (!ok.length) return null;
  const s = ok[Math.floor(rand() * ok.length)];
  const lens = [0];
  for (let i = 1; i < s.pts.length; i++) lens.push(lens[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], (s.pts[i][1] - s.pts[i - 1][1]) * 9 / 16));
  const total = lens[lens.length - 1];
  if (total < WORK.len * 0.6) return { pts: s.pts.slice(), w: Math.min(0.19, s.w * 1.8 + 0.004), c: s.c };
  const from = rand() * (total - WORK.len), to = from + WORK.len;
  const at = (d) => { let i = 1; while (i < lens.length - 1 && lens[i] < d) i++; const f = (d - lens[i - 1]) / Math.max(1e-9, lens[i] - lens[i - 1]); return [s.pts[i - 1][0] + (s.pts[i][0] - s.pts[i - 1][0]) * f, s.pts[i - 1][1] + (s.pts[i][1] - s.pts[i - 1][1]) * f]; };
  const pts = [at(from)];
  lens.forEach((l, i) => { if (l > from && l < to) pts.push(s.pts[i]); });
  pts.push(at(to));
  return { pts, w: Math.min(0.19, s.w * 1.8 + 0.004), c: s.c };
}
/** A worker's op id carries where the piece is, so both screens can show the worker there: "cw<x>_<y>_<rand>". */
export const workId = (x, y, tail) => `cw${Math.round(x * 9999)}_${Math.round(y * 9999)}_${tail}`.slice(0, 40);
export function workAt(id) {
  const m = /^cw(\d+)_(\d+)_/.exec(id || "");
  return m ? [Number(m[1]) / 9999, Number(m[2]) / 9999] : null;
}
