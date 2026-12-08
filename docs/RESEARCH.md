# Research and decisions

Research checked 2026-12-08. Product claims are attributed; external benchmark claims are not independently reproduced. Pin implementation dependencies after the feasibility spike.

## Product references

- [Goblins reporting, The 74 via Stacker](https://stacker.com/stories/technology/goblins-ai-math-tutoring-app-clones-your-teachers-looks-and-voice): speech, handwriting, teacher avatars; partial Gates Foundation funding reported. This does not establish a personal investment by Bill Gates or identify the exact product the original inspiration referred to.
- [Loora on-device avatar announcement, November 5, 2026](https://www.loora.com/news/product-updates/bringing-real-time-video-diffusion): vendor describes local expressive video generation. Time-to-first-frame is not full conversational response latency. This project does not attempt to reproduce its diffusion model.
- [AI Math Tutor](https://github.com/maxpetrusenko/ai-math-tutor): existing open-source voice/visible-avatar tutor. Useful prior art; its reported timings and proxies are not our results. Our proposed focus is the coordinated whiteboard/voice/avatar lesson and evidence-backed adaptation.

## Technical references

- [TalkingHead](https://github.com/met4citizen/TalkingHead): browser avatar, expressions, streaming PCM, words/visemes, interruption APIs. README describes one active stream and puts synchronization/concurrency responsibility on the application. Candidate, not a finalized integration. Code MIT; individual assets require separate checks.
- [NVIDIA Audio2Face-3D](https://github.com/NVIDIA/Audio2Face-3D): potential later audio-driven facial animation path. Check component licenses, model terms, GPU requirements, and operational cost before adoption.
- [LiveKit Agents](https://github.com/livekit/agents): candidate voice/transport foundation.
- [LiveKit text and transcriptions](https://docs.livekit.io/agents/multimodality/text/): aligned transcript capabilities; verify selected provider and SDK support.
- [LiveKit turn-taking tuning](https://docs.livekit.io/agents/logic/turns/tuning/): endpointing, interruption, speculative generation, and trade-offs.
- [LiveKit session traces](https://docs.livekit.io/reference/agents/session-traces/): stage-level diagnostics; supplement with actual client playout measurement.
- [LiveKit tool definition](https://docs.livekit.io/agents/logic/tools/definition/): interruption and background tool work are distinct; do not assume interrupted speech cancels all work.

## Proposed decisions

1. Original portrait preview for visual direction; test licensed photorealistic renderer before claiming real-time human animation.
2. English fractions and reviewed examples before broad curriculum.
3. Explicit scene and skill state; LLM phrasing cannot override exact grading.
4. One playback clock, with generation-scoped cancellation across modalities.
5. Provider-neutral contracts, but only one functional adapter per stage initially.
6. No student facial emotion inference in MVP. Expressions describe tutor state.
7. Benchmark results and API costs accompany the public demonstration.

## Questions the first spike must answer

- Can the candidate TTS stream usable timing data without buffering a full sentence?
- Can avatar movement track the actual audio output rather than server generation time?
- Does the playback choice preserve usable microphone echo cancellation?
- What is the latency contribution of endpointing, model generation, synthesis, transport, and playout?
- How do cancellation and reconnect behave under late/duplicate events?
- Which avatar/animation assets can be redistributed under their actual terms?

## Open-source boundary

Repository code uses MIT. Do not imply that external model weights, provider services, voices, or avatar assets inherit MIT. Keep third-party notices with assets; never commit secrets or unconsented recordings. Hosted inference can be used in an open-source app but must be clearly declared.
