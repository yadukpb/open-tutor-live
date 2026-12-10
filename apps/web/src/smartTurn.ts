import { WhisperFeatureExtractor } from "@huggingface/transformers";
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";

const MODEL = "https://huggingface.co/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx?download=true";

export function normalizeTurnAudio(audio: Float32Array) {
  // Match upstream: retain the last eight seconds, left-pad, then normalize.
  const input = new Float32Array(128000);
  const tail = audio.subarray(Math.max(0, audio.length - input.length));
  input.set(tail, input.length - tail.length);
  const mean = input.reduce((sum, value) => sum + value, 0) / input.length;
  const variance = input.reduce((sum, value) => sum + (value - mean) ** 2, 0) / input.length;
  const scale = Math.sqrt(variance + 1e-7);
  return input.map(value => (value - mean) / scale);
}

export class SmartTurn {
  private session!: ort.InferenceSession;
  private extractor = new WhisperFeatureExtractor({
    feature_size: 80, n_fft: 400, hop_length: 160, sampling_rate: 16000,
    n_samples: 128000, nb_max_frames: 800, chunk_length: 8,
  });
  async load() {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: mjsUrl };
    let bytes: ArrayBuffer;
    const cache = await caches.open("tutor-turn-model-v1");
    const cached = await cache.match(MODEL);
    if (cached) bytes = await cached.arrayBuffer();
    else {
      let response = await fetch("/models/smart-turn-v3.2-cpu.onnx", { signal: AbortSignal.timeout(10000) });
      if (!response.ok || response.headers.get("content-type")?.includes("text/html"))
        response = await fetch(MODEL, { signal: AbortSignal.timeout(90000) });
      if (!response.ok) throw new Error(`Turn model download failed: ${response.status}`);
      bytes = await response.clone().arrayBuffer();
      await cache.put(MODEL, response);
    }
    const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map(value => value.toString(16).padStart(2, "0")).join("");
    if (digest !== "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f") {
      await cache.delete(MODEL); throw new Error("Turn model checksum mismatch");
    }
    this.session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  }
  async predict(audio: Float32Array) {
    if (audio.length < 1600) throw new Error("Not enough speech audio");
    const { input_features } = await this.extractor._call(normalizeTurnAudio(audio));
    const result = await this.session.run({ input_features: new ort.Tensor("float32", input_features.data as Float32Array, [1, 80, 800]) });
    const probability = Number(result[this.session.outputNames[0]].data[0]);
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) throw new Error("Invalid turn probability");
    return probability;
  }
}
