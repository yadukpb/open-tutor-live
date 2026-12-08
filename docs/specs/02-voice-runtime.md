# Voice runtime and turn management

## Delivery phases
Phase A: browser speech synthesis and speech recognition with explicit turn-taking, plus exact text fallback. Recognition may send audio to the browser vendor; transcript and conversation text are processed by a local llama.cpp model using WebGPU when available and WebAssembly CPU otherwise. Disclose audio handling before microphone activation. This path proves interaction wiring, not a production STT/LLM/TTS pipeline or low-latency target.
Phase B: measure a real streaming on-device STT/LLM/TTS chain, replacing browser speech recognition and synthesis behind explicit adapters.
Phase C: test LiveKit transport with a single authoritative playback path and timed avatar data. Keep transport and model providers replaceable behind explicit contracts.

## Voice interfaces
Recognizer emits partial/final input, speech_start/end, permission/error/end events. Speaker exposes speak(text, generation), cancel(), start/end/error callbacks. A session cancels old output before accepting new intent. Provider exceptions cannot mutate learner state. Recognition results are guarded by a request ID; abort/end/error invalidate old callbacks.

## Cancellation
One generation per output. An interrupt increments the generation, stops active speech, clears transient presentation state, and discards stale completion callbacks. It must not discard committed attempts. Browser conversation mode is half-duplex: stop recognition on the final learner transcript, generate and speak the reply, then resume recognition. It does not support barge-in during Asha's speech.

## Future streaming loop
Target: client microphone → VAD/endpointing → incremental local STT → response planner → streaming local LLM text → sentence/phrase chunker → local streaming TTS → authoritative client playout. Current first step uses browser STT/TTS and local GPU LLM; complete model sentences are spoken as they arrive. Model output cannot record grades or progress; exact fraction code remains authoritative.

## Failures and observability
Unsupported recognition keeps text usable. Denied permissions show a user-actionable error and never auto-prompt again. No speech/network failure resets listening controls. No playable output preserves captions. Measure speech boundary, endpoint decision, generation first token, TTS first byte, actual playback, interruption, and wasted generation separately. Browser speech callbacks provide state indications, not proven speaker-output timings.

## Exit gates
Adapter tests prove cancel suppresses stale callbacks, unsupported speech degrades, and microphone shutdown occurs on every exit. A manual real-device test must separately validate permissions, actual audio output, echo, and cancellation; headless browser success is not voice quality evidence.
