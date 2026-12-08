import { expect, test } from "@playwright/test";

test("fixed-audio Asha video loads and plays from the tutor card", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Play Asha with sound · fixed audio" })
    .click();
  const video = page.locator(
    'video[aria-label="Pre-rendered sample of Asha speaking about fractions"]',
  );
  await expect(video).toBeVisible();
  await expect(page.getByText("PRE-RENDERED SAMPLE")).toBeVisible();
  await expect(
    page.getByText(
      "Oh, I see why that looks tricky. One half is the same as two fourths.",
    ),
  ).toBeVisible();
  await expect
    .poll(() =>
      video.evaluate((element: HTMLVideoElement) => element.readyState),
    )
    .toBeGreaterThanOrEqual(2);
  expect(
    await video.evaluate((element: HTMLVideoElement) => element.duration),
  ).toBeGreaterThan(2);
  await expect
    .poll(() =>
      video.evaluate((element: HTMLVideoElement) => element.currentTime),
    )
    .toBeGreaterThan(0.1);
  expect(
    await video.evaluate((element: HTMLVideoElement) => ({
      muted: element.muted,
      volume: element.volume,
      paused: element.paused,
    })),
  ).toEqual({ muted: false, volume: 1, paused: false });
  await expect(
    page.getByRole("button", { name: "Replay Asha with sound" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close talking sample" }).click();
  await expect(video).toHaveCount(0);
});
