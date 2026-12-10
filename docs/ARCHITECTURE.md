# Architecture

Status: the browser prototype has a local, streaming ASR → local LLM → browser TTS path. The hosted real-time path below is the production target; no hosted speech provider or latency guarantee is currently configured.

## Current voice path and its limits

```mermaid
flowchart LR
  Mic[Browser microphone] --> AEC[Browser echo cancellation / capture processing]
  AEC --> Moonshine[Moonshine Small Streaming · WASM]
  Moonshine --> Partial[Partial transcript · barge-in]
  Moonshine --> Commit[Committed phrase]
  Commit --> Router[Local lesson command router]
  Router -->|answer / hint / board command| Lesson[Exact local lesson engine]
  Router -->|open-ended question| Qwen[Local Qwen · Wllama]
  Qwen --> Chunk[Sentence chunker]
  Chunk --> TTS[Browser speech synthesis]
  Partial --> Cancel[Cancel audio + LLM generation]
  Cancel --> TTS
  Cancel --> Qwen
```

This is **continuous-listening turn taking**, not an end-to-end duplex speech model: Moonshine keeps listening while Asha speaks, uses partial text to interrupt, and commits a learner turn before the tutor answers. Qwen and browser speech synthesis add model and device dependent delay. The path is useful offline and keeps recognition/inference on the device, but does not promise sub-second replies. A voice `onstart` callback is not proof that sound reached the learner's speaker.

Keep the recognizer/model warm for the life of an opted-in voice session. Do not reopen the microphone or reload ASR between turns. Load ASR once, then open capture only after a deliberate user action. If the user stops during load/start, invalidate that generation and serialize teardown before a subsequent start. UI status must distinguish preparing, requesting permission, listening, processing, speaking, interrupted, failed, and stopped. Never retry a denied permission in a loop.

Browser `getUserMedia()` does not accept an abort signal. If the permission prompt is pending, the stop control can invalidate the request, but the browser prompt itself must be dismissed or resolved before the SDK can settle; if a stream arrives late, stop it as soon as the SDK startup settles. Keep the app responsive and show this limitation instead of claiming that capture has already been released.

## Production low-latency path

Keep the lesson policy and speech transport replaceable. For a hosted low-latency option, use a single persistent WebRTC media session to a real-time speech model rather than serializing microphone audio through separate upload → ASR → LLM → TTS requests. A small application server authenticates the learner, creates a short-lived session credential, and applies fixed tutor instructions and tool schemas; the browser never receives a long-lived provider secret. Keep the local Moonshine/Qwen path as an explicit privacy-first/offline mode.

The application still owns canonical lesson state. The real-time model may speak naturally and request typed tools (`submit_answer`, `request_hint`, `set_representation`, `repeat_explanation`); the server validates each tool against the current exercise and returns the result. It cannot directly grade, advance, or write learner progress. Keep conversation transport events separate from board mutations, and apply board actions only after schema, bounds, session, turn, and scene-version checks.

Use one microphone capture track and one authoritative speaker/playback route per session. For a WebRTC avatar, publish or subscribe to the audio track once and derive face timing from that same playout clock. Do not also play TTS through an `<audio>` element or browser synthesis. If text/audio is generated separately, stream small audio chunks and sequence them; flush queued chunks and invalidate the turn on barge-in. A second audio transport creates avoidable buffering, echo, and synchronization failures.

## Session state and invariants

`idle → preparing → connecting → listening → thinking → speaking → listening` is the happy path. `interrupted`, `degraded`, `reconnecting`, `failed`, and `ended` are explicit transitions. The mic can remain active during `thinking` and `speaking`; only a confirmed learner turn or deliberate stop changes the active generation.

- Every start, learner turn, output chunk, tool result, and reconnect carries a monotonically increasing session/turn generation. Ignore callbacks from prior generations.
- A barge-in immediately stops local playout, clears queued audio, aborts LLM/TTS work, and cancels pending transient presentation events. Keep already committed answers and lesson progress.
- Partial ASR is for captions and interruption detection. Only committed ASR text may enter the tutor/lesson router. Deduplicate committed lines by recognizer line ID when available.
- Require actual learner speech evidence before interruption. Use browser/platform AEC first and compare partial transcript with recently spoken text; tune word thresholds against false-interrupt and interruption-latency measures. A raw energy VAD alone can interrupt on noise or Asha's echo.
- Maintain one in-flight response per session. A new committed learner turn cancels the old response before starting another. Bound transcript/context length and output duration; cap retries and reconnect attempts with backoff.
- Treat audio permission, model initialization, media capture, network, inference, and playback as separate failures. Text input and captions remain usable if any voice stage fails.

## Production failure handling

- **Permission pending/denied or insecure origin:** show a useful state, allow cancel/typed input, and do not keep the page waiting indefinitely. Microphone capture requires a secure context (localhost is valid for development).
- **No device, device busy, or track loss:** stop the active generation, release capture resources, show a device-specific recovery action, and preserve lesson state. Do not keep the UI falsely marked as listening.
- **AudioContext suspended/autoplay blocked:** resume from the user gesture where possible; if playback is rejected, offer an explicit play action and keep text visible.
- **ASR partial/final failure:** discard stale events; keep the session restartable. A final transcript is not accepted twice; local rule commands still pass through exact validators.
- **LLM/TTS timeout, overload, or disconnect:** abort promptly, preserve confirmed lesson state, keep the last committed learner text, show retry/type controls, and do not invent a success response.
- **Barge-in during output:** stop audible output immediately and invalidate old stream data. The next turn's context should reflect only text/audio actually played, not the unplayed tail.
- **Hidden tab, sleep, device route change, network loss:** pause/stop capture according to product policy and make the state visible. Reconnect with a fresh output generation; never replay stale audio.
- **Session limits and abuse:** enforce maximum duration, response tokens/audio duration, request rate, and per-account cost limits server-side. Apply retention/deletion policy before storing transcripts or audio; default to no raw-audio retention.

## Latency budget and measurement

Measure warm and cold cases separately: user speech end → ASR commit; commit → first model output; model output → first playback; speech end → first meaningful audible response; barge-in onset → old audio cessation. Also track false interruption rate, endpointing errors, audio underruns, cancel-to-silence, and abandoned generations. Use browser monotonic time for client intervals; server metrics are separate unless clocks are synchronized. Voice/browser callbacks are useful diagnostics, not acoustic ground truth.

First reduce serial work: keep the session warm, stream model output, speak the first complete short clause, and avoid video generation on the response critical path. Then compare the local cascade against one full-duplex WebRTC provider using the same consented fixtures and measured playback. Do not claim “low latency” from model TTFT, a headless mock, or a warm-only best run; publish p50/p95, cold start, setup, device, browser, and sample count. The existing stretch goal in [Evaluation](EVALUATION.md) remains unverified.

## References reviewed

- [Moonshine microphone guide](https://dev.moonshine.ai/js/guide/transcription/microphone/) documents progressive transcript updates and committed phrase events; use partials for fast interruption/captions and commits for accepted turns.
- [Moonshine streaming benchmark methodology](https://github.com/moonshine-ai/moonshine/blob/main/docs/using/benchmarks.md) measures post-endpoint transcript latency separately from compute cost. Use the same distinction here; the result is not speech-to-first-audible-reply latency.
- [MDN `getUserMedia`](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) documents secure-context, permission, and device failure behavior. [MDN audio constraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints) lists capture processing settings; support and actual settings vary by device/browser.
- [Deepgram's barge-in notes](https://developers.deepgram.com/voice-agent/optimize/audio-preprocessing-barge-in) recommend starting with platform echo cancellation, measuring noise suppression on the target audio, and balancing partial-transcript responsiveness against false interruptions. These are useful engineering observations, not a claim that this app uses Deepgram.

## Components

```mermaid
flowchart LR
  Learner[Browser mic / text / board] --> Voice[Voice session adapter]
  Voice --> Policy[Python lesson controller]
  Policy --> Grade[Exact fraction validator]
  Policy --> Store[(Session / skill store)]
  Policy --> Model[Streaming LLM adapter]
  Model --> Speech[Streaming speech output]
  Policy --> Events[Validated presentation events]
  Speech --> Clock[Browser playback clock]
  Events --> Clock
  Clock --> Face[Avatar / captions]
  Clock --> Board[Interactive whiteboard]
```

The lesson controller owns the exercise, answer checks, and learner evidence. The browser owns presentation and playback. Model suggestions are validated before execution. Never execute arbitrary model-generated JavaScript, HTML, SVG, or database queries.

## Proposed repository structure once implementation starts

```text
apps/web/                 React learning room and browser instrumentation
services/tutor/           Async Python session and teaching controller
packages/protocol/        JSON Schema contracts and generated TS/Python types
content/fractions/        Reviewed exercises and hint ladders
assets/                   Only assets with recorded provenance and licenses
benchmarks/               Scenarios, recordings manifests, result tooling
infra/                    Local compose and deployment configuration
```

Use PostgreSQL when durable sessions are introduced. An in-memory store is sufficient for the vertical slice. Avoid Redis, background queues, or multiple services until there is a clear concurrency requirement.

## Critical M0 decision: who plays audio?

There must be exactly one audible output path and one source of playback time. TalkingHead supports its own streaming AudioWorklet. LiveKit typically plays remote tracks. Feeding both directly can produce duplicate audio and clocks that drift.

Evaluate two spikes:

A. WebRTC remote audio is authoritative. A custom renderer maps received timing metadata to measured browser playout and drives avatar morph targets without using TalkingHead's playback.

B. An owned AudioWorklet plays streamed PCM and timed visemes through TalkingHead; WebRTC handles input/session connectivity where useful, or a WebSocket PCM adapter is used for the first local prototype.

Choose based on measured playout timing, interruption reliability, echo cancellation, browser compatibility, and integration complexity. Do not assume that a provider's audio-generation timestamp equals the instant the learner hears it. If using custom playback, verify microphone echo cancellation with speaker output, not only headphones.

Speech-to-speech is a comparison path after the cascaded STT → LLM → TTS baseline. Direct audio models may not expose phonemes or timings needed for precise lip-sync; define a degraded animation path rather than blocking playback.

## Interaction states

Idle → connecting → listening → considering → speaking → listening.
Any active state can enter interrupted, reconnecting, degraded, or ended. Expression state is orthogonal: attentive, neutral, encouraging, explaining. No expression asserts an inferred student emotion.

## Event contract

Every presentation event carries:

```json
{
  "protocol_version": "0.1",
  "session_id": "uuid",
  "turn_id": "uuid",
  "generation_id": 12,
  "sequence": 41,
  "scene_version": 7,
  "type": "board.highlight",
  "utterance_id": "uuid",
  "audio_offset_ms": 430,
  "payload": { "target_id": "left-bar", "part": 1 }
}
```

Times are offsets into an utterance's presentation audio timeline, not wall-clock timestamps. Board scene mutation also requires an expected scene version and an idempotency key. A highlight can be transient; a new exercise is a confirmed state transition. Define these as separate commands.

Allowed commands: show_problem, set_representation, highlight_part, clear_highlight, set_caption, set_expression, record_attempt. Each has a strict schema and bounded values. A model cannot award mastery directly.

## Interruption protocol

1. Detect genuine learner speech; keep backchannels and acoustic false positives distinct.
2. Stop/flush browser audio and cancel pending visemes, captions, gestures, and transient board actions for the old generation.
3. Increment generation_id; reject late events from previous generations at every boundary.
4. Cancel upstream speculative work where supported; account for wasted compute.
5. Preserve committed learner attempts and exercise state. Do not roll back a valid answer because an explanation was interrupted.
6. Build the next response from the confirmed scene and what was actually presented, not the complete unplayed model output.

Speculation may prefetch or draft but cannot commit grades, mastery, or a new exercise. On reconnect, fetch a canonical snapshot and fresh generation; never resume an old audio buffer.

## Whiteboard

A small typed scene graph rendered with SVG/canvas: fraction bars, circles, number lines, labels, selection state. Input creates semantic events such as partition_selected or answer_submitted. Exact math stays separate from visual layout. Only reviewed representation templates enter v0.

## Failure behavior

- STT unavailable: offer typed input without losing the exercise.
- TTS unavailable: show text, avatar remains neutral.
- Avatar fails: collapse its panel and continue audio/text.
- Provider timeout: show truthful processing/retry feedback; do not invent a teaching response.
- Disconnection: suspend microphone indicator, reconnect explicitly, restore confirmed state.
- Duplicate event: deduplicate by event identity; reject stale scene versions.

## Secrets and retention

Provider credentials stay server-side; browser receives short-lived session credentials. Default to no stored raw microphone audio. Opt-in benchmark recordings are separate from ordinary session telemetry. Log redacted events, versions, timing, and costs. Define retention/deletion before a hosted pilot. Asset licenses and model/provider terms remain separate from the repository's MIT code license.
