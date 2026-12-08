# Implementation status — 2026-12-08

## Working first slice

- React/TypeScript/Vite learning studio with responsive layouts and accessible text controls.
- Original photorealistic portrait preview for Asha, with ready/listening/encouraging/speaking frames, subtle breathing motion, avatar-off fallback, and reduced-motion support. It uses pre-generated stills rather than a live video model; speech mouth motion is approximate.
- Five fraction exercises, exact integer grading, progressive hints, solved-state locking, explicit progression, and session summary.
- Equal-whole fraction bars and circles; diagram style changes preserve the exercise.
- Text commands: left/right/equal, hint/help, repeat, show bars/circles. Unknown requests receive an explicit capability explanation.
- Optional browser speech synthesis and one-shot microphone recognition, with disclosure before capture and typed fallback. Hearing an explanation enables voice output.
- Generation-token cancellation for browser speech and request tokens for recognition. Unit-tested presentation gate is a foundation for future timed events, not an implemented streaming protocol.
- Validated device-local saved progress with explicit continue/start fresh, no raw audio storage.
- Settings dialogs with focus containment, Escape closing, and return focus.
- Core unit tests, browser integration tests, production build, and GitHub Actions check configuration.

## Validation performed locally

All six core test groups and all four saved browser tests passed. Production typecheck/build passed. Browser QA completed an entire five-question lesson, wrong-answer retry, reload/continue, circles/text commands, transcript, and avatar toggle. Screenshots were visually inspected. No page errors or horizontal overflow at 320, 390, 768, 1024, and 1440px.

The repository also includes executable browser cases for cancelled speech callback suppression, unsupported-recognition fallback, dialog focus, and responsive flows. These cases passed locally using system Chrome; remote CI has not yet been verified.

## Not implemented / not proven

- No hosted LLM, real streaming STT/TTS provider chain, Python session server, LiveKit room, or paid provider integration.
- No generated live avatar video, phoneme-timed lip-sync, or unified audio/board/face playback timeline. Browser word-boundary events and still-frame mouth changes are approximate and may be absent.
- No automatic full-duplex barge-in: microphone is explicit one-shot recognition.
- No measured ultra-low-latency result. Browser speech start/end callbacks are state hints, not audio-output latency measurements.
- No BKT adaptation, 30-item reviewed content bank, handwriting interpretation, or validated learning benefit.
- No real-device manual microphone/voice quality verification yet; automated voice tests mock browser callbacks.
- No production hosting, accounts, child-facing pilot, or cross-device sync.

## Next engineering milestone

Resolve the M0 authoritative-playback spike using a real streaming provider and timed visemes. Compare owned PCM playback versus WebRTC audio without playing two audio streams. Validate speaker echo cancellation, cancellations, cold/warm response times, and actual client output timing. Only then add synchronized board commands and richer teaching/adaptation.

The first slice intentionally implements the deterministic/UI portion of M1 while the harder M0 hosted-voice integration remains open.
