# Architecture

Status: proposed. Pin versions and verify actual SDK behavior in M0.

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
