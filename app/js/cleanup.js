// Round 14 (owner 1B): when the tablet app starts, it deletes its own drawings older than a month from Firebase,
// so the free database never fills up. A game's canvas id is `${rid}t${turn}w${word}`, where rid is the game's
// start time in base 36 (play.js), so the age is read from the id alone: no download of the drawings.
export const MONTH_MS = 30 * 86400e3;

/** Start time (ms) of the game a canvas belongs to, or null for other canvases ("free", junk). */
export function canvasTime(id) {
  const m = /^([a-z0-9]+)t\d+w\d+$/.exec(String(id || ""));   // greedy: the last "t<n>w<n>" is the turn + word
  if (!m) return null;
  const ms = parseInt(m[1], 36);
  return Number.isFinite(ms) && ms > 1.5e12 ? ms : null;        // after 2017: a real Date.now(), not a short word
}

/** Canvas ids from games that started more than `maxAge` ms before `now`. */
export function oldCanvases(ids, now, maxAge = MONTH_MS) {
  return ids.filter((id) => { const t = canvasTime(id); return t !== null && now - t > maxAge; });
}

/** The tablet's gallery list without the entries whose drawings were deleted. */
export function pruneGallery(list, now, maxAge = MONTH_MS) {
  return (list || []).filter((g) => !(g.at && now - g.at > maxAge));
}
