# Nora / Nuplex analysis — 8 December 2026

## Identification and evidence

This refers to **Nora from Nuance Labs**, a second persona in its live video research preview, rather than the unrelated Nora language tutor. Nuance says Nora uses the same Nuplex model as Emma and that an actress supplied extensive original performance data. The company has not published a Nora-specific architecture, separate latency benchmark, model weights, or open-source implementation. Its technical write-up and metrics describe Emma/Nuplex; applying them to Nora is an inference from the shared-model statement.

Sources: [Nora announcement](https://www.linkedin.com/posts/nuance-labs-ai_meet-nora-our-next-ai-persona-we-asked-activity-7528600264115798016-JICl), [Nuplex research post](https://www.nuancelabs.ai/research/meet-emma-the-first-nuplex-persona), [official API docs](https://docs.nuancelabs.ai/).

## What creates the effect

1. **Joint audiovisual conversation.** Nuplex is described as a full-duplex model that listens and speaks simultaneously. It generates face and voice as part of the conversational response. Our current stack waits for a one-shot browser speech-recognition result, generates a deterministic answer, then asks browser speech synthesis to play it. That pipeline cannot produce natural interruptions, backchannels, or gaze timed to the learner's speech.
2. **A consistent performer.** Nuance recorded an actress's face, voice, listening reactions, and mannerisms. The research post calls out long blinks, squints, wandering and returning gaze, and head movement. These are character-specific performance patterns, not generic emotion presets. Our Three.js bust is an original stylized character driven by hand-authored transforms. More polygons or random facial movement alone will not close this gap.
3. **Turn timing rather than minimum delay.** Nuance reports that reply timing overlapped human timing in 89% of 1,785 questions from its recorded conversations, versus 35% for the next closest system it tested. This is a company-reported evaluation on its own data, not an independently replicated latency SLA. They explicitly argue that the fastest possible answer is not always the most natural answer.
4. **Visual listening.** The facial response is active while the other person speaks. For our tutor, that means attentive gaze, confusion/acknowledgement cues, and board focus should be driven by real input and lesson state, not solely by a speaking animation.
5. **Production constraints.** Nuance also reports wrong turn timing, occasional bad lip sync and gaze, visual glitches, and weak understanding of a camera feed. Their API's persona preparation can take up to about 30 seconds before a call; this is separate from response latency once connected.

## API fit for Open Tutor Live

The beta API offers a WebRTC video/audio stream, a JavaScript SDK, server-issued session tokens, tools, and an `expressiveness` setting from 0 to 2. This makes a useful **optional adult-only reference integration** to compare user experience. It is not a suitable core dependency for our intended open-source tutor:

- Nuance says the beta excludes education involving under-18s and serves adults only. Its app and API have geographic availability limits; India is absent from the listed regions as of this review.
- Nora is an app persona; the public API lists Sam, Sonia, and Mira, and its errors distinguish reserved personas. We cannot assume Nora herself can be embedded.
- The model and performer data are proprietary. The API costs credits and has capacity limits. Nuplex cannot be reproduced by copying its UI or adjusting a 3D avatar.
- The public model write-up does not provide a controlled end-to-end latency measurement for Nora, and our prototype has no corresponding measurement yet.

Sources: [Nuplex research and restrictions](https://www.nuancelabs.ai/research/meet-emma-the-first-nuplex-persona), [personas](https://docs.nuancelabs.ai/configure/personas), [configuration](https://docs.nuancelabs.ai/configure), [quickstart](https://docs.nuancelabs.ai/quickstart), [limits](https://docs.nuancelabs.ai/limits).

## Concrete direction for this repository

**Keep the tutoring engine and the face renderer separate.** Build an avatar driver interface that receives timestamped cues (`listening`, `thinking`, `speaking`, gaze target, viseme, affect, board focus) and can target a licensed 3D character or streamed video renderer. Use real audio timing as the clock. The current browser `onboundary` callback only approximates words and must not be described as phoneme sync.

**First engineering spike:** replace the one-shot browser speech loop with a measured streaming voice session, barge-in, and shared clock for speech, avatar, and board. Record turn-end-to-first-audio latency, interruption stop time, audio/video drift, and user-rated naturalness on a small set of scripted lessons. Include a graceful avatar-off and text path.

**Then raise the visual quality:** use a legally licensed, rigged human character with blendshapes for visemes and facial action units; drive subtle gaze, brow, blink, jaw, and posture from timed events. Evaluate consistency in listening as well as speaking. A performer-captured avatar would require explicit likeness/voice rights and a substantially different data/model effort.

The differentiation for a portfolio project is **an effective tutor with synchronized multimodal behavior and measured latency**, not a claim that a procedural avatar matches Nora's photorealism.
