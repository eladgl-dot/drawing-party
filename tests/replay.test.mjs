import { test } from "node:test";
import assert from "node:assert/strict";
import { replaySteps, stepsDue } from "../app/js/replay.js";

test("replay steps: every point of a stroke is its own step; other ops are one step", () => {
  const ops = [
    { type: "start", id: "a", tool: "brush", c: "#000", w: 0.01 },
    { type: "pts", id: "a", p: [0.1, 0.1, 0.2, 0.2, 0.3, 0.3] },
    { type: "pts", id: "a", p: [0.4, 0.4] },
    { type: "shape", id: "b", shape: "rect", c: "#f00", w: 0.01, a: [0, 0, 1, 1] },
    { type: "undo", target: "b" },
  ];
  const s = replaySteps(ops);
  assert.equal(s.length, 1 + 3 + 1 + 1 + 1);
  assert.deepEqual(s[1], { type: "pts", id: "a", p: [0.1, 0.1] });
  assert.deepEqual(s[4], { type: "pts", id: "a", p: [0.4, 0.4] });
  assert.equal(s[5].type, "shape");
  assert.deepEqual(replaySteps([]), []);
});

test("steps due: spread evenly over the replay time", () => {
  assert.equal(stepsDue(100, 0, 5000), 0);
  assert.equal(stepsDue(100, 2500, 5000), 50);
  assert.equal(stepsDue(100, 5000, 5000), 100);
  assert.equal(stepsDue(100, 9000, 5000), 100);
  assert.equal(stepsDue(3, 1, 5000), 1, "the first step shows at once");
  assert.equal(stepsDue(0, 1000, 5000), 0);
});
