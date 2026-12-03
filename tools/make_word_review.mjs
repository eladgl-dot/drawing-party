// Writes docs/mockups/2026-12-03-word-review.html: 50 random words per age group from app/data/words.json.
// Tap a word to mark it as bad; "copy" gives the list to send back. Works when opened straight from disk.
// Usage: node tools/make_word_review.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const bank = JSON.parse(readFileSync(join(ROOT, "app/data/words.json"), "utf8")).words;
const out = join(ROOT, "docs/mockups/2026-12-03-word-review.html");

writeFileSync(out, `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>בדיקת מאגר המילים</title>
<style>
  body{margin:0;font-family:Rubik,"Segoe UI",system-ui,sans-serif;background:#141526;color:#eceaff;padding:20px 24px 120px}
  h1{margin:0 0 4px;font-size:30px} p{color:#a3a6c8;font-size:18px;margin:0 0 14px;line-height:1.5}
  .bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:16px}
  button{font:inherit;font-size:18px;border-radius:12px;border:2px solid #2f3252;background:#1e2036;color:#eceaff;padding:8px 16px;cursor:pointer}
  button.on{background:#7b5cff;border-color:#7b5cff;color:#fff}
  .age{background:#1e2036;border:2px solid #2f3252;border-radius:16px;padding:12px 14px;margin-bottom:14px}
  .age h2{margin:0 0 10px;font-size:22px;display:flex;gap:10px;align-items:baseline} .age h2 small{color:#a3a6c8;font-weight:400;font-size:15px}
  .words{display:flex;flex-wrap:wrap;gap:8px}
  .w{border-radius:10px;padding:6px 12px;font-size:20px;background:#2a2c48;border:2px solid transparent;cursor:pointer;user-select:none}
  .w i{font-style:normal;font-size:13px;color:#a3a6c8;margin-inline-start:6px}
  .w.bad{background:#3a1d28;border-color:#ff5a5f;color:#ff9aa0;text-decoration:line-through}
  .out{position:fixed;bottom:0;left:0;right:0;background:#0d0e1c;border-top:2px solid #2f3252;padding:12px 24px;display:flex;gap:12px;align-items:center}
  .out span{flex:1;color:#a3a6c8;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
</head>
<body>
<h1>📚 בדיקת מאגר המילים (שלב 5)</h1>
<p>50 מילים אקראיות מכל קבוצת גיל (מתוך <b id="total"></b>). <b>לחצו על מילה שלא מתאימה</b> (קשה מדי, קלה מדי, אי אפשר לצייר, לא מתאימה לגיל) – היא תסומן באדום.
  בסוף לחצו "העתקה" ושלחו לי את הרשימה. "מדגם חדש" מביא 50 מילים אחרות.</p>
<div class="bar"><button id="again">🔀 מדגם חדש</button><button id="cat" class="on">הצג קטגוריה</button></div>
<div id="list"></div>
<div class="out"><span id="sum">לא סומנו מילים</span><button id="copy">📋 העתקה</button></div>
<script>
const BANK = ${JSON.stringify(bank)};
const AGES = [["k","גן"],["g12","א׳–ב׳"],["g36","ג׳–ו׳"],["teen","נוער"],["adult","מבוגרים"]];
const CATS = {animals:"חיות",food:"אוכל",objects:"חפצים",places:"מקומות",actions:"פעולות",jobs:"מקצועות",nature:"טבע",sports:"ספורט",transport:"תחבורה",body:"גוף האדם"};
const bad = new Map();
document.getElementById("total").textContent = BANK.length;
function sample(arr, n) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
function render() {
  const el = document.getElementById("list"); el.innerHTML = "";
  for (const [id, label] of AGES) {
    const all = BANK.filter((x) => x.age === id);
    const box = document.createElement("div"); box.className = "age";
    box.innerHTML = "<h2>" + label + " <small>" + all.length + " מילים במאגר</small></h2><div class='words'></div>";
    for (const x of sample(all, 50)) {
      const w = document.createElement("span"); w.className = "w" + (bad.has(x.w) ? " bad" : "");
      w.innerHTML = x.w + "<i>" + CATS[x.cat] + "</i>";
      w.onclick = () => { if (bad.has(x.w)) bad.delete(x.w); else bad.set(x.w, label); w.classList.toggle("bad"); sum(); };
      box.querySelector(".words").append(w);
    }
    el.append(box);
  }
}
function text() { return [...bad].map(([w, a]) => a + ": " + w).join("\\n"); }
function sum() { document.getElementById("sum").textContent = bad.size ? "סומנו " + bad.size + ": " + [...bad.keys()].join(", ") : "לא סומנו מילים"; }
document.getElementById("again").onclick = render;
document.getElementById("cat").onclick = (e) => { e.target.classList.toggle("on"); document.body.classList.toggle("nocat"); };
document.head.insertAdjacentHTML("beforeend", "<style>.nocat .w i{display:none}</style>");
document.getElementById("copy").onclick = async () => {
  const t = "מילים לא מתאימות:\\n" + (text() || "(אין)");
  try { await navigator.clipboard.writeText(t); document.getElementById("copy").textContent = "✔ הועתק"; }
  catch { prompt("העתיקו את הטקסט:", t); }
};
render();
</script>
</body>
</html>
`);
console.log("wrote", out);
