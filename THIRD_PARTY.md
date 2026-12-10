# Third-party components and original assets

The application code is MIT licensed. Dependencies retain their own licenses; inspect their package LICENSE files and the lockfile before redistributing a packaged build.

- React / React DOM: UI runtime.
- `@wllama/wllama`: browser-local llama.cpp runtime with WebGPU and WebAssembly backends. Qwen3 0.6B Q4_K_M weights are downloaded from `second-state/Qwen3-0.6B-GGUF` on first use; model terms are separate from the application license.
- Lucide React: interface icons.
- Vite / TypeScript / tsx / Playwright / Prettier: development and verification tools.
- Google Fonts: optional DM Sans and Manrope font stylesheet requests. System fallbacks are provided; self-host appropriately licensed font files for an offline build.

Asha's four portrait frames in `apps/web/public/asha/` were generated with the built-in image generation tool from a prompt for an original fictional adult tutor. They are not Nuance Labs' Nora, a real person's likeness, live video, or a cloned voice. `apps/web/src/Avatar.tsx` switches these frames based on tutor state; it does not run a video model. Browser speech synthesis and recognition are browser/platform services; their availability, data processing, and voices are not covered by this repository's license.

The local reply renderer uses externally installed Ampixa TalkingHead, Piper, and the en_US-kristin-medium voice. The opening video includes the resulting voice and animation. Model weights are installed separately.

LiveKit, Audio2Face, hosted LLMs, and hosted STT/TTS are research candidates, not bundled integrations in this first slice. Check licenses and model/service terms when adding them.

The optional live-video client is compatible with external [avatar-service](https://github.com/stone-shi-org/avatar-service). That renderer and its model weights are not bundled. Review its Apache-2.0 code license and its noted InsightFace detector-weight restriction before commercial use.
# Worker voice runtime additions

- `@huggingface/transformers` (Apache 2.0) supplies Whisper log-Mel feature extraction for the turn detector. `onnxruntime-web` (MIT) runs the ONNX network in the browser worker.
- Pipecat **Smart Turn v3.2 CPU**, model repository `pipecat-ai/smart-turn-v3`, revision `f766f81d3cfdf7737ac64aad813d91bbfd56bf93`, is BSD 2-Clause. Source/model card: https://huggingface.co/pipecat-ai/smart-turn-v3 and inference reference: https://github.com/pipecat-ai/smart-turn. The eight-second left-padding and normalization contract follows that inference reference. Model weights are downloaded/cached separately, not relicensed under this repository's MIT license.
- Expected ONNX SHA256: `2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f`. `npm run prepare:voice-model` installs the verified file for same-origin serving. Preserve upstream attribution and BSD terms when distributing weights.
