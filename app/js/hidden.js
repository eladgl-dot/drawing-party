// Words the owner took out on this device (⚙️ → מתקדם → 📚 כל המילים, tap a word). Kept in localStorage only:
// each tablet has its own list; the shared word bank (data/words.json) is not changed.
const KEY = "dp.hiddenWords";

export function hiddenWords() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return new Set(Array.isArray(a) ? a : []); }
  catch { return new Set(); }
}
function save(set) { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch {} }

/** Hide the word if shown, show it if hidden. Returns true when the word is now hidden. */
export function toggleHidden(word) {
  const set = hiddenWords(), now = !set.has(word);
  if (now) set.add(word); else set.delete(word);
  save(set);
  return now;
}
export function showAllWords() { save(new Set()); }

/** The bank without this device's hidden words. */
export function visibleBank(bank, set = hiddenWords()) {
  return set.size ? bank.filter((x) => !set.has(x.w)) : bank;
}

/**
 * The words a turn of this level may use. Every word of the level hidden → all of them come back for the game
 * (a level must never get stuck), and allHidden tells the tablet to say so.
 */
export function wordPool(bank, age, set = hiddenWords()) {
  const pool = visibleBank(bank, set);
  const allHidden = !pool.some((x) => x.age === age) && bank.some((x) => x.age === age);
  return { pool: allHidden ? bank : pool, allHidden };
}

/** Levels whose words are all hidden (the viewer warns about them). */
export function emptyLevels(bank, ages, set = hiddenWords()) {
  return ages.filter((a) => bank.some((x) => x.age === a) && bank.every((x) => x.age !== a || set.has(x.w)));
}
