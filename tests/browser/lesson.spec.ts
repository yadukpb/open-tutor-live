import { test, expect } from "@playwright/test";

test("complete a lesson, recover progress, and use alternative representations", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Fraction A", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Let’s take another look",
  );
  await page.getByRole("button", { name: "Circles", exact: true }).click();
  await expect(page.locator(".fraction-circle")).toHaveCount(2);
  await page.getByRole("button", { name: "Fraction B", exact: true }).click();
  await page.reload();
  await page
    .getByRole("button", { name: "Continue lesson", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Next question", exact: true })
    .click();
  for (const answer of [
    "Fraction A",
    "They’re equal",
    "Fraction B",
    "Fraction A",
  ]) {
    await page.getByRole("button", { name: answer, exact: true }).click();
    await page
      .getByRole("button", { name: /Next question|See my progress/ })
      .click();
  }
  await expect(
    page.getByText("You solved 5 of 5 questions.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Practice again", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Message your tutor" })
    .fill("show circles");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator(".fraction-circle")).toHaveCount(2);
  await page.getByRole("button", { name: "View conversation" }).click();
  await expect(page.getByRole("log", { name: "Conversation" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("responsive room and keyboard-accessible avatar settings", async ({
  page,
}) => {
  await page.goto("/");
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 950 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Close settings" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: "Reset local progress" }),
  ).toBeFocused();
  await page.getByLabel("Show expressive avatar").uncheck();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Avatar is off", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Settings", exact: true }),
  ).toBeFocused();
});

test("speech callbacks cannot resurrect cancelled output", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const utterances: SpeechSynthesisUtterance[] = [];
    Object.defineProperty(window, "__utterances", { value: utterances });
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        cancel() {},
        speak(u: SpeechSynthesisUtterance) {
          utterances.push(u);
          u.onstart?.(new Event("start") as SpeechSynthesisEvent);
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Hear this explanation" }).click();
  await expect(
    page.getByText("Talking it through", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Asha, your tutor, speaking" })).toBeVisible();
  await page
    .getByRole("button", { name: "Stop speaking", exact: true })
    .click();
  await page.evaluate(() => {
    const u = (
      window as unknown as Window & { __utterances: SpeechSynthesisUtterance[] }
    ).__utterances[0];
    u.onstart?.(new Event("start") as SpeechSynthesisEvent);
  });
  await expect(
    page.getByText("Here when you’re ready", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Asha, your tutor, speaking" })).toHaveCount(0);
});

test("unavailable recognition is an explicit text fallback", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: undefined });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Start live talk" }).click();
  await expect(
    page.getByText(
      "Speech recognition is unavailable in this browser. Type your answer instead.",
    ),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Message your tutor" }).fill("right");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByRole("button", { name: "Next question", exact: true }),
  ).toBeVisible();
});

test("local speech plays when the browser has no installed voices", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", {
      value: { getVoices: () => [], cancel() {} },
    });
  });
  await page.goto("/");
  const audioResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/local-speech"),
  );
  await page.getByRole("button", { name: "Hear this explanation" }).click();
  const response = await audioResponse;
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toBe("audio/wav");
  await expect(page.getByRole("button", { name: "Stop speaking" })).toBeVisible();
});

test("the spoken opening uses a single audible face video and stops on interruption", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Hear this explanation" }).click();
  const video = page.locator("video.tutor-face");
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) =>
    !el.muted && !el.paused && el.currentTime > 0.1 && el.currentSrc.endsWith("/asha/welcome.mp4"),
  )).toBe(true);
  await page.getByRole("button", { name: "Stop speaking", exact: true }).click();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) =>
    el.paused && !el.hasAttribute("src"),
  )).toBe(true);
});
