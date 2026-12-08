import { useEffect, useRef, useState } from "react";
import type { MouthCue } from "./Avatar";
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((event: {
        resultIndex?: number;
        results: {
          length: number;
          [key: number]: {
            isFinal: boolean;
            [key: number]: { transcript: string };
          };
        };
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
export function useVoice(onInput: (text: string) => void) {
  const [enabled, setEnabled] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [mouthCue, setMouthCue] = useState<MouthCue>("rest");
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const generation = useRef(0);
  const recognizer = useRef<Recognition | null>(null);
  const callback = useRef(onInput);
  callback.current = onInput;
  const recognitionToken = useRef(0);
  const continuousMode = useRef(false);
  const conversationMode = useRef(false);
  const speechStreamOpen = useRef(false);
  const pendingSpeech = useRef(0);
  const voiceEnabled = useRef(enabled);
  voiceEnabled.current = enabled;
  const available =
    typeof window !== "undefined" &&
    Boolean(
      (window as SpeechWindow).SpeechRecognition ||
      (window as SpeechWindow).webkitSpeechRecognition,
    );
  const stopSpeech = () => {
    ++generation.current;
    speechStreamOpen.current = false;
    pendingSpeech.current = 0;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setMouthCue("rest");
  };
  const stopListening = () => {
    ++recognitionToken.current;
    continuousMode.current = false;
    const r = recognizer.current;
    recognizer.current = null;
    r?.abort();
    setListening(false);
  };
  const resumeConversation = () => {
    if (conversationMode.current && !continuousMode.current) beginRecognition(true);
  };
  const stop = () => {
    stopSpeech();
    stopListening();
  };
  const queueSpeech = (text: string) => {
    if (!text.trim() || !voiceEnabled.current) return;
    if (!window.speechSynthesis) {
      setNotice("Speech output is unavailable. You can keep learning with text.");
      return;
    }
    const token = generation.current;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.96;
    u.lang = "en-US";
    u.onstart = () => {
      if (token === generation.current) setSpeaking(true);
    };
    u.onboundary = (event) => {
      if (token !== generation.current) return;
      const fragment =
        text.slice(event.charIndex).match(/^\S+/)?.[0]?.toLowerCase() || "";
      const vowel = fragment.match(/[aeiou]/)?.[0];
      setMouthCue(
        !vowel
          ? "closed"
          : "ou".includes(vowel)
            ? "round"
            : "ei".includes(vowel)
              ? "wide"
              : "open",
      );
    };
    u.onend = () => {
      if (token === generation.current) {
        pendingSpeech.current = Math.max(0, pendingSpeech.current - 1);
        if (pendingSpeech.current === 0 && !speechStreamOpen.current) {
          setSpeaking(false);
          setMouthCue("rest");
          resumeConversation();
        }
      }
    };
    u.onerror = () => {
      if (token === generation.current) {
        pendingSpeech.current = Math.max(0, pendingSpeech.current - 1);
        setNotice(
          "Voice playback stopped. The explanation is available in text.",
        );
        if (pendingSpeech.current === 0 && !speechStreamOpen.current) {
          setSpeaking(false);
          setMouthCue("rest");
          resumeConversation();
        }
      }
    };
    pendingSpeech.current += 1;
    window.speechSynthesis.speak(u);
  };
  const beginSayStream = () => {
    stopSpeech();
    speechStreamOpen.current = voiceEnabled.current && Boolean(window.speechSynthesis);
    return speechStreamOpen.current;
  };
  const finishSayStream = () => {
    speechStreamOpen.current = false;
    if (pendingSpeech.current === 0) {
      setSpeaking(false);
      setMouthCue("rest");
      resumeConversation();
    }
  };
  const cancelSayStream = () => stopSpeech();
  const say = (text: string) => {
    stopSpeech();
    if (!voiceEnabled.current) {
      resumeConversation();
      return;
    }
    queueSpeech(text);
  };
  const beginRecognition = (continuous: boolean) => {
    if (recognizer.current) {
      return;
    }
    stopSpeech();
    const Constructor =
      (window as SpeechWindow).SpeechRecognition ||
      (window as SpeechWindow).webkitSpeechRecognition;
    if (!Constructor) {
      setNotice(
        "Speech recognition is unavailable in this browser. Type your answer instead.",
      );
      return;
    }
    const token = ++recognitionToken.current;
    continuousMode.current = continuous;
    const r = new Constructor();
    recognizer.current = r;
    r.lang = "en-US";
    r.interimResults = false;
    r.continuous = continuous;
    r.onresult = (e) => {
      if (token !== recognitionToken.current) return;
      for (let index = e.resultIndex ?? 0; index < e.results.length; index++) {
        const result = e.results[index];
        if (!result?.isFinal) continue;
        const text = result[0]?.transcript?.trim();
        if (text) {
          if (!continuous || conversationMode.current) stopListening();
          callback.current(text);
        }
      }
    };
    r.onend = () => {
      if (token === recognitionToken.current) {
        if (continuousMode.current) {
          window.setTimeout(() => {
            if (token !== recognitionToken.current) return;
            try { r.start(); }
            catch {
              stopListening();
              setNotice("Live microphone stopped. Tap it to try again.");
            }
          }, 250);
        } else {
          setListening(false);
          recognizer.current = null;
        }
      }
    };
    r.onerror = (e) => {
      if (token !== recognitionToken.current) return;
      setNotice(
        e.error === "not-allowed"
          ? "Microphone access was denied. Allow it in browser settings or type instead."
          : `Could not hear your answer (${e.error}). Try again or type instead.`,
      );
      stopListening();
    };
    try {
      r.start();
      setListening(true);
      setNotice(continuous
        ? "Live microphone is on. Speak naturally; headphones help prevent echo."
        : "Listening. Say “left”, “right”, or “equal”.");
    } catch {
      stopListening();
      setNotice("Could not start the microphone. Please type instead.");
    }
  };
  const startListening = (continuous: boolean) => {
    if (recognizer.current) {
      conversationMode.current = false;
      stopListening();
      return;
    }
    beginRecognition(continuous);
  };
  const listen = () => startListening(false);
  const listenContinuous = () => startListening(true);
  const startConversation = () => {
    conversationMode.current = true;
    voiceEnabled.current = true;
    setEnabled(true);
    if (!recognizer.current) beginRecognition(true);
  };
  const stopConversation = () => {
    conversationMode.current = false;
    stopListening();
  };
  const toggle = () => {
    if (enabled) stopSpeech();
    voiceEnabled.current = !enabled;
    setEnabled(!enabled);
  };
  useEffect(
    () => () => {
      ++generation.current;
      ++recognitionToken.current;
      recognizer.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  return {
    enabled,
    speaking,
    mouthCue,
    listening,
    notice,
    available,
    say,
    stop,
    stopSpeech,
    listen,
    listenContinuous,
    startConversation,
    stopConversation,
    resumeConversation,
    beginSayStream,
    queueSpeech,
    finishSayStream,
    cancelSayStream,
    stopListening,
    toggle,
    setNotice,
  };
}
