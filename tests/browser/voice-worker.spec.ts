import { expect, test } from "@playwright/test";

test("actual audio worker loads recognition and the trained turn model", async ({ page }) => {
  test.skip(!process.env.VOICE_WORKER_TEST, "Opt-in model downloads");
  test.setTimeout(210000);
  page.on("console", message => {
    if (["warning", "error"].includes(message.type())) console.log(`worker diagnostic: ${message.text()}`);
  });
  page.on("pageerror", error => console.log(`page error: ${error.message}`));
  await page.goto("/?voiceEval");
  const ready = await page.evaluate(async () => {
    const source = "/src/workerMicrophone.ts";
    const { WorkerMicrophone } = await import(/* @vite-ignore */ source);
    const mic = new WorkerMicrophone();
    try { await mic.load(); return mic.semanticReady; }
    finally { mic.close(); }
  });
  expect(ready).toBe(true);
});
