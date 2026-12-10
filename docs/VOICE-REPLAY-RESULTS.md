# Real-ASR synthetic replay — 2026-12-10

This is the first actual Moonshine microphone replay diagnostic for this iteration. No recognition mock is used. These results measure estimated fixture speech end to browser callback, not physical audible output or production latency.

## Setup

- Ryzen 5 5500U, Linux 6.8.0-149, system Chrome 131.0.6778.264.
- Moonshine Small Streaming, `@moonshine-ai/moonshine-wasm` 0.1.6; local Qwen not loaded. The reply is the deterministic first fraction hint via browser speech/local eSpeak fallback.
- Real Chrome getUserMedia/AudioWorklet/ASR with a fake file-backed microphone. Requested AEC, suppression and AGC follow the app configuration; this setup does not test acoustic echo or a physical input device.
- eSpeak `en-us`, 145 wpm, “give me a hint”, mono 22050 Hz PCM. Four-second leading silence and 25-second trailing silence. Clean-source speech ends at 4916.10 ms, estimated by amplitude threshold. No calibration of fake-capture scheduling uncertainty.
- Noise is seeded uniform random signal, specified by peak dBFS, not SNR or real-room noise level.
- Each replay uses a new browser context. Do not interpret repeat runs as warm ASR/model starts. Clean capture setup took tens of seconds with model initialization/download, separate from response timing.
- Git HEAD `68f5ab51757d959f492e469bcc69cdf68b0c188b`, with uncommitted task changes. This is development evidence, not a released-version result.

## Observations

| Input | Runs | Estimated speech-end → ASR commit | Commit → playback callback | Task outcome |
|---|---:|---|---|---|
| Clean synthetic speech | 3 | 789–816 ms | 37–46 ms | All reached a reply; the two repeat runs explicitly verified the correct hint |
| Uniform noise, peak −30 dBFS | 2 | 787–798 ms | 37–38 ms | Both failed: “Give me a kid” was recognized and a generic fallback was spoken |
| Uniform noise, peak −45 dBFS | 1 | 805 ms | 33 ms | Correct hint; no extra input commit over the following ten seconds |

Clean combined response-callback estimates were 826, 834, and 862 ms. The −45 dBFS run was 838 ms. Do not pool failed noisy replies with correct hints to present a favorable latency distribution. Counts are far below the evaluation release gates; no p95 claim or production pass is justified.

Only the final quieter-noise run includes the added ten-second trailing-window assertion. Earlier runs checked the response then ended; they do not establish silence robustness. No barge-in, accents, background conversation, native Qwen response time, or long-session result is inferred from these runs.

## Local raw evidence

Saved under ignored `benchmark-results/voice/`:

- `clean-first/real-asr-report.json`
- `clean-repeats/voice-real-asr-*/real-asr-report.json`
- `noise-minus30/voice-real-asr-*/real-asr-report.json`, with browser error context showing the misrecognition.
- `noise-minus45/voice-real-asr-*/real-asr-report.json`

Fixture SHA256 values:

| Fixture | SHA256 |
|---|---|
| Clean | `2dba68b281fb2b707a4cdc46ed49c3ddf03a8c6784036ac16f57561489879f11` |
| −30 dBFS | `3e629948ceb74bfbfaf15f3acedaaa96376223afefe9fdf7f26d1bfbd74692b6` |
| −45 dBFS | `33bbbdbc6ca842b0bfa84d951562afb4f19dea9c8b545d295e9067fb7ee9682e` |

## Next experiments

Compare ASR model size and capture suppression/AGC one variable at a time on a larger development set, then validate on held-out human speech. Do not map the misrecognized word “kid” to a hint command to fix this fixture. Add independent acoustic output capture and native inference before claiming end-to-end response latency. See [replay commands and recording protocol](../benchmarks/voice/README.md).
