import { useEffect, useRef, useState, type RefObject } from "react";
import { WorkerMicrophone as MicTranscriber } from "./workerMicrophone";
import { playReplyVideo, welcomeLine } from "./replyVideo";
import { voiceIntent } from "./voicePolicy";
import { traceVoice } from "./voiceTrace";
import { TurnAssembler } from "./turnAssembler";

function words(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9']+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function isLikelyEcho(
  transcript: string,
  spoken: string,
  until: number,
  outputActive: boolean,
) {
  if (!spoken || (!outputActive && Date.now() > until)) return false;
  const heard = words(transcript);
  const expected = words(spoken);
  if (heard.length < 2 || expected.length < 2) return false;
  const heardText = heard.join(" ");
  const expectedText = expected.join(" ");
  if (expectedText.includes(heardText) || heardText.includes(expectedText))
    return true;

  let overlap = 0;
  for (let i = 0; i < heard.length; i++) {
    for (let j = 0; j < expected.length; j++) {
      let length = 0;
      while (heard[i + length] && heard[i + length] === expected[j + length])
        length++;
      overlap = Math.max(overlap, length);
    }
  }
  return overlap >= 3 && overlap / heard.length >= 0.6;
}

function microphoneError(error: Error) {
  const name = (error as Error & { name?: string }).name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone access was blocked. Allow microphone access for this site, then try again.";
  if (name === "NotFoundError")
    return "No microphone was found. Connect a microphone or use typed chat.";
  if (name === "NotReadableError" || name === "AbortError")
    return "The microphone is busy or unavailable. Close other apps using it, then try again.";
  if (name === "OverconstrainedError")
    return "This microphone does not support the requested audio settings. Try another input device.";
  return `Live listening stopped: ${error.message}`;
}

export function useVoice(
  onInput: (text: string) => void,
  onBargeIn: (completedSpeech: string) => void = () => {},
  remote?: { speaking: boolean; thinking?: boolean; spokenText: { current: string } },
  videoRef?: RefObject<HTMLVideoElement | null>,
  onCandidate?: (text: string | null) => void,
) {
  const [enabled, setEnabled] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [caption, setCaption] = useState("");
  const [heard, setHeard] = useState("");
  const acceptInput = useRef(false);
  const [listening, setListening] = useState(false);
  const [micStarting, setMicStarting] = useState(false);
  const [notice, setNotice] = useState("");
  const generation = useRef(0);

  const transcriber = useRef<MicTranscriber | null>(null);
  const disposed = useRef(false);
  const starting = useRef<Promise<void> | null>(null);
  const stopInFlight = useRef<Promise<void>>(Promise.resolve());
  const listenRequested = useRef(false);
  const requestedContinuous = useRef(false);
  const openingMicrophone = useRef(false);
  const committedLines = useRef(new Set<string>());
  const lastProgressAt = useRef(0);
  const candidateCallback = useRef(onCandidate);
  const partialCandidateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  candidateCallback.current = onCandidate;
  const callback = useRef(onInput);
  const bargeInCallback = useRef(onBargeIn);
  callback.current = onInput;
  bargeInCallback.current = onBargeIn;
  const remoteOutput = useRef(remote);
  remoteOutput.current = remote;
  const recognitionToken = useRef(0);
  const continuousMode = useRef(false);
  const conversationMode = useRef(false);
  const speechStreamOpen = useRef(false);
  const pendingSpeech = useRef(0);
  const playbackQueue = useRef<Promise<void>>(Promise.resolve());
  const playbackAbort = useRef<AbortController | null>(null);
  const preferLocalSpeech = useRef(false);
  const voiceEnabled = useRef(enabled);
  const spokenText = useRef("");
  const completedSpeech = useRef("");
  const echoUntil = useRef(0);
  const committedTurnAt = useRef<number | null>(null);
  const startupAt = useRef<number | null>(null);
  const commitTurn = useRef<(text: string) => void>(() => {});
  const turnAssembler = useRef<TurnAssembler | null>(null);
  if (!turnAssembler.current)
    turnAssembler.current = new TurnAssembler(text => commitTurn.current(text));
  turnAssembler.current.configure({
    predict: transcriber.current?.semanticReady ? signal => transcriber.current!.predictTurn(signal) : undefined,
    candidate: text => onCandidate?.(text),
    continued: () => onCandidate?.(null),
  });
  voiceEnabled.current = enabled;
  const available =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const stopSpeech = () => {
    completedSpeech.current = "";
    traceVoice("output.cancel_requested", generation.current);
    ++generation.current;
    setCaption("");
    speechStreamOpen.current = false;
    pendingSpeech.current = 0;
    playbackAbort.current?.abort();
    playbackAbort.current = null;
    playbackQueue.current = Promise.resolve();
    echoUntil.current = Date.now() + 300;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setRendering(false);
  };

  const releaseAfterStopFailure = (current: MicTranscriber) => {
    if (transcriber.current === current) transcriber.current = null;
    current.close();
    setNotice(
      "The microphone session could not close cleanly. Start voice again to reopen it.",
    );
  };

  const stopListening = () => {
    if (partialCandidateTimer.current) clearTimeout(partialCandidateTimer.current);
    turnAssembler.current?.cancel();
    traceVoice("capture.stop_requested", generation.current);
    listenRequested.current = false;
    ++recognitionToken.current;
    acceptInput.current = false;
    setHeard("");
    continuousMode.current = false;
    const current = transcriber.current;
    setListening(false);
    if (current?.isRunning && !openingMicrophone.current) {
      const stop = current.stop();
      stopInFlight.current = stop.catch(() =>
        releaseAfterStopFailure(current),
      );
    }
  };

  const stop = () => {
    stopSpeech();
    conversationMode.current = false;
    stopListening();
  };

  const outputActive = () =>
    speechStreamOpen.current ||
    pendingSpeech.current > 0 ||
    Boolean(remoteOutput.current?.thinking) ||
    Boolean(remoteOutput.current?.speaking);

  const isOutputEcho = (text: string) =>
    isLikelyEcho(
      text,
      spokenText.current,
      echoUntil.current,
      speechStreamOpen.current || pendingSpeech.current > 0,
    ) ||
    isLikelyEcho(
      text,
      remoteOutput.current?.spokenText.current ?? "",
      0,
      Boolean(remoteOutput.current?.speaking),
    );

  const interruptForBargeIn = () => {
    if (!outputActive()) return;
    traceVoice("interruption.detected", generation.current);
    const prefix = completedSpeech.current;
    stopSpeech();
    bargeInCallback.current(prefix);
    setNotice("I’m listening. Go ahead.");
  };

  const handleLiveText = (text: string, token: number) => {
    if (token !== recognitionToken.current || !text.trim()) return;
    if (partialCandidateTimer.current) clearTimeout(partialCandidateTimer.current);
    traceVoice("asr.partial", generation.current);
    const intent = voiceIntent(text, outputActive());
    if (intent === "ignore") return;
    if (intent === "stop") {
      turnAssembler.current?.cancel();
      interruptForBargeIn();
      return;
    }
    if (isOutputEcho(text)) return;
    turnAssembler.current?.speechContinued();
    setHeard(text.trim());
    if (words(text).length >= 3)
      partialCandidateTimer.current = setTimeout(() => {
        if (acceptInput.current && token === recognitionToken.current)
          candidateCallback.current?.(turnAssembler.current!.preview(text));
      }, 300);
    if (outputActive() && words(text).length >= 2) {
      interruptForBargeIn();
    }
  };

  commitTurn.current = text => {
    if (disposed.current || !acceptInput.current || !transcriber.current?.isRunning) return;
    committedTurnAt.current = performance.now();
    setHeard(text);
    setNotice("Listening live on this device.");
    if (!continuousMode.current || !conversationMode.current) stopListening();
    traceVoice("input.committed", generation.current);
    callback.current(text);
  };

  const beginRecognition = (continuous: boolean) => {
    listenRequested.current = true;
    requestedContinuous.current = continuous;
    if (starting.current) {
      setMicStarting(true);
      return;
    }
    if (transcriber.current?.isRunning) {
      continuousMode.current = continuous;
      return;
    }
    const token = ++recognitionToken.current;
    startupAt.current = performance.now();
    acceptInput.current = true;
    setHeard("");
    committedLines.current.clear();
    continuousMode.current = continuous;
    stopSpeech();

    let mic = transcriber.current;
    if (!mic) {
      mic = new MicTranscriber()
        .audioConstraints({
          channelCount: { ideal: 1 },
          echoCancellation: { ideal: true },
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true },
        })
        .onProgress((fraction, file, bytes) => {
          if (!listenRequested.current) return;
          const now = Date.now();
          if (now - lastProgressAt.current < 150) return;
          lastProgressAt.current = now;
          setNotice(`Preparing local voice${bytes?.total ? ` ${Math.round(fraction * 100)}%` : ""} · ${file}`);
        })
        .onText((text) => {
          if (acceptInput.current && transcriber.current?.isRunning)
            handleLiveText(text, recognitionToken.current);
        })
        .onLine((line) => {
          if (!acceptInput.current || !transcriber.current?.isRunning) return;
          if (partialCandidateTimer.current) clearTimeout(partialCandidateTimer.current);
          traceVoice("asr.final", generation.current);
          const text = line.text.trim();
          if (line.id && committedLines.current.has(line.id)) return;
          if (line.id) {
            committedLines.current.add(line.id);
            if (committedLines.current.size > 256)
              committedLines.current.delete(committedLines.current.values().next().value!);
          }
          const intent = voiceIntent(text, outputActive());
          if (intent === "ignore") return;
          if (intent === "stop") {
            turnAssembler.current?.cancel();
            interruptForBargeIn();
            return;
          }
          if (!text || isOutputEcho(text)) return;
          setHeard(text);
          if (outputActive()) interruptForBargeIn();
          turnAssembler.current?.final(text);
        })
        .onError((error) => {
          if (disposed.current || transcriber.current !== mic) return;
          if (
            !transcriber.current?.isRunning &&
            token !== recognitionToken.current
          )
            return;
          listenRequested.current = false;
          turnAssembler.current?.cancel();
          conversationMode.current = false;
          acceptInput.current = false;
          setListening(false);
          const active = transcriber.current;
          if (active?.isRunning) {
            const stop = active.stop();
            stopInFlight.current = stop.catch(() =>
              releaseAfterStopFailure(active),
            );
          }
          setNotice(microphoneError(error));
        });
      transcriber.current = mic;
      mic.addListener?.({ onLineStarted: () => {
        if (acceptInput.current && mic?.isRunning) turnAssembler.current?.speechContinued();
      } });
    }

    setMicStarting(true);
    const startup = (async () => {
      try {
        await stopInFlight.current;
        if (token !== recognitionToken.current) return;
        if (!mic!.isRunning) {
          setNotice("Loading the live speech model on this device…");
          await mic!.load();
          turnAssembler.current!.configure({
            predict: mic!.semanticReady ? signal => mic!.predictTurn(signal) : undefined,
            candidate: text => candidateCallback.current?.(text),
            continued: () => candidateCallback.current?.(null),
          });
          if (token !== recognitionToken.current) return;
          setNotice("Opening microphone for live listening…");
          openingMicrophone.current = true;
          try {
            await mic!.start();
          } finally {
            openingMicrophone.current = false;
          }
        }
        if (token !== recognitionToken.current) {
          if (mic!.isRunning) await mic!.stop();
          return;
        }
        setListening(true);
        traceVoice("capture.started", generation.current);
        if (startupAt.current !== null && import.meta.env.DEV) {
          console.debug("[voice-latency] click-to-listening", {
            ms: Math.round(performance.now() - startupAt.current),
          });
          startupAt.current = null;
        }
        setNotice(
          "Listening live on this device. You can speak while Asha is talking.",
        );
      } catch (error) {
        openingMicrophone.current = false;
        if (mic!.isRunning && token !== recognitionToken.current) {
          const stop = mic!.stop();
          stopInFlight.current = stop.catch(() =>
            releaseAfterStopFailure(mic!),
          );
          await stopInFlight.current;
          return;
        }
        if (token !== recognitionToken.current) return;
        listenRequested.current = false;
        conversationMode.current = false;
        if (mic!.isRunning) {
          const stop = mic!.stop();
          stopInFlight.current = stop.catch(() =>
            releaseAfterStopFailure(mic!),
          );
        }
        setListening(false);
        setNotice(
          error instanceof Error
            ? microphoneError(error)
            : "Could not start local speech recognition.",
        );
      }
    })();
    starting.current = startup;
    void startup.finally(() => {
      if (starting.current === startup) {
        starting.current = null;
        if (disposed.current) return;
        setMicStarting(false);
        if (listenRequested.current && !transcriber.current?.isRunning)
          beginRecognition(requestedContinuous.current);
      }
    });
  };

  const resumeConversation = () => {
    if (!conversationMode.current || continuousMode.current) return;
    beginRecognition(true);
  };

  const queueSpeech = (
    text: string,
    expression:
      "explaining" | "encouraging" | "curious" | "reassuring" = "explaining",
  ) => {
    if (!text.trim() || !voiceEnabled.current) return;
    const token = generation.current;
    const controller = (playbackAbort.current ??= new AbortController());
    const { signal } = controller;
    const sayText = text.replace(/\b(\d+)\s*\/\s*(\d+)\b/g, "$1 over $2");
    let recordedComplete = false;
    const markCompleted = () => {
      if (recordedComplete || signal.aborted || token !== generation.current) return;
      recordedComplete = true;
      completedSpeech.current = `${completedSpeech.current} ${text}`.trim();
    };
    pendingSpeech.current += 1;

    const start = () => {
      if (signal.aborted) return;
      traceVoice("playback.start_callback", token);
      setCaption(text);
      setSpeaking(true);
      setRendering(false);
      if (committedTurnAt.current !== null) {
        const ms = Math.round(performance.now() - committedTurnAt.current);
        if (import.meta.env.DEV)
          console.debug("[voice-latency] commit-to-playback-start-callback", {
            ms,
          });
        committedTurnAt.current = null;
      }
    };

    const browserSpeech = () =>
      new Promise<boolean>((resolve) => {
        const synth = window.speechSynthesis;
        if (
          !synth ||
          preferLocalSpeech.current ||
          synth.getVoices?.().length === 0
        ) {
          resolve(false);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(sayText);
        utterance.rate = 0.9;
        utterance.lang = "en-US";
        utterance.volume = 1;

        let settled = false;
        let endTimeout: number | undefined;
        const complete = (success: boolean) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(startTimeout);
          window.clearTimeout(endTimeout);
          signal.removeEventListener("abort", cancel);
          utterance.onstart = null;
          utterance.onend = null;
          utterance.onerror = null;
          resolve(success);
        };
        const cancel = () => complete(true);
        const startTimeout = window.setTimeout(() => {
          complete(false);
          synth.cancel();
        }, 2500);
        signal.addEventListener("abort", cancel, { once: true });
        utterance.onstart = () => {
          if (signal.aborted || settled) return;
          window.clearTimeout(startTimeout);
          endTimeout = window.setTimeout(() => {
            complete(true); // Do not repeat a partially spoken utterance via fallback.
            synth.cancel();
            setNotice("Speech playback stalled. You can retry the explanation.");
          }, Math.max(15000, words(sayText).length * 1000));
          start();
        };
        utterance.onend = () => { markCompleted(); complete(true); };
        utterance.onerror = () => complete(false);
        synth.speak(utterance);
      });

    playbackQueue.current = playbackQueue.current.then(async () => {
      if (signal.aborted) return;
      spokenText.current = `${spokenText.current} ${sayText}`
        .trim()
        .slice(-1200);
      try {
        const video = videoRef?.current;
        if (
          video &&
          !conversationMode.current &&
          (import.meta.env.VITE_REPLY_VIDEO || sayText === welcomeLine)
        ) {
          setRendering(true);
          try {
            await playReplyVideo(
              video,
              sayText,
              signal,
              start,
              expression,
              conversationMode.current,
            );
            markCompleted();
            return;
          } catch {
            if (signal.aborted) return;
            setRendering(false);
            setNotice(
              "Asha’s video is unavailable. Playing her reply as audio.",
            );
          }
        }
        if (!(await browserSpeech()) && !signal.aborted) {
          const response = await fetch("/api/local-speech", {
            method: "POST",
            body: sayText,
            signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
          });
          if (
            !response.ok ||
            !response.headers.get("content-type")?.startsWith("audio/")
          ) {
            throw new Error("Local speech unavailable");
          }
          const blob = await response.blob();
          if (signal.aborted) return;
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          try {
            await new Promise<void>((resolve, reject) => {
              let settled = false;
              const finish = (error?: Error) => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timeout);
                signal.removeEventListener("abort", cancel);
                audio.onplaying = null;
                audio.onended = null;
                audio.onerror = null;
                if (error) reject(error);
                else resolve();
              };
              const cancel = () => {
                audio.pause();
                finish();
              };
              const timeout = window.setTimeout(() => finish(new Error("Speech playback timed out")),
                Math.max(15000, words(sayText).length * 1000));
              audio.onplaying = start;
              audio.onended = () => { markCompleted(); finish(); };
              audio.onerror = () =>
                finish(new Error("Could not play the reply"));
              signal.addEventListener("abort", cancel, { once: true });
              if (signal.aborted) cancel();
              else void audio.play().catch(error => finish(error));
            });
            preferLocalSpeech.current = true;
          } finally {
            audio.pause();
            audio.removeAttribute("src");
            URL.revokeObjectURL(url);
          }
        }
      } catch {
        if (!signal.aborted)
          setNotice(
            "Asha couldn’t play this reply. Try Hear this explanation and check your audio output.",
          );
      } finally {
        if (token === generation.current) {
          pendingSpeech.current -= 1;
          setSpeaking(false);
          setRendering(false);
          if (pendingSpeech.current === 0 && !speechStreamOpen.current) {
            echoUntil.current = Date.now() + 650;
          }
        }
      }
    });
  };

  const beginSayStream = () => {
    stopSpeech();
    completedSpeech.current = "";
    spokenText.current = "";
    speechStreamOpen.current = voiceEnabled.current;
    return speechStreamOpen.current;
  };

  const finishSayStream = () => {
    speechStreamOpen.current = false;
    if (pendingSpeech.current === 0) {
      echoUntil.current = Date.now() + 300;
      setSpeaking(false);
      setRendering(false);
    }
  };

  const cancelSayStream = () => stopSpeech();
  const say = (
    text: string,
    expression:
      "explaining" | "encouraging" | "curious" | "reassuring" = "explaining",
  ) => {
    stopSpeech();
    completedSpeech.current = "";
    spokenText.current = "";
    queueSpeech(text, expression);
  };
  const listen = () => beginRecognition(false);
  const listenContinuous = () => beginRecognition(true);
  const startConversation = () => {
    conversationMode.current = true;
    voiceEnabled.current = true;
    setEnabled(true);
    beginRecognition(true);
  };
  const stopConversation = () => {
    conversationMode.current = false;
    stopListening();
    setMicStarting(false);
  };
  const toggle = () => {
    if (enabled) stopSpeech();
    voiceEnabled.current = !enabled;
    setEnabled(!enabled);
  };

  useEffect(
    () => {
      disposed.current = false;
      return () => {
        if (partialCandidateTimer.current) clearTimeout(partialCandidateTimer.current);
        turnAssembler.current?.cancel();
        listenRequested.current = false;
        acceptInput.current = false;
        conversationMode.current = false;
        ++generation.current;
        ++recognitionToken.current;
        playbackAbort.current?.abort();
        const mic = transcriber.current;
        disposed.current = true;
        // MicTranscriber marks itself running before permission resolves. Wait
        // for startup so a late stream cannot arrive after we closed its owner.
        const startup = starting.current;
        void (async () => {
          try {
            await startup;
            await stopInFlight.current;
            if (mic?.isRunning) await mic.stop();
          } finally {
            mic?.close();
          }
        })().catch(() => undefined);
        window.speechSynthesis?.cancel();
      };
    },
    [],
  );

  return {
    enabled,
    speaking,
    rendering,
    heard,
    caption,
    listening,
    starting: micStarting,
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
