// Gallery screen on the tablet (round 8, owner 37A/38A/42A): every finished drawing, grouped by game, newest first.
// Tap a drawing → big view with a fast replay and a QR code for the phone video. "Clear gallery" is its own button.
import { byGame, clipUrl } from "./gallery.js";
import { createBoard } from "./board.js";
import { replaySteps, stepsDue } from "./replay.js";
import { qrCanvas } from "./qr.js";
import { ask } from "./dialog.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iso = (x) => "⁦" + x + "⁩";
const REPLAY_MS = 4000;

/** Opens the gallery over the page. getList() → entries; clear() empties it (drawings and list); focusRid: open on that game. */
export function openGallery({ getList, clear, relay, sid, base, focusRid = null, toast = () => {}, onTv = null }) {
  document.getElementById("galUi")?.remove();
  const ui = Object.assign(document.createElement("div"), { id: "galUi", className: "gal" });
  ui.setAttribute("dir", "rtl");
  document.body.append(ui);
  const cache = new Map();                         // cv → ops
  const load = (cv) => {
    if (!cache.has(cv)) cache.set(cv, relay.loadCanvas(cv).catch(() => []));
    return cache.get(cv);
  };
  let alive = true, stopBig = () => {};
  const close = () => { alive = false; stopBig(); ui.remove(); };

  function grid() {
    const list = getList();
    const games = byGame(list);
    const when = (at) => new Date(at).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
    ui.innerHTML = `<div class="galhead"><b>🖼️ גלריה · ${iso(list.length)} ציורים</b><span class="sp"></span>
        <button class="btn2" id="galClear">🗑️ ניקוי גלריה</button><button class="btn2" id="galClose" title="סגירה">✕</button></div>
      <div class="galbody">${games.length ? games.map((g) => `
        <h3 ${g.rid === focusRid ? 'id="galFocus"' : ""}>משחק ${iso(when(g.at))} <small>${iso(g.items.length)} ציורים</small></h3>
        <div class="galgrid">${g.items.map((e) => `
          <button class="galcard" data-cv="${esc(e.cv)}"><canvas width="320" height="180"></canvas>
            <span class="gw">${e.gold ? "⭐ " : ""}<bdi>${esc(e.w)}</bdi> <i class="${e.ok ? "yes" : "no"}">${e.ok ? "✔" : "✖"}</i></span>
            <span class="gp"><i class="dot" style="background:${esc(e.color)}"></i><bdi>${esc(e.player)}</bdi></span></button>`).join("")}</div>`).join("")
        : `<div class="galempty">עוד אין ציורים. אחרי כל תור הציור נשמר כאן.</div>`}</div>`;
    ui.querySelector("#galClose").onclick = close;
    ui.querySelector("#galClear").onclick = () => ask("למחוק את כל הציורים מהגלריה?", { yes: "🗑️ כן, למחוק", icon: "🖼️" }).then(async (y) => {
      if (!y) return;
      try { await clear(); } catch { toast("⚠️ לא הצלחנו לנקות – בדקו את האינטרנט ונסו שוב"); return; }
      toast("✔ הגלריה נוקתה");
      grid();
    });
    ui.querySelector(".galbody").onclick = (e) => {
      const card = e.target.closest("[data-cv]");
      if (card) big(card.dataset.cv);
    };
    ui.querySelector("#galFocus")?.scrollIntoView({ block: "start" });
    thumbs();
  }

  // thumbnails one at a time with one hidden board (each board holds a full-size picture in memory)
  async function thumbs() {
    const tmp = createBoard(document.createElement("canvas"), { wipeMs: 0 });
    for (const card of ui.querySelectorAll(".galcard")) {
      if (!alive) return;
      const ops = await load(card.dataset.cv);
      if (!alive || !card.isConnected) return;
      tmp.load(ops);
      tmp.snapshot(card.querySelector("canvas"));
      if (!ops.length) card.classList.add("blank");
    }
  }

  function big(cv) {
    const list = byGame(getList()).flatMap((g) => g.items), i = list.findIndex((x) => x.cv === cv), e = list[i];   // the grid's order
    if (!e) return;
    stopBig();
    const box = Object.assign(document.createElement("div"), { className: "galbig" });
    box.innerHTML = `<div class="gbcv"><canvas></canvas></div>
      <div class="gbside"><b class="gbw">${e.gold ? "⭐ " : ""}<bdi>${esc(e.w)}</bdi></b>
        <span><i class="dot" style="background:${esc(e.color)}"></i><bdi>${esc(e.player)}</bdi> · <bdi>${esc(e.team)}</bdi></span>
        <span class="${e.ok ? "yes" : "no"}">${e.ok ? "✔ ניחשו" : "✖ לא ניחשו"}</span>
        ${onTv ? `<span class="gbtv">📺 מוצג בטלוויזיה</span>` : `<div class="gbqr"></div><small>📲 סרקו בטלפון כדי לשמור סרטון של הציור</small>`}
        <div class="gbbtns"><button class="btn2" data-go="${i - 1}" ${i > 0 ? "" : "disabled"}>▶ הקודם</button>
          <button class="btn2" data-again>🔁 שוב</button>
          <button class="btn2" data-go="${i + 1}" ${i < list.length - 1 ? "" : "disabled"}>הבא ◀</button></div>
        <button class="btn2" data-back>✕ חזרה לגלריה</button></div>`;
    ui.append(box);
    if (onTv) onTv({ cv: e.cv, w: e.w, player: e.player, team: e.team, color: e.color, logo: e.logo || "", ok: !!e.ok, gold: !!e.gold });
    else box.querySelector(".gbqr").append(qrCanvas(clipUrl(base, sid, e), 240));
    const board = createBoard(box.querySelector("canvas"), { wipeMs: 250 });
    board.resize();
    let raf = 0, token = 0;
    const play = async () => {
      cancelAnimationFrame(raf);
      const my = ++token;
      const steps = replaySteps(await load(cv));
      if (!alive || !box.isConnected || my !== token) return;
      board.load([]);
      const t0 = performance.now();
      let applied = 0;
      const frame = () => {
        const due = stepsDue(steps.length, performance.now() - t0, REPLAY_MS);
        for (; applied < due; applied++) { try { board.apply(steps[applied]); } catch {} }
        if (applied < steps.length) raf = requestAnimationFrame(frame);
      };
      frame();
    };
    stopBig = () => { cancelAnimationFrame(raf); box.remove(); stopBig = () => {}; if (onTv) onTv(null); };
    box.onclick = (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      if (b.dataset.back != null) stopBig();
      else if (b.dataset.again != null) play();
      else if (b.dataset.go != null) { const n = list[Number(b.dataset.go)]; if (n) big(n.cv); }
    };
    play();
  }

  grid();
  return { close };
}
