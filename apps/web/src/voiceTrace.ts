export type VoiceEvent = { type: string; at: number; generation: number };
const events: VoiceEvent[] = [];
let truncated = false;
// Explicit opt-in. No transcripts, audio, or automatic network export.
export function traceVoice(type: string, generation: number) {
  if (typeof window === "undefined" || !window.__voiceEvaluation) return;
  events.push({ type, at: performance.now(), generation });
  if (events.length > 10000) {
    events.shift();
    truncated = true;
  }
}
declare global {
  interface Window {
    __voiceEvaluation?: {
      reset(): void;
      snapshot(): { clock: string; events: VoiceEvent[]; truncated: boolean };
    };
  }
}
if (typeof window !== "undefined" && new URLSearchParams(location.search).has("voiceEval")) {
  window.__voiceEvaluation = {
    reset: () => { events.length = 0; truncated = false; },
    snapshot: () => ({ clock: "browser-performance-now", events: events.map(e => ({ ...e })), truncated }),
  };
}
