# Voice runtime and turn management

## Runtime contract in the current browser build

Moonshine completed lines are now phrase evidence rather than immediate learner turns. The phrase assembler buffers general speech, cancels its pending commit when a fresh partial or line-start event arrives, and joins subsequent finals. Clear standalone lesson controls have a 250 ms confirmation window; general speech uses a conservative 1800 ms grace period after the last final. Stop/wait/pause/cancel clears buffered input and interrupts immediately. Capture stop, failure, and unmount cancel pending commits. This is a timing baseline, not semantic end-of-turn detection: it adds latency, may still cut off long unobserved thinking pauses, and needs held-out evaluation before broader claims.

The current implementation is a cascaded, local pipeline: the user starts the mic explicitly; Moonshine Small Streaming produces partial text and committed phrases; partial text can stop tutor audio and abort the local Qwen generation; committed text goes through exact lesson commands before open-ended questions reach Qwen; streamed Qwen text is split into sentence chunks for browser speech. The recognizer remains open for the conversation, including while tutor output plays. It is continuous listening with transcript-driven interruption, not a native audio-to-audio duplex model.

The app must keep the speech model and capture session alive across turns. Cancel and restart requests are generation-guarded and serialized around an in-flight start/stop. A permission/model setup failure clears the requested-listening state and leaves typed input usable. Mic errors should be translated into actionable permission, missing-device, busy-device, or generic recovery guidance; never leave the live UI marked as listening after capture fails.

ASR phrase context is biased toward lesson terms (fraction, numerator, denominator, thirds, fourths, bars, circles) to reduce errors on short math turns. This is a vocabulary hint, not a validator: all answers still pass exact parsing/grading. The SDK retains its default 500 ms update floor and adaptive compute backpressure. The earlier 250 ms JavaScript override was removed: the native engine also has an update gate, so overriding only the JavaScript interval did not establish a latency improvement. Keep Small Streaming until representative devices show a better latency/accuracy tradeoff.

Barge-in uses browser echo cancellation plus partial-text overlap filtering and normally requires at least two words in a partial transcript. Explicit single-word stop/wait/pause/cancel commands interrupt immediately on recognition and do not generate a tutor reply. Brief acknowledgments such as “okay”, “uh huh”, and “I see” are ignored during active output or generation, but meaningful short answers remain available while waiting for a learner answer. This is a conservative text policy, not semantic or acoustic speaker identification. Validate with speakers, headsets, quiet speakers, background conversation, and noisy rooms.

Silence and punctuation-only transcripts never start a turn. No silence timer fabricates a learner answer, changes the board, or repeatedly prompts the learner. Committed line IDs are deduplicated with bounded memory. Ending live talk cancels the active response as well as capture. Browser noise suppression remains requested; nearby intelligible speech can still be recognized as learner speech. Distinguishing a television or another person requires a tested voice-isolation/turn-detection stage and acoustic evaluation; a regex or energy threshold cannot establish that distinction.

Reference: [LiveKit turn handling](https://docs.livekit.io/agents/logic/turns/) distinguishes turn completion, interruptions, false interruptions, and noise handling. Our local transcript policy implements only a subset; no LiveKit semantic model is installed.

Development builds log mic-click-to-listening and committed-ASR-to-playback-start-callback durations without transcript content. The playback number ends at a browser `onstart`/`playing` event; it is diagnostic, not speaker-output latency. Do not present it as an end-to-end result. Record the stage boundaries in [Evaluation](../EVALUATION.md), and confirm first audible output and interruption cessation on physical devices. See [Architecture](../ARCHITECTURE.md) for production transport and failure contracts.

## Delivery phases
Phase A: browser speech synthesis and speech recognition with explicit turn-taking, plus exact text fallback. Recognition may send audio to the browser vendor; transcript and conversation text are processed by a local llama.cpp model using WebGPU when available and WebAssembly CPU otherwise. Disclose audio handling before microphone activation. This path proves interaction wiring, not a production STT/LLM/TTS pipeline or low-latency target.
Phase B: streaming on-device Moonshine STT, local streaming LLM, browser speech synthesis, and barge-in. The microphone remains active during output. A partial transcript interrupts active TTS and aborts current LLM generation; a committed transcript starts the learner turn. Speech and text stay in the browser. Validate echo cancellation and interruption behavior on the target laptop before claiming natural full-duplex quality.
Phase C: test LiveKit transport with a single authoritative playback path and timed avatar data. Keep transport and model providers replaceable behind explicit contracts.

## Voice interfaces
Recognizer emits partial/final input, speech_start/end, permission/error/end events. Speaker exposes speak(text, generation), cancel(), start/end/error callbacks. A session cancels old output before accepting new intent. Provider exceptions cannot mutate learner state. Recognition results are guarded by a request ID; abort/end/error invalidate old callbacks.

## Cancellation
One generation per output. An interrupt increments the generation, stops active speech, aborts the active LLM request, clears only its transient response, and discards stale completion callbacks. It must not discard committed attempts. The microphone remains open across listening, generation, and speech. Streaming partial ASR triggers barge-in; a final transcript starts a new learner turn.

## Future streaming loop
Current: client microphone → Moonshine streaming ASR → local Qwen LLM token stream → sentence chunker → browser speech synthesis. Browser echo cancellation is requested and transcript overlap is filtered while tutor audio is active. Model output cannot record grades or progress; exact fraction code remains authoritative. Real-time acoustic echo handling and end-to-end latency remain laptop measurements, not guaranteed results.

## Failures and observability
Unsupported recognition keeps text usable. Denied permissions show a user-actionable error and never auto-prompt again. No speech/network failure resets listening controls. When browser speech is unavailable or fails, the local Vite server can render WAV replies with the installed `espeak` command. Static deployments need browser speech or an equivalent speech endpoint. If neither works, captions remain available. Measure speech boundary, endpoint decision, generation first token, TTS first byte, actual playback, interruption, and wasted generation separately. Browser speech callbacks provide state indications, not proven speaker-output timings.

## Exit gates
Adapter tests prove cancel suppresses stale callbacks, unsupported speech degrades, and microphone shutdown occurs on every exit. A manual real-device test must separately validate permissions, actual audio output, echo, and cancellation; headless browser success is not voice quality evidence.
