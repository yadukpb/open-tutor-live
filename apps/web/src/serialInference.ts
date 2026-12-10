/** Hold the engine slot until the entire async generator unwinds, including cancellation. */
export class SerialInference {
  private tail: Promise<void> = Promise.resolve();

  async acquire(signal: AbortSignal): Promise<() => void> {
    const previous = this.tail;
    let release!: () => void;
    const finished = new Promise<void>(resolve => { release = resolve; });
    this.tail = previous.then(() => finished);
    let abort!: () => void;
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(signal.reason ?? new DOMException("Cancelled", "AbortError"));
      signal.addEventListener("abort", abort, { once: true });
    });
    try {
      if (signal.aborted) signal.throwIfAborted();
      await Promise.race([previous, cancelled]);
      signal.throwIfAborted();
      return release;
    } catch (error) {
      release(); // The tail still waits for previous; cancelled waiters never overtake it.
      throw error;
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }
}
