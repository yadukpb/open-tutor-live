import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compare,
  GenerationGate,
  hint,
  newLesson,
  next,
  parseAnswer,
  problems,
  restore,
  submit,
} from "../apps/web/src/engine";

test("exact comparisons handle equivalence, zero, and misleading denominators", () => {
  assert.equal(compare([2, 3], [3, 4]), "right");
  assert.equal(compare([1, 2], [2, 4]), "equal");
  assert.equal(compare([0, 2], [0, 3]), "equal");
  assert.equal(compare([2, 6], [2, 3]), "right");
  assert.throws(() => compare([1, 0], [1, 2]));
  assert.throws(() => compare([1.5, 2], [1, 2]));
  assert.throws(() => compare([3, 2], [1, 2]));
});
test("wrong answers preserve question, reveal progressive hints, and cannot advance", () => {
  const result = submit(newLesson(), "left");
  assert.equal(result.correct, false);
  assert.equal(result.lesson.index, 0);
  assert.equal(result.lesson.hints[0], 1);
  assert.equal(next(result.lesson), result.lesson);
  let l = result.lesson;
  for (let i = 0; i < 8; i++) l = hint(l).lesson;
  assert.equal(l.hints[0], 3);
});
test("correct submissions count once and explicit next completes all questions", () => {
  let l = newLesson();
  for (const p of problems) {
    const result = submit(l, compare(p.left, p.right));
    assert.equal(result.correct, true);
    const duplicate = submit(result.lesson, "equal");
    assert.equal(duplicate.lesson, result.lesson);
    l = next(result.lesson);
  }
  assert.equal(l.ended, true);
  assert.equal(l.solved.length, problems.length);
  assert.equal(l.attempts.length, problems.length);
});
test("restore validates snapshot, tampered grading, unknown content, and impossible credit", () => {
  const l = submit(newLesson(), "right").lesson;
  assert.deepEqual(restore(JSON.stringify(l)), l);
  assert.equal(restore("{"), null);
  assert.equal(restore(JSON.stringify({ ...l, index: 99 })), null);
  assert.equal(restore(JSON.stringify({ ...l, attempts: [] })), null);
  assert.equal(restore(JSON.stringify({ ...l, solved: ["unknown"] })), null);
  assert.equal(
    restore(
      JSON.stringify({
        ...l,
        attempts: [{ ...l.attempts[0], correct: false }],
      }),
    ),
    null,
  );
  assert.equal(
    restore(JSON.stringify({ ...l, hints: [-1, 0, 0, 0, 0] })),
    null,
  );
});
test("only unambiguous answers are accepted", () => {
  assert.equal(parseAnswer("The right one!"), "right");
  assert.equal(parseAnswer("they are equal"), "equal");
  assert.equal(parseAnswer("I am not sure if left or right"), undefined);
});
test("generation gate rejects stale, duplicate and wrong-scene presentation events", () => {
  const gate = new GenerationGate();
  assert.equal(
    gate.accept({ generation: 0, sequence: 1, sceneVersion: 4 }, 4),
    true,
  );
  assert.equal(
    gate.accept({ generation: 0, sequence: 1, sceneVersion: 4 }, 4),
    false,
  );
  gate.interrupt();
  assert.equal(
    gate.accept({ generation: 0, sequence: 2, sceneVersion: 4 }, 4),
    false,
  );
  assert.equal(
    gate.accept({ generation: 1, sequence: 0, sceneVersion: 3 }, 4),
    false,
  );
  assert.equal(
    gate.accept({ generation: 1, sequence: 0, sceneVersion: 4 }, 4),
    true,
  );
});
