// Gallery (round 8): the list of finished drawings kept on the tablet (setup.gallery, localStorage).
// The drawings themselves stay in the session's canvases until "clear gallery". Pure, unit tested.
export const MAX_GALLERY = 300;

/** Add finished turns' drawings; only the newest MAX_GALLERY are kept. */
export function addEntries(list, entries) {
  const out = [...(list || []), ...entries];
  return out.slice(Math.max(0, out.length - MAX_GALLERY));
}

/** Entries grouped by game (rid), newest game first; drawings in the order they were drawn. */
export function byGame(list) {
  const games = new Map();
  for (const e of list || []) {
    if (!games.has(e.rid)) games.set(e.rid, { rid: e.rid, at: e.at || 0, items: [] });
    const g = games.get(e.rid);
    g.items.push(e);
    g.at = Math.max(g.at, e.at || 0);
  }
  return [...games.values()].sort((a, b) => b.at - a.at);
}

/** Link the QR code opens on a phone: the clip page makes the fast-forward video there. */
export function clipUrl(base, sid, e) {
  const u = new URL("clip.html", base);
  u.searchParams.set("s", sid);
  u.searchParams.set("c", e.cv);
  if (e.w) u.searchParams.set("w", e.w);
  if (e.player) u.searchParams.set("p", e.player);
  return u.href;
}
