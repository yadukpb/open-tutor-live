import { test } from "node:test";
import assert from "node:assert/strict";
import { AudioRing, PcmResampler } from "../apps/web/src/audioPcm";

test("resampling keeps the same phase across arbitrary capture chunk boundaries", () => {
  const source = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 50));
  for (const rate of [48000, 44100, 16000]) {
    const once = new PcmResampler(rate).push(source);
    const streamed = new PcmResampler(rate);
    const samples: number[] = [];
    for (let i = 0; i < source.length; i += 137) samples.push(...streamed.push(source.subarray(i, i + 137)));
    assert.equal(samples.length, once.length);
    for (let i = 0; i < samples.length; i++) assert.ok(Math.abs(samples[i] - once[i]) < 1e-5);
  }
});
test("audio ring retains only the bounded recent window in time order", () => {
  const ring = new AudioRing(1, 4);
  ring.push(new Float32Array([1, 2, 3]));
  assert.deepEqual([...ring.snapshot()], [1, 2, 3]);
  ring.push(new Float32Array([4, 5, 6]));
  assert.deepEqual([...ring.snapshot()], [3, 4, 5, 6]);
  ring.clear(); assert.equal(ring.snapshot().length, 0);
});
