import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  use: {
    baseURL: process.env.LIVE_ADAPTER_TEST
      ? "http://127.0.0.1:4320"
      : "http://127.0.0.1:4317",
    headless: true,
    launchOptions: process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH,
          args: process.env.VOICE_AUDIO_FIXTURE ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${process.env.VOICE_AUDIO_FIXTURE}`] : [] }
      : { args: process.env.VOICE_AUDIO_FIXTURE ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${process.env.VOICE_AUDIO_FIXTURE}`] : [] },
  },
  webServer: {
    command: process.env.LIVE_ADAPTER_TEST ? "npm run dev -- --port 4320" : "npm run dev",
    url: process.env.LIVE_ADAPTER_TEST
      ? "http://127.0.0.1:4320"
      : "http://127.0.0.1:4317",
    reuseExistingServer: !process.env.CI && !process.env.LIVE_ADAPTER_TEST,
    env: process.env.LIVE_ADAPTER_TEST
      ? { VITE_AVATAR_BASE_URL: "http://avatar.test", VITE_AVATAR_ID: "asha" }
      : undefined,
  },
});
