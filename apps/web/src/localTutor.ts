import { Wllama } from "@wllama/wllama";
import type { ChatCompletionMessage } from "@wllama/wllama";
import { SerialInference } from "./serialInference";

const MODEL = {
  repo: "second-state/Qwen3-0.6B-GGUF",
  file: "Qwen3-0.6B-Q4_K_M.gguf",
};

export class LocalTutor {
  private engine: Wllama | null = null;
  private loading: Promise<void> | null = null;
  private inference = new SerialInference();

  get ready() {
    return this.engine !== null;
  }

  async load(onProgress: (text: string) => void): Promise<void> {
    if (this.engine) return;
    if (this.loading) return this.loading;
    this.loading = this.loadEngine(onProgress);
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  private async loadEngine(onProgress: (text: string) => void) {
    const wasm = new URL(
      "../../../node_modules/@wllama/wllama/esm/wasm/wllama.wasm",
      import.meta.url,
    ).href;
    const engine = new Wllama({ default: wasm }, { allowOffline: true });
    onProgress("Starting local llama.cpp worker…");
    try {
      await engine.loadModelFromHF(MODEL, {
        n_ctx: 2048,
        n_threads: 4,
        n_parallel: 1,
        progressCallback: ({ loaded, total }) => {
          if (total > 0 && loaded < total) {
            const percent = Math.round((loaded / total) * 100);
            onProgress(`Downloading local model · ${percent}% · ${Math.round(loaded / 1_048_576)} / ${Math.round(total / 1_048_576)} MB`);
          } else {
            onProgress("Loading model into local GPU/CPU memory…");
          }
        },
      });
      this.engine = engine;
      onProgress("Local tutor ready. Model is cached in this browser.");
    } catch (error) {
      await engine.exit().catch(() => undefined);
      throw error;
    }
  }

  async *reply(
    messages: ChatCompletionMessage[],
    signal: AbortSignal,
  ): AsyncGenerator<string> {
    if (!this.engine) throw new Error("Load the on-device tutor model first.");
    const release = await this.inference.acquire(signal);
    try {
    const stream = await this.engine.createChatCompletion({
      messages,
      stream: true,
      temperature: 0.45,
      max_tokens: 112,
      abortSignal: signal,
      chat_template_kwargs: { enable_thinking: false },
    });
    for await (const chunk of stream) {
      if (signal.aborted) return;
      const delta = chunk.choices[0]?.delta?.content;
      if (typeof delta === "string" && delta) yield delta;
    }
    } finally {
      release();
    }
  }
}
