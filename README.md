# Open Tutor Live

An open-source real-time tutor that listens, speaks, draws, and reacts through an expressive avatar. Built around a shared whiteboard, an explicit learner model, and measurable conversation latency.

**Status: interactive prototype with an on-device tutor, prerecorded talking sample, and optional live video client.** The browser transcribes a learner turn, runs a quantized Qwen model locally with llama.cpp WebGPU acceleration when available (and a WebAssembly CPU fallback), speaks each complete sentence as it is generated, then reopens the microphone. The exact fraction engine still owns grading and progress. There is no separate AI server or API key. A first-run model download is required; after that, inference runs in the browser and model files remain cached there. Verified on the Ryzen 5 5500U Radeon using Brave/Vulkan: all 29 model layers offloaded to WebGPU and a tutor response streamed in under five seconds after load. See [fixed-audio demo](docs/FIXED-AUDIO-DEMO.md), [live avatar setup](docs/LIVE-AVATAR.md), and [current status](docs/STATUS.md).

## Run locally

1. Run `npm run dev` and open the printed Vite URL in Brave or Chrome with hardware acceleration enabled. On Linux with Brave, launch with `--enable-features=Vulkan --enable-unsafe-webgpu --ignore-gpu-blocklist` if WebGPU is unavailable.
2. Choose **Load local AI**. The first download is about 500 MB and is cached by this browser.
3. Once the model is ready, enable the microphone and talk to Asha. Recognition pauses while she replies, then listens again. Headphones help avoid speaker echo.

The default is Qwen3 0.6B in Q4_K_M GGUF, running in the browser through llama.cpp/Wllama. WebGPU offloads layers to a supported GPU; WebAssembly runs it on CPU when WebGPU is unavailable. Browser speech recognition may still send microphone audio to the browser's recognition provider; the tutor LLM itself runs fully on-device in this slice.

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

Open http://127.0.0.1:4317/. No API keys needed. Load the on-device model once for open-ended tutor replies. Choose Fraction A/B/equal, ask for a hint, or switch bars/circles. Browser microphone recognition depends on support and may send audio to its vendor; the app prompts before use and does not store recordings.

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
