# Implementation roadmap

Planning estimate: 5–7 focused engineering weeks for a credible demo, contingent on provider access, avatar licensing, and the M0 playback spike. Completion is tracked below and in [current status](STATUS.md). M0 remains open; the first local slice implements part of M1 independently. The [target experience](TARGET-EXPERIENCE.md) is a Loora-level photorealistic tutor with Nora-level conversational timing; the portrait preview is a temporary visual reference.

## M0 — Technical feasibility (3–4 days)

- [x] Create an original fictional avatar portrait and record provenance; verify the selected live renderer's model and detector terms before deployment.
- [ ] Spike a photorealistic talking-head renderer using a licensed portrait; compare Ditto and MuseTalk on actual available hardware.
- [ ] Pin candidate SDKs and verify their current streaming and interruption APIs.
- [ ] Compare one cascaded speech path with and without a local avatar.
- [ ] Resolve one audio owner/clock, echo cancellation, and browser autoplay constraints.
- [ ] Capture warm/cold end-to-end timings; check timed visemes from the chosen provider.
- [ ] Write an architecture decision record for transport/playback ownership.

Exit: a spoken exchange, correctly stopped on interruption, with a synchronized mouth and a recorded measurement. If this fails, continue with avatar-off voice and solve the integration before broader feature work.

## M1 — Product/UI vertical slice (week 1)

- [x] React learning room, responsive board-first layout, caption and input controls.
- [x] Typed fraction scenes, exact grading, 5 authored items, three hint levels (independent content review still pending).
- [ ] Single session controller and protocol schemas.
- [ ] Voice + text share lesson state; keyboard interaction works.

Exit: one complete guided fraction exercise with a substantive voice response and an accessible text alternative.

## M2 — Synchronized expressive tutoring (week 2)

- [ ] Add utterance IDs, playback offsets, visemes, expressions, and scene events.
- [ ] Enforce generation IDs, expected scene versions, and deduplication.
- [ ] Stop old audio and transient visuals together on interruption.
- [ ] Implement listening/waiting/explaining/encouraging states and reduced motion.

Exit: interrupt an explanation, ask for a new representation, and verify no stale audio or visual event leaks into the new turn.

## M3 — Adaptive lesson and persistence (week 3)

- [ ] Complete 30-item reviewed fraction content bank and misconception tags.
- [ ] Rule-based skill evidence and independent mastery checks.
- [ ] Persist confirmed exercise/attempt state in PostgreSQL.
- [ ] Reconnect snapshots, avatar fallback, TTS/STT failure behavior.

Exit: 10-minute lesson survives reconnect and reports demonstrated skills without fabricated mastery.

## M4 — Benchmark and optimize (week 4)

- [ ] Build 60-scenario suite and held-out split.
- [ ] Instrument browser-observed output and validate timing methodology.
- [ ] Run endpointing/speculation experiments and alternate provider comparison.
- [ ] Publish latency/correctness/cost distributions and failed cases.

Exit: a reproducible report; identify misses against the target honestly and prioritize measured bottlenecks.

## M5 — Public demo and open-source release (week 5+)

- [ ] Adult usability sessions with explicit recording choice.
- [ ] Finish empty/error/loading/offline states and responsive/keyboard checks.
- [ ] Document setup, BYO API keys, cost controls, deployment, and data deletion.
- [ ] Audit third-party asset/model/provider licensing; add required notices.
- [ ] Produce a 3-minute demo showing an actual interruption, misconception, and recovery.
- [ ] Release version 0.1 with known limitations and benchmark artifacts.

## First implementation issues

1. Spike authoritative audio playback and timed viseme integration.
2. Define protocol 0.1 and interruption invariants with replay fixtures.
3. Create reviewed fraction content schema and exact validator.
4. Design and implement the learning-room vertical slice.
5. Create benchmark recording manifest and reference measurement setup.

## Risk register

| Risk | Response |
|---|---|
| Two independent playback clocks | Resolve in M0; one output owner |
| Missing provider timing data | Provider adapter or documented degraded lip-sync |
| Cloud latency tails | Region experiments, streaming, separate warm/cold reporting |
| Tutor confidently teaches wrong math | Exact validation, reviewed content, human rubric |
| Avatar dominates schedule | Timebox the photorealistic renderer spike; retain portrait and avatar-off fallback and do not claim Loora parity |
| “Open source” depends on paid APIs | Explicit dependencies, mock mode, later local adapters |
| Overstated student emotion/learning claims | No webcam emotion scoring; evidence-based skill reporting |
| Scope grows into school SaaS | Local/adult demo first; separate deployment decision |
