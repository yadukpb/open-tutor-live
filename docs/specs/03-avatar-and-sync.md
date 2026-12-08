# Avatar and synchronized presentation

## Scope
The first visual preview uses generated still frames of an original fictional adult tutor. It demonstrates the desired photorealistic face, state changes, and basic speech motion, but it is not live generated video or phoneme-accurate lip-sync. Keep an avatar-off fallback. Production animation later uses a licensed real-time renderer and measured audiovisual synchronization.

## Expression model
Attentive: neutral mouth and gentle posture. Explaining: bounded mouth motion while speaker reports speaking. Encouraging: smile after a correct answer. Thinking: subtle gaze change. Motion communicates tutor state only; it does not claim to infer the learner's feelings. Avoid relentless motion or rewarding every interaction equally.

## Render lifecycle
The portrait preview loads one base frame and a speaking frame only while needed. Its animations stop on unmount. If an image fails, display a static fallback. Reduced-motion preference disables idle animation; spoken state remains readable in text. A later real-time renderer must manage its own GPU resources, streams, and cleanup.

## Audio ownership decision
Browser prototype: speechSynthesis owns audio; callbacks switch expression and mouth animation. No synchronized phonemes are claimed. Hosted spike: choose either authoritative WebRTC playout with externally controlled visemes, or an owned PCM AudioWorklet with an avatar streamer. Never play both tracks. Validate echo cancellation and buffer behavior for the selected owner.

## Timeline contract
A timed event carries protocol version, session/turn/utterance ID, generation, sequence, expected scene version, type, and an audio offset. Reject malformed values, wrong generation, duplicates, and stale scene versions. Durable lesson changes are distinct from transient highlights. Audio offset scheduling must be tied to output presentation, not arrival time. After interruption, cancel old audio, visemes, captions, gestures, and queued highlights atomically from the user's perspective.

## Quality gates
Test GPU-unavailable and reduced-motion cases; run long-session leak checks before release. Verify that an old utterance end callback cannot clear the new utterance's speaking state. Measure first frame, response audio, AV skew, and board timing separately. A mouth opening in an animation is not evidence of precise synchronization.
