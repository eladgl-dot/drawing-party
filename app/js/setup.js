// Game setup: players, teams, options and settings. Pure (no DOM); every function returns a new
// setup object and never changes the one it was given. Unit tested in tests/setup.test.mjs.

export const MAX_PLAYERS = 20, MAX_TEAMS = 5, MIN_TEAMS = 2, MAX_NAME = 20;

export const AGES = [
  { id: "k", label: "גן" },
  { id: "g12", label: "א׳–ב׳" },
  { id: "g36", label: "ג׳–ו׳" },
  { id: "teen", label: "נוער" },
  { id: "adult", label: "מבוגרים" },
  { id: "vhard", label: "קשה ממש" },          // round 12: very hard words (tools/words/vhard.txt)
];
const AGE_IDS = AGES.map((a) => a.id);

/** Player icons (owner answers 15A/16A): 10 animals, each used by one player at most. */
export const PLAYER_ICONS = ["🐶", "🐱", "🦊", "🐸", "🐼", "🦁", "🐵", "🐰", "🐧", "🐢", "🐨", "🐯", "🦄", "🐙", "🦉", "🐝", "🐬", "🦖"];   // animals: players (round 9: +8)
/** What the game shows for a player: icon, name, or both. */
export const playerLabel = (p) => [p.icon, p.name].filter(Boolean).join(" ");
export const freeIcons = (s, exceptId = null) =>
  PLAYER_ICONS.filter((i) => !s.players.some((p) => p.icon === i && p.id !== exceptId));

export const TEAM_DEFS = [
  { id: "t1", name: "האדומים", color: "#ff5a5f", logo: "🔥" },
  { id: "t2", name: "הכחולים", color: "#2d9cff", logo: "🚀" },
  { id: "t3", name: "הירוקים", color: "#22b573", logo: "⚽" },
  { id: "t4", name: "הכתומים", color: "#ff9f1c", logo: "⚡" },
  { id: "t5", name: "הסגולים", color: "#9b84ff", logo: "👑" },
];
/** Team colours to choose from (owner round 8, idea 7): the team's name follows its colour. White text must read on each. */
export const TEAM_COLORS = [
  ...TEAM_DEFS.map(({ color, name }) => ({ color, name })),
  { color: "#ff6fb5", name: "הוורודים" },
  { color: "#14b8a6", name: "הטורקיזים" },
];
export const TEAM_LOGOS = ["🔥", "🚀", "⚽", "⚡", "👑", "🌈", "🍕", "🎸", "💎", "🌪️", "🎯", "🛸"];   // things, never animals: animals are player icons (round 9)

export const CATEGORIES = [
  { id: "animals", label: "חיות" }, { id: "food", label: "אוכל" }, { id: "objects", label: "חפצים" },
  { id: "places", label: "מקומות" }, { id: "actions", label: "פעולות" }, { id: "jobs", label: "מקצועות" },
  { id: "nature", label: "טבע" }, { id: "sports", label: "ספורט" }, { id: "transport", label: "תחבורה" },
  { id: "body", label: "גוף האדם" },
];

export const TWISTS = [
  { id: "oneLine", icon: "〰️", label: "קו אחד", desc: "קו אחד בלבד – אסור להרים את האצבע!" },
  { id: "rainbow", icon: "🌈", label: "מכחול קשת", desc: "הצבע והעובי משתנים לבד" },
  { id: "shrink", icon: "🔲", label: "דף מתכווץ", desc: "הדף הולך וקטן עד סוף הזמן" },
  { id: "upside", icon: "🙃", label: "הפוך", desc: "בטלוויזיה הציור מוצג הפוך" },
  { id: "blackout", icon: "🌑", label: "החשכה", desc: "המסך מחשיך כל שתי שניות" },
  { id: "shapesOnly", icon: "🔷", label: "רק צורות", desc: "רק עיגולים, מלבנים ומשולשים" },
  { id: "fading", icon: "👻", label: "דיו נעלם", desc: "הקווים נעלמים אחרי כמה שניות" },
  { id: "quake", icon: "🫨", label: "רעידת אדמה", desc: "הדף רועד כל הזמן" },
  { id: "spotlight", icon: "🔦", label: "זרקור", desc: "בטלוויזיה רואים רק את מה שבזרקור" },
  { id: "pixel", icon: "👾", label: "פיקסלים", desc: "הקווים יוצאים מקוביות" },
  { id: "gravity", icon: "🍎", label: "כוח משיכה", desc: "הקווים נופלים למטה" },
  { id: "wobbly", icon: "🌀", label: "קווים רועדים", desc: "כל קו יוצא גלי" },
  { id: "wiper", icon: "🧽", label: "מגב", desc: "כל כמה שניות מגב עובר ומורח את הציור" },
  { id: "cloudy", icon: "☁️", label: "יום מעונן", desc: "גשם מורח את הקווים ועננים מסתירים את הטאבלט" },
  { id: "puzzle", icon: "🧩", label: "פאזל", desc: "בטלוויזיה הציור מחולק לחלקים מעורבבים" },
  { id: "inkLimit", icon: "🖊️", label: "דיו מוגבל", desc: "הדיו נגמר – מרימים את האצבע ומחכים שיתמלא" },
  { id: "construction", icon: "🚧", label: "בעבודה", desc: "פועלים קטנים לוקחים חלקים מהקווים" },
  { id: "slippery", icon: "🧊", label: "דיו חלקלק", desc: "הקו ממשיך להחליק אחרי שמרימים את האצבע" },
];

export function defaultSetup() {
  return {
    v: 2,
    players: [],
    teams: TEAM_DEFS.slice(0, 2).map((t) => ({ ...t, players: [] })),
    mode: "single",            // "single" | "multi"
    wordsPerTurn: 3,           // multi-word mode, 1..10
    cycles: 2,                 // rounds of turns per run, 1..10
    crazy: false,
    settings: {
      timerOn: true,
      timer: { k: 90, g12: 75, g36: 60, teen: 60, adult: 45, vhard: 60 },   // seconds per age group
      categories: CATEGORIES.map((c) => c.id),
      showCategory: false,     // category hint on the TV
      twists: Object.fromEntries(TWISTS.map((t) => [t.id, true])),
      sounds: true,
      tvDark: true,            // TV dark by default (owner round 8; was light since round 2)
      zoom: true,
      debug: false,            // test info: ⚙️ pop-up on the drawing screen + TV test pills (owner answer 10A)
      hotCold: true,
      golden: true,            // one golden word (double points) per team per game (owner round 8)
    },
    usedWords: [],
    gallery: [],
  };
}

const clone = (s) => structuredClone(s);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));
const newPlayerId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const smallestTeam = (s) => s.teams.reduce((a, b) => (b.players.length < a.players.length ? b : a));

export const teamOf = (s, playerId) => s.teams.find((t) => t.players.includes(playerId));

/** A name, an icon, or both. Returns {ok:true, setup} or
 *  {ok:false, error:"empty"|"long"|"duplicate"|"age"|"full"|"icon"|"iconTaken"}. */
export function addPlayer(s, name, age, icon = "") {
  name = String(name || "").trim().replace(/\s+/g, " ");
  icon = icon || "";
  if (!name && !icon) return { ok: false, error: "empty" };
  if (name.length > MAX_NAME) return { ok: false, error: "long" };
  if (icon && !PLAYER_ICONS.includes(icon)) return { ok: false, error: "icon" };
  if (!AGE_IDS.includes(age)) return { ok: false, error: "age" };
  if (s.players.length >= MAX_PLAYERS) return { ok: false, error: "full" };
  if (name && s.players.some((p) => p.name === name)) return { ok: false, error: "duplicate" };
  if (icon && s.players.some((p) => p.icon === icon)) return { ok: false, error: "iconTaken" };
  const n = clone(s), id = newPlayerId();
  n.players.push({ id, name, icon, age });
  smallestTeam(n).players.push(id);
  return { ok: true, setup: n };
}

export function removePlayer(s, id) {
  const n = clone(s);
  n.players = n.players.filter((p) => p.id !== id);
  for (const t of n.teams) t.players = t.players.filter((p) => p !== id);
  return n;
}

/** Change a player's icon ("" = none). Unchanged if taken, unknown, or it would leave a player with nothing. */
export function setIcon(s, id, icon) {
  const p = s.players.find((x) => x.id === id);
  if (!p) return s;
  if (icon && (!PLAYER_ICONS.includes(icon) || !freeIcons(s, id).includes(icon))) return s;
  if (!icon && !p.name) return s;
  const n = clone(s);
  n.players.find((x) => x.id === id).icon = icon;
  return n;
}

export function setAge(s, id, age) {
  if (!AGE_IDS.includes(age)) return s;
  const n = clone(s);
  const p = n.players.find((x) => x.id === id);
  if (p) p.age = age;
  return n;
}

export function cycleAge(s, id) {
  const p = s.players.find((x) => x.id === id);
  if (!p) return s;
  return setAge(s, id, AGE_IDS[(AGE_IDS.indexOf(p.age) + 1) % AGE_IDS.length]);
}

/** 2..5 teams. New teams start empty; players of removed teams go to the smallest remaining ones. */
export function setTeamCount(s, count) {
  count = clamp(count, MIN_TEAMS, MAX_TEAMS);
  const n = clone(s);
  if (count > n.teams.length) {
    for (const def of TEAM_DEFS) {
      if (n.teams.length >= count) break;
      if (n.teams.some((t) => t.id === def.id)) continue;
      const team = { ...def, players: [] };
      if (n.teams.some((t) => t.color === team.color)) {       // another team chose this colour: take a free one
        const free = TEAM_COLORS.find((c) => !n.teams.some((t) => t.color === c.color));
        if (free) Object.assign(team, free);
      }
      n.teams.push(team);
    }
  } else if (count < n.teams.length) {
    const removed = n.teams.splice(count);
    for (const t of removed) for (const p of t.players) smallestTeam(n).players.push(p);
  }
  return n;
}

/** Change a team's logo and/or colour. The name follows the colour (האדומים, הכחולים…).
 *  Unchanged when the logo is not in the list or another team already has the colour. */
export function setTeamLook(s, teamId, { logo, color } = {}) {
  const t = s.teams.find((x) => x.id === teamId);
  if (!t) return s;
  if (logo != null && !TEAM_LOGOS.includes(logo)) return s;
  const c = color != null ? TEAM_COLORS.find((x) => x.color === color) : null;
  if (color != null && (!c || s.teams.some((x) => x.id !== teamId && x.color === color))) return s;
  const n = clone(s), nt = n.teams.find((x) => x.id === teamId);
  if (logo != null) nt.logo = logo;
  if (c) { nt.color = c.color; nt.name = c.name; }
  return n;
}

export function movePlayer(s, playerId, teamId) {
  if (!s.teams.some((t) => t.id === teamId) || !s.players.some((p) => p.id === playerId)) return s;
  const n = clone(s);
  for (const t of n.teams) t.players = t.players.filter((p) => p !== playerId);
  n.teams.find((t) => t.id === teamId).players.push(playerId);
  return n;
}

export function moveToNextTeam(s, playerId) {
  const i = s.teams.findIndex((t) => t.players.includes(playerId));
  if (i < 0) return s;
  return movePlayer(s, playerId, s.teams[(i + 1) % s.teams.length].id);
}

/**
 * Balanced random teams: each age group (oldest first) is dealt so that every team gets
 * the same number from that group (±1), always to the smallest team among those, ties at random.
 * Keeps team sizes within 1 of each other.
 */
export function shuffleTeams(s, rand = Math.random) {
  const n = clone(s);
  for (const t of n.teams) t.players = [];
  const ageCount = n.teams.map(() => ({}));
  for (const age of [...AGE_IDS].reverse()) {
    const group = n.players.filter((p) => p.age === age);
    for (let i = group.length - 1; i > 0; i--) {         // Fisher–Yates
      const j = Math.floor(rand() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    for (const p of group) {
      const minAge = Math.min(...n.teams.map((_, k) => ageCount[k][age] || 0));
      let pool = n.teams.map((t, k) => k).filter((k) => (ageCount[k][age] || 0) === minAge);
      const minSize = Math.min(...pool.map((k) => n.teams[k].players.length));
      pool = pool.filter((k) => n.teams[k].players.length === minSize);
      const k = pool[Math.floor(rand() * pool.length)];
      n.teams[k].players.push(p.id);
      ageCount[k][age] = (ageCount[k][age] || 0) + 1;
    }
  }
  return n;
}

/** {ok:true} or {ok:false, reason:"few"}. One player is enough; teams nobody is in are left out of the game. */
export function canStart(s) {
  if (s.players.length < 1) return { ok: false, reason: "few" };
  return { ok: true };
}

/** The teams that play: those with at least one player. */
export const playingTeams = (s) => s.teams.filter((t) => t.players.length);

export function resetPlayers(s) {
  const n = clone(s);
  n.players = [];
  for (const t of n.teams) t.players = [];
  return n;
}

export function resetWords(s) {
  const n = clone(s);
  n.usedWords = [];
  return n;
}

/** Names, used words and the gallery. Game options and settings are kept. */
export function resetAll(s) {
  const n = resetWords(resetPlayers(s));
  n.gallery = [];
  return n;
}

/** Saved JSON → setup. Anything broken falls back to defaults; missing new settings are filled in. */
export function loadSetup(json) {
  const d = defaultSetup();
  let raw;
  try { raw = JSON.parse(json); } catch { return d; }
  if (!raw || typeof raw !== "object") return d;

  const s = d;
  const seen = new Set(), icons = new Set();
  s.players = (Array.isArray(raw.players) ? raw.players : [])
    .filter((p) => p && typeof p.id === "string" && AGE_IDS.includes(p.age))
    .map((p) => {
      let icon = PLAYER_ICONS.includes(p.icon) && !icons.has(p.icon) ? p.icon : "";
      if (icon) icons.add(icon);
      return { id: p.id, name: typeof p.name === "string" ? p.name.trim().slice(0, MAX_NAME) : "", icon, age: p.age };
    })
    .filter((p) => (p.name || p.icon) && !seen.has(p.id) && seen.add(p.id))
    .slice(0, MAX_PLAYERS);

  const ids = new Set(s.players.map((p) => p.id)), placed = new Set();
  const teams = (Array.isArray(raw.teams) ? raw.teams : [])
    .filter((t) => t && typeof t.id === "string")
    .slice(0, MAX_TEAMS)
    .map((t, i) => ({
      id: t.id,
      name: typeof t.name === "string" && t.name ? t.name : TEAM_DEFS[i].name,
      color: /^#([0-9a-f]{3}){1,2}$/i.test(t.color) ? t.color : TEAM_DEFS[i].color,
      logo: TEAM_LOGOS.includes(t.logo) ? t.logo : "",
      players: (Array.isArray(t.players) ? t.players : []).filter((p) => ids.has(p) && !placed.has(p) && placed.add(p)),
    }));
  for (const t of teams) if (!TEAM_LOGOS.includes(t.logo) || teams.some((o) => o !== t && o.logo === t.logo && teams.indexOf(o) < teams.indexOf(t))) {
    t.logo = TEAM_LOGOS.find((l) => !teams.some((o) => o.logo === l)) || t.logo;   // an old animal logo (or a repeat) → the first free one
  }
  if (teams.length >= MIN_TEAMS) s.teams = teams;
  for (const p of s.players) if (!placed.has(p.id)) smallestTeam(s).players.push(p.id);

  if (raw.mode === "single" || raw.mode === "multi") s.mode = raw.mode;
  if (raw.wordsPerTurn != null) s.wordsPerTurn = clamp(raw.wordsPerTurn, 1, 10);
  if (raw.cycles != null) s.cycles = clamp(raw.cycles, 1, 10);
  if (typeof raw.crazy === "boolean") s.crazy = raw.crazy;

  const rs = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
  for (const k of ["timerOn", "showCategory", "sounds", "tvDark", "zoom", "hotCold", "debug", "golden"]) {
    if (typeof rs[k] === "boolean") s.settings[k] = rs[k];
  }
  if (!(raw.v >= 2)) s.settings.tvDark = true;      // round 8: the TV turns dark once for setups saved before (light was only the old default)
  if (rs.timer && typeof rs.timer === "object") {
    for (const a of AGE_IDS) if (rs.timer[a] != null) s.settings.timer[a] = clamp(rs.timer[a], 10, 600);
  }
  if (Array.isArray(rs.categories)) {
    const valid = rs.categories.filter((c) => CATEGORIES.some((x) => x.id === c));
    if (valid.length) s.settings.categories = valid;
  }
  if (rs.twists && typeof rs.twists === "object") {
    for (const t of TWISTS) if (typeof rs.twists[t.id] === "boolean") s.settings.twists[t.id] = rs.twists[t.id];
  }
  if (Array.isArray(raw.usedWords)) s.usedWords = raw.usedWords.filter((w) => typeof w === "string");
  if (Array.isArray(raw.gallery)) s.gallery = raw.gallery.filter((g) => g && typeof g.cv === "string" && typeof g.rid === "string");
  return s;
}
