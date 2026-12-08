# Third-party components and original assets

The application code is MIT licensed. Dependencies retain their own licenses; inspect their package LICENSE files and the lockfile before redistributing a packaged build.

- React / React DOM: UI runtime.
- `@wllama/wllama`: browser-local llama.cpp runtime with WebGPU and WebAssembly backends. Qwen3 0.6B Q4_K_M weights are downloaded from `second-state/Qwen3-0.6B-GGUF` on first use; model terms are separate from the application license.
- Lucide React: interface icons.
- Vite / TypeScript / tsx / Playwright / Prettier: development and verification tools.
- Google Fonts: optional DM Sans and Manrope font stylesheet requests. System fallbacks are provided; self-host appropriately licensed font files for an offline build.

Asha's four portrait frames in `apps/web/public/asha/` were generated with the built-in image generation tool from a prompt for an original fictional adult tutor. They are not Nuance Labs' Nora, a real person's likeness, live video, or a cloned voice. `apps/web/src/Avatar.tsx` switches these frames based on tutor state; it does not run a video model. Browser speech synthesis and recognition are browser/platform services; their availability, data processing, and voices are not covered by this repository's license.

TalkingHead, LiveKit, Audio2Face, hosted LLMs, and hosted STT/TTS are research candidates, not bundled integrations in this first slice. Check licenses and model/service terms when adding them.

The optional live-video client is compatible with external [avatar-service](https://github.com/stone-shi-org/avatar-service). That renderer and its model weights are not bundled. Review its Apache-2.0 code license and its noted InsightFace detector-weight restriction before commercial use.
