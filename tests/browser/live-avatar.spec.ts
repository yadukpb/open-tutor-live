import { test, expect } from "@playwright/test";

test("live avatar connects, speaks lesson text and stops on a new answer", async ({ page }) => {
  test.skip(!process.env.LIVE_ADAPTER_TEST, "Run with npm run test:live-adapter");
  const calls: string[] = [];
  const spoken: string[] = [];
  await page.addInitScript(() => {
    class FakePeer {
      iceGatheringState = "complete";
      connectionState = "connected";
      localDescription = { type: "offer", sdp: "mock-offer" };
      ontrack: ((event: { track: MediaStreamTrack }) => void) | null = null;
      onconnectionstatechange: (() => void) | null = null;
      addTransceiver() {}
      createDataChannel() { return { onmessage: null }; }
      async createOffer() { return this.localDescription; }
      async setLocalDescription() {}
      async setRemoteDescription() {
        const canvas = document.createElement("canvas");
        const track = canvas.captureStream(1).getVideoTracks()[0];
        this.ontrack?.({ track });
      }
      close() {}
      addEventListener() {}
      removeEventListener() {}
    }
    Object.defineProperty(window, "RTCPeerConnection", { value: FakePeer });
    class FakeRecognition {
      constructor() {
        (window as unknown as { __recognition: FakeRecognition }).__recognition = this;
      }
      lang = "";
      interimResults = false;
      continuous = false;
      onresult: ((event: unknown) => void) | null = null;
      onerror = null;
      onend = null;
      start() {}
      stop() {}
      abort() {}
    }
    Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition });
  });
  await page.route("http://avatar.test/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push(`${request.method()} ${path}`);
    if (path.endsWith("/say")) spoken.push((request.postDataJSON() as { text: string }).text);
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
      "access-control-allow-headers": "content-type",
      "content-type": "application/json",
    };
    const body = path === "/v1/sessions" && request.method() === "POST"
      ? { session_id: "test-session", ice_servers: [] }
      : path.endsWith("/offer")
        ? { type: "answer", sdp: "mock-answer" }
        : {};
    await route.fulfill({ status: path === "/v1/sessions" ? 201 : 200, headers, body: JSON.stringify(body) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Start live video" }).click();
  await expect(page.getByRole("button", { name: "End live video" })).toBeVisible();
  await expect(page.getByLabel("Live video of Asha, the AI tutor")).toBeVisible();
  await page.getByRole("button", { name: "Hear this explanation" }).click();
  await expect.poll(() => calls.some((call) => call.endsWith("/say"))).toBe(true);
  expect(spoken[0]).toContain("compare two fractions");
  await page.getByRole("button", { name: "Start live talk" }).click();
  await page.getByRole("button", { name: "Use browser microphone" }).click();
  await expect(page.getByRole("button", { name: "Stop listening" })).toBeVisible();
  await page.evaluate(() => {
    const r = (window as unknown as { __recognition?: { continuous: boolean; onresult?: (event: unknown) => void } }).__recognition;
    if (!r?.continuous) throw new Error("Live microphone must remain continuous");
    r?.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "left" } }] });
  });
  await expect(page.locator(".feedback")).toContainText("Let’s take another look");
  await expect.poll(() => calls.filter((call) => call.endsWith("/say")).length).toBeGreaterThan(1);
  expect(spoken.at(-1)).toContain("take another look");
  await expect(page.getByRole("button", { name: "Stop listening" })).toBeVisible();
  await page.getByRole("button", { name: "End live video" }).click();
  await expect.poll(() => calls.some((call) => call === "DELETE /v1/sessions/test-session")).toBe(true);
});
