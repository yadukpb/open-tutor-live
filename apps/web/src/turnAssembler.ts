export interface TurnScheduler {
  set(callback: () => void, ms: number): unknown;
  clear(id: unknown): void;
}
const scheduler: TurnScheduler = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: id => clearTimeout(id as ReturnType<typeof setTimeout>),
};

/** Phrase assembly baseline, not semantic end-of-turn detection. */
export class TurnAssembler {
  private phrases: string[] = [];
  private timer: unknown;
  private version = 0;
  private prediction: AbortController | null = null;
  private options: {
    predict?: (signal: AbortSignal) => Promise<boolean>;
    candidate?: (text: string) => void;
    continued?: () => void;
  } = {};
  constructor(private commit: (text: string) => void, private clock = scheduler) {}
  configure(options: typeof this.options) { this.options = options; }
  preview(partial: string) { return [...this.phrases, partial.trim()].join(" "); }

  speechContinued(notify = true) {
    ++this.version;
    this.prediction?.abort(); this.prediction = null;
    if (notify) this.options.continued?.();
    if (this.timer !== undefined) this.clock.clear(this.timer);
    this.timer = undefined;
    // Hold completed phrases while the next phrase is still being recognized.
  }

  final(text: string) {
    this.speechContinued(false);
    if (!text.trim()) return;
    this.phrases.push(text.trim());
    const combined = this.phrases.join(" ");
    this.options.candidate?.(combined);
    // Only unambiguous standalone lesson controls take the short path.
    const command = /^(?:(?:give me|can i have|i need) (?:a )?hint|hint|help|repeat|left|right|equal|they(?:'re| are) equal|show (?:bars|circles))[.!?]*$/i.test(combined);
    const version = this.version;
    const commit = () => {
      if (version !== this.version) return;
      this.timer = undefined;
      this.phrases = [];
      this.commit(combined);
    };
    const decide = async (attempt = 0) => {
      if (version !== this.version) return;
      if (!this.options.predict || command) { commit(); return; }
      const controller = new AbortController(); this.prediction = controller;
      try {
        const complete = await this.options.predict(controller.signal);
        if (version !== this.version || controller.signal.aborted) return;
        if (complete) commit();
        else this.timer = this.clock.set(attempt < 3 ? () => { void decide(attempt + 1); } : commit, attempt < 3 ? 800 : 1800);
      } catch {
        // Model failures never make the baseline more eager; retain a conservative wait.
        if (version === this.version && !controller.signal.aborted)
          this.timer = this.clock.set(commit, 1800);
      }
    };
    this.timer = this.clock.set(() => { void decide(); }, command ? 250 : this.options.predict ? 150 : 1800);
  }

  cancel() {
    this.speechContinued();
    this.phrases = [];
  }
}
