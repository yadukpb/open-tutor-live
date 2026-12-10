import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Command,
  FlaskConical,
  Lightbulb,
  Mic,
  MicOff,
  MoreHorizontal,
  RotateCcw,
  Send,
  Settings2,
  Shapes,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { Avatar } from "./Avatar";
import {
  compare,
  hint,
  newLesson,
  next,
  parseAnswer,
  problems,
  restore,
  STORAGE_KEY,
  submit,
  type Answer,
  type Fraction,
  type Lesson,
  type Representation,
} from "./engine";
import { useVoice } from "./useVoice";
import { useLiveAvatar } from "./useLiveAvatar";
import type { LocalTutor } from "./localTutor";
import { SpeculativeReply } from "./speculativeReply";
import { traceVoice } from "./voiceTrace";
interface Message {
  role: "tutor" | "learner";
  text: string;
}
import { welcomeLine as intro } from "./replyVideo";
const sampleLine =
  "Oh, I see why that looks tricky. One half is the same as two fourths.";
function fractionFacts(text: string) {
  const matches = [...text.matchAll(/(\d{1,3})\s*\/\s*(\d{1,3})/g)].slice(0, 2);
  if (matches.length !== 2) return null;
  const [a, b, c, d] = matches.flatMap((match) => [
    Number(match[1]),
    Number(match[2]),
  ]);
  if (![a, b, c, d].every(Number.isInteger) || b < 1 || d < 1 || a > b || c > d)
    return null;
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  const denominator = (b * d) / gcd(b, d);
  const leftNumerator = a * (denominator / b);
  const rightNumerator = c * (denominator / d);
  const result =
    leftNumerator === rightNumerator
      ? "They are equal."
      : `${leftNumerator > rightNumerator ? `${a}/${b}` : `${c}/${d}`} is larger.`;
  return {
    denominatorsDiffer: b !== d,
    guidance: `Verified comparison for the learner's exact pair: ${a}/${b} = ${leftNumerator}/${denominator} and ${c}/${d} = ${rightNumerator}/${denominator}. ${result} Use this as ground truth and do not contradict it.`,
    correction: `Let’s compare equal-sized pieces: ${a}/${b} is ${leftNumerator}/${denominator}, and ${c}/${d} is ${rightNumerator}/${denominator}. ${result}`,
  };
}
function Diagram({
  value,
  mode,
  label,
}: {
  value: Fraction;
  mode: Representation;
  label: string;
}) {
  const [n, d] = value;
  return (
    <div
      className="diagram"
      role="img"
      aria-label={`${label}: ${n} out of ${d} equal parts shaded`}
    >
      {mode === "bars" ? (
        <div className="fraction-bar">
          {Array.from({ length: d }, (_, i) => (
            <div key={i} className={i < n ? "filled" : ""} />
          ))}
        </div>
      ) : (
        <svg
          className="fraction-circle"
          viewBox="0 0 160 160"
          aria-hidden="true"
        >
          {Array.from({ length: d }, (_, i) => {
            const a = (i / d) * Math.PI * 2 - Math.PI / 2,
              b = ((i + 1) / d) * Math.PI * 2 - Math.PI / 2;
            return (
              <path
                key={i}
                d={
                  d === 1
                    ? "M80 8 A72 72 0 1 1 79.99 8 Z"
                    : `M80 80 L${80 + 72 * Math.cos(a)} ${80 + 72 * Math.sin(a)} A72 72 0 ${1 / d > 0.5 ? 1 : 0} 1 ${80 + 72 * Math.cos(b)} ${80 + 72 * Math.sin(b)} Z`
                }
                fill={i < n ? "var(--fraction-color)" : "#edf1f1"}
                stroke="white"
                strokeWidth="3"
              />
            );
          })}
        </svg>
      )}
      <span className="fraction-number" aria-hidden="true">
        <span>{n}</span>
        <span>{d}</span>
      </span>
    </div>
  );
}
function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? restore(raw) : null;
  } catch {
    return null;
  }
}
export function App() {
  const [lesson, setLesson] = useState<Lesson>(newLesson);
  const [saved, setSaved] = useState<Lesson | null>(loadSaved);
  const pending = useRef(Boolean(saved));
  const [representation, setRepresentation] = useState<Representation>("bars");
  const [messages, setMessages] = useState<Message[]>([
    { role: "tutor", text: intro },
  ]);
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{
    text: string;
    correct: boolean;
  } | null>(null);
  const [transcript, setTranscript] = useState(false);
  const [micConsent, setMicConsent] = useState(false);
  const [consented, setConsented] = useState(false);
  const [avatarOn, setAvatarOn] = useState(true);
  const [samplePlaying, setSamplePlaying] = useState(false);
  const [samplePlaybackError, setSamplePlaybackError] = useState("");
  const sampleVideo = useRef<HTMLVideoElement | null>(null);
  const [settings, setSettings] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const localTutor = useRef<LocalTutor | null>(null);
  const [modelStatus, setModelStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [modelProgress, setModelProgress] = useState("");
  const [modelError, setModelError] = useState("");
  const aiRequest = useRef<AbortController | null>(null);
  const speculative = useRef<SpeculativeReply | null>(null);
  const liveWasSpeaking = useRef(false);
  useEffect(() => () => { speculative.current?.cancel(); aiRequest.current?.abort(); }, []);
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const live = useLiveAvatar();
  const replyVideo = useRef<HTMLVideoElement>(null);
  const voice = useVoice(
    handleText,
    handleBargeIn,
    { ...live, thinking: aiGenerating },
    reduced ? undefined : replyVideo,
    prepareSpeculation,
  );
  const liveActive =
    live.status === "connecting" || live.status === "connected";
  const tutorSpeaking = voice.speaking || live.speaking;
  const p = problems[lesson.index];
  const solved = lesson.solved.includes(p.id);
  const latest =
    messages.filter((m) => m.role === "tutor").at(-1)?.text || intro;
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listener = () => setReduced(media.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);
  useEffect(() => {
    if (live.status === "connected") live.setListening(voice.listening);
  }, [live.status, live.setListening, voice.listening]);
  useEffect(() => {
    if (live.speaking) {
      liveWasSpeaking.current = true;
    } else if (liveWasSpeaking.current) {
      liveWasSpeaking.current = false;
      voice.resumeConversation();
    }
  }, [live.speaking]);
  useEffect(() => {
    if (pending.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lesson));
    } catch {
      setStorageError(
        "Progress cannot be saved in this browser. Keep this tab open.",
      );
    }
  }, [lesson]);
  useEffect(() => {
    if (!settings && !micConsent) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled),a[href]",
        ) || [],
      );
    focusable()[0]?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSettings(false);
        setMicConsent(false);
        return;
      }
      if (event.key === "Tab") {
        const items = focusable();
        const first = items[0],
          last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [settings, micConsent]);
  function respond(text: string, encouraging = false) {
    setMessages((m) => [...m, { role: "tutor", text }]);
    if (live.status === "connected") {
      if (voice.enabled) void live.say(text);
    } else if (
      import.meta.env.VITE_REPLY_VIDEO &&
      replyVideo.current &&
      !reduced
    ) {
      voice.say(text, encouraging ? "encouraging" : "explaining");
    } else {
      voice.say(text, encouraging ? "encouraging" : "explaining");
    }
  }
  function stopOutput(preserveListening = false, preserveDraft = false) {
    if (!preserveDraft) { speculative.current?.cancel(); speculative.current = null; }
    aiRequest.current?.abort();
    aiRequest.current = null;
    setAiGenerating(false);
    setMessages((current) => current.filter((item) => item.text.trim()));
    if (live.status === "connected" || preserveListening) voice.stopSpeech();
    else voice.stop();
    void live.stop();
  }
  function handleBargeIn(completedSpeech: string) {
    if (live.status === "connected") void live.stop();
    const request = aiRequest.current;
    if (request) {
      request.abort();
      aiRequest.current = null;
      setAiGenerating(false);
    }
    setMessages((current) => {
      const last = current.at(-1);
      if (last?.role !== "tutor") return current;
      // Browser callbacks can confirm whole chunks, not the audible word offset.
      const prefix = live.status === "connected" ? "" : completedSpeech;
      return prefix
        ? [...current.slice(0, -1), { role: "tutor", text: `${prefix} [interrupted]` }]
        : current.slice(0, -1);
    });
  }
  async function prepareLocalAI() {
    if (modelStatus === "loading" || modelStatus === "ready") return;
    setModelStatus("loading");
    setModelError("");
    setModelProgress("Checking local inference support…");
    try {
      if (!localTutor.current) {
        const { LocalTutor } = await import("./localTutor");
        localTutor.current = new LocalTutor();
      }
      await localTutor.current.load(setModelProgress);
      setModelStatus("ready");
      voice.setNotice(
        "On-device tutor is ready. Your prompts stay on this device.",
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not load the local AI model.";
      setModelError(message);
      setModelStatus("error");
      voice.setNotice(message);
    }
  }
  function tutorHistory(text: string) {
    const exactFractions = fractionFacts(text);
    return [
      {
        role: "system" as const,
        content: `You are Asha, a warm, curious math tutor. Keep each spoken answer natural and short, usually one or two sentences and under 40 words. Answer the learner's actual question first, even if they ask about fractions outside the current lesson. For fraction comparisons, use a common denominator or cross multiplication; never say the denominators are equal unless they really are. Example: 1/2 = 3/6 and 2/3 = 4/6, so 2/3 is larger. ${exactFractions?.guidance ?? ""} Current lesson: compare ${p.left[0]}/${p.left[1]} with ${p.right[0]}/${p.right[1]} (${p.skill}); the learner has used ${lesson.hints[lesson.index]} hints; solved=${solved}. The app's exact lesson engine grades answers and records progress. Never claim that you graded, saved, or advanced anything. No markdown, lists, stage directions, or claims about seeing the learner.`,
      },
      ...messages.slice(-10).map((message) => ({
        role:
          message.role === "tutor" ? ("assistant" as const) : ("user" as const),
        content: message.text,
      })),
      { role: "user" as const, content: text },
    ];
  }
  function prepareSpeculation(text: string | null) {
    if (!text || !localTutor.current?.ready || parseAnswer(text) || /hint|help|stuck|pizza|circle|bar|repeat/i.test(text) || lesson.ended) {
      speculative.current?.cancel(); speculative.current = null; return;
    }
    const history = tutorHistory(text);
    const key = JSON.stringify(history);
    if (speculative.current?.key === key && !speculative.current.controller.signal.aborted) return;
    speculative.current?.cancel();
    const tutor = localTutor.current;
    speculative.current = new SpeculativeReply(key, signal => tutor.reply(history, signal));
    traceVoice("generation.speculative_started", 0);
  }
  async function generateTutorReply(text: string) {
    if (!localTutor.current?.ready) {
      const fallback =
        "I heard you. I can help with the fractions on the board. Ask me for a hint, or tell me which fraction you think is larger.";
      respond(fallback);
      voice.setNotice("For open-ended questions, load the local AI model when it’s ready.");
      return;
    }
    const controller = new AbortController();
    aiRequest.current?.abort();
    aiRequest.current = controller;
    setAiGenerating(true);
    voice.setNotice("");
    let reply = "";
    let speechBuffer = "";
    const exactFractions = fractionFacts(text);
    const browserSpeech = live.status !== "connected";
    const expressiveRenderer = Boolean(
      import.meta.env.VITE_REPLY_VIDEO && replyVideo.current && !voice.listening,
    );
    const canSpeakAsItStreams =
      browserSpeech &&
      !expressiveRenderer &&
      !exactFractions &&
      voice.beginSayStream();
    setMessages((m) => [...m, { role: "tutor", text: "" }]);
    const history = tutorHistory(text);
    const key = JSON.stringify(history);
    const draft = speculative.current;
    speculative.current = null;
    const usableDraft = draft?.key === key && !draft.controller.signal.aborted ? draft : null;
    if (!usableDraft) draft?.cancel();
    try {
      const stream = usableDraft ? usableDraft.consume(controller.signal) : localTutor.current.reply(history, controller.signal);
      if (usableDraft) traceVoice("generation.speculative_accepted", 0);
      for await (const delta of stream) {
        if (controller.signal.aborted || aiRequest.current !== controller) return;
        reply += delta;
        speechBuffer += delta;
        if (canSpeakAsItStreams) {
          while (true) {
            const sentence = speechBuffer.match(/^[\s\S]*?[.!?](?:\s+|$)/);
            if (!sentence) break;
            voice.queueSpeech(sentence[0].trim());
            speechBuffer = speechBuffer.slice(sentence[0].length);
          }
        }
        setMessages((current) => {
          if (controller.signal.aborted || aiRequest.current !== controller) return current;
          const updated = [...current];
          let index = -1;
          for (let i = updated.length - 1; i >= 0; i--) {
            if (updated[i].role === "tutor") {
              index = i;
              break;
            }
          }
          if (index >= 0) updated[index] = { role: "tutor", text: reply };
          return updated;
        });
      }
      if (controller.signal.aborted || aiRequest.current !== controller) return;
      if (!reply.trim())
        throw new Error("Asha did not produce a reply. Please try again.");
      if (
        exactFractions?.denominatorsDiffer &&
        /\b(?:same|equal) denominators?\b|\bdenominators? (?:are|were|is) the same\b/i.test(
          reply,
        )
      ) {
        reply = exactFractions.correction;
        setMessages((current) => {
          const updated = [...current];
          let index = -1;
          for (let i = updated.length - 1; i >= 0; i--) {
            if (updated[i].role === "tutor") {
              index = i;
              break;
            }
          }
          if (index >= 0) updated[index] = { role: "tutor", text: reply };
          return updated;
        });
      }
      if (live.status === "connected") void live.say(reply.trim());
      else if (expressiveRenderer) {
        const sentiment = reply.toLowerCase();
        const expression =
          /\b(great|excellent|correct|exactly|well done|nice work)\b/.test(
            sentiment,
          )
            ? "encouraging"
            : /\b(interesting|wonder|curious|what do you think)\b/.test(
                  sentiment,
                )
              ? "curious"
              : /\b(tricky|confusing|understand|it’s okay|that's okay)\b/.test(
                    sentiment,
                  )
                ? "reassuring"
                : "explaining";
        voice.say(reply.trim(), expression);
      } else if (canSpeakAsItStreams) {
        if (speechBuffer.trim()) voice.queueSpeech(speechBuffer.trim());
        voice.finishSayStream();
      } else voice.say(reply.trim());
    } catch (error) {
      if (controller.signal.aborted) return;
      if (canSpeakAsItStreams) voice.finishSayStream();
      const message =
        error instanceof Error
          ? error.message
          : "Could not reach the tutor AI service.";
      setMessages((current) => current.filter((item) => item.text));
      voice.setNotice(message);
    } finally {
      if (aiRequest.current === controller) {
        aiRequest.current = null;
        setAiGenerating(false);
      }
    }
  }
  function answer(value: Answer) {
    if (lesson.ended || solved) return;
    stopOutput(true);
    const result = submit(lesson, value);
    setLesson(result.lesson);
    setFeedback({ text: result.message, correct: result.correct });
    setMessages((m) => [
      ...m,
      {
        role: "learner",
        text:
          value === "equal"
            ? "They are equal."
            : `The ${value} fraction is larger.`,
      },
    ]);
    respond(result.message, result.correct);
  }
  function giveHint() {
    if (lesson.ended) return;
    stopOutput(true);
    if (solved) {
      respond(p.explanation);
      return;
    }
    const result = hint(lesson);
    setLesson(result.lesson);
    setFeedback({ text: result.message, correct: false });
    respond(result.message);
  }
  function handleText(text: string) {
    if (lesson.ended) return;
    stopOutput(true, true);
    if (parseAnswer(text) || /hint|help|stuck|pizza|circle|bar|repeat/i.test(text)) {
      speculative.current?.cancel(); speculative.current = null;
    }
    const value = parseAnswer(text);
    if (value) {
      answer(value);
      return;
    }
    setMessages((m) => [...m, { role: "learner", text }]);
    const command = text.toLowerCase();
    if (/hint|help|stuck/.test(command)) {
      giveHint();
      return;
    }
    if (/pizza|circle/.test(command)) {
      setRepresentation("circles");
      respond(
        "Let’s use circles. Each circle is one whole, and both wholes are the same size. Compare the shaded portions.",
      );
      return;
    }
    if (/bar/.test(command)) {
      setRepresentation("bars");
      respond("Let’s use fraction bars. Both bars represent the same whole.");
      return;
    }
    if (/repeat/.test(command)) {
      respond(latest);
      return;
    }
    void generateTutorReply(text);
  }
  function advance() {
    stopOutput();
    const updated = next(lesson);
    setLesson(updated);
    setFeedback(null);
    if (!updated.ended) {
      const q = problems[updated.index];
      respond(
        `Next, compare ${q.left[0]} over ${q.left[1]} and ${q.right[0]} over ${q.right[1]}. Which is larger, or are they equal?`,
      );
    }
  }
  function restart() {
    stopOutput();
    voice.stopListening();
    pending.current = false;
    setSaved(null);
    setLesson(newLesson());
    setRepresentation("bars");
    setFeedback(null);
    setMessages([{ role: "tutor", text: intro }]);
    setInput("");
  }
  function end() {
    stopOutput();
    voice.stopListening();
    setLesson((l) => ({ ...l, ended: true }));
  }
  function resume() {
    if (!saved) return;
    pending.current = false;
    setLesson(saved);
    setSaved(null);
    setFeedback(null);
    setMessages([
      {
        role: "tutor",
        text: "Welcome back. Your confirmed lesson progress has been restored. Let’s continue where you left off.",
      },
    ]);
  }
  function mic() {
    if (voice.starting) {
      voice.stopConversation();
      voice.setNotice(
        "Live setup cancelled. If the browser permission prompt is open, dismiss it to finish closing the microphone request.",
      );
      return;
    }
    if (!voice.available) {
      voice.setNotice(
        "Speech recognition is unavailable in this browser. Type your answer instead.",
      );
      return;
    }
    if (!consented) {
      setMicConsent(true);
      return;
    }
    if (voice.listening) {
      stopOutput(true);
      voice.stopConversation();
      return;
    }
    if (live.status === "connected") {
      void live.stop();
      voice.startConversation();
    } else voice.startConversation();
  }
  const independent = lesson.attempts.filter(
    (a) => a.correct && a.hintsSeen === 0,
  ).length;
  return (
    <div className="app-shell">
      <a className="skip" href="#board">
        Skip to lesson
      </a>
      <aside className="sidebar">
        <a className="logo" href="#board">
          <span className="logo-mark">
            <Shapes size={23} />
          </span>
          <span>
            open tutor<span className="logo-live">live</span>
          </span>
        </a>
        <div className="workspace-label">YOUR LEARNING SPACE</div>
        <div className="course-select">
          <span className="course-icon">
            <BookOpen size={19} />
          </span>
          <div>
            <strong>Math studio</strong>
            <span>Explore. Understand. Grow.</span>
          </div>
          <ChevronDown size={15} />
        </div>
        <div className="sidebar-rule" />
        <div className="workspace-label">CURRENT LESSON</div>
        <div className="lesson-nav">
          <div className="lesson-current">
            <span className="lesson-dot" />
            Making sense of fractions
          </div>
          <div className="lesson-sub">
            A little practice, a clearer picture.
          </div>
        </div>
        <div className="lesson-path">
          {[
            "Compare unlike fractions",
            "Same-size pieces",
            "Different names, same value",
            "Compare piece sizes",
            "Try it on your own",
          ].map((title, i) => (
            <div
              key={title}
              className={`path-item ${lesson.index === i && !lesson.ended ? "current" : ""}`}
            >
              <span className="path-indicator">
                {lesson.solved.includes(problems[i].id) ? (
                  <Check size={12} />
                ) : (
                  i + 1
                )}
              </span>
              <span>{title}</span>
            </div>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="open-source">
            <Command size={19} />
            <div>
              <strong>Built in the open</strong>
              <span>Small steps. Shared progress.</span>
            </div>
          </div>
          <a
            href="https://github.com/yadukpb/open-tutor-live"
            target="_blank"
            rel="noreferrer"
          >
            Explore the project <ArrowRight size={14} />
          </a>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <BookOpen size={16} />
            <span>Math studio</span>
            <span className="slash">/</span>
            <strong>Fractions</strong>
          </div>
          <div className="topbar-right">
            <span className="prototype-tag">Interactive prototype</span>
            <button
              className="icon-button"
              aria-label="Settings"
              onClick={() => setSettings(true)}
            >
              <Settings2 size={18} />
            </button>
          </div>
        </header>
        <div className="workspace">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span /> A LITTLE CURIOSITY GOES A LONG WAY
              </div>
              <h1>Let’s make it click.</h1>
              <p>Talk it through. Try it out. Learn at your own pace.</p>
            </div>
            <button
              className="end-button"
              onClick={end}
              disabled={lesson.ended}
            >
              End lesson <ArrowRight size={15} />
            </button>
          </div>
          {saved && (
            <div className="restore-banner">
              <span>You have a saved lesson on this device.</span>
              <div>
                <button onClick={resume}>Continue lesson</button>
                <button onClick={restart}>Start fresh</button>
              </div>
            </div>
          )}
          {storageError && (
            <p role="status" className="notice">
              {storageError}
            </p>
          )}
          <div className="studio-grid">
            <section
              className="board-panel"
              id="board"
              aria-labelledby={lesson.ended ? undefined : "board-title"}
              aria-label={lesson.ended ? "Lesson summary" : undefined}
            >
              <div className="board-top">
                <div>
                  <span className="board-dot" /> YOUR SHARED WHITEBOARD
                </div>
                <span className="step-count">
                  {lesson.ended
                    ? "Session summary"
                    : `Question ${lesson.index + 1} of ${problems.length}`}
                </span>
              </div>
              {lesson.ended ? (
                <div className="summary">
                  <span className="summary-icon">
                    <Sparkles size={30} />
                  </span>
                  <span className="eyebrow">SMALL STEPS ADD UP</span>
                  <h2>Look how far you’ve come.</h2>
                  <p>
                    You solved {lesson.solved.length} of {problems.length}{" "}
                    questions. Every attempt gives you something to build on.
                  </p>
                  <div className="summary-stats">
                    <div>
                      <strong>{lesson.solved.length}</strong>
                      <span>Questions solved</span>
                    </div>
                    <div>
                      <strong>{independent}</strong>
                      <span>Solved without hints</span>
                    </div>
                    <div>
                      <strong>
                        {lesson.attempts.filter((a) => !a.correct).length}
                      </strong>
                      <span>Chances to rethink</span>
                    </div>
                  </div>
                  <p className="summary-note">
                    This is practice progress, not a validated mastery score.
                  </p>
                  <button className="primary-button" onClick={restart}>
                    <RotateCcw size={16} /> Practice again
                  </button>
                </div>
              ) : (
                <>
                  <div className="problem-heading">
                    <span className="skill-chip">{p.skill}</span>
                    <h2 id="board-title">Which fraction is larger?</h2>
                    <p>
                      Look at the shaded parts. Remember, both wholes are the
                      same size.
                    </p>
                  </div>
                  <div className={`fraction-stage ${representation}`}>
                    <div className="fraction-side left-side">
                      <span className="fraction-label">FRACTION A</span>
                      <Diagram
                        value={p.left}
                        mode={representation}
                        label="Fraction A"
                      />
                    </div>
                    <span className="comparison-sign">?</span>
                    <div className="fraction-side right-side">
                      <span className="fraction-label">FRACTION B</span>
                      <Diagram
                        value={p.right}
                        mode={representation}
                        label="Fraction B"
                      />
                    </div>
                  </div>
                  <div className="answer-prompt">I think the answer is…</div>
                  <div className="answer-options">
                    {(["left", "equal", "right"] as Answer[]).map((a, i) => (
                      <button
                        key={a}
                        onClick={() => answer(a)}
                        disabled={solved}
                        className={`answer-button ${feedback?.correct && compare(p.left, p.right) === a ? "correct" : ""}`}
                      >
                        <span className="answer-shortcut" aria-hidden="true">
                          {["A", "=", "B"][i]}
                        </span>
                        {["Fraction A", "They’re equal", "Fraction B"][i]}
                        {feedback?.correct &&
                          compare(p.left, p.right) === a && <Check size={15} />}
                      </button>
                    ))}
                  </div>
                  <div
                    className={`feedback ${feedback?.correct ? "positive" : ""}`}
                    role="status"
                  >
                    {feedback ? (
                      <>
                        <span>
                          {feedback.correct ? (
                            <CheckCircle2 size={18} />
                          ) : (
                            <Lightbulb size={18} />
                          )}
                        </span>
                        <p>{feedback.text}</p>
                      </>
                    ) : (
                      <>
                        <CircleHelp size={17} />
                        <p>
                          There’s no rush. You can also say “left”, “right”, or
                          “equal”.
                        </p>
                      </>
                    )}
                  </div>
                  <div className="board-toolbar">
                    <div
                      className="representation-tabs"
                      aria-label="Diagram style"
                    >
                      <button
                        aria-pressed={representation === "bars"}
                        onClick={() => setRepresentation("bars")}
                      >
                        <span className="bars-icon" /> Bars
                      </button>
                      <button
                        aria-pressed={representation === "circles"}
                        onClick={() => setRepresentation("circles")}
                      >
                        <span className="circle-icon" /> Circles
                      </button>
                    </div>
                    {solved ? (
                      <button
                        className="primary-button small"
                        onClick={advance}
                      >
                        {lesson.index === problems.length - 1
                          ? "See my progress"
                          : "Next question"}
                        <ArrowRight size={15} />
                      </button>
                    ) : (
                      <button className="hint-button" onClick={giveHint}>
                        <Lightbulb size={15} /> Give me a hint
                      </button>
                    )}
                  </div>
                </>
              )}
            </section>
            <aside className="tutor-column">
              <section className="tutor-card">
                <div className="tutor-card-top">
                  <span>
                    <span className="tutor-status-dot" /> YOUR TUTOR
                  </span>
                  <button
                    className="icon-button"
                    aria-label="Tutor options"
                    onClick={() => setSettings(true)}
                  >
                    <MoreHorizontal size={19} />
                  </button>
                </div>
                <div className="avatar-stage">
                  {avatarOn ? (
                    liveActive ? (
                      <div className="live-avatar-stage">
                        <video
                          ref={live.bindVideo}
                          autoPlay
                          playsInline
                          aria-label="Live video of Asha, the AI tutor"
                          onClick={(event) => void event.currentTarget.play()}
                        />
                        {!live.hasVideo && (
                          <span className="live-avatar-loading">
                            Connecting live video…
                          </span>
                        )}
                        <span className="live-avatar-label">LIVE AI VIDEO</span>
                      </div>
                    ) : samplePlaying ? (
                      <div className="live-avatar-stage">
                        <video
                          ref={sampleVideo}
                          controls
                          playsInline
                          poster="/asha/ready.webp"
                          src="/asha/asha-demo.mp4"
                          aria-label="Pre-rendered sample of Asha speaking about fractions"
                          onError={() => {
                            setSamplePlaybackError(
                              "The sample video could not load. Please reload the page.",
                            );
                            setSamplePlaying(false);
                          }}
                        />
                        <span className="live-avatar-label sample-avatar-label">
                          PRE-RENDERED SAMPLE
                        </span>
                      </div>
                    ) : (
                      <Avatar
                        mood={
                          voice.speaking
                            ? "speaking"
                            : voice.listening
                              ? "listening"
                              : aiGenerating || voice.rendering
                                ? "thinking"
                                : feedback?.correct
                                  ? "encouraging"
                                  : "ready"
                        }
                        videoRef={replyVideo}
                        reduced={reduced}
                      />
                    )
                  ) : (
                    <div className="avatar-off">
                      <Shapes size={40} />
                      <span>Avatar is off</span>
                    </div>
                  )}
                  <div className="avatar-decoration one" />
                  <div className="avatar-decoration two" />
                </div>
                <div className="tutor-identity">
                  <h2>
                    Meet Asha <span>✳</span>
                  </h2>
                  <p>A patient guide. A fresh perspective.</p>
                </div>
                <div
                  className={`speaking-state ${tutorSpeaking ? "active" : ""}`}
                >
                  <span className="voice-wave">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  {voice.rendering
                    ? "Preparing Asha’s video…"
                    : samplePlaying
                      ? "Fixed audio sample · replay anytime"
                      : tutorSpeaking
                        ? "Talking it through"
                        : voice.listening
                          ? "Listening to you"
                          : "Here when you’re ready"}
                </div>
                <div className="tutor-caption">
                  <span>ASHA</span>
                  <p>
                    {samplePlaying
                      ? sampleLine
                      : voice.listening && live.status !== "connected"
                        ? voice.caption ||
                          (aiGenerating || voice.rendering ? "…" : latest)
                        : latest}
                  </p>
                </div>
                {!samplePlaying && (
                  <button
                    className="repeat-button"
                    disabled={lesson.ended}
                    onClick={() => {
                      if (tutorSpeaking || voice.rendering) {
                        stopOutput(true);
                        return;
                      }
                      if (!voice.enabled) voice.toggle();
                      if (live.status === "connected") void live.say(latest);
                      else
                        voice.say(
                          latest,
                          feedback?.correct ? "encouraging" : "explaining",
                        );
                    }}
                  >
                    <Volume2 size={15} />{" "}
                    {voice.rendering
                      ? "Cancel video"
                      : tutorSpeaking
                        ? "Stop speaking"
                        : "Hear this explanation"}
                  </button>
                )}
                {!liveActive && avatarOn && (
                  <>
                    <button
                      className="live-connect-button"
                      type="button"
                      onClick={() => {
                        voice.stop();
                        setSamplePlaybackError("");
                        flushSync(() => setSamplePlaying(true));
                        const video = sampleVideo.current;
                        if (!video) return;
                        video.muted = false;
                        video.volume = 1;
                        video.currentTime = 0;
                        void video.play().catch(() => {
                          setSamplePlaybackError(
                            "Sound was blocked. Press play in the video controls to hear the sample.",
                          );
                        });
                      }}
                    >
                      {samplePlaying
                        ? "Replay Asha with sound"
                        : "Play Asha with sound · fixed audio"}
                    </button>
                    {samplePlaying && (
                      <button
                        className="repeat-button"
                        type="button"
                        onClick={() => setSamplePlaying(false)}
                      >
                        Close talking sample
                      </button>
                    )}
                  </>
                )}
                {samplePlaybackError && (
                  <p className="live-error" role="status">
                    {samplePlaybackError}
                  </p>
                )}
                {live.configured ? (
                  <button
                    className="live-connect-button"
                    type="button"
                    onClick={() => {
                      if (liveActive) {
                        voice.stopListening();
                        void live.disconnect();
                      } else {
                        setSamplePlaying(false);
                        voice.stopSpeech();
                        if (!voice.enabled) voice.toggle();
                        void live.connect();
                      }
                    }}
                  >
                    {liveActive ? "End live video" : "Start live video"}
                  </button>
                ) : null}
                {live.error && (
                  <p className="live-error" role="status">
                    {live.error}
                  </p>
                )}
              </section>
              <div className="thought-card">
                <span className="thought-icon">
                  <Lightbulb size={18} />
                </span>
                <div>
                  <h3>Understanding beats guessing.</h3>
                  <p>
                    Try explaining why you chose your answer. A good question is
                    a great start.
                  </p>
                </div>
              </div>
              <div className="prototype-note">
                <FlaskConical size={15} />
                <div className="prototype-note-copy">
                  <p>
                    Local lesson engine ·{" "}
                    {live.status === "connected"
                      ? "live avatar video"
                      : samplePlaying
                        ? "fixed audio video sample"
                        : modelStatus === "loading"
                          ? "Loading local tutor model"
                          : aiGenerating
                            ? "On-device AI thinking"
                            : modelStatus === "ready"
                              ? "On-device AI ready"
                              : "Local GPU AI"}
                    <br />
                    {live.status === "connected"
                      ? "Live face stream enabled; local GPU handles tutor replies."
                      : samplePlaying
                        ? "This clip was rendered offline; it does not respond to the lesson."
                        : modelStatus === "loading"
                          ? modelProgress
                          : modelStatus === "error"
                            ? modelError
                            : modelStatus === "ready"
                              ? "Asha runs locally with WebGPU acceleration when available; prompts stay in this browser."
                              : "Load the small on-device model once. Replies run locally with no AI server or API key."}
                  </p>
                  {modelStatus !== "ready" && (
                    <button
                      className="model-load-button"
                      onClick={() => void prepareLocalAI()}
                      disabled={modelStatus === "loading"}
                    >
                      {modelStatus === "loading"
                        ? "Preparing local AI…"
                        : modelStatus === "error"
                          ? "Retry local model"
                          : "Load local AI · about 500 MB"}
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>
          <section className="composer-panel" aria-label="Talk to your tutor">
            <div className="composer-heading">
              <span>
                <Mic size={16} /> LIVE VOICE SESSION
              </span>
              <button
                onClick={() => setTranscript(!transcript)}
                aria-expanded={transcript}
              >
                {transcript ? "Hide conversation" : "View conversation"}
              </button>
            </div>
            {transcript && (
              <div className="transcript" role="log" aria-label="Conversation">
                {messages.map((m, i) => (
                  <div key={i} className={m.role}>
                    <strong>{m.role === "tutor" ? "Asha" : "You"}</strong>
                    <p>{m.text}</p>
                  </div>
                ))}
              </div>
            )}
            <div className={`voice-session ${voice.listening ? "is-live" : ""}`}>
              <div className="voice-session-copy">
                <strong>
                  {voice.starting
                    ? "Getting your microphone ready…"
                    : tutorSpeaking
                      ? "Asha is speaking"
                      : aiGenerating
                        ? "Asha is thinking"
                        : voice.listening
                          ? "I’m listening. You can jump in anytime."
                          : "Talk naturally with Asha"}
                </strong>
                <span>
                  {voice.listening
                    ? voice.heard || "Your microphone stays on while Asha replies."
                    : "Live conversation · interrupt Asha whenever you like"}
                </span>
              </div>
              <button
                type="button"
                className={`voice-session-button ${voice.listening ? "active" : ""}`}
                onClick={mic}
                disabled={lesson.ended}
                aria-pressed={voice.listening}
              >
                {voice.listening ? <MicOff size={18} /> : <Mic size={18} />}
                {voice.starting
                  ? "Cancel setup"
                  : voice.listening
                    ? "End live talk"
                    : "Start live talk"}
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (input.trim() && !aiGenerating) {
                  handleText(input.trim());
                  setInput("");
                }
              }}
            >
              <input
                aria-label="Message your tutor"
                placeholder={
                  lesson.ended
                    ? "Lesson complete. Practice again to keep going."
                    : aiGenerating
                      ? "Asha is thinking…"
                      : "Ask Asha about the fractions…"
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={lesson.ended || aiGenerating}
                maxLength={500}
              />
              <button
                className="send-button"
                type="submit"
                aria-label="Send message"
                disabled={!input.trim() || lesson.ended || aiGenerating}
              >
                <Send size={17} />
              </button>
            </form>
            <div className="composer-footer">
              <span>Or send a typed message</span>
              <div>
                {(tutorSpeaking || aiGenerating) && (
                  <button
                    onClick={() => {
                      stopOutput(true);
                    }}
                  >
                    <Square size={12} /> Stop response
                  </button>
                )}
                <button
                  type="button"
                  onClick={mic}
                  disabled={lesson.ended || voice.starting}
                  aria-pressed={voice.listening}
                >
                  {voice.listening ? <MicOff size={14} /> : <Mic size={14} />}{" "}
                  {voice.starting
                    ? "Starting microphone…"
                    : voice.listening
                      ? "Stop voice chat"
                      : "Start voice chat"}
                </button>
              </div>
            </div>
            {voice.listening && (
              <p className="voice-notice">
                {voice.heard ? (
                  <>You said “{voice.heard}”</>
                ) : (
                  "Microphone on · waiting for speech"
                )}
              </p>
            )}
            {voice.notice && (
              <p className="voice-notice" role="status">
                {voice.notice}
              </p>
            )}
          </section>
          <footer className="workspace-footer">
            <span>Made for the moment things start to make sense.</span>
            <span>Open source. Open possibilities.</span>
          </footer>
        </div>
      </main>
      {settings && (
        <div className="modal-backdrop" onClick={() => setSettings(false)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-button"
              aria-label="Close settings"
              onClick={() => setSettings(false)}
            >
              <X size={19} />
            </button>
            <span className="eyebrow">YOUR STUDIO</span>
            <h2 id="settings-title">A little more comfortable.</h2>
            <label className="setting-row">
              Show expressive avatar
              <input
                type="checkbox"
                checked={avatarOn}
                onChange={(e) => {
                  setAvatarOn(e.target.checked);
                  if (!e.target.checked) {
                    setSamplePlaying(false);
                    voice.stopSpeech();
                    voice.stopListening();
                    void live.disconnect();
                  }
                }}
              />
            </label>
            <label className="setting-row">
              Voice explanations
              <input
                type="checkbox"
                checked={voice.enabled}
                onChange={() => {
                  if (voice.enabled) void live.stop();
                  voice.toggle();
                }}
              />
            </label>
            <p>
              The lesson engine checks answers locally. Open-ended replies run
              in this browser. Microphone speech recognition runs on this
              device.
            </p>
            <button
              className="secondary-button"
              onClick={() => {
                restart();
                setSettings(false);
              }}
            >
              Reset local progress
            </button>
          </section>
        </div>
      )}
      {micConsent && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mic-title"
          >
            <Mic size={28} />
            <h2 id="mic-title">Talk it through.</h2>
            <p>
              Asha downloads a speech recognition model and runs it on this
              device. You can say an answer or ask for a hint as soon as the
              microphone is listening. Microphone audio is not sent to a
              speech-recognition service or stored. The mic stays live while
              Asha talks; start speaking and she will stop to listen. Headphones
              reduce speaker echo. You can always type or stop the mic at any
              time.
            </p>
            <div className="modal-actions">
              <button
                className="secondary-button"
                onClick={() => setMicConsent(false)}
              >
                Keep typing
              </button>
              <button
                className="primary-button"
                onClick={() => {
                  setConsented(true);
                  setMicConsent(false);
                  voice.startConversation();
                }}
              >
                Use browser microphone
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
