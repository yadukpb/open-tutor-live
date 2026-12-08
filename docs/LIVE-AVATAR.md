# Live human video integration

The browser now has a WebRTC client for [avatar-service](https://github.com/stone-shi-org/avatar-service), an external open-source Ditto/TensorRT renderer. It receives face and speech as one synchronized stream, sends lesson text to the renderer's TTS, requests listening gestures, and calls `/stop` when the learner interrupts. The generated portrait source is [assets/avatars/asha.png](../assets/avatars/asha.png). See the [local hardware audit](LOCAL-HARDWARE-AUDIT.md): this laptop cannot host that renderer.

## Run with an NVIDIA GPU server

1. Prepare a Linux host with Docker, NVIDIA Container Toolkit and an Ampere-or-newer NVIDIA GPU. The upstream project reports roughly 3 GB of renderer VRAM and one speaking session per RTX 3090; these figures are its own measurements, not results from this repo.
2. Follow the upstream [build and model download instructions](https://github.com/stone-shi-org/avatar-service#quick-start). Put this repo's `assets/avatars/asha.png` in its mounted `models/avatars/` directory as `asha.png`. Check its `GET /v1/avatars` endpoint lists `asha`.
3. Make the service reachable from the browser, including its ICE address or a TURN server. Permit the tutor web origin through `AVATAR_CORS_ORIGINS`. For local development the example service URL is `http://127.0.0.1:4040`.
4. Copy `.env.example` to `.env`, set `VITE_AVATAR_BASE_URL` to the browser-reachable service URL and `VITE_AVATAR_ID=asha`, then run `npm run dev`. Press **Start live video**, allow the remote video to play, then **Start live talk**. Speak a fraction answer or use text. Press the microphone button again to stop listening.

Do not put `AVATAR_API_TOKEN` into a `VITE_` variable: it would be shipped to every browser. A public deployment needs an authenticated backend proxy for session creation and `/v1` commands, plus appropriate WebRTC ICE/TURN configuration. The current direct browser integration is for a trusted local or private setup.

## What is live, and what is still missing

With the GPU service running, the tutor's speech and face are generated continuously and played together over WebRTC. `/state` supplies listening, thinking and short nod/smile gestures. `/stop` cancels the current utterance. The upstream implementation reports Chrome audio/video skew from −34 to +60 ms and about 330 ms from audio to stable video on RTX 3090; we have not independently measured those numbers.

When connected, the learner microphone uses **continuous browser speech recognition** and can stop the avatar when it recognizes an utterance. This is a browser-driven approximation of live conversation, not a proven full-duplex speech model. Browser support and endpointing vary, and headphones reduce the risk of the tutor's audio being recognized as learner speech. The tutoring responses still come from the deterministic fraction lesson engine, not a general AI model. Neither Ditto nor this UI has been verified to render visible tongue articulation or Nora-level emotional subtlety. Those require direct evaluation on the selected model and hardware. The local workspace has no working NVIDIA driver or configured avatar server, so I could validate the browser integration but not a real GPU-rendered call here.

Upstream model and detector licenses need review before any commercial release; [avatar-service documents the caveat](https://github.com/stone-shi-org/avatar-service#licenses). Asha is an original fictional generated character, not Nora or a cloned real person.

## Tongue and emotion quality gate

The Ditto stream is a practical first path to moving photorealistic video, but the available project documentation does not establish accurate visible tongue articulation or Nora-level microexpressions. Before calling it finished, record a short call that tests visible tongue and teeth on /th/, /l/, and /r/, lip closure on /p/, /b/, and /m/, listening gaze, interruptions, and facial consistency. Have people inspect both real-time playback and the recorded output.

If tongue articulation fails, the next renderer candidate is a realistic rig driven by [NVIDIA Audio2Face-3D](https://github.com/NVIDIA/Audio2Face-3D-SDK), whose SDK documents tongue post-processing and blendshape output. That path needs a suitable face rig and video renderer; it cannot be inferred from Asha's still portrait. Select it only after an end-to-end visual and latency comparison on actual hardware.
