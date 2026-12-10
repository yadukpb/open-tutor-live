import type { TranscriptLine, TranscriptEventListener } from "@moonshine-ai/moonshine-wasm";
import { PcmResampler } from "./audioPcm";
import { captureWorklet } from "./captureWorklet";
import { traceVoice } from "./voiceTrace";

export class WorkerMicrophone {
  isRunning = false;
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private epoch = 0;
  private nextId = 0;
  private pending = new Map<number, { resolve(value: any): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }>();
  private constraints: MediaTrackConstraints | boolean = true;
  private media: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private capture: AudioWorkletNode | null = null;
  private queued = 0;
  private listeners: TranscriptEventListener[] = [];
  private partial: (text: string) => void = () => {};
  private final: (line: TranscriptLine) => void = () => {};
  private error: (error: Error) => void = () => {};
  private progress: (fraction: number, file: string, bytes?: { loaded: number; total?: number }) => void = () => {};
  semanticReady = false;
  audioConstraints(value: MediaTrackConstraints | boolean) { this.constraints = value; return this; }
  onText(callback: (text: string) => void) { this.partial = callback; return this; }
  onLine(callback: (line: TranscriptLine) => void) { this.final = callback; return this; }
  onError(callback: (error: Error) => void) { this.error = callback; return this; }
  onProgress(callback: typeof this.progress) { this.progress = callback; return this; }
  addListener(listener: TranscriptEventListener) { this.listeners.push(listener); return this; }

  private rpc(type: string, extra = {}, timeout = 10000): Promise<any> {
    if (!this.worker) return Promise.reject(new Error("Audio worker is closed"));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${type} timed out`)); }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.worker!.postMessage({ type, id, ...extra });
    });
  }
  private fail(error: Error) {
    void this.stop().catch(() => undefined);
    this.error(error);
  }
  async load() {
    if (this.ready) return this.ready;
    this.worker = new Worker(new URL("./voiceInference.worker.ts", import.meta.url), { type: "module" });
    this.worker.onerror = event => {
      for (const slot of this.pending.values()) { clearTimeout(slot.timer); slot.reject(new Error(event.message)); }
      this.pending.clear();
      this.ready = null;
      this.fail(new Error(event.message || "Audio worker failed"));
    };
    this.worker.onmessage = ({ data }) => {
      if (data.type === "result" || data.type === "error") {
        const slot = this.pending.get(data.id);
        if (slot) { clearTimeout(slot.timer); this.pending.delete(data.id); data.type === "error" ? slot.reject(new Error(data.message)) : slot.resolve(data.value); }
      } else if (data.type === "progress") {
        this.progress(data.total ? data.loaded / data.total : 0, data.file, data);
      } else if (data.type === "semantic") {
        this.semanticReady = data.ready;
        traceVoice(data.ready ? "turn.model_ready" : "turn.model_unavailable", 0);
      } else if (data.epoch === this.epoch) {
        if (data.type === "ingested") this.queued = Math.max(0, this.queued - data.seconds);
        if (!this.isRunning) return;
        if (data.type === "partial") this.partial(data.line.text);
        if (data.type === "final") this.final(data.line);
        if (data.type === "started") this.listeners.forEach(listener => listener.onLineStarted?.({ line: data.line }));
        if (data.type === "failure") this.fail(new Error(data.message));
      }
    };
    this.ready = this.rpc("load", {}, 180000).then(() => undefined).catch(error => {
      this.close(); throw error;
    });
    return this.ready;
  }
  async start() {
    await this.load();
    const epoch = ++this.epoch;
    const media = await navigator.mediaDevices.getUserMedia({ audio: this.constraints });
    if (epoch !== this.epoch) { media.getTracks().forEach(track => track.stop()); throw new DOMException("Capture cancelled", "AbortError"); }
    this.media = media;
    try {
      const context = new AudioContext({ latencyHint: "interactive" });
      this.context = context;
      await context.resume();
      const url = URL.createObjectURL(new Blob([captureWorklet], { type: "application/javascript" }));
      try { await context.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      if (epoch !== this.epoch) throw new DOMException("Capture cancelled", "AbortError");
      await this.rpc("start", { epoch });
      if (epoch !== this.epoch) throw new DOMException("Capture cancelled", "AbortError");
      this.isRunning = true; this.queued = 0;
      const resampler = new PcmResampler(context.sampleRate);
      this.source = context.createMediaStreamSource(media);
      this.capture = new AudioWorkletNode(context, "tutor-capture");
      this.capture.port.onmessage = ({ data }) => {
        if (!this.isRunning || epoch !== this.epoch) return;
        const audio = resampler.push(data);
        if (this.queued > 2) { this.fail(new Error("Speech processing fell behind. Restart voice or use a faster device.")); return; }
        this.queued += audio.length / 16000;
        this.worker?.postMessage({ type: "audio", epoch, audio }, [audio.buffer]);
      };
      media.getTracks().forEach(track => track.addEventListener("ended", () => {
        if (epoch === this.epoch && this.isRunning) this.fail(new Error("Microphone disconnected. Reconnect it and start voice again."));
      }, { once: true }));
      this.source.connect(this.capture); this.capture.connect(context.destination);
      traceVoice("capture.worker_started", epoch);
    } catch (error) { await this.stop(); throw error; }
  }
  async predictTurn(signal: AbortSignal): Promise<boolean> {
    if (!this.semanticReady) throw new Error("Turn model unavailable");
    const epoch = this.epoch;
    const result = await this.rpc("predict", { epoch }, 1200);
    signal.throwIfAborted();
    if (epoch !== this.epoch) throw new DOMException("Stale audio", "AbortError");
    traceVoice(result.probability >= 0.5 ? "turn.complete" : "turn.hold", epoch);
    return result.probability >= 0.5;
  }
  async stop() {
    const oldEpoch = this.epoch++;
    this.isRunning = false;
    this.capture?.disconnect(); this.source?.disconnect();
    if (this.capture) this.capture.port.onmessage = null;
    this.capture = null; this.source = null;
    this.media?.getTracks().forEach(track => track.stop()); this.media = null;
    const context = this.context; this.context = null;
    await context?.close().catch(() => undefined);
    if (this.worker) await this.rpc("stop", { epoch: oldEpoch }, 3000);
    this.queued = 0;
  }
  close() {
    ++this.epoch; this.isRunning = false;
    this.media?.getTracks().forEach(track => track.stop()); this.media = null;
    this.capture?.disconnect(); this.source?.disconnect();
    void this.context?.close().catch(() => undefined); this.context = null;
    this.worker?.terminate(); this.worker = null; this.ready = null; this.semanticReady = false;
    for (const slot of this.pending.values()) { clearTimeout(slot.timer); slot.reject(new Error("Audio worker closed")); }
    this.pending.clear();
  }
}
