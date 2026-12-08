# Fixed-audio talking sample

The **Play Asha with sound · fixed audio** button starts a short, prerecorded sample inside the tutor card. It explicitly unmutes the video and starts playback from the user's click. It demonstrates generated mouth and face motion from Asha's original portrait. The clip is not interactive, and its video is not produced in real time on this laptop. The separate WebRTC integration is the path for a live avatar on a suitable server.

## Inputs and provenance

- Portrait: [`assets/avatars/asha.png`](../assets/avatars/asha.png), an original fictional generated character.
- Script: “Hi! One half is the same as two fourths.”
- Voice: Piper [`en_US-kristin-medium`](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/kristin/medium/MODEL_CARD), an English female voice trained from scratch on public domain LibriVox recordings. The generated WAV is [`assets/audio/asha-line.wav`](../assets/audio/asha-line.wav). The voice model itself is downloaded separately and is not included in this repository.
- Video renderer: [Ampixa TalkingHead](https://github.com/Ampixa/talkinghead), an Apache 2.0 Ditto-derived model, running its ONNX CPU backend. No model weights are included in this repository.

## Reproduce the clip

The script uses Python 3.10+ and the external TalkingHead package. This is an offline build step; the web app only serves the resulting MP4.

```sh
python3 -m venv /tmp/asha-render-venv
/tmp/asha-render-venv/bin/pip install 'git+https://github.com/Ampixa/talkinghead.git@973b8d41c6bdc8f464608cd76da53d8da4c2dbbe'
/tmp/asha-render-venv/bin/python scripts/render-fixed-demo.py
```

The first run downloads model weights from the upstream Hugging Face repository. To regenerate the WAV, install `piper-tts`, download `en_US-kristin-medium` with `python -m piper.download_voices`, and synthesize the script into `assets/audio/asha-line.wav` before running the video script. You can substitute a recorded voice clip with appropriate rights.

The output is [`apps/web/public/asha/asha-demo.mp4`](../apps/web/public/asha/asha-demo.mp4). The app labels it as a prerecorded sample. Its video controls allow replay and scrubbing; **Close talking sample** returns to the portrait.

## Quality and hardware limit

This sample shows lip and face movement, but it does not prove accurate visible tongue motion, broad emotions, natural turn-taking, or live response latency. On the local Ryzen 5 5500U CPU, the final 3.24-second clip rendered 81 frames at **1,658 ms per frame** using `onnx-cpu`; its render loop took **135.49 seconds**, roughly 41 times slower than 25 fps playback. For a live tutor, assess a faster renderer on suitable hardware and evaluate visible articulation against the [quality gate](LIVE-AVATAR.md#tongue-and-emotion-quality-gate).
