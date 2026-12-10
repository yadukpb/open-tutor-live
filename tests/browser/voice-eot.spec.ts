import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { cpus } from "node:os";

test("real ASR end-of-turn diagnostic on attributed human speech", async ({ page, browser }, testInfo) => {
  test.skip(!process.env.VOICE_AUDIO_FIXTURE || !process.env.VOICE_EOT_TEST, "Opt-in human-speech replay");
  test.setTimeout(300000);
  const path = process.env.VOICE_AUDIO_FIXTURE!;
  const manifest = JSON.parse(await readFile(path.replace(/\.wav$/, ".json"), "utf8"));
  test.setTimeout(200000 + manifest.duration_ms);
  expect(manifest.mode).toBe("eot");
  expect(createHash("sha256").update(await readFile(path)).digest("hex")).toBe(manifest.sha256);
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      const stream = await original(constraints);
      (window as any).captureAt = performance.now();
      return stream;
    };
  });
  await page.goto("/?voiceEval");
  await page.getByRole("button", { name: "Start live talk" }).click();
  await page.getByRole("button", { name: "Use browser microphone" }).click();
  await expect(page.getByRole("button", { name: "End live talk" })).toBeVisible({ timeout: 180000 });
  await expect.poll(() => page.evaluate(() => performance.now() - (window as any).captureAt),
    { timeout: manifest.duration_ms + 5000, intervals: [500] }).toBeGreaterThan(manifest.duration_ms - 1000);
  const evidence = await page.evaluate(() => ({ captureAt: (window as any).captureAt, trace: window.__voiceEvaluation?.snapshot() }));
  const results = manifest.clips.map((clip: any) => {
    const eot = clip.silence_spans.find((s: any) => s.label === "eot");
    const events = evidence.trace?.events.filter(e => {
      const at = e.at - evidence.captureAt;
      return at >= clip.audio_start_ms && at < clip.window_end_ms;
    }) ?? [];
    const commits = events.filter(e => e.type === "input.committed").map(e => e.at - evidence.captureAt);
    const playback = events.filter(e => e.type === "playback.start_callback").map(e => e.at - evidence.captureAt);
    const after = eot ? commits.find(at => at >= eot.start_ms) : undefined;
    return { id: clip.id, annotated_eot_ms: eot?.start_ms ?? null,
      commits_ms: commits, playback_callbacks_ms: playback,
      premature_commits: eot ? commits.filter(at => at < eot.start_ms).length : null,
      premature_playback_callbacks: eot ? playback.filter(at => at < eot.start_ms).length : null,
      estimated_eot_to_commit_ms: after !== undefined ? after - eot.start_ms : null,
      missing_final_commit: eot ? after === undefined : null };
  });
  const report = { measurement_method: "human_audio_fake_capture_callbacks", production_benchmark: false,
    browser: browser.version(), cpu: cpus()[0]?.model, manifest, evidence, results,
    caveats: ["No prior conversation context supplied; this tests our current ASR-driven router, not a semantic turn model", "Replay timing origin is approximate and uncalibrated", "Callbacks do not measure physical audible output", "Small development sample; no percentile or production pass", "Input contains human speech; trace contains timestamps only"] };
  const output = testInfo.outputPath("eot-report.json");
  await writeFile(output, JSON.stringify(report, null, 2));
  await testInfo.attach("eot-report", { path: output, contentType: "application/json" });
  await page.getByRole("button", { name: "End live talk" }).click();
  expect(evidence.trace?.truncated).toBe(false);
  expect(evidence.trace?.events.some(event => event.type === "capture.worker_started")).toBe(true);
  expect(evidence.trace?.events.some(event => event.type === "turn.model_ready")).toBe(true);
  expect(evidence.trace?.events.some(event => event.type === "turn.complete" || event.type === "turn.hold")).toBe(true);
  // Findings deliberately fail the diagnostic; don't hide early/missed turns.
  expect(results.every((r: any) => r.premature_commits === 0 && r.missing_final_commit === false)).toBe(true);
});
