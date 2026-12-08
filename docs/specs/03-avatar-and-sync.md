# Avatar and synchronized presentation

## Scope
The local visual preview uses generated full-body still frames of an original fictional adult tutor: seated rest, open-hand explanation, and a teaching-point pose. The browser crossfades these poses on-device to keep playback light enough for CPU-only laptops. It is not continuous skeletal animation, live generated video, or phoneme-accurate lip-sync. Keep an avatar-off fallback. Production animation later uses a licensed real-time renderer and measured audiovisual synchronization.

## Expression model
Attentive: seated rest pose. Explaining: periodically crossfade to the open-hand pose while speaking. Encouraging: show the teaching-point pose after a correct answer. Thinking: return to rest. Motion communicates tutor state only; it does not claim to infer the learner's feelings. Avoid relentless motion or rewarding every interaction equally.

## Render lifecycle
The local pose preview loads three same-scene frames and crossfades them for state changes. Timers stop on unmount. If an image fails, display a static fallback. Reduced-motion preference disables pose cycling; spoken state remains readable in text. A later real-time renderer must manage its own GPU resources, streams, and cleanup.

## Audio ownership decision
Browser prototype: speechSynthesis owns audio; callbacks switch expression and mouth animation. No synchronized phonemes are claimed. Hosted spike: choose either authoritative WebRTC playout with externally controlled visemes, or an owned PCM AudioWorklet with an avatar streamer. Never play both tracks. Validate echo cancellation and buffer behavior for the selected owner.

## Timeline contract
A timed event carries protocol version, session/turn/utterance ID, generation, sequence, expected scene version, type, and an audio offset. Reject malformed values, wrong generation, duplicates, and stale scene versions. Durable lesson changes are distinct from transient highlights. Audio offset scheduling must be tied to output presentation, not arrival time. After interruption, cancel old audio, visemes, captions, gestures, and queued highlights atomically from the user's perspective.

## Quality gates
Test GPU-unavailable and reduced-motion cases; run long-session leak checks before release. Verify that an old utterance end callback cannot clear the new utterance's speaking state. Measure first frame, response audio, AV skew, and board timing separately. A mouth opening in an animation is not evidence of precise synchronization.
