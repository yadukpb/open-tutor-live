import { test } from "node:test";
import assert from "node:assert/strict";
import { SpeculativeReply } from "../apps/web/src/speculativeReply";

test("private buffered output can be consumed only after explicit acceptance", async () => {
  const draft = new SpeculativeReply("snapshot", async function* () { yield "First "; yield "sentence."; });
  await Promise.resolve();
  let result = "";
  for await (const text of draft.consume(new AbortController().signal)) result += text;
  assert.equal(result, "First sentence.");
});
test("continued speech cancels upstream work and prevents buffered output from escaping", async () => {
  let signal: AbortSignal | undefined;
  const draft = new SpeculativeReply("old", async function* (abort) { signal = abort; yield "Unconfirmed"; });
  await Promise.resolve(); draft.cancel();
  const output: string[] = [];
  for await (const text of draft.consume(new AbortController().signal)) output.push(text);
  assert.equal(signal?.aborted, true);
  assert.deepEqual(output, []);
});
test("aborting a consumer wakes it even while the source is blocked", async () => {
  let unblock!: () => void;
  const draft = new SpeculativeReply("active", async function* () { await new Promise<void>(resolve => { unblock = resolve; }); yield "late"; });
  const controller = new AbortController();
  const waiting = draft.consume(controller.signal).next();
  controller.abort();
  assert.equal((await waiting).done, true); unblock();
});
