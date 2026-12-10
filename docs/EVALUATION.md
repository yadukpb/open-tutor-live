# Evaluation and latency plan

All numbers below are proposed targets, not measured results.

The [runnable voice evaluation framework](../benchmarks/voice/README.md) includes opt-in browser traces, an acoustic annotation contract, scenario matrix, offline report generation, and scorer regressions. Use it to publish actual results; synthetic traces and browser playback callbacks cannot establish audible latency.

## Definitions

- Response latency: end of learner speech to first meaningful tutor speech audible at the browser output. Filler sounds do not count. Report detector uncertainty and the method used to label true speech end.
- Interruption-stop latency: onset of a deliberate interruption to cessation of old tutor audio at browser output.
- False cutoff: tutor responds before a learner's intended turn is complete.
- False interruption: acknowledgment, cough, or unrelated noise stops tutor speech.
- AV alignment: difference between audible phoneme timing and corresponding avatar mouth movement.
- Board alignment: difference between intended spoken reference timing and the relevant board highlight.

Provider first-byte and server-generation latency are diagnostic metrics, not substitutes for user-observed response time.

## Reference environment

Publish machine/CPU/GPU, browser/version, audio device, headphones versus speakers, server region, model identifiers, transport, endpointing configuration, concurrency, RTT/jitter, sample rate, and warm/cold condition. Use browser monotonic timestamps and audio presentation timing. Do not subtract server and browser clocks without a synchronization/error model. Corroborate with a captured output recording for a sampled subset.

## Target gates

| Metric | Initial target | Scope |
|---|---|---|
| Meaningful reply latency | median <700ms; p95 <1.2s | Warm simple turns, declared setup |
| Interruption stop | p95 <200ms | Deliberate barge-in, measured output |
| AV alignment | p95 absolute error <100ms | Viseme-capable path; validate method |
| Board highlight alignment | p95 absolute error <150ms | Explicit synchronized references |
| Exact grading | 100% on reviewed valid/invalid fixtures | Deterministic validator |
| Stale-generation mutations | Zero | Cancellation/reconnect fault suite |

Reasoning-heavy turns report a separate distribution; do not hide them from the overall report. Track cold startup and avatar load separately. Relax unachievable goals explicitly with evidence; do not redefine metrics to pass.

## Scenario suite

At least 60 versioned scenarios: 15 content/teaching, 15 turn-taking, 10 synchronization, 10 degraded-service, and 10 state/reconnect cases. Include:

- Long thinking pause; short answer; “uh-huh”; correction mid-explanation.
- Equivalent unreduced fraction; denominator zero; common misconception.
- Representation change while speech is queued.
- Interruption just before an old board mutation arrives.
- Slow STT; TTS disconnect; duplicate event; reordered event; provider retry.
- Avatar fails to load; browser suspends audio; session reconnects.
- Learner requests the answer directly; asks an off-topic question; corrects a misheard number.

Use consented human recordings plus reproducible synthetic fixtures; disclose the mixture. Test noisy inputs and speaker echo. Keep development and held-out evaluation scenarios separate. Run each stochastic scenario at least five times; publish counts, per-run results, and uncertainty, not a single best run. Quantiles need larger samples; target at least 200 qualifying simple turns for the latency report and disclose sample size.

## Baselines and experiments

Compare fixed endpointing vs semantic endpointing, speculation off vs on, avatar off vs on, and one alternate speech provider using the same scenario set. Change one factor at a time initially. Record both latency and premature-response/error rates. Use a simple rule-based teaching policy before evaluating adaptive alternatives.

Review tutoring against a human rubric: mathematical correctness, relevant question/hint, appropriate answer disclosure, grounding in current board, and response length. Report automated and human judgments separately. Simulated students cannot establish real educational benefit. A small consenting-adult usability pilot can identify interaction failures; learning-efficacy claims require a separate study.

## CI and release evidence

Per change: schema compatibility, exact math, state transitions, cancellation, deduplication, and deterministic replay tests. Browser checks cover mute, text fallback, board keyboard use, reconnect, and stale playback. Paid provider evaluations run manually or on a cost-capped schedule with secrets; no API keys required for the default test suite.

Each published report includes commit, dataset/config hashes, raw redacted event traces, failures, sample counts, costs per minute and successful exercise, median/p95 values, and known measurement limits. One failed call should become a versioned regression fixture.
