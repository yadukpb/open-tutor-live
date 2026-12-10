# Voice evaluation framework

The local tutor has no measured acoustic latency result yet. This framework provides an opt-in browser event trace, a recording annotation contract, an offline scorer, and a repeatable scenario protocol. No provider credentials or extra Python packages are needed. It does not automatically label audio or simulate a real learner.

The first [real-ASR synthetic replay results](../../docs/VOICE-REPLAY-RESULTS.md) include clean and noisy runs, including recognition failures. Callback diagnostics are available; acoustic latency remains unmeasured.

The first [human-speech turn diagnostic](../../docs/VOICE-EOT-RESULTS.md) found premature responses on two of three English recordings. Its failing evidence is retained; this is a development smoke test, not a production benchmark.

## Run

1. Run `npm run dev` and open `http://127.0.0.1:4317/?voiceEval`. Use the normal microphone consent flow. Models downloading is a cold run; preloaded models are a warm run.
2. In DevTools, call `window.__voiceEvaluation.reset()` before the scenario and save `JSON.stringify(window.__voiceEvaluation.snapshot())` afterward. Capture start, ASR partial/commit, interruption detection, cancel requests, and playback callbacks are diagnostic events only. The trace is bounded to 10,000 events, reports truncation, contains no audio or words, and is never uploaded. Reload without `voiceEval` to disable collection.
3. Separately capture consented learner input and actual tutor output on two channels with a common recording clock. A digital loopback measures software output; a physical microphone near the speaker includes the device/room path. Declare which one you used. A fake Chrome microphone, virtual speaker, or mocked ASR must be identified as synthetic. Do not substitute a `playing` event for captured audio.
4. Copy `annotations.template.json` to `benchmark-results/voice/run.json`. Fill metadata, record the fixture SHA256 and scenario/run IDs, and annotate observations using the contract below. Keep recordings in ignored `recordings/`; do not commit voices or private transcripts.
5. Run `python3 scripts/evaluate-voice.py benchmark-results/voice/run.json --output benchmark-results/voice/report.json`. Exit 0 means gates passed with sufficient coverage on reviewed recordings. Exit 2 means a failed gate, insufficient evidence, synthetic data, or invalid input; inspect the error/report. Empty templates intentionally cannot produce a benchmark.
6. Run scorer regressions with `python3 -m unittest discover -s tests -p 'test_voice_evaluation.py'`. Run voice UI lifecycle coverage with `CHROME_PATH=/usr/bin/google-chrome npm run test:browser -- tests/browser/voice-lifecycle.spec.ts`.

## Real ASR replay (opt-in diagnostic)

Generate a synthetic fixture and replay it through actual Moonshine in Chrome:

```sh
npm run eval:voice:fixture -- benchmark-results/voice/clean-hint.wav
VOICE_AUDIO_FIXTURE="$PWD/benchmark-results/voice/clean-hint.wav" CHROME_PATH=/usr/bin/google-chrome npm run test:browser -- tests/browser/voice-real-asr.spec.ts --workers=1
```

Requires `espeak` and Chrome. Moonshine may download its models on first use; allow up to four minutes. The test does not load Qwen: it checks that the synthetic voice requests the first lesson hint through real capture/ASR and reaches a playback callback. It writes `real-asr-report.json` under `test-results/`, including failure evidence rather than silently skipping a broken real model. Without `VOICE_AUDIO_FIXTURE`, ordinary browser CI skips this expensive opt-in test.

Generate a second fixture with `--noise-dbfs -30` to mix seeded uniform noise (peak dBFS, not speech-relative SNR). Keep results separate. Repeated runs currently use fresh browser contexts; they must not be called warm-model benchmarks. The clean-source threshold defines approximate fixture speech boundaries; capture origin, real-time replay scheduling, and ASR endpointing add uncertainty. These reports are explicitly synthetic callback diagnostics and cannot be submitted directly to the acoustic scorer as reviewed recordings.

## Human speech end-of-turn replay

```sh
npm run eval:voice:eot-fixture -- benchmark-results/voice/eot-english.wav --count 3
VOICE_EOT_TEST=1 VOICE_AUDIO_FIXTURE="$PWD/benchmark-results/voice/eot-english.wav" CHROME_PATH=/usr/bin/google-chrome npm run test:browser -- tests/browser/voice-eot.spec.ts --workers=1
```

The importer fetches a bounded English development sample from LiveKit's dataset viewer. It verifies that audio URLs match the repository revision, hashes sources/output, and preserves row IDs, CC BY 4.0 attribution, changes, and pause labels. Audio and manifests stay in ignored `benchmark-results/`; do not describe them as synthetic voices. This corrects an earlier blanket Apache 2.0 description: the dataset card currently lists CC BY 4.0 for the audio; harness code licensing is separate.

The test uses real ASR with file-backed browser capture, preserves intra-turn pauses, and writes `eot-report.json`. It distinguishes raw ASR finals from accepted input and playback callbacks. Early or missing accepted commits fail the diagnostic while retaining evidence. Timing alignment is approximate; prior conversation context is not fed to our tutor, so this is a current-router integration diagnostic rather than an official LiveKit leaderboard result. Do not tune on these rows then report them as held-out evaluation. The default three-row selection is a smoke sample, not statistical evidence or broad-language coverage.

## Annotation contract

Each observation has `scenario` (stable string), `run` (repetition ID), `condition` (`warm`/`cold`), `kind` (`reply`, `interruption`, `silence`, `noise`, `backchannel`), `start_ms`, `end_ms`, and reviewer booleans `unexpected_output` and `false_stop`. All times use the same recording timeline, never a server clock or browser performance clock. Optional diagnostic browser traces remain separate. All observations in a file share its metadata; use separate files for different models/devices/processing settings.

- For `reply`, start is the annotated learner speech end. `first_meaningful_audio_ms` is the first audible task-relevant response, or null if absent. A filler or acknowledgment alone does not qualify. End must cover the response or the full deadline for a missing/late response. A `premature_reply` reviewer boolean is required: set true if the tutor started before the learner's intended turn ended; do not turn overlap into a fast positive latency. Include missed replies in the denominator.
- For `interruption`, start is deliberate learner interruption onset during confirmed tutor playback. `old_audio_stopped_ms` is the last old-generation audio cessation, or null if the tutor failed to stop. Listen for stale audio resuming later and label it as unexpected output. Record a long enough window to detect a resumed tail; use at least ten seconds.
- For silence/noise/backchannel, start/end bound the entire stimulus window. Mark unexpected speech or unintended output stop. Silence alone must not mutate the lesson or invent a reply. Observe at least ten seconds after a noise stimulus.
- Mark `false_stop` when an incidental event stops Asha; mark `unexpected_output` for unsolicited speech, stale output, or a reply to echo. Keep reviewer notes and evidence paths as extra fields. Review ambiguous boundaries with a second listener and report timing uncertainty.

Scoring reports nearest-rank p50/p95/max, sample counts, response rate, misses, premature replies, ignored interruptions, unexpected output, and false stops. Warm/cold results never mix. Latency quantiles cover successful timely responses, while failures are explicitly counted. Initial goals are p95 response ≤1200 ms and p95 barge-in stop ≤200 ms; these are stretch goals, not claims. A pass needs at least 200 reply and 50 interruption observations per condition plus all five scenario kinds; any observed miss, false stop, premature reply, or unexpected output fails the strict gate. These are initial gates, not a statistical guarantee. Publish failure counts and uncertainty rather than only a green result.

## Scenario matrix

Repeat each relevant stimulus at least five times, using held-out recordings distinct from tuning audio. Build to the minimum sample coverage before publishing quantiles.

| ID | Kind | Stimulus / review |
|---|---|---|
| reply-rule | reply | Short answer and hint; exact grading, response latency |
| reply-model | reply | Open-ended fraction question; verified mathematical answer |
| thinking-pause | reply | Mid-sentence pause of 0.3, 0.8, 1.5, 3 seconds; no premature response |
| correction | reply | “one half… sorry, two thirds”; grade intended answer |
| stop-single | interruption | “stop”, “wait”; output ceases, mic stays active |
| interrupt-phrase | interruption | New question during speech and during generation; no stale tail |
| silence-idle | silence | 30 seconds of silence, no fabricated reply |
| room-noise | noise | Fan, keyboard, door/cough; no false stop or reply |
| competing-speech | noise | TV/other speaker; measure false response, do not claim isolation |
| speaker-echo | noise | Asha on speakers at low/medium/high volume; no self-reply |
| acknowledgment | backchannel | “uh huh”, “okay”, “I see”; output continues |
| quiet-accent | reply | Quiet voice and varied English accents; include short math answers |

Also run: denied/pending permission, cancel then late permission acceptance, missing/unplugged mic, autoplay blocked, model download interrupted, CPU-only inference, background tab/sleep, 20-minute session, duplicate final events, end-session during playback, renderer unavailable. These require lifecycle/lesson-state assertions alongside acoustic labels. Review exact grading, preserved exercise state, and mathematical quality separately; a fast wrong answer is a failure regardless of its latency. Compare noise suppression on/off, headphones/speakers, avatar on/off, and CPU/GPU one variable at a time. Noise mixing at fixed SNR is a reproducible software test but cannot establish speaker echo cancellation in a physical room.

## Sources reviewed

- [OpenAI voice evaluation example](https://github.com/openai/openai-cookbook/blob/main/examples/audio/voice_agent_evaluation.md): continuous conversations, acoustic response eligibility, deadlines, and task success. Its qualifying preamble metric differs from this framework's meaningful-response metric; do not compare them directly.
- [LiveKit eot-bench](https://github.com/livekit/eot-bench): evaluates at real pauses and balances early cutoffs against endpointing delay.
- [TurnBench](https://github.com/SesameAILabs/turnbench): separate end-of-turn and interruption recall, false positives, and latency. Dataset licenses must be reviewed before reuse; no external recordings are bundled here.
- [LiveKit turn handling](https://docs.livekit.io/agents/logic/turns/): noise, backchannels, false interruptions, and turn detection are separate behaviors requiring separate checks.
