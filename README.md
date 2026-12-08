# Open Tutor Live

An open-source real-time tutor that listens, speaks, draws, and reacts through an expressive avatar. Built around a shared whiteboard, an explicit learner model, and measurable conversation latency.

**Status: planning. No application, live demo, benchmark results, or learning-outcome claims exist yet.**

## The experience

A learner compares fractions on a shared board. The tutor asks a question, listens to the explanation, validates the answer, and offers a smaller hint when needed. The learner interrupts: “Show me with pizza.” The tutor stops its current speech and queued animations, changes the representation, and resumes from the current board state.

Expressions communicate the tutor's own interaction state: listening, explaining, waiting, encouraging. Student webcam emotion inference is outside the MVP.

## First release

- One English fractions module: part–whole relationships, equivalence, and comparison.
- Browser voice conversation with interruption handling and text fallback.
- Original/licensed 3D avatar rendered locally, with streaming lip-sync.
- Structured, validated fraction diagrams and learner interactions.
- Explicit skill state, exact answer checks, and a bounded hint policy.
- Reproducible tests for interruptions, stale events, mathematical correctness, and timing.

Open-source application code does not mean free or open-weight model services. Hosted speech/LLM dependencies and cost will be documented. No affiliation with Gates Foundation, Goblins, Loora, or other tutor products is implied.

## Read the plan

1. [Product scope and acceptance criteria](docs/PRODUCT.md)
2. [Architecture and synchronization contract](docs/ARCHITECTURE.md)
3. [UI and interaction specification](docs/UI.md)
4. [Latency and evaluation methodology](docs/EVALUATION.md)
5. [Implementation milestones](docs/ROADMAP.md)
6. [Research and dependency decisions](docs/RESEARCH.md)

## Proposed stack

React + TypeScript + Vite; Three.js/TalkingHead candidate avatar; Python async services; LiveKit candidate WebRTC transport; PostgreSQL for persisted learner state. Select exact speech providers and playback ownership through the first prototype. Redis and distributed workers are deferred until justified by measured load.

## Performance goals—not results

For warm, simple tutoring turns on a declared reference setup: median speech-end to meaningful audible reply below 700 ms; p95 below 1.2 s; p95 interruption-stop below 200 ms. These are stretch goals to validate, not guaranteed requirements for every reasoning-heavy turn. Publish actual results and failures.

## Development

There is no install or run command yet. Begin with milestone M0; do not create a large framework scaffold before resolving the audio/avatar integration risk.

Code contributed to this repository is MIT licensed. External model weights, voices, avatar meshes, animation assets, and services retain their separate licenses and terms.
