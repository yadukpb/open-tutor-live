# Fixed-audio talking sample

The **Play Asha with sound · fixed audio** button starts a short, prerecorded sample inside the tutor card. It explicitly unmutes the video and starts playback from the user's click. It demonstrates generated mouth and face motion from Asha's original portrait. The clip is not interactive, and its video is not produced in real time on this laptop. The separate WebRTC integration is the path for a live avatar on a suitable server.

## Inputs and provenance

- Portrait: [`assets/avatars/asha.png`](../assets/avatars/asha.png), an original fictional generated character.
- Script: “Oh, I see why that looks tricky. One half is the same as two fourths.”
- Voice: Kokoro's [`af_heart`](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md), an American English female voice listed as grade A by its creators. The [Kokoro model](https://huggingface.co/hexgrad/Kokoro-82M) is Apache 2.0. The rendered WAV is [`assets/audio/asha-line.wav`](../assets/audio/asha-line.wav), raised 6 dB for clear playback. Model weights are downloaded separately.
- Video renderer: [Ampixa TalkingHead](https://github.com/Ampixa/talkinghead), an Apache 2.0 Ditto-derived model, running its ONNX CPU backend. No model weights are included in this repository.

## Reproduce the clip

The scripts use Python 3.10+ and external Kokoro ONNX and TalkingHead packages. This is an offline build step; the web app only serves the resulting MP4.

```sh
python3 -m venv /tmp/asha-render-venv
/tmp/asha-render-venv/bin/pip install kokoro-onnx soundfile
/tmp/asha-render-venv/bin/pip install 'git+https://github.com/Ampixa/talkinghead.git@973b8d41c6bdc8f464608cd76da53d8da4c2dbbe'
mkdir -p /tmp/asha-models
curl -fL -o /tmp/asha-models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx
curl -fL -o /tmp/asha-models/voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin
/tmp/asha-render-venv/bin/python scripts/synthesize-fixed-demo.py /tmp/asha-models/kokoro-v1.0.onnx /tmp/asha-models/voices-v1.0.bin
/tmp/asha-render-venv/bin/python scripts/render-fixed-demo.py
```

The video script downloads its renderer weights from the upstream Hugging Face repository on first run. You can substitute a recorded voice clip with appropriate rights. If you have the TalkingHead weights cached locally, set `AMPIXA_TH_WEIGHTS` to that directory to avoid network requests.

The output is [`apps/web/public/asha/asha-demo.mp4`](../apps/web/public/asha/asha-demo.mp4). The app labels it as a prerecorded sample. Its video controls allow replay and scrubbing; **Close talking sample** returns to the portrait.

## Quality and hardware limit

This sample removes the previous constant `happy` expression and lets the renderer vary the face over the line. It still does not prove accurate visible tongue motion, Nora-level microexpressions, natural turn-taking, or live response latency. On the local Ryzen 5 5500U CPU, this 4.44-second clip rendered 111 frames at **1,621 ms per frame** using `onnx-cpu`; its render loop took **180.54 seconds**, roughly 41 times slower than 25 fps playback. For a live tutor, assess a stronger renderer on suitable hardware and evaluate visible articulation against the [quality gate](LIVE-AVATAR.md#tongue-and-emotion-quality-gate).
