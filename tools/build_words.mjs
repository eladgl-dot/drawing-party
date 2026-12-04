// Builds app/data/words.json from the word lists in tools/words/<age>.txt (Phase 5).
// List format: a "# <category id>" line, then words separated by commas (any number of lines).
// Lines starting with "# " followed by a non-category word are comments.
// Duplicates: inside one age group they are dropped; across age groups the word stays only in the
// youngest group (a player of any age never gets the same word twice in a session anyway).
// Usage: node tools/build_words.mjs            → writes the file and prints counts
//        node tools/build_words.mjs --check    → only prints counts and problems
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AGES = ["k", "g12", "g36", "teen", "adult", "vhard"];   // vhard = "קשה ממש" (round 12)
const CATS = ["animals", "food", "objects", "places", "actions", "jobs", "nature", "sports", "transport", "body"];

/** Same spelling everywhere: one Hebrew geresh, single spaces, no stray marks. */
export function normalizeWord(w) {
  return w.replace(/['’`´]/g, "׳").replace(/["”“]/g, "״").replace(/\s+/g, " ").trim();
}

/** Parse one list file into [{w, cat}] plus problems found. */
export function parseList(text) {
  const out = [], problems = [];
  let cat = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const id = line.slice(1).trim();
      if (CATS.includes(id)) cat = id;
      continue;
    }
    if (!cat) { problems.push("words before any category: " + line.slice(0, 30)); continue; }
    for (const part of line.split(",")) {
      const w = normalizeWord(part);
      if (!w) continue;
      if (w.length > 22) problems.push("too long: " + w);
      if (/[a-zA-Z0-9]/.test(w)) problems.push("not Hebrew: " + w);
      out.push({ w, cat });
    }
  }
  return { words: out, problems };
}

export function buildBank(lists) {
  const seen = new Map(), words = [], dropped = [];
  // Round 12 (owner 1A): a word in the "קשה ממש" list leaves its old list (vhard wins over "youngest wins").
  const veryHard = new Set((lists.vhard || []).map((x) => x.w));
  for (const age of AGES) {
    for (const x of lists[age] || []) {
      if (age !== "vhard" && veryHard.has(x.w)) continue;
      if (seen.has(x.w)) { dropped.push(`${x.w} (${age}, already in ${seen.get(x.w)})`); continue; }
      seen.set(x.w, age);
      words.push({ w: x.w, age, cat: x.cat });
    }
  }
  return { words, dropped };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const lists = {}, problems = [];
  for (const age of AGES) {
    const f = join(ROOT, "tools", "words", age + ".txt");
    if (!existsSync(f)) { problems.push("missing " + f); continue; }
    const r = parseList(readFileSync(f, "utf8"));
    lists[age] = r.words;
    problems.push(...r.problems.map((p) => `${age}: ${p}`));
  }
  const { words, dropped } = buildBank(lists);
  for (const age of AGES) {
    const mine = words.filter((x) => x.age === age);
    const per = CATS.map((c) => `${c} ${mine.filter((x) => x.cat === c).length}`).join(", ");
    console.log(`${age.padEnd(5)} ${String(mine.length).padStart(4)}  (${per})`);
  }
  console.log("total", words.length);
  if (dropped.length) console.log(`\nduplicates dropped (${dropped.length}):\n  ` + dropped.join("\n  "));
  if (problems.length) console.log("\nproblems:\n  " + problems.join("\n  "));
  if (!process.argv.includes("--check")) {
    const body = AGES.map((age) => words.filter((x) => x.age === age).map((x) => JSON.stringify(x)).join(",\n    ")).join(",\n\n    ");
    writeFileSync(join(ROOT, "app", "data", "words.json"),
      `{\n  "note": "Built by tools/build_words.mjs from tools/words/*.txt – edit those lists, not this file.",\n  "words": [\n    ${body}\n  ]\n}\n`);
    console.log("\nwrote app/data/words.json");
  }
}
