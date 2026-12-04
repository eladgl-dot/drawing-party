// Game rules: turn order, words, one turn, scores. Pure (no DOM); functions return new objects.
// Unit tested in tests/game.test.mjs.

/** One cycle = every player of the biggest team draws once; every team gets the same number of turns. */
export function turnsPerCycle(setup) {
  const max = Math.max(...setup.teams.map((t) => t.players.length));
  return max * setup.teams.length;
}

/** All turns of a run: teams alternate, players rotate inside their team across cycles. */
export function buildTurns(setup) {
  const max = Math.max(...setup.teams.map((t) => t.players.length));
  const turns = [];
  for (let k = 0; k < max * setup.cycles; k++) {
    for (const t of setup.teams) {
      turns.push({ teamId: t.id, playerId: t.players[k % t.players.length] });
    }
  }
  return turns;
}

export function newRun(setup) {
  return {
    turns: buildTurns(setup),
    index: 0,
    scores: Object.fromEntries(setup.teams.map((t) => [t.id, 0])),
    history: [],              // one entry per finished turn: {teamId, playerId, points, words}
  };
}

function shuffled(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick `count` different words for a drawer of age `age`.
 * Prefers unused words in the chosen categories; then any category; then used words again.
 * Returns {words:[{w, cat}], widened:"none"|"categories"|"reused"}.
 */
export function pickWords(bank, { age, categories, used = [], count = 1, rand = Math.random }) {
  const usedSet = new Set(used);
  const ofAge = bank.filter((x) => x.age === age);
  const tiers = [
    ["none", ofAge.filter((x) => categories.includes(x.cat) && !usedSet.has(x.w))],
    ["categories", ofAge.filter((x) => !usedSet.has(x.w))],
    ["reused", ofAge],
  ];
  const picked = [], seen = new Set();
  let widened = "none";
  for (const [level, pool] of tiers) {
    for (const x of shuffled(pool, rand)) {
      if (picked.length >= count) break;
      if (seen.has(x.w)) continue;
      seen.add(x.w);
      picked.push({ w: x.w, cat: x.cat });
      widened = level;
    }
    if (picked.length >= count) break;
  }
  return { words: picked, widened };
}

// ---------- one turn ----------
export function newTurn(words) {
  return { words: words.map((x) => ({ ...x, status: "pending" })), cur: 0 };
}

export const currentWord = (t) => t.words[t.cur];
/** A word is closed once guessed or given up (round 8): it never comes back in this turn. */
const closed = (x) => x.status === "guessed" || x.status === "gaveup";
export const turnDone = (t) => t.words.every(closed);

/** Index of the next (dir=+1) or previous (dir=-1) word that is still open, or -1. */
function nextOpen(t, dir) {
  const n = t.words.length;
  for (let step = 1; step < n; step++) {
    const i = (t.cur + dir * step + n * step) % n;
    if (!closed(t.words[i])) return i;
  }
  return -1;
}

export function guessed(t) {
  const n = structuredClone(t);
  n.words[n.cur].status = "guessed";
  const i = nextOpen(n, 1);
  if (i >= 0) n.cur = i;
  return n;
}

/** Give up the current word (owner round 8, 40A): it is missed and the next open word comes; the last one ends the turn. */
export function giveUp(t) {
  const n = structuredClone(t);
  n.words[n.cur].status = "gaveup";
  const i = nextOpen(n, 1);
  if (i >= 0) n.cur = i;
  return n;
}

export function skip(t) {
  const i = nextOpen(t, 1);
  if (i < 0) return t;
  const n = structuredClone(t);
  if (!closed(n.words[n.cur])) n.words[n.cur].status = "skipped";
  n.cur = i;
  return n;
}

export function back(t) {
  const i = nextOpen(t, -1);
  if (i < 0) return t;
  return { ...structuredClone(t), cur: i };
}

/** Time is up (or the turn was ended): anything not guessed is missed. A golden word counts double.
 *  hits = words guessed (for the cheer), points = what the team scores. */
export function finishTurn(t) {
  const words = t.words.map((x) => ({ ...x, status: x.status === "guessed" ? "guessed" : "missed" }));
  const won = words.filter((x) => x.status === "guessed");
  return { words, hits: won.length, points: won.reduce((a, x) => a + (x.gold ? 2 : 1), 0) };
}

/** Golden word (owner round 8): one turn per team gets a golden word, on a random turn of that team.
 *  Returns the turn indexes, one per team. */
export function goldenTurns(turns, rand = Math.random) {
  const byTeam = new Map();
  turns.forEach((t, i) => { if (!byTeam.has(t.teamId)) byTeam.set(t.teamId, []); byTeam.get(t.teamId).push(i); });
  return [...byTeam.values()].map((list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))]).sort((a, b) => a - b);
}

// ---------- run ----------
export function applyResult(run, result) {
  const turn = run.turns[run.index];
  const n = structuredClone(run);
  n.scores[turn.teamId] += result.points;
  n.history.push({ ...turn, points: result.points, words: result.words });
  n.index++;
  return n;
}

export const runOver = (run) => run.index >= run.turns.length;

/** {order:[{teamId, score}] best first, winners:[teamId...]} (several winners on a tie). */
export function standings(run) {
  const order = Object.entries(run.scores).map(([teamId, score]) => ({ teamId, score }))
    .sort((a, b) => b.score - a.score);
  const top = order.length ? order[0].score : 0;
  return { order, winners: order.filter((x) => x.score === top).map((x) => x.teamId) };
}

/** After a turn: cheer when every word was guessed (or the one word of a single-word turn), else the buzzer.
 *  `hits` = words guessed (a golden word scores 2 but is still one word). */
export const cheersFor = (hits, count) => hits > 0 && (hits === count || count === 1);

/** Turn length: the age group's seconds per word × words in the turn (60 s per word when unset),
 *  plus `bonus` seconds once per turn (Crazy Mode: +30 s for everyone, owner round 8). */
export const turnSeconds = (perWord, count, bonus = 0) => (perWord || 60) * Math.max(1, count || 1) + bonus;
