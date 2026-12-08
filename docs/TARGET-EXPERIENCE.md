# Target experience: Loora-level tutor, Nora-level conversation

Reviewed 2026-12-08. These are product references, not claims that their proprietary models or performance are reproduced here.

## The target

**Loora is the closest product reference for Open Tutor Live.** Its November 2026 iOS release shows a photorealistic AI tutor generated on the phone with real-time listening cues, facial expression, synchronized speech, and a company-estimated first-frame delay in the low hundreds of milliseconds. Its job is teaching English speaking, including feedback after conversation. Our tutor applies a similar face-to-face experience to a shared, interactive math whiteboard.

**Nora from Nuance Labs is the reference for conversational behavior.** Its performer-based persona and full-duplex Nuplex model respond with gaze, face, voice, and human-like turn timing. Nora is a research preview rather than a tutor, and its proprietary beta API excludes education involving minors. Details and limits are in [NORA-ANALYSIS.md](NORA-ANALYSIS.md).

Sources: [Loora product announcement](https://www.loora.com/news/product-updates/bringing-real-time-video-diffusion), [Loora avatar UI](https://www.loora.com/support/features/avatar-feature), [Loora product demo](https://www.youtube.com/watch?v=QpmOVjPjGI0), [Nuance research](https://www.nuancelabs.ai/research/meet-emma-the-first-nuplex-persona).

## What the current prototype lacks

The current Asha uses **photorealistic still frames** for an original fictional tutor. Browser speech synthesis and recognition are turn-based, and word-boundary mouth cues are approximate. It has no live generated video, continuous speech, barge-in, or measured response latency. The current UI and deterministic fraction lesson are useful scaffolding; a still portrait does not deliver Nora's animated performance.

## Engineering path

1. **Photorealistic renderer spike.** Test [Ditto](https://github.com/antgroup/ditto-talkinghead) and [MuseTalk](https://github.com/TMElyralab/MuseTalk) with one consented or licensed portrait. Record model/asset licenses separately. Ditto has an independently built [WebRTC service example](https://github.com/stone-shi-org/avatar-service), but its claimed first-frame numbers are on an RTX 3090 and its bundled detector weights need license review. MuseTalk reports 30+ fps on a V100; this is rendering throughput, not whole-conversation latency. Neither should be assumed to match Loora's on-device iPhone model.
2. **Streaming voice.** Feed short, timestamped audio chunks to one video renderer; use the same output stream or clock for audio and video. Add interruption that stops speech and frames together. Keep typed input and avatar-off paths.
3. **Active listening.** Drive gaze, acknowledgement, confusion, and waiting states from lesson state and live audio features. Avoid claiming to infer a learner's emotions from a camera image.
4. **Tutoring integration.** Keep exact math grading and board actions authoritative. Give the voice agent tools to request hints, choose a representation, and progress only when the lesson engine permits it.
5. **Measure user-visible behavior.** Test time from learner turn end to first audible response, first avatar frame, audio/video offset, interruption stop time, frame stability, and whether a learner understands each explanation. Report warm and cold starts separately.

The immediate milestone is a **single photorealistic speaking and listening tutor turn beside the live fraction board**, with one measured latency trace. Until that is working, visual tweaks to the procedural character are a fallback improvement rather than progress toward the target experience.
