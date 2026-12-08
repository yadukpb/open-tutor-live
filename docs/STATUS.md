# Implementation status — 2026-12-09

## Working first slice

- React/TypeScript/Vite learning studio with responsive layouts and accessible text controls.
- Original photorealistic seated full-body preview for Asha, with generated rest, open-hand speaking, and teaching-point poses. Browser crossfades between still frames on-device, with avatar-off fallback and reduced-motion support. This is a low-compute pose sequence, not continuous skeletal animation or live video; precise lip-sync is not implemented.
- Turn-based local tutor AI path: browser speech recognition produces a final transcript, a cached Qwen3 0.6B GGUF model runs through llama.cpp/Wllama (WebGPU when available, WebAssembly CPU fallback), and browser speech synthesis speaks streamed sentences before reopening the microphone. The model can explain and converse; deterministic fraction code remains the only grader. No AI server or provider API key is used. Verified in Brave on this AMD laptop: WebGPU offloaded all 29 model layers and the model streamed a reply in under five seconds after load. Browser microphone/audio still depend on the installed speech recognition and synthesis providers.
- A separate fixed-audio talking-head sample rendered offline from Asha's portrait, with synchronized video and speech. The tutor card labels it as prerecorded; see [demo provenance and measured CPU speed](FIXED-AUDIO-DEMO.md).
- Optional browser WebRTC client for an external Ditto avatar-service: live audio/video track, lesson speech commands, listening states, interruption commands, and continuous browser recognition while connected. No GPU service is configured in this workspace, so a real rendered call has not been verified here.
- Five fraction exercises, exact integer grading, progressive hints, solved-state locking, explicit progression, and session summary.
- Equal-whole fraction bars and circles; diagram style changes preserve the exercise.
- Text commands: left/right/equal, hint/help, repeat, show bars/circles. Other questions are routed to the cached local tutor model.
- Optional browser speech synthesis and conversational browser recognition with turn-taking, disclosure before capture, and typed fallback.
- Generation-token cancellation for browser speech and request tokens for recognition. Unit-tested presentation gate is a foundation for future timed events, not an implemented streaming protocol.
- Validated device-local saved progress with explicit continue/start fresh, no raw audio storage.
- Settings dialogs with focus containment, Escape closing, and return focus.
- Core unit tests, browser integration tests, production build, and GitHub Actions check configuration.

## Validation performed locally

All six core test groups and all four baseline browser tests passed. The fixed-audio browser test passed with the generated MP4. A separate mocked browser test passed for WebRTC signaling, live speech commands, continuous recognition, interruption, and disconnect. Production typecheck/build passed. Browser QA completed an entire five-question lesson, wrong-answer retry, reload/continue, circles/text commands, transcript, and avatar toggle. Screenshots were visually inspected. No page errors or horizontal overflow at 320, 390, 768, 1024, and 1440px.

The repository also includes executable browser cases for cancelled speech callback suppression, unsupported-recognition fallback, dialog focus, and responsive flows. These cases passed locally using system Chrome; remote CI has not yet been verified.

## Not implemented / not proven

- No hosted LLM, real streaming STT/TTS provider chain, Python session server, LiveKit room, or paid provider integration.
- No bundled live avatar renderer or verified GPU stream in this workspace. The fixed-audio clip is an offline artifact and cannot respond to the learner. The optional external service streams its own synced face and speech; browser fallback still uses approximate word-boundary events and still-frame mouth changes. There is no unified audio/board/face playback timeline for the whole tutor.
- No proven full-duplex speech model or reliable subword barge-in: live mode uses continuous browser recognition, while the no-service fallback is explicit one-shot recognition.
- No measured ultra-low-latency result. Browser speech start/end callbacks are state hints, not audio-output latency measurements.
- No BKT adaptation, 30-item reviewed content bank, handwriting interpretation, or validated learning benefit.
- No real-device manual microphone/voice quality verification yet; automated voice tests mock browser callbacks.
- No production hosting, accounts, child-facing pilot, or cross-device sync.

## Next engineering milestone

Resolve the M0 authoritative-playback spike using a real streaming provider and timed visemes. Compare owned PCM playback versus WebRTC audio without playing two audio streams. Validate speaker echo cancellation, cancellations, cold/warm response times, and actual client output timing. Only then add synchronized board commands and richer teaching/adaptation.

The first slice intentionally implements the deterministic/UI portion of M1 while the harder M0 hosted-voice integration remains open.
