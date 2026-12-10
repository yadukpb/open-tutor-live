import { expect, test } from "@playwright/test";

test("cancelled microphone setup ignores a late start and stays restartable", async ({
  page,
}) => {
  await page.route(/\/src\/workerMicrophone\.ts(?:\?|$)/, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `export const ModelArch = { SmallStreaming: 4 };
      export class Transcriber {
        static async load() { return new Transcriber(); }
        createStream() { return {}; }
        setContext() {} close() {}
      }
      export class WorkerMicrophone {
        constructor() { window.fixtureMic = this; }
        language() { return this; } modelArch() { return this; }
        audioConstraints() { return this; } onProgress() { return this; }
        useTranscriber(engine) { this.engine = engine; return this; }
        onText(cb) { this.partial = cb; return this; }
        onLine(cb) { this.final = cb; return this; }
        onError() { return this; }
        async load() {}
        async start() {
          this.isRunning = true;
          window.finishMicStart = () => { this.engine?.createStream(); };
          await new Promise((resolve) => { window.resolveMicStart = resolve; });
        }
        async stop() { this.isRunning = false; window.micStopCount = (window.micStopCount || 0) + 1; }
        close() {}
      }`,
    }),
  );

  await page.goto("/?voiceEval");
  await page.getByRole("button", { name: "Start live talk" }).click();
  await page.getByRole("button", { name: "Use browser microphone" }).click();
  await expect(page.getByRole("button", { name: "Cancel setup" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel setup" }).click();
  await expect(page.getByRole("button", { name: "Start live talk" })).toBeVisible();

  await page.evaluate(() => {
    const fixture = window as Window & {
      finishMicStart?: () => void;
      resolveMicStart?: () => void;
    };
    fixture.finishMicStart?.();
    fixture.resolveMicStart?.();
  });

  await expect.poll(() => page.evaluate(() => (window as Window & { micStopCount?: number }).micStopCount)).toBe(1);
  await expect(page.getByText("Microphone on · waiting for speech")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start live talk" })).toBeVisible();
  const trace = await page.evaluate(() => window.__voiceEvaluation?.snapshot());
  expect(trace?.events.some(event => event.type === "capture.stop_requested")).toBe(true);
  expect(JSON.stringify(trace)).not.toContain("transcript");
});
