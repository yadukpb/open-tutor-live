import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceIntent } from "../apps/web/src/voicePolicy";

test("silence and punctuation never create a learner turn", () => {
  for (const text of ["", "  ", "...", "?!"]) {
    assert.equal(voiceIntent(text, false), "ignore");
    assert.equal(voiceIntent(text, true), "ignore");
  }
});
test("brief acknowledgments do not interrupt active output", () => {
  for (const text of ["uh huh", "okay", "I see", "hmm", "go on"])
    assert.equal(voiceIntent(text, true), "ignore");
  assert.equal(voiceIntent("yes", false), "input");
  assert.equal(voiceIntent("right", true), "input");
  assert.equal(voiceIntent("yes", true), "input");
  assert.equal(voiceIntent("right fraction", true), "input");
  assert.equal(voiceIntent("wait why is it larger", true), "input");
});
test("single-word stop commands work without waiting for a second word", () => {
  for (const text of ["Stop!", "wait", "pause", "cancel"])
    assert.equal(voiceIntent(text, true), "stop");
  assert.equal(voiceIntent("stop using circles", true), "input");
});
