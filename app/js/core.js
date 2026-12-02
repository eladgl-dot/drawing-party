// Pure helpers shared by the tablet and TV pages. No DOM, no Firebase: unit tested in tests/logic.test.mjs.

const ID_CHARS = "abcdefghijkmnpqrstuvwxyz23456789"; // no 0/o/1/l, easy to read aloud

/** Random session id, e.g. "k7m2qx9a". `rand` is injectable for tests. */
export function makeSessionId(length = 8, rand = Math.random) {
  let id = "";
  for (let i = 0; i < length; i++) id += ID_CHARS[Math.floor(rand() * ID_CHARS.length)];
  return id;
}

/** Valid ids only: Firebase keys must not contain . # $ [ ] / and we keep them short. */
export function isValidSessionId(id) {
  return typeof id === "string" && /^[a-z0-9]{6,20}$/.test(id);
}

/** Returns the stored id, or makes and stores a new one. `storage` is localStorage-like. */
export function getOrCreateSessionId(storage, rand = Math.random) {
  const saved = storage.getItem("dp.sessionId");
  if (isValidSessionId(saved)) return saved;
  const id = makeSessionId(8, rand);
  storage.setItem("dp.sessionId", id);
  return id;
}

/** Canvas aspect is always the TV's 16:9. Fit it inside a box (letterbox), returns the canvas rect. */
export function fitCanvas(boxW, boxH, aspect = 16 / 9) {
  let w = boxW, h = boxW / aspect;
  if (h > boxH) { h = boxH; w = boxH * aspect; }
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

/** Screen point → 0..1 canvas coordinates, rounded to 4 decimals (keeps messages small). */
export function normPoint(px, py, rect) {
  const r = (v) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000;
  return [r((px - rect.x) / rect.w), r((py - rect.y) / rect.h)];
}

/** Flat [x,y,x,y,...] list of points, as sent over the relay. */
export function flatten(points) {
  const out = [];
  for (const [x, y] of points) out.push(x, y);
  return out;
}

export function unflatten(flat) {
  const out = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}

/**
 * Viewer URL for a session; `base` is the app folder URL ending in "/".
 * extra: { local: bool, since: ms (first cast time, for the uptime counter), r: reconnect count }
 */
export function viewerUrl(base, sessionId, extra = {}) {
  let url = `${base}viewer.html?s=${encodeURIComponent(sessionId)}`;
  if (extra.local) url += "&local";
  if (extra.since) url += `&since=${Math.floor(extra.since)}`;
  if (extra.r) url += `&r=${extra.r}`;
  if (extra.awake) url += "&awake";
  return url;
}

/**
 * Message DashCast expects. force=false: our page loads inside DashCast's iframe.
 * force=true: DashCast navigates the whole TV page to ours, so our page can start
 * Google's receiver code itself (with the idle timeout switched off).
 */
export function dashcastMessage(url, force = false) {
  return { url, force: !!force, reload: false, reload_time: 0 };
}

/** Countdown text "m:ss" for the next timed reconnect. */
export function mmss(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
