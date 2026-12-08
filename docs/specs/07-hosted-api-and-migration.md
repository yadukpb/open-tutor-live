# Hosted API and migration specification

This is the next-stage contract proposal, not an implemented backend.

## Endpoints

| Endpoint | Input | Output / invariant |
|---|---|---|
| POST /v1/sessions | content version, locale, transport, client capabilities | Session ID, expiry, short-lived connection credential, canonical snapshot |
| GET /v1/sessions/:id | Authorized session capability | Confirmed snapshot and revision; no old audio |
| POST /v1/sessions/:id/attempts | exercise ID, answer enum, expected revision, idempotency key | Authoritative grade, new revision, response plan |
| POST /v1/sessions/:id/interrupt | generation and turn ID | New generation; durable attempts preserved |
| POST /v1/sessions/:id/end | expected revision | Final summary; closes provider work |
| DELETE /v1/sessions/:id | Authorized session capability | Removes persisted personal session state per retention contract |

For a browser prototype migration, keep the pure content/grading fixtures as cross-language golden cases. Reimplement a Python controller behind the same contract; do not maintain two independently evolving grading policies. The frontend becomes a client of canonical snapshots and receives validated response plans. Offline local mode remains visibly separate.

## Response plan

A response plan includes lesson revision, tutoring action (ask/hint/explain/advance), approved mathematical facts, supported representation, allowed board commands, and voice style. The language model may phrase those facts but cannot change the exercise or grade. Parse model tool proposals with strict schemas and compare against the approved plan.

## Stream envelope

Protocol version, event ID, session ID, turn ID, utterance ID, generation, sequence, expected scene revision, event type, payload. Allowed type families: input.partial/final, tutor.text/audio_timing, board.command, avatar.visemes/expression, session.snapshot/error. Use a reliable channel for durable state; transient timing events may be dropped according to their TTL. Reject unknown types or versions instead of guessing.

## Concurrency and recovery

One authoritative writer per session. Database transaction records an attempt and revision once, guarded by idempotency key. Revision conflicts return a typed 409 with a fresh snapshot. On reconnect, increment presentation generation and clear queued audio; resume from a snapshot only. Tool cancellation does not roll back a committed attempt. Transient highlights are not persisted as learning state.

## Error model

Each error carries stable code, retryable boolean, safe user message, correlation ID, and optional retry-after. Codes include unsupported_protocol, invalid_input, revision_conflict, expired_session, provider_unavailable, quota_exceeded, and content_unavailable. Errors never expose provider keys, raw prompts with private data, or internal stack traces to the learner.

## Operational gates before hosted release

Capability-scoped authorization; allowed WebSocket origins; capped message/audio size; per-IP/session rate limits; per-session duration and token budgets; bounded provider queues; graceful shutdown; secrets from server environment; redacted traces; explicit recording consent; deletion workflow; region and latency documentation. Guest demos need abuse protection even without user accounts.

## Experiment plan

Implement one provider chain, compare its no-avatar and avatar paths, then test the alternate transport. Do not launch multiple provider abstractions before measuring the first. Continue using mocks for CI; real-provider suites use separate cost-capped credentials and produce a benchmark report.
