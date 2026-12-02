// Fast replay of a finished drawing (TV, between turns): the drawing's ops cut into small steps
// that are applied evenly over a few seconds. Unit tested in tests/replay.test.mjs.

/** Ops → steps: each point of a stroke becomes its own step, so lines grow smoothly. */
export function replaySteps(ops) {
  const out = [];
  for (const m of ops) {
    if (m.type === "pts" && Array.isArray(m.p) && m.p.length > 2) {
      for (let i = 0; i + 1 < m.p.length; i += 2) out.push({ type: "pts", id: m.id, p: [m.p[i], m.p[i + 1]] });
    } else out.push(m);
  }
  return out;
}

/** How many of n steps should be on screen `elapsed` ms into a replay that lasts `dur` ms. */
export function stepsDue(n, elapsed, dur) {
  if (n <= 0 || elapsed <= 0) return 0;
  return Math.min(n, Math.ceil((n * elapsed) / dur));
}
