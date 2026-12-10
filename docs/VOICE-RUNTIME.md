# Worker voice runtime and trained turn detection

## Run

```sh
npm ci
npm run prepare:voice-model
npm run dev
```

Open the lesson and start live talk. The preparation command downloads and verifies the pinned 8.7 MB Smart Turn v3.2 CPU ONNX model into `apps/web/public/models/` (ignored by Git). Run it before a production static build so the model is available on the same origin. A remote download is attempted if the local file is missing; if the trained model cannot load, recognition remains available with conservative phrase assembly. The evaluation trace distinguishes `turn.model_ready` from `turn.model_unavailable`.

## Local audio path

One getUserMedia stream feeds an AudioWorklet. The processor averages input channels and batches PCM; a streaming resampler preserves fractional phase across batches. A module worker owns Moonshine's recognizer/stream and the trained audio turn detector. An eight-second audio ring supplies the turn model without opening another microphone. Audio is not sent to a speech service in local mode.

ASR partials support captions and barge-in. Finals feed the phrase assembler rather than directly starting a response. The assembler asks Smart Turn whether the audio sounds complete, checks that the candidate has not changed while prediction runs, and holds/rechecks incomplete turns. Explicit standalone lesson commands use a short confirmation window. Stop commands clear pending input immediately. Model errors use the conservative baseline; repeated incomplete predictions eventually use a bounded conservative fallback. This prevents a broken predictor from waiting indefinitely, but the fallback can still cut off unusually long pauses.

The worker queue is bounded by pending audio duration. If it exceeds two seconds, capture stops with an actionable error rather than silently dropping words or growing latency without limit. Device-ended events, pending permission cancellation, startup failure, stop, and unmount release tracks and AudioContext resources. A worker or model failure never awards grades or changes lesson progress.

Smart Turn analyzes the last eight seconds at 16 kHz. Preprocessing retains the most recent audio, pads on the left, normalizes, and computes an 80×800 Whisper log-Mel input. Its output is a completion probability with the upstream 0.5 operating threshold. Browser inference performance and decision quality must be measured; model size is not a latency guarantee.

## Speculative generation

When local Qwen is loaded, a stable partial (300 ms without text change) or completed phrase may start a bounded private draft. Exact lesson commands do not speculate. Drafts use the same prompt/history/lesson snapshot as confirmed generation. A changed candidate aborts the draft; a changed lesson/history key prevents reuse. Only a matching draft accepted after learner-turn commit can feed visible text and speech. Grades, hints, progress and board mutations still occur through the existing exact lesson engine after confirmation.

The draft buffer is capped at 16,000 characters and local inference remains serialized through engine cleanup. No speculative text or audio is exposed before confirmation. This can reduce generation waiting time while a turn detector decides, but may spend extra compute on abandoned candidates. Trace events identify speculative starts and accepted drafts without logging their words.

## Hosted comparison

Open `/?voiceLab&voiceEval`. The lab provides local and OpenAI Realtime comparison sessions. It does not connect hosted speech to lesson grading or the board.

For hosted comparison, set **server-only** `OPENAI_API_KEY` and optionally `TUTOR_REALTIME_MODEL` in `.env.local`, then restart Vite. The model defaults to `gpt-realtime-2.1`. Do not use a `VITE_` API-key variable. Configuration alone makes no provider call. The user must select the hosted path and explicitly start the session; audio then travels to OpenAI and may incur charges.

The local session endpoint exchanges a browser SDP offer through `/v1/realtime/calls`; credentials and fixed session instructions stay on the server. It checks loopback access and request origin, bounds input size, times out requests, and limits handshake frequency/concurrency. This endpoint is for local evaluation, not authenticated public hosting. The client closes the comparison after two minutes. Add server-side account/session controls before exposing hosted voice beyond the local machine.

The lab owns a single selected microphone/audio route; ending a session closes tracks, data channel, peer connection and playback. Hosted provider events and local callback traces are diagnostic clocks, not physical audible output. Download traces and pair them with recorded input/output using the [evaluation protocol](../benchmarks/voice/README.md). There is no automatic recording or transcript upload in the trace exporter.

## Checks

```sh
npm test
npm run build
CHROME_PATH=/usr/bin/google-chrome npm run test:browser -- tests/browser/voice-chat.spec.ts tests/browser/voice-lifecycle.spec.ts tests/browser/voice-lab.spec.ts
VOICE_WORKER_TEST=1 CHROME_PATH=/usr/bin/google-chrome npm run test:browser -- tests/browser/voice-worker.spec.ts --workers=1
```

The worker test requires the actual trained model to load; it does not accept the fallback as success. Replay human speech with the existing `VOICE_EOT_TEST` command to check early/missed turns. Use separate held-out rows for validation. Hosted browser wiring tests mock signaling and never make paid calls. A live hosted latency comparison requires configured provider access plus acoustic measurement.

References: [Pipecat model](https://huggingface.co/pipecat-ai/smart-turn-v3), [inference contract](https://github.com/pipecat-ai/smart-turn/blob/main/inference.py), [OpenAI WebRTC](https://developers.openai.com/api/docs/guides/realtime-webrtc).
