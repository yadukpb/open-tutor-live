import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpus, platform, release } from "node:os";

test("real Moonshine recognizes a paced synthetic microphone fixture", async ({ page, browser }, testInfo) => {
  test.skip(!process.env.VOICE_AUDIO_FIXTURE, "Opt-in real model download and audio replay required");
  test.setTimeout(240000);
  const fixture = process.env.VOICE_AUDIO_FIXTURE!;
  const manifest = JSON.parse(await readFile(fixture.replace(/\.wav$/, ".json"), "utf8"));
  expect(createHash("sha256").update(await readFile(fixture)).digest("hex")).toBe(manifest.sha256);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      const stream = await original(constraints);
      (window as any).fixtureCaptureAt = performance.now();
      return stream;
    };
  });
  await page.goto("/?voiceEval");
  await page.getByRole("button", { name: "Start live talk" }).click();
  await page.getByRole("button", { name: "Use browser microphone" }).click();
  let failure: string | null = null;
  try {
    await expect(page.getByRole("button", { name: "End live talk" })).toBeVisible({ timeout: 180000 });
    await expect.poll(async () => page.evaluate(() => window.__voiceEvaluation?.snapshot().events.some(e => e.type === "input.committed")), { timeout: 25000 }).toBe(true);
    await expect.poll(async () => page.evaluate(() => window.__voiceEvaluation?.snapshot().events.some(e => e.type === "playback.start_callback")), { timeout: 15000 }).toBe(true);
    // Observe the trailing silence/noise before the 30-second fixture loops.
    await page.waitForTimeout(10000);
    expect(await page.evaluate(() => window.__voiceEvaluation?.snapshot().events.filter(e => e.type === "input.committed").length)).toBe(1);
    await expect(page.locator(".tutor-caption p")).toContainText("Which shaded part takes up more", { timeout: 5000 });
  } catch (error) {
    failure = String(error);
  }
  const evidence = await page.evaluate(() => ({
    captureAt: (window as any).fixtureCaptureAt ?? null,
    trace: window.__voiceEvaluation?.snapshot(),
    notice: document.querySelector(".voice-notice[role=status]")?.textContent,
    synthetic_fixture_recognition: document.querySelector(".voice-session-copy span")?.textContent,
  }));
  const first = evidence.trace?.events.find(e => e.type === "asr.partial");
  const committed = evidence.trace?.events.find(e => e.type === "input.committed");
  const playback = evidence.trace?.events.find(e => e.type === "playback.start_callback");
  const captureAt = evidence.captureAt;
  const report = {
    measurement_method: "synthetic_fixture_browser_callbacks", production_benchmark: false,
    commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    working_tree_dirty: Boolean(execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim()),
    browser: browser.version(), fixture: manifest, evidence, errors, failure,
    hardware: { cpu: cpus()[0]?.model, logical_cores: cpus().length, os: platform(), release: release() },
    models: { asr: "Moonshine Small Streaming", sdk: JSON.parse(await readFile("node_modules/@moonshine-ai/moonshine-wasm/package.json", "utf8")).version, qwen: "not loaded", speech: "browser synthesis or local eSpeak fallback" },
    estimated_capture_to_first_partial_ms: first && captureAt !== null ? first.at - captureAt : null,
    estimated_speech_end_to_commit_ms: committed && captureAt !== null ? committed.at - captureAt - manifest.speech_end_ms : null,
    commit_to_playback_callback_ms: playback && committed ? playback.at - committed.at : null,
    caveats: ["Fake capture file with synthetic voice; no physical mic, speaker, or acoustic echo path", "Capture resolution approximates file origin; replay/sample scheduling uncertainty is not calibrated", "Playback callback is not audible output", "Only lesson-rule reply; local Qwen is not loaded"],
  };
  const output = testInfo.outputPath("real-asr-report.json");
  await writeFile(output, JSON.stringify(report, null, 2));
  await testInfo.attach("real-asr-report", { path: output, contentType: "application/json" });
  if (failure) throw new Error(failure);
  expect(errors).toEqual([]);
});
