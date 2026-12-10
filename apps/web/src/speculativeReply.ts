/** A bounded private draft. Nothing reaches UI/audio until consume() after turn commit. */
export class SpeculativeReply {
  readonly controller = new AbortController();
  private chunks: string[] = [];
  private ended = false;
  private error: unknown;
  private listeners = new Set<() => void>();
  constructor(readonly key: string, source: (signal: AbortSignal) => AsyncIterable<string>) {
    void this.pump(source);
  }
  private notify() { for (const listener of this.listeners) listener(); }
  private async pump(source: (signal: AbortSignal) => AsyncIterable<string>) {
    try {
      let size = 0;
      for await (const delta of source(this.controller.signal)) {
        if (this.controller.signal.aborted) break;
        size += delta.length;
        if (size > 16000) throw new Error("Speculative response exceeded its bound");
        this.chunks.push(delta); this.notify();
      }
    } catch (error) { this.error = error; }
    finally { this.ended = true; this.notify(); }
  }
  cancel() { this.controller.abort(); this.notify(); }
  async *consume(signal: AbortSignal) {
    let cursor = 0;
    const cancel = () => this.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      while (!signal.aborted && !this.controller.signal.aborted) {
        while (cursor < this.chunks.length) {
          signal.throwIfAborted();
          if (this.controller.signal.aborted) return;
          yield this.chunks[cursor++];
        }
        if (this.ended) {
          if (this.error) throw this.error;
          return;
        }
        await new Promise<void>(resolve => {
          const wake = () => { this.listeners.delete(wake); resolve(); };
          this.listeners.add(wake);
          if (signal.aborted || this.controller.signal.aborted || this.ended || cursor < this.chunks.length) wake();
        });
      }
    } finally { signal.removeEventListener("abort", cancel); }
  }
}
