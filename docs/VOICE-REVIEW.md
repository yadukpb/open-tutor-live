# Voice review — 2026-12-10

Scope: browser capture/ASR, input policy, local inference handoff, browser and local-server playback, generated media endpoints, external avatar audio/control, trace/scorer, tests, CI, and voice documentation. Existing uncommitted project work was preserved. This is a code review and regression check, not a physical microphone certification.

## Findings fixed

| Priority | Finding | Change |
|---|---|---|
| High | Live conversations could wait for generated video and full model completion before speaking | Active local conversations bypass reply video; App permits sentence streaming when live listening is active. Visual explanation replay remains available outside a call. |
| High | A canceled model stream could end normally and still enqueue speech or mutate a newer response | Check abort/current-request identity both while streaming and before final playback; guard queued message updater. |
| High | Streaming media endpoint increments active worker count twice but decrements once | Increment once; add a 60-second worker deadline and clear timer on close/disconnect. |
| Medium | Browser synthesis start/end/error callbacks could settle more than once; missing end callbacks strand speech queue | Idempotent completion, callback/listener cleanup, bounded duration watchdog. A partially spoken stalled utterance is not replayed automatically. |
| Medium | Local audio playback leaves abort listeners attached and pauses only after Promise cleanup | Remove listeners at settlement, pause immediately on abort, bound playback duration and speech fetch. |
| Medium | “right” and “yes” are meaningful tutor answers but were discarded during output | Keep those as learner input; retain conservative filtering for unambiguous short acknowledgments. |
| Medium | Local eSpeak process continues after client cancellation | Tie process lifetime to response closure, avoid writes to destroyed response, reject cross-site requests. |
| Medium | Avatar control requests can hang indefinitely | Apply a 10-second request timeout. Remote stop is still service-dependent. |
| Medium | Voice browser regression depended on configured video generation and could skip | Replace with provider-independent mocked ASR/TTS coverage for audio-only conversation, duplicate finals, silence, acknowledgments, stop, and traces. |
| Low | Voice evaluation regressions omitted from CI | Add scorer tests to core job. |

## Remaining work requiring focused measurement/design

1. **ASR scheduling:** the installed MicTranscriber feeds an AudioWorklet into synchronous `Stream.transcribe()` calls on the main thread. Its adaptive backpressure reduces overload but does not isolate inference from rendering. Evaluate the SDK worker host with bounded PCM buffering before replacing capture. Preserve resampling/downmix correctness and continuous capture; do not add another microphone stream just to measure level.
2. **Real acoustic evidence:** run the evaluation matrix with speakers/headsets, quiet voices, background talk, long pauses, CPU/GPU, cold/warm models, and 20-minute sessions. Transcript overlap filters cannot distinguish learner repetition from echo reliably; nearby speech is still treated as speech. No measured p50/p95 claim follows from this review.
3. **Heard conversation history:** local barge-in now retains only whole speech chunks confirmed complete by playback callbacks and labels the response interrupted. It omits the partially played chunk. A production audio clock with played offsets is still needed for an exact audible prefix; remote avatar output has no confirmed prefix yet.
4. **Remote avatar audio:** stop is sent through a serialized control queue and remote data-channel events do not identify an active utterance generation. Reliable immediate remote interruption needs a server acknowledgment/cancellation contract and client playout suppression; the local voice path is independent of this optional service.
5. **Capture loss and unmount during permission setup:** MicTranscriber owns its tracks privately and sets running before getUserMedia settles. User cancellation handles a late start; unmount now disables input and waits for pending startup and stop before releasing the mic/model. The SDK still lacks a track-ended public event and fully abortable startup. A dedicated capture adapter should own tracks to detect input loss directly.
6. **Model concurrency:** local inference now uses an abortable serial gate held until the async generator unwinds. Canceled queued requests exit promptly but do not let later requests overtake active engine cleanup. Unit coverage verifies that ordering. Native abort latency still requires measurements; a hung native call remains a stalled engine rather than allowing unsafe concurrent entry.
7. **Server deployment:** Vite middleware is a local development/preview fallback, not an authenticated production speech service. Production needs bounded streaming audio, request/account budgets, cancellation of child process trees, deployment headers, and deployment-specific observability. Worker deadlines here bound the direct process, not every descendant encoder process.

## Validation

Production typecheck/build passed with existing Moonshine Node-module externalization and lucide directive warnings. Eight browser regressions passed in system Chrome: live audio only, late mic-start cancellation, lesson flow, responsive controls, stale synthesis callbacks, unsupported mic fallback, local audio fallback, and opening sample cancellation. Six evaluation-scorer tests passed. Voice policy and engine unit tests run through `npm test`.

Browser ASR/TTS mocks establish lifecycle behavior, not speech recognition accuracy, acoustic echo cancellation, native inference responsiveness, or audible timing. See [evaluation framework](../benchmarks/voice/README.md) for recording methodology.
