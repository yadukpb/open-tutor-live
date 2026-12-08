# Open Tutor Live

An open-source real-time tutor that listens, speaks, draws, and reacts through an expressive avatar. Built around a shared whiteboard, an explicit learner model, and measurable conversation latency.

**Status: interactive prototype, streaming AI tutor replies, prerecorded talking sample, and optional live video client.** The browser transcribes a learner turn, the local Node service streams an OpenAI model response, browser speech speaks it, and the microphone resumes listening afterward. The exact fraction engine still owns grading and progress. Add a server-only API key to enable the model; without one, the rest of the lesson remains usable. A WebRTC integration can stream generated speech and facial video from a separately hosted GPU avatar service. See [fixed-audio demo](docs/FIXED-AUDIO-DEMO.md), [live avatar setup](docs/LIVE-AVATAR.md), and [current status](docs/STATUS.md).

## Run locally

1. Copy `.env.example` to `.env` and add `OPENAI_API_KEY` from your API project. The key is read only by the local Node service and is never sent to the browser.
2. Run `npm run dev` and open the printed Vite URL. This starts the tutor API and web app together.
3. Turn on the microphone, allow browser speech recognition, and talk to Asha. Each learner turn is sent as text to the configured model; the browser pauses recognition while Asha replies, then listens again. Headphones help avoid speaker echo.

The configured model is `gpt-5.4-mini` by default and can be changed with `OPENAI_MODEL`. API usage may incur provider charges. Browser speech recognition can also send audio to the browser's recognition provider.

## The experience

A learner compares fractions on a shared board. The tutor asks a question, listens to the explanation, validates the answer, and offers a smaller hint when needed. The learner interrupts: “Show me with pizza.” The tutor stops its current speech and queued animations, changes the representation, and resumes from the current board state.

Expressions communicate the tutor's own interaction state: listening, explaining, waiting, encouraging. Student webcam emotion inference is outside the MVP.

## First release

- One English fractions module: part–whole relationships, equivalence, and comparison.
- Browser voice conversation with interruption handling and text fallback.
- Original or licensed photorealistic avatar streamed live with speech and listening motion.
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
7. [Detailed implementation specifications](docs/specs/README.md)
8. [Implementation status and limitations](docs/STATUS.md)

## Proposed stack

React + TypeScript + Vite; Ditto/MuseTalk/TalkingHead candidate avatar renderers; Python async services; LiveKit candidate WebRTC transport; PostgreSQL for persisted learner state. Select exact speech providers and playback ownership through the first prototype. Redis and distributed workers are deferred until justified by measured load.

## Performance goals—not results

For warm, simple tutoring turns on a declared reference setup: median speech-end to meaningful audible reply below 700 ms; p95 below 1.2 s; p95 interruption-stop below 200 ms. These are stretch goals to validate, not guaranteed requirements for every reasoning-heavy turn. Publish actual results and failures.

## Run locally

Requires Node.js 22.12+ (tested on 22.13).

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4317/. No API keys needed. Choose Fraction A/B/equal, ask for a hint, switch bars/circles, or type a supported command. Voice explanations use browser synthesis. Optional microphone recognition depends on browser support and may send audio to its vendor; the app prompts before use and does not store recordings.

```sh
npm run build
npm test
```

For browser tests, install Chromium once:

```sh
npx playwright install chromium
npm run test:browser
```

Or use an existing Chrome installation: `CHROME_PATH=/usr/bin/google-chrome npm run test:browser`. The test runner starts the preview server if needed. Tests cover a full lesson, saved progress, diagrams, responsive layouts, dialog focus, stale speech callbacks, and unavailable microphone recognition. Automated mocks do not prove real-device audio quality.

Production static output is `apps/web/dist`. The prototype intentionally has no backend. Progress is stored on the current device; reset it in Settings.

## What comes next

The [roadmap](docs/ROADMAP.md) keeps the hosted voice/playback feasibility milestone open. The browser prototype is not a substitute for measuring a real STT/LLM/TTS pipeline. Next: authoritative audio clock, streaming provider adapter, timed visemes, and cancellation across audio and board events.

Code contributed to this repository is MIT licensed. External model weights, voices, avatar meshes, animation assets, and services retain their separate licenses and terms.
