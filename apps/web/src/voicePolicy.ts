/** Conservative transcript policy; this does not identify background speakers. */
export function voiceIntent(text: string, outputActive: boolean) {
  const normalized = text.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return "ignore";
  if (/^(stop|wait|pause|cancel)$/.test(normalized)) return "stop";
  if (outputActive && /^(um|uh|hmm|mm hmm|uh huh|aha|okay|ok|yeah|i see|got it|go on|keep going)$/.test(normalized))
    return "ignore";
  return "input";
}
