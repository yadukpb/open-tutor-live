# Data, protocol, and security

## Session model
Canonical session: schema version, content version, exercise index, attempts, hint counts, solved exercise IDs, representation, and session status. Attempt: exercise ID, bounded answer enum, correct, and hints seen. Never persist raw audio or inferred emotion. Transcript is ephemeral in the first version; persisted summaries contain only structured lesson progress.

## Prototype persistence
Versioned localStorage key, strict restore validation, and explicit fresh/continue choice. Missing storage is a recoverable condition. Reject out-of-range exercise indices, unknown content versions, impossible solved lists, malformed attempts, and excess entries. UI preferences may persist separately. No promise of cross-device sync.

## Hosted evolution
PostgreSQL sessions/attempts/content versions. Optimistic scene revision and idempotency keys on durable writes. Short-lived session credentials; provider API keys remain server-side. Authorization must bind session IDs to a user/guest capability, not just possession of an easily guessable path. Rate-limit session creation and provider calls. Schema validation and bounded payload sizes before processing.

## Threat model
Model-generated commands are untrusted. Allowlist semantic board operations; never execute arbitrary JS/HTML/SQL. Treat learner input and retrieved content as data, not policy. Do not put credentials or full microphone recordings in traces. Reject malformed/future protocol versions. Protect websocket origins and authenticate before accepting expensive work. Do not add telemetry SDKs by default.

## Data lifecycle
Local prototype exposes reset/delete. Hosted pilot defines separate consent for recordings, exact retention period, export/deletion path, access controls, and incident handling. Benchmark fixtures require contributor consent and provenance. This is an adult demonstration initially; child-facing deployment needs a dedicated requirements and legal review based on deployment jurisdiction.

## Contracts and tests
Generation invalidation, deduplication, unknown type rejection, bounded offsets, stale scene revision rejection, and local snapshot validation get deterministic tests. Persist an attempt once even if feedback audio fails. No cloud data migration is needed for the local slice.
