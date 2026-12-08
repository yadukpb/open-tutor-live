import { lazy, Suspense, useEffect, useRef, useState } from "react";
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
  MessageSquare,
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
  VolumeX,
  X,
} from "lucide-react";
const Avatar = lazy(() =>
  import("./Avatar").then((module) => ({ default: module.Avatar })),
);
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
interface Message {
  role: "tutor" | "learner";
  text: string;
}
const intro =
  "Let’s compare two fractions. Both wholes are the same size. Which fraction is larger: two thirds or three quarters?";
const sampleLine =
  "Oh, I see why that looks tricky. One half is the same as two fourths.";
function fractionFacts(text: string) {
  const matches = [...text.matchAll(/(\d{1,3})\s*\/\s*(\d{1,3})/g)].slice(0, 2);
  if (matches.length !== 2) return null;
  const [a, b, c, d] = matches.flatMap((match) => [Number(match[1]), Number(match[2])]);
  if (![a, b, c, d].every(Number.isInteger) || b < 1 || d < 1 || a > b || c > d)
    return null;
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  const denominator = (b * d) / gcd(b, d);
  const leftNumerator = a * (denominator / b);
  const rightNumerator = c * (denominator / d);
  const result = leftNumerator === rightNumerator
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
  const [modelStatus, setModelStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [modelProgress, setModelProgress] = useState("");
  const [modelError, setModelError] = useState("");
  const aiRequest = useRef<AbortController | null>(null);
  const liveWasSpeaking = useRef(false);
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const voice = useVoice(handleText);
  const live = useLiveAvatar();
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
  function respond(text: string) {
    setMessages((m) => [...m, { role: "tutor", text }]);
    if (live.status === "connected") {
      if (voice.enabled) void live.say(text);
    } else {
      voice.say(text);
    }
  }
  function stopOutput() {
    aiRequest.current?.abort();
    aiRequest.current = null;
    setAiGenerating(false);
    setMessages((current) => current.filter((item) => item.text.trim()));
    if (live.status === "connected") voice.stopSpeech();
    else voice.stop();
    void live.stop();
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
      voice.setNotice("On-device tutor is ready. Your prompts stay on this device.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load the local AI model.";
      setModelError(message);
      setModelStatus("error");
      voice.setNotice(message);
    }
  }
  async function generateTutorReply(text: string) {
    if (!localTutor.current?.ready) {
      voice.setNotice("Load the on-device AI model before asking open-ended questions.");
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
    const canSpeakAsItStreams =
      browserSpeech && !exactFractions && voice.beginSayStream();
    setMessages((m) => [...m, { role: "tutor", text: "" }]);
    const history = [
      {
        role: "system" as const,
        content: `You are Asha, a warm, curious math tutor. Keep each spoken answer natural and short, usually one or two sentences and under 40 words. Answer the learner's actual question first, even if they ask about fractions outside the current lesson. For fraction comparisons, use a common denominator or cross multiplication; never say the denominators are equal unless they really are. Example: 1/2 = 3/6 and 2/3 = 4/6, so 2/3 is larger. ${exactFractions?.guidance ?? ""} Current lesson: compare ${p.left[0]}/${p.left[1]} with ${p.right[0]}/${p.right[1]} (${p.skill}); the learner has used ${lesson.hints[lesson.index]} hints; solved=${solved}. The app's exact lesson engine grades answers and records progress. Never claim that you graded, saved, or advanced anything. No markdown, lists, stage directions, or claims about seeing the learner.`,
      },
      ...messages.slice(-10).map((message) => ({
        role: message.role === "tutor" ? ("assistant" as const) : ("user" as const),
        content: message.text,
      })),
      { role: "user" as const, content: text },
    ];
    try {
      for await (const delta of localTutor.current.reply(history, controller.signal)) {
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
      if (!reply.trim()) throw new Error("Asha did not produce a reply. Please try again.");
      if (
        exactFractions?.denominatorsDiffer &&
        /\b(?:same|equal) denominators?\b|\bdenominators? (?:are|were|is) the same\b/i.test(reply)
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
      else if (canSpeakAsItStreams) {
        if (speechBuffer.trim()) voice.queueSpeech(speechBuffer.trim());
        voice.finishSayStream();
      } else voice.say(reply.trim());
    } catch (error) {
      if (controller.signal.aborted) return;
      if (canSpeakAsItStreams) voice.finishSayStream();
      const message = error instanceof Error ? error.message : "Could not reach the tutor AI service.";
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
    stopOutput();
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
    respond(result.message);
  }
  function giveHint() {
    if (lesson.ended) return;
    stopOutput();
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
    stopOutput();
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
    if (modelStatus !== "ready") {
      voice.setNotice("Load the on-device AI model first. The first download is about 500 MB and is cached in this browser.");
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
                      <Suspense
                        fallback={
                          <div className="avatar-off">
                            <span>Getting Asha ready…</span>
                          </div>
                        }
                      >
                        <Avatar
                          mood={
                            voice.listening
                              ? "listening"
                              : voice.speaking
                                ? "speaking"
                                : aiGenerating
                                  ? "thinking"
                                : feedback?.correct
                                  ? "encouraging"
                                  : "ready"
                          }
                          reduced={reduced}
                        />
                      </Suspense>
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
                  {samplePlaying
                    ? "Fixed audio sample · replay anytime"
                    : voice.listening
                      ? "Listening to you"
                      : tutorSpeaking
                        ? "Talking it through"
                        : "Here when you’re ready"}
                </div>
                <div className="tutor-caption">
                  <span>ASHA</span>
                  <p>{samplePlaying ? sampleLine : latest}</p>
                </div>
                {!samplePlaying && (
                  <button
                    className="repeat-button"
                    disabled={lesson.ended}
                    onClick={() => {
                      if (!voice.enabled) voice.toggle();
                      if (live.status === "connected") void live.say(latest);
                      else voice.say(latest);
                    }}
                  >
                    <Volume2 size={15} /> Hear this explanation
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
                        if (!voice.enabled) voice.toggle();
                        void live.connect();
                      }
                    }}
                  >
                    {liveActive ? "End live video" : "Start live video"}
                  </button>
                ) : (
                  <p className="live-unavailable">
                    Live video needs an avatar server.
                  </p>
                )}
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
                <MessageSquare size={16} /> Think out loud. I’m here to help.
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
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (input.trim() && !aiGenerating) {
                  handleText(input.trim());
                  setInput("");
                }
              }}
            >
              <button
                type="button"
                className={`mic-button ${voice.listening ? "listening" : ""}`}
                aria-label={
                  voice.listening
                    ? "Stop listening"
                    : live.status === "connected"
                      ? "Start live talk"
                      : "Use microphone"
                }
                onClick={mic}
                disabled={lesson.ended || aiGenerating || tutorSpeaking || modelStatus !== "ready"}
              >
                {voice.listening ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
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
              <span>Voice is optional. Your pace is what matters.</span>
              <div>
                {(tutorSpeaking || aiGenerating) && (
                  <button
                    onClick={() => {
                      stopOutput();
                      voice.resumeConversation();
                    }}
                  >
                    <Square size={12} /> Stop response
                  </button>
                )}
                <button
                  onClick={() => {
                    if (voice.enabled) void live.stop();
                    voice.toggle();
                  }}
                  aria-pressed={voice.enabled}
                >
                  {voice.enabled ? (
                    <Volume2 size={14} />
                  ) : (
                    <VolumeX size={14} />
                  )}{" "}
                  {voice.enabled ? "Voice on" : "Enable voice"}
                </button>
              </div>
            </div>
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
              in this browser on your GPU. Browser speech recognition may send
              audio to its speech provider; no raw audio or conversation text
              is sent to a separate tutor AI server.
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
              Your browser may send microphone audio to its speech-recognition
              provider. The transcript is processed by the on-device tutor
              model on your GPU. This app does not record or store microphone
              audio. You can always type instead. Each turn pauses
              listening while Asha replies, then starts again. You can stop at
              any time.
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
