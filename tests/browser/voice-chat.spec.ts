import { expect, test } from "@playwright/test";

test("live voice stays audio only, ignores silence/backchannels, deduplicates finals and stops on barge-in", async ({ page }) => {
  const rendererRequests: string[] = [];
  page.on("request", req => {
    if (/\/api\/(reply-video|voice-chat-video)/.test(req.url())) rendererRequests.push(req.url());
  });
  await page.addInitScript(() => {
    const fixture = window as unknown as { utterances: SpeechSynthesisUtterance[]; cancellations: number };
    fixture.utterances = [];
    fixture.cancellations = 0;
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => [{}],
      cancel() { fixture.cancellations++; },
      speak(utterance: SpeechSynthesisUtterance) {
        fixture.utterances.push(utterance);
        utterance.onstart?.(new Event("start") as SpeechSynthesisEvent);
      },
    }});
  });
  await page.route(/\/src\/workerMicrophone\.ts(?:\?|$)/, route => route.fulfill({
    contentType: "application/javascript",
    body: `export const ModelArch = { SmallStreaming: 4 };
      export class Transcriber {
        static async load() { return new Transcriber(); }
        setContext() {} close() {}
      }
      export class WorkerMicrophone {
        constructor() { window.fixtureMic = this; }
        language() { return this; } modelArch() { return this; }
        audioConstraints() { return this; }
        onProgress() { return this; }
        useTranscriber() { return this; }
        onText(cb) { this.partial = cb; return this; }
        onLine(cb) { this.final = cb; return this; }
        onError() { return this; } async load() {}
        async start() { this.isRunning = true; }
        async stop() { this.isRunning = false; } close() {}
      }`,
  }));
  await page.goto("/?voiceEval");
  await page.getByRole("button", { name: "Start live talk" }).click();
  await page.getByRole("button", { name: "Use browser microphone" }).click();
  await expect(page.getByRole("button", { name: "End live talk" })).toBeVisible();
  await page.evaluate(() => {
    const w = window as any;
    w.fixtureMic.final({ id: "silent", text: "..." });
    w.fixtureMic.final({ id: "hint", text: "give me a hint" });
  });
  await expect(page.getByText("Talking it through", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const w = window as any;
    w.beforeAcknowledgment = w.cancellations;
    w.fixtureMic.partial("okay");
    w.fixtureMic.final({ id: "hint", text: "give me a hint" });
  });
  expect(await page.evaluate(() => (window as any).cancellations === (window as any).beforeAcknowledgment)).toBe(true);
  expect(await page.evaluate(() => (window as any).utterances.length)).toBe(1);
  await page.evaluate(() => (window as any).fixtureMic.partial("stop"));
  await expect(page.getByText("Talking it through", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "End live talk" })).toBeVisible();
  expect(rendererRequests).toEqual([]);
  const trace = await page.evaluate(() => window.__voiceEvaluation?.snapshot());
  expect(trace?.events.filter(e => e.type === "input.committed")).toHaveLength(1);
  expect(trace?.events.filter(e => e.type === "interruption.detected")).toHaveLength(1);
  await page.route("**/src/localTutor.ts*", route => route.fulfill({
    contentType: "application/javascript",
    body: `export class LocalTutor {
      ready = false;
      async load() { this.ready = true; }
      async *reply() { yield "First completed sentence. Second unfinished sentence."; }
    }`,
  }));
  await page.getByRole("button", { name: /Load local AI/ }).click();
  await expect(page.getByText("On-device tutor is ready. Your prompts stay on this device.")).toBeVisible();
  await page.evaluate(() => (window as any).fixtureMic.final({ id: "explain", text: "Explain the idea" }));
  await expect.poll(() => page.evaluate(() => (window as any).utterances.length)).toBe(2);
  await page.evaluate(() => {
    const u = (window as any).utterances[1];
    u.onend?.(new Event("end"));
  });
  await expect.poll(() => page.evaluate(() => (window as any).utterances.length)).toBe(3);
  await page.evaluate(() => (window as any).fixtureMic.partial("stop"));
  await page.getByRole("button", { name: "View conversation" }).click();
  await expect(page.getByRole("log")).toContainText("First completed sentence. [interrupted]");
  await expect(page.getByRole("log")).not.toContainText("Second unfinished sentence.");
  await page.evaluate(() => (window as any).fixtureMic.final({ id: "pending", text: "I am still thinking about" }));
  await page.getByRole("button", { name: "End live talk" }).click();
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => window.__voiceEvaluation?.snapshot().events.filter(e => e.type === "input.committed").length)).toBe(2);
  await expect(page.getByRole("log")).not.toContainText("I am still thinking about");
});
