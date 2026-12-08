# Local hardware audit — 9 December 2026

Read-only checks on `/home/yadu` and the host device namespace. The sandbox initially hid `/dev/dri`; the host has an AMD render node.

| Component | Observed | Consequence |
|---|---|---|
| CPU | AMD Ryzen 5 5500U, 6 cores / 12 threads | Suitable for the web app, lesson engine, browser recognition, and some lightweight CPU avatar experiments. |
| GPU | AMD Lucienne integrated Radeon, `amdgpu`; `/dev/dri/renderD128` accessible to `yadu` | Browser graphics and video are available. It is not an NVIDIA CUDA/TensorRT device. |
| GPU memory | 512 MiB dedicated VRAM; about 8 GiB shared GTT reported by the driver | Shared GTT is system RAM, not 8 GiB of fast dedicated VRAM. |
| RAM | 14 GiB total, about 3 GiB available during inspection; 2 GiB swap fully used | Large model pipelines are memory-constrained under current load. |
| Disk | 225 GiB filesystem, about 29 GiB free | The upstream Ditto service describes an ~18 GiB container plus ~4.5 GiB models, before caches; it would be tight even on a compatible GPU. |
| AI runtime | No `torch`, `onnxruntime`, `openvino`, `rocminfo`, `hipcc`, or CUDA runtime found in the inspected Python/paths | There is no installed local avatar inference stack to run immediately. |

## Local LLM GPU spike

The no-AI-server path now uses Wllama/llama.cpp in a browser worker with Qwen3 0.6B Q4_K_M GGUF (about 484 MB). Its runtime can offload layers to WebGPU and also has a WebAssembly CPU path. This is a small conversational model, not a speech or avatar renderer.

The installed Chrome is 131; Brave is 158. Brave’s headless browser created a WebGPU device for the Radeon when launched with `--enable-features=Vulkan --enable-unsafe-webgpu --ignore-gpu-blocklist`; the dev server’s COOP/COEP headers enabled cross-origin isolation. The WebLLM attempt initialized but stalled before its first token, so the app switched to Wllama/llama.cpp. The Qwen3 0.6B GGUF model loaded with all 29 layers offloaded to WebGPU and produced a streamed tutor reply in under five seconds. The browser reports SpeechRecognition and speechSynthesis APIs, but the headless profile has no speech voices; real microphone and audible speech still need an interactive session. [Chrome WebGPU troubleshooting](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips), [Wllama](https://github.com/ngxson/wllama).

## Fit to the requested Nora-like face

**Ditto + TensorRT service:** no. The [service](https://github.com/stone-shi-org/avatar-service) is built for NVIDIA CUDA/TensorRT and reports roughly 3 GiB of VRAM for the renderer. This laptop has an AMD integrated GPU and no TensorRT. Its browser client in this repo is ready for a remote service, but the model cannot run locally on this configuration.

**AMD ROCm route:** experimental at best. AMD's [TheRock device table](https://github.com/ROCm/TheRock/blob/main/SUPPORTED_GPUS.md) shows `gfx90c` as build-passing without sanity testing or release-ready status; the [released ROCm compatibility matrix](https://rocm.docs.amd.com/en/latest/compatibility/compatibility-matrix.html) does not establish support for this 5500U. Installing ROCm here would be a risky compatibility experiment and would not overcome the memory and performance gap for high-fidelity live video.

**CPU LiteAvatar route:** plausible as a lower-fidelity experiment. The [LiteAvatar project](https://github.com/HumanAIGC/lite-avatar) reports 30 fps on CPU with prepared 2D avatar assets. Its claim has not been benchmarked on this 5500U, and its prepared-avatar mouth generator is not evidence of Nora-level expressions, custom Asha identity, or visible tongue articulation. It is a fallback prototype, not the requested final experience.

**Recommended deployment:** run a real-time photorealistic renderer on a separate NVIDIA GPU machine or use a hosted live-avatar provider. Keep this laptop as the browser/client and tutoring development machine. Verify a real call against lip closure, visible tongue on /th/ and /l/, gaze and listening reactions, interruption timing, and actual audio/video skew before claiming the experience is complete.
