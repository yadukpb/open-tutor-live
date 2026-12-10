# Avatar and synchronized presentation

## Local avatar

The opening question has a matching rendered video. With the reply renderer configured, replies outside voice chat go through Piper and Ampixa TalkingHead. The renderer uses the voice waveform to predict motion for the portrait, adds gestures from speech rhythm, and encodes that same audio with the generated frames. The video element owns playback. A stop or learner interruption cancels pending work and clears the video. A correct answer selects the renderer’s happy expression. On entering listening mode, Asha plays a short silent reaction once. Reduced motion uses a still portrait. Audio remains available if rendering fails.

## Voice chat

Voice chat sends each completed phrase to the same audio-driven face renderer as other replies. Piper creates the speech waveform and Ampixa TalkingHead predicts a temporally continuous face sequence from that waveform, then muxes the very same audio into the MP4. This avoids selecting unrelated prerecorded frames. The tutor caption switches on the video’s playing event. The mic displays partial recognition results while listening and interrupts playback on a new learner turn.

## Running the reply renderer

The Vite development and preview servers read these settings from the repository’s `.env.local`. Set `TUTOR_PYTHON` to a Python environment with Piper and the Ampixa TalkingHead version in [the renderer setup](../FIXED-AUDIO-DEMO.md). Set `TUTOR_PIPER_MODEL` to the Piper voice ONNX file with its adjacent JSON config. Install FFmpeg. Optionally set `AMPIXA_TH_WEIGHTS` to an existing model directory. Set `TUTOR_RENDERER` to a supported backend, such as `full` for the full PyTorch decoder or `onnx-cpu` for the bundled ONNX graphs with `TUTOR_NETWORK_BACKEND=onnx`. Restart Vite after changing these settings.

The opening video uses the en_US-kristin-medium Piper voice. Outside voice chat, new replies render before playback, and the server keeps up to four recent clips in memory. On slower machines a new line can take minutes. For continuous streaming, the WebRTC adapter uses the connected avatar service.

## Timeline contract

A timed event carries protocol version, session/turn/utterance ID, generation, sequence, expected scene version, type, and an audio offset. Reject malformed values, wrong generation, duplicates, and stale scene versions. Durable lesson changes are distinct from transient highlights. Audio offset scheduling must be tied to output presentation, not arrival time. After interruption, cancel old audio, visemes, captions, gestures, and queued highlights atomically from the user's perspective.

## Quality gates

Test GPU-unavailable and reduced-motion cases; run long-session leak checks before release. Verify that an old utterance end callback cannot clear the new utterance's speaking state. Measure first frame, response audio, AV skew, and board timing separately. A mouth opening in an animation is not evidence of precise synchronization.
