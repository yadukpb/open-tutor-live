import { useEffect, useState } from "react";

export type TutorMood = "ready" | "speaking" | "listening" | "thinking" | "encouraging";
export type MouthCue = "rest" | "open" | "wide" | "round" | "closed";

/** Lightweight upper-body avatar presentation for CPU-only playback. */
export function Avatar({
  mood,
  reduced,
}: {
  mood: TutorMood;
  reduced: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [gesture, setGesture] = useState<"rest" | "open">("rest");

  useEffect(() => {
    if (mood !== "speaking" || reduced) {
      setGesture("rest");
      return;
    }
    // Hold each pose long enough to read as a conversational gesture.
    let open = false;
    const interval = window.setInterval(() => {
      open = !open;
      setGesture(open ? "open" : "rest");
    }, 1650);
    return () => window.clearInterval(interval);
  }, [mood, reduced]);

  const pose = mood === "encouraging" ? "point" : gesture;

  return (
    <div
      className={`avatar-canvas portrait-avatar upper-body-avatar mood-${mood}${reduced ? " reduced" : ""}`}
      role="img"
      aria-label={`Asha, your tutor, ${mood}`}
    >
      {failed ? (
        <div className="avatar-fallback" aria-hidden="true">
          ◡
        </div>
      ) : (
        <>
          {(["rest", "open", "point"] as const).map((poseName) => (
            <img
              key={poseName}
              className={`portrait-avatar-base upper-body-base pose-${poseName}${pose === poseName ? " active" : ""}`}
              src={`/asha/full-body-${poseName}.png`}
              alt=""
              aria-hidden="true"
              onError={() => setFailed(true)}
            />
          ))}
          <span className="avatar-state-indicator" aria-hidden="true">
            {mood === "listening"
              ? "LISTENING"
              : mood === "speaking"
                ? "SPEAKING"
                : mood === "thinking"
                  ? "THINKING"
                : mood === "encouraging"
                  ? "NICE WORK"
                  : "READY"}
          </span>
        </>
      )}
    </div>
  );
}
