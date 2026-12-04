// Round 12 review page: docs/mockups/2026-12-04-word-review-r12.html – exactly what changed in the word bank:
//   1. the new simple words of every level (the "Round 12 additions" block at the end of tools/words/<level>.txt)
//   2. the words moved to "קשה ממש" (tools/words/vhard.txt), each with the level it came from.
// Tap a word to mark it: a new word → "remove"; a moved word → "give it back". "Copy" gives the list to send back.
// Usage: node tools/make_word_review_r12.mjs   (after node tools/build_words.mjs)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseList } from "./build_words.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LEVELS = [["k", "גן"], ["g12", "א׳–ב׳"], ["g36", "ג׳–ו׳"], ["teen", "נוער"], ["adult", "מבוגרים"]];
const read = (id) => readFileSync(join(ROOT, "tools/words", id + ".txt"), "utf8");
const bank = JSON.parse(readFileSync(join(ROOT, "app/data/words.json"), "utf8")).words;

// 1. new words: everything after the "# Round 12 additions" line
const added = LEVELS.map(([id, label]) => {
  const text = read(id), at = text.indexOf("# Round 12 additions");
  const words = at < 0 ? [] : parseList(text.slice(at)).words;
  return { id, label, words, total: bank.filter((x) => x.age === id).length };
});
// 2. moved words: each vhard word with the youngest level it was listed in before
const before = new Map();
for (const [id, label] of LEVELS) for (const x of parseList(read(id)).words) if (!before.has(x.w)) before.set(x.w, label);
const moved = parseList(read("vhard")).words.map((x) => ({ ...x, from: before.get(x.w) || "חדש" }));

const out = join(ROOT, "docs/mockups/2026-12-04-word-review-r12.html");
writeFileSync(out, `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>בדיקת מילים – סבב 12</title>
<style>
  body{margin:0;font-family:Rubik,"Segoe UI",system-ui,sans-serif;background:#141526;color:#eceaff;padding:20px 24px 120px}
  h1{margin:0 0 4px;font-size:30px} h2{font-size:24px;margin:26px 0 8px} p{color:#a3a6c8;font-size:18px;margin:0 0 14px;line-height:1.5}
  .lvl{background:#1e2036;border:2px solid #2f3252;border-radius:16px;padding:12px 14px;margin-bottom:14px}
  .lvl h3{margin:0 0 10px;font-size:21px} .lvl h3 small{color:#a3a6c8;font-weight:400;font-size:15px;margin-inline-start:8px}
  .words{display:flex;flex-wrap:wrap;gap:8px}
  .w{border-radius:10px;padding:6px 12px;font-size:20px;background:#2a2c48;border:2px solid transparent;cursor:pointer;user-select:none}
  .w i{font-style:normal;font-size:13px;color:#a3a6c8;margin-inline-start:6px}
  .w.bad{background:#3a1d28;border-color:#ff5a5f;color:#ff9aa0;text-decoration:line-through}
  .w.back{background:#1d3a2a;border-color:#22b573;color:#8ff0b8}
  .out{position:fixed;bottom:0;left:0;right:0;background:#0d0e1c;border-top:2px solid #2f3252;padding:12px 24px;display:flex;gap:12px;align-items:center}
  .out span{flex:1;color:#a3a6c8;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  button{font:inherit;font-size:18px;border-radius:12px;border:2px solid #2f3252;background:#1e2036;color:#eceaff;padding:8px 16px;cursor:pointer}
</style>
</head>
<body>
<h1>📚 בדיקת מילים – סבב 12</h1>
<p>כאן רק מה שהשתנה. <b>מילים חדשות</b>: לחצו על מילה שלא מתאימה – היא תסומן באדום ותוסר.
  <b>מילים שעברו ל"קשה ממש"</b>: לחצו על מילה שדווקא קלה – היא תסומן בירוק ותחזור לקבוצה שלה. בסוף "העתקה" ושלחו לי.</p>
<h2>✨ מילים פשוטות חדשות</h2>
<div id="added"></div>
<h2>🔥 עברו ל"קשה ממש" <small style="font-size:16px;color:#a3a6c8">(${moved.length} מילים)</small></h2>
<div id="moved"></div>
<div class="out"><span id="sum">לא סומנו מילים</span><button id="copy">📋 העתקה</button></div>
<script>
const ADDED = ${JSON.stringify(added)};
const MOVED = ${JSON.stringify(moved)};
const CATS = {animals:"חיות",food:"אוכל",objects:"חפצים",places:"מקומות",actions:"פעולות",jobs:"מקצועות",nature:"טבע",sports:"ספורט",transport:"תחבורה",body:"גוף האדם"};
const bad = new Map(), back = new Map();
function chip(x, note, set, cls) {
  const w = document.createElement("span"); w.className = "w";
  w.innerHTML = x.w + "<i>" + note + "</i>";
  w.onclick = () => { if (set.has(x.w)) set.delete(x.w); else set.set(x.w, x); w.classList.toggle(cls); sum(); };
  return w;
}
for (const l of ADDED) {
  const box = document.createElement("div"); box.className = "lvl";
  box.innerHTML = "<h3>" + l.label + "<small>" + l.words.length + " חדשות · " + l.total + " מילים בקבוצה עכשיו</small></h3><div class='words'></div>";
  for (const x of l.words) box.querySelector(".words").append(chip({ ...x, lvl: l.label }, CATS[x.cat], bad, "bad"));
  document.getElementById("added").append(box);
}
const groups = {};
for (const x of MOVED) (groups[x.from] ||= []).push(x);
for (const [from, list] of Object.entries(groups)) {
  const box = document.createElement("div"); box.className = "lvl";
  box.innerHTML = "<h3>מתוך " + from + "<small>" + list.length + " מילים</small></h3><div class='words'></div>";
  for (const x of list) box.querySelector(".words").append(chip(x, CATS[x.cat], back, "back"));
  document.getElementById("moved").append(box);
}
function sum() {
  const n = bad.size + back.size;
  document.getElementById("sum").textContent = n ? "להסיר: " + bad.size + " · להחזיר: " + back.size : "לא סומנו מילים";
}
document.getElementById("copy").onclick = async () => {
  const t = "להסיר (מילים חדשות):\\n" + ([...bad.values()].map((x) => x.lvl + ": " + x.w).join("\\n") || "(אין)") +
    "\\n\\nלהחזיר מ'קשה ממש':\\n" + ([...back.values()].map((x) => x.from + ": " + x.w).join("\\n") || "(אין)");
  try { await navigator.clipboard.writeText(t); document.getElementById("copy").textContent = "✔ הועתק"; }
  catch { prompt("העתיקו את הטקסט:", t); }
};
</script>
</body>
</html>
`);
console.log("wrote", out, "– new:", added.map((l) => l.id + " " + l.words.length).join(", "), "– moved:", moved.length);
