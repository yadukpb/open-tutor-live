# Evaluation, operations, and delivery

## Honest status reporting
Every release distinguishes implemented behavior, mocks/prototype adapters, untested integrations, and planned features. No static demo metrics presented as measurements. No claims of educational improvement from simulated students. Browser speech is not an LLM conversation and is not proof of ultra-low latency.

## Test pyramid
Core unit tests: rational validation, comparison, misconception hints, invalid input, duplicate correct submit, session progression, save/restore, and stale event handling. Browser integration: complete five problems, retry wrong answer, hint ladder, representation change, transcript, end/restart, refresh/continue, speech unsupported, narrow viewport. Real voice device checks: permission, audible synthesis, recognition result, cancellation, speaker echo.

## Performance and quality
Use existing evaluation plan targets as hypotheses. Capture real client playout before reporting response latency. Benchmark warm/cold and concurrency independently. At least 60 versioned scenarios and repeated stochastic runs later; the local deterministic suite is not that benchmark. Publish model/config/network/hardware metadata, cost, failures, and sample counts. Add observability only around real events.

## CI and supply chain
Lock exact package versions; use npm ci, typecheck/build, and unit tests in GitHub Actions with read-only permissions. No provider keys required for default CI. Hosted provider experiments require an explicit cost cap and separate secret handling. Include bundle size review, third-party license audit, and asset provenance before release.

## Deployment
Development remains in the existing GitHub repository. Static browser prototype can build to apps/web/dist; hosted voice service requires its own deployment topology and credential service. Do not register unrelated hosting or publish an unfinished child-facing service by default. Document local commands and limitations first. User-facing preview uses the local Vite server.

## Cost controls
Prototype uses browser capabilities and no project-managed paid APIs. Future adapters meter audio duration, LLM tokens, discarded speculative output, and cost per completed exercise. Per-session duration, token, and concurrency caps must be enforceable server-side. Shut down provider work on disconnect after a bounded grace period.

## Sequencing
Deliver a tested text/board lesson and procedural avatar first while explicitly leaving M0 hosted-audio feasibility open. Next spike: real streaming provider plus authoritative playback and timing. After that, synchronize semantic board events, add richer adaptation and reviewed content, and run the held-out benchmark. No more than one unvalidated provider path at a time.
