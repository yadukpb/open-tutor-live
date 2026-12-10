import { expect, test } from "@playwright/test";

test("hosted comparison uses one mic, keeps secrets server-side, and releases capture", async ({ page }) => {
  let offers = 0;
  await page.route("**/api/voice-comparison", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true, model: "fixture-model" } });
    offers++;
    expect(route.request().postData()).toContain("v=0");
    return route.fulfill({ contentType: "application/sdp", body: "fixture-answer" });
  });
  await page.addInitScript(() => {
    const w = window as any;
    w.micCalls = 0; w.sent = [];
    navigator.mediaDevices.getUserMedia = async () => {
      w.micCalls++;
      const context = new AudioContext(); w.context = context;
      const media = context.createMediaStreamDestination().stream; w.media = media;
      return media;
    };
    class Peer {
      connectionState = "new";
      iceGatheringState = "complete";
      localDescription = { type: "offer", sdp: "v=0\r\nfixture-offer" };
      onconnectionstatechange: (() => void) | null = null;
      addTrack() {}
      createDataChannel() { return { readyState: "open", onmessage: null, send: (text: string) => w.sent.push(JSON.parse(text).type), close() {} }; }
      async createOffer() { return this.localDescription; }
      async setLocalDescription() {}
      async setRemoteDescription() { this.connectionState = "connected"; this.onconnectionstatechange?.(); }
      addEventListener() {} removeEventListener() {}
      close() { this.connectionState = "closed"; }
    }
    Object.defineProperty(window, "RTCPeerConnection", { value: Peer });
  });
  await page.goto("/?voiceLab&voiceEval");
  await page.getByLabel("Voice path").selectOption("hosted");
  await expect(page.getByText("Server credentials are configured.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Start hosted microphone session" }).click();
  await expect(page.getByRole("status")).toHaveText("Hosted voice connected");
  await page.getByRole("button", { name: "Interrupt reply" }).click();
  expect(await page.evaluate(() => (window as any).sent)).toEqual(["response.cancel", "output_audio_buffer.clear"]);
  await page.getByRole("button", { name: "End session" }).click();
  expect(await page.evaluate(() => ({ calls: (window as any).micCalls, states: (window as any).media.getTracks().map((track: MediaStreamTrack) => track.readyState) }))).toEqual({ calls: 1, states: ["ended"] });
  expect(offers).toBe(1);
});

test("unconfigured hosted comparison cannot start a paid call", async ({ page }) => {
  await page.route("**/api/voice-comparison", route => route.fulfill({ json: { configured: false, model: "fixture" } }));
  await page.goto("/?voiceLab");
  await page.getByLabel("Voice path").selectOption("hosted");
  await expect(page.getByRole("button", { name: "Start hosted microphone session" })).toBeDisabled();
});
