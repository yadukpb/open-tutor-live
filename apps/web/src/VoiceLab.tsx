import { useEffect, useRef, useState } from "react";
import { useVoice } from "./useVoice";
import { HostedVoice } from "./hostedVoice";
import type { LocalTutor } from "./localTutor";

export function VoiceLab() {
  const [mode, setMode] = useState<"local" | "hosted">("local");
  const [status, setStatus] = useState("Ready");
  const [configured, setConfigured] = useState(false);
  const [hostedModel, setHostedModel] = useState("");
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [reply, setReply] = useState("");
  const model = useRef<LocalTutor | null>(null);
  const request = useRef<AbortController | null>(null);
  const hosted = useRef<HostedVoice | null>(null);
  const voice = useVoice(text => { void answer(text); }, () => request.current?.abort());
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/voice-comparison", { signal: controller.signal }).then(r => r.json()).then(data => {
      setConfigured(data.configured); setHostedModel(data.model);
    }).catch(() => undefined);
    hosted.current = new HostedVoice(setStatus);
    return () => { controller.abort(); hosted.current?.close(); request.current?.abort(); };
  }, []);
  async function answer(text: string) {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setReply("");
    if (!model.current?.ready) {
      const message = "One half is the same as two fourths. What would you like to compare?";
      setReply(message); voice.say(message); return;
    }
    voice.beginSayStream();
    let buffer = "", full = "";
    try {
      for await (const delta of model.current.reply([
        { role: "system", content: "You are Asha, a concise math tutor in an isolated voice comparison. Explain accurately in one or two short sentences. You cannot grade or update lesson progress." },
        { role: "user", content: text },
      ], controller.signal)) {
        if (controller.signal.aborted) return;
        full += delta; buffer += delta; setReply(full);
        const sentence = buffer.match(/^[\s\S]*?[.!?](?:\s+|$)/);
        if (sentence) { voice.queueSpeech(sentence[0]); buffer = buffer.slice(sentence[0].length); }
      }
      if (!controller.signal.aborted) { if (buffer.trim()) voice.queueSpeech(buffer); voice.finishSayStream(); }
    } catch (error) { if (!controller.signal.aborted) { voice.finishSayStream(); setStatus(String(error)); } }
  }
  const stop = () => { voice.stop(); request.current?.abort(); hosted.current?.close(); setActive(false); setStatus("Stopped"); };
  async function loadModel() {
    setLoading(true);
    try {
      const { LocalTutor } = await import("./localTutor");
      model.current ??= new LocalTutor();
      await model.current.load(setStatus); setReady(true);
    } catch (error) { setStatus(String(error)); }
    finally { setLoading(false); }
  }
  function exportTrace() {
    const trace = window.__voiceEvaluation?.snapshot();
    const url = URL.createObjectURL(new Blob([JSON.stringify({ mode, model: mode === "hosted" ? hostedModel : ready ? "Qwen3 0.6B Q4_K_M" : "fixed explanation", trace, measurement: "callbacks only; not audible latency" }, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `voice-${mode}-trace.json`; link.click(); URL.revokeObjectURL(url);
  }
  return <main className="voice-lab">
    <a href="/">← Return to lesson</a>
    <h1>Voice comparison lab</h1>
    <p>Compare the local voice pipeline with a hosted voice session. Use the same prompts and record actual output audio for a fair latency comparison.</p>
    <label>Voice path <select value={mode} disabled={active} onChange={e => setMode(e.target.value as "local" | "hosted")}>
      <option value="local">Local worker + Smart Turn + Qwen</option>
      <option value="hosted">OpenAI Realtime · {hostedModel || "checking configuration"}</option>
    </select></label>
    {mode === "local" ? <>
      <p>Microphone recognition and turn detection run locally. Without the tutor model, this lab replies with a fixed explanation.</p>
      <button onClick={() => void loadModel()} disabled={loading || ready}>{ready ? "Local tutor ready" : loading ? "Loading local tutor…" : "Load local tutor · about 500 MB"}</button>
    </> : <p>Starting sends microphone audio to OpenAI and may incur API charges. This comparison ends automatically after two minutes. {configured ? "Server credentials are configured." : "Set OPENAI_API_KEY on the local server to enable it."}</p>}
    <div className="voice-lab-actions">
      <button disabled={active || (mode === "hosted" && !configured)} onClick={() => {
        setActive(true);
        if (mode === "local") { hosted.current?.close(); voice.startConversation(); }
        else { voice.stop(); request.current?.abort(); void hosted.current?.connect(); }
      }}>Start {mode} microphone session</button>
      <button disabled={!active} onClick={stop}>End session</button>
      <button disabled={!active} onClick={() => mode === "hosted" ? hosted.current?.interrupt() : (voice.stopSpeech(), request.current?.abort())}>Interrupt reply</button>
    </div>
    <p role="status">{mode === "local" ? voice.notice || status : status}</p>
    {reply && mode === "local" && <p>{reply}</p>}
    <button onClick={exportTrace} disabled={!window.__voiceEvaluation}>Download timing trace</button>
    {!window.__voiceEvaluation && <p>Open with <a href="/?voiceLab&voiceEval">voice evaluation enabled</a> to export callback timings.</p>}
  </main>;
}
