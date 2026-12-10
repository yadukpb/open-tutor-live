import { test } from "node:test";
import assert from "node:assert/strict";
import { SerialInference } from "../apps/web/src/serialInference";

test("cancelled waiters exit promptly without letting the next inference overtake cleanup", async () => {
  const gate = new SerialInference();
  const first = await gate.acquire(new AbortController().signal);
  const cancelled = new AbortController();
  const waiting = gate.acquire(cancelled.signal);
  cancelled.abort();
  await assert.rejects(waiting);
  let started = false;
  const next = gate.acquire(new AbortController().signal).then(release => { started = true; return release; });
  await Promise.resolve();
  assert.equal(started, false);
  first();
  (await next)();
  assert.equal(started, true);
});

test("an already aborted request never takes the engine slot", async () => {
  const gate = new SerialInference();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(gate.acquire(controller.signal));
  const release = await gate.acquire(new AbortController().signal);
  release();
});
