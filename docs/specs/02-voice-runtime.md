# Voice runtime and turn management

## Delivery phases
Phase A: optional browser speech synthesis and push-to-talk recognition; exact text fallback always available. Browser recognition is not baseline across browsers and may send audio to the browser vendor. Explain that before microphone activation. This path proves interaction wiring, not a production STT/LLM/TTS pipeline or low-latency target.
Phase B: Python async session service with explicit STT, LLM, and TTS adapters; benchmark a single real provider chain before adding alternatives.
Phase C: test LiveKit transport with a single authoritative playback path and timed avatar data. Keep transport and model providers replaceable behind explicit contracts.

## Voice interfaces
Recognizer emits partial/final input, speech_start/end, permission/error/end events. Speaker exposes speak(text, generation), cancel(), start/end/error callbacks. A session cancels old output before accepting new intent. Provider exceptions cannot mutate learner state. Recognition results are guarded by a request ID; abort/end/error invalidate old callbacks.

## Cancellation
One generation per output. An interrupt increments the generation, stops active speech, clears transient presentation state, and discards stale completion callbacks. It must not discard committed attempts. Listen action first interrupts output to reduce self-recognition. Stop listening, lesson change, session end, and unmount abort recognition. Initial browser mode is explicit push-to-talk, not automatic full-duplex barge-in.

## Future streaming loop
Client microphone → VAD/endpointing → incremental STT → response planner → streaming LLM text → sentence/phrase chunker → streaming TTS → authoritative client playout. Model task work is separate from speech. Short acknowledgment audio must not hide meaningful-response latency. Speculative work may draft but cannot record grades or progress. Bound queue length, outstanding TTS contexts, per-session tokens, and provider deadlines.

## Failures and observability
Unsupported recognition keeps text usable. Denied permissions show a user-actionable error and never auto-prompt again. No speech/network failure resets listening controls. No playable output preserves captions. Measure speech boundary, endpoint decision, generation first token, TTS first byte, actual playback, interruption, and wasted generation separately. Browser speech callbacks provide state indications, not proven speaker-output timings.

## Exit gates
Adapter tests prove cancel suppresses stale callbacks, unsupported speech degrades, and microphone shutdown occurs on every exit. A manual real-device test must separately validate permissions, actual audio output, echo, and cancellation; headless browser success is not voice quality evidence.
