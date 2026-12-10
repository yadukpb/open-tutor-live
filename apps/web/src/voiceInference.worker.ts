import { Transcriber, ModelArch, type Stream } from "@moonshine-ai/moonshine-wasm";
import wasmUrl from "@moonshine-ai/moonshine-wasm/moonshine.wasm?url";
import moduleUrl from "@moonshine-ai/moonshine-wasm/moonshine.mjs?url";
import { AudioRing } from "./audioPcm";
import { SmartTurn } from "./smartTurn";

let model: Transcriber;
let stream: Stream | undefined;
let epoch = 0;
const audio = new AudioRing();
const turn = new SmartTurn();
let semanticReady = false;
let prediction: Promise<number> | null = null;
const emit = (message: object) => postMessage(message);

self.onmessage = async ({ data }) => {
  const { type, id } = data;
  try {
    if (type === "load") {
      await Promise.all([
        Transcriber.load({ language: "en", modelArch: ModelArch.SmallStreaming,
          moduleOptions: {
            locateFile: path => path.endsWith(".wasm") ? wasmUrl : moduleUrl,
            factory: async options => {
              const module = await import(/* @vite-ignore */ moduleUrl);
              return module.default({ ...options, mainScriptUrlOrBlob: moduleUrl });
            },
          },
          options: { keyterms: "Asha,fraction,numerator,denominator,thirds,fourths,halves,equivalent,hint,circles" },
          onProgress: (loaded, total, file) => emit({ type: "progress", loaded, total, file }),
        }).then(value => { model = value; }),
        turn.load().then(() => { semanticReady = true; }).catch(error => {
          semanticReady = false;
          console.warn("Turn model unavailable; retaining conservative fallback", String(error));
        }),
      ]);
      emit({ type: "semantic", ready: semanticReady });
    } else if (type === "start") {
      stream?.close(); epoch = data.epoch; audio.clear();
      stream = model.createStream();
      const token = epoch;
      stream.addListener({
        onLineStarted: ({ line }) => emit({ type: "started", epoch: token, line }),
        onLineTextChanged: ({ line }) => emit({ type: "partial", epoch: token, line }),
        onLineCompleted: ({ line }) => emit({ type: "final", epoch: token, line }),
        onError: ({ error }) => emit({ type: "failure", epoch: token, message: error.message }),
      });
      stream.start();
    } else if (type === "audio") {
      if (data.epoch !== epoch || !stream) return;
      const chunk = data.audio as Float32Array;
      audio.push(chunk); stream.addAudio(chunk, 16000); stream.transcribe();
      emit({ type: "ingested", epoch, seconds: chunk.length / 16000 });
      return;
    } else if (type === "predict") {
      if (data.epoch !== epoch || !semanticReady) throw new Error("Turn model unavailable or stale session");
      // Share any in-flight pass; do not run two ONNX passes on the same session.
      prediction ??= turn.predict(audio.snapshot()).finally(() => { prediction = null; });
      const probability = await prediction;
      emit({ type: "result", id, value: { probability } });
      return;
    } else if (type === "stop") {
      if (data.epoch === epoch) { ++epoch; stream?.close(); stream = undefined; audio.clear(); }
    }
    emit({ type: "result", id });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (id !== undefined) emit({ type: "error", id, message });
    else emit({ type: "failure", epoch, message });
  }
};
