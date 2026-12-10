# Human-speech end-of-turn diagnostic — 2026-12-10

## Data and method

Three deterministic English validation rows from [LiveKit eot-bench-data](https://huggingface.co/datasets/livekit/eot-bench-data), revision `ae834af9e9bddf73d1f550c190aaeb99bf31f523`. Attribution: LiveKit. Dataset license: CC BY 4.0. This corrects the earlier blanket Apache 2.0 description; code and audio licenses are separate.

Changes: audio resampled to mono PCM16 16 kHz, with four seconds of leading silence and five seconds of trailing silence per recording. The 56.2-second montage SHA256 is `c0097a00bcc905bba3eaaa452b291d01d54d9908d5cb41edef3617a2f2566e9a`. The importer records source hashes, row IDs, revision, modifications, attribution, and shifted pause labels in the manifest. Downloaded audio remains in ignored local benchmark results, not repository assets.

Actual Moonshine Small Streaming 0.1.6 ran through Chrome's file-backed microphone and the existing app input router, on Ryzen 5 5500U / Chrome 131. No ASR mocks. Qwen was not loaded; tutor responses were local rule responses or the generic fallback. Prior dataset conversation context was not supplied to the math tutor. This evaluates the current integration, not an official semantic-model leaderboard result.

Times use `performance.now()` relative to getUserMedia resolution as an approximate file origin. No physical microphone/speaker path or calibrated replay-alignment uncertainty. A playback callback indicates software playback, not acoustic output. Labels are dataset annotations; source speech boundaries were not independently re-annotated.

## Findings

| Row ID | Premature accepted commits / playback callbacks | Estimated true EOT → next accepted commit | Final commit observed |
|---|---:|---:|---|
| `en__875_82__user_turn_007` | 1 / 1 | 844 ms | Yes |
| `en__977_89__user_turn_010` | 2 / 2 | 637 ms | Yes |
| `en__633_9__user_turn_008` | 0 / 0 | 486 ms | Yes |

Two of three recordings triggered premature replies, three replies total. The test failed intentionally on those findings and retained `eot-report.json`. Final commits were observed for all three recordings. No percentile or generalized failure-rate claim is justified by three development examples.

For the first row, the first commit arrived at montage time 10,774 ms while true EOT was 16,500 ms. For the second, commits at 35,059 and 36,061 ms preceded true EOT at 37,000 ms. These are material early decisions relative to the annotated timeline, not tiny threshold-boundary differences. The third row committed at 50,186 ms versus EOT at 49,700 ms.

## Implication

The current router immediately accepts each completed Moonshine phrase as a learner turn. Acoustic phrase completion does not reliably establish that a person has finished speaking. Lowering the silence threshold to chase latency would need evidence that it does not increase these premature replies.

Next implement a separately measured turn-completion policy that can hold intermediate phrases, incorporate continued speech/context, and explicitly commit a learner turn. Keep ASR finals as recognizer evidence rather than directly equating them with accepted learner turns. Compare candidate semantic turn detection and a conservative phrase-assembly baseline on development data, then test on held-out recordings. Worker isolation remains useful for responsiveness but does not solve the decision to speak.

## Reproduce and evidence

See [human-speech replay commands](../benchmarks/voice/README.md). Local artifacts are in `benchmark-results/voice/eot-first/voice-eot-*/eot-report.json`; the montage and attribution manifest are `benchmark-results/voice/eot-english.wav` and `.json`. Browser callbacks contain timestamps only. Audio/transcripts are not added to application telemetry.

Build and eight evaluation/fixture regressions passed. The actual human-speech diagnostic failed on early commits as documented; it must not be presented as a production pass.

## Phrase-assembly correction

The first regression rerun with the new phrase assembler passed all three recordings. Zero premature accepted commits and zero premature playback callbacks; no final turn was missed. Local raw evidence is in `benchmark-results/voice/eot-assembled/voice-eot-*/eot-report.json`.

| Row | Before: premature replies | After: premature replies | After: estimated EOT → accepted commit |
|---|---:|---:|---:|
| `en__875_82__user_turn_007` | 1 | 0 | 2664 ms |
| `en__977_89__user_turn_010` | 2 | 0 | 2425 ms |
| `en__633_9__user_turn_008` | 0 | 0 | 2291 ms |

The fix buffers completed phrases, cancels the pending commit on continued partial speech or line-start evidence, and joins the subsequent finals. A 1800 ms grace after the last general-speech final prevents these observed cutoffs; standalone lesson controls take a 250 ms path and explicit stop commands remain immediate. Cancellation, capture failure, and shutdown discard buffered input. This is a conservative baseline, not a semantic model. It trades approximately 1.8 seconds of additional general-turn delay for correctness on these development cases and does not meet the sub-second target. Long thinking pauses can still exceed this grace. Do not present a regression pass on the same three rows as held-out validation or a production benchmark.

Next compare semantic turn-completion policies against this baseline on distinct recordings, reporting both premature reply rate and latency. Do not simply shorten the grace to reproduce the earlier low delay.

## Trained Smart Turn + worker ASR integration

The worker/Smart Turn v3.2 CPU integration was run on the same three development recordings. The diagnostic required actual `turn.model_ready` and `turn.complete`/`turn.hold` events, so the conservative fallback alone could not produce a passing result. All three had zero premature commits, zero premature playback callbacks, and no missed final commit.

| Row | Estimated EOT → accepted commit |
|---|---:|
| `en__875_82__user_turn_007` | 4243 ms |
| `en__977_89__user_turn_010` | 933 ms |
| `en__633_9__user_turn_008` | 992 ms |

Two rows improved substantially over the fixed 1800 ms grace; the first was slower because the model repeatedly predicted incomplete before eventually completing. This is not a uniform latency win. Raw local report: `benchmark-results/voice/eot-smart-turn-worker/voice-eot-*/eot-report.json`. Source hashes and attribution are retained in the report's manifest. These are callback-based development regressions, not acoustic or held-out production results. See [runtime implementation](VOICE-RUNTIME.md).
